# Demo video script (5–10 min)

Record the phone screen (dev build) and the computer side by side. Before recording: two accounts (A = owner, B = companion), A in the admin role, a trip for A starting **in exactly 3 days**, and one trip active **tomorrow** at a place with rain in the forecast (check the Weather screen; pick any rainy city).

| Time | Show | Spec item |
|---|---|---|
| 0:00 | Repo tree + README architecture diagram, Back4App dashboard (classes, CLPs “no access”) | Architecture & security |
| 0:40 | App cold start → Onboarding → Register a new account → sign out → sign in → Forgot password (show the email) | Acceptance 1 |
| 1:40 | Explore → search a real city → details: Wikipedia text, current weather, holidays, “updated X min ago” stamps → Attractions → an attraction with map | Acceptance 2, APIs |
| 2:40 | Create trip → Generate itinerary (point out rainy-day badge / indoor picks) → Edit itinerary: move an activity, change a time (show overlap rejection) → force-quit and reopen → still there | Acceptance 3 |
| 3:50 | Budget 100 USD → add 50 EUR (live conversion preview) → add 40 USD → **budget warning push arrives** → Budget dashboard | Acceptance 4 |
| 4:40 | Packing → Suggest → tick items → restart app → ticks persisted; add a manual item, suggest again → manual item kept | Acceptance 5 |
| 5:20 | Companions → invite B as viewer → on B's phone/emulator: push “Trip invitation” → accept → B sees trip but no edit buttons. Third account (or `npm run smoke` output) shows “Trip not found” | Acceptance 6 |
| 6:20 | Lock the phone. Back4App → Jobs → run **weatherChecks** → push arrives on the lock screen → tap → app opens the trip's Itinerary. Run it again → job message says 0 sent | Acceptance 7, 8 |
| 7:10 | Run **upcomingTripReminders** twice → first sends, second 0. Show Back4App job status log | Acceptance 8 |
| 7:40 | Admin → Settings → simulate `open-meteo` failure → app Weather screen shows error + Try again → turn off → Try again works. Admin → API monitoring shows the failures | Acceptance 9 |
| 8:30 | Admin login as B → “Administrator access required.” Admin login as A → Dashboard, Users (disable B with confirmation → B is signed out), Notification history showing ticket → receipt “delivered” | Acceptance 10, push evidence |
| 9:30 | Terminal: `npm test` and `npm run smoke` green | Testing |
