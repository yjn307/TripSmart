# API documentation

## Part A — External API inventory

All calls are made from Cloud Code (`backend/cloud/lib/apis.js`) through `fetchJson()` → 10 s timeout by default, one retry on HTTP 429/5xx (Overpass and Frankfurter skip the retry and move to the next server instead) (honours `Retry-After`, max 2.5 s), every attempt logged to `APILog`. Results go through `cached()` → stored in `APICache` with `fetchedAt`/`expiresAt`; when the live call fails and an expired copy exists, the stale copy is returned with `stale: true` and the UI shows “offline copy”.

| # | API | Endpoint used | Key? | Cache TTL | Free-tier terms / attribution |
|---|---|---|---|---|---|
| 1 | Open-Meteo Forecast | `api.open-meteo.com/v1/forecast?daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&current=…&forecast_days=16&timezone=auto` | No | 3 h | Free for **non-commercial** use, fair-use limits (~10 000 calls/day). Credit “Open-Meteo.com” (CC BY 4.0) — shown under every forecast. |
| 2 | Open-Meteo Geocoding | `geocoding-api.open-meteo.com/v1/search?name=&count=15` | No | 7 days (default × 14) | Same terms as above. |
| 3 | MediaWiki (Wikipedia) — text, photos (`prop=pageimages`, up to 50 titles per request) and the nearby-places fallback | `en.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages|info&exintro&explaintext&redirects` | No | 7 days | Send a descriptive `User-Agent` (set `HTTP_USER_AGENT`). Text is CC BY-SA 4.0 — attribution + link shown. |
| 4 | Frankfurter | `api.frankfurter.dev/v2/rates?base=&quotes=&date=` and `/v2/currencies`; fallback `api.frankfurter.dev/v1/{date|latest}?base=&symbols=`, then `api.frankfurter.app` (8 s each) | No | historical: 1 year; latest: 6 h | Free, no key; reference rates published on working days (weekend → previous rate). |
| 5 | Nager.Date | `nagerholidays.com/api/v4/Holidays/{CC}/{year}` (fallback `date.nager.at/api/v3/PublicHolidays/{year}/{CC}`) | No | 30 days | Free, open source. |
| 6 | Overpass / OpenStreetMap | `POST overpass-api.de/api/interpreter` (named tourism / historic / leisure / amenity POIs within 5 km); falls back to `overpass.kumi.systems`, `overpass.private.coffee`, `maps.mail.ru` (≤ 16 s in total), then to Wikipedia GeoSearch (`list=geosearch`, 10 km) for notable places | No | 7 days | Shared public server — keep queries light, cache aggressively, send a User-Agent. Data © OpenStreetMap contributors (ODbL) — shown on every list/map. Override with `OVERPASS_URL` env var to use a mirror. |
| — | Expo Push API | `POST exp.host/--/api/v2/push/send`, `/push/getReceipts` | Optional `EXPO_ACCESS_TOKEN` | — | Batches ≤ 100 messages; receipts checked ≥ 15 min later. |

**Map tiles:** the app uses the platform map provider through `react-native-maps` (Apple Maps on iOS, Google Maps SDK on Android) which renders its own legal attribution; OSM attribution is shown for the POI data.

**Error handling:** timeouts, 4xx, 5xx, rate limits, invalid JSON and empty results each produce a clear message (e.g. “overpass timed out.”). The admin panel can force any API to fail (`simulateApiFailure`) to demonstrate the error state.

---

## Part B — Cloud Functions

Call from clients with `Parse.Cloud.run(name, params)`. All require a signed-in user unless noted. Errors are `Parse.Error` with a user-readable message: `142` validation, `101` not found (also used for “not yours”), `119` forbidden, `137` duplicate, `100` external service unavailable, `209` session.

