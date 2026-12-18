'use strict';
/**
 * Global application settings stored in a single AppSettings object (master-key only).
 * Cached in memory for 60 s so every request doesn't hit the database.
 */

const DEFAULTS = {
  defaultDailyActivityLimit: 4,
  cacheTtlHours: 12,
  rainProbabilityThreshold: 60, // % — at or above counts as "rainy"
  budgetWarningPercent: 80,
  maintenanceMessage: '',
  simulateApiFailure: [], // e.g. ['open-meteo'] — used to demo error states
};

let cached = null;
let cachedAt = 0;

async function getSettingsObject() {
  const q = new Parse.Query('AppSettings');
  let obj = await q.first({ useMasterKey: true });
  if (!obj) {
    obj = new Parse.Object('AppSettings');
    obj.set(DEFAULTS);
    obj.setACL(new Parse.ACL()); // no public access
    await obj.save(null, { useMasterKey: true });
  }
  return obj;
}

async function getSettings() {
  if (cached && Date.now() - cachedAt < 60 * 1000) return cached;
  const obj = await getSettingsObject();
  const out = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) {
    const v = obj.get(k);
    if (v !== undefined) out[k] = v;
  }
  cached = out;
  cachedAt = Date.now();
  return out;
}

async function updateSettings(patch) {
  const obj = await getSettingsObject();
  for (const [k, v] of Object.entries(patch)) {
    if (k in DEFAULTS) obj.set(k, v);
  }
  await obj.save(null, { useMasterKey: true });
  cached = null;
  return getSettings();
}

module.exports = { DEFAULTS, getSettings, updateSettings };
