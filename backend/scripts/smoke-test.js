#!/usr/bin/env node
'use strict';
/**
 * End-to-end acceptance smoke test against your live Back4App app.
 * Uses only the JavaScript key + normal user sessions (no master key), exactly like the mobile app.
 *   cd backend && npm run smoke
 * Paste the output into docs/TEST_RESULTS.md as evidence.
 */
require('dotenv').config();
const Parse = require('parse/node');

const { PARSE_APP_ID, PARSE_JS_KEY, PARSE_SERVER_URL = 'https://parseapi.back4app.com/', SMOKE_USER_A, SMOKE_USER_B, SMOKE_PASSWORD } = process.env;
Parse.initialize(PARSE_APP_ID, PARSE_JS_KEY);
Parse.serverURL = PARSE_SERVER_URL;

const results = [];
async function step(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - t, detail });
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t, detail: e.message });
    console.log(`FAIL  ${name} — ${e.message}`);
  }
}
async function expectReject(promise, label) {
  try {
    await promise;
  } catch (e) {
    return `rejected as expected (${e.code}: ${e.message})`;
  }
  throw new Error(`${label} should have been rejected`);
}
async function login(email) {
  try {
    return await Parse.User.logIn(email, SMOKE_PASSWORD);
  } catch (e) {
    const u = new Parse.User({ username: email, email, password: SMOKE_PASSWORD, displayName: email.split('@')[0] });
    return u.signUp();
  }
}
const run = (name, params, user) => Parse.Cloud.run(name, params, { sessionToken: user.getSessionToken() });
const ymd = (d) => d.toISOString().slice(0, 10);

(async () => {
  let A, B, dest, trip;
  await step('Register / sign in user A', async () => { A = await login(SMOKE_USER_A); return A.id; });
  await step('Register / sign in user B', async () => { B = await login(SMOKE_USER_B); return B.id; });
  await step('Search a real destination (Open-Meteo Geocoding)', async () => {
    const r = await run('searchDestinations', { query: 'Lisbon' }, A);
    if (!r.results.length) throw new Error('no results');
    const place = r.results[0];
    const d = await run('getDestinationDetails', { place }, A);
    dest = d.destination;
    return `${dest.name}, ${dest.country}; wiki=${!!d.wiki} weather=${!!d.weather} holidays=${d.holidays ? d.holidays.upcoming.length : 'n/a'}`;
  });
  await step('Attractions from Overpass', async () => {
    const r = await run('getAttractions', { destinationId: dest.id }, A);
    return `${r.attractions.length} attractions (fetched ${r.fetchedAt})`;
  });
  await step('Create trip', async () => {
    const start = new Date(Date.now() + 5 * 864e5);
    const end = new Date(Date.now() + 8 * 864e5);
    const r = await run('createTrip', { title: 'Smoke test trip', destinationId: dest.id, startDate: ymd(start), endDate: ymd(end), currency: 'USD', budget: 100, interests: ['culture', 'history'] }, A);
    trip = r.trip;
    return trip.id;
  });
  await step('Generate multi-day itinerary', async () => {
    const r = await run('generateItinerary', { tripId: trip.id, dailyLimit: 3 }, A);
    return `${r.stats.days} days, ${r.stats.activities} activities, rainy=${r.stats.rainyDays}`;
  });
  await step('Itinerary persisted (re-read)', async () => {
    const r = await run('getItinerary', { tripId: trip.id }, A);
    if (!r.days.length) throw new Error('no days stored');
    return `${r.days.length} days stored`;
  });
  await step('Add EUR expense, converted to USD', async () => {
    const r = await run('addExpense', { tripId: trip.id, title: 'Dinner', category: 'food', currency: 'EUR', amount: 50, date: ymd(new Date()) }, A);
    return `50 EUR → ${r.expense.converted} USD @ ${r.expense.rate}; spent ${r.budget.percent}%`;
  });
  await step('Cross 80% budget threshold', async () => {
    const r = await run('addExpense', { tripId: trip.id, title: 'Hotel', category: 'lodging', currency: 'USD', amount: 40, date: ymd(new Date()) }, A);
    const n = await run('listNotifications', {}, A);
    const warn = n.notifications.filter((x) => x.type === 'budget_warning' && x.tripId === trip.id);
    if (warn.length !== 1) throw new Error(`expected exactly 1 budget warning, got ${warn.length}`);
    return `${r.budget.percent}% used; 1 warning stored`;
  });
  await step('No duplicate warning on further spending', async () => {
    await run('addExpense', { tripId: trip.id, title: 'Taxi', category: 'transport', currency: 'USD', amount: 5, date: ymd(new Date()) }, A);
    const n = await run('listNotifications', {}, A);
    const warn = n.notifications.filter((x) => x.type === 'budget_warning' && x.tripId === trip.id);
    if (warn.length !== 1) throw new Error(`duplicate warnings: ${warn.length}`);
    return 'still exactly 1';
  });
  await step('Generate packing list', async () => {
    const r = await run('generatePackingList', { tripId: trip.id }, A);
    const first = r.items[0];
    await run('updatePackingItem', { itemId: first.id, completed: true }, A);
    const again = await run('listPackingItems', { tripId: trip.id }, A);
    if (!again.items.find((i) => i.id === first.id).completed) throw new Error('completed flag not persisted');
    return `${r.items.length} items; completed flag persisted`;
  });
  await step('User B cannot read private trip', async () => expectReject(run('getTrip', { tripId: trip.id }, B), 'getTrip'));
  await step('User B cannot list expenses', async () => expectReject(run('listExpenses', { tripId: trip.id }, B), 'listExpenses'));
  await step('Direct REST query for Trip is blocked by CLP', async () => {
    const rows = await new Parse.Query('Trip').find({ sessionToken: B.getSessionToken() }).catch((e) => e);
    if (Array.isArray(rows) && rows.length) throw new Error('trips leaked through REST');
    return Array.isArray(rows) ? 'empty' : `rejected (${rows.code})`;
  });
  let memberId;
  await step('A invites B', async () => {
    const r = await run('inviteTripMember', { tripId: trip.id, email: SMOKE_USER_B, role: 'viewer' }, A);
    memberId = r.member.id;
    return `registered=${r.registered}`;
  });
  await step('Non-owner cannot invite', async () => expectReject(run('inviteTripMember', { tripId: trip.id, email: 'x@example.com' }, B), 'invite by B'));
  await step('B accepts and can view', async () => {
    await run('respondToInvitation', { memberId, accept: true }, B);
    const r = await run('getTrip', { tripId: trip.id }, B);
    return `role=${r.trip.role}`;
  });
  await step('Viewer cannot edit itinerary', async () => expectReject(run('generateItinerary', { tripId: trip.id }, B), 'viewer generate'));
  await step('Non-admin rejected from admin functions', async () => expectReject(run('adminStats', {}, B), 'adminStats'));
  await step('Clean up trip', async () => { await run('deleteTrip', { tripId: trip.id }, A); return 'deleted'; });

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} passed  (${new Date().toISOString()})`);
  process.exit(passed === results.length ? 0 : 1);
})();
