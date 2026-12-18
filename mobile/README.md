# TripSmart mobile app

See the root README for setup. Routes live in `src/app/` (30 screens), shared UI in `src/components/`, Cloud Function wrappers in `src/lib/api.ts`.

```bash
cp .env.example .env
npm install
npx expo start          # Expo Go (no remote push)
npx expo start --dev-client   # development build (push)
npx tsc --noEmit && npx eslint src
```
