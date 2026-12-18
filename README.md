# TripSmart — Smart Travel Planner & Trip Companion

A full-stack mobile app built with **Expo / React Native (Expo Router, TypeScript)**, a **Back4App (Parse Server) Cloud Code** backend and a **React admin panel**.
Travellers discover destinations, generate weather-aware multi-day itineraries, track multi-currency budgets, share trips with companions and receive real remote push notifications.

| Part | Folder | What's in it |
|---|---|---|
| Mobile app | `mobile/` | 30 screens, Parse auth, push registration, loading/empty/error/offline states |
| Backend | `backend/cloud/` | 62 Cloud Functions (incl. all 10 from the spec), 3 jobs, triggers — source code |
| Deployable backend | `backend/dist/main.js` | the whole backend bundled into **one file** to paste into Back4App (`npm run bundle`) |
| Backend scripts | `backend/scripts/` | schema/CLP/index setup, live smoke test, Cloud Code loader check |
| Job scheduler | `.github/workflows/weather-checks.yml` | GitHub Actions timer that runs `weatherChecks` every 6 h |
| Admin panel | `admin/` | 8 screens (React + Vite), server-enforced admin role, audit log |
| Docs | `docs/` | schema, API, screens, permissions, business rules, plan, tests, dev log, demo script |

```
Mobile app / Admin web ──(session token)──► Back4App Cloud Functions ──► Database (CLP-locked classes)
                                                     │                 └─► External APIs (cached in APICache)
Scheduled jobs (Back4App scheduler + GitHub Actions) ──► Expo Push API ──► registered devices
```

## External APIs (6 travel APIs, all free / no key)

| API | Used for |
|---|---|
| Open-Meteo Forecast | 16-day weather, rainy-day detection |
| Open-Meteo Geocoding | City search + coordinates |
| MediaWiki (Wikipedia) | Destination & attraction descriptions and images |
| Frankfurter | Historical + latest exchange rates |
| Nager.Date | Public holidays during the trip |
| Overpass / OpenStreetMap | Attractions / points of interest |
| Expo Push API | Remote notifications (not counted among the six) |

All external calls run **server-side** with timeouts, retries, logging to `APILog`, caching in `APICache` and a stale-copy fallback. Overpass falls back to three mirror servers and Frankfurter to its v1 API when the primary endpoint fails. See `docs/API.md`.

---

## 1. Prerequisites

