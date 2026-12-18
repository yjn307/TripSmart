import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import type { Trip, WeatherDay } from '@/lib/types';
import { dateRange, money, niceDate, weatherIcon } from '@/lib/format';
import { colors, radius, space } from '@/theme';
import { Badge, Card, Icon, P, ProgressBar, Row } from './ui';

export function TripCard({ trip }: { trip: Trip }) {
  const pct = trip.budget > 0 ? (trip.spent / trip.budget) * 100 : 0;
  return (
    <Card onPress={() => router.push(`/trip/${trip.id}`)} style={{ padding: 0, overflow: 'hidden' }}>
      {trip.destination.image ? (
        <Image source={{ uri: trip.destination.image }} style={{ height: 110, width: '100%' }} contentFit="cover" />
      ) : (
        <View style={{ height: 60, backgroundColor: colors.primarySoft }} />
      )}
      <View style={{ padding: space.lg }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text, flex: 1 }} numberOfLines={1}>{trip.title}</Text>
          {trip.role && trip.role !== 'owner' && <Badge label={trip.role} />}
        </Row>
        <P muted>{trip.destination.name}{trip.destination.country ? `, ${trip.destination.country}` : ''}</P>
        <P muted>{dateRange(trip.startDate, trip.endDate)}</P>
        {trip.budget > 0 && (
          <View style={{ marginTop: space.sm }}>
            <ProgressBar percent={pct} />
            <P muted style={{ fontSize: 13, marginTop: 4 }}>
              {money(trip.spent, trip.currency)} of {money(trip.budget, trip.currency)}
            </P>
          </View>
        )}
      </View>
    </Card>
  );
}

export function WeatherStrip({ days }: { days: WeatherDay[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {days.map((d) => (
        <View
          key={d.date}
          style={{
            width: 84, padding: space.sm, borderRadius: radius.sm, alignItems: 'center',
            backgroundColor: d.adverse ? colors.warnSoft : colors.card, borderWidth: 1, borderColor: colors.border,
          }}>
          <Text style={{ fontSize: 12, color: colors.muted }}>{niceDate(d.date).split(',')[0]}</Text>
          <Icon name={weatherIcon(d.code)} size={26} color={colors.primary} />
          <Text style={{ fontWeight: '600', color: colors.text }}>{Math.round(d.tMax)}° / {Math.round(d.tMin)}°</Text>
          {d.precipProb != null && <Text style={{ fontSize: 12, color: colors.muted }}>{d.precipProb}% rain</Text>}
        </View>
      ))}
    </ScrollView>
  );
}

export function Stat({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <View style={{ flex: 1, minWidth: '45%', backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, borderWidth: 1, borderColor: colors.border }}>
      <Icon name={icon} size={18} color={colors.primary} />
      <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 4 }}>{value}</Text>
      <Text style={{ fontSize: 13, color: colors.muted }}>{label}</Text>
    </View>
  );
}
