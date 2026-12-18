// Screen 20 — Map: trip locations by day. Uses the platform map provider (Apple Maps / Google Maps),
// which includes the provider's own attribution as required.
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useMemo, useRef, useState } from 'react';
import { Text } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { Chip, Chips, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { colors, space } from '@/theme';

const DAY_COLORS = ['#1F6FEB', '#DC2626', '#16A34A', '#F59E0B', '#7C3AED', '#0891B2', '#DB2777', '#4B5563'];

export default function TripMap() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const it = useAsync(() => api.getItinerary(id), [id], { onFocus: false });
  const [day, setDay] = useState<number | null>(null);
  const mapRef = useRef<MapView>(null);
  const days = useMemo(() => it.data?.days || [], [it.data]);
  const dest = it.data?.trip.destination;

  const visible = useMemo(
    () =>
      days
        .map((d, i) => ({ ...d, index: i, color: DAY_COLORS[i % DAY_COLORS.length], points: d.activities.filter((a) => a.latitude != null) }))
        .filter((d) => day === null || d.index === day),
    [days, day]
  );
  const coords = visible.flatMap((d) => d.points.map((a) => ({ latitude: a.latitude!, longitude: a.longitude! })));

  function fit() {
    if (coords.length) mapRef.current?.fitToCoordinates(coords, { edgePadding: { top: 60, bottom: 60, left: 40, right: 40 }, animated: true });
  }

  return (
    <Screen title="Map" scroll={false}>
      <StateView loading={it.loading} error={it.error} onRetry={it.reload} empty={!dest} emptyText="Trip not found.">
        {dest && (
          <>
            <Chips>
              <Chip label="All days" selected={day === null} onPress={() => setDay(null)} />
              {days.map((d, i) => <Chip key={d.id} label={`Day ${i + 1}`} selected={day === i} onPress={() => setDay(i)} />)}
            </Chips>
            <MapView
              ref={mapRef}
              style={{ flex: 1, borderRadius: 12 }}
              initialRegion={{ latitude: dest.latitude, longitude: dest.longitude, latitudeDelta: 0.12, longitudeDelta: 0.12 }}
              onMapReady={fit}
              onLayout={fit}>
              {visible.map((d) => (
                <Fragment key={d.id}>
                  {d.points.map((a, i) => (
                    <Marker
                      key={a.id}
                      coordinate={{ latitude: a.latitude!, longitude: a.longitude! }}
                      title={`Day ${d.index + 1} · ${i + 1}. ${a.name}`}
                      description={`${a.startTime} · tap to open`}
                      pinColor={d.color}
                      onCalloutPress={() => a.attractionId && router.push(`/attraction/${a.attractionId}`)}
                    />
                  ))}
                  {d.points.length > 1 && (
                    <Polyline coordinates={d.points.map((a) => ({ latitude: a.latitude!, longitude: a.longitude! }))} strokeColor={d.color} strokeWidth={3} />
                  )}
                </Fragment>
              ))}
            </MapView>
            {!coords.length && <Text style={{ color: colors.muted, marginTop: space.sm }}>No mapped stops yet — generate the itinerary first.</Text>}
          </>
        )}
      </StateView>
    </Screen>
  );
}
