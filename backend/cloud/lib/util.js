'use strict';
/**
 * Shared helpers: validation, dates, money (integer minor units), geo math.
 * Pure functions only — safe to unit test outside Parse.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function fail(message, code) {
  // Parse.Error is a global inside Cloud Code; fall back to Error in tests.
  if (typeof Parse !== 'undefined') {
    throw new Parse.Error(code || Parse.Error.VALIDATION_ERROR, message);
  }
  const e = new Error(message);
  e.code = code || 142;
  throw e;
}

function requireUser(request) {
  if (!request.user) fail('You must be signed in.', 209 /* INVALID_SESSION_TOKEN */);
  return request.user;
}

function str(value, name, { min = 1, max = 200, optional = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return undefined;
    fail(`${name} is required.`);
  }
  if (typeof value !== 'string') fail(`${name} must be text.`);
  const v = value.trim();
  if (v.length < min) fail(`${name} is too short.`);
  if (v.length > max) fail(`${name} is too long (max ${max}).`);
  return v;
}

function num(value, name, { min = -Infinity, max = Infinity, optional = false, integer = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return undefined;
    fail(`${name} is required.`);
  }
  const n = Number(value);
  if (!Number.isFinite(n)) fail(`${name} must be a number.`);
  if (integer && !Number.isInteger(n)) fail(`${name} must be a whole number.`);
  if (n < min || n > max) fail(`${name} must be between ${min} and ${max}.`);
  return n;
}

function oneOf(value, name, allowed, { optional = false, fallback } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return fallback;
    fail(`${name} is required.`);
  }
  if (!allowed.includes(value)) fail(`${name} must be one of: ${allowed.join(', ')}.`);
  return value;
}

function strList(value, name, { allowed, max = 20 } = {}) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail(`${name} must be a list.`);
  if (value.length > max) fail(`${name} has too many items.`);
  return [...new Set(value.map((v) => String(v).trim().toLowerCase()).filter(Boolean))].filter(
    (v) => !allowed || allowed.includes(v)
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function email(value, name = 'Email') {
  const v = str(value, name, { max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(v)) fail(`${name} is not a valid email address.`);
  return v;
}

// ---------- dates (trip dates are stored as 'YYYY-MM-DD' strings, timezone-free) ----------
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function ymd(date) {
  return date.toISOString().slice(0, 10);
}

function parseYmd(value, name) {
  if (typeof value !== 'string' || !YMD_RE.test(value)) fail(`${name} must be a date like 2027-05-14.`);
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || ymd(d) !== value) fail(`${name} is not a real calendar date.`);
  return d;
}

function addDays(ymdStr, n) {
  return ymd(new Date(new Date(`${ymdStr}T00:00:00Z`).getTime() + n * DAY_MS));
}

function daysBetween(startYmd, endYmd) {
  return Math.round((new Date(`${endYmd}T00:00:00Z`) - new Date(`${startYmd}T00:00:00Z`)) / DAY_MS);
}

function todayYmd(now = new Date()) {
  return ymd(now);
}

function validateTripDates(startDate, endDate, { allowPast = false, maxDays = 30 } = {}) {
  parseYmd(startDate, 'Start date');
  parseYmd(endDate, 'End date');
  const len = daysBetween(startDate, endDate) + 1;
  if (len < 1) fail('End date must be on or after the start date.');
  if (len > maxDays) fail(`Trips can be at most ${maxDays} days long.`);
  if (!allowPast && daysBetween(todayYmd(), endDate) < 0) fail('The trip cannot end in the past.');
  return len;
}

// ---------- money: integer minor units ----------
// ISO 4217 exponents for currencies Frankfurter supports that are NOT 2 decimals.
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'ISK', 'CLP', 'VND']);
const CURRENCY_RE = /^[A-Z]{3}$/;

function currency(value, name = 'Currency') {
  const v = str(value, name, { min: 3, max: 3 }).toUpperCase();
  if (!CURRENCY_RE.test(v)) fail(`${name} must be a 3-letter code like USD.`);
  return v;
}

function exponent(cur) {
  return ZERO_DECIMAL.has(cur) ? 0 : 2;
}

function toMinor(amount, cur) {
  return Math.round(Number(amount) * 10 ** exponent(cur));
}

function fromMinor(minor, cur) {
  return minor / 10 ** exponent(cur);
}

/** Convert minor units of one currency into minor units of another at `rate` (1 from = rate to). */
function convertMinor(minor, fromCur, toCur, rate) {
  if (fromCur === toCur) return minor;
  return Math.round(fromMinor(minor, fromCur) * rate * 10 ** exponent(toCur));
}

// ---------- geo ----------
function haversineKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

module.exports = {
  DAY_MS,
  fail,
  requireUser,
  str,
  num,
  oneOf,
  strList,
  email,
  ymd,
  parseYmd,
  addDays,
  daysBetween,
  todayYmd,
  validateTripDates,
  currency,
  exponent,
  toMinor,
  fromMinor,
  convertMinor,
  haversineKm,
};
