'use strict';
const { requireUser, str, num, currency, fail, parseYmd, oneOf } = require('../lib/util');
const apis = require('../lib/apis');
const S = require('../lib/serialize');
const { M } = require('../lib/access');
const { scoreAttractions, INTERESTS } = require('../lib/itinerary');

/** Create or update a Destination from a geocoding result. */
async function upsertDestination(place) {
  const sourceId = str(place.sourceId, 'sourceId', { max: 80 });
  let d = await new Parse.Query('Destination').equalTo('sourceId', sourceId).first(M);
  if (!d) {
    d = new Parse.Object('Destination');
    const acl = new Parse.ACL();
    acl.setPublicReadAccess(true);
    d.setACL(acl);
  }
  d.set({
    sourceId,
    name: str(place.name, 'name', { max: 120 }),
    region: place.region ? String(place.region).slice(0, 120) : '',
    country: place.country ? String(place.country).slice(0, 120) : '',
    countryCode: place.countryCode ? String(place.countryCode).slice(0, 2).toUpperCase() : '',
    latitude: num(place.latitude, 'latitude', { min: -90, max: 90 }),
    longitude: num(place.longitude, 'longitude', { min: -180, max: 180 }),
    timezone: place.timezone || null,
  });
  d.set('location', new Parse.GeoPoint(d.get('latitude'), d.get('longitude')));
  await d.save(null, M);
  return d;
}

async function getDestination(id) {
  if (!id) fail('destinationId is required.');
  const d = await new Parse.Query('Destination').get(id, M).catch(() => null);
  if (!d) fail('Destination not found.', Parse.Error.OBJECT_NOT_FOUND);
  return d;
}

/** Add Wikipedia photos to up to 60 attractions that have a Wikipedia link and no photo yet (saved, so it's done once). */
async function addAttractionImages(list) {
  const todo = list.filter((a) => a.get('wikipedia') && a.get('image') === undefined).slice(0, 60);
  if (!todo.length) return;
  let thumbs = {};
  try {
    thumbs = await apis.wikiThumbs(todo.map((a) => a.get('wikipedia')));
  } catch (e) {
    return; // photos are optional — never fail the list because of them
  }
  todo.forEach((a) => a.set('image', thumbs[a.get('wikipedia')] || null));
  await Parse.Object.saveAll(todo, M);
}

/** Fetch POIs for a destination and persist them as Attraction rows (deduplicated by sourceId). */
async function attractionsFor(dest) {
  const res = await apis.getPois(dest.get('latitude'), dest.get('longitude'));
  const pois = res.data || [];
  const existing = await new Parse.Query('Attraction')
    .equalTo('destination', dest)
    .limit(1000)
    .find(M);
  const bySource = new Map(existing.map((a) => [a.get('sourceId'), a]));
  const toSave = [];
  for (const p of pois) {
    if (bySource.has(p.sourceId)) continue;
    const a = new Parse.Object('Attraction');
    const acl = new Parse.ACL();
    acl.setPublicReadAccess(true);
    a.setACL(acl);
    a.set({
      destination: dest,
      sourceId: p.sourceId,
      name: p.name,
      category: p.category,
      indoor: p.indoor,
      location: new Parse.GeoPoint(p.latitude, p.longitude),
      website: p.website,
      openingHours: p.openingHours,
      wikipedia: p.wikipedia,
      wikidata: p.wikidata,
    });
    toSave.push(a);
    bySource.set(p.sourceId, a);
  }
  if (toSave.length) await Parse.Object.saveAll(toSave, M);
  const list = [...bySource.values()];
  await addAttractionImages(list);
  return { list, fetchedAt: res.fetchedAt, stale: res.stale };
}

async function isFavorite(user, field, obj) {
  return (await new Parse.Query('Favorite').equalTo('user', user).equalTo(field, obj).count(M)) > 0;
}

async function userInterests(user) {
  const prefs = await new Parse.Query('UserPreferences').equalTo('user', user).first(M);
  return (prefs && prefs.get('interests')) || [];
}

