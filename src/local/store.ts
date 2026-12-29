/**
 * On-device database. Everything the app knows about the user lives here: profile, workouts, food, weight, steps
 * and custom routines. It is held in memory while the app runs and saved to the app's private storage
 * (AsyncStorage: a SQLite file inside the app sandbox on Android). Nothing is ever sent over the network.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ActivityLevel, Goal, Level, Meal, FoodSource, Sex } from '../api/types';
import { ACTIVITY_BY_KEY } from './catalog/activities';

export interface UserRec {
  name: string;
  sex?: Sex;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  targetWeightKg?: number;
  activityLevel?: ActivityLevel;
  goal?: Goal;
  experience?: Level;
  stepGoal: number;
  trainingDaysPerWeek: number;
  activeProgramId?: number;
  activeProgramStartedOn?: string;
  /** "always use B instead of A" choices from the swap sheet: original exercise id -> replacement id */
  swaps?: Record<number, number>;
  /**
   * The user's own version of a workout they repeat, saved when they chose "Update workout" on finishing it:
   * "p:<program day id>" or "c:<routine id>" -> its exercises, set counts and the weight of each set.
   */
  layouts?: Record<string, DayLayout>;
  onboarded: boolean;
  createdAt: string;
}

export interface DayLayout {
  savedAt: string;
  exercises: {
    exerciseId: number; sets: number; weights: (number | null)[];
    repsMin?: number; repsMax?: number; durationSec?: number; restSec?: number; notes?: string;
  }[];
}

export interface SetRec {
  exerciseId: number;
  exerciseOrder: number;
  setNumber: number;
  weightKg?: number;
  reps?: number;
  durationSec?: number;
  rpe?: number;
  warmup: boolean;
  performedAt: string;
}

export interface SessionRec {
  id: number;
  name: string;
  startedAt: string;
  finishedAt: string;
  notes?: string;
  programId?: number;
  programWorkoutId?: number;
  caloriesBurned: number;
  sets: SetRec[];
}

export interface FoodRec {
  id: number;
  date: string;
  meal: Meal;
  name: string;
  portion?: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  source: FoodSource;
  confidence?: number;
  createdAt: string;
}

export interface CustomExerciseRec {
  exerciseId: number;
  sets: number;
  repsMin?: number;
  repsMax?: number;
  durationSec?: number;
  restSec: number;
  notes?: string;
}

export interface CustomRec {
  id: number;
  name: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  exercises: CustomExerciseRec[];
}

/** Quests, rewards and the avatar (see local/game.ts) */
export interface GameRec {
  /** first day quests were tracked: missed days before this are never penalised */
  startDate: string;
  xp: number;
  stats: { STR: number; END: number; AGI: number; VIT: number };
  /** working sets logged per muscle group since the avatar was created */
  muscleSets: Record<string, number>;
  /** which demo body the user picked (older versions also kept body-type and character fields here: ignored) */
  avatar?: { sex: string };
  /** date -> quest ids already rewarded that day */
  rewarded: Record<string, string[]>;
  /** date -> guided routines finished ('warmup' | 'cooldown') */
  routines: Record<string, string[]>;
  /** outstanding penalty quests (missed training days) */
  penalties: { id: string; date: string; reason: string }[];
  /** last day checked for missed training */
  evaluatedThrough?: string;
  /** consecutive days with the main quest done */
  questStreak: number;
  lastQuestDay?: string;
}

/** an activity outside the gym (see catalog/activities.ts); kcal is worked out when it is logged */
export interface ActivityRec { id: number; date: string; kind: string; minutes: number; kcal: number; createdAt: string }

export interface DB {
  seq: number;
  game?: GameRec;
  user: UserRec | null;
  /** date (YYYY-MM-DD) -> kg */
  weights: Record<string, number>;
  /** date -> steps */
  steps: Record<string, { steps: number; source: 'MANUAL' | 'DEVICE' }>;
  sessions: SessionRec[];
  foods: FoodRec[];
  custom: CustomRec[];
  /** what the food scanner learned from the user's corrections: model dish label -> food name -> times picked */
  scanLearn: Record<string, Record<string, number>>;
  /** date -> ml of water drunk */
  water: Record<string, number>;
  activities: ActivityRec[];
}

type Key = Exclude<keyof DB, 'seq'>;
const KEYS: Key[] = ['user', 'weights', 'steps', 'sessions', 'foods', 'custom', 'game', 'scanLearn', 'water', 'activities'];
const PREFIX = 'fitforge.local.';
const SCHEMA = 1;

