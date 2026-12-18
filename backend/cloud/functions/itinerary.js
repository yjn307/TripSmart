'use strict';
const { requireUser, num, str, strList, addDays, daysBetween, validateTripDates, fail } = require('../lib/util');
const S = require('../lib/serialize');
const { M, getTripForUser, tripRecipients, tripAcl } = require('../lib/access');
const { attractionsFor } = require('./destinations');
const { planItinerary, optimizeDay, hasOverlap, INTERESTS, DURATION, fmtTime } = require('../lib/itinerary');
const apis = require('../lib/apis');
const { getSettings } = require('../lib/settings');
const { notifyMany } = require('../lib/push');

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

async function loadItinerary(trip) {
  const days = await new Parse.Query('ItineraryDay').equalTo('trip', trip).ascending('date').limit(100).find(M);
  const acts = days.length
    ? await new Parse.Query('Activity').containedIn('day', days).ascending('order').limit(2000).find(M)
    : [];
  return days.map((d) => ({
    id: d.id,
    date: d.get('date'),
    rainy: d.get('rainy') ?? null,
    weatherSummary: d.get('weatherSummary') || null,
    activities: acts.filter((a) => a.get('day').id === d.id).map(S.activity),
  }));
}

/** Load a day plus permission check through its trip. */
async function dayForUser(dayId, user, level = 'edit') {
  const day = await new Parse.Query('ItineraryDay').get(dayId, M).catch(() => null);
  if (!day) fail('Day not found.', Parse.Error.OBJECT_NOT_FOUND);
  const { trip } = await getTripForUser(day.get('trip').id, user, level);
  return { day, trip };
}

async function activityForUser(activityId, user) {
  const act = await new Parse.Query('Activity').include('day').get(activityId, M).catch(() => null);
  if (!act) fail('Activity not found.', Parse.Error.OBJECT_NOT_FOUND);
  const { trip } = await getTripForUser(act.get('day').get('trip').id, user, 'edit');
  return { act, day: act.get('day'), trip };
}

/** Re-time a day's activities sequentially from its first start time, in the given order. */
async function retimeDay(day, orderedActs) {
  // The day keeps its earliest start time; everything after it is re-flowed in the new order.
  const start = orderedActs.map((a) => a.get('startTime')).filter(Boolean).sort()[0] || '09:00';
  const [h, m] = start.split(':').map(Number);
  let t = h * 60 + m;
  orderedActs.forEach((a, i) => {
    a.set('order', i);
    a.set('startTime', fmtTime(Math.min(t, 23 * 60 + 59)));
    t += (a.get('duration') || 60) + 30;
  });
  if (orderedActs.length) await Parse.Object.saveAll(orderedActs, M);
}

