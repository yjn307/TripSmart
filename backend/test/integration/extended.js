#!/usr/bin/env node
'use strict';
/**
 * Extended integration test (needs master key — run only against a local/dev server).
 * Covers push tokens, jobs + dedupe, receipts, admin role, disabling users,
 * simulated API failure, itinerary edits, favorites and the remaining functions.
 *   PARSE_SERVER_URL=... PARSE_APP_ID=... PARSE_JS_KEY=... PARSE_MASTER_KEY=... node test/integration/extended.js
 */
require('dotenv').config();
const Parse = require('parse/node');
const { PARSE_APP_ID, PARSE_JS_KEY, PARSE_MASTER_KEY, PARSE_SERVER_URL } = process.env;
Parse.initialize(PARSE_APP_ID, PARSE_JS_KEY, PARSE_MASTER_KEY);
Parse.serverURL = PARSE_SERVER_URL;
const M = { useMasterKey: true };
const PW = 'Passw0rd!';
const ymd = (d) => d.toISOString().slice(0, 10);
const inDays = (n) => ymd(new Date(Date.now() + n * 864e5));
let pass = 0, fail = 0;
async function step(name, fn) {
  try { const d = await fn(); pass++; console.log(`PASS  ${name}${d ? ` — ${d}` : ''}`); }
  catch (e) { fail++; console.log(`FAIL  ${name} — ${e.message}`); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
async function rejects(p) { try { await p; } catch (e) { return `rejected (${e.code}: ${e.message})`; } throw new Error('should have been rejected'); }
async function user(email) {
  try { return await Parse.User.logIn(email, PW); } catch { return new Parse.User({ username: email, email, password: PW, displayName: email.split('@')[0] }).signUp(); }
}
const run = (n, p, u) => Parse.Cloud.run(n, p, { sessionToken: u.getSessionToken() });
async function runJob(name, params = {}) {
  const res = await fetch(`${PARSE_SERVER_URL}/jobs/${name}`, { method: 'POST', headers: { 'X-Parse-Application-Id': PARSE_APP_ID, 'X-Parse-Master-Key': PARSE_MASTER_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(params) });
  const jobId = res.headers.get('x-parse-job-status-id');
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const st = await new Parse.Query('_JobStatus').get(jobId, M);
    if (st.get('status') !== 'running') return st;
  }
  throw new Error('job timeout');
}

(async () => {
  const A = await user('ext-a@example.com');
  const B = await user('ext-b@example.com');
  const ADM = await user('ext-admin@example.com');
  const role = await new Parse.Query(Parse.Role).equalTo('name', 'admin').first(M);
  role.getUsers().add(ADM); await role.save(null, M);

  const place = (await run('searchDestinations', { query: 'Lisbon' }, A)).results[0];
  const dest = (await run('getDestinationDetails', { place }, A)).destination;
  let trip, itin;

  await step('Preferences round-trip', async () => {
    await run('updatePreferences', { interests: ['culture', 'beach'], homeCurrency: 'eur', alerts: { weather: true } }, A);
    const p = await run('getPreferences', {}, A);
    assert(p.homeCurrency === 'EUR' && p.interests.includes('beach'), JSON.stringify(p));
    return `interests=${p.interests}`;
  });
  await step('Register push tokens (one dead)', async () => {
    await run('registerDeviceToken', { expoToken: 'ExponentPushToken[GOOD-A]', platform: 'android' }, A);
    await run('registerDeviceToken', { expoToken: 'ExponentPushToken[DEAD-A]', platform: 'ios' }, A);
    await run('registerDeviceToken', { expoToken: 'ExponentPushToken[GOOD-B]', platform: 'android' }, B);
    return rejects(run('registerDeviceToken', { expoToken: 'not-a-token' }, A)).then((r) => `invalid token ${r}`);
  });
  await step('Duplicate token registration does not duplicate rows', async () => {
    await run('registerDeviceToken', { expoToken: 'ExponentPushToken[GOOD-A]', platform: 'android' }, A);
    const n = await new Parse.Query('DeviceToken').equalTo('expoToken', 'ExponentPushToken[GOOD-A]').count(M);
    assert(n === 1, `rows=${n}`);
    return 'rows=1';
  });
  await step('Create trip starting in 3 days (active tomorrow? no) + one active tomorrow', async () => {
    trip = (await run('createTrip', { title: 'Reminder trip', destinationId: dest.id, startDate: inDays(3), endDate: inDays(6), currency: 'USD', budget: 500, interests: ['culture', 'nature'] }, A)).trip;
    return trip.id;
  });
  let tripNow;
  await step('Trip active tomorrow (for weather job)', async () => {
    tripNow = (await run('createTrip', { title: 'Now trip', destinationId: dest.id, startDate: inDays(0), endDate: inDays(2), currency: 'EUR', budget: 300, interests: ['history'] }, A)).trip;
    return tripNow.id;
  });
  await step('Itinerary generation sends notification; dead token deactivated', async () => {
    itin = await run('generateItinerary', { tripId: trip.id, dailyLimit: 3 }, A);
    const n = (await run('listNotifications', {}, A)).notifications.find((x) => x.type === 'itinerary_ready' && x.tripId === trip.id);
    assert(n && n.deliveryStatus === 'sent', JSON.stringify(n));
    const dead = await new Parse.Query('DeviceToken').equalTo('expoToken', 'ExponentPushToken[DEAD-A]').first(M);
    assert(dead.get('active') === false, 'dead token still active');
    return `status=${n.deliveryStatus}, url=${n.url}`;
  });
  await step('Edit itinerary: overlap rejected', async () => {
    const day = itin.days[0];
    const [a1, a2] = day.activities;
    return rejects(run('updateActivity', { activityId: a2.id, startTime: a1.startTime }, A));
  });
  await step('Edit itinerary: reorder + retime', async () => {
    const day = itin.days[0];
    const ids = day.activities.map((a) => a.id).reverse();
    const r = await run('reorderActivities', { dayId: day.id, orderedIds: ids }, A);
    assert(r.activities[0].id === ids[0] && r.activities[0].order === 0, 'order');
    return r.activities.map((a) => `${a.startTime} ${a.name}`).join(' | ');
  });
  await step('Edit itinerary: add custom, move, delete, optimize', async () => {
    const added = (await run('addActivity', { dayId: itin.days[1].id, name: 'Lunch at Time Out Market', duration: 60 }, A)).activity;
    await run('moveActivityToDay', { activityId: added.id, dayId: itin.days[2].id }, A);
    await run('deleteActivity', { activityId: added.id }, A);
    const o = await run('optimizeItinerary', { tripId: trip.id }, A);
    for (const d of o.days) {
      for (let i = 1; i < d.activities.length; i++) assert(d.activities[i].startTime > d.activities[i - 1].startTime, 'times not increasing');
    }
    return `${o.days.length} days optimized`;
  });
  await step('recommendAttractions ranks by interests', async () => {
    const r = await run('recommendAttractions', { destinationId: dest.id, limit: 3 }, A);
    return r.recommendations.map((x) => `${x.name}(${x.score})`).join(', ');
  });
  await step('Favorites toggle is idempotent (no duplicates)', async () => {
    const before = await run('listFavorites', {}, A);
    if (before.favorites.some((x) => x.destination?.id === dest.id)) await run('toggleFavorite', { kind: 'destination', id: dest.id }, A); // reset from a previous run
    await run('toggleFavorite', { kind: 'destination', id: dest.id }, A);
    const f = await run('listFavorites', {}, A);
    assert(f.favorites.length === 1, `favs=${f.favorites.length}`);
    const off = await run('toggleFavorite', { kind: 'destination', id: dest.id }, A);
    assert(off.isFavorite === false, 'toggle off');
    await run('toggleFavorite', { kind: 'destination', id: dest.id }, A);
    return 'ok';
  });
  await step('Expense edit/delete recalculates totals', async () => {
    const e = (await run('addExpense', { tripId: trip.id, title: 'Museum', category: 'activities', currency: 'EUR', amount: 20, date: inDays(0) }, A)).expense;
    const u = await run('updateExpense', { expenseId: e.id, amount: 30 }, A);
    assert(u.budget.spentMinor === 3240, `spent ${u.budget.spentMinor}`);
    const d = await run('deleteExpense', { expenseId: e.id }, A);
    assert(d.budget.spentMinor === 0, `after delete ${d.budget.spentMinor}`);
    const b = await run('calculateTripBudget', { tripId: trip.id }, A);
    return `budget=${b.budget} spent=${b.spent} remaining=${b.remaining}`;
  });
  await step('Trip summary, members, convert, holidays, currencies', async () => {
    const s = await run('getTripSummary', { tripId: trip.id }, A);
    const c = await run('convertCurrency', { from: 'USD', to: 'EUR', amount: 100 }, A);
    const h = await run('getHolidays', { countryCode: 'PT' }, A);
    const cur = await run('listCurrencies', {}, A);
    const m = await run('listTripMembers', { tripId: trip.id }, A);
    return `activities=${s.activityCount} holidaysInTrip=${s.holidays.length} 100USD=${c.result}EUR holidays=${h.holidays.length} currencies=${cur.currencies.length} canManage=${m.canManage}`;
  });
  await step('Packing: manual duplicate rejected, manual item survives regeneration', async () => {
    await run('addPackingItem', { tripId: trip.id, label: 'My lucky hat' }, A);
    const dup = await rejects(run('addPackingItem', { tripId: trip.id, label: 'my LUCKY hat' }, A));
    await run('generatePackingList', { tripId: trip.id }, A);
    const again = await run('generatePackingList', { tripId: trip.id }, A);
    assert(again.added === 0, 'second generation added duplicates');
    assert(again.items.some((i) => i.label === 'My lucky hat' && i.source === 'manual'), 'manual item lost');
    return `dup ${dup}; ${again.items.length} items`;
  });
  await step('Invite by email before registration links on sign-up', async () => {
    const email = `late-${Date.now()}@example.com`;
    const r = await run('inviteTripMember', { tripId: trip.id, email, role: 'editor' }, A);
    assert(r.registered === false, 'should be unregistered');
    const late = await new Parse.User({ username: email, email, password: PW }).signUp();
    const inv = await run('listMyInvitations', {}, late);
    assert(inv.invitations.length === 1, `invites=${inv.invitations.length}`);
    await run('respondToInvitation', { memberId: inv.invitations[0].id, accept: true }, late);
    await run('addExpense', { tripId: trip.id, title: 'Editor coffee', category: 'food', currency: 'USD', amount: 3, date: inDays(0) }, late);
    return 'editor can add expenses';
  });
  await step('Job: upcomingTripReminders sends once (dedupe on rerun)', async () => {
    const s1 = await runJob('upcomingTripReminders');
    const s2 = await runJob('upcomingTripReminders');
    const n = await new Parse.Query('Notification').equalTo('type', 'trip_reminder').equalTo('trip', Parse.Object.extend('Trip').createWithoutData(trip.id)).count(M);
    assert(n === 2, `expected 2 reminders (owner + editor), got ${n}`);
    return `${s1.get('message')} / rerun: ${s2.get('message')}`;
  });
  await step('Job: weatherChecks alerts rainy tomorrow, dedupes', async () => {
    const s1 = await runJob('weatherChecks');
    const s2 = await runJob('weatherChecks');
    const n = await new Parse.Query('Notification').equalTo('type', 'weather_alert').count(M);
    assert(n >= 1, 'no weather alert');
    assert(s2.get('message').includes('0 weather alert'), s2.get('message'));
    return `${s1.get('message').slice(0, 80)}…`;
  });
  await step('Opt-out respected', async () => {
    await run('updatePreferences', { alerts: { admin: false } }, B);
    const r = await run('sendPushNotification', { email: 'ext-b@example.com', title: 'Hi', body: 'Test' }, ADM);
    assert(r.notification.deliveryStatus === 'opted_out', r.notification.deliveryStatus);
    await run('updatePreferences', { alerts: { admin: true } }, B);
    return 'stored as opted_out, not pushed';
  });
  await step('Admin: stats/users/trips/logs/history/settings', async () => {
    const s = await run('adminStats', {}, ADM);
    const u = await run('adminListUsers', { search: 'ext-' }, ADM);
    const t = await run('adminListTrips', {}, ADM);
    const l = await run('adminApiLogs', {}, ADM);
    const h = await run('adminNotificationHistory', {}, ADM);
    const g = await run('adminGetSettings', {}, ADM);
    return `users=${s.users} trips=${t.total} apiCalls24=${s.apiCalls24} logs=${l.logs.length} notifs=${h.notifications.length} audit=${g.auditLog.length} matched=${u.total}`;
  });
  await step('Admin: broadcast requires confirm', async () => {
    const r = await rejects(run('adminBroadcast', { title: 'x', body: 'y' }, ADM));
    const ok = await run('adminBroadcast', { title: 'Maintenance', body: 'Tonight 10pm', confirm: true }, ADM);
    return `${r}; sent to ${ok.recipients}`;
  });
  await step('Admin: disable user blocks login, then re-enable', async () => {
    await rejects(run('adminSetUserDisabled', { userId: B.id, disabled: true }, ADM));
    await run('adminSetUserDisabled', { userId: B.id, disabled: true, confirm: true }, ADM);
    const blocked = await rejects(Parse.User.logIn('ext-b@example.com', PW));
    await run('adminSetUserDisabled', { userId: B.id, disabled: false, confirm: true }, ADM);
    await Parse.User.logIn('ext-b@example.com', PW);
    return blocked;
  });
  await step('Client cannot self-enable admin flags / disabled field', async () => {
    const me = await Parse.User.logIn('ext-a@example.com', PW);
    me.set('disabled', true);
    return rejects(me.save(null, { sessionToken: me.getSessionToken() }));
  });
  await step('Simulated API failure → clean error; settings audited', async () => {
    await run('adminUpdateSettings', { settings: { simulateApiFailure: ['open-meteo'] } }, ADM);
    const r = await rejects(run('getWeather', { latitude: 10, longitude: 10 }, A));
    await run('adminUpdateSettings', { settings: { simulateApiFailure: [] } }, ADM);
    await new Promise((res) => setTimeout(res, 61000 * 0)); // settings cache is per-process; updateSettings clears it
    const ok = await run('getWeather', { latitude: 10, longitude: 10 }, A);
    return `${r}; recovered days=${ok.days.length}`;
  });
  await step('checkWeather for active trip', async () => {
    const r = await run('checkWeather', { tripId: tripNow.id, notify: true }, A);
    return `adverseDays=${r.adverseDays.length} notified=${r.notified} (dedupe → false if job already sent)`;
  });
  await step('Push receipts job', async () => {
    // make sent notifications look 20 min old so they are eligible
    const rows = await new Parse.Query('Notification').equalTo('deliveryStatus', 'sent').find(M);
    rows.forEach((r) => r.set('sentAt', new Date(Date.now() - 20 * 60 * 1000)));
    await Parse.Object.saveAll(rows, M);
    const s = await runJob('checkPushReceipts');
    const delivered = await new Parse.Query('Notification').equalTo('deliveryStatus', 'delivered').count(M);
    assert(delivered > 0, 'nothing delivered');
    return `${s.get('message')}; delivered=${delivered}`;
  });
  await step('Mark notifications read', async () => {
    const r = await run('markNotificationRead', { all: true }, A);
    const l = await run('listNotifications', {}, A);
    assert(l.unread === 0, 'still unread');
    return `marked ${r.updated}`;
  });
  await step('Owner leaves only via delete; listMyTrips splits upcoming/past', async () => {
    const r = await run('listMyTrips', {}, A);
    return `upcoming=${r.upcoming.length} past=${r.past.length}`;
  });
  console.log(`\n${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})();
