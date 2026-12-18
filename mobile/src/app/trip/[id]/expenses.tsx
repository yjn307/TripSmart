// Screen 25 — Expense history: filter by category and date and review expenses.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Chip, Chips, Field, Icon, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { CATEGORY_ICON, isYmd, money, niceDate, titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

const CATEGORIES = ['lodging', 'food', 'transport', 'activities', 'shopping', 'other'];

export default function ExpenseHistory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [category, setCategory] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filters = { category: category || undefined, from: isYmd(from) ? from : undefined, to: isYmd(to) ? to : undefined };
  const e = useAsync(() => api.listExpenses(id, filters), [id, filters.category, filters.from, filters.to]);
  const trip = useAsync(() => api.getTrip(id), [id], { onFocus: false });
  const canEdit = trip.data?.trip.role === 'owner' || trip.data?.trip.role === 'editor';
  const total = (e.data?.expenses || []).reduce((s, x) => s + x.converted, 0);

  return (
    <Screen title="Expenses" onRefresh={e.refresh} refreshing={e.refreshing}>
      <Chips>
        <Chip label="All" selected={!category} onPress={() => setCategory(null)} />
        {CATEGORIES.map((c) => <Chip key={c} label={titleCase(c)} selected={category === c} onPress={() => setCategory(c)} />)}
      </Chips>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Field label="From" value={from} onChangeText={setFrom} placeholder="YYYY-MM-DD" error={from && !isYmd(from) ? 'YYYY-MM-DD' : null} /></View>
        <View style={{ flex: 1 }}><Field label="To" value={to} onChangeText={setTo} placeholder="YYYY-MM-DD" error={to && !isYmd(to) ? 'YYYY-MM-DD' : null} /></View>
      </Row>
      <StateView loading={e.loading} error={e.error} onRetry={e.reload} empty={!e.data?.expenses.length} emptyText="No expenses match." emptyIcon="receipt-outline">
        {e.data && (
          <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft, paddingVertical: space.md }}>
            <P>{e.data.expenses.length} expense(s) · total <Text style={{ fontWeight: '700' }}>{money(total, e.data.currency)}</Text></P>
          </Card>
        )}
        {e.data?.expenses.map((x) => (
          <Card key={x.id} onPress={canEdit ? () => router.push({ pathname: '/trip/[id]/add-expense', params: { id, expenseId: x.id } }) : undefined} style={{ paddingVertical: space.md }}>
            <Row>
              <Icon name={CATEGORY_ICON[x.category] || 'pricetag-outline'} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>{x.title}</Text>
                <P muted style={{ fontSize: 13 }}>{niceDate(x.date)} · {titleCase(x.category)}{x.creatorName ? ` · ${x.creatorName}` : ''}</P>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontWeight: '700', color: colors.text }}>{money(x.converted, x.tripCurrency)}</Text>
                {x.currency !== x.tripCurrency && <P muted style={{ fontSize: 12 }}>{money(x.amount, x.currency)} @ {x.rate}</P>}
              </View>
            </Row>
          </Card>
        ))}
      </StateView>
      {canEdit && <Button title="Add expense" icon="add" onPress={() => router.push(`/trip/${id}/add-expense`)} style={{ marginTop: space.md }} />}
    </Screen>
  );
}
