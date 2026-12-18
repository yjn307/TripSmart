// Screen 21 — Weather: 16-day destination forecast with trip days and rain highlighted.
import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Badge, Card, DataStamp, Icon, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { niceDate, weatherIcon } from '@/lib/format';
import { colors, space } from '@/theme';

export default function WeatherScreen() {
  const p = useLocalSearchParams<{ lat: string; lon: string; name?: string; start?: string; end?: string }>();
  const w = useAsync(() => api.getWeather(Number(p.lat), Number(p.lon)), [p.lat, p.lon], { onFocus: false });
  const inTrip = (d: string) => !!p.start && !!p.end && d >= p.start && d <= p.end;
  const tripBeyond = p.start && w.data && w.data.days.length && p.start > w.data.days[w.data.days.length - 1].date;

  return (
    <Screen title={p.name ? `Weather · ${p.name}` : 'Weather'} onRefresh={w.refresh} refreshing={w.refreshing}>
      <StateView loading={w.loading} error={w.error} onRetry={w.reload} empty={!w.data?.days.length} emptyText="No forecast available.">
        {w.data?.current && (
          <Card>
            <Row>
              <Icon name={weatherIcon(w.data.current.code)} size={44} color={colors.primary} />
              <View>
                <Text style={{ fontSize: 32, fontWeight: '800', color: colors.text }}>{Math.round(w.data.current.temperature)}°C</Text>
                <P muted>{w.data.current.summary} · wind {Math.round(w.data.current.wind)} km/h · {w.data.timezone}</P>
              </View>
            </Row>
          </Card>
        )}
        {tripBeyond && <Card style={{ backgroundColor: colors.warnSoft, borderColor: colors.warnSoft }}><P>Your trip is beyond the 16-day forecast. Check back closer to departure — the itinerary is planned without weather assumptions until then.</P></Card>}
        {w.data?.days.map((d) => (
          <Card key={d.date} style={{ paddingVertical: space.md, borderColor: inTrip(d.date) ? colors.primary : colors.border }}>
            <Row>
              <Icon name={weatherIcon(d.code)} size={26} color={d.adverse ? colors.accent : colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>{niceDate(d.date)}</Text>
                <P muted style={{ fontSize: 13 }}>{d.summary}{d.precipProb != null ? ` · ${d.precipProb}% rain` : ''}{d.precipMm ? ` · ${d.precipMm} mm` : ''}</P>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={{ fontWeight: '700', color: colors.text }}>{Math.round(d.tMax)}° / {Math.round(d.tMin)}°</Text>
                {inTrip(d.date) && <Badge label="trip" />}
                {d.adverse && <Badge label="rain" tone="warn" />}
              </View>
            </Row>
          </Card>
        ))}
        <DataStamp source={w.data?.source || 'Open-Meteo.com'} fetchedAt={w.data?.fetchedAt} stale={w.data?.stale} />
      </StateView>
    </Screen>
  );
}
