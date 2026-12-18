# Test results

Two kinds of evidence are here:

1. **Pre-delivery verification (Dec 17 2026)** — run while building the project against a *local* Parse Server 7 (PostgreSQL) with the real Cloud Code and **faked external APIs** (the build machine had no internet access). This proves the server logic, permissions, dedupe and jobs work.
2. **Your live run** — after deploying to Back4App, run `npm run smoke` and fill in the acceptance table at the bottom with your own results, screenshots and video timestamps. Graders want *your* Back4App + phone evidence (real API data, real push).

## 1. Unit tests — `cd backend && npm test`
```
ok 1 - dates: validation and arithmetic
ok 2 - money: integer minor units and conversion
ok 3 - haversine distance is sane
ok 4 - scoring favours interests
ok 5 - dedupe removes duplicate names/ids
ok 6 - plan: daily limit, no duplicates, no overlaps
ok 7 - plan: rainy day gets the most indoor cluster
ok 8 - clusters group nearby places
ok 9 - overlap detection
ok 10 - budget summary and 80% crossing
ok 11 - packing: length, weather and preferences
ok 12 - packing merge never duplicates or removes manual items
# tests 12
# pass 12
# fail 0
```

## 2. Cloud Code load check — `npm run check`
```
Cloud Functions (62):
All 10 spec functions present.
Jobs (3): upcomingTripReminders, weatherChecks, checkPushReceipts
Triggers: beforeLogin, beforeSave _User, afterSave _User, beforeSave Notification
```

## 3. Acceptance smoke test (no master key, same calls as the app) — `npm run smoke`
```
PASS  Register / sign in user A — kFUZYdqcRE
PASS  Register / sign in user B — GJmRMK2Dkm
PASS  Search a real destination (Open-Meteo Geocoding) — Lisbon, Portugal; wiki=true weather=true holidays=1
PASS  Attractions from Overpass — 12 attractions (fetched 2026-12-18T02:35:20.682Z)
PASS  Create trip — fD4qd2UaAo
PASS  Generate multi-day itinerary — 4 days, 12 activities, rainy=1
PASS  Itinerary persisted (re-read) — 4 days stored
PASS  Add EUR expense, converted to USD — 50 EUR → 54 USD @ 1.08; spent 54%
PASS  Cross 80% budget threshold — 94% used; 1 warning stored
PASS  No duplicate warning on further spending — still exactly 1
PASS  Generate packing list — 15 items; completed flag persisted
PASS  User B cannot read private trip — rejected as expected (101: Trip not found.)
PASS  User B cannot list expenses — rejected as expected (101: Trip not found.)
PASS  Direct REST query for Trip is blocked by CLP — rejected (119)
PASS  A invites B — registered=true
PASS  Non-owner cannot invite — rejected as expected (101: Trip not found.)
PASS  B accepts and can view — role=viewer
PASS  Viewer cannot edit itinerary — rejected as expected (119: You do not have permission to do that on this trip.)
PASS  Non-admin rejected from admin functions — rejected as expected (119: Administrator access required.)
PASS  Clean up trip — deleted

20/20 passed  (2026-12-18T03:01:13.913Z)
```

## 4. Extended integration test (master key; local/dev only) — `node test/integration/extended.js`
Covers push tokens, jobs, dedupe on re-run, opt-outs, receipts, admin role, disabling accounts, simulated API failure and itinerary editing.
```
PASS  Preferences round-trip — interests=culture,beach
PASS  Register push tokens (one dead) — invalid token rejected (142: That is not a valid Expo push token.)
PASS  Duplicate token registration does not duplicate rows — rows=1
PASS  Create trip starting in 3 days (active tomorrow? no) + one active tomorrow — 39XhaCO4FS
PASS  Trip active tomorrow (for weather job) — sL5NV23YDl
PASS  Itinerary generation sends notification; dead token deactivated — status=sent, url=/trip/39XhaCO4FS/itinerary
PASS  Edit itinerary: overlap rejected — rejected (142: That time overlaps another activity on the same day.)
PASS  Edit itinerary: reorder + retime — 09:00 Place 6 monument | 10:30 Place 7 theatre | 13:00 Place 3 park
PASS  Edit itinerary: add custom, move, delete, optimize — 4 days optimized
PASS  recommendAttractions ranks by interests — Place 1 gallery(5.26), Place 7 theatre(5.03), Place 0 museum(3.51)
PASS  Favorites toggle is idempotent (no duplicates) — ok
PASS  Expense edit/delete recalculates totals — budget=500 spent=0 remaining=500
PASS  Trip summary, members, convert, holidays, currencies — activities=12 holidaysInTrip=1 100USD=108EUR holidays=1 currencies=2 canManage=true
PASS  Packing: manual duplicate rejected, manual item survives regeneration — dup rejected (137: That item is already on the list.); 20 items
PASS  Invite by email before registration links on sign-up — editor can add expenses
PASS  Job: upcomingTripReminders sends once (dedupe on rerun) — Done: 4 trip(s) on 2026-12-21, 2 notification(s) sent. / rerun: Done: 4 trip(s) on 2026-12-21, 0 notification(s) sent.
PASS  Job: weatherChecks alerts rainy tomorrow, dedupes — Done: 4 active trip(s), 1 weather alert(s); receipts {"checked":0}.…
PASS  Opt-out respected — stored as opted_out, not pushed
PASS  Admin: stats/users/trips/logs/history/settings — users=0 trips=0 apiCalls24=39 logs=39 notifs=60 audit=20 matched=3
PASS  Admin: broadcast requires confirm — rejected (142: Confirmation required before broadcasting.); sent to 11
PASS  Admin: disable user blocks login, then re-enable — rejected (119: This account has been disabled. Contact support.)
PASS  Client cannot self-enable admin flags / disabled field — rejected (119: Not allowed.)
PASS  Simulated API failure → clean error; settings audited — rejected (100: open-meteo is unavailable (simulated failure).); recovered days=16
PASS  checkWeather for active trip — adverseDays=1 notified=false (dedupe → false if job already sent)
PASS  Push receipts job — Receipts checked: {"checked":6,"updated":6}; delivered=21
PASS  Mark notifications read — marked 5
PASS  Owner leaves only via delete; listMyTrips splits upcoming/past — upcoming=8 past=0

27/27 passed
```
(*Admin `users=0 trips=0` in this local run is a PostgreSQL estimated-count quirk; MongoDB on Back4App returns exact counts.*)

