import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setUnitsNow, type UnitSystem } from '../utils/units';
import { LANGS, setLangNow, type Lang } from '../i18n';
import { applyDensity, type Density } from '../theme';

/** "full" Today shows everything; "focused" keeps it to the workout, food and the week */
export type HomeLayout = 'full' | 'focused';
/** Train: "overview" is one organised page with every section; "tabs" splits them into four tabs */
export type TrainLayout = 'overview' | 'tabs';

/** kept apart from the workout data, so "erase my data" and backups leave it alone */
const KEY = 'fitforge.prefs';

type Prefs = { units: UnitSystem; lang: Lang; density: Density; home: HomeLayout; train: TrainLayout };
type Setters = {
  setUnits: (u: UnitSystem) => void; setLang: (l: Lang) => void; setDensity: (d: Density) => void; setHome: (h: HomeLayout) => void;
  setTrain: (t: TrainLayout) => void;
};
const Ctx = createContext<Prefs & Setters>({
  units: 'metric', lang: 'en', density: 'comfortable', home: 'full', train: 'overview',
  setUnits: () => {}, setLang: () => {}, setDensity: () => {}, setHome: () => {}, setTrain: () => {},
});

/**
 * Units (kg/cm or lb/ft-in) and language. Read before the first screen is drawn; changing either redraws every
 * screen (children get a new key), exactly like switching light/dark.
 */
export function PrefsProvider({ children }: { children: (key: string) => React.ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => (s ? JSON.parse(s) : {}))
      .catch(() => ({}))
      .then((p: Partial<Prefs>) => {
        const units: UnitSystem = p.units === 'imperial' ? 'imperial' : 'metric';
        const lang: Lang = LANGS.some((l) => l.code === p.lang) ? (p.lang as Lang) : 'en';
        const density: Density = p.density === 'compact' ? 'compact' : 'comfortable';
        const home: HomeLayout = p.home === 'focused' ? 'focused' : 'full';
        const train: TrainLayout = p.train === 'tabs' ? 'tabs' : 'overview';
        setUnitsNow(units);
        setLangNow(lang);
        applyDensity(density);
        setPrefs({ units, lang, density, home, train });
      });
  }, []);

  const save = (next: Prefs) => {
    setUnitsNow(next.units);
    setLangNow(next.lang);
    applyDensity(next.density);
    setPrefs(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  };

  if (!prefs) return null;
  return (
    <Ctx.Provider
      value={{
        ...prefs,
        setUnits: (units) => save({ ...prefs, units }),
        setLang: (lang) => save({ ...prefs, lang }),
        setDensity: (density) => save({ ...prefs, density }),
        setHome: (home) => save({ ...prefs, home }),
        setTrain: (train) => save({ ...prefs, train }),
      }}
    >
      {children(`${prefs.units}-${prefs.lang}-${prefs.density}`)}
    </Ctx.Provider>
  );
}

export const usePrefs = () => useContext(Ctx);
