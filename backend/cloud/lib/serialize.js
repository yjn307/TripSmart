'use strict';
/** Convert Parse objects into the plain JSON shapes the clients expect. */
const { fromMinor } = require('./util');

const iso = (d) => (d instanceof Date ? d.toISOString() : d || null);

function destination(d) {
  if (!d) return null;
  return {
    id: d.id,
    name: d.get('name'),
    region: d.get('region') || '',
    country: d.get('country') || '',
    countryCode: d.get('countryCode') || '',
    latitude: d.get('latitude'),
    longitude: d.get('longitude'),
    timezone: d.get('timezone') || null,
    image: d.get('image') || null,
  };
}

function attraction(a) {
  return {
    id: a.id,
    destinationId: a.get('destination')?.id,
    name: a.get('name'),
    category: a.get('category'),
    indoor: !!a.get('indoor'),
    latitude: a.get('location')?.latitude,
    longitude: a.get('location')?.longitude,
    website: a.get('website') || null,
    openingHours: a.get('openingHours') || null,
    wikipedia: a.get('wikipedia') || null,
    wikidata: a.get('wikidata') || null,
    image: a.get('image') || null,
    sourceId: a.get('sourceId'),
  };
}

function trip(t, role) {
  const cur = t.get('currency');
  return {
    id: t.id,
    title: t.get('title'),
    ownerId: t.get('owner')?.id,
    role: role || null,
    destination: destination(t.get('destination')),
    startDate: t.get('startDate'),
    endDate: t.get('endDate'),
    currency: cur,
    budgetMinor: t.get('budgetMinor') || 0,
    budget: fromMinor(t.get('budgetMinor') || 0, cur),
    spentMinor: t.get('spentMinor') || 0,
    spent: fromMinor(t.get('spentMinor') || 0, cur),
    interests: t.get('interests') || [],
    dailyActivityLimit: t.get('dailyActivityLimit') || null,
    notes: t.get('notes') || '',
    itineraryGeneratedAt: iso(t.get('itineraryGeneratedAt')),
    createdAt: iso(t.createdAt),
  };
}

function activity(a) {
  const att = a.get('attraction');
  return {
    id: a.id,
    dayId: a.get('day')?.id,
    order: a.get('order'),
    startTime: a.get('startTime'),
    duration: a.get('duration'),
    name: a.get('name'),
    category: a.get('category'),
    indoor: !!a.get('indoor'),
    notes: a.get('notes') || '',
    latitude: a.get('location')?.latitude ?? null,
    longitude: a.get('location')?.longitude ?? null,
    attractionId: att ? att.id : null,
  };
}

function expense(e) {
  const cur = e.get('currency');
  const tcur = e.get('tripCurrency');
  return {
    id: e.id,
    tripId: e.get('trip')?.id,
    creatorId: e.get('creator')?.id,
    creatorName: e.get('creator')?.get?.('displayName') || null,
    title: e.get('title'),
    category: e.get('category'),
    date: e.get('date'),
    currency: cur,
    amountMinor: e.get('amountMinor'),
    amount: fromMinor(e.get('amountMinor'), cur),
    tripCurrency: tcur,
    convertedMinor: e.get('convertedMinor'),
    converted: fromMinor(e.get('convertedMinor'), tcur),
    rate: e.get('rate'),
    rateDate: e.get('rateDate'),
    createdAt: iso(e.createdAt),
  };
}

function packingItem(p) {
  return {
    id: p.id,
    label: p.get('label'),
    category: p.get('category') || 'other',
    quantity: p.get('quantity') || 1,
    completed: !!p.get('completed'),
    source: p.get('source') || 'manual',
  };
}

function member(m) {
  const u = m.get('user');
  return {
    id: m.id,
    email: m.get('email'),
    role: m.get('role'),
    status: m.get('status'),
    userId: u ? u.id : null,
    displayName: (u && u.get && u.get('displayName')) || null,
    invitedAt: iso(m.createdAt),
  };
}

function notification(n) {
  return {
    id: n.id,
    type: n.get('type'),
    title: n.get('title'),
    message: n.get('message'),
    url: n.get('url') || null,
    tripId: n.get('trip')?.id || null,
    readAt: iso(n.get('readAt')),
    deliveryStatus: n.get('deliveryStatus'),
    createdAt: iso(n.createdAt),
  };
}

module.exports = { iso, destination, attraction, trip, activity, expense, packingItem, member, notification };