/**
 * Android reads each stored value through a 2 MB window, so a value bigger than that can't be read back. Years of
 * workouts or food would cross it, so long values are saved in pieces: the main key holds {"__chunks": n} and the
 * pieces live in "<key>#0" … "<key>#n-1". Only pieces that changed since the last save are written again.
 * Values saved before this (one piece) still load.
 */
const CHUNK = 256 * 1024;
/** what each key's pieces were at the last load/save, to skip rewriting unchanged pieces */
const written = new Map<string, string[]>();

function pieces(s: string): string[] {
  if (s.length <= CHUNK) return [s];
  const out: string[] = [];
  for (let i = 0; i < s.length; i += CHUNK) out.push(s.slice(i, i + CHUNK));
  return out;
}

async function readValue(key: string, raw: string | null | undefined): Promise<string | null | undefined> {
  const head = parse<{ __chunks?: number }>(raw);
  const n = head && typeof head === 'object' && !Array.isArray(head) ? head.__chunks : undefined;
  if (typeof n !== 'number') {
    if (raw != null) written.set(key, [raw]);
    return raw;
  }
  const parts = await AsyncStorage.multiGet(Array.from({ length: n }, (_, i) => `${key}#${i}`));
  const list = parts.map(([, v]) => v ?? '');
  written.set(key, list);
  return list.join('');
}

function writes(key: string, json: string): { set: [string, string][]; remove: string[] } {
  const now = pieces(json);
  const before = written.get(key) ?? [];
  written.set(key, now);
  if (now.length === 1) {
    // small value: one plain entry, and any old pieces go
    return { set: [[key, json]], remove: before.length > 1 ? before.map((_, i) => `${key}#${i}`) : [] };
  }
  const set: [string, string][] = [];
  now.forEach((p, i) => { if (before.length <= 1 || before[i] !== p) set.push([`${key}#${i}`, p]); });
  if (before.length !== now.length || before.length <= 1) set.push([key, JSON.stringify({ __chunks: now.length })]);
  const remove = before.length > now.length ? before.slice(now.length).map((_, i) => `${key}#${now.length + i}`) : [];
  return { set, remove };
}

const empty = (): DB => ({
  seq: 0, user: null, weights: {}, steps: {}, sessions: [], foods: [], custom: [], game: undefined, scanLearn: {}, water: {}, activities: [],
});

export const db: DB = empty();
let loaded: Promise<void> | null = null;

/** Load everything from storage once (later calls reuse the same promise). */
export function ready(): Promise<void> {
  if (!loaded) {
    loaded = (async () => {
      const pairs = await AsyncStorage.multiGet([PREFIX + 'meta', ...KEYS.map((k) => PREFIX + k)]);
      const map = new Map(pairs);
      const meta = parse<{ seq: number; schema: number }>(map.get(PREFIX + 'meta'));
      db.seq = meta?.seq ?? 0;
      for (const k of KEYS) {
        const v = parse<any>(await readValue(PREFIX + k, map.get(PREFIX + k)));
        if (v !== undefined && v !== null) (db as any)[k] = v;
      }
    })();
  }
  return loaded;
}

function parse<T>(s: string | null | undefined): T | undefined {
  if (!s) return undefined;
  try {
    return JSON.parse(s) as T;
  } catch {
    return undefined;
  }
}

export function nextId(): number {
  db.seq += 1;
  return db.seq;
}

/** Persist the given collections (and the id counter). */
export async function save(...keys: Key[]): Promise<void> {
  const list = keys.length ? keys : KEYS;
  const set: [string, string][] = [[PREFIX + 'meta', JSON.stringify({ seq: db.seq, schema: SCHEMA })]];
  const remove: string[] = [];
  for (const k of list) {
    const w = writes(PREFIX + k, JSON.stringify(db[k]) ?? 'null');
    set.push(...w.set);
    remove.push(...w.remove);
  }
  // new pieces are written before the header that points at them, so a crash mid-save never leaves a header
  // pointing at missing pieces
  await AsyncStorage.multiSet(set);
  if (remove.length) await AsyncStorage.multiRemove(remove);
}

/** Forget what is in memory and load again from storage (used by tests to act like an app restart). */
export async function reload(): Promise<void> {
  Object.assign(db, empty());
  written.clear();
  loaded = null;
  await ready();
}

