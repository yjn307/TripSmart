#!/usr/bin/env node
'use strict';
/**
 * Loads cloud/main.js with a stub `Parse` global and lists every registered
 * Cloud Function, job and trigger. Catches syntax errors and broken requires
 * before you upload to Back4App.
 */
const path = require('path');
const registered = { functions: [], jobs: [], triggers: [] };
class Obj { static extend() { return Obj; } static createWithoutData() { return new Obj(); } }
global.Parse = {
  Cloud: {
    define: (n) => registered.functions.push(n),
    job: (n) => registered.jobs.push(n),
    beforeSave: (c) => registered.triggers.push(`beforeSave ${c.className || c}`),
    afterSave: (c) => registered.triggers.push(`afterSave ${c.className || c}`),
    beforeLogin: () => registered.triggers.push('beforeLogin'),
  },
  User: { className: '_User' },
  Object: Obj,
  Error: Object.assign(Error, {}),
};
require(path.join(__dirname, '..', 'cloud', 'main.js'));
console.log(`Cloud Functions (${registered.functions.length}):\n  ${registered.functions.join('\n  ')}`);
console.log(`Jobs (${registered.jobs.length}): ${registered.jobs.join(', ')}`);
console.log(`Triggers: ${registered.triggers.join(', ')}`);
const required = ['generateItinerary', 'calculateTripBudget', 'convertCurrency', 'recommendAttractions', 'checkWeather', 'generatePackingList', 'inviteTripMember', 'sendPushNotification', 'getTripSummary', 'optimizeItinerary'];
const missing = required.filter((r) => !registered.functions.includes(r));
if (missing.length) {
  console.error('Missing required functions:', missing);
  process.exit(1);
}
console.log('All 10 spec functions present.');
