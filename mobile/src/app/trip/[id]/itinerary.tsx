// Screen 17 — Itinerary: daily schedule.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Badge, Button, Card, Chip, Chips, Icon, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { CATEGORY_ICON, endTime, minutesToLabel, niceDate, titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

export default function Itinerary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const it = useAsync(() => api.getItinerary(id), [id]);
  const [dayIdx, setDayIdx] = useState(0);
  const days = it.data?.days || [];
  const day = days[Math.min(dayIdx, Math.max(0, days.length - 1))];

  return (
    <Screen title="Itinerary" onRefresh={it.refresh} refreshing={it.refreshing}>
      <StateView
        loading={it.loading}
        error={it.error}
        onRetry={it.reload}
        empty={!days.length}
        emptyText={it.data?.canEdit ? 'No itinerary yet. Generate one from your interests.' : 'The organiser hasn’t generated an itinerary yet.'}
        emptyIcon="calendar-outline">
        <Chips>
          {days.map((d, i) => (
            <Chip key={d.id} label={`Day ${i + 1}${d.rainy ? ' ☔' : ''}`} selected={i === dayIdx} onPress={() => setDayIdx(i)} />
          ))}
        </Chips>
        {day && (
          <>
            <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{niceDate(day.date, true)}</Text>
              {day.rainy === true && <Badge label="Rain likely · indoor first" tone="warn" />}
              {day.rainy === false && day.weatherSummary && <Badge label={day.weatherSummary} tone="success" />}
              {day.rainy === null && <Badge label="Beyond forecast" />}
            </Row>
            {day.activities.length === 0 && <P muted>Free day — nothing planned.</P>}
            {day.activities.map((a, i) => (
              <View key={a.id} style={{ flexDirection: 'row', gap: space.md }}>
                <View style={{ alignItems: 'center', width: 52 }}>
                  <Text style={{ fontWeight: '700', color: colors.text }}>{a.startTime}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{endTime(a.startTime, a.duration)}</Text>
                  {i < day.activities.length - 1 && <View style={{ flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 4 }} />}
                </View>
                <Card style={{ flex: 1 }} onPress={a.attractionId ? () => router.push(`/attraction/${a.attractionId}`) : undefined}>
                  <Row>
                    <Icon name={CATEGORY_ICON[a.category] || 'star-outline'} color={colors.primary} />
                    <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text, flex: 1 }}>{a.name}</Text>
                  </Row>
                  <P muted style={{ marginTop: 4 }}>{titleCase(a.category)} · {minutesToLabel(a.duration)}{a.indoor ? ' · indoor' : ''}</P>
                  {a.notes ? <P style={{ marginTop: 4 }}>{a.notes}</P> : null}
                </Card>
              </View>
            ))}
          </>
        )}
      </StateView>
      {!it.loading && !it.error && it.data?.canEdit && (
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {days.length > 0 && <Button title="Edit itinerary" icon="create-outline" variant="secondary" onPress={() => router.push(`/trip/${id}/edit-itinerary`)} />}
          <Button title={days.length ? 'Regenerate' : 'Generate itinerary'} icon="sparkles-outline" variant={days.length ? 'ghost' : 'primary'} onPress={() => router.push(`/trip/${id}/generate`)} />
          {days.length > 0 && <Button title="View on map" icon="map-outline" variant="ghost" onPress={() => router.push(`/trip/${id}/map`)} />}
        </View>
      )}
    </Screen>
  );
}
