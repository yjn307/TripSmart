#!/usr/bin/env node
'use strict';
/**
 * One-time Back4App setup, run from YOUR computer (never ship the master key to a client):
 *   cd backend && cp .env.example .env   # fill in keys
 *   npm install && npm run setup
 *
 * Creates every class with typed fields, locks down Class-Level Permissions,
 * adds indexes for common queries, creates the 'admin' role and default AppSettings.
 * Safe to re-run: existing classes are updated, not dropped.
 */
require('dotenv').config();
const Parse = require('parse/node');

const { PARSE_APP_ID, PARSE_MASTER_KEY, PARSE_JS_KEY, PARSE_SERVER_URL = 'https://parseapi.back4app.com/', ADMIN_EMAIL } = process.env;
if (!PARSE_APP_ID || !PARSE_MASTER_KEY) {
  console.error('Set PARSE_APP_ID and PARSE_MASTER_KEY in backend/.env');
  process.exit(1);
}
Parse.initialize(PARSE_APP_ID, PARSE_JS_KEY, PARSE_MASTER_KEY);
Parse.serverURL = PARSE_SERVER_URL;
const M = { useMasterKey: true };

// CLP presets
const NONE = {}; // nobody without the master key
const MASTER_ONLY = {
  find: NONE, count: NONE, get: NONE, create: NONE, update: NONE, delete: NONE, addField: NONE, protectedFields: { '*': [] },
};
const PUBLIC_READ = {
  find: { '*': true }, count: { '*': true }, get: { '*': true }, create: NONE, update: NONE, delete: NONE, addField: NONE, protectedFields: { '*': [] },
};

// field type shorthands
const P = (target) => ({ type: 'Pointer', targetClass: target });
const T = (type) => ({ type });

const CLASSES = {
  UserPreferences: { clp: MASTER_ONLY, fields: { user: P('_User'), interests: T('Array'), homeCurrency: T('String'), alerts: T('Object'), onboarded: T('Boolean') }, indexes: { user_1: { user: 1 } } },
  Destination: { clp: PUBLIC_READ, fields: { name: T('String'), region: T('String'), country: T('String'), countryCode: T('String'), latitude: T('Number'), longitude: T('Number'), location: T('GeoPoint'), sourceId: T('String'), timezone: T('String'), image: T('String') }, indexes: { sourceId_1: { sourceId: 1 } } },
  Attraction: { clp: PUBLIC_READ, fields: { destination: P('Destination'), name: T('String'), category: T('String'), indoor: T('Boolean'), location: T('GeoPoint'), sourceId: T('String'), website: T('String'), openingHours: T('String'), wikipedia: T('String'), wikidata: T('String'), image: T('String') }, indexes: { dest_source: { destination: 1, sourceId: 1 } } },
  Trip: { clp: MASTER_ONLY, fields: { owner: P('_User'), destination: P('Destination'), title: T('String'), startDate: T('String'), endDate: T('String'), currency: T('String'), budgetMinor: T('Number'), spentMinor: T('Number'), budgetWarningSent: T('Boolean'), interests: T('Array'), dailyActivityLimit: T('Number'), notes: T('String'), itineraryGeneratedAt: T('Date') }, indexes: { owner_1: { owner: 1 }, startDate_1: { startDate: 1 } } },
  TripMember: { clp: MASTER_ONLY, fields: { trip: P('Trip'), user: P('_User'), email: T('String'), role: T('String'), status: T('String'), invitedBy: P('_User'), respondedAt: T('Date') }, indexes: { trip_email: { trip: 1, email: 1 }, user_status: { user: 1, status: 1 } } },
  ItineraryDay: { clp: MASTER_ONLY, fields: { trip: P('Trip'), date: T('String'), rainy: T('Boolean'), weatherSummary: T('String') }, indexes: { trip_date: { trip: 1, date: 1 } } },
  Activity: { clp: MASTER_ONLY, fields: { day: P('ItineraryDay'), attraction: P('Attraction'), name: T('String'), category: T('String'), indoor: T('Boolean'), location: T('GeoPoint'), startTime: T('String'), duration: T('Number'), order: T('Number'), notes: T('String'), score: T('Number') }, indexes: { day_order: { day: 1, order: 1 } } },
  Expense: { clp: MASTER_ONLY, fields: { trip: P('Trip'), creator: P('_User'), title: T('String'), category: T('String'), date: T('String'), currency: T('String'), amountMinor: T('Number'), tripCurrency: T('String'), convertedMinor: T('Number'), rate: T('Number'), rateDate: T('String') }, indexes: { trip_date: { trip: 1, date: -1 } } },
  Favorite: { clp: MASTER_ONLY, fields: { user: P('_User'), kind: T('String'), destination: P('Destination'), attraction: P('Attraction') }, indexes: { user_dest: { user: 1, destination: 1 }, user_attr: { user: 1, attraction: 1 } } },
  PackingItem: { clp: MASTER_ONLY, fields: { trip: P('Trip'), label: T('String'), category: T('String'), quantity: T('Number'), completed: T('Boolean'), source: T('String') }, indexes: { trip_1: { trip: 1 } } },
  Notification: { clp: MASTER_ONLY, fields: { recipient: P('_User'), trip: P('Trip'), sentBy: P('_User'), type: T('String'), title: T('String'), message: T('String'), url: T('String'), readAt: T('Date'), dedupeKey: T('String'), deliveryStatus: T('String'), tickets: T('Array'), sentAt: T('Date'), error: T('String') }, indexes: { recipient_dedupe: { recipient: 1, dedupeKey: 1 }, recipient_created: { recipient: 1, createdAt: -1 }, status_sent: { deliveryStatus: 1, sentAt: 1 } } },
  DeviceToken: { clp: MASTER_ONLY, fields: { user: P('_User'), expoToken: T('String'), platform: T('String'), active: T('Boolean'), lastSeenAt: T('Date') }, indexes: { expoToken_1: { expoToken: 1 }, user_active: { user: 1, active: 1 } } },
  APICache: { clp: MASTER_ONLY, fields: { cacheKey: T('String'), payload: T('Object'), fetchedAt: T('Date'), expiresAt: T('Date') }, indexes: { cacheKey_1: { cacheKey: 1 } } },
  APILog: { clp: MASTER_ONLY, fields: { api: T('String'), url: T('String'), status: T('Number'), ok: T('Boolean'), durationMs: T('Number'), error: T('String') }, indexes: { api_created: { api: 1, createdAt: -1 } } },
  AdminLog: { clp: MASTER_ONLY, fields: { admin: P('_User'), action: T('String'), details: T('Object') }, indexes: {} },
  AppSettings: { clp: MASTER_ONLY, fields: { defaultDailyActivityLimit: T('Number'), cacheTtlHours: T('Number'), rainProbabilityThreshold: T('Number'), budgetWarningPercent: T('Number'), maintenanceMessage: T('String'), simulateApiFailure: T('Array') }, indexes: {} },
};

