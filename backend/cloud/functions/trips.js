'use strict';
const { requireUser, str, num, currency, strList, validateTripDates, toMinor, daysBetween, todayYmd, fail } = require('../lib/util');
const S = require('../lib/serialize');
const { M, getTripForUser } = require('../lib/access');
const { getDestination } = require('./destinations');
const { INTERESTS } = require('../lib/itinerary');
const { summarizeBudget } = require('../lib/planning');
const apis = require('../lib/apis');

function readTripFields(p, { partial = false } = {}) {
  const out = {};
  if (!partial || p.title !== undefined) out.title = str(p.title, 'Trip name', { max: 80 });
  if (!partial || p.startDate !== undefined || p.endDate !== undefined) {
    out.startDate = p.startDate;
    out.endDate = p.endDate;
  }
  if (!partial || p.currency !== undefined) out.currency = currency(p.currency || 'USD');
  if (!partial || p.budget !== undefined) {
    const budget = num(p.budget ?? 0, 'Budget', { min: 0, max: 10_000_000 });
    out.budget = budget;
  }
  if (!partial || p.interests !== undefined) out.interests = strList(p.interests, 'Interests', { allowed: INTERESTS });
  if (p.dailyActivityLimit !== undefined && p.dailyActivityLimit !== null) {
    out.dailyActivityLimit = num(p.dailyActivityLimit, 'Activities per day', { min: 1, max: 8, integer: true });
  }
  if (p.notes !== undefined) out.notes = str(p.notes, 'Notes', { min: 0, max: 1000, optional: true }) || '';
  return out;
}

