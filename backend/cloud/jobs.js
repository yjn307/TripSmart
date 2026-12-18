'use strict';
/**
 * Scheduled Cloud Jobs. Schedule them in Back4App:
 *   Dashboard → Server Settings → Background Jobs → Schedule a job
 *     upcomingTripReminders  — every day at 09:00 UTC
 *     weatherChecks          — every 6 hours
 *     checkPushReceipts      — every hour (optional; weatherChecks also runs it)
 * Each job is idempotent: dedupe keys mean re-running never sends duplicates.
 */
const { addDays, todayYmd } = require('./lib/util');
const { M, tripRecipients } = require('./lib/access');
const { notifyMany, checkReceipts } = require('./lib/push');
const { adverseTomorrow } = require('./functions/notifications');

async function forEachTrip(query, fn) {
  let skip = 0;
  let count = 0;
  for (;;) {
    const page = await query.limit(100).skip(skip).find(M);
    for (const t of page) {
      try {
        await fn(t);
      } catch (e) {
        console.error(`job error on trip ${t.id}: ${e.message}`);
      }
      count++;
    }
    if (page.length < 100) return count;
    skip += 100;
  }
}

async function runUpcomingTripReminders(daysAhead = 3) {
  const target = addDays(todayYmd(), daysAhead);
  let sent = 0;
  const trips = await forEachTrip(
    new Parse.Query('Trip').equalTo('startDate', target).include('destination'),
    async (trip) => {
      const out = await notifyMany(await tripRecipients(trip), (uid) => ({
        type: 'trip_reminder',
        title: `${trip.get('title')} starts in ${daysAhead} days`,
        body: `Get ready for ${trip.get('destination').get('name')}! Check your itinerary and packing list.`,
        url: `/trip/${trip.id}`,
        tripId: trip.id,
        dedupeKey: `reminder${daysAhead}d:${trip.id}:${trip.get('startDate')}:${uid}`,
      }));
      sent += out.length;
    }
  );
  return { targetDate: target, trips, sent };
}

async function runWeatherChecks() {
  const tomorrow = addDays(todayYmd(), 1);
  let sent = 0;
  // Trips that are active tomorrow.
  const q = new Parse.Query('Trip').lessThanOrEqualTo('startDate', tomorrow).greaterThanOrEqualTo('endDate', tomorrow).include('destination');
  const trips = await forEachTrip(q, async (trip) => {
    const adverse = await adverseTomorrow(trip);
    if (!adverse) return;
    const out = await notifyMany(await tripRecipients(trip), (uid) => ({
      type: 'weather_alert',
      title: `Rain expected tomorrow in ${adverse.destination}`,
      body: `${adverse.summary}${adverse.precipProb != null ? ` (${adverse.precipProb}% chance)` : ''}. Consider indoor activities.`,
      url: `/trip/${trip.id}/itinerary`,
      tripId: trip.id,
      dedupeKey: `rain:${trip.id}:${adverse.date}:${uid}`,
    }));
    sent += out.length;
  });
  let receipts = null;
  try {
    receipts = await checkReceipts();
  } catch (e) {
    receipts = { error: e.message };
  }
  return { date: tomorrow, trips, sent, receipts };
}

function register() {
  Parse.Cloud.job('upcomingTripReminders', async (req) => {
    const days = Number(req.params?.daysAhead) || 3;
    req.message(`Checking trips starting in ${days} days…`);
    const r = await runUpcomingTripReminders(days);
    const msg = `Done: ${r.trips} trip(s) on ${r.targetDate}, ${r.sent} notification(s) sent.`;
    req.message(msg);
    return msg;
  });

  Parse.Cloud.job('weatherChecks', async (req) => {
    req.message('Checking tomorrow’s forecast for active trips…');
    const r = await runWeatherChecks();
    const msg = `Done: ${r.trips} active trip(s), ${r.sent} weather alert(s); receipts ${JSON.stringify(r.receipts)}.`;
    req.message(msg);
    return msg;
  });

  Parse.Cloud.job('checkPushReceipts', async (req) => {
    const r = await checkReceipts();
    const msg = `Receipts checked: ${JSON.stringify(r)}`;
    req.message(msg);
    return msg;
  });
}

module.exports = { register, runUpcomingTripReminders, runWeatherChecks };
