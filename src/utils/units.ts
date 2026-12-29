/**
 * Units shown in the app. Everything is stored in kg and cm; this only changes what you see and type.
 * metric = kg and cm, imperial = lb and feet/inches.
 */
export type UnitSystem = 'metric' | 'imperial';

export let units: UnitSystem = 'metric';
export function setUnitsNow(u: UnitSystem) {
  units = u;
}

const LB_PER_KG = 2.2046226218;
const CM_PER_IN = 2.54;

const trim = (v: number, dp: number) => {
  const f = 10 ** dp;
  return String(Math.round(v * f) / f);
};

/** "kg" or "lb" */
export const wUnit = () => (units === 'imperial' ? 'lb' : 'kg');

/** a weight in kg, as a number in the user's unit */
export const wNum = (kg: number) => (units === 'imperial' ? kg * LB_PER_KG : kg);

/** a weight in kg as text in the user's unit, without the unit: 62.5 → "62.5" or "137.8" */
export const wStr = (kg: number | null | undefined, dp = 1) => (kg == null ? '' : trim(wNum(kg), units === 'imperial' ? dp : 2));

/** "62.5 kg" / "137.8 lb" */
export const fmtW = (kg: number | null | undefined, dp = 1) => (kg == null ? '–' : `${wStr(kg, dp)} ${wUnit()}`);

/** a big total such as volume: "12,400 kg" / "27,337 lb" */
export const fmtWBig = (kg: number) => `${Math.round(wNum(kg)).toLocaleString()} ${wUnit()}`;

/** a number typed in the user's unit, back to kg (null when not a number) */
export function toKg(typed: string | number | null | undefined): number | null {
  const v = typeof typed === 'number' ? typed : parseFloat(String(typed ?? '').replace(',', '.'));
  if (!Number.isFinite(v)) return null;
  return units === 'imperial' ? Math.round((v / LB_PER_KG) * 1000) / 1000 : v;
}

/** convert a weight typed in one unit system to the text for another (used when units change mid-workout) */
export function convertTyped(typed: string, from: UnitSystem, to: UnitSystem): string {
  if (from === to || !typed.trim()) return typed;
  const v = parseFloat(typed.replace(',', '.'));
  if (!Number.isFinite(v)) return typed;
  return to === 'imperial' ? trim(v * LB_PER_KG, 1) : trim(v / LB_PER_KG, 2);
}

/** height in cm as "175 cm" or "5′ 9″" */
export function fmtH(cm: number | null | undefined) {
  if (cm == null) return '–';
  if (units === 'metric') return `${Math.round(cm)} cm`;
  const { ft, inch } = cmToFtIn(cm);
  return `${ft}′ ${inch}″`;
}

export function cmToFtIn(cm: number) {
  let totalIn = Math.round(cm / CM_PER_IN);
  const ft = Math.floor(totalIn / 12);
  totalIn -= ft * 12;
  return { ft, inch: totalIn };
}

export const ftInToCm = (ft: number, inch: number) => Math.round((ft * 12 + inch) * CM_PER_IN * 10) / 10;

/** body-weight limits in the user's unit, for messages */
export const bodyRange = () => (units === 'imperial' ? '66–660 lb' : '30–300 kg');

/**
 * Keep only what a number box should hold: digits, and (if decimals) one "." (a "," typed on some keyboards
 * becomes "."). Stops pasted text or letters from ending up in a weight, reps or calorie field.
 */
export function numOnly(v: string, decimals = true, maxLen = 7): string {
  let s = (v ?? '').replace(',', '.').replace(decimals ? /[^0-9.]/g : /[^0-9]/g, '');
  if (decimals) {
    const i = s.indexOf('.');
    // one dot, at most 2 digits after it (12.5 or 12.25; nobody lifts 12.559 kg)
    if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '').slice(0, 2);
  }
  // no pointless leading zeros ("007" → "7"), but keep "0" and "0.5"
  s = s.replace(/^0+(?=\d)/, '');
  return s.slice(0, maxLen);
}