function register() {
  Parse.Cloud.define('createTrip', async (req) => {
    const user = requireUser(req);
    const f = readTripFields(req.params);
    validateTripDates(f.startDate, f.endDate);
    const dest = await getDestination(req.params.destinationId);
    const trip = new Parse.Object('Trip');
    trip.setACL(new Parse.ACL(user));
    trip.set({
      owner: user,
      destination: dest,
      title: f.title,
      startDate: f.startDate,
      endDate: f.endDate,
      currency: f.currency,
      budgetMinor: toMinor(f.budget, f.currency),
      spentMinor: 0,
      interests: f.interests,
      dailyActivityLimit: f.dailyActivityLimit || null,
      notes: f.notes || '',
    });
    await trip.save(null, M);
    return { trip: S.trip(trip, 'owner') };
  });

  Parse.Cloud.define('updateTrip', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'owner');
    const f = readTripFields(req.params, { partial: true });
    if (f.startDate !== undefined) {
      validateTripDates(f.startDate || trip.get('startDate'), f.endDate || trip.get('endDate'), { allowPast: true });
    }
    if (f.currency && f.currency !== trip.get('currency')) {
      const hasExpenses = (await new Parse.Query('Expense').equalTo('trip', trip).count(M)) > 0;
      if (hasExpenses) fail('The trip currency cannot change after expenses have been added.');
    }
    const cur = f.currency || trip.get('currency');
    if (f.title) trip.set('title', f.title);
    if (f.startDate) trip.set('startDate', f.startDate);
    if (f.endDate) trip.set('endDate', f.endDate);
    if (f.currency) trip.set('currency', f.currency);
    if (f.budget !== undefined) trip.set('budgetMinor', toMinor(f.budget, cur));
    if (f.interests) trip.set('interests', f.interests);
    if (f.dailyActivityLimit) trip.set('dailyActivityLimit', f.dailyActivityLimit);
    if (f.notes !== undefined) trip.set('notes', f.notes);
    if (req.params.destinationId && req.params.destinationId !== trip.get('destination').id) {
      trip.set('destination', await getDestination(req.params.destinationId));
    }
    await trip.save(null, M);
    await trip.fetchWithInclude(['destination'], M);
    return { trip: S.trip(trip, 'owner') };
  });

  Parse.Cloud.define('deleteTrip', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'owner');
    const days = await new Parse.Query('ItineraryDay').equalTo('trip', trip).limit(1000).find(M);
    const children = [
      ...(await new Parse.Query('Activity').containedIn('day', days).limit(5000).find(M)),
      ...days,
      ...(await new Parse.Query('Expense').equalTo('trip', trip).limit(5000).find(M)),
      ...(await new Parse.Query('PackingItem').equalTo('trip', trip).limit(1000).find(M)),
      ...(await new Parse.Query('TripMember').equalTo('trip', trip).limit(1000).find(M)),
    ];
    if (children.length) await Parse.Object.destroyAll(children, M);
    await trip.destroy(M);
    return { deleted: true };
  });

  Parse.Cloud.define('listMyTrips', async (req) => {
    const user = requireUser(req);
    const owned = await new Parse.Query('Trip').equalTo('owner', user).include('destination').limit(500).find(M);
    const memberships = await new Parse.Query('TripMember')
      .equalTo('user', user)
      .equalTo('status', 'accepted')
      .include(['trip', 'trip.destination'])
      .limit(500)
      .find(M);
    const all = [
      ...owned.map((t) => S.trip(t, 'owner')),
      ...memberships.filter((m) => m.get('trip')).map((m) => S.trip(m.get('trip'), m.get('role'))),
    ];
    const today = todayYmd();
    const upcoming = all.filter((t) => t.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
    const past = all.filter((t) => t.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));
    return { upcoming, past };
  });

  Parse.Cloud.define('getTrip', async (req) => {
    const user = requireUser(req);
    const { trip, role } = await getTripForUser(req.params.tripId, user, 'view');
    return { trip: S.trip(trip, role) };
  });

  // Cloud Function #9: aggregate trip statistics for the Trip details screen.
  Parse.Cloud.define('getTripSummary', async (req) => {
    const user = requireUser(req);
    const { trip, role } = await getTripForUser(req.params.tripId, user, 'view');
    const days = await new Parse.Query('ItineraryDay').equalTo('trip', trip).limit(100).find(M);
    const [activityCount, expenses, packingTotal, packingDone, memberCount] = await Promise.all([
      days.length ? new Parse.Query('Activity').containedIn('day', days).count(M) : 0,
      new Parse.Query('Expense').equalTo('trip', trip).select(['convertedMinor', 'category']).limit(5000).find(M),
      new Parse.Query('PackingItem').equalTo('trip', trip).count(M),
      new Parse.Query('PackingItem').equalTo('trip', trip).equalTo('completed', true).count(M),
      new Parse.Query('TripMember').equalTo('trip', trip).equalTo('status', 'accepted').count(M),
    ]);
    const budget = summarizeBudget(
      trip.get('budgetMinor') || 0,
      expenses.map((e) => ({ convertedMinor: e.get('convertedMinor'), category: e.get('category') }))
    );
    const dest = trip.get('destination');
    let holidays = [];
    try {
      if (dest.get('countryCode')) {
        const years = [...new Set([trip.get('startDate').slice(0, 4), trip.get('endDate').slice(0, 4)])];
        for (const y of years) {
          const r = await apis.getHolidays(dest.get('countryCode'), Number(y));
          holidays.push(...r.data.filter((h) => h.date >= trip.get('startDate') && h.date <= trip.get('endDate')));
        }
      }
    } catch (e) {
      holidays = null; // holidays are optional on this screen
    }
    const today = todayYmd();
    return {
      trip: S.trip(trip, role),
      lengthDays: daysBetween(trip.get('startDate'), trip.get('endDate')) + 1,
      daysUntilStart: daysBetween(today, trip.get('startDate')),
      itineraryDays: days.length,
      activityCount,
      budget,
      packing: { total: packingTotal, completed: packingDone },
      travellers: memberCount + 1,
      holidays,
    };
  });
}

module.exports = { register };
