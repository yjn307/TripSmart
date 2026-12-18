// Typed wrappers around Parse.Cloud.run. All business logic and external APIs run server-side.
import { Parse } from './parse';
import type {
  Activity, AppNotification, Attraction, BudgetSummary, Destination, Expense, Holiday, Invitation,
  ItineraryDay, Member, PackingItem, Place, Preferences, Trip, Weather, Wiki,
} from './types';

export class ApiError extends Error {
  code: number;
  offline: boolean;
  constructor(message: string, code: number) {
    super(message);
    this.code = code;
    this.offline = code === 100; // Parse.Error.CONNECTION_FAILED
  }
}

const FRIENDLY: Record<number, string> = {
  100: 'Can’t reach the server. Check your connection and try again.',
  101: 'Not found.',
  209: 'Your session expired. Please sign in again.',
};

export async function call<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  try {
    return (await Parse.Cloud.run(name, params)) as T;
  } catch (e: any) {
    const code = typeof e?.code === 'number' ? e.code : 0;
    // Server-side validation messages are written for users; show them as-is.
    const msg = code === 100 && /unavailable|timed out|rate limit|could not be reached|server error/i.test(e?.message || '')
      ? e.message
      : e?.message || FRIENDLY[code] || 'Something went wrong.';
    throw new ApiError(code === 209 ? FRIENDLY[209] : msg, code);
  }
}

type Stamp = { fetchedAt: string; stale?: boolean; source?: string };

