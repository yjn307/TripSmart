'use strict';
/**
 * External travel-data API clients (all free / no key, educational use):
 *  1. Open-Meteo Forecast        — weather
 *  2. Open-Meteo Geocoding       — city search + coordinates
 *  3. MediaWiki (Wikipedia)      — destination & attraction descriptions
 *  4. Frankfurter                — currency exchange rates
 *  5. Nager.Date                 — public holidays
 *  6. Overpass / OpenStreetMap   — points of interest
 * Every call goes through http.cached() so results are stored in APICache with a timestamp.
 */
const { fetchJson, cached } = require('./http');
const { getSettings } = require('./settings');

const HOUR = 60 * 60 * 1000;
const enc = encodeURIComponent;

async function ttl(hoursOverride) {
  const s = await getSettings();
  return (hoursOverride || s.cacheTtlHours || 12) * HOUR;
}

// ---------------- 1. Open-Meteo forecast ----------------
// WMO weather codes that mean rain/snow/storm.
const WET_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);

function describeWeatherCode(code) {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Unknown';
}

async function getForecast(lat, lon) {
  const key = `forecast:${lat.toFixed(2)}:${lon.toFixed(2)}`;
  const res = await cached(
    key,
    3 * HOUR, // forecasts go stale fast
    async () => {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' +
        '&current=temperature_2m,weather_code,wind_speed_10m&forecast_days=16&timezone=auto';
      const j = await fetchJson('open-meteo', { url });
      const d = j.daily || {};
      const days = (d.time || []).map((date, i) => ({
        date,
        code: d.weather_code?.[i],
        summary: describeWeatherCode(d.weather_code?.[i]),
        tMax: d.temperature_2m_max?.[i],
        tMin: d.temperature_2m_min?.[i],
        precipProb: d.precipitation_probability_max?.[i] ?? null,
        precipMm: d.precipitation_sum?.[i] ?? null,
      }));
      return {
        timezone: j.timezone,
        current: j.current
          ? {
              temperature: j.current.temperature_2m,
              code: j.current.weather_code,
              summary: describeWeatherCode(j.current.weather_code),
              wind: j.current.wind_speed_10m,
            }
          : null,
        days,
      };
    },
    { api: 'open-meteo' }
  );
  return res;
}

async function isRainy(day) {
  if (!day) return false;
  const { rainProbabilityThreshold } = await getSettings();
  return WET_CODES.has(day.code) || (day.precipProb ?? 0) >= rainProbabilityThreshold;
}

// ---------------- 2. Open-Meteo geocoding ----------------
async function searchPlaces(query, count = 10) {
  const q = query.trim().toLowerCase();
  return cached(
    `geo:${q}:${count}`,
    await ttl(24 * 7),
    async () => {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${enc(q)}&count=${count}&language=en&format=json`;
      const j = await fetchJson('open-meteo-geocoding', { url });
      return (j.results || []).map((r) => ({
        sourceId: `om:${r.id}`,
        name: r.name,
        region: r.admin1 || '',
        country: r.country || '',
        countryCode: r.country_code || '',
        latitude: r.latitude,
        longitude: r.longitude,
        population: r.population || null,
        timezone: r.timezone || null,
      }));
    },
    { api: 'open-meteo-geocoding' }
  );
}

// ---------------- 3. MediaWiki ----------------
async function wikiSummary(title) {
  return cached(
    `wiki:${title.toLowerCase()}`,
    await ttl(24 * 7),
    async () => {
      const url =
        'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1' +
        '&prop=extracts|pageimages|info&exintro=1&explaintext=1&exsentences=6&piprop=thumbnail&pithumbsize=800&inprop=url' +
        `&titles=${enc(title)}`;
      const j = await fetchJson('mediawiki', { url });
      const page = j.query?.pages?.[0];
      if (!page || page.missing) return null;
      return {
        title: page.title,
        extract: page.extract || '',
        image: page.thumbnail?.source || null,
        url: page.fullurl || `https://en.wikipedia.org/wiki/${enc(page.title)}`,
        attribution: 'Text from Wikipedia, CC BY-SA 4.0',
      };
    },
    { api: 'mediawiki' }
  );
}

