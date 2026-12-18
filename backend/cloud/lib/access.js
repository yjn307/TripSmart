'use strict';
/**
 * Authorization helpers. Every privileged Cloud Function calls one of these
 * before touching data with the master key.
 */
const { fail, requireUser } = require('./util');

const M = { useMasterKey: true };

async function isAdmin(user) {
  if (!user) return false;
  const q = new Parse.Query(Parse.Role);
  q.equalTo('name', 'admin');
  q.equalTo('users', user);
  return (await q.count(M)) > 0;
}

async function requireAdmin(request) {
  const user = requireUser(request);
  if (!(await isAdmin(user))) fail('Administrator access required.', Parse.Error.OPERATION_FORBIDDEN);
  return user;
}

/**
 * Load a trip and the caller's relationship to it.
 * @param {'view'|'edit'|'owner'} level
 *   view  = owner or accepted member (any role)
 *   edit  = owner or accepted member with role 'editor'
 *   owner = owner only (membership management, delete, edit trip details)
 */
async function getTripForUser(tripId, user, level = 'view') {
  if (!tripId || typeof tripId !== 'string') fail('tripId is required.');
  const trip = await new Parse.Query('Trip').include('destination').get(tripId, M).catch(() => null);
  // Same error for "doesn't exist" and "not yours" so IDs can't be probed.
  if (!trip) fail('Trip not found.', Parse.Error.OBJECT_NOT_FOUND);
  const isOwner = trip.get('owner').id === user.id;
  let member = null;
  if (!isOwner) {
    member = await new Parse.Query('TripMember')
      .equalTo('trip', trip)
      .equalTo('user', user)
      .equalTo('status', 'accepted')
      .first(M);
  }
  const role = isOwner ? 'owner' : member ? member.get('role') : null;
  const allowed =
    level === 'owner' ? isOwner : level === 'edit' ? isOwner || role === 'editor' : isOwner || !!member;
  if (!allowed) {
    if (role) fail('You do not have permission to do that on this trip.', Parse.Error.OPERATION_FORBIDDEN);
    fail('Trip not found.', Parse.Error.OBJECT_NOT_FOUND);
  }
  return { trip, role, isOwner };
}

/** All users who should receive trip notifications: owner + accepted members. */
async function tripRecipients(trip) {
  const members = await new Parse.Query('TripMember')
    .equalTo('trip', trip)
    .equalTo('status', 'accepted')
    .exists('user')
    .find(M);
  const ids = new Set([trip.get('owner').id, ...members.map((m) => m.get('user').id)]);
  return [...ids];
}

/** ACL giving read (and optionally write) to the owner + accepted members — used for defence in depth. */
async function tripAcl(trip, { write = false } = {}) {
  const acl = new Parse.ACL();
  for (const id of await tripRecipients(trip)) {
    acl.setReadAccess(id, true);
    if (write) acl.setWriteAccess(id, true);
  }
  return acl;
}

module.exports = { M, isAdmin, requireAdmin, getTripForUser, tripRecipients, tripAcl };
