# CLAUDE.md — TripSmart project rules

## Stack
- **mobile/** Expo SDK 58, React Native, Expo Router (routes in `mobile/src/app/`), TypeScript strict, Parse JS SDK 8 (`parse/react-native.js`).
- **backend/cloud/** Back4App Parse Server Cloud Code (CommonJS JavaScript). Entry `main.js`.
- **admin/** React 19 + Vite + TypeScript, Parse browser bundle.
- Push: `expo-notifications` on device → Expo Push API from Cloud Code.

## Architecture rules
1. Clients never talk to external APIs or to private classes directly. Everything goes through a Cloud Function.
2. Every privileged Cloud Function starts with `requireUser()` and then `getTripForUser(tripId, user, 'view'|'edit'|'owner')` or `requireAdmin()`. Use the master key (`M`) only **after** that check.
3. The master key exists only in Back4App and in `backend/.env` for local scripts. Never import it in `mobile/` or `admin/`.
4. External calls use `lib/http.js` `fetchJson()` (timeout, retry, APILog) wrapped by `cached()` (APICache). Return `fetchedAt`/`stale` so the UI can show a data timestamp.
5. Money is stored as integer minor units (`amountMinor`, `convertedMinor`) + currency code. Convert with `util.convertMinor`.
6. Trip dates are `'YYYY-MM-DD'` strings (timezone-free).
7. Notifications go through `lib/push.js notifyUser()` with a `dedupeKey`. Never call the Expo API elsewhere.
8. Pure logic (itinerary, budget, packing) lives in `lib/itinerary.js` and `lib/planning.js` and is unit-tested.

## Conventions
- Mobile screens: `useAsync()` for data + `<StateView>` for loading/empty/error/retry; `<DataStamp>` under any API data; `<InlineError>` for a failed section.
- Validate on the client for UX, **always** re-validate on the server.
- Add a new Cloud Function → add its wrapper to `mobile/src/lib/api.ts` and document it in `docs/API.md`.
- New class → add it to `backend/scripts/setup-schema.js` (fields, CLP, indexes) and `docs/SCHEMA.md`.
- Use `npx expo install <pkg>` for mobile dependencies.

## Deploying Cloud Code
Back4App runs the single bundled file. After any change in `backend/cloud/`: `cd backend && npm run bundle`, then paste `backend/dist/main.js` over `cloud/main.js` in the Back4App dashboard and click **DEPLOY**. Commit both the source and `dist/main.js`.

## Commands
```bash
cd backend && npm run check && npm test          # Cloud Code loads + unit tests
cd backend && npm run bundle                      # rebuild dist/main.js for Back4App
cd backend && npm run smoke                       # live end-to-end against Back4App
cd mobile && npx tsc --noEmit && npx eslint src   # typecheck + lint
cd admin && npm run build
```

## Workflow
Propose a plan before editing. Work one phase at a time, run the checks above, review the diff, commit with a clear message, and add an entry to `docs/DEV_LOG.md` (time, prompt, problem, solution).