/* ------------------------------------------------------------ backup ------------------------------------------------------------ */

export function exportJson(): string {
  return JSON.stringify({ app: 'fitforge-local', schema: SCHEMA, exportedAt: new Date().toISOString(), data: db });
}

/** the largest backup accepted (years of logs are a few MB) */
const MAX_BACKUP_CHARS = 50 * 1024 * 1024;

/**
 * Replace all data with a backup produced by exportJson(). Throws with a readable message if it isn't one.
 * A backup is text that may have been edited or damaged, so every record is checked and cleaned before anything is
 * replaced: a bad file must never leave the app unable to start. Records that can't be used are skipped.
 */
export async function importJson(text: string): Promise<void> {
  if (text.length > MAX_BACKUP_CHARS) throw new Error('That backup is too large.');
  let parsed: any;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    throw new Error("That doesn't look like a FitForge backup (not valid JSON).");
  }
  const d = parsed?.data;
  if (parsed?.app !== 'fitforge-local' || !isObj(d) || !Array.isArray(d.sessions) || !Array.isArray(d.foods)) {
    throw new Error("That doesn't look like a FitForge backup.");
  }
  const clean = cleanBackup(d);
  Object.assign(db, empty(), clean);
  written.clear(); // every key is written again in full
  await save();
}

/* ---- backup checks: keep only well-formed values ---- */

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min = -Infinity, max = Infinity): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};
const str = (v: unknown, max = 200): string | undefined => (typeof v === 'string' ? v.slice(0, max) : undefined);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isTime = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));
/** plain keys only: never __proto__ and friends */
const safeKey = (k: string) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
function entries(v: unknown): [string, any][] {
  return isObj(v) ? Object.entries(v).filter(([k]) => safeKey(k)) : [];
}
const strip = <T extends object>(o: T): T => {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
};

const SEXES = ['MALE', 'FEMALE'] as const;
const GOALS = ['FAT_LOSS', 'MUSCLE_GAIN', 'STRENGTH', 'GENERAL_FITNESS'] as const;
const LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
const ACTIVITY = ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE'] as const;
const MEALS = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;
const SOURCES = ['CAMERA', 'MANUAL', 'DATABASE'] as const;

function cleanUser(u: unknown): UserRec | null {
  if (!isObj(u)) return null;
  const name = str(u.name, 60)?.trim();
  if (!name) return null;
  const swaps: Record<number, number> = {};
  for (const [k, v] of entries(u.swaps)) { const a = num(k, 1), b = num(v, 1); if (a && b) swaps[a] = b; }
  const layouts: Record<string, DayLayout> = {};
  for (const [k, v] of entries(u.layouts)) {
    if (!isObj(v) || !Array.isArray(v.exercises) || k.length > 40) continue;
    layouts[k] = {
      savedAt: isTime(v.savedAt) ? v.savedAt : new Date().toISOString(),
      exercises: v.exercises.filter(isObj).slice(0, 60).flatMap((e: any) => {
        const exerciseId = num(e.exerciseId, 1), sets = num(e.sets, 1, 20);
        if (!exerciseId || !sets) return [];
        const weights = (Array.isArray(e.weights) ? e.weights : []).slice(0, 20).map((w: unknown) => num(w, 0, 1000) ?? null);
        return [strip({
          exerciseId, sets, weights, repsMin: num(e.repsMin, 0, 1000), repsMax: num(e.repsMax, 0, 1000),
          durationSec: num(e.durationSec, 0, 36000), restSec: num(e.restSec, 0, 3600), notes: str(e.notes, 500),
        })];
      }),
    };
  }
  return strip({
    name, sex: oneOf(u.sex, SEXES), age: num(u.age, 13, 100), heightCm: num(u.heightCm, 100, 250), weightKg: num(u.weightKg, 30, 300),
    targetWeightKg: num(u.targetWeightKg, 30, 300), activityLevel: oneOf(u.activityLevel, ACTIVITY), goal: oneOf(u.goal, GOALS),
    experience: oneOf(u.experience, LEVELS), stepGoal: num(u.stepGoal, 1000, 50000) ?? 8000,
    trainingDaysPerWeek: num(u.trainingDaysPerWeek, 1, 7) ?? 3, activeProgramId: num(u.activeProgramId, 1),
    activeProgramStartedOn: typeof u.activeProgramStartedOn === 'string' && DATE.test(u.activeProgramStartedOn) ? u.activeProgramStartedOn : undefined,
    swaps, layouts, onboarded: u.onboarded === true, createdAt: isTime(u.createdAt) ? u.createdAt : new Date().toISOString(),
  });
}

