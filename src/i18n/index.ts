/**
 * App languages. Strings are looked up by their English text; anything without a translation stays in English, so
 * a missing word never breaks a screen. Exercise and food names stay in English (as written on most gym and menu
 * boards). All tables ship inside the app: switching language needs no download.
 */
import React from 'react';
import hi from './lang/hi';
import ta from './lang/ta';
import te from './lang/te';
import kn from './lang/kn';
import ml from './lang/ml';
import ja from './lang/ja';
import ar from './lang/ar';
import es from './lang/es';
import fr from './lang/fr';
import de from './lang/de';

export type Lang = 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'ja' | 'ar' | 'es' | 'fr' | 'de';

/** each language in its own script, so it's recognisable whatever language is on screen */
export const LANGS: { code: Lang; name: string; english: string }[] = [
  { code: 'en', name: 'English', english: 'English' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
  { code: 'ta', name: 'தமிழ்', english: 'Tamil' },
  { code: 'te', name: 'తెలుగు', english: 'Telugu' },
  { code: 'kn', name: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'ml', name: 'മലയാളം', english: 'Malayalam' },
  { code: 'ja', name: '日本語', english: 'Japanese' },
  { code: 'ar', name: 'العربية', english: 'Arabic' },
  { code: 'es', name: 'Español', english: 'Spanish' },
  { code: 'fr', name: 'Français', english: 'French' },
  { code: 'de', name: 'Deutsch', english: 'German' },
];

const TABLES: Record<Exclude<Lang, 'en'>, Record<string, string>> = { hi, ta, te, kn, ml, ja, ar, es, fr, de };

export let lang: Lang = 'en';
let table: Map<string, string> | null = null;

export function setLangNow(l: Lang) {
  lang = LANGS.some((x) => x.code === l) ? l : 'en';
  if (lang === 'en') {
    table = null;
    return;
  }
  table = new Map(Object.entries(TABLES[lang]).filter(([, v]) => !!v));
}

/** translate a fixed English string; {name} placeholders are filled from vars */
export function t(s: string, vars?: Record<string, string | number>): string {
  let out = (table && table.get(s)) || s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  // English only: "1 exercises" → "1 exercise" (other languages carry their own grammar)
  if (vars && !table) out = singularEn(out);
  return out;
}

const PLURALS = /(^|[^\d.,])1 (exercises|sets|workouts|days|weeks|reps|minutes|foods|items|meals)\b/g;
export function singularEn(s: string): string {
  return s.replace(PLURALS, (_m, pre, w) => `${pre}1 ${w.slice(0, -1)}`);
}

/** translate the plain-text parts of a <Text>'s children (numbers and nested elements are left alone) */
export function trChildren(children: React.ReactNode): React.ReactNode {
  if (!table) return children;
  if (typeof children === 'string') return trString(children);
  if (Array.isArray(children)) return children.map((c) => (typeof c === 'string' ? trString(c) : c));
  return children;
}

function trString(s: string) {
  const v = table!.get(s);
  if (v) return v;
  const trimmed = s.trim();
  if (trimmed === s) return s;
  const w = table!.get(trimmed);
  return w ? s.replace(trimmed, w) : s;
}