* Node.js 20 LTS or newer and Git (Windows: `winget install OpenJS.NodeJS.LTS` and `winget install Git.Git`, then **close and reopen** the terminal).
* A phone with **Expo Go**. Tested on an **iPhone**: the app *and real remote push* work in Expo Go on iOS.
* Free accounts: [Back4App](https://www.back4app.com), [Expo](https://expo.dev), [GitHub](https://github.com).

> **Windows notes:** if npm says *"running scripts is disabled"*, run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` once. Use `copy` instead of `cp`. A config file must be named exactly `.env` (no space, no `.txt`) — check with `ls -Force`.

## 2. Back4App backend

1. Create a new Back4App app (*Build new app* → *Backend as a Service*). From **App Settings → Security & Keys** copy the **Application ID**, **JavaScript key** and **Master key**.
2. **Deploy the Cloud Code (one file).** Open **Cloud Code** → click `cloud/main.js` → select all the sample code and paste over it the full contents of **`backend/dist/main.js`** → **Save** → **DEPLOY**. The first line must start with `// TripSmart Cloud Code — single-file bundle`.
   Back4App won't let you delete `main.js`, so paste over it. If you change anything in `backend/cloud/`, rebuild the file with `cd backend && npm run bundle` and paste it again.
3. **Environment variable:** **App Settings → Environment Variables** → add `HTTP_USER_AGENT=TripSmart-StudentProject/1.0 (your-email@njit.edu)` → Save → **DEPLOY** again. (Wikipedia and Overpass ask clients to identify themselves.)
4. **Create the schema from your computer** (the master key never leaves your machine):
   ```bash
   cd backend
   cp .env.example .env      # Windows: copy .env.example .env — fill in PARSE_APP_ID, PARSE_JS_KEY, PARSE_MASTER_KEY, ADMIN_EMAIL
   npm install
   npm run check             # loads Cloud Code locally → "All 10 spec functions present."
   npm test                  # unit tests → pass 12, fail 0
   npm run setup             # creates classes, CLPs, indexes, 'admin' role, default AppSettings → "Setup complete."
   ```
5. **Register `ADMIN_EMAIL` in the mobile app** (section 3), then run `npm run setup` again → *"✔ you@njit.edu is an admin"*.
6. **Password reset emails:** Parse on Back4App sends them by default — test *Forgot password* in the app (check spam). To customise the sender, use the **Verification emails** settings.
7. **Scheduled jobs.** Back4App's free plan allows a limited number of scheduled jobs, so they're split:

   | Job | Where it is scheduled | When |
   |---|---|---|
   | `upcomingTripReminders` | Back4App → **Cloud Code → Jobs → Schedule a job** | daily, 14:00 UTC (9:00 New York) |
   | `weatherChecks` | **GitHub Actions** (`.github/workflows/weather-checks.yml`) | every 6 hours |
   | `checkPushReceipts` | not scheduled separately — `weatherChecks` runs it at the end of every run | — |

   GitHub setup: push the repo, then in **Settings → Secrets and variables → Actions** add `PARSE_APP_ID` and `PARSE_MASTER_KEY`. Test it from the **Actions** tab → *weatherChecks (every 6 hours)* → **Run workflow** (green ✓). A `403` means a secret has a typo or extra space.
   On a paid Back4App plan you can instead schedule all three jobs in Back4App (`0 */6 * * *` for `weatherChecks`).
8. **Live acceptance smoke test** (uses only the JS key, like the app):
   ```bash
   npm run smoke             # 20 checks: auth, live APIs, itinerary, budget alerts, packing, privacy, admin rejection
   ```
   The first attractions request for a new city can time out while the public Overpass servers are busy; the result is still cached for 7 days, so running the test again passes.

## 3. Mobile app

```bash
cd mobile
cp .env.example .env         # EXPO_PUBLIC_PARSE_APP_ID / EXPO_PUBLIC_PARSE_JS_KEY (public keys only — never the master key)
npm install
npx expo start --go          # --go = Expo Go mode
```
Open the app with **Expo Go** (iPhone: scan with the Camera app; Android: scan from inside Expo Go). If the phone can't connect (e.g. campus Wi-Fi), use `npx expo start --go --tunnel`.
Without `--go`, Expo shows a QR code for a *development build* (the project includes `expo-dev-client`) and phones report *"No usable data found"* — press **s** to switch to Expo Go.

### Push notifications

The project is linked to the EAS project `@yjn201/tripsmart` (`extra.eas.projectId` in `app.config.ts`). To use your own Expo account instead, run `eas login` and `eas init` in `mobile/`, then put the printed ID in `app.config.ts` (or `EAS_PROJECT_ID` in `mobile/.env`).

- **iPhone (tested):** remote push works **in Expo Go**. Sign in → allow notifications → **Profile → Settings & notifications → Register this device** → *"This device is registered for push notifications."*
- **Android:** Expo Go on Android can't receive remote push since SDK 53, so use a development build: create a Firebase project with package `edu.njit.tripsmart`, upload its FCM V1 service-account key with `eas credentials`, then `eas build --profile development --platform android` and `npx expo start --dev-client`. Maps in an Android dev build also need `GOOGLE_MAPS_ANDROID_API_KEY`.

Send a test push from **Admin → Send notification**, or generate an itinerary and put the app in the background: the *"Itinerary ready"* push opens the itinerary when tapped. Delivery shows in **Admin → Notification history** (*sent* → *delivered*).

Quick UI check in a browser (map shows a placeholder, no push): `npx expo start --web`. Checks: `npx tsc --noEmit`, `npx eslint src`.

## 4. Admin panel

```bash
cd admin
cp .env.example .env         # VITE_PARSE_APP_ID / VITE_PARSE_JS_KEY
npm install
npm run dev                  # http://localhost:5174
npm run build                # static files in dist/ — host on Back4App Web Hosting, Netlify, etc.
```
Sign in with the account in the `admin` role. Every admin Cloud Function re-checks the role on the server; a normal user gets *“Administrator access required.”*

## 5. Security model (summary)

* **No master key in any client.** Mobile and admin only hold the public App ID + JavaScript key.
* Every private class (`Trip`, `Expense`, `TripMember`, …) has **Class-Level Permissions that deny all client access**; data flows only through Cloud Functions that check ownership/membership first (`getTripForUser`). Objects also carry ACLs as defence in depth.
* Unknown and forbidden trip IDs return the same *“Trip not found”* so IDs can't be probed.
* Owners manage membership; editors may change itinerary/expenses/packing; viewers read only.
* Disabled accounts are blocked in `beforeLogin` and their sessions are revoked. Users can't change their own `disabled` flag.
* All inputs are validated server-side (dates, currency codes, amounts, emails, enum values, lengths).

Full matrix: `docs/PERMISSIONS.md`.

## 6. Submission checklist

| Required item | Where |
|---|---|
| Source | this repository |
| README with setup & deployment | this file |
| Env examples without secrets | `backend/.env.example`, `mobile/.env.example`, `admin/.env.example` |
| Database schema | `docs/SCHEMA.md` (+ `backend/scripts/setup-schema.js`) |
| API documentation | `docs/API.md` |
| Cloud Code + job configuration | `backend/cloud/` (source), `backend/dist/main.js` (deployed), `.github/workflows/`, section 2 steps 2 and 7 |
| Screen inventory | `docs/SCREENS.md` (+ `docs/screenshots/`) |
| Test results | `docs/TEST_RESULTS.md` |
| Development log | `docs/DEV_LOG.md` |
| Demo video (5–10 min) | follow `docs/DEMO_SCRIPT.md` |
| Evidence of remote push + backend execution | Admin → Notification history (ticket → receipt), Back4App → Jobs status, GitHub → Actions runs, phone screen recording |

## Attribution

Weather data by [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0; free tier is for non-commercial use). Text from Wikipedia (CC BY-SA 4.0). Map data © OpenStreetMap contributors (ODbL). Rates from Frankfurter. Holidays from Nager.Date.
