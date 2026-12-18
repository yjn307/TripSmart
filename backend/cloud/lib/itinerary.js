'use strict';
/**
 * Pure itinerary-planning logic (no Parse calls) so it can be unit-tested.
 *
 * Steps:
 *  1. scoreAttractions — rank POIs by match with the traveller's interests
 *  2. clusterNearby    — greedy geographic grouping, one cluster per day
 *  3. assignDays       — rainy days get the most-indoor clusters
 *  4. scheduleDay      — nearest-neighbour order + non-overlapping time slots
 */
const { haversineKm } = require('./util');

const INTERESTS = ['culture', 'history', 'nature', 'art', 'family', 'food', 'architecture', 'views', 'religion', 'shopping'];

const INTEREST_CATEGORIES = {
  culture: ['museum', 'theatre', 'gallery', 'landmark'],
  history: ['historic', 'castle', 'museum', 'landmark'],
  nature: ['park', 'viewpoint', 'zoo'],
  art: ['gallery', 'artwork', 'museum'],
  family: ['zoo', 'aquarium', 'theme_park', 'park'],
  food: ['market'],
  architecture: ['landmark', 'castle', 'historic'],
  views: ['viewpoint'],
  religion: ['landmark'],
  shopping: ['market'],
};

// Typical visit length in minutes.
const DURATION = {
  museum: 120, gallery: 90, aquarium: 120, zoo: 150, theme_park: 240, theatre: 120,
  park: 75, viewpoint: 45, artwork: 30, castle: 105, historic: 60, landmark: 60, market: 75, attraction: 75,
};
const TRAVEL_BUFFER_MIN = 30;

function scoreAttraction(a, interests, center) {
  let score = 1;
  for (const i of interests) {
    if ((INTEREST_CATEGORIES[i] || []).includes(a.category)) score += 3;
  }
  if (a.wikipedia || a.wikidata) score += 1.5; // notable places
  if (center) {
    const km = haversineKm(center, { lat: a.latitude, lon: a.longitude });
    score -= Math.min(km / 4, 2); // prefer central places, max penalty 2
  }
  return Math.round(score * 100) / 100;
}

function scoreAttractions(attractions, interests, center) {
  return attractions
    .map((a) => ({ ...a, score: scoreAttraction(a, interests, center) }))
    .sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
}

/** Remove duplicates by id and by case-insensitive name. */
function dedupe(attractions) {
  const ids = new Set();
  const names = new Set();
  return attractions.filter((a) => {
    const n = a.name.trim().toLowerCase();
    const id = a.id || a.sourceId;
    if (ids.has(id) || names.has(n)) return false;
    ids.add(id);
    names.add(n);
    return true;
  });
}

/**
 * Greedy clustering: take the best remaining attraction as the seed,
 * then add its nearest unassigned neighbours until the cluster is full.
 */
function clusterNearby(ranked, clusterCount, perCluster) {
  const pool = ranked.slice(0, clusterCount * perCluster);
  const clusters = [];
  const used = new Set();
  for (let c = 0; c < clusterCount; c++) {
    const seed = pool.find((a) => !used.has(a));
    if (!seed) break;
    used.add(seed);
    const cluster = [seed];
    const rest = pool
      .filter((a) => !used.has(a))
      .map((a) => ({ a, d: haversineKm(pt(seed), pt(a)) }))
      .sort((x, y) => x.d - y.d);
    for (const { a } of rest) {
      if (cluster.length >= perCluster) break;
      cluster.push(a);
      used.add(a);
    }
    clusters.push(cluster);
  }
  return clusters;
}

const pt = (a) => ({ lat: a.latitude, lon: a.longitude });

/**
 * @param {Array<{date:string,rainy:boolean|null}>} days  rainy=null means beyond forecast horizon
 * @param {Array<Array>} clusters
 * @returns {Array<{date, rainy, items}>}
 */
function assignDays(days, clusters) {
  const indoorRatio = (c) => (c.length ? c.filter((a) => a.indoor).length / c.length : 0);
  const remaining = [...clusters];
  const out = days.map((d) => ({ ...d, items: [] }));
  // Rainy days pick first, taking the most indoor clusters.
  const order = [...out.keys()].sort((i, j) => Number(out[j].rainy === true) - Number(out[i].rainy === true));
  for (const idx of order) {
    if (!remaining.length) break;
    let pick = 0;
    if (out[idx].rainy === true) {
      remaining.forEach((c, k) => {
        if (indoorRatio(c) > indoorRatio(remaining[pick])) pick = k;
      });
    }
    out[idx].items = remaining.splice(pick, 1)[0];
  }
  return out;
}

function fmtTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Order a day's stops by nearest neighbour and give each a non-overlapping slot. */
function scheduleDay(items, startHour = 9) {
  if (!items.length) return [];
  const left = [...items];
  const ordered = [left.shift()];
  while (left.length) {
    const last = ordered[ordered.length - 1];
    let best = 0;
    left.forEach((a, k) => {
      if (haversineKm(pt(last), pt(a)) < haversineKm(pt(last), pt(left[best]))) best = k;
    });
    ordered.push(left.splice(best, 1)[0]);
  }
  let t = startHour * 60;
  return ordered.map((a, order) => {
    const duration = DURATION[a.category] || 75;
    const slot = { ...a, order, startTime: fmtTime(t), duration };
    t += duration + TRAVEL_BUFFER_MIN;
    return slot;
  });
}

/** Full pipeline. */
function planItinerary({ attractions, interests, days, dailyLimit, center, startHour = 9 }) {
  const ranked = scoreAttractions(dedupe(attractions), interests, center);
  const clusters = clusterNearby(ranked, days.length, dailyLimit);
  return assignDays(days, clusters).map((d) => ({ ...d, items: scheduleDay(d.items, startHour) }));
}

/** Re-order a day's existing activities by geography, keeping the same set. */
function optimizeDay(activities, startHour = 9) {
  return scheduleDay(activities, startHour);
}

/** True when any two slots overlap. Used by tests and by manual edits. */
function hasOverlap(slots) {
  const toMin = (s) => {
    const [h, m] = s.startTime.split(':').map(Number);
    return h * 60 + m;
  };
  const sorted = [...slots].sort((a, b) => toMin(a) - toMin(b));
  for (let i = 1; i < sorted.length; i++) {
    if (toMin(sorted[i]) < toMin(sorted[i - 1]) + sorted[i - 1].duration) return true;
  }
  return false;
}

module.exports = {
  INTERESTS,
  INTEREST_CATEGORIES,
  DURATION,
  scoreAttraction,
  scoreAttractions,
  dedupe,
  clusterNearby,
  assignDays,
  scheduleDay,
  planItinerary,
  optimizeDay,
  hasOverlap,
  fmtTime,
};