function register() {
  Parse.Cloud.define('searchDestinations', async (req) => {
    requireUser(req);
    const query = str(req.params.query, 'Search text', { min: 2, max: 80 });
    const res = await apis.searchPlaces(query, 15);
    let thumbs = {};
    try {
      thumbs = await apis.wikiThumbs(res.data.map((p) => p.name), 300);
    } catch (e) {
      thumbs = {}; // photos are optional
    }
    const results = res.data.map((p) => ({ ...p, image: thumbs[p.name] || null }));
    return { results, fetchedAt: res.fetchedAt, stale: res.stale, source: 'Open-Meteo Geocoding · photos: Wikimedia' };
  });

  Parse.Cloud.define('getDestinationDetails', async (req) => {
    const user = requireUser(req);
    const dest = req.params.destinationId
      ? await getDestination(req.params.destinationId)
      : await upsertDestination(req.params.place || {});
    const out = { destination: S.destination(dest), isFavorite: await isFavorite(user, 'destination', dest) };

    // Each external source is independent: one failure must not blank the whole screen.
    const [wiki, weather, holidays] = await Promise.allSettled([
      apis.wikiSummary(dest.get('name')),
      apis.getForecast(dest.get('latitude'), dest.get('longitude')),
      dest.get('countryCode') ? apis.getHolidays(dest.get('countryCode'), new Date().getUTCFullYear()) : null,
    ]);
    out.wiki = wiki.status === 'fulfilled' && wiki.value ? { ...wiki.value.data, fetchedAt: wiki.value.fetchedAt } : null;
    out.wikiError = wiki.status === 'rejected' ? wiki.reason.message : null;
    if (out.wiki?.image && !dest.get('image')) {
      dest.set('image', out.wiki.image);
      await dest.save(null, M);
      out.destination.image = out.wiki.image;
    }
    out.weather =
      weather.status === 'fulfilled'
        ? { current: weather.value.data.current, days: weather.value.data.days.slice(0, 5), fetchedAt: weather.value.fetchedAt, stale: weather.value.stale }
        : null;
    out.weatherError = weather.status === 'rejected' ? weather.reason.message : null;
    if (holidays.status === 'fulfilled' && holidays.value) {
      const today = new Date().toISOString().slice(0, 10);
      out.holidays = { upcoming: holidays.value.data.filter((h) => h.date >= today).slice(0, 5), fetchedAt: holidays.value.fetchedAt };
    } else {
      out.holidays = null;
      out.holidaysError = holidays.status === 'rejected' ? holidays.reason.message : null;
    }
    return out;
  });

  Parse.Cloud.define('getAttractions', async (req) => {
    requireUser(req);
    const dest = await getDestination(req.params.destinationId);
    const { list, fetchedAt, stale } = await attractionsFor(dest);
    let items = list.map(S.attraction);
    if (req.params.category) items = items.filter((a) => a.category === req.params.category);
    items.sort((a, b) => Number(!!b.wikipedia) - Number(!!a.wikipedia) || a.name.localeCompare(b.name));
    return { attractions: items, fetchedAt, stale, source: 'OpenStreetMap contributors (Overpass API)' };
  });

  // Photos for a list of place names, e.g. the featured cities on Explore.
  Parse.Cloud.define('getPlaceImages', async (req) => {
    requireUser(req);
    const titles = Array.isArray(req.params.titles) ? req.params.titles.map(String).slice(0, 50) : [];
    if (!titles.length) fail('titles must be a non-empty list.');
    return { images: await apis.wikiThumbs(titles, 500), source: 'Wikimedia' };
  });

  Parse.Cloud.define('getAttractionDetails', async (req) => {
    const user = requireUser(req);
    const a = await new Parse.Query('Attraction').include('destination').get(req.params.attractionId, M).catch(() => null);
    if (!a) fail('Attraction not found.', Parse.Error.OBJECT_NOT_FOUND);
    let wiki = null;
    let wikiError = null;
    const title = (a.get('wikipedia') || '').replace(/^en:/, '');
    try {
      const r = await apis.wikiSummary(title && !/^[a-z]{2,3}:/.test(title) ? title : a.get('name'));
      wiki = r.data ? { ...r.data, fetchedAt: r.fetchedAt } : null;
    } catch (e) {
      wikiError = e.message;
    }
    return {
      attraction: S.attraction(a),
      destination: S.destination(a.get('destination')),
      wiki,
      wikiError,
      isFavorite: await isFavorite(user, 'attraction', a),
    };
  });

  // Cloud Function #4 in the spec: rank attractions by the user's interests.
  Parse.Cloud.define('recommendAttractions', async (req) => {
    const user = requireUser(req);
    const dest = await getDestination(req.params.destinationId);
    const limit = num(req.params.limit, 'limit', { min: 1, max: 50, optional: true, integer: true }) || 10;
    const interests = (req.params.interests || (await userInterests(user))).filter((i) => INTERESTS.includes(i));
    const { list, fetchedAt } = await attractionsFor(dest);
    const ranked = scoreAttractions(
      list.map(S.attraction),
      interests,
      { lat: dest.get('latitude'), lon: dest.get('longitude') }
    );
    return { interests, recommendations: ranked.slice(0, limit), fetchedAt };
  });

  Parse.Cloud.define('getWeather', async (req) => {
    requireUser(req);
    const lat = num(req.params.latitude, 'latitude', { min: -90, max: 90 });
    const lon = num(req.params.longitude, 'longitude', { min: -180, max: 180 });
    const res = await apis.getForecast(lat, lon);
    const threshold = (await require('../lib/settings').getSettings()).rainProbabilityThreshold;
    const days = res.data.days.map((d) => ({ ...d, adverse: apis.WET_CODES.has(d.code) || (d.precipProb ?? 0) >= threshold }));
    return { ...res.data, days, fetchedAt: res.fetchedAt, stale: res.stale, source: 'Open-Meteo.com (CC BY 4.0)' };
  });

  Parse.Cloud.define('getHolidays', async (req) => {
    requireUser(req);
    const cc = str(req.params.countryCode, 'countryCode', { min: 2, max: 2 });
    const year = num(req.params.year, 'year', { min: 2000, max: 2100, integer: true, optional: true }) || new Date().getUTCFullYear();
    const res = await apis.getHolidays(cc, year);
    let list = res.data;
    if (req.params.from) {
      parseYmd(req.params.from, 'from');
      list = list.filter((h) => h.date >= req.params.from);
    }
    if (req.params.to) {
      parseYmd(req.params.to, 'to');
      list = list.filter((h) => h.date <= req.params.to);
    }
    return { holidays: list, fetchedAt: res.fetchedAt, stale: res.stale, source: 'Nager.Date' };
  });

  Parse.Cloud.define('listCurrencies', async (req) => {
    requireUser(req);
    const res = await apis.listCurrencies();
    return { currencies: res.data, fetchedAt: res.fetchedAt };
  });

  // Cloud Function #3 in the spec (standalone conversion; expense normalisation lives in budget.js).
  Parse.Cloud.define('convertCurrency', async (req) => {
    requireUser(req);
    const from = currency(req.params.from, 'From currency');
    const to = currency(req.params.to, 'To currency');
    const amount = num(req.params.amount, 'Amount', { min: 0, max: 1e9 });
    if (req.params.date) parseYmd(req.params.date, 'date');
    const res = await apis.getRate(from, to, req.params.date || null);
    return {
      from,
      to,
      amount,
      rate: res.data.rate,
      result: Math.round(amount * res.data.rate * 100) / 100,
      rateDate: res.data.date,
      fetchedAt: res.fetchedAt,
      stale: res.stale,
      source: 'Frankfurter (European Central Bank & others)',
    };
  });

  Parse.Cloud.define('toggleFavorite', async (req) => {
    const user = requireUser(req);
    const kind = oneOf(req.params.kind, 'kind', ['destination', 'attraction']);
    const cls = kind === 'destination' ? 'Destination' : 'Attraction';
    const target = await new Parse.Query(cls).get(req.params.id, M).catch(() => null);
    if (!target) fail(`${cls} not found.`, Parse.Error.OBJECT_NOT_FOUND);
    const existing = await new Parse.Query('Favorite').equalTo('user', user).equalTo(kind, target).first(M);
    if (existing) {
      await existing.destroy(M);
      return { isFavorite: false };
    }
    const f = new Parse.Object('Favorite');
    const acl = new Parse.ACL(user);
    f.setACL(acl);
    f.set({ user, [kind]: target, kind });
    await f.save(null, M);
    return { isFavorite: true };
  });

  Parse.Cloud.define('listFavorites', async (req) => {
    const user = requireUser(req);
    const favs = await new Parse.Query('Favorite')
      .equalTo('user', user)
      .include(['destination', 'attraction', 'attraction.destination'])
      .descending('createdAt')
      .limit(200)
      .find(M);
    return {
      favorites: favs.map((f) => ({
        id: f.id,
        kind: f.get('kind'),
        destination: f.get('destination') ? S.destination(f.get('destination')) : null,
        attraction: f.get('attraction') ? S.attraction(f.get('attraction')) : null,
        createdAt: S.iso(f.createdAt),
      })),
    };
  });
}

module.exports = { register, upsertDestination, getDestination, attractionsFor, userInterests };
