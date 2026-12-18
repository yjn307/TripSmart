'use strict';
/** Pure budget + packing logic (unit-tested). */

/**
 * @param {number} budgetMinor
 * @param {Array<{convertedMinor:number, category:string}>} expenses
 * @param {number} warnPercent
 */
function summarizeBudget(budgetMinor, expenses, warnPercent = 80) {
  const spentMinor = expenses.reduce((s, e) => s + (e.convertedMinor || 0), 0);
  const byCategory = {};
  for (const e of expenses) byCategory[e.category] = (byCategory[e.category] || 0) + (e.convertedMinor || 0);
  const percent = budgetMinor > 0 ? Math.round((spentMinor / budgetMinor) * 1000) / 10 : 0;
  return {
    budgetMinor,
    spentMinor,
    remainingMinor: budgetMinor - spentMinor,
    percent,
    overWarning: budgetMinor > 0 && spentMinor * 100 >= budgetMinor * warnPercent,
    overBudget: budgetMinor > 0 && spentMinor > budgetMinor,
    byCategory,
    count: expenses.length,
  };
}

/** True only on the transition below → at/above the warning threshold. */
function crossedThreshold(prevSpent, newSpent, budgetMinor, warnPercent = 80) {
  if (budgetMinor <= 0) return false;
  const limit = budgetMinor * warnPercent;
  return prevSpent * 100 < limit && newSpent * 100 >= limit;
}

const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Suggest packing items.
 * @param {{days:number, forecast:Array<{tMax,tMin,precipProb,code}>|null, prefs:string[], rainy:boolean}} input
 * @returns {Array<{label:string, category:string, quantity:number}>}
 */
function suggestPacking({ days, forecast, prefs = [], rainy = false }) {
  const items = [];
  const add = (label, category, quantity = 1) => items.push({ label, category, quantity });
  const clothesQty = Math.min(days, 7); // assume laundry after a week

  add('Passport / ID', 'documents');
  add('Travel insurance details', 'documents');
  add('Phone charger', 'electronics');
  add('Power adapter', 'electronics');
  add('Toothbrush & toothpaste', 'toiletries');
  add('Medications', 'health');
  add('Underwear', 'clothing', clothesQty);
  add('Socks', 'clothing', clothesQty);
  add('T-shirts / tops', 'clothing', clothesQty);
  add('Comfortable walking shoes', 'clothing');
  add('Reusable water bottle', 'essentials');
  if (days >= 3) add('Laundry bag', 'essentials');
  if (days >= 5) add('Travel-size detergent', 'toiletries');

  const temps = (forecast || []).filter((d) => d.tMax != null);
  if (temps.length) {
    const max = Math.max(...temps.map((d) => d.tMax));
    const min = Math.min(...temps.map((d) => d.tMin));
    if (min < 10) add('Warm jacket', 'clothing');
    if (min < 3) {
      add('Gloves', 'clothing');
      add('Warm hat', 'clothing');
    }
    if (max > 24) {
      add('Sunscreen', 'toiletries');
      add('Sunglasses', 'essentials');
      add('Sun hat', 'clothing');
      add('Shorts', 'clothing', Math.ceil(clothesQty / 2));
    }
    if (min >= 10 && max <= 24) add('Light sweater', 'clothing');
  } else {
    add('Light layers (check forecast closer to the trip)', 'clothing');
  }
  if (rainy) {
    add('Umbrella', 'essentials');
    add('Rain jacket', 'clothing');
  }

  const p = new Set(prefs.map((x) => x.toLowerCase()));
  if (p.has('nature') || p.has('hiking')) {
    add('Hiking shoes', 'clothing');
    add('Day backpack', 'essentials');
  }
  if (p.has('beach')) {
    add('Swimsuit', 'clothing');
    add('Beach towel', 'essentials');
  }
  if (p.has('business')) {
    add('Laptop & charger', 'electronics');
    add('Business outfit', 'clothing');
  }
  if (p.has('photography')) add('Camera & spare batteries', 'electronics');
  if (p.has('family')) add('Snacks for the kids', 'essentials');

  // de-duplicate by label
  const seen = new Set();
  return items.filter((i) => !seen.has(norm(i.label)) && seen.add(norm(i.label)));
}

/** Only items whose label isn't already on the list (manual items are never touched). */
function mergePacking(existingLabels, suggestions) {
  const have = new Set(existingLabels.map(norm));
  return suggestions.filter((s) => !have.has(norm(s.label)));
}

module.exports = { summarizeBudget, crossedThreshold, suggestPacking, mergePacking };
