// Screen 22 — Currency converter (Frankfurter rates via the convertCurrency Cloud Function).
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Card, Chip, Chips, DataStamp, Field, Icon, InlineError, P, Row, Screen } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { isYmd, money } from '@/lib/format';
import { colors, space } from '@/theme';

const POPULAR = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'MXN', 'AUD', 'CHF'];

export default function CurrencyConverter() {
  const prefs = useAsync(() => api.getPreferences(), [], { onFocus: false });
  const currencies = useAsync(() => api.listCurrencies(), [], { onFocus: false });
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('EUR');
  const [amount, setAmount] = useState('100');
  const [date, setDate] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.convertCurrency>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the form once the server data arrives
    if (prefs.data?.homeCurrency) setFrom(prefs.data.homeCurrency);
  }, [prefs.data]);

  useEffect(() => {
    const n = Number(amount);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset result when inputs change
    setError(null);
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || !Number.isFinite(n) || n < 0) return setResult(null);
    if (date && !isYmd(date)) return;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setResult(await api.convertCurrency(from, to, n, date || undefined));
      } catch (e: any) {
        setResult(null);
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [from, to, amount, date]);

  const names = Object.fromEntries((currencies.data?.currencies || []).map((c) => [c.code, c.name]));

  return (
    <Screen title="Currency converter">
      <Field label="Amount" value={amount} onChangeText={(t) => setAmount(t.replace(',', '.'))} keyboardType="decimal-pad" />
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field label="From" value={from} onChangeText={(t) => setFrom(t.toUpperCase())} autoCapitalize="characters" maxLength={3} hint={names[from]} /></View>
        <Pressable onPress={() => { setFrom(to); setTo(from); }} style={{ padding: space.md, marginBottom: space.xl }} accessibilityLabel="Swap currencies">
          <Icon name="swap-horizontal" color={colors.primary} size={24} />
        </Pressable>
        <View style={{ flex: 1 }}><Field label="To" value={to} onChangeText={(t) => setTo(t.toUpperCase())} autoCapitalize="characters" maxLength={3} hint={names[to]} /></View>
      </Row>
      <Chips>
        {POPULAR.map((c) => <Chip key={c} label={c} selected={to === c} onPress={() => setTo(c)} />)}
      </Chips>
      <Field label="Historical date (optional)" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD — leave empty for latest" error={date && !isYmd(date) ? 'Use YYYY-MM-DD' : null} />

      {error && <InlineError message={error} />}
      {result && (
        <Card style={{ alignItems: 'center', opacity: loading ? 0.6 : 1 }}>
          <P muted>{money(result.amount, result.from)} =</P>
          <Text style={{ fontSize: 34, fontWeight: '800', color: colors.text, marginVertical: space.sm }}>{money(result.result, result.to)}</Text>
          <P muted>1 {result.from} = {result.rate} {result.to} · rate date {result.rateDate}</P>
          <DataStamp source="Frankfurter (ECB reference rates)" fetchedAt={result.fetchedAt} stale={result.stale} />
        </Card>
      )}
      {!result && !error && loading && <P muted style={{ textAlign: 'center' }}>Converting…</P>}
    </Screen>
  );
}
