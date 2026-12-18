'use strict';
/**
 * Admin-panel Cloud Functions. Every function starts with requireAdmin(), which
 * checks membership of the 'admin' Role on the server — the web client is never trusted.
 */
const { str, num, fail } = require('../lib/util');
const S = require('../lib/serialize');
const { M, requireAdmin } = require('../lib/access');
const { notifyUser } = require('../lib/push');
const { getSettings, updateSettings, DEFAULTS } = require('../lib/settings');
const { logAdmin } = require('./adminlog');

const DAY = 24 * 60 * 60 * 1000;
const iso = S.iso;

function userRow(u) {
  return {
    id: u.id,
    email: u.get('email') || u.get('username'),
    displayName: u.get('displayName') || '',
    disabled: !!u.get('disabled'),
    emailVerified: !!u.get('emailVerified'),
    createdAt: iso(u.createdAt),
  };
}

function register() {
  Parse.Cloud.define('adminCheck', async (req) => {
    const admin = await requireAdmin(req);
    return { ok: true, displayName: admin.get('displayName') || admin.get('email') };
  });

  Parse.Cloud.define('adminStats', async (req) => {
    await requireAdmin(req);
    const since = new Date(Date.now() - 7 * DAY);
    const [users, disabled, trips, notifications, sent7, failed7, apiCalls24, apiFail24, tokens] = await Promise.all([
      new Parse.Query(Parse.User).count(M),
      new Parse.Query(Parse.User).equalTo('disabled', true).count(M),
      new Parse.Query('Trip').count(M),
      new Parse.Query('Notification').count(M),
      new Parse.Query('Notification').greaterThan('createdAt', since).containedIn('deliveryStatus', ['sent', 'delivered']).count(M),
      new Parse.Query('Notification').greaterThan('createdAt', since).equalTo('deliveryStatus', 'failed').count(M),
      new Parse.Query('APILog').greaterThan('createdAt', new Date(Date.now() - DAY)).count(M),
      new Parse.Query('APILog').greaterThan('createdAt', new Date(Date.now() - DAY)).equalTo('ok', false).count(M),
      new Parse.Query('DeviceToken').equalTo('active', true).count(M),
    ]);
    return { users, disabled, trips, notifications, sent7, failed7, apiCalls24, apiFail24, activeDevices: tokens };
  });

  Parse.Cloud.define('adminListUsers', async (req) => {
    await requireAdmin(req);
    const page = num(req.params.page, 'page', { min: 0, max: 1000, integer: true, optional: true }) || 0;
    const q = new Parse.Query(Parse.User).descending('createdAt').limit(25).skip(page * 25);
    if (req.params.search) q.matches('email', String(req.params.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [rows, total] = await Promise.all([q.find(M), q.count(M)]);
    return { users: rows.map(userRow), total, page };
  });

  Parse.Cloud.define('adminSetUserDisabled', async (req) => {
    const admin = await requireAdmin(req);
    if (req.params.confirm !== true) fail('Confirmation required.');
    const u = await new Parse.Query(Parse.User).get(req.params.userId, M).catch(() => null);
    if (!u) fail('User not found.', Parse.Error.OBJECT_NOT_FOUND);
    if (u.id === admin.id) fail('You cannot disable your own account.');
    const disabled = !!req.params.disabled;
    u.set('disabled', disabled);
    await u.save(null, M);
    if (disabled) {
      // Revoke sessions so the user is signed out immediately.
      const sessions = await new Parse.Query(Parse.Session).equalTo('user', u).find(M);
      if (sessions.length) await Parse.Object.destroyAll(sessions, M);
      const tokens = await new Parse.Query('DeviceToken').equalTo('user', u).find(M);
      tokens.forEach((t) => t.set('active', false));
      if (tokens.length) await Parse.Object.saveAll(tokens, M);
    }
    await logAdmin(admin, disabled ? 'disable_user' : 'enable_user', { userId: u.id, email: u.get('email') });
    return { user: userRow(u) };
  });

  Parse.Cloud.define('adminListTrips', async (req) => {
    await requireAdmin(req);
    const page = num(req.params.page, 'page', { min: 0, max: 1000, integer: true, optional: true }) || 0;
    const q = new Parse.Query('Trip').include(['owner', 'destination']).descending('createdAt').limit(25).skip(page * 25);
    const [rows, total] = await Promise.all([q.find(M), q.count(M)]);
    // Metadata only — admins don't need expense line items.
    return {
      total,
      page,
      trips: rows.map((t) => ({
        id: t.id,
        title: t.get('title'),
        owner: t.get('owner')?.get('email') || t.get('owner')?.id,
        destination: t.get('destination')?.get('name'),
        country: t.get('destination')?.get('country'),
        startDate: t.get('startDate'),
        endDate: t.get('endDate'),
        currency: t.get('currency'),
        hasItinerary: !!t.get('itineraryGeneratedAt'),
        createdAt: iso(t.createdAt),
      })),
    };
  });

  Parse.Cloud.define('adminBroadcast', async (req) => {
    const admin = await requireAdmin(req);
    if (req.params.confirm !== true) fail('Confirmation required before broadcasting.');
    const title = str(req.params.title, 'Title', { max: 80 });
    const body = str(req.params.body, 'Message', { max: 240 });
    const users = await new Parse.Query(Parse.User).notEqualTo('disabled', true).select(['objectId']).limit(5000).find(M);
    const broadcastId = `${Date.now()}`;
    let sent = 0;
    for (const u of users) {
      const n = await notifyUser(u.id, { type: 'admin_message', title, body, url: '/notifications', sentBy: admin, dedupeKey: `broadcast:${broadcastId}` });
      if (n) sent++;
    }
    await logAdmin(admin, 'broadcast', { title, recipients: sent });
    return { recipients: sent };
  });

  Parse.Cloud.define('adminApiLogs', async (req) => {
    await requireAdmin(req);
    const q = new Parse.Query('APILog').descending('createdAt').limit(100);
    if (req.params.api) q.equalTo('api', String(req.params.api));
    if (req.params.onlyFailures) q.equalTo('ok', false);
    const rows = await q.find(M);
    // Usage summary for the last 24 h, per API.
    const recent = await new Parse.Query('APILog').greaterThan('createdAt', new Date(Date.now() - DAY)).select(['api', 'ok', 'durationMs']).limit(10000).find(M);
    const summary = {};
    for (const r of recent) {
      const s = (summary[r.get('api')] = summary[r.get('api')] || { calls: 0, failures: 0, totalMs: 0 });
      s.calls++;
      if (!r.get('ok')) s.failures++;
      s.totalMs += r.get('durationMs') || 0;
    }
    return {
      logs: rows.map((r) => ({ id: r.id, api: r.get('api'), url: r.get('url'), status: r.get('status'), ok: r.get('ok'), durationMs: r.get('durationMs'), error: r.get('error') || null, at: iso(r.createdAt) })),
      summary: Object.entries(summary).map(([api, s]) => ({ api, calls: s.calls, failures: s.failures, avgMs: Math.round(s.totalMs / s.calls) })),
    };
  });

  Parse.Cloud.define('adminNotificationHistory', async (req) => {
    await requireAdmin(req);
    const q = new Parse.Query('Notification').include('recipient').descending('createdAt').limit(100);
    if (req.params.status) q.equalTo('deliveryStatus', String(req.params.status));
    if (req.params.type) q.equalTo('type', String(req.params.type));
    const rows = await q.find(M);
    return {
      notifications: rows.map((n) => ({
        ...S.notification(n),
        recipient: n.get('recipient')?.get('email') || n.get('recipient')?.id,
        tickets: (n.get('tickets') || []).map((t) => ({ status: t.status, receipt: t.receipt || null, error: t.error || t.receiptError || null })),
        error: n.get('error') || null,
      })),
    };
  });

  Parse.Cloud.define('adminGetSettings', async (req) => {
    await requireAdmin(req);
    const logs = await new Parse.Query('AdminLog').include('admin').descending('createdAt').limit(30).find(M);
    return {
      settings: await getSettings(),
      defaults: DEFAULTS,
      auditLog: logs.map((l) => ({ id: l.id, admin: l.get('admin')?.get('email'), action: l.get('action'), details: l.get('details'), at: iso(l.createdAt) })),
    };
  });

  Parse.Cloud.define('adminUpdateSettings', async (req) => {
    const admin = await requireAdmin(req);
    const p = req.params.settings || {};
    const patch = {};
    if (p.defaultDailyActivityLimit !== undefined) patch.defaultDailyActivityLimit = num(p.defaultDailyActivityLimit, 'Default activities per day', { min: 1, max: 8, integer: true });
    if (p.cacheTtlHours !== undefined) patch.cacheTtlHours = num(p.cacheTtlHours, 'Cache TTL', { min: 1, max: 168, integer: true });
    if (p.rainProbabilityThreshold !== undefined) patch.rainProbabilityThreshold = num(p.rainProbabilityThreshold, 'Rain threshold', { min: 10, max: 100, integer: true });
    if (p.budgetWarningPercent !== undefined) patch.budgetWarningPercent = num(p.budgetWarningPercent, 'Budget warning %', { min: 50, max: 100, integer: true });
    if (p.maintenanceMessage !== undefined) patch.maintenanceMessage = str(p.maintenanceMessage, 'Maintenance message', { min: 0, max: 200, optional: true }) || '';
    if (p.simulateApiFailure !== undefined) {
      const allowed = ['open-meteo', 'open-meteo-geocoding', 'mediawiki', 'frankfurter', 'nager-date', 'overpass'];
      if (!Array.isArray(p.simulateApiFailure)) fail('simulateApiFailure must be a list.');
      patch.simulateApiFailure = p.simulateApiFailure.filter((a) => allowed.includes(a));
    }
    const settings = await updateSettings(patch);
    await logAdmin(admin, 'update_settings', patch);
    return { settings };
  });

  // Public, read-only subset for the mobile app (e.g. a maintenance banner).
  Parse.Cloud.define('getPublicConfig', async () => {
    const s = await getSettings();
    return { maintenanceMessage: s.maintenanceMessage || '' };
  });
}

module.exports = { register };
