# Screen inventory

Screenshots in `docs/screenshots/` were captured from the web preview running against a local Parse Server (external APIs faked, so names like “Place 0 museum” are test data; on Back4App you'll see real OSM places). The map shows a placeholder on web; on a phone it's the native map.

Every data screen has **loading**, **empty**, **error + Try again**, and an **offline banner** (NetInfo). API-backed sections show a source + “updated X min ago” stamp.

## Mobile (30)
| # | Screen | Route (`mobile/src/app/…`) | Functionality | Cloud Functions |
|---|---|---|---|---|
| 1 | Splash | `index.tsx` | Initialise Parse, restore & validate session, route to onboarding/login/home | — |
| 2 | Onboarding | `(auth)/onboarding.tsx` | 4-page feature intro, skip | — |
| 3 | Login | `(auth)/login.tsx` | Email + password | Parse `logIn` |
| 4 | Registration | `(auth)/register.tsx` | Name, email, password rules, confirm | Parse `signUp` |
| 5 | Forgot password | `(auth)/forgot-password.tsx` | Request reset email | `requestPasswordReset` |
| 6 | Home | `(tabs)/home.tsx` | Upcoming trips, recommendations for next trip, tools, maintenance banner | listMyTrips, recommendAttractions, getPublicConfig |
| 7 | Explore | `(tabs)/explore.tsx` | Featured searches, saved destinations | listFavorites |
| 8 | Destination search | `destination/search.tsx` | Debounced live search, country + size filters | searchDestinations |
| 9 | Destination details | `destination/details.tsx` | Wikipedia summary, current weather + 5 days, holidays, favorite, plan trip | getDestinationDetails, toggleFavorite |
| 10 | Attractions | `destination/attractions.tsx` | OSM POIs, category chips, name filter | getAttractions |
| 11 | Attraction details | `attraction/[id].tsx` | Map pin, hours, website, Wikipedia, add to itinerary, favorite | getAttractionDetails, addActivity |
| 12 | Favorites | `favorites.tsx` | Saved destinations/attractions, remove | listFavorites, toggleFavorite |
| 13 | My trips | `(tabs)/trips.tsx` | Upcoming / past / invitations (accept/decline) | listMyTrips, listMyInvitations, respondToInvitation |
| 14 | Create trip | `trip/create.tsx` | Destination picker, dates, quick lengths, currency, budget, interests, activities/day | createTrip |
| 15 | Trip details | `trip/[id]/index.tsx` | Stats, budget bar, rain warning, holidays during trip, links, edit/delete | getTripSummary, checkWeather, deleteTrip |
| 16 | Edit trip | `trip/[id]/edit.tsx` | Owner-only form; currency locked after expenses | updateTrip |
| 17 | Itinerary | `trip/[id]/itinerary.tsx` | Day tabs, timeline, rain badges | getItinerary |
| 18 | Generate itinerary | `trip/[id]/generate.tsx` | Interests, activities/day, start hour, replace confirmation | generateItinerary |
| 19 | Edit itinerary | `trip/[id]/edit-itinerary.tsx` | Reorder, edit time/duration/notes, move day, add custom, remove, optimize | reorderActivities, updateActivity, moveActivityToDay, addActivity, deleteActivity, optimizeItinerary |
| 20 | Map | `trip/[id]/map.tsx` | Markers + route per day, colour by day, fit to stops | getItinerary |
| 21 | Weather | `weather.tsx` | 16-day forecast, trip days and rain highlighted, beyond-horizon notice | getWeather |
| 22 | Currency converter | `currency.tsx` | Live or historical conversion, swap, quick picks | convertCurrency, listCurrencies |
| 23 | Budget dashboard | `trip/[id]/budget.tsx` | Remaining, progress, 80 % warning, by category, by day | calculateTripBudget |
| 24 | Add expense | `trip/[id]/add-expense.tsx` | Any currency with live converted preview; also edit/delete | addExpense, updateExpense, deleteExpense, convertCurrency |
| 25 | Expense history | `trip/[id]/expenses.tsx` | Filter by category and date range, totals, original + converted | listExpenses |
| 26 | Packing checklist | `trip/[id]/packing.tsx` | Suggestions, manual items, tick (persisted), progress | generatePackingList, add/update/deletePackingItem |
| 27 | Travel companions | `trip/[id]/companions.tsx` | Invite by email with role, change role, remove, leave | listTripMembers, inviteTripMember, updateMemberRole, removeTripMember |
| 28 | Notification center | `(tabs)/notifications.tsx` | Unread markers, mark all read, tap opens related screen | listNotifications, markNotificationRead |
| 29 | Profile | `(tabs)/profile.tsx` | Display name, home currency, interests, sign out | updatePreferences |
| 30 | Settings | `settings.tsx` | Push permission status, register device, per-type alert opt-outs | updatePreferences, registerDeviceToken |

## Admin web (8)
| # | Screen | File | Functionality |
|---|---|---|---|
| 1 | Admin login | `pages/Login.tsx` | Sign in, then `adminCheck` — non-admins are signed out with an error |
| 2 | Dashboard | `pages/Dashboard.tsx` | Users, disabled, trips, devices, notifications, failures, API calls |
| 3 | User management | `pages/Users.tsx` | Search, paginate, disable/enable with confirmation |
| 4 | Trip management | `pages/Trips.tsx` | Trip metadata (no private expenses) |
| 5 | Push notifications | `pages/Push.tsx` | Send to one user, or broadcast after a confirmation dialog |
| 6 | API monitoring | `pages/ApiMonitor.tsx` | 24 h calls/failures/latency per API, recent call log, failures filter |
| 7 | Notification history | `pages/NotificationHistory.tsx` | Status, Expo tickets → receipts, read time, filters |
| 8 | Application settings | `pages/Settings.tsx` | Global config, API-failure simulation, audit log |

## Screen map
```
Splash ─► Onboarding ─► Register ─┐
   └────► Login ◄─────────────────┤──► Forgot password
                                  ▼
 Tabs: Home ── Explore ── My trips ── Alerts ── Profile
        │        │           │          │          ├─► Settings
        │        ▼           │          │          ├─► Favorites
        │   Destination search ─► Destination details ─► Attractions ─► Attraction details
        │                                 │
        └─────────► Create trip ◄─────────┘
                        ▼
                   Trip details ─┬─► Itinerary ─► Generate / Edit itinerary / Map
                                 ├─► Weather
                                 ├─► Budget ─► Add expense / Expense history
                                 ├─► Packing
                                 ├─► Companions
                                 └─► Edit trip
 Currency converter: from Home tools / Profile.   Notifications deep-link to Trip details, Itinerary, Budget, My trips.
```
