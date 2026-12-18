// Shapes returned by the Cloud Functions (see backend/cloud/lib/serialize.js).

export type Place = {
  sourceId: string;
  name: string;
  region: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  population: number | null;
  timezone: string | null;
  image?: string | null;
};

export type Destination = {
  id: string;
  name: string;
  region: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string | null;
  image: string | null;
};

export type Attraction = {
  id: string;
  destinationId: string;
  name: string;
  category: string;
  indoor: boolean;
  latitude: number;
  longitude: number;
  website: string | null;
  openingHours: string | null;
  wikipedia: string | null;
  image?: string | null;
  score?: number;
};

export type Wiki = { title: string; extract: string; image: string | null; url: string; attribution: string; fetchedAt: string };

export type WeatherDay = {
  date: string;
  code: number;
  summary: string;
  tMax: number;
  tMin: number;
  precipProb: number | null;
  precipMm: number | null;
  adverse?: boolean;
};

export type Weather = {
  timezone: string;
  current: { temperature: number; code: number; summary: string; wind: number } | null;
  days: WeatherDay[];
  fetchedAt: string;
  stale: boolean;
  source?: string;
};

export type Holiday = { date: string; name: string; localName: string | null; national: boolean };

export type Role = 'owner' | 'editor' | 'viewer';

export type Trip = {
  id: string;
  title: string;
  ownerId: string;
  role: Role | null;
  destination: Destination;
  startDate: string;
  endDate: string;
  currency: string;
  budgetMinor: number;
  budget: number;
  spentMinor: number;
  spent: number;
  interests: string[];
  dailyActivityLimit: number | null;
  notes: string;
  itineraryGeneratedAt: string | null;
  createdAt: string;
};

export type Activity = {
  id: string;
  dayId: string;
  order: number;
  startTime: string;
  duration: number;
  name: string;
  category: string;
  indoor: boolean;
  notes: string;
  latitude: number | null;
  longitude: number | null;
  attractionId: string | null;
};

export type ItineraryDay = { id: string; date: string; rainy: boolean | null; weatherSummary: string | null; activities: Activity[] };

export type Expense = {
  id: string;
  tripId: string;
  creatorId: string;
  creatorName: string | null;
  title: string;
  category: string;
  date: string;
  currency: string;
  amount: number;
  tripCurrency: string;
  converted: number;
  rate: number;
  rateDate: string;
};

export type BudgetSummary = {
  currency: string;
  budget: number;
  spent: number;
  remaining: number;
  percent: number;
  overWarning: boolean;
  overBudget: boolean;
  warnPercent: number;
  byCategory: Record<string, number>;
  byDay: { date: string; amount: number }[];
  count: number;
  categories: string[];
  trip: Trip;
};

export type PackingItem = { id: string; label: string; category: string; quantity: number; completed: boolean; source: 'manual' | 'suggested' };

export type Member = { id: string; email: string; role: 'editor' | 'viewer'; status: 'pending' | 'accepted' | 'declined'; userId: string | null; displayName: string | null };

export type AppNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  url: string | null;
  tripId: string | null;
  readAt: string | null;
  deliveryStatus: string;
  createdAt: string;
};

export type Preferences = {
  interests: string[];
  homeCurrency: string;
  alerts: Record<string, boolean>;
  onboarded: boolean;
  availableInterests: string[];
};

export type Invitation = {
  id: string;
  role: string;
  tripTitle: string;
  destination: Destination;
  startDate: string;
  endDate: string;
  invitedBy: string | null;
};
