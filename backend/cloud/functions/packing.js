'use strict';
const { requireUser, str, num, daysBetween, fail } = require('../lib/util');
const S = require('../lib/serialize');
const { M, getTripForUser, tripAcl } = require('../lib/access');
const apis = require('../lib/apis');
const { suggestPacking, mergePacking } = require('../lib/planning');
const { userInterests } = require('./destinations');

async function itemForUser(itemId, user) {
  const item = await new Parse.Query('PackingItem').get(itemId, M).catch(() => null);
  if (!item) fail('Item not found.', Parse.Error.OBJECT_NOT_FOUND);
  await getTripForUser(item.get('trip').id, user, 'edit');
  return item;
}

function register() {
  // Cloud Function #6: suggest items from trip length, forecast and preferences.
  Parse.Cloud.define('generatePackingList', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'edit');
    const dest = trip.get('destination');
    const days = daysBetween(trip.get('startDate'), trip.get('endDate')) + 1;

    let forecast = null;
    let rainy = false;
    try {
      const f = await apis.getForecast(dest.get('latitude'), dest.get('longitude'));
      forecast = f.data.days.filter((d) => d.date >= trip.get('startDate') && d.date <= trip.get('endDate'));
      if (!forecast.length) forecast = null; // trip beyond the 16-day horizon
      for (const d of forecast || []) if (await apis.isRainy(d)) rainy = true;
    } catch (e) {
      forecast = null;
    }
    const prefs = [...(trip.get('interests') || []), ...(await userInterests(user)), ...(req.params.extras || [])];
    const suggestions = suggestPacking({ days, forecast, prefs, rainy });

    const existing = await new Parse.Query('PackingItem').equalTo('trip', trip).limit(1000).find(M);
    const toAdd = mergePacking(existing.map((e) => e.get('label')), suggestions);
    const acl = await tripAcl(trip, { write: false });
    const objs = toAdd.map((s) => {
      const o = new Parse.Object('PackingItem');
      o.setACL(acl);
      o.set({ trip, label: s.label, category: s.category, quantity: s.quantity, completed: false, source: 'suggested' });
      return o;
    });
    if (objs.length) await Parse.Object.saveAll(objs, M);
    const all = await new Parse.Query('PackingItem').equalTo('trip', trip).ascending('category').addAscending('label').limit(1000).find(M);
    return { added: objs.length, items: all.map(S.packingItem), usedForecast: !!forecast, rainy };
  });

  Parse.Cloud.define('listPackingItems', async (req) => {
    const user = requireUser(req);
    const { trip, role } = await getTripForUser(req.params.tripId, user, 'view');
    const all = await new Parse.Query('PackingItem').equalTo('trip', trip).ascending('category').addAscending('label').limit(1000).find(M);
    return { items: all.map(S.packingItem), canEdit: role === 'owner' || role === 'editor' };
  });

  Parse.Cloud.define('addPackingItem', async (req) => {
    const user = requireUser(req);
    const { trip } = await getTripForUser(req.params.tripId, user, 'edit');
    const label = str(req.params.label, 'Item', { max: 80 });
    const dup = await new Parse.Query('PackingItem').equalTo('trip', trip).matches('label', `^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i').first(M);
    if (dup) fail('That item is already on the list.', Parse.Error.DUPLICATE_VALUE);
    const o = new Parse.Object('PackingItem');
    o.setACL(await tripAcl(trip));
    o.set({
      trip,
      label,
      category: str(req.params.category, 'Category', { max: 30, optional: true }) || 'other',
      quantity: num(req.params.quantity, 'Quantity', { min: 1, max: 99, integer: true, optional: true }) || 1,
      completed: false,
      source: 'manual',
    });
    await o.save(null, M);
    return { item: S.packingItem(o) };
  });

  Parse.Cloud.define('updatePackingItem', async (req) => {
    const user = requireUser(req);
    const item = await itemForUser(req.params.itemId, user);
    if (req.params.completed !== undefined) item.set('completed', !!req.params.completed);
    if (req.params.label !== undefined) item.set('label', str(req.params.label, 'Item', { max: 80 }));
    if (req.params.quantity !== undefined) item.set('quantity', num(req.params.quantity, 'Quantity', { min: 1, max: 99, integer: true }));
    await item.save(null, M);
    return { item: S.packingItem(item) };
  });

  Parse.Cloud.define('deletePackingItem', async (req) => {
    const user = requireUser(req);
    const item = await itemForUser(req.params.itemId, user);
    await item.destroy(M);
    return { deleted: true };
  });
}

module.exports = { register };