async function ensureClass(name, def) {
  const schema = new Parse.Schema(name);
  let existing = null;
  try {
    existing = await schema.get();
  } catch (e) {
    /* not found */
  }
  const have = existing ? existing.fields : {};
  for (const [field, spec] of Object.entries(def.fields)) {
    if (have[field]) continue;
    if (spec.type === 'Pointer') schema.addPointer(field, spec.targetClass);
    else schema.addField(field, spec.type);
  }
  const haveIdx = (existing && existing.indexes) || {};
  for (const [idx, keys] of Object.entries(def.indexes)) {
    if (!haveIdx[idx]) schema.addIndex(idx, keys);
  }
  schema.setCLP(def.clp);
  if (existing) await schema.update();
  else await schema.save();
  console.log(`✔ ${name}${existing ? ' (updated)' : ' (created)'}`);
}

async function ensureUserFields() {
  const schema = new Parse.Schema('_User');
  const existing = await schema.get();
  let changed = false;
  if (!existing.fields.displayName) { schema.addString('displayName'); changed = true; }
  if (!existing.fields.disabled) { schema.addBoolean('disabled'); changed = true; }
  // Users can't list other users; they can read/update only themselves (ACL).
  schema.setCLP({
    find: NONE, count: NONE, get: { requiresAuthentication: true }, create: { '*': true }, update: { requiresAuthentication: true }, delete: NONE, addField: NONE,
    protectedFields: { '*': ['email'] }, // Parse default: other users never see your email
  });
  await schema.update();
  console.log(`✔ _User ${changed ? '(fields added)' : ''}`);
}

async function ensureAdminRole() {
  let role = await new Parse.Query(Parse.Role).equalTo('name', 'admin').first(M);
  if (!role) {
    const acl = new Parse.ACL();
    acl.setPublicReadAccess(false);
    role = new Parse.Role('admin', acl);
    await role.save(null, M);
    console.log('✔ admin role created');
  }
  if (ADMIN_EMAIL) {
    const u = await new Parse.Query(Parse.User).equalTo('email', ADMIN_EMAIL.toLowerCase()).first(M);
    if (!u) console.warn(`! No user with email ${ADMIN_EMAIL} yet — register in the app, then re-run setup.`);
    else {
      role.getUsers().add(u);
      await role.save(null, M);
      console.log(`✔ ${ADMIN_EMAIL} is an admin`);
    }
  }
}

(async () => {
  try {
    await ensureUserFields();
    for (const [name, def] of Object.entries(CLASSES)) await ensureClass(name, def);
    await ensureAdminRole();
    const s = await new Parse.Query('AppSettings').first(M);
    if (!s) {
      const o = new Parse.Object('AppSettings');
      o.set({ defaultDailyActivityLimit: 4, cacheTtlHours: 12, rainProbabilityThreshold: 60, budgetWarningPercent: 80, maintenanceMessage: '', simulateApiFailure: [] });
      o.setACL(new Parse.ACL());
      await o.save(null, M);
      console.log('✔ AppSettings defaults');
    }
    console.log('\nSetup complete.');
  } catch (e) {
    console.error('Setup failed:', e.message);
    process.exit(1);
  }
})();
