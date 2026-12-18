# Backend business rules

## Itinerary generation (`generateItinerary`, `lib/itinerary.js`)
1. **Validate** — caller has edit access; trip dates are real dates, end ≥ start, ≤ 30 days, not entirely in the past; destination has coordinates; at least one interest from: culture, history, nature, art, family, food, architecture, views, religion, shopping; daily limit 1–8 (default from the trip, else `AppSettings.defaultDailyActivityLimit`).
2. **Fetch & cache attractions** — Overpass POIs within 6 km, cached 7 days in `APICache` and persisted as `Attraction` rows (deduplicated by OSM id).
3. **Score** — `1 + 3 × (matching interests)` + `1.5` if the place has a Wikipedia/Wikidata link − distance-from-centre penalty (max 2 at ≥ 8 km).
4. **Deduplicate** by id and case-insensitive name.
5. **Group nearby places** — greedy clustering: best remaining place seeds a day, then its nearest unassigned neighbours (Haversine distance) fill it up to the daily limit.
6. **Weather** — Open-Meteo 16-day forecast. A day is *rainy* if its WMO code is rain/snow/storm or precipitation probability ≥ `rainProbabilityThreshold` (60 %). Days beyond the forecast horizon are `rainy = null` → **no weather assumptions**.
7. **Assign days** — rainy days choose first and take the cluster with the highest share of indoor places (museums, galleries, aquariums, theatres, places of worship).
8. **Schedule** — within a day, nearest-neighbour order; start at the chosen hour (default 09:00); each stop gets its typical duration (museum 120 min, park 75, viewpoint 45 …) + 30 min travel buffer → **no overlapping slots**.
9. **Save** — previous days/activities for the trip are replaced; `ItineraryDay` + `Activity` saved; the trip remembers interests/limit; owner and companions get an **“Itinerary ready”** notification.
10. **Manual edits** — time changes that would overlap another activity are rejected; reorder/move re-flow times from the day's earliest start; adding an attraction already on that day is rejected.

## Budget (`budget.js`, `lib/planning.js`)
- Amounts are stored as integer minor units + currency.
- On add/edit, the expense is converted to the **trip currency** using the Frankfurter rate **for the expense date** (future dates use the latest rate). The rate and rate date are stored on the expense.
- After **any** add, edit or delete, totals are recalculated from all expenses and saved on the trip (`spentMinor`).
- **80 % warning** fires only on the transition below → at/above the threshold (`crossedThreshold`), once per trip (`budgetWarningSent` + dedupe key `budget80:<tripId>`), to the owner and accepted companions.
- Trip currency can't change once expenses exist (would invalidate stored conversions).

## Packing (`generatePackingList`)
- Base items always; clothing quantities = trip length capped at 7 (laundry).
- Forecast for trip days (if inside the horizon): min < 10 °C → warm jacket; < 3 °C → gloves + hat; max > 24 °C → sunscreen, sunglasses, sun hat, shorts; any rainy day → umbrella + rain jacket. No forecast → “light layers” reminder.
- Preferences (trip interests + profile interests): nature/hiking → hiking shoes + day pack; beach → swimsuit + towel; business → laptop + outfit; photography → camera; family → snacks.
- Only labels not already on the list are added (case-insensitive). **Manual items are never deleted or changed.** Ticks persist per item.

## Companions
- Only the owner invites, changes roles or removes others. Members may leave.
- Invitations to unregistered emails are stored and linked automatically when that email signs up (`afterSave _User`).
- Pending/declined members have no access. Re-inviting is allowed only after a decline. Max 20 companions.

## Notifications
| Trigger | Type | Dedupe key | Deep link |
|---|---|---|---|
| Trip starts in 3 days (daily job) | `trip_reminder` | `reminder3d:<trip>:<startDate>:<user>` | `/trip/<id>` |
| Rain expected tomorrow during a trip (6-hourly job / `checkWeather{notify}`) | `weather_alert` | `rain:<trip>:<date>:<user>` | `/trip/<id>/itinerary` |
| Spending first crosses 80 % | `budget_warning` | `budget80:<trip>` | `/trip/<id>/budget` |
| Invitation created | `trip_invitation` | `invite:<member>:<time>` | `/trips?tab=invitations` |
| Itinerary saved | `itinerary_ready` | `itinerary:<trip>:<time>` | `/trip/<id>/itinerary` |
| Admin message / broadcast | `admin_message` | optional / `broadcast:<id>` | `/notifications` |

Pipeline: dedupe → store history row → check opt-out (`opted_out`, no push) → no active device (`no_devices`) → Expo send → tickets stored (`sent`/`failed`) → `DeviceNotRegistered` tokens deactivated → receipts checked ≥ 15 min later (`delivered`/`failed`).

## Accounts & admin
- Disabled users can't log in; disabling revokes sessions and deactivates device tokens.
- Admin broadcast and account disabling require `confirm: true` from a confirmation dialog and are written to `AdminLog`.
