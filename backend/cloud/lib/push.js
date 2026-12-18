'use strict';
/**
 * Notification pipeline:
 *  1. dedupe on (recipient, dedupeKey)
 *  2. store Notification history row (always, so the in-app center works)
 *  3. respect the user's opt-outs (UserPreferences.alerts[type])
 *  4. send through the Expo Push API to all active DeviceTokens
 *  5. deactivate tokens Expo reports as DeviceNotRegistered
 *  6. later, checkReceipts() reads Expo receipts and updates delivery status
 */
const { fetchJson } = require('./http');
const { M } = require('./access');

const EXPO_SEND = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS = 'https://exp.host/--/api/v2/push/getReceipts';

// type → preference key
const TYPES = {
  trip_reminder: 'tripReminders',
  weather_alert: 'weather',
  budget_warning: 'budget',
  trip_invitation: 'invitations',
  itinerary_ready: 'itinerary',
  admin_message: 'admin',
};

function expoHeaders() {
  const h = { 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip, deflate' };
  if (process.env.EXPO_ACCESS_TOKEN) h.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  return h;
}

async function userAllows(userPtr, type) {
  const prefs = await new Parse.Query('UserPreferences').equalTo('user', userPtr).first(M);
  const alerts = (prefs && prefs.get('alerts')) || {};
  const key = TYPES[type];
  return alerts[key] !== false; // default: opted in
}

/**
 * Notify one user. Returns the Notification object, or null when deduplicated.
 * @param {string} userId
 * @param {{type:string,title:string,body:string,url?:string,tripId?:string,dedupeKey?:string,sentBy?:Parse.User}} n
 */
async function notifyUser(userId, n) {
  if (!TYPES[n.type]) throw new Error(`Unknown notification type ${n.type}`);
  const recipient = Parse.User.createWithoutData(userId);

  if (n.dedupeKey) {
    const dup = await new Parse.Query('Notification')
      .equalTo('recipient', recipient)
      .equalTo('dedupeKey', n.dedupeKey)
      .first(M);
    if (dup) return null;
  }

  const notif = new Parse.Object('Notification');
  const acl = new Parse.ACL();
  acl.setReadAccess(userId, true); // recipient can read; updates go through markNotificationRead
  notif.setACL(acl);
  notif.set({
    recipient,
    type: n.type,
    title: n.title,
    message: n.body,
    url: n.url || null,
    dedupeKey: n.dedupeKey || null,
    readAt: null,
    deliveryStatus: 'pending',
    tickets: [],
  });
  if (n.tripId) notif.set('trip', Parse.Object.extend('Trip').createWithoutData(n.tripId));
  if (n.sentBy) notif.set('sentBy', n.sentBy);
  try {
    await notif.save(null, M);
  } catch (e) {
    if (e.code === Parse.Error.DUPLICATE_VALUE) return null; // lost a race with another job run
    throw e;
  }

  if (!(await userAllows(recipient, n.type))) {
    notif.set('deliveryStatus', 'opted_out');
    await notif.save(null, M);
    return notif;
  }

  const tokens = await new Parse.Query('DeviceToken').equalTo('user', recipient).equalTo('active', true).find(M);
  if (!tokens.length) {
    notif.set('deliveryStatus', 'no_devices');
    await notif.save(null, M);
    return notif;
  }

  const messages = tokens.map((t) => ({
    to: t.get('expoToken'),
    title: n.title,
    body: n.body,
    sound: 'default',
    channelId: 'default',
    data: { url: n.url || '/notifications', notificationId: notif.id, type: n.type },
  }));

  let tickets = [];
  try {
    const res = await fetchJson('expo-push', {
      url: EXPO_SEND,
      method: 'POST',
      headers: expoHeaders(),
      body: JSON.stringify(messages),
    });
    tickets = (res.data || []).map((tk, i) => ({
      token: messages[i].to,
      status: tk.status,
      ticketId: tk.id || null,
      error: tk.details?.error || (tk.status === 'error' ? tk.message : null),
    }));
  } catch (e) {
    notif.set('deliveryStatus', 'failed');
    notif.set('error', String(e.message).slice(0, 300));
    await notif.save(null, M);
    return notif;
  }

  // Invalid tokens → deactivate so we stop sending to them.
  for (const tk of tickets) {
    if (tk.error === 'DeviceNotRegistered') {
      const t = tokens.find((x) => x.get('expoToken') === tk.token);
      if (t) {
        t.set('active', false);
        await t.save(null, M);
      }
    }
  }
  const anyOk = tickets.some((t) => t.status === 'ok');
  notif.set('tickets', tickets);
  notif.set('deliveryStatus', anyOk ? 'sent' : 'failed');
  notif.set('sentAt', new Date());
  await notif.save(null, M);
  return notif;
}

async function notifyMany(userIds, build) {
  const out = [];
  for (const id of userIds) {
    const n = typeof build === 'function' ? build(id) : build;
    out.push(await notifyUser(id, n));
  }
  return out.filter(Boolean);
}

/** Check Expo push receipts for notifications sent in the last 24 h that are still 'sent'. */
async function checkReceipts() {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const rows = await new Parse.Query('Notification')
    .equalTo('deliveryStatus', 'sent')
    .greaterThan('sentAt', since)
    .lessThan('sentAt', new Date(Date.now() - 15 * 60 * 1000)) // Expo recommends waiting ~15 min
    .limit(300)
    .find(M);
  const ids = rows.flatMap((r) => (r.get('tickets') || []).map((t) => t.ticketId).filter(Boolean));
  if (!ids.length) return { checked: 0 };

  const receipts = {};
  for (let i = 0; i < ids.length; i += 300) {
    const res = await fetchJson('expo-push', {
      url: EXPO_RECEIPTS,
      method: 'POST',
      headers: expoHeaders(),
      body: JSON.stringify({ ids: ids.slice(i, i + 300) }),
    });
    Object.assign(receipts, res.data || {});
  }

  let updated = 0;
  for (const row of rows) {
    const tickets = (row.get('tickets') || []).map((t) => {
      const r = t.ticketId && receipts[t.ticketId];
      return r ? { ...t, receipt: r.status, receiptError: r.details?.error || r.message || null } : t;
    });
    for (const t of tickets) {
      if (t.receiptError === 'DeviceNotRegistered') {
        const tok = await new Parse.Query('DeviceToken').equalTo('expoToken', t.token).first(M);
        if (tok) {
          tok.set('active', false);
          await tok.save(null, M);
        }
      }
    }
    const withReceipt = tickets.filter((t) => t.receipt);
    if (withReceipt.length) {
      row.set('tickets', tickets);
      row.set('deliveryStatus', withReceipt.some((t) => t.receipt === 'ok') ? 'delivered' : 'failed');
      await row.save(null, M);
      updated++;
    }
  }
  return { checked: rows.length, updated };
}

module.exports = { TYPES, notifyUser, notifyMany, checkReceipts };
