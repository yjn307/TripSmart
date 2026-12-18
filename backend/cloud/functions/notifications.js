'use strict';
const { requireUser, str, oneOf, strList, currency, addDays, todayYmd, fail } = require('../lib/util');
const S = require('../lib/serialize');
const { M, requireAdmin, getTripForUser, tripRecipients } = require('../lib/access');
const { notifyUser, notifyMany, TYPES } = require('../lib/push');
const apis = require('../lib/apis');
const { INTERESTS } = require('../lib/itinerary');
const { logAdmin } = require('./adminlog');

const TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;
const ALERT_KEYS = Object.values(TYPES);
const EXTRA_INTERESTS = ['beach', 'hiking', 'business', 'photography'];

async function getPrefs(user) {
  let p = await new Parse.Query('UserPreferences').equalTo('user', user).first(M);
  if (!p) {
    p = new Parse.Object('UserPreferences');
    p.setACL(new Parse.ACL(user));
    p.set({ user, interests: [], homeCurrency: 'USD', alerts: Object.fromEntries(ALERT_KEYS.map((k) => [k, true])), onboarded: false });
    await p.save(null, M);
  }
  return p;
}

/** Look at tomorrow's forecast for a trip; returns adverse info or null. */
async function adverseTomorrow(trip) {
  const dest = trip.get('destination');
  const tomorrow = addDays(todayYmd(), 1);
  const f = await apis.getForecast(dest.get('latitude'), dest.get('longitude'));
  const day = f.data.days.find((d) => d.date === tomorrow);
  if (!day || !(await apis.isRainy(day))) return null;
  return { date: tomorrow, summary: day.summary, precipProb: day.precipProb, destination: dest.get('name') };
}

function register() {
  Parse.Cloud.define('registerDeviceToken', async (req) => {
    const user = requireUser(req);
    const token = str(req.params.expoToken, 'expoToken', { max: 200 });
    if (!TOKEN_RE.test(token)) fail('That is not a valid Expo push token.');
    const platform = oneOf(req.params.platform, 'platform', ['ios', 'android', 'web'], { optional: true, fallback: 'android' });
    // One row per physical token — re-assign if the device changed account (prevents duplicates).
    let t = await new Parse.Query('DeviceToken').equalTo('expoToken', token).first(M);
    if (!t) t = new Parse.Object('DeviceToken');
    t.setACL(new Parse.ACL());
    t.set({ user, expoToken: token, platform, active: true, lastSeenAt: new Date() });
    await t.save(null, M);
    return { registered: true };
  });

  Parse.Cloud.define('unregisterDeviceToken', async (req) => {
    const user = requireUser(req);
    const t = await new Parse.Query('DeviceToken').equalTo('expoToken', req.params.expoToken).equalTo('user', user).first(M);
    if (t) {
      t.set('active', false);
      await t.save(null, M);
    }
    return { ok: true };
  });

  Parse.Cloud.define('listNotifications', async (req) => {
    const user = requireUser(req);
    const rows = await new Parse.Query('Notification').equalTo('recipient', user).descending('createdAt').limit(100).find(M);
    return { notifications: rows.map(S.notification), unread: rows.filter((r) => !r.get('readAt')).length };
  });

  Parse.Cloud.define('markNotificationRead', async (req) => {
    const user = requireUser(req);
    const q = new Parse.Query('Notification').equalTo('recipient', user).doesNotExist('readAt');
    if (!req.params.all) q.equalTo('objectId', str(req.params.notificationId, 'notificationId', { max: 40 }));
    const rows = await q.limit(500).find(M);
    rows.forEach((r) => r.set('readAt', new Date()));
    if (rows.length) await Parse.Object.saveAll(rows, M);
    return { updated: rows.length };
  });

  Parse.Cloud.define('getPreferences', async (req) => {
    const user = requireUser(req);
    const p = await getPrefs(user);
    return {
      interests: p.get('interests') || [],
      homeCurrency: p.get('homeCurrency') || 'USD',
      alerts: { ...Object.fromEntries(ALERT_KEYS.map((k) => [k, true])), ...(p.get('alerts') || {}) },
      onboarded: !!p.get('onboarded'),
      availableInterests: [...INTERESTS, ...EXTRA_INTERESTS],
    };
  });

  Parse.Cloud.define('updatePreferences', async (req) => {
    const user = requireUser(req);
    const p = await getPrefs(user);
    if (req.params.interests !== undefined) p.set('interests', strList(req.params.interests, 'Interests', { allowed: [...INTERESTS, ...EXTRA_INTERESTS] }));
    if (req.params.homeCurrency !== undefined) p.set('homeCurrency', currency(req.params.homeCurrency));
    if (req.params.alerts !== undefined) {
      const alerts = { ...(p.get('alerts') || {}) };
      for (const k of ALERT_KEYS) if (typeof req.params.alerts[k] === 'boolean') alerts[k] = req.params.alerts[k];
      p.set('alerts', alerts);
    }
    if (req.params.onboarded !== undefined) p.set('onboarded', !!req.params.onboarded);
    await p.save(null, M);
    return { ok: true };
  });

  // Cloud Function #5: detect adverse forecast conditions for a trip (also used by the scheduled job).
  Parse.Cloud.define('checkWeather', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'view');
    const dest = trip.get('destination');
    const f = await apis.getForecast(dest.get('latitude'), dest.get('longitude'));
    const days = [];
    for (const d of f.data.days) {
      if (d.date >= trip.get('startDate') && d.date <= trip.get('endDate') && (await apis.isRainy(d))) days.push(d);
    }
    let notified = false;
    if (req.params.notify) {
      const adverse = await adverseTomorrow(trip);
      if (adverse) {
        const sent = await notifyMany(await tripRecipients(trip), (uid) => ({
          type: 'weather_alert',
          title: `Rain expected tomorrow in ${adverse.destination}`,
          body: `${adverse.summary}${adverse.precipProb != null ? ` (${adverse.precipProb}% chance)` : ''}. Consider indoor activities.`,
          url: `/trip/${trip.id}/itinerary`,
          tripId: trip.id,
          dedupeKey: `rain:${trip.id}:${adverse.date}:${uid}`,
        }));
        notified = sent.length > 0;
      }
    }
    return { adverseDays: days, fetchedAt: f.fetchedAt, notified, withinForecast: f.data.days.some((d) => d.date >= trip.get('startDate')) };
  });

  // Cloud Function #8: authorised push dispatch with logging (admins only for custom alerts).
  Parse.Cloud.define('sendPushNotification', async (req) => {
    const admin = await requireAdmin(req);
    const title = str(req.params.title, 'Title', { max: 80 });
    const body = str(req.params.body, 'Message', { max: 240 });
    let target;
    if (req.params.userId) target = await new Parse.Query(Parse.User).get(req.params.userId, M).catch(() => null);
    else if (req.params.email) target = await new Parse.Query(Parse.User).equalTo('email', String(req.params.email).toLowerCase()).first(M);
    if (!target) fail('Recipient not found.', Parse.Error.OBJECT_NOT_FOUND);
    const n = await notifyUser(target.id, {
      type: 'admin_message',
      title,
      body,
      url: req.params.url || '/notifications',
      sentBy: admin,
      dedupeKey: req.params.dedupeKey || null,
    });
    await logAdmin(admin, 'send_push', { userId: target.id, title });
    return { notification: n ? S.notification(n) : null, deduplicated: !n };
  });
}

module.exports = { register, adverseTomorrow, getPrefs };
