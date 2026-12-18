# Permissions matrix

Roles: **Anon** (signed out) · **User** (signed in, no relation to the trip) · **Viewer** / **Editor** (accepted companion) · **Owner** · **Admin** (member of the `admin` Role).
✅ allowed · ❌ rejected by the server · — not applicable. Every row is enforced in Cloud Code; the UI just hides what you can't do.

| Action (Cloud Function) | Anon | User | Viewer | Editor | Owner | Admin |
|---|---|---|---|---|---|---|
| Register / sign in / reset password | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Search destinations, details, attractions, weather, holidays, convert currency | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Favorites (own only) | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `createTrip` | ❌ | ✅ | — | — | — | ✅ |
| `getTrip`, `getTripSummary`, `getItinerary`, `listExpenses`, `calculateTripBudget`, `listPackingItems`, `listTripMembers`, `checkWeather` | ❌ | ❌ *(“Trip not found”)* | ✅ | ✅ | ✅ | ❌ *(admins see metadata only, via admin functions)* |
| `generateItinerary`, `optimizeItinerary`, edit/add/move/delete activities | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ |
| `addExpense` | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ |
| `updateExpense` / `deleteExpense` | ❌ | ❌ | ❌ | own expenses | ✅ any | ❌ |
| Packing: generate / add / tick / delete | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ |
| `updateTrip`, `deleteTrip` | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| `inviteTripMember`, `updateMemberRole`, remove others | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Leave a trip (remove self) | — | — | ✅ | ✅ | — | — |
| `respondToInvitation` | ❌ | only the invited user | — | — | — | — |
| `registerDeviceToken`, preferences, own notifications | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `sendPushNotification` (custom alert) | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `admin*` functions (stats, users, trips, broadcast, API logs, history, settings) | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Broadcast / disable account | — | — | — | — | — | ✅ with `confirm: true` + UI confirmation, logged in `AdminLog` |

## Direct REST / SDK access
| Class | find/get | create/update/delete |
|---|---|---|
| Destination, Attraction | public read | ❌ |
| `_User` | own object only | create (sign-up); update own profile; `disabled` change rejected by `beforeSave` |
| every other class | ❌ (CLP) | ❌ (CLP) |

Verified by the smoke test step *“Direct REST query for Trip is blocked by CLP”* and by the extended test *“Client cannot self-enable … disabled field”*.

## Server-side checks
- `requireUser` → error 209 if there's no valid session.
- `getTripForUser(tripId, user, level)` loads the trip with the master key, then checks `owner` or an **accepted** `TripMember`. Non-members get the same `OBJECT_NOT_FOUND` as a missing trip.
- `requireAdmin` queries the `admin` Role for the calling user on every call.
- Inputs: `util.str/num/oneOf/email/currency/parseYmd/validateTripDates` reject bad types, ranges, lengths and impossible dates.
