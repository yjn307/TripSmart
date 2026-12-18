// Optional: npm i -D parse-server@7 express@4 ; needs a local Postgres or set TEST_DATABASE_URI to a MongoDB URI.
// Local integration harness: real Parse Server + Postgres + TripSmart Cloud Code, external APIs faked.
const calls = [];
const today = new Date();
const ymd = (d) => d.toISOString().slice(0, 10);
const json = (obj, status = 200) => ({ status, ok: status < 300, headers: { get: () => null }, text: async () => JSON.stringify(obj) });
let failNext = {};
global.__fail = failNext;

global.fetch = async (url, opts = {}) => {
  url = String(url);
  calls.push(url);
  if (url.includes('geocoding-api.open-meteo.com')) {
    return json({ results: [{ id: 2267057, name: 'Lisbon', latitude: 38.71667, longitude: -9.13333, country: 'Portugal', country_code: 'PT', admin1: 'Lisbon', population: 517802, timezone: 'Europe/Lisbon' }] });
  }
  if (url.includes('api.open-meteo.com/v1/forecast')) {
    const time = [], code = [], tmax = [], tmin = [], pp = [], ps = [];
    for (let i = 0; i < 16; i++) {
      time.push(ymd(new Date(today.getTime() + i * 864e5)));
      const rainy = i % 3 === 1; // tomorrow is rainy
      code.push(rainy ? 63 : 1); tmax.push(22); tmin.push(12); pp.push(rainy ? 80 : 10); ps.push(rainy ? 6 : 0);
    }
    return json({ timezone: 'Europe/Lisbon', current: { temperature_2m: 18, weather_code: 1, wind_speed_10m: 10 }, daily: { time, weather_code: code, temperature_2m_max: tmax, temperature_2m_min: tmin, precipitation_probability_max: pp, precipitation_sum: ps } });
  }
  if (url.includes('wikipedia.org')) {
    return json({ query: { pages: [{ title: 'Lisbon', extract: 'Lisbon is the capital of Portugal.', thumbnail: { source: 'https://upload.wikimedia.org/x.jpg' }, fullurl: 'https://en.wikipedia.org/wiki/Lisbon' }] } });
  }
  if (url.includes('frankfurter.dev/v2/currencies')) return json([{ iso_code: 'EUR', name: 'Euro' }, { iso_code: 'USD', name: 'US Dollar' }]);
  if (url.includes('frankfurter.dev')) {
    const u = new URL(url);
    return json([{ date: u.searchParams.get('date') || ymd(today), base: u.searchParams.get('base'), quote: u.searchParams.get('quotes'), rate: 1.08 }]);
  }
  if (url.includes('nagerholidays.com')) {
    return json([{ date: ymd(new Date(today.getTime() + 6 * 864e5)), name: 'Test Day', countryCode: 'PT', nationalHoliday: true, holidayTypes: ['Public'] }]);
  }
  if (url.includes('overpass')) {
    if (global.__fail.overpass) return json({}, 504);
    const els = [];
    const cats = [['tourism', 'museum'], ['tourism', 'gallery'], ['historic', 'castle'], ['leisure', 'park'], ['tourism', 'viewpoint'], ['tourism', 'aquarium'], ['historic', 'monument'], ['amenity', 'theatre'], ['tourism', 'attraction'], ['leisure', 'garden'], ['tourism', 'artwork'], ['amenity', 'marketplace']];
    cats.forEach(([k, v], i) => els.push({ type: 'node', id: 1000 + i, lat: 38.70 + (i % 4) * 0.01, lon: -9.14 + Math.floor(i / 4) * 0.02, tags: { name: `Place ${i} ${v}`, [k]: v, ...(i % 2 ? { wikipedia: `en:Place ${i}` } : {}) } }));
    return json({ elements: els });
  }
  if (url.includes('exp.host/--/api/v2/push/send')) {
    const msgs = JSON.parse(opts.body);
    return json({ data: msgs.map((m, i) => (m.to.includes('DEAD') ? { status: 'error', message: 'not registered', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: `ticket-${Date.now()}-${i}` })) });
  }
  if (url.includes('exp.host/--/api/v2/push/getReceipts')) {
    const { ids } = JSON.parse(opts.body);
    return json({ data: Object.fromEntries(ids.map((id) => [id, { status: 'ok' }])) });
  }
  return json({ error: 'unmocked ' + url }, 404);
};

const express = require('express');
const { ParseServer } = require('parse-server');
(async () => {
  const server = new ParseServer({
    databaseURI: process.env.TEST_DATABASE_URI || 'postgres://postgres@localhost:5433/parse',
    cloud: require('path').join(__dirname, '..', '..', 'cloud', 'main.js'),
    appId: 'test', masterKey: 'master', javascriptKey: 'js', serverURL: 'http://localhost:1337/parse',
    allowClientClassCreation: false,
    masterKeyIps: ['0.0.0.0/0', '::/0'],
    silent: true,
  });
  await server.start();
  const app = express();
  app.use('/parse', server.app);
  app.get('/calls', (_, res) => res.json(calls));
  app.listen(1337, () => console.log('harness up'));
})();
