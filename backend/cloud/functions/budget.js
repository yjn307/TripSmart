'use strict';
const { requireUser, str, num, currency, oneOf, parseYmd, toMinor, convertMinor, fromMinor, todayYmd, fail } = require('../lib/util');
const S = require('../lib/serialize');
const { M, getTripForUser, tripRecipients, tripAcl } = require('../lib/access');
const apis = require('../lib/apis');
const { summarizeBudget, crossedThreshold } = require('../lib/planning');
const { getSettings } = require('../lib/settings');
const { notifyMany } = require('../lib/push');

const CATEGORIES = ['lodging', 'food', 'transport', 'activities', 'shopping', 'other'];

/** Convert an amount into the trip currency using the stored rate for the expense date. */
async function normalize(amountMinor, cur, tripCur, date) {
  // Rates aren't published for future dates or weekends — use the latest available on/before that day.
  const rateDate = date > todayYmd() ? null : date;
  const r = await apis.getRate(cur, tripCur, rateDate);
  return { convertedMinor: convertMinor(amountMinor, cur, tripCur, r.data.rate), rate: r.data.rate, rateDate: r.data.date || date };
}

/**
 * Recalculate trip totals after any expense change and fire the 80 % warning
 * the first time spending crosses the threshold.
 */
async function recalc(trip) {
  const { budgetWarningPercent } = await getSettings();
  const rows = await new Parse.Query('Expense').equalTo('trip', trip).select(['convertedMinor', 'category']).limit(5000).find(M);
  const prev = trip.get('spentMinor') || 0;
  const summary = summarizeBudget(
    trip.get('budgetMinor') || 0,
    rows.map((r) => ({ convertedMinor: r.get('convertedMinor'), category: r.get('category') })),
    budgetWarningPercent
  );
  trip.set('spentMinor', summary.spentMinor);
  await trip.save(null, M);

  if (crossedThreshold(prev, summary.spentMinor, summary.budgetMinor, budgetWarningPercent) && !trip.get('budgetWarningSent')) {
    trip.set('budgetWarningSent', true);
    await trip.save(null, M);
    const cur = trip.get('currency');
    await notifyMany(await tripRecipients(trip), {
      type: 'budget_warning',
      title: 'Budget warning',
      body: `"${trip.get('title')}" has used ${summary.percent}% of its ${fromMinor(summary.budgetMinor, cur)} ${cur} budget.`,
      url: `/trip/${trip.id}/budget`,
      tripId: trip.id,
      dedupeKey: `budget${budgetWarningPercent}:${trip.id}`,
    });
  }
  return summary;
}

function readExpense(p) {
  return {
    title: str(p.title, 'Description', { max: 120 }),
    category: oneOf(p.category, 'Category', CATEGORIES),
    currency: currency(p.currency),
    amount: num(p.amount, 'Amount', { min: 0.01, max: 1_000_000 }),
    date: (parseYmd(p.date, 'Date'), p.date),
  };
}

async function expenseForUser(expenseId, user) {
  const e = await new Parse.Query('Expense').get(expenseId, M).catch(() => null);
  if (!e) fail('Expense not found.', Parse.Error.OBJECT_NOT_FOUND);
  const ctx = await getTripForUser(e.get('trip').id, user, 'edit');
  if (!ctx.isOwner && e.get('creator').id !== user.id) fail('Only the trip owner or the person who added it can change this expense.', Parse.Error.OPERATION_FORBIDDEN);
  return { e, ...ctx };
}

function register() {
  Parse.Cloud.define('addExpense', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'edit');
    const f = readExpense(req.params);
    const amountMinor = toMinor(f.amount, f.currency);
    const tripCur = trip.get('currency');
    const n = await normalize(amountMinor, f.currency, tripCur, f.date);
    const e = new Parse.Object('Expense');
    e.setACL(await tripAcl(trip));
    e.set({ trip, creator: user, title: f.title, category: f.category, date: f.date, currency: f.currency, amountMinor, tripCurrency: tripCur, ...n });
    await e.save(null, M);
    const budget = await recalc(trip);
    return { expense: S.expense(e), budget };
  });

  Parse.Cloud.define('updateExpense', async (req) => {
    const user = requireUser(req);
    const { e, trip } = await expenseForUser(req.params.expenseId, user);
    const f = readExpense({ ...{ title: e.get('title'), category: e.get('category'), currency: e.get('currency'), amount: fromMinor(e.get('amountMinor'), e.get('currency')), date: e.get('date') }, ...req.params });
    const amountMinor = toMinor(f.amount, f.currency);
    const n = await normalize(amountMinor, f.currency, trip.get('currency'), f.date);
    e.set({ title: f.title, category: f.category, date: f.date, currency: f.currency, amountMinor, tripCurrency: trip.get('currency'), ...n });
    await e.save(null, M);
    const budget = await recalc(trip);
    return { expense: S.expense(e), budget };
  });

  Parse.Cloud.define('deleteExpense', async (req) => {
    const user = requireUser(req);
    const { e, trip } = await expenseForUser(req.params.expenseId, user);
    await e.destroy(M);
    return { deleted: true, budget: await recalc(trip) };
  });

  Parse.Cloud.define('listExpenses', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'view');
    const q = new Parse.Query('Expense').equalTo('trip', trip).include('creator').descending('date').addDescending('createdAt').limit(1000);
    if (req.params.category) q.equalTo('category', oneOf(req.params.category, 'Category', CATEGORIES));
    if (req.params.from) q.greaterThanOrEqualTo('date', (parseYmd(req.params.from, 'From'), req.params.from));
    if (req.params.to) q.lessThanOrEqualTo('date', (parseYmd(req.params.to, 'To'), req.params.to));
    const rows = await q.find(M);
    return { expenses: rows.map(S.expense), currency: trip.get('currency') };
  });

  Parse.Cloud.define('getExpense', async (req) => {
    const user = requireUser(req);
    const e = await new Parse.Query('Expense').get(req.params.expenseId, M).catch(() => null);
    if (!e) fail('Expense not found.', Parse.Error.OBJECT_NOT_FOUND);
    await getTripForUser(e.get('trip').id, user, 'view');
    return { expense: S.expense(e) };
  });

  // Cloud Function #2: aggregate expenses and remaining budget.
  Parse.Cloud.define('calculateTripBudget', async (req) => {
    const user = requireUser(req);
    const { trip, role } = await getTripForUser(req.params.tripId, user, 'view');
    const { budgetWarningPercent } = await getSettings();
    const rows = await new Parse.Query('Expense').equalTo('trip', trip).limit(5000).find(M);
    const summary = summarizeBudget(
      trip.get('budgetMinor') || 0,
      rows.map((r) => ({ convertedMinor: r.get('convertedMinor'), category: r.get('category') })),
      budgetWarningPercent
    );
    const cur = trip.get('currency');
    const byDay = {};
    for (const r of rows) byDay[r.get('date')] = (byDay[r.get('date')] || 0) + r.get('convertedMinor');
    return {
      trip: S.trip(trip, role),
      currency: cur,
      warnPercent: budgetWarningPercent,
      ...summary,
      budget: fromMinor(summary.budgetMinor, cur),
      spent: fromMinor(summary.spentMinor, cur),
      remaining: fromMinor(summary.remainingMinor, cur),
      byCategory: Object.fromEntries(Object.entries(summary.byCategory).map(([k, v]) => [k, fromMinor(v, cur)])),
      byDay: Object.entries(byDay).sort().map(([date, v]) => ({ date, amount: fromMinor(v, cur) })),
      categories: CATEGORIES,
    };
  });
}

module.exports = { register, CATEGORIES, recalc };
