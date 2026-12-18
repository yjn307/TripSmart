// Screen 24 — Add (or edit) expense. Conversion to the trip currency happens on the server.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Button, Card, Chip, Chips, Field, InlineError, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { CATEGORY_ICON, isYmd, money, titleCase, todayYmd } from '@/lib/format';
import { colors, space } from '@/theme';

const CATEGORIES = ['lodging', 'food', 'transport', 'activities', 'shopping', 'other'];
const QUICK_CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'MXN', 'CAD'];

export default function AddExpense() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId?: string }>();
  const ctx = useAsync(async () => {
    const [trip, exp] = await Promise.all([api.getTrip(id), expenseId ? api.getExpense(expenseId) : Promise.resolve(null)]);
    return { trip: trip.trip, expense: exp?.expense || null };
  }, [id, expenseId], { onFocus: false });

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [category, setCategory] = useState('food');
  const [date, setDate] = useState(todayYmd());
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ctx.data) return;
    const e = ctx.data.expense;
    if (e) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the form once the server data arrives
      setTitle(e.title);
      setAmount(String(e.amount));
      setCurrency(e.currency);
      setCategory(e.category);
      setDate(e.date);
    } else setCurrency(ctx.data.trip.currency);
  }, [ctx.data]);

  // Live conversion preview (debounced).
  const tripCur = ctx.data?.trip.currency;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the stale preview when inputs change
    setPreview(null);
    const n = Number(amount);
    if (!tripCur || !n || n <= 0 || currency === tripCur || !/^[A-Z]{3}$/.test(currency)) return;
    const t = setTimeout(async () => {
      try {
        const r = await api.convertCurrency(currency, tripCur, n, isYmd(date) && date <= todayYmd() ? date : undefined);
        setPreview(`≈ ${money(r.result, tripCur)} (rate ${r.rate} on ${r.rateDate})`);
      } catch (e: any) {
        setPreview(`Conversion unavailable: ${e.message}`);
      }
    }, 500);
    return () => clearTimeout(t);
  }, [amount, currency, date, tripCur]);

  async function submit() {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = 'What was it for?';
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) e.amount = 'Enter an amount greater than 0.';
    if (!/^[A-Z]{3}$/.test(currency)) e.currency = '3-letter code.';
    if (!isYmd(date)) e.date = 'Use YYYY-MM-DD.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setError(null);
    try {
      const payload = { title: title.trim(), amount: n, currency, category, date };
      if (expenseId) await api.updateExpense({ expenseId, ...payload });
      else await api.addExpense({ tripId: id, ...payload });
      router.back();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    if (!expenseId) return;
    Alert.alert('Delete expense?', title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteExpense(expenseId);
            router.back();
          } catch (e: any) {
            setError(e.message);
          }
        },
      },
    ]);
  }

  return (
    <Screen title={expenseId ? 'Edit expense' : 'Add expense'}>
      <StateView loading={ctx.loading} error={ctx.error} onRetry={ctx.reload}>
        {error && <InlineError message={error} />}
        <Field label="Description" value={title} onChangeText={setTitle} error={errors.title} placeholder="Dinner at Time Out Market" maxLength={120} />
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 2 }}>
            <Field label="Amount" value={amount} onChangeText={(t) => setAmount(t.replace(',', '.'))} error={errors.amount} keyboardType="decimal-pad" placeholder="0.00" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Currency" value={currency} onChangeText={(t) => setCurrency(t.toUpperCase())} error={errors.currency} autoCapitalize="characters" maxLength={3} />
          </View>
        </Row>
        <Chips>
          {[...new Set([tripCur || 'USD', ...QUICK_CURRENCIES])].map((c) => <Chip key={c} label={c} selected={currency === c} onPress={() => setCurrency(c)} />)}
        </Chips>
        {preview && (
          <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft, paddingVertical: space.sm }}>
            <P>{preview}</P>
          </Card>
        )}
        <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 6 }}>Category</Text>
        <Chips>
          {CATEGORIES.map((c) => <Chip key={c} label={titleCase(c)} icon={CATEGORY_ICON[c]} selected={category === c} onPress={() => setCategory(c)} />)}
        </Chips>
        <Field label="Date" value={date} onChangeText={setDate} error={errors.date} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
        <Button title={expenseId ? 'Save changes' : 'Add expense'} onPress={submit} loading={busy} />
        {expenseId && <Button title="Delete expense" variant="ghost" onPress={remove} style={{ marginTop: space.sm }} />}
      </StateView>
    </Screen>
  );
}