// ---------------- 4. Frankfurter ----------------
/** Try each Frankfurter endpoint in turn (v2, then the long-standing v1 API on two hosts). */
async function frankfurterRate(from, to, date) {
  const attempts = [
    async () => {
      const j = await fetchJson('frankfurter', {
        url: `https://api.frankfurter.dev/v2/rates?base=${enc(from)}&quotes=${enc(to)}` + (date ? `&date=${date}` : ''),
        timeoutMs: 8000,
        retries: 0,
      });
      const rows = Array.isArray(j) ? j.filter((r) => r.quote === to) : [];
      const row = rows[rows.length - 1];
      if (!row || !(row.rate > 0)) throw new Error('no rate');
      return { rate: row.rate, date: row.date };
    },
    ...['https://api.frankfurter.dev/v1', 'https://api.frankfurter.app'].map((base) => async () => {
      const j = await fetchJson('frankfurter', {
        url: `${base}/${date || 'latest'}?base=${enc(from)}&symbols=${enc(to)}`,
        timeoutMs: 8000,
        retries: 0,
      });
      const rate = j && j.rates && j.rates[to];
      if (!(rate > 0)) throw new Error('no rate');
      return { rate, date: j.date };
    }),
  ];
  let lastErr;
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

/** Returns rate so that 1 `from` = rate `to`, for `date` (YYYY-MM-DD) or latest. */
async function getRate(from, to, date) {
  if (from === to) return { data: { rate: 1, date: date || null, from, to }, fetchedAt: new Date().toISOString(), cached: true, stale: false };
  const key = `fx:${from}:${to}:${date || 'latest'}`;
  return cached(
    key,
    date ? 24 * 365 * HOUR : 6 * HOUR, // historical rates never change
    async () => {
      const r = await frankfurterRate(from, to, date);
      return { rate: r.rate, date: r.date, from, to };
    },
    { api: 'frankfurter' }
  );
}

async function listCurrencies() {
  return cached(
    'fx:currencies',
    24 * 7 * HOUR,
    async () => {
      let j;
      try {
        j = await fetchJson('frankfurter', { url: 'https://api.frankfurter.dev/v2/currencies', timeoutMs: 8000, retries: 0 });
      } catch (e) {
        j = await fetchJson('frankfurter', { url: 'https://api.frankfurter.dev/v1/currencies', timeoutMs: 8000, retries: 0 });
      }
      // v2 returns an array of {iso_code|code, name}; v1 returns an object map. Normalise both.
      if (Array.isArray(j)) {
        return j.map((c) => ({ code: c.iso_code || c.code, name: c.name })).filter((c) => c.code);
      }
      return Object.entries(j).map(([code, name]) => ({ code, name }));
    },
    { api: 'frankfurter' }
  );
}

// ---------------- 5. Nager.Date ----------------
async function getHolidays(countryCode, year) {
  const cc = countryCode.toUpperCase();
  return cached(
    `holidays:${cc}:${year}`,
    24 * 30 * HOUR,
    async () => {
      let list;
      try {
        list = await fetchJson('nager-date', { url: `https://nagerholidays.com/api/v4/Holidays/${cc}/${year}` });
      } catch (e) {
        // Legacy host kept as a fallback.
        list = await fetchJson('nager-date', { url: `https://date.nager.at/api/v3/PublicHolidays/${year}/${cc}` });
      }
      return (Array.isArray(list) ? list : []).map((h) => ({
        date: h.date,
        name: h.name || h.localName,
        localName: h.localName || null,
        national: h.nationalHoliday ?? h.global ?? true,
        types: h.holidayTypes || h.types || [],
      }));
    },
    { api: 'nager-date' }
  );
}

// ---------------- 6. Overpass / OSM ----------------
// The main public Overpass server is often overloaded, so fall back to community mirrors.
const OVERPASS_URLS = [
  process.env.OVERPASS_URL,
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
].filter(Boolean);

/** Map raw OSM tags to an app category and an indoor flag. */
function categorize(tags = {}) {
  const t = tags.tourism, h = tags.historic, l = tags.leisure, a = tags.amenity;
  if (t === 'museum') return { category: 'museum', indoor: true };
  if (t === 'gallery') return { category: 'gallery', indoor: true };
  if (t === 'aquarium') return { category: 'aquarium', indoor: true };
  if (a === 'theatre') return { category: 'theatre', indoor: true };
  if (a === 'marketplace') return { category: 'market', indoor: false };
  if (t === 'zoo') return { category: 'zoo', indoor: false };
  if (t === 'theme_park') return { category: 'theme_park', indoor: false };
  if (t === 'viewpoint') return { category: 'viewpoint', indoor: false };
  if (t === 'artwork') return { category: 'artwork', indoor: false };
  if (h === 'castle') return { category: 'castle', indoor: false };
  if (h) return { category: 'historic', indoor: false };
  if (l === 'park' || l === 'garden') return { category: 'park', indoor: false };
  if (a === 'place_of_worship') return { category: 'landmark', indoor: true };
  if (t === 'attraction') return { category: 'attraction', indoor: false };
  return { category: 'attraction', indoor: false };
}

async function overpassQuery(query) {
  let lastErr;
  for (const url of OVERPASS_URLS) {
    try {
      return await fetchJson('overpass', {
        url,
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${enc(query)}`,
        timeoutMs: 12000, // short per mirror so the whole request stays within Back4App's time limit
        retries: 0,
      });
    } catch (e) {
      lastErr = e; // try the next mirror
    }
  }
  throw lastErr;
}

async function getPois(lat, lon, radiusM = 5000) {
  const key = `pois:${lat.toFixed(3)}:${lon.toFixed(3)}:${radiusM}`;
  return cached(
    key,
    24 * 7 * HOUR,
    async () => {
      const around = `(around:${radiusM},${lat},${lon})`;
      const query = `[out:json][timeout:20];
(
  nwr["tourism"~"^(museum|gallery|attraction|viewpoint|zoo|theme_park|aquarium)$"]["name"]${around};
  nwr["historic"~"^(monument|castle|memorial|ruins|fort)$"]["name"]${around};
  nwr["leisure"~"^(park|garden)$"]["name"]["wikidata"]${around};
  nwr["amenity"~"^(theatre|marketplace)$"]["name"]${around};
);
out center tags 150;`;
      const j = await overpassQuery(query);
      const seen = new Set();
      return (j.elements || [])
        .map((e) => {
          const plat = e.lat ?? e.center?.lat;
          const plon = e.lon ?? e.center?.lon;
          const tags = e.tags || {};
          if (plat == null || plon == null || !tags.name) return null;
          const { category, indoor } = categorize(tags);
          return {
            sourceId: `osm:${e.type}/${e.id}`,
            name: tags['name:en'] || tags.name,
            category,
            indoor,
            latitude: plat,
            longitude: plon,
            website: tags.website || tags['contact:website'] || null,
            openingHours: tags.opening_hours || null,
            wikipedia: tags.wikipedia || null, // "en:Louvre"
            wikidata: tags.wikidata || null,
          };
        })
        .filter((p) => p && !seen.has(p.name.toLowerCase()) && seen.add(p.name.toLowerCase()));
    },
    { api: 'overpass' }
  );
}

module.exports = {
  WET_CODES,
  describeWeatherCode,
  getForecast,
  isRainy,
  searchPlaces,
  wikiSummary,
  getRate,
  listCurrencies,
  getHolidays,
  getPois,
  categorize,
};
