export function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** '2027-05-14' → 'Fri, May 14' (timezone-safe: parsed as UTC). */
export function niceDate(ymd: string, withYear = false) {
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return ymd;
  return `${DOW[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${withYear ? `, ${d.getUTCFullYear()}` : ''}`;
}

export function dateRange(start: string, end: string) {
  return start === end ? niceDate(start, true) : `${niceDate(start)} – ${niceDate(end, true)}`;
}

export function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysYmd(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isYmd(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** "updated 5 min ago" for API data timestamps. */
export function ago(iso: string | null | undefined) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export function minutesToLabel(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}

export function endTime(start: string, duration: number) {
  const [h, m] = start.split(':').map(Number);
  const t = h * 60 + m + duration;
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export function weatherIcon(code: number | undefined): string {
  if (code === undefined || code === null) return 'cloud-outline';
  if (code === 0) return 'sunny-outline';
  if (code <= 3) return 'partly-sunny-outline';
  if (code === 45 || code === 48) return 'cloud-outline';
  if (code >= 71 && code <= 77) return 'snow-outline';
  if (code >= 95) return 'thunderstorm-outline';
  if (code >= 51) return 'rainy-outline';
  return 'cloud-outline';
}

export const CATEGORY_ICON: Record<string, string> = {
  museum: 'business-outline', gallery: 'color-palette-outline', aquarium: 'fish-outline', zoo: 'paw-outline',
  theme_park: 'happy-outline', theatre: 'musical-notes-outline', park: 'leaf-outline', viewpoint: 'eye-outline',
  artwork: 'brush-outline', castle: 'flag-outline', historic: 'library-outline', landmark: 'location-outline',
  market: 'basket-outline', attraction: 'star-outline', custom: 'create-outline',
  lodging: 'bed-outline', food: 'restaurant-outline', transport: 'bus-outline', activities: 'ticket-outline',
  shopping: 'bag-outline', other: 'ellipsis-horizontal-circle-outline',
};

export const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