function cleanSession(s: any): SessionRec | null {
  if (!isObj(s)) return null;
  const id = num(s.id, 1);
  if (!id || !isTime(s.startedAt)) return null;
  const sets: SetRec[] = (Array.isArray(s.sets) ? s.sets : []).filter(isObj).slice(0, 1000).flatMap((x: any) => {
    const exerciseId = num(x.exerciseId, 1);
    if (!exerciseId) return [];
    return [strip({
      exerciseId, exerciseOrder: num(x.exerciseOrder, 0, 1000) ?? 0, setNumber: num(x.setNumber, 0, 1000) ?? 1,
      weightKg: num(x.weightKg, 0, 1000), reps: num(x.reps, 0, 10000), durationSec: num(x.durationSec, 0, 86400), rpe: num(x.rpe, 0, 10),
      warmup: x.warmup === true, performedAt: isTime(x.performedAt) ? x.performedAt : s.startedAt,
    })];
  });
  return strip({
    id, name: str(s.name, 100) ?? 'Workout', startedAt: s.startedAt, finishedAt: isTime(s.finishedAt) ? s.finishedAt : s.startedAt,
    notes: str(s.notes, 2000), programId: num(s.programId, 1), programWorkoutId: num(s.programWorkoutId, 1),
    caloriesBurned: num(s.caloriesBurned, 0, 100000) ?? 0, sets,
  });
}

function cleanFood(f: any): FoodRec | null {
  if (!isObj(f)) return null;
  const id = num(f.id, 1), name = str(f.name, 120);
  if (!id || !name || typeof f.date !== 'string' || !DATE.test(f.date)) return null;
  return strip({
    id, date: f.date, meal: oneOf(f.meal, MEALS) ?? 'SNACK', name, portion: str(f.portion, 120),
    calories: num(f.calories, 0, 20000) ?? 0, proteinG: num(f.proteinG, 0, 2000) ?? 0, carbsG: num(f.carbsG, 0, 2000) ?? 0,
    fatG: num(f.fatG, 0, 2000) ?? 0, fiberG: num(f.fiberG, 0, 2000) ?? 0, source: oneOf(f.source, SOURCES) ?? 'MANUAL',
    confidence: num(f.confidence, 0, 1), createdAt: isTime(f.createdAt) ? f.createdAt : `${f.date}T12:00:00.000Z`,
  });
}

function cleanCustom(c: any): CustomRec | null {
  if (!isObj(c)) return null;
  const id = num(c.id, 1), name = str(c.name, 80)?.trim();
  if (!id || !name) return null;
  const exercises: CustomExerciseRec[] = (Array.isArray(c.exercises) ? c.exercises : []).filter(isObj).slice(0, 60).flatMap((e: any) => {
    const exerciseId = num(e.exerciseId, 1), sets = num(e.sets, 1, 20);
    if (!exerciseId || !sets) return [];
    return [strip({
      exerciseId, sets, repsMin: num(e.repsMin, 0, 1000), repsMax: num(e.repsMax, 0, 1000), durationSec: num(e.durationSec, 0, 36000),
      restSec: num(e.restSec, 0, 3600) ?? 90, notes: str(e.notes, 500),
    })];
  });
  const now = new Date().toISOString();
  return strip({ id, name, notes: str(c.notes, 500), createdAt: isTime(c.createdAt) ? c.createdAt : now, updatedAt: isTime(c.updatedAt) ? c.updatedAt : now, exercises });
}

