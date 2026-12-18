# Database schema (Back4App / Parse)

Created by `backend/scripts/setup-schema.js`. Relationships use **Pointers**. Unless stated, a class's CLP is **master-key only** — clients reach it exclusively through Cloud Functions that check ownership first. Objects also carry ACLs (defence in depth).

| Class | Fields (type) | Indexes | CLP | ACL on objects |
|---|---|---|---|---|
| `_User` | email, username, password, `displayName` (String), `disabled` (Boolean) | built-in | create: public · get/update: authenticated (ACL = self) · find/delete: none · `email` protected | Parse default (self write) |
| `UserPreferences` | user → _User, interests (Array), homeCurrency (String), alerts (Object: tripReminders, weather, budget, invitations, itinerary, admin → Boolean), onboarded (Boolean) | user | master only | owner read/write |
| `Destination` | name, region, country, countryCode, latitude, longitude (Number), location (GeoPoint), **sourceId** (String, e.g. `om:2267057`), timezone, image | sourceId | **public read**, no client write | public read |
| `Attraction` | destination → Destination, name, category, indoor (Boolean), location (GeoPoint), **sourceId** (`osm:node/123`), website, openingHours, wikipedia, wikidata | destination+sourceId | **public read**, no client write | public read |
| `Trip` | owner → _User, destination → Destination, title, startDate, endDate (String YYYY-MM-DD), currency, **budgetMinor**, **spentMinor** (Number, minor units), budgetWarningSent (Boolean), interests (Array), dailyActivityLimit (Number), notes, itineraryGeneratedAt (Date) | owner, startDate | master only | owner |
| `TripMember` | trip → Trip, user → _User (null until they register), email, role (`editor`/`viewer`), status (`pending`/`accepted`/`declined`), invitedBy → _User, respondedAt | trip+email, user+status | master only | none (master) |
| `ItineraryDay` | trip → Trip, date (String), rainy (Boolean or null = beyond forecast), weatherSummary | trip+date | master only | trip owner + members (read) |
| `Activity` | day → ItineraryDay, attraction → Attraction (optional), name, category, indoor, location (GeoPoint), startTime (`HH:MM`), duration (min), order, notes, score | day+order | master only | trip owner + members (read) |
| `Expense` | trip → Trip, creator → _User, title, category, date, currency, **amountMinor**, tripCurrency, **convertedMinor**, rate, rateDate | trip+date | master only | trip owner + members (read) |
| `Favorite` | user → _User, kind (`destination`/`attraction`), destination → Destination, attraction → Attraction | user+destination, user+attraction | master only | owner |
| `PackingItem` | trip → Trip, label, category, quantity, completed (Boolean), source (`manual`/`suggested`) | trip | master only | trip owner + members (read) |
| `Notification` | recipient → _User, trip → Trip, sentBy → _User, type, title, message, url (deep link), readAt (Date), **dedupeKey**, deliveryStatus (`pending`/`sent`/`delivered`/`failed`/`opted_out`/`no_devices`), tickets (Array of {token, ticketId, status, receipt}), sentAt, error | recipient+dedupeKey, recipient+createdAt, deliveryStatus+sentAt | master only | recipient read |
| `DeviceToken` | user → _User, **expoToken**, platform, active (Boolean), lastSeenAt | expoToken, user+active | master only | none |
| `APICache` | **cacheKey**, payload (Object `{v: data}`), fetchedAt, expiresAt | cacheKey | master only | none |
| `APILog` | api, url (secrets masked), status, ok, durationMs, error | api+createdAt | master only | none |
| `AdminLog` | admin → _User, action, details (Object) | — | master only | none |
| `AppSettings` | defaultDailyActivityLimit, cacheTtlHours, rainProbabilityThreshold, budgetWarningPercent, maintenanceMessage, simulateApiFailure (Array) | — | master only | none |
| `_Role` `admin` | users relation | — | Parse default | not public |

## Uniqueness rules (enforced in Cloud Code)
- **Favorites:** `toggleFavorite` looks up (user, target) before creating → no duplicates.
- **Memberships:** one `TripMember` per (trip, email); re-inviting is only allowed after a decline.
- **Device tokens:** one row per `expoToken`; re-registering moves it to the current user.
- **Notifications:** one per (recipient, dedupeKey), checked in `notifyUser` and again in a `beforeSave` trigger (race-safe).
- **Destinations / attractions:** upserted by `sourceId`.
- **Packing items:** case-insensitive unique label per trip.

## Money
Amounts are integers in the currency's minor unit (cents; JPY/KRW/ISK/CLP/VND have 0 decimals). Each expense stores the original amount + currency **and** the converted amount + the exact rate and rate date used, so totals never change when rates move.
