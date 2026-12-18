import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

export type AsyncState<T> = {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  setData: (d: T | null | ((prev: T | null) => T | null)) => void;
};

/**
 * Load data for a screen with loading / error / retry states.
 * Reloads when the screen regains focus (so edits on other screens show up).
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = [], { onFocus = true } = {}): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fnRef = useRef(fn);
  useLayoutEffect(() => {
    fnRef.current = fn;
  });
  const loaded = useRef(false);

  const run = useCallback(async (mode: 'load' | 'refresh' | 'silent') => {
    if (mode === 'load') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const d = await fnRef.current();
      setData(d);
      setError(null);
      loaded.current = true;
    } catch (e: any) {
      // Keep showing old data on a failed background refresh.
      if (mode !== 'silent' || !loaded.current) setError(e?.message || 'Something went wrong.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loaded.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetching is the external system this effect syncs with
    run('load');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useFocusEffect(
    useCallback(() => {
      if (onFocus && loaded.current) run('silent');
    }, [onFocus, run])
  );

  return {
    data,
    loading,
    refreshing,
    error,
    reload: () => run('load'),
    refresh: () => run('refresh'),
    setData,
  };
}

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false)), []);
  return online;
}
