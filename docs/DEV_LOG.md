# Development log

Record every working session: date, time spent, what you asked Claude (prompt), problems and how you solved them, and the commit. Keep adding entries as you deploy, test on your phone and record the demo — the spec requires at least 10 documented hours.

| Date | Time | Phase | Prompt / task | Problem | Solution | Commit |
|---|---|---|---|---|---|---|
| 2026-12-17 | (session) | 0–8 | “Help me complete the student project” — Claude generated the planning docs, Back4App Cloud Code, Expo app (30 screens), admin panel and tests from the TripSmart spec | Parse SDK 8 needs Node `crypto` in React Native | Metro resolver maps `crypto` → `src/shims/crypto.js` (expo-crypto `randomUUID`) | initial |
| 2026-12-17 | | 4 | Run smoke test on local Parse Server | `beforeSave _User` used `dirty('disabled')`, which blocked every sign-up | Compare with `req.original` instead | |
| 2026-12-17 | | 3 | Cache API responses | `APICache.payload` is an Object column; arrays (search results) were rejected | Store `{ v: data }` and unwrap on read | |
| 2026-12-17 | | 4 | Reorder activities | Re-flow started from the moved item's old (late) time | Re-flow from the day's earliest start time | |
| 2026-12-17 | | 6 | Cold-start deep link from a notification | Screen effects ran before `AuthProvider` initialised Parse (child effects run first) | Initialise Parse when `lib/parse.ts` is imported | |
| 2026-12-17 | | 7 | Admin panel in Vite | Parse CommonJS entry → “e is not a constructor” | Load `parse/dist/parse.min.js` (UMD) and use `window.Parse` | |
| | | | | | | |
| 2026-12-18 | | 1 | Install tools on Windows | `node` not recognised; then winget said Node was already installed | Node's folder wasn't on PATH in the open terminal — reopened PowerShell | |
| 2026-12-18 | | 1 | First `npm install` | PowerShell: "running scripts is disabled" | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` | |
| 2026-12-18 | | 1 | Run the app with Expo Go | `expo` module not installed; then the QR code gave "No usable data found" | Ran `npm install` in `mobile/`; the QR code was for a development build — `npx expo start --go` | |
| 2026-12-18 | | 2 | Create Back4App app, deploy Cloud Code | Dashboard can't delete `main.js` or easily upload folders | Bundled the whole backend into one file (`npm run bundle` → `dist/main.js`) and pasted it over `main.js` | |
| 2026-12-18 | | 2 | `npm run setup` | "Set PARSE_APP_ID and PARSE_MASTER_KEY" although keys were filled in | File was named `. env` (with a space) — renamed to `.env` | |
| 2026-12-18 | | 3 | App showed `Invalid function: "listMyTrips"` | Cloud Code wasn't running the uploaded code | Rebuilt the bundle for Node 12 compatibility, re-pasted and deployed | |
| 2026-12-18 | | 3 | `npm run smoke` 14/20 → 19/20 → 20/20 | Overpass "server error"/timeouts; Frankfurter timeout | Added Overpass mirrors + lighter query and a Frankfurter v1 fallback; attractions cache for 7 days | |
| 2026-12-18 | | 6 | Schedule jobs | Back4App free plan: "Job limit reached" | `upcomingTripReminders` on Back4App; `weatherChecks` via GitHub Actions (repo secrets) — first run 403 until the master-key secret was re-pasted | |
| 2026-12-18 | | 6 | First git commit | `mobile` committed as an empty submodule (`mode 160000`) | Removed `mobile/.git`, re-added the folder, pushed to GitHub | |
| 2026-12-18 | | 6 | Push notifications on iPhone | Needed an EAS project ID; `eas init` can't edit `app.config.ts` | Added the ID to `app.config.ts`; registered the device in Expo Go; admin test push and "Itinerary ready" push received | |
| | | 8 | Fill TEST_RESULTS §7 acceptance table | | | |
| | | 8 | Record demo video (DEMO_SCRIPT.md) | | | |

**Total documented time:** ___ h
