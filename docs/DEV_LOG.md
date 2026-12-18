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
| | | 2 | Create Back4App app, deploy Cloud Code, run `npm run setup` | | | |
| | | 6 | `eas init`, Firebase FCM V1 key, dev build, first real push | | | |
| | | 8 | `npm run smoke` against Back4App; fill TEST_RESULTS §7 | | | |
| | | 8 | Record demo video (DEMO_SCRIPT.md) | | | |

**Total documented time:** ___ h
