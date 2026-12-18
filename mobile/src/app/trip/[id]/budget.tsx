// Screen 23 — Budget dashboard: spending, remaining budget, by category and by day.
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Stat } from '@/components/travel';
import { Button, Card, H2, Icon, InlineError, P, ProgressBar, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { CATEGORY_ICON, money, niceDate, titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

export default function Budget() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const b = useAsync(() => api.calculateTripBudget(id), [id]);
  const d = b.data;
  const canEdit = d?.trip.role === 'owner' || d?.trip.role === 'editor';
  const maxCat = d ? Math.max(1, ...Object.values(d.byCategory)) : 1;
  const maxDay = d ? Math.max(1, ...d.byDay.map((x) => x.amount)) : 1;

  return (
    <Screen title="Budget" onRefresh={b.refresh} refreshing={b.refreshing}>
      <StateView loading={b.loading} error={b.error} onRetry={b.reload}>
        {d && (
          <>
            {d.budget > 0 ? (
              <Card>
                <Text style={{ fontSize: 30, fontWeight: '800', color: d.overBudget ? colors.danger : colors.text }}>{money(d.remaining, d.currency)}</Text>
                <P muted>{d.overBudget ? 'over budget' : 'left to spend'}</P>
                <View style={{ marginTop: space.md }}>
                  <ProgressBar percent={d.percent} warn={d.warnPercent} />
                </View>
                <P muted style={{ marginTop: 4 }}>{money(d.spent, d.currency)} of {money(d.budget, d.currency)} · {d.percent}%</P>
              </Card>
            ) : (
              <Card>
                <P>No budget set. Spent so far: <Text style={{ fontWeight: '700' }}>{money(d.spent, d.currency)}</Text></P>
                {d.trip.role === 'owner' && <Button small title="Set a budget" variant="secondary" onPress={() => router.push(`/trip/${id}/edit`)} style={{ marginTop: space.sm, alignSelf: 'flex-start' }} />}
              </Card>
            )}
            {d.overWarning && !d.overBudget && <InlineError message={`You’ve used over ${d.warnPercent}% of your budget.`} />}
            {d.overBudget && <InlineError message="You’re over budget." />}

            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Stat icon="receipt-outline" label="Expenses" value={String(d.count)} />
              <Stat icon="calendar-outline" label="Avg / day" value={d.byDay.length ? money(d.spent / d.byDay.length, d.currency) : '—'} />
            </View>

            <H2>By category</H2>
            {Object.keys(d.byCategory).length === 0 ? (
              <P muted>No expenses yet.</P>
            ) : (
              <Card>
                {Object.entries(d.byCategory).sort((a, z) => z[1] - a[1]).map(([cat, amt]) => (
                  <View key={cat} style={{ marginBottom: space.md }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Row gap={6}><Icon name={CATEGORY_ICON[cat] || 'pricetag-outline'} size={16} color={colors.primary} /><P>{titleCase(cat)}</P></Row>
                      <P style={{ fontWeight: '600' }}>{money(amt, d.currency)}</P>
                    </Row>
                    <View style={{ height: 6, backgroundColor: colors.border, borderRadius: 3, marginTop: 4 }}>
                      <View style={{ width: `${(amt / maxCat) * 100}%`, height: 6, backgroundColor: colors.primary, borderRadius: 3 }} />
                    </View>
                  </View>
                ))}
              </Card>
            )}

            {d.byDay.length > 0 && (
              <>
                <H2>By day</H2>
                <Card>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 6 }}>
                    {d.byDay.slice(-14).map((x) => (
                      <View key={x.date} style={{ flex: 1, alignItems: 'center' }}>
                        <View style={{ width: '100%', height: Math.max(4, (x.amount / maxDay) * 100), backgroundColor: colors.primary, borderRadius: 4 }} />
                        <Text style={{ fontSize: 10, color: colors.muted, marginTop: 4 }}>{niceDate(x.date).split(' ').pop()}</Text>
                      </View>
                    ))}
                  </View>
                </Card>
              </>
            )}

            <Row style={{ marginTop: space.md }}>
              {canEdit && <Button title="Add expense" icon="add" onPress={() => router.push(`/trip/${id}/add-expense`)} style={{ flex: 1 }} />}
              <Button title="History" icon="list" variant="secondary" onPress={() => router.push(`/trip/${id}/expenses`)} style={{ flex: 1 }} />
            </Row>
            <P muted style={{ fontSize: 12, marginTop: space.md }}>Foreign-currency expenses are converted at the Frankfurter rate for the expense date and stored, so totals don’t drift.</P>
          </>
        )}
      </StateView>
    </Screen>
  );
}