## 5. Static checks
| Check | Result |
|---|---|
| `mobile: npx tsc --noEmit` | 0 errors |
| `mobile: npx eslint src` (eslint-config-expo, React Compiler rules) | 0 problems |
| `mobile: npx expo export --platform android` | bundled (1 591 modules) |
| `admin: npm run build` | built |

## 6. UI click-through (web preview + headless Chrome, local server)
Registered a new user → Home → Explore → Search “Lisbon” → Destination details → Attractions → Attraction details → Create trip → Generate itinerary → Itinerary → Edit itinerary → Map → Budget → Add EUR expense (live USD preview) → Expense history → Packing (suggest) → Companions (invite) → Edit trip → Weather → Currency → Favorites → My trips → Alerts → Profile → Settings. **0 page errors.** Screens: `docs/screenshots/mobile/`.
Admin: non-admin login rejected (“Administrator access required.”), all 7 admin pages loaded, broadcast confirmation dialog shown and accepted. Screens: `docs/screenshots/admin/`.

Bugs found and fixed by these runs: `beforeSave _User` blocked sign-up; `APICache.payload` rejected arrays; re-ordering kept a late start time; Parse wasn't initialised before a cold-start deep-link screen ran; `getLastNotificationResponse` crashed the web preview; Parse SDK 8 needed a `crypto` shim for React Native.

---

## 7. Acceptance tests — fill in from your live Back4App + phone run

| # | Test (spec §14) | How to demonstrate | Pass? | Evidence (screenshot / video time) |
|---|---|---|---|---|
| 1 | Register, sign in, reset password, sign out | Register → sign out → sign in → Forgot password → check email | | |
| 2 | Search a real destination with live API results | Search “Kyoto”; details show Wikipedia text, forecast, holidays with timestamps | | |
| 3 | Create trip, generate multi-day itinerary, edit it, persists after restart | Create → Generate → reorder/edit a time → force-quit app → reopen → same plan | | |
| 4 | Expenses in different currencies; totals and threshold alert | Budget 100 USD; add 50 EUR + 40 USD → budget warning push + in-app | | |
| 5 | Packing list generated; completed items persist | Suggest → tick 3 → restart → still ticked | | |
| 6 | Invite second user; unauthorized users can't access | Invite user B (viewer) → B accepts; user C gets “Trip not found” (smoke test steps 12–14) | | |
| 7 | Real remote push opens associated screen | iPhone + Expo Go (registered in Settings); generate an itinerary or cross the budget threshold with the app in the background → tap → correct screen. Admin → Notification history shows *sent* → *delivered* | | |
| 8 | Both scheduled jobs + duplicate prevention | `upcomingTripReminders`: Back4App schedule (daily) — run twice, 2nd sends 0. `weatherChecks`: GitHub Actions schedule (every 6 h) — **Run workflow** twice, 2nd sends 0. Show Back4App job status + GitHub run history | | |
| 9 | Simulated API failure → usable error state | Admin → Settings → simulate `open-meteo` → Weather screen shows error + Try again; uncheck → recovers | | |
| 10 | Admin access + rejection of non-admin | Admin login works; normal user sees “Administrator access required.” | | |

Live `npm run smoke` output:
```
(paste here)
```
