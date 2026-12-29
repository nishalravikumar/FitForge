import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api/client';
import type { RootStackParamList } from '../navigation';

/** Loads a GET endpoint whenever the screen gains focus. */
export function useFocusedQuery<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const pathRef = useRef(path);
  pathRef.current = path;

  const load = useCallback(async (isRefresh = false) => {
    if (!pathRef.current) return;
    isRefresh ? setRefreshing(true) : setLoading(true);
    try {
      setData(await api<T>(pathRef.current));
      setError(null);
    } catch (e: any) {
      setError(e.message ?? 'Failed to load');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, path]),
  );

  return { data, setData, error, loading, refreshing, reload: () => load(false), refresh: () => load(true) };
}

export function useRootNav() {
  return useNavigation<NativeStackNavigationProp<RootStackParamList>>();
}
