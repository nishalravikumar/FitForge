import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Pedometer } from 'expo-sensors';
import * as SecureStore from '../utils/storage';
import { api, isoDate } from '../api/client';
import type { Steps } from '../api/types';

/**
 * Reads steps from the phone and syncs today's total to the backend.
 *
 * iOS: CoreMotion keeps history, so we read "midnight -> now" directly.
 * Android: expo-sensors can only count steps while the app is open (no history API), so we accumulate the
 * live count per day locally. For all-day Android tracking, integrate Health Connect
 * (react-native-health-connect). See README.
 */
export function useStepSync(onSynced?: (s: Steps) => void) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [liveSteps, setLiveSteps] = useState<number | null>(null);
  const lastPosted = useRef(0);
  const onSyncedRef = useRef(onSynced);
  onSyncedRef.current = onSynced;

  const post = useCallback(async (steps: number) => {
    if (steps <= lastPosted.current) return;
    lastPosted.current = steps;
    try {
      const s = await api<Steps>('/steps', { method: 'POST', body: { steps, source: 'DEVICE', date: isoDate() } });
      onSyncedRef.current?.(s);
    } catch {
      /* offline: next sync will catch up */
    }
  }, []);

  useEffect(() => {
    let sub: { remove(): void } | null = null;
    let interval: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    (async () => {
      try {
        const ok = await Pedometer.isAvailableAsync();
        if (!ok) { setAvailable(false); return; }
        const perm = await Pedometer.requestPermissionsAsync();
        if (!perm.granted) { setAvailable(false); return; }
        setAvailable(true);

        if (Platform.OS === 'ios') {
          const read = async () => {
            const start = new Date();
            start.setHours(0, 0, 0, 0);
            const r = await Pedometer.getStepCountAsync(start, new Date());
            if (!cancelled) {
              setLiveSteps(r.steps);
              post(r.steps);
            }
          };
          await read();
          interval = setInterval(read, 60_000);
        } else {
          const key = `fitforge.steps.${isoDate()}`;
          const base = Number((await SecureStore.getItemAsync(key)) ?? '0') || 0;
          setLiveSteps(base);
          let latest = base;
          sub = Pedometer.watchStepCount((r) => {
            latest = base + r.steps;
            setLiveSteps(latest);
          });
          interval = setInterval(() => {
            SecureStore.setItemAsync(key, String(latest)).catch(() => {});
            post(latest);
          }, 30_000);
        }
      } catch {
        setAvailable(false);
      }
    })();

    return () => {
      cancelled = true;
      sub?.remove();
      if (interval) clearInterval(interval);
    };
  }, [post]);

  return { available, liveSteps };
}
