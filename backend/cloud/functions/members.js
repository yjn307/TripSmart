'use strict';
const { requireUser, email, oneOf, fail } = require('../lib/util');
const S = require('../lib/serialize');
const { M, getTripForUser } = require('../lib/access');
const { notifyUser } = require('../lib/push');

const ROLES = ['editor', 'viewer'];

function register() {
  // Cloud Function #7: owner-only invitations.
  Parse.Cloud.define('inviteTripMember', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'owner');
    const addr = email(req.params.email);
    const role = oneOf(req.params.role, 'Role', ROLES, { optional: true, fallback: 'viewer' });
    if (addr === (user.get('email') || user.get('username') || '').toLowerCase()) fail('You are already the owner of this trip.');

    const dup = await new Parse.Query('TripMember').equalTo('trip', trip).equalTo('email', addr).first(M);
    if (dup && dup.get('status') !== 'declined') fail('That person has already been invited.', Parse.Error.DUPLICATE_VALUE);
    const count = await new Parse.Query('TripMember').equalTo('trip', trip).count(M);
    if (count >= 20) fail('A trip can have at most 20 companions.');

    const invitee = await new Parse.Query(Parse.User).equalTo('email', addr).first(M);
    const m = dup || new Parse.Object('TripMember');
    m.setACL(new Parse.ACL()); // master-key only; reads go through Cloud Functions
    m.set({ trip, email: addr, role, status: 'pending', invitedBy: user, user: invitee || null });
    await m.save(null, M);

    if (invitee) {
      await notifyUser(invitee.id, {
        type: 'trip_invitation',
        title: 'Trip invitation',
        body: `${user.get('displayName') || 'A friend'} invited you to "${trip.get('title')}".`,
        url: '/trips?tab=invitations',
        tripId: trip.id,
        dedupeKey: `invite:${m.id}:${m.updatedAt.getTime()}`,
      });
    }
    return { member: S.member(m), registered: !!invitee };
  });

  Parse.Cloud.define('listTripMembers', async (req) => {
    const user = requireUser(req);
    const { trip, isOwner } = await getTripForUser(req.params.tripId, user, 'view');
    await trip.get('owner').fetch(M);
    const rows = await new Parse.Query('TripMember').equalTo('trip', trip).include('user').ascending('createdAt').find(M);
    // Non-owners only see accepted companions (not pending emails).
    const visible = isOwner ? rows : rows.filter((r) => r.get('status') === 'accepted');
    return {
      owner: { userId: trip.get('owner').id, displayName: trip.get('owner').get('displayName') || 'Owner' },
      members: visible.map(S.member),
      canManage: isOwner,
    };
  });

  Parse.Cloud.define('listMyInvitations', async (req) => {
    const user = requireUser(req);
    const rows = await new Parse.Query('TripMember')
      .equalTo('user', user)
      .equalTo('status', 'pending')
      .include(['trip', 'trip.destination', 'invitedBy'])
      .find(M);
    return {
      invitations: rows
        .filter((r) => r.get('trip'))
        .map((r) => ({
          id: r.id,
          role: r.get('role'),
          tripTitle: r.get('trip').get('title'),
          destination: S.destination(r.get('trip').get('destination')),
          startDate: r.get('trip').get('startDate'),
          endDate: r.get('trip').get('endDate'),
          invitedBy: r.get('invitedBy')?.get('displayName') || null,
        })),
    };
  });

  Parse.Cloud.define('respondToInvitation', async (req) => {
    const user = requireUser(req);
    const m = await new Parse.Query('TripMember').get(req.params.memberId, M).catch(() => null);
    // Only the invited user may respond.
    if (!m || m.get('user')?.id !== user.id) fail('Invitation not found.', Parse.Error.OBJECT_NOT_FOUND);
    if (m.get('status') !== 'pending') fail('This invitation was already answered.');
    m.set('status', req.params.accept ? 'accepted' : 'declined');
    m.set('respondedAt', new Date());
    await m.save(null, M);
    return { member: S.member(m), tripId: m.get('trip').id };
  });

  Parse.Cloud.define('updateMemberRole', async (req) => {
    const user = requireUser(req);
    const m = await new Parse.Query('TripMember').get(req.params.memberId, M).catch(() => null);
    if (!m) fail('Member not found.', Parse.Error.OBJECT_NOT_FOUND);
    await getTripForUser(m.get('trip').id, user, 'owner');
    m.set('role', oneOf(req.params.role, 'Role', ROLES));
    await m.save(null, M);
    return { member: S.member(m) };
  });

  Parse.Cloud.define('removeTripMember', async (req) => {
    const user = requireUser(req);
    const m = await new Parse.Query('TripMember').get(req.params.memberId, M).catch(() => null);
    if (!m) fail('Member not found.', Parse.Error.OBJECT_NOT_FOUND);
    const leavingSelf = m.get('user')?.id === user.id;
    if (!leavingSelf) await getTripForUser(m.get('trip').id, user, 'owner');
    await m.destroy(M);
    return { removed: true };
  });
}

module.exports = { register };
