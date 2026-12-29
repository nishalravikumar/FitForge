import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyTheme, themeMode, type ThemeMode } from '../theme';

/** where the choice is kept on the phone (not part of the workout data, so "delete my data" leaves it alone) */
const KEY = 'fitforge.theme';

const Ctx = createContext<{ mode: ThemeMode; setMode: (m: ThemeMode) => void }>({ mode: 'dark', setMode: () => {} });

/**
 * Light or dark mode. The saved choice is read before the app draws anything; switching repaints every screen
 * (children are drawn again under a new key, so styles read the new colours).
 */
export function ThemeProvider({ children }: { children: (mode: ThemeMode) => React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => (v === 'light' ? 'light' : 'dark'))
      .catch(() => 'dark' as const)
      .then((m) => { applyTheme(m); setModeState(m); });
  }, []);

  const setMode = (m: ThemeMode) => {
    if (m === themeMode) return;
    applyTheme(m);
    setModeState(m);
    AsyncStorage.setItem(KEY, m).catch(() => {});
  };

  if (mode == null) return null; // a split second at start-up, before the saved choice is known
  return <Ctx.Provider value={{ mode, setMode }}>{children(mode)}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