function cleanGame(g: unknown): GameRec | undefined {
  if (!isObj(g) || typeof g.startDate !== 'string' || !DATE.test(g.startDate)) return undefined;
  const stat = (k: string) => num(g.stats?.[k], 0, 1e6) ?? 1;
  const muscleSets: Record<string, number> = {};
  for (const [k, v] of entries(g.muscleSets)) { const n = num(v, 0, 1e6); if (n != null && k.length <= 30) muscleSets[k] = n; }
  const dayLists = (v: unknown) => {
    const out: Record<string, string[]> = {};
    for (const [k, list] of entries(v)) if (DATE.test(k) && Array.isArray(list)) out[k] = list.filter((x) => typeof x === 'string' && x.length <= 60).slice(0, 20);
    return out;
  };
  const penalties = (Array.isArray(g.penalties) ? g.penalties : []).filter(isObj).slice(0, 60).flatMap((p: any) =>
    typeof p.id === 'string' && typeof p.date === 'string' && DATE.test(p.date) ? [{ id: p.id.slice(0, 60), date: p.date, reason: str(p.reason, 200) ?? '' }] : []);
  return strip({
    startDate: g.startDate, xp: num(g.xp, 0, 1e9) ?? 0, stats: { STR: stat('STR'), END: stat('END'), AGI: stat('AGI'), VIT: stat('VIT') },
    muscleSets, avatar: { sex: g.avatar?.sex === 'FEMALE' ? 'FEMALE' : 'MALE' }, rewarded: dayLists(g.rewarded), routines: dayLists(g.routines), penalties,
    evaluatedThrough: typeof g.evaluatedThrough === 'string' && DATE.test(g.evaluatedThrough) ? g.evaluatedThrough : undefined,
    questStreak: num(g.questStreak, 0, 1e6) ?? 0,
    lastQuestDay: typeof g.lastQuestDay === 'string' && DATE.test(g.lastQuestDay) ? g.lastQuestDay : undefined,
  });
}

function cleanActivity(a: any): ActivityRec | null {
  if (!isObj(a)) return null;
  const id = num(a.id, 1), minutes = num(a.minutes, 1, 600), kcal = num(a.kcal, 0, 10000);
  if (!id || !minutes || kcal == null || !ACTIVITY_BY_KEY.has(a.kind) || typeof a.date !== 'string' || !DATE.test(a.date)) return null;
  return { id, date: a.date, kind: a.kind, minutes: Math.round(minutes), kcal: Math.round(kcal), createdAt: isTime(a.createdAt) ? a.createdAt : `${a.date}T12:00:00.000Z` };
}

function cleanBackup(d: Record<string, any>): DB {
  const weights: DB['weights'] = {};
  for (const [k, v] of entries(d.weights)) { const n = num(v, 30, 300); if (DATE.test(k) && n != null) weights[k] = n; }
  const steps: DB['steps'] = {};
  for (const [k, v] of entries(d.steps)) {
    const n = isObj(v) ? num(v.steps, 0, 200000) : undefined;
    if (DATE.test(k) && n != null) steps[k] = { steps: Math.round(n), source: v.source === 'DEVICE' ? 'DEVICE' : 'MANUAL' };
  }
  const scanLearn: DB['scanLearn'] = {};
  for (const [label, row] of entries(d.scanLearn).slice(0, 400)) {
    const r: Record<string, number> = {};
    for (const [food, n] of entries(row)) { const c = num(n, 0, 20); if (c != null && food.length <= 120) r[food] = c; }
    if (label.length <= 120) scanLearn[label] = r;
  }
  const water: DB['water'] = {};
  for (const [k, v] of entries(d.water)) { const n = num(v, 0, 10000); if (DATE.test(k) && n) water[k] = Math.round(n); }
  const list = <T>(v: unknown, f: (x: any) => T | null): T[] => (Array.isArray(v) ? v.map(f).filter((x): x is T => x != null) : []);
  const sessions = list(d.sessions, cleanSession);
  const foods = list(d.foods, cleanFood);
  const custom = list(d.custom, cleanCustom);
  const activities = list(d.activities, cleanActivity);
  // ids keep counting up from the largest one in use
  let maxId = 0;
  for (const r of [...sessions, ...foods, ...custom, ...activities]) if (r.id > maxId) maxId = r.id;
  return {
    seq: Math.max(num(d.seq, 0, 1e12) ?? 0, maxId), user: cleanUser(d.user), weights, steps, sessions, foods, custom,
    game: cleanGame(d.game), scanLearn, water, activities,
  };
}

/** Delete every record on this device. */
export async function wipe(): Promise<void> {
  Object.assign(db, empty());
  const all = await AsyncStorage.getAllKeys();
  const pieceKeys = all.filter((k) => k.startsWith(PREFIX) && k.includes('#'));
  written.clear();
  // 'draft' is the workout in progress (utils/workoutDraft.ts)
  await AsyncStorage.multiRemove([PREFIX + 'meta', PREFIX + 'draft', ...KEYS.map((k) => PREFIX + k), ...pieceKeys]);
}
