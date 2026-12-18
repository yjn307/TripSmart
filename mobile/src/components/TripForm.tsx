import { useState } from 'react';
import { Text, View } from 'react-native';
import { addDaysYmd, isYmd, titleCase, todayYmd } from '@/lib/format';
import { colors, space } from '@/theme';
import { Button, Chip, Chips, Field, InlineError, Row } from './ui';

export const INTERESTS = ['culture', 'history', 'nature', 'art', 'family', 'food', 'architecture', 'views', 'religion', 'shopping'];

export type TripFormValues = {
  title: string;
  startDate: string;
  endDate: string;
  currency: string;
  budget: string;
  interests: string[];
  dailyActivityLimit: number;
  notes: string;
};

export function emptyTripForm(homeCurrency = 'USD'): TripFormValues {
  const start = addDaysYmd(todayYmd(), 14);
  return { title: '', startDate: start, endDate: addDaysYmd(start, 3), currency: homeCurrency, budget: '', interests: ['culture'], dailyActivityLimit: 4, notes: '' };
}

/** Client-side validation mirrors the server rules (the server re-validates everything). */
export function validateTrip(v: TripFormValues, { allowPast = false } = {}) {
  const e: Record<string, string> = {};
  if (!v.title.trim()) e.title = 'Give your trip a name.';
  if (!isYmd(v.startDate)) e.startDate = 'Use YYYY-MM-DD.';
  if (!isYmd(v.endDate)) e.endDate = 'Use YYYY-MM-DD.';
  if (!e.startDate && !e.endDate) {
    if (v.endDate < v.startDate) e.endDate = 'End must be on or after the start.';
    else if (!allowPast && v.endDate < todayYmd()) e.endDate = 'The trip can’t end in the past.';
    const len = (new Date(v.endDate).getTime() - new Date(v.startDate).getTime()) / 864e5 + 1;
    if (len > 30) e.endDate = 'Trips can be at most 30 days.';
  }
  if (!/^[A-Za-z]{3}$/.test(v.currency)) e.currency = '3-letter code, e.g. USD.';
  if (v.budget && (!Number.isFinite(Number(v.budget)) || Number(v.budget) < 0)) e.budget = 'Enter a positive number.';
  if (!v.interests.length) e.interests = 'Pick at least one interest.';
  return e;
}

export function TripForm({
  initial, onSubmit, submitLabel, destinationSlot, allowPast, currencyLocked,
}: {
  initial: TripFormValues;
  onSubmit: (v: TripFormValues) => Promise<void>;
  submitLabel: string;
  destinationSlot?: React.ReactNode;
  allowPast?: boolean;
  currencyLocked?: boolean;
}) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof TripFormValues>(k: K, val: TripFormValues[K]) => setV((cur) => ({ ...cur, [k]: val }));

  async function submit() {
    const e = validateTrip(v, { allowPast });
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ ...v, currency: v.currency.toUpperCase() });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      {error && <InlineError message={error} />}
      <Field label="Trip name" value={v.title} onChangeText={(t) => set('title', t)} error={errors.title} placeholder="Spring break in Lisbon" maxLength={80} />
      {destinationSlot}
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Start date" value={v.startDate} onChangeText={(t) => set('startDate', t)} error={errors.startDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="End date" value={v.endDate} onChangeText={(t) => set('endDate', t)} error={errors.endDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
        </View>
      </Row>
      {isYmd(v.startDate) && (
        <Chips>
          {[2, 3, 5, 7].map((n) => (
            <Chip key={n} label={`${n} days`} selected={v.endDate === addDaysYmd(v.startDate, n - 1)} onPress={() => set('endDate', addDaysYmd(v.startDate, n - 1))} />
          ))}
        </Chips>
      )}
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Currency" value={v.currency} onChangeText={(t) => set('currency', t.toUpperCase())} error={errors.currency} autoCapitalize="characters" maxLength={3} editable={!currencyLocked} hint={currencyLocked ? 'Locked after expenses exist' : undefined} />
        </View>
        <View style={{ flex: 2 }}>
          <Field label="Budget (optional)" value={v.budget} onChangeText={(t) => set('budget', t.replace(',', '.'))} error={errors.budget} keyboardType="decimal-pad" placeholder="1500" />
        </View>
      </Row>
      <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 6 }}>Interests</Text>
      <Chips>
        {INTERESTS.map((i) => (
          <Chip key={i} label={titleCase(i)} selected={v.interests.includes(i)} onPress={() => set('interests', v.interests.includes(i) ? v.interests.filter((x) => x !== i) : [...v.interests, i])} />
        ))}
      </Chips>
      {errors.interests && <Text style={{ color: colors.danger, marginTop: -space.sm, marginBottom: space.md }}>{errors.interests}</Text>}
      <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 6 }}>Activities per day</Text>
      <Chips>
        {[2, 3, 4, 5, 6].map((n) => <Chip key={n} label={String(n)} selected={v.dailyActivityLimit === n} onPress={() => set('dailyActivityLimit', n)} />)}
      </Chips>
      <Field label="Notes" value={v.notes} onChangeText={(t) => set('notes', t)} multiline maxLength={1000} placeholder="Flights, hotel, ideas…" />
      <Button title={submitLabel} onPress={submit} loading={busy} />
    </View>
  );
}
