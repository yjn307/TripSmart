# Architecture & implementation plan (spec §3)

This is the planning package to submit before coding: screen map and wireframes (`SCREENS.md` + `screenshots/`), database schema (`SCHEMA.md`), API inventory (`API.md` part A), permissions matrix (`PERMISSIONS.md`), business rules (`BUSINESS_RULES.md`) and the phased plan below.

## Architecture
```
┌──────────────┐   Parse SDK (session token)   ┌───────────────────────────── Back4App ─────────────────────────────┐
│ Expo app     │ ────────────────────────────► │ Cloud Functions  ─ auth/ownership checks ─► Classes (CLP: master)   │
│ (30 screens) │ ◄──────────── JSON ────────── │        │                                                           │
└──────────────┘                               │        ├─► lib/http.js ─► Open-Meteo, Geocoding, MediaWiki,         │
┌──────────────┐                               │        │                 Frankfurter, Nager.Date, Overpass          │
│ Admin (React)│ ────── admin* functions ────► │        │         (timeouts, retry, APILog, APICache)               │
└──────────────┘                               │ Cloud Jobs ─► lib/push.js ─► Expo Push API ─► devices (FCM/APNs)   │
                                               └─────────────────────────────────────────────────────────────────────┘
```

## Key decisions
| Decision | Why |
|---|---|
| All private data via Cloud Functions; CLPs deny direct access | One place to enforce ownership/membership; impossible to leak another user's trip through REST queries |
| Same “not found” for missing and forbidden trips | Prevents probing object IDs |
| External APIs only server-side, cached in `APICache` | Hides keys/user-agents, respects free-tier limits, gives timestamps and offline copies |
| Minor-unit integers + stored rate per expense | No float drift; historical totals never change |
| Dates as `YYYY-MM-DD` strings | Trip days don't shift with phone timezones |
| Dedupe keys on notifications | Jobs can safely re-run; satisfies “prevent duplicate alerts” |
| Pure logic modules with unit tests | Itinerary/budget/packing rules testable without a server |
| Platform maps (Apple/Google) | Compliant tiles + attribution without running a tile server |

## Phases (each: implement → test → review diff → commit → dev-log entry)
| Phase | Scope | Done when | Est. h |
|---|---|---|---|
| 0 Planning | This package, CLAUDE.md | Docs reviewed/approved | 1.5 |
| 1 Expo setup & navigation | Router groups, tabs, theme, UI kit, auth guard | App navigates through empty screens | 1 |
| 2 Back4App DB & auth | `setup-schema.js`, register/login/reset, profile | Can register and sign in on device | 2 |
| 3 External APIs | `http.js`, `apis.js`, destination/search/details/attractions/weather/currency | Live data with timestamps; failure shows error state | 2.5 |
| 4 Cloud Functions & logic | trips, itinerary, budget, packing, members | `npm test` + `npm run smoke` green | 3 |
| 5 Mobile UI | remaining screens, states, edit flows | All 30 screens usable | 4 |
| 6 Push & jobs | device tokens, notifyUser, jobs, receipts, deep links, dev build | Real push received and opens screen; jobs scheduled | 2 |
| 7 Admin panel | 8 screens, role check, audit log | Non-admin rejected; broadcast confirmed | 2 |
| 8 Testing & polish | acceptance tests, video, docs | TEST_RESULTS filled, video recorded | 2 |
| | | **Total** | **20** |

## Risks verified early
- **Expo Go can't receive remote push on Android (SDK 53+)** → tested on an iPhone instead, where remote push works in Expo Go; Android would need a development build + Firebase FCM V1 credentials.
- **Overpass public server can be slow/rate-limited** → confirmed during deployment; added three mirror servers, a lighter query, a 7-day cache and a stale fallback.
- **Open-Meteo free tier is non-commercial** → acceptable for a student project; attribution shown.
- **Back4App plan limits** (requests, jobs) → caching keeps request counts low. The free plan's scheduled-job limit was hit, so `weatherChecks` runs from GitHub Actions while `upcomingTripReminders` stays on Back4App.
