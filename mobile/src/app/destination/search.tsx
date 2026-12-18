// Screen 8 — Destination search: live search with country filter.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Card, Chip, Chips, DataStamp, Icon, ListItem, P, Screen, StateView, styles } from '@/components/ui';
import { api } from '@/lib/api';
import type { Place } from '@/lib/types';
import { colors, space } from '@/theme';

export default function DestinationSearch() {
  const params = useLocalSearchParams<{ q?: string; pick?: string }>();
  const [q, setQ] = useState(params.q || '');
  const [results, setResults] = useState<Place[] | null>(null);
  const [stamp, setStamp] = useState<{ fetchedAt: string; stale?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [minPop, setMinPop] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);

  async function search(text: string) {
    if (text.trim().length < 2) {
      setResults(null);
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const r = await api.searchDestinations(text.trim());
      if (id !== reqId.current) return; // a newer search is running
      setResults(r.results);
      setStamp({ fetchedAt: r.fetchedAt, stale: r.stale });
      setCountry(null);
    } catch (e: any) {
      if (id === reqId.current) setError(e.message);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => search(q), 400); // debounce typing
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q]);

  const countries = useMemo(() => [...new Set((results || []).map((r) => r.country).filter(Boolean))], [results]);
  const filtered = (results || []).filter((r) => (!country || r.country === country) && (r.population || 0) >= minPop);

  function choose(p: Place) {
    if (params.pick === 'trip') {
      // Returning to Create trip with the chosen place.
      router.replace({ pathname: '/trip/create', params: { place: JSON.stringify(p) } });
    } else {
      router.push({ pathname: '/destination/details', params: { place: JSON.stringify(p) } });
    }
  }

  return (
    <Screen title={params.pick === 'trip' ? 'Choose destination' : 'Search'}>
      <Stack.Screen options={{ headerBackTitle: 'Back' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.md }}>
        <Icon name="search" color={colors.muted} />
        <TextInput
          autoFocus
          value={q}
          onChangeText={setQ}
          placeholder="City or region, e.g. Barcelona"
          placeholderTextColor="#9CA3AF"
          style={[styles.input, { flex: 1 }]}
          returnKeyType="search"
          onSubmitEditing={() => search(q)}
        />
      </View>

      {countries.length > 1 && (
        <Chips>
          <Chip label="All countries" selected={!country} onPress={() => setCountry(null)} />
          {countries.slice(0, 8).map((c) => <Chip key={c} label={c} selected={country === c} onPress={() => setCountry(c)} />)}
        </Chips>
      )}
      {results && results.length > 0 && (
        <Chips>
          <Chip label="Any size" selected={minPop === 0} onPress={() => setMinPop(0)} />
          <Chip label="Cities 100k+" selected={minPop === 100000} onPress={() => setMinPop(100000)} />
          <Chip label="1M+" selected={minPop === 1000000} onPress={() => setMinPop(1000000)} />
        </Chips>
      )}

      {q.trim().length < 2 ? (
        <P muted style={{ textAlign: 'center', marginTop: space.xl }}>Type at least 2 letters to search.</P>
      ) : (
        <StateView loading={loading && !results} error={error} onRetry={() => search(q)} empty={!!results && filtered.length === 0} emptyText={`No places match “${q}”.`} emptyIcon="map-outline">
          {filtered.length > 0 && (
            <Card style={{ paddingVertical: space.sm }}>
              {filtered.map((p) => (
                <ListItem
                  key={p.sourceId}
                  icon="location-outline"
                  image={p.image}
                  title={p.name}
                  subtitle={[p.region, p.country].filter(Boolean).join(', ') + (p.population ? ` · pop. ${p.population.toLocaleString()}` : '')}
                  onPress={() => choose(p)}
                />
              ))}
            </Card>
          )}
          {stamp && <DataStamp source="Open-Meteo Geocoding API" fetchedAt={stamp.fetchedAt} stale={stamp.stale} />}
        </StateView>
      )}
    </Screen>
  );
}