export const api = {
  // destinations & external data
  searchDestinations: (query: string) => call<{ results: Place[] } & Stamp>('searchDestinations', { query }),
  getDestinationDetails: (p: { destinationId?: string; place?: Place }) =>
    call<{
      destination: Destination;
      isFavorite: boolean;
      wiki: Wiki | null;
      wikiError: string | null;
      weather: { current: Weather['current']; days: Weather['days']; fetchedAt: string; stale: boolean } | null;
      weatherError: string | null;
      holidays: { upcoming: Holiday[]; fetchedAt: string } | null;
      holidaysError?: string | null;
    }>('getDestinationDetails', p),
  getAttractions: (destinationId: string, category?: string) =>
    call<{ attractions: Attraction[] } & Stamp>('getAttractions', { destinationId, category }),
  getAttractionDetails: (attractionId: string) =>
    call<{ attraction: Attraction; destination: Destination; wiki: Wiki | null; wikiError: string | null; isFavorite: boolean }>('getAttractionDetails', { attractionId }),
  recommendAttractions: (destinationId: string, limit = 6) =>
    call<{ interests: string[]; recommendations: Attraction[]; fetchedAt: string }>('recommendAttractions', { destinationId, limit }),
  getPlaceImages: (titles: string[]) => call<{ images: Record<string, string> }>('getPlaceImages', { titles }),
  getWeather: (latitude: number, longitude: number) => call<Weather>('getWeather', { latitude, longitude }),
  getHolidays: (countryCode: string, year?: number) => call<{ holidays: Holiday[] } & Stamp>('getHolidays', { countryCode, year }),
  listCurrencies: () => call<{ currencies: { code: string; name: string }[]; fetchedAt: string }>('listCurrencies'),
  convertCurrency: (from: string, to: string, amount: number, date?: string) =>
    call<{ from: string; to: string; amount: number; rate: number; result: number; rateDate: string } & Stamp>('convertCurrency', { from, to, amount, date }),
  toggleFavorite: (kind: 'destination' | 'attraction', id: string) => call<{ isFavorite: boolean }>('toggleFavorite', { kind, id }),
  listFavorites: () =>
    call<{ favorites: { id: string; kind: string; destination: Destination | null; attraction: Attraction | null }[] }>('listFavorites'),

  // trips
  listMyTrips: () => call<{ upcoming: Trip[]; past: Trip[] }>('listMyTrips'),
  getTrip: (tripId: string) => call<{ trip: Trip }>('getTrip', { tripId }),
  getTripSummary: (tripId: string) =>
    call<{
      trip: Trip;
      lengthDays: number;
      daysUntilStart: number;
      itineraryDays: number;
      activityCount: number;
      budget: { budgetMinor: number; spentMinor: number; percent: number; overWarning: boolean };
      packing: { total: number; completed: number };
      travellers: number;
      holidays: Holiday[] | null;
    }>('getTripSummary', { tripId }),
  createTrip: (p: Record<string, unknown>) => call<{ trip: Trip }>('createTrip', p),
  updateTrip: (p: Record<string, unknown>) => call<{ trip: Trip }>('updateTrip', p),
  deleteTrip: (tripId: string) => call<{ deleted: boolean }>('deleteTrip', { tripId }),

  // itinerary
  getItinerary: (tripId: string) => call<{ days: ItineraryDay[]; canEdit: boolean; trip: Trip }>('getItinerary', { tripId }),
  generateItinerary: (p: { tripId: string; interests: string[]; dailyLimit: number; startHour: number }) =>
    call<{ days: ItineraryDay[]; stats: { days: number; activities: number; rainyDays: number; daysWithoutForecast: number } }>('generateItinerary', p),
  optimizeItinerary: (tripId: string) => call<{ days: ItineraryDay[] }>('optimizeItinerary', { tripId }),
  updateActivity: (p: { activityId: string; startTime?: string; duration?: number; notes?: string }) => call<{ activity: Activity }>('updateActivity', p),
  reorderActivities: (dayId: string, orderedIds: string[]) => call<{ activities: Activity[] }>('reorderActivities', { dayId, orderedIds }),
  moveActivityToDay: (activityId: string, dayId: string) => call('moveActivityToDay', { activityId, dayId }),
  deleteActivity: (activityId: string) => call('deleteActivity', { activityId }),
  addActivity: (p: { dayId: string; name?: string; attractionId?: string; duration?: number; startTime?: string }) => call<{ activity: Activity }>('addActivity', p),

  // budget
  calculateTripBudget: (tripId: string) => call<BudgetSummary>('calculateTripBudget', { tripId }),
  listExpenses: (tripId: string, filters: { category?: string; from?: string; to?: string } = {}) =>
    call<{ expenses: Expense[]; currency: string }>('listExpenses', { tripId, ...filters }),
  getExpense: (expenseId: string) => call<{ expense: Expense }>('getExpense', { expenseId }),
  addExpense: (p: Record<string, unknown>) => call<{ expense: Expense }>('addExpense', p),
  updateExpense: (p: Record<string, unknown>) => call<{ expense: Expense }>('updateExpense', p),
  deleteExpense: (expenseId: string) => call('deleteExpense', { expenseId }),

  // packing
  listPackingItems: (tripId: string) => call<{ items: PackingItem[]; canEdit: boolean }>('listPackingItems', { tripId }),
  generatePackingList: (tripId: string) => call<{ added: number; items: PackingItem[]; usedForecast: boolean; rainy: boolean }>('generatePackingList', { tripId }),
  addPackingItem: (tripId: string, label: string, quantity = 1) => call<{ item: PackingItem }>('addPackingItem', { tripId, label, quantity }),
  updatePackingItem: (itemId: string, patch: { completed?: boolean; label?: string; quantity?: number }) => call<{ item: PackingItem }>('updatePackingItem', { itemId, ...patch }),
  deletePackingItem: (itemId: string) => call('deletePackingItem', { itemId }),

  // companions
  listTripMembers: (tripId: string) =>
    call<{ owner: { userId: string; displayName: string }; members: Member[]; canManage: boolean }>('listTripMembers', { tripId }),
  inviteTripMember: (tripId: string, email: string, role: 'editor' | 'viewer') => call<{ member: Member; registered: boolean }>('inviteTripMember', { tripId, email, role }),
  updateMemberRole: (memberId: string, role: 'editor' | 'viewer') => call('updateMemberRole', { memberId, role }),
  removeTripMember: (memberId: string) => call('removeTripMember', { memberId }),
  listMyInvitations: () => call<{ invitations: Invitation[] }>('listMyInvitations'),
  respondToInvitation: (memberId: string, accept: boolean) => call<{ tripId: string }>('respondToInvitation', { memberId, accept }),

  // notifications & preferences
  listNotifications: () => call<{ notifications: AppNotification[]; unread: number }>('listNotifications'),
  markNotificationRead: (p: { notificationId?: string; all?: boolean }) => call('markNotificationRead', p),
  registerDeviceToken: (expoToken: string, platform: string) => call('registerDeviceToken', { expoToken, platform }),
  unregisterDeviceToken: (expoToken: string) => call('unregisterDeviceToken', { expoToken }),
  getPreferences: () => call<Preferences>('getPreferences'),
  updatePreferences: (p: Partial<Omit<Preferences, 'availableInterests'>>) => call('updatePreferences', p),
  checkWeather: (tripId: string) => call<{ adverseDays: { date: string; summary: string; precipProb: number | null }[]; fetchedAt: string }>('checkWeather', { tripId }),
  getPublicConfig: () => call<{ maintenanceMessage: string }>('getPublicConfig'),
};
