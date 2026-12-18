'use strict';
/**
 * TripSmart — Back4App Cloud Code entry point.
 * Deploy the whole `cloud/` folder (Dashboard → Cloud Code → upload, or `b4a deploy`).
 */
require('./triggers').register();
require('./functions/destinations').register();
require('./functions/trips').register();
require('./functions/itinerary').register();
require('./functions/budget').register();
require('./functions/packing').register();
require('./functions/members').register();
require('./functions/notifications').register();
require('./functions/admin').register();
require('./jobs').register();

Parse.Cloud.define('health', async () => ({ ok: true, time: new Date().toISOString() }));
