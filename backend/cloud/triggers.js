'use strict';
const M = { useMasterKey: true };

function register() {
  // Disabled accounts cannot sign in.
  Parse.Cloud.beforeLogin(async (req) => {
    if (req.object.get('disabled')) {
      throw new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, 'This account has been disabled. Contact support.');
    }
  });

  // Clients may only edit harmless profile fields on their own user.
  Parse.Cloud.beforeSave(Parse.User, async (req) => {
    if (req.master) return;
    const u = req.object;
    const wasDisabled = req.original ? !!req.original.get('disabled') : false;
    if (!!u.get('disabled') !== wasDisabled) throw new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, 'Not allowed.');
    if (u.get('displayName') !== undefined) {
      const name = String(u.get('displayName') || '').trim();
      if (name.length > 60) throw new Parse.Error(Parse.Error.VALIDATION_ERROR, 'Display name is too long.');
      u.set('displayName', name);
    }
    if (u.get('email')) u.set('email', String(u.get('email')).trim().toLowerCase());
    if (!u.existed() && u.get('username')) u.set('username', String(u.get('username')).trim().toLowerCase());
  });

  // New users: link any invitations that were sent to their email before they registered.
  Parse.Cloud.afterSave(Parse.User, async (req) => {
    if (req.original) return; // only on create
    const u = req.object;
    const addr = (u.get('email') || '').toLowerCase();
    if (!addr) return;
    const pending = await new Parse.Query('TripMember').equalTo('email', addr).doesNotExist('user').find(M);
    pending.forEach((m) => m.set('user', u));
    if (pending.length) await Parse.Object.saveAll(pending, M);
  });

  // Keep Notification dedupe keys unique even if two jobs race.
  Parse.Cloud.beforeSave('Notification', async (req) => {
    const n = req.object;
    if (n.existed() || !n.get('dedupeKey')) return;
    const dup = await new Parse.Query('Notification')
      .equalTo('recipient', n.get('recipient'))
      .equalTo('dedupeKey', n.get('dedupeKey'))
      .first(M);
    if (dup) throw new Parse.Error(Parse.Error.DUPLICATE_VALUE, 'Duplicate notification.');
  });
}

module.exports = { register };