### Spec functions (all 10 implemented)
| Function | Params | Returns | Notes |
|---|---|---|---|
| **generateItinerary** | `tripId`, `interests?[]`, `dailyLimit? 1-8`, `startHour? 6-14` | `{days[], stats{days, activities, rainyDays, daysWithoutForecast}}` | edit access. Validates dates/destination/interests, fetches + caches attractions, scores, clusters, rain-aware day assignment, saves `ItineraryDay` + `Activity`, sends “Itinerary ready”. |
| **calculateTripBudget** | `tripId` | `{budget, spent, remaining, percent, overWarning, overBudget, byCategory, byDay[], count, currency, warnPercent}` | view access. |
| **convertCurrency** | `from`, `to`, `amount`, `date?` | `{result, rate, rateDate, fetchedAt}` | Expense normalisation uses the same rate source inside `addExpense`/`updateExpense`. |
| **recommendAttractions** | `destinationId`, `limit?`, `interests?` | `{recommendations[] (with score), interests}` | Ranks by the user's saved interests. |
| **checkWeather** | `tripId`, `notify?` | `{adverseDays[], notified, withinForecast}` | Also used by the `weatherChecks` job. |
| **generatePackingList** | `tripId`, `extras?[]` | `{added, items[], usedForecast, rainy}` | Never deletes or duplicates existing items. |
| **inviteTripMember** | `tripId`, `email`, `role` (`viewer`/`editor`) | `{member, registered}` | Owner only. Unregistered emails are linked on sign-up. |
| **sendPushNotification** | `userId` or `email`, `title`, `body`, `url?`, `dedupeKey?` | `{notification, deduplicated}` | Admin only; logged in `AdminLog`. |
| **getTripSummary** | `tripId` | `{trip, lengthDays, daysUntilStart, activityCount, budget, packing, travellers, holidays[]}` | view access. |
| **optimizeItinerary** | `tripId` | `{days[]}` | Nearest-neighbour re-ordering per day, times re-flowed. |

### Destinations & data
`searchDestinations{query}` (results include a Wikipedia photo when one exists) · `getPlaceImages{titles[]}` (photos for up to 50 place names, batched per language, cached 30 days) · `getDestinationDetails{destinationId | place}` (upserts destination; returns wiki, weather, holidays, each independently with its own error) · `getAttractions{destinationId, category?}` · `getAttractionDetails{attractionId}` · `getWeather{latitude, longitude}` · `getHolidays{countryCode, year?, from?, to?}` · `listCurrencies` · `toggleFavorite{kind, id}` · `listFavorites`

### Trips
`createTrip{title, destinationId, startDate, endDate, currency, budget, interests[], dailyActivityLimit?, notes?}` · `updateTrip{tripId, …}` (owner; currency locked once expenses exist) · `deleteTrip{tripId}` (owner; cascades) · `listMyTrips` → `{upcoming[], past[]}` · `getTrip{tripId}`

### Itinerary editing (edit access)
`getItinerary{tripId}` · `updateActivity{activityId, startTime?, duration?, notes?, name?}` (rejects overlaps) · `reorderActivities{dayId, orderedIds[]}` · `moveActivityToDay{activityId, dayId}` · `addActivity{dayId, attractionId | name, duration?, startTime?}` · `deleteActivity{activityId}`

### Expenses (edit access)
`addExpense{tripId, title, category, currency, amount, date}` · `updateExpense{expenseId, …}` · `deleteExpense{expenseId}` · `listExpenses{tripId, category?, from?, to?}` · `getExpense{expenseId}` — each change recalculates totals and may fire the one-time budget warning.

### Packing
`listPackingItems{tripId}` · `addPackingItem{tripId, label, category?, quantity?}` · `updatePackingItem{itemId, completed?, label?, quantity?}` · `deletePackingItem{itemId}`

### Companions
`listTripMembers{tripId}` · `listMyInvitations` · `respondToInvitation{memberId, accept}` · `updateMemberRole{memberId, role}` · `removeTripMember{memberId}`

### Notifications & preferences
`registerDeviceToken{expoToken, platform}` · `unregisterDeviceToken{expoToken}` · `listNotifications` · `markNotificationRead{notificationId | all}` · `getPreferences` · `updatePreferences{interests?, homeCurrency?, alerts?, onboarded?}` · `getPublicConfig` (no auth needed)

### Admin (admin role required)
`adminCheck` · `adminStats` · `adminListUsers{search?, page?}` · `adminSetUserDisabled{userId, disabled, confirm:true}` · `adminListTrips{page?}` · `adminBroadcast{title, body, confirm:true}` · `adminApiLogs{api?, onlyFailures?}` · `adminNotificationHistory{status?, type?}` · `adminGetSettings` · `adminUpdateSettings{settings}`

### Jobs
`upcomingTripReminders{daysAhead?=3}` (Back4App scheduler, daily) · `weatherChecks` (GitHub Actions, every 6 h; also checks push receipts) · `checkPushReceipts` — see README §2 step 7. A job can also be started with `POST https://parseapi.back4app.com/jobs/<name>` and the master key, which is what the GitHub workflow does.

### Push payload
```json
{ "to": "ExponentPushToken[…]", "title": "Rain expected tomorrow in Lisbon", "body": "Rain (80% chance). Consider indoor activities.",
  "sound": "default", "channelId": "default",
  "data": { "url": "/trip/AbC123/itinerary", "notificationId": "XyZ", "type": "weather_alert" } }
```
The app opens `data.url` with Expo Router when the notification is tapped (running, background or cold start).
