'use strict';
/**
 * Outbound HTTP with timeout, one retry on 429/5xx, API usage logging (APILog)
 * and a Back4App-backed response cache (APICache) with stale-on-error fallback.
 */
const { getSettings } = require('./settings');

const USER_AGENT =
  process.env.HTTP_USER_AGENT || 'TripSmart-StudentProject/1.0 (educational; contact: set HTTP_USER_AGENT)';
const DEFAULT_TIMEOUT_MS = 10000;

class ApiError extends Error {
  constructor(api, message, status) {
    super(message);
    this.api = api;
    this.status = status;
  }
}

function sanitizeUrl(url) {
  // never log secrets that might sit in query strings
  return String(url).replace(/(key|token|apikey|access_token)=[^&]+/gi, '$1=***').slice(0, 500);
}

async function logApi(entry) {
  try {
    const log = new Parse.Object('APILog');
    log.set(entry);
    log.setACL(new Parse.ACL());
    await log.save(null, { useMasterKey: true });
  } catch (e) {
    // logging must never break the request
    console.error('APILog save failed', e.message);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rawRequest({ url, method = 'GET', headers = {}, body, timeoutMs }) {
  const h = { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers };
  if (typeof fetch === 'function') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { method, headers: h, body, signal: controller.signal });
      const text = await res.text();
      return { status: res.status, text, retryAfter: res.headers.get('retry-after') };
    } finally {
      clearTimeout(timer);
    }
  }
  // Fallback for older runtimes: Parse.Cloud.httpRequest (no native timeout, so race it).
  const req = Parse.Cloud.httpRequest({ url, method, headers: h, body }).then(
    (r) => ({ status: r.status, text: r.text, retryAfter: null }),
    (r) => ({ status: r.status || 0, text: r.text || '', retryAfter: null })
  );
  const timeout = sleep(timeoutMs).then(() => {
    const e = new Error('timeout');
    e.name = 'AbortError';
    throw e;
  });
  return Promise.race([req, timeout]);
}

/**
 * Fetch JSON from an external API.
 * @param {string} api  short API name for logs, e.g. 'open-meteo'
 */
async function fetchJson(api, opts) {
  const settings = await getSettings();
  if ((settings.simulateApiFailure || []).includes(api)) {
    await logApi({ api, url: sanitizeUrl(opts.url), status: 0, ok: false, durationMs: 0, error: 'Simulated failure' });
    throw new ApiError(api, `${api} is unavailable (simulated failure).`, 0);
  }
  const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;
  let lastErr;
  const attempts = opts.retries === 0 ? 1 : 2;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const started = Date.now();
    try {
      const res = await rawRequest({ ...opts, timeoutMs });
      const durationMs = Date.now() - started;
      if (res.status === 429 || res.status >= 500) {
        await logApi({ api, url: sanitizeUrl(opts.url), status: res.status, ok: false, durationMs, error: 'Retryable status' });
        lastErr = new ApiError(api, res.status === 429 ? `${api} rate limit reached.` : `${api} server error.`, res.status);
        if (attempt + 1 < attempts) await sleep(Math.min(Number(res.retryAfter) * 1000 || 800 * (attempt + 1), 2500));
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        await logApi({ api, url: sanitizeUrl(opts.url), status: res.status, ok: false, durationMs, error: res.text.slice(0, 200) });
        throw new ApiError(api, `${api} returned HTTP ${res.status}.`, res.status);
      }
      let json;
      try {
        json = JSON.parse(res.text);
      } catch (e) {
        await logApi({ api, url: sanitizeUrl(opts.url), status: res.status, ok: false, durationMs, error: 'Invalid JSON' });
        throw new ApiError(api, `${api} returned an unreadable response.`, res.status);
      }
      await logApi({ api, url: sanitizeUrl(opts.url), status: res.status, ok: true, durationMs });
      return json;
    } catch (e) {
      if (e instanceof ApiError) {
        lastErr = e;
        if (e.status && e.status !== 429 && e.status < 500) break; // 4xx: don't retry
        continue;
      }
      const timedOut = e.name === 'AbortError';
      await logApi({
        api,
        url: sanitizeUrl(opts.url),
        status: 0,
        ok: false,
        durationMs: Date.now() - started,
        error: timedOut ? 'Timeout' : String(e.message).slice(0, 200),
      });
      lastErr = new ApiError(api, timedOut ? `${api} timed out.` : `${api} could not be reached.`, 0);
    }
  }
  throw lastErr;
}

/**
 * Read-through cache in the APICache class.
 * Returns { data, fetchedAt, cached, stale }.
 * If the live call fails and an expired copy exists, the stale copy is returned with stale=true.
 */
const unwrap = (hit) => (hit.get('payload') || {}).v;

async function cached(cacheKey, ttlMs, fetcher, { api } = {}) {
  const settings = await getSettings();
  const simulating = api && (settings.simulateApiFailure || []).includes(api);
  const q = new Parse.Query('APICache');
  q.equalTo('cacheKey', cacheKey);
  const hit = await q.first({ useMasterKey: true });
  const now = new Date();
  if (hit && hit.get('expiresAt') > now && !simulating) {
    return { data: unwrap(hit), fetchedAt: hit.get('fetchedAt').toISOString(), cached: true, stale: false };
  }
  try {
    const data = await fetcher();
    const obj = hit || new Parse.Object('APICache');
    obj.set('cacheKey', cacheKey);
    obj.set('payload', { v: data }); // wrapped: payload column is an Object, data may be an array
    obj.set('fetchedAt', now);
    obj.set('expiresAt', new Date(now.getTime() + ttlMs));
    if (!hit) obj.setACL(new Parse.ACL());
    await obj.save(null, { useMasterKey: true });
    return { data, fetchedAt: now.toISOString(), cached: false, stale: false };
  } catch (e) {
    if (hit && !simulating) {
      return { data: unwrap(hit), fetchedAt: hit.get('fetchedAt').toISOString(), cached: true, stale: true };
    }
    // Surface a clean, user-safe error to the client.
    throw new Parse.Error(Parse.Error.CONNECTION_FAILED, e.message || 'External service unavailable.');
  }
}

module.exports = { fetchJson, cached, ApiError, USER_AGENT };
