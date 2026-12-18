'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../cloud/lib/util');
const I = require('../cloud/lib/itinerary');
const P = require('../cloud/lib/planning');

// A small fake city: two clusters ~3 km apart, mix of indoor/outdoor.
const A = (id, name, category, lat, lon, indoor = false, extra = {}) => ({ id, name, category, latitude: lat, longitude: lon, indoor, ...extra });
const CITY = [
  A('1', 'City Museum', 'museum', 38.710, -9.140, true, { wikipedia: 'en:City Museum' }),
  A('2', 'Art Gallery', 'gallery', 38.711, -9.141, true),
  A('3', 'Old Castle', 'castle', 38.713, -9.133),
  A('4', 'River Park', 'park', 38.700, -9.180),
  A('5', 'Hill Viewpoint', 'viewpoint', 38.701, -9.181),
  A('6', 'Botanical Garden', 'park', 38.702, -9.179),
  A('7', 'Aquarium', 'aquarium', 38.763, -9.093, true),
  A('8', 'Monument', 'historic', 38.712, -9.139),
  A('9', 'city museum', 'museum', 38.710, -9.140, true), // duplicate name
];
const CENTER = { lat: 38.71, lon: -9.14 };

test('dates: validation and arithmetic', () => {
  assert.equal(U.addDays('2027-02-27', 2), '2027-03-01');
  assert.equal(U.daysBetween('2027-05-01', '2027-05-04'), 3);
  assert.throws(() => U.parseYmd('2027-02-30', 'x'));
  assert.throws(() => U.validateTripDates('2030-05-04', '2030-05-01'));
  assert.equal(U.validateTripDates('2030-05-01', '2030-05-04'), 4);
  assert.throws(() => U.validateTripDates('2030-01-01', '2030-03-01')); // > 30 days
});

test('money: integer minor units and conversion', () => {
  assert.equal(U.toMinor(12.34, 'USD'), 1234);
  assert.equal(U.toMinor(1500, 'JPY'), 1500);
  assert.equal(U.toMinor(0.1 + 0.2, 'EUR'), 30); // no float drift
  assert.equal(U.convertMinor(5000, 'EUR', 'USD', 1.1), 5500);
  assert.equal(U.convertMinor(1000, 'USD', 'JPY', 150.25), 1503); // 10.00 USD → 1503 JPY
  assert.equal(U.convertMinor(777, 'USD', 'USD', 9), 777);
});

test('haversine distance is sane', () => {
  const d = U.haversineKm({ lat: 40.7128, lon: -74.006 }, { lat: 40.7357, lon: -74.1724 }); // NYC → Newark
  assert.ok(d > 13 && d < 15, `got ${d}`);
});

test('scoring favours interests', () => {
  const ranked = I.scoreAttractions(I.dedupe(CITY), ['nature'], CENTER);
  assert.equal(['park', 'viewpoint'].includes(ranked[0].category), true);
  const culture = I.scoreAttractions(I.dedupe(CITY), ['culture'], CENTER);
  assert.equal(culture[0].name, 'City Museum');
});

test('dedupe removes duplicate names/ids', () => {
  assert.equal(I.dedupe(CITY).length, 8);
});

test('plan: daily limit, no duplicates, no overlaps', () => {
  const days = [
    { date: '2030-05-01', rainy: false },
    { date: '2030-05-02', rainy: null },
  ];
  const plan = I.planItinerary({ attractions: CITY, interests: ['culture', 'nature'], days, dailyLimit: 3, center: CENTER });
  assert.equal(plan.length, 2);
  const all = plan.flatMap((d) => d.items.map((i) => i.id));
  assert.equal(new Set(all).size, all.length, 'no activity appears twice');
  for (const d of plan) {
    assert.ok(d.items.length <= 3);
    assert.equal(I.hasOverlap(d.items), false);
    assert.equal(d.items[0].startTime, '09:00');
  }
});

test('plan: rainy day gets the most indoor cluster', () => {
  const days = [
    { date: '2030-05-01', rainy: false },
    { date: '2030-05-02', rainy: true },
  ];
  const plan = I.planItinerary({ attractions: CITY, interests: ['nature', 'culture'], days, dailyLimit: 3, center: CENTER });
  const ratio = (d) => d.items.filter((i) => i.indoor).length / d.items.length;
  assert.ok(ratio(plan[1]) >= ratio(plan[0]), `rainy=${ratio(plan[1])} dry=${ratio(plan[0])}`);
});

test('clusters group nearby places', () => {
  const ranked = I.scoreAttractions(I.dedupe(CITY), ['nature'], CENTER);
  const [c1] = I.clusterNearby(ranked, 2, 3);
  const spread = Math.max(...c1.map((a) => U.haversineKm({ lat: c1[0].latitude, lon: c1[0].longitude }, { lat: a.latitude, lon: a.longitude })));
  assert.ok(spread < 1, `cluster spread ${spread} km`);
});

test('overlap detection', () => {
  assert.equal(I.hasOverlap([{ startTime: '09:00', duration: 60 }, { startTime: '09:30', duration: 30 }]), true);
  assert.equal(I.hasOverlap([{ startTime: '09:00', duration: 60 }, { startTime: '10:00', duration: 30 }]), false);
});

test('budget summary and 80% crossing', () => {
  const s = P.summarizeBudget(10000, [{ convertedMinor: 5000, category: 'food' }, { convertedMinor: 3500, category: 'lodging' }]);
  assert.equal(s.spentMinor, 8500);
  assert.equal(s.remainingMinor, 1500);
  assert.equal(s.percent, 85);
  assert.equal(s.overWarning, true);
  assert.equal(P.crossedThreshold(7000, 8000, 10000), true);
  assert.equal(P.crossedThreshold(8000, 9000, 10000), false, 'already above → no second alert');
  assert.equal(P.crossedThreshold(1000, 2000, 0), false, 'no budget → no alert');
});

test('packing: length, weather and preferences', () => {
  const cold = P.suggestPacking({ days: 10, forecast: [{ tMax: 5, tMin: -2 }], prefs: ['beach'], rainy: true });
  const labels = cold.map((i) => i.label);
  assert.ok(labels.includes('Warm jacket') && labels.includes('Gloves') && labels.includes('Umbrella') && labels.includes('Swimsuit'));
  assert.equal(cold.find((i) => i.label === 'Socks').quantity, 7, 'capped at a week');
  const unknown = P.suggestPacking({ days: 2, forecast: null });
  assert.ok(unknown.some((i) => i.label.startsWith('Light layers')));
});

test('packing merge never duplicates or removes manual items', () => {
  const merged = P.mergePacking(['  umbrella ', 'My lucky hat'], [{ label: 'Umbrella' }, { label: 'Socks' }]);
  assert.deepEqual(merged.map((m) => m.label), ['Socks']);
});
