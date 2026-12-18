# TripSmart — Smart Travel Planner & Trip Companion

A full-stack mobile app built with **Expo / React Native (Expo Router, TypeScript)**, a **Back4App (Parse Server) Cloud Code** backend and a **React admin panel**.
Travellers discover destinations, generate weather-aware multi-day itineraries, track multi-currency budgets, share trips with companions and receive real remote push notifications.

| Part | Folder | What's in it |
|---|---|---|
| Mobile app | `mobile/` | 30 screens, Parse auth, push registration, loading/empty/error/offline states |
| Backend | `backend/cloud/` | 62 Cloud Functions (incl. all 10 from the spec), 3 scheduled jobs, triggers |
| Backend scripts | `backend/scripts/` | schema/CLP/index setup, live smoke test, Cloud Code loader check |
| Admin panel | `admin/` | 8 screens (React + Vite), server-enforced admin role, audit log |
| Docs | `docs/` | schema, API, screens, permissions, business rules, plan, tests, dev log, demo script |

```
Mobile app / Admin web ──(session token)──► Back4App Cloud Functions ──► Database (CLP-locked classes)
                                                     │                 └─► External APIs (cached in APICache)
Scheduled Cloud Jobs ──► Expo Push API ──► registered devices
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
| Expo Push API | Remote notifications (not counted toward the five) |

All external calls run **server-side** with a 10 s timeout, one retry on 429/5xx, logging to `APILog`, caching in `APICache` and a stale-copy fallback. See `docs/API.md`.

---

## 1. Prerequisites

* Node.js 20 LTS or newer, Git, a phone with Expo Go (for UI work) and an Android or iOS device for push.
* Accounts: [Back4App](https://www.back4app.com), [Expo](https://expo.dev). For Android push: a Firebase project (free).

## 2. Back4App backend

1. Create a new Back4App app. Copy **Application ID**, **JavaScript key** and **Master key** (App Settings → Security & Keys).
2. Deploy Cloud Code: Dashboard → **Cloud Code** → upload the *contents* of `backend/cloud/` so that `main.js` sits at the root of the Cloud Code `cloud` folder (keep the `lib/` and `functions/` sub-folders), then **Deploy**.
   *CLI alternative:* `b4a configure accountkey`, `b4a new` (link existing app), copy `backend/cloud/*` into the generated `cloud/` folder, `b4a deploy`.
3. Environment variables (Server Settings → Environment Variables):
   ```
   HTTP_USER_AGENT=TripSmart-StudentProject/1.0 (your-email@njit.edu)
   ```
   (Wikipedia and Overpass ask every client to send a descriptive User-Agent.)
4. Create the schema, permissions, indexes and admin role **from your computer** (the master key never leaves your machine):
   ```bash
   cd backend
   cp .env.example .env      # fill in PARSE_APP_ID, PARSE_JS_KEY, PARSE_MASTER_KEY, ADMIN_EMAIL
   npm install
   npm run check             # loads Cloud Code locally, lists every function/job
   npm test                  # unit tests for itinerary, budget and packing logic
   npm run setup             # creates classes, CLPs, indexes, 'admin' role, default AppSettings
   ```
   Register `ADMIN_EMAIL` in the mobile app first, then run `npm run setup` again to add it to the admin role.
5. **Password reset emails:** App Settings → *Verification emails / Password reset* → enable (Back4App sends them).
6. **Scheduled jobs:** Server Settings → **Background Jobs** → *Schedule a job*:
   | Job | Schedule |
   |---|---|
   | `upcomingTripReminders` | Daily, 09:00 UTC |
   | `weatherChecks` | Every 6 hours |
   | `checkPushReceipts` | Hourly (optional — `weatherChecks` also runs it) |
   If your plan can't schedule jobs, use an authorised external scheduler (e.g. a GitHub Actions cron) that `POST`s to `https://parseapi.back4app.com/jobs/<name>` with the `X-Parse-Application-Id` and `X-Parse-Master-Key` headers stored as repository secrets.
7. Live acceptance smoke test (uses only the JS key, like the app):
   ```bash
   npm run smoke             # 20 checks: auth, live APIs, itinerary, budget alerts, packing, privacy, admin rejection
   ```

## 3. Mobile app

```bash
cd mobile
cp .env.example .env         # EXPO_PUBLIC_PARSE_APP_ID / EXPO_PUBLIC_PARSE_JS_KEY (public keys only)
npm install
npx expo start               # scan the QR code with Expo Go
```
Everything except **remote push** works in Expo Go. Since SDK 53, Expo Go on Android can't receive remote pushes, so for push you need a **development build**:

```bash
npm install -g eas-cli && eas login
eas init                                     # prints the projectId → put it in mobile/.env as EAS_PROJECT_ID
eas credentials                              # Android: upload FCM V1 service-account key; iOS: push key (paid Apple account)
eas build --profile development --platform android
npx expo start --dev-client                  # open the installed dev build on the phone
```
Android push setup: create a Firebase project → add an Android app with package `edu.njit.tripsmart` → download `google-services.json` into `mobile/` (it is git-ignored) → in Firebase *Service accounts* generate a private key → upload it with `eas credentials` (FCM V1).
Android maps in a dev build also need `GOOGLE_MAPS_ANDROID_API_KEY` (Maps SDK for Android). iOS uses Apple Maps with no key.

Quick UI check in a browser (map shows a placeholder, no push): `npx expo start --web`.

Checks: `npx tsc --noEmit`, `npx eslint src`.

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
| Cloud Code + job configuration | `backend/cloud/`, section 2.6 above |
| Screen inventory | `docs/SCREENS.md` (+ `docs/screenshots/`) |
| Test results | `docs/TEST_RESULTS.md` |
| Development log | `docs/DEV_LOG.md` |
| Demo video (5–10 min) | follow `docs/DEMO_SCRIPT.md` |
| Evidence of remote push + backend execution | Admin → Notification history (ticket → receipt), Back4App → Jobs status, phone screen recording |

## Attribution

Weather data by [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0; free tier is for non-commercial use). Text from Wikipedia (CC BY-SA 4.0). Map data © OpenStreetMap contributors (ODbL). Rates from Frankfurter. Holidays from Nager.Date.