function register() {
  // Cloud Function #1: generate and persist a multi-day itinerary.
  Parse.Cloud.define('generateItinerary', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'edit');
    const settings = await getSettings();

    // ---- validate inputs ----
    const startDate = trip.get('startDate');
    const endDate = trip.get('endDate');
    const length = validateTripDates(startDate, endDate, { allowPast: false });
    const dest = trip.get('destination');
    if (!dest || dest.get('latitude') == null) fail('This trip has no valid destination.');
    const interests = req.params.interests
      ? strList(req.params.interests, 'Interests', { allowed: INTERESTS })
      : trip.get('interests') || [];
    if (!interests.length) fail('Pick at least one interest so we can rank attractions.');
    const dailyLimit =
      num(req.params.dailyLimit, 'Activities per day', { min: 1, max: 8, integer: true, optional: true }) ||
      trip.get('dailyActivityLimit') ||
      settings.defaultDailyActivityLimit;
    const startHour = num(req.params.startHour, 'Start hour', { min: 6, max: 14, integer: true, optional: true }) || 9;

    // ---- fetch + cache attractions ----
    const { list } = await attractionsFor(dest);
    if (!list.length) fail('No attractions were found near this destination. Try again later.');
    const attractions = list.map(S.attraction);

    // ---- weather: only for days inside the forecast horizon ----
    let forecastDays = [];
    try {
      forecastDays = (await apis.getForecast(dest.get('latitude'), dest.get('longitude'))).data.days;
    } catch (e) {
      forecastDays = []; // plan without weather assumptions
    }
    const days = [];
    for (let i = 0; i < length; i++) {
      const date = addDays(startDate, i);
      const f = forecastDays.find((d) => d.date === date);
      days.push({ date, rainy: f ? await apis.isRainy(f) : null, weatherSummary: f ? f.summary : null });
    }

    const plan = planItinerary({
      attractions,
      interests,
      days,
      dailyLimit,
      startHour,
      center: { lat: dest.get('latitude'), lon: dest.get('longitude') },
    });

    // ---- replace previous itinerary ----
    const oldDays = await new Parse.Query('ItineraryDay').equalTo('trip', trip).limit(1000).find(M);
    if (oldDays.length) {
      const oldActs = await new Parse.Query('Activity').containedIn('day', oldDays).limit(5000).find(M);
      await Parse.Object.destroyAll([...oldActs, ...oldDays], M);
    }

    const acl = await tripAcl(trip);
    const dayObjs = plan.map((d) => {
      const o = new Parse.Object('ItineraryDay');
      o.setACL(acl);
      o.set({ trip, date: d.date, rainy: d.rainy, weatherSummary: d.weatherSummary });
      return o;
    });
    await Parse.Object.saveAll(dayObjs, M);
    const actObjs = [];
    plan.forEach((d, i) => {
      for (const a of d.items) {
        const o = new Parse.Object('Activity');
        o.setACL(acl);
        o.set({
          day: dayObjs[i],
          attraction: Parse.Object.extend('Attraction').createWithoutData(a.id),
          name: a.name,
          category: a.category,
          indoor: a.indoor,
          location: new Parse.GeoPoint(a.latitude, a.longitude),
          startTime: a.startTime,
          duration: a.duration,
          order: a.order,
          score: a.score,
        });
        actObjs.push(o);
      }
    });
    if (actObjs.length) await Parse.Object.saveAll(actObjs, M);

    trip.set('itineraryGeneratedAt', new Date());
    trip.set('interests', interests);
    trip.set('dailyActivityLimit', dailyLimit);
    await trip.save(null, M);

    await notifyMany(await tripRecipients(trip), {
      type: 'itinerary_ready',
      title: 'Itinerary ready',
      body: `Your ${length}-day plan for ${dest.get('name')} is ready.`,
      url: `/trip/${trip.id}/itinerary`,
      tripId: trip.id,
      dedupeKey: `itinerary:${trip.id}:${trip.get('itineraryGeneratedAt').getTime()}`,
    });

    return {
      days: await loadItinerary(trip),
      stats: {
        days: length,
        activities: actObjs.length,
        rainyDays: days.filter((d) => d.rainy === true).length,
        daysWithoutForecast: days.filter((d) => d.rainy === null).length,
      },
    };
  });

  Parse.Cloud.define('getItinerary', async (req) => {
    const user = requireUser(req);
    const { trip, role } = await getTripForUser(req.params.tripId, user, 'view');
    return { days: await loadItinerary(trip), canEdit: role === 'owner' || role === 'editor', trip: S.trip(trip, role) };
  });

  // Cloud Function #10: regroup each day's stops geographically.
  Parse.Cloud.define('optimizeItinerary', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'edit');
    const days = await new Parse.Query('ItineraryDay').equalTo('trip', trip).limit(100).find(M);
    for (const d of days) {
      const acts = await new Parse.Query('Activity').equalTo('day', d).ascending('order').find(M);
      const plain = acts.map((a) => ({
        _obj: a,
        name: a.get('name'),
        category: a.get('category'),
        latitude: a.get('location')?.latitude ?? 0,
        longitude: a.get('location')?.longitude ?? 0,
      }));
      if (!acts.length) continue;
      await retimeDay(d, optimizeDay(plain).map((s) => s._obj));
    }
    return { days: await loadItinerary(trip) };
  });

  Parse.Cloud.define('updateActivity', async (req) => {
    const user = requireUser(req);
    const { act, day } = await activityForUser(req.params.activityId, user);
    if (req.params.startTime !== undefined) {
      if (!TIME_RE.test(req.params.startTime)) fail('Time must look like 14:30.');
      act.set('startTime', req.params.startTime);
    }
    if (req.params.duration !== undefined) act.set('duration', num(req.params.duration, 'Duration', { min: 15, max: 600, integer: true }));
    if (req.params.notes !== undefined) act.set('notes', str(req.params.notes, 'Notes', { min: 0, max: 500, optional: true }) || '');
    if (req.params.name !== undefined) act.set('name', str(req.params.name, 'Name', { max: 120 }));
    const siblings = await new Parse.Query('Activity').equalTo('day', day).notEqualTo('objectId', act.id).find(M);
    const slots = [...siblings, act].map((a) => ({ startTime: a.get('startTime'), duration: a.get('duration') }));
    if (hasOverlap(slots)) fail('That time overlaps another activity on the same day.');
    await act.save(null, M);
    // keep 'order' consistent with time
    const all = [...siblings, act].sort((a, b) => a.get('startTime').localeCompare(b.get('startTime')));
    all.forEach((a, i) => a.set('order', i));
    await Parse.Object.saveAll(all, M);
    return { activity: S.activity(act) };
  });

  Parse.Cloud.define('reorderActivities', async (req) => {
    const user = requireUser(req);
    const { day } = await dayForUser(req.params.dayId, user, 'edit');
    const ids = req.params.orderedIds;
    if (!Array.isArray(ids)) fail('orderedIds must be a list.');
    const acts = await new Parse.Query('Activity').equalTo('day', day).find(M);
    if (ids.length !== acts.length || !acts.every((a) => ids.includes(a.id))) fail('The list must contain every activity of that day exactly once.');
    const ordered = ids.map((id) => acts.find((a) => a.id === id));
    await retimeDay(day, ordered);
    return { activities: ordered.map(S.activity) };
  });

  Parse.Cloud.define('moveActivityToDay', async (req) => {
    const user = requireUser(req);
    const { act, day, trip } = await activityForUser(req.params.activityId, user);
    const { day: target, trip: t2 } = await dayForUser(req.params.dayId, user, 'edit');
    if (t2.id !== trip.id) fail('Activities can only move within the same trip.');
    const targetActs = await new Parse.Query('Activity').equalTo('day', target).ascending('order').find(M);
    act.set('day', target);
    await retimeDay(target, [...targetActs, act]);
    const rest = await new Parse.Query('Activity').equalTo('day', day).ascending('order').find(M);
    await retimeDay(day, rest);
    return { ok: true };
  });

  Parse.Cloud.define('deleteActivity', async (req) => {
    const user = requireUser(req);
    const { act, day } = await activityForUser(req.params.activityId, user);
    await act.destroy(M);
    const rest = await new Parse.Query('Activity').equalTo('day', day).ascending('order').find(M);
    rest.forEach((a, i) => a.set('order', i));
    if (rest.length) await Parse.Object.saveAll(rest, M);
    return { deleted: true };
  });

  Parse.Cloud.define('addActivity', async (req) => {
    const user = requireUser(req);
    const { day, trip } = await dayForUser(req.params.dayId, user, 'edit');
    const existing = await new Parse.Query('Activity').equalTo('day', day).ascending('order').find(M);
    const a = new Parse.Object('Activity');
    a.setACL(await tripAcl(trip));
    if (req.params.attractionId) {
      const att = await new Parse.Query('Attraction').get(req.params.attractionId, M).catch(() => null);
      if (!att) fail('Attraction not found.', Parse.Error.OBJECT_NOT_FOUND);
      if (existing.some((e) => e.get('attraction')?.id === att.id)) fail('That attraction is already on this day.');
      a.set({ attraction: att, name: att.get('name'), category: att.get('category'), indoor: att.get('indoor'), location: att.get('location') });
    } else {
      a.set({ name: str(req.params.name, 'Activity name', { max: 120 }), category: 'custom', indoor: false });
    }
    const duration = num(req.params.duration, 'Duration', { min: 15, max: 600, integer: true, optional: true }) || DURATION[a.get('category')] || 60;
    const last = existing[existing.length - 1];
    let start = req.params.startTime;
    if (start && !TIME_RE.test(start)) fail('Time must look like 14:30.');
    if (!start) {
      if (last) {
        const [h, m] = last.get('startTime').split(':').map(Number);
        start = fmtTime(Math.min(h * 60 + m + last.get('duration') + 30, 22 * 60));
      } else start = '09:00';
    }
    a.set({ day, startTime: start, duration, order: existing.length });
    const slots = [...existing, a].map((x) => ({ startTime: x.get('startTime'), duration: x.get('duration') }));
    if (hasOverlap(slots)) fail('That time overlaps another activity on the same day.');
    await a.save(null, M);
    return { activity: S.activity(a) };
  });
}

module.exports = { register, loadItinerary };
