/**
 * The app's business logic, running entirely on the phone. This is a direct port of the FitForge server's services
 * (UserService, ExerciseService, ProgramService, WorkoutService, ProgressionService, RecommendationService,
 * NutritionService, StepService, DashboardService, CustomWorkoutService) so behaviour matches the server version.
 */
import type {
  ActivityDay, ActivityEntry, ActivityKind, NutritionTrend, NutritionTrendDay, WaterDay,
  CustomWorkout, CustomExerciseInput, Dashboard, DayCalories, DayNutrition, Exercise, ExerciseHistory, ExerciseSummary,
  FoodEntry, FoodEntryInput, FoodItem, FoodSuggestions, ScanGuess, Meal, Goal, Level, MacroTargets, MacroTotals, MuscleRecovery, NextWorkout,
  NutrientGap, PlannedExercise, Profile, ProgramDetail, ProgramSummary, ProgramWorkout, SetEntry, Steps,
  WeightPoint, WorkoutDetail, WorkoutStats, WorkoutSummary,
} from '../api/types';
import { ApiError, badRequest, notFound } from '../api/errors';
import { db, nextId, save, SessionRec, SetRec, UserRec, CustomRec, FoodRec } from './store';
import type { DayLayout } from './store';
import { EXERCISES, EXERCISE_BY_ID, ExerciseDef } from './catalog/exercises';
import { PROGRAMS, PROGRAM_BY_ID, PROGRAM_DAY_BY_ID, ProgramDay, ProgramDef, ProgramItem } from './catalog/programs';
import { FOODS, POPULAR, type FoodDef } from './catalog/foods';
import { FOOD_FOR_LABEL, INDIAN_STAND_IN, labelKey, LOOKS_LIKE } from './catalog/foodLabels';
import { INDIAN_FOOD, INDIAN_PREFIX } from './catalog/indianLabels';
import { MUSCLES, MUSCLE_ORDER, Muscle, sortMuscles } from './catalog/muscles';
import { ACTIVITIES, ACTIVITY_BY_KEY, activityKcal } from './catalog/activities';
import { fmtW } from '../utils/units';

/* ------------------------------------------------------------ helpers ------------------------------------------------------------ */

const r1 = (v: number) => Math.round(v * 10) / 10;
const HOUR = 3600_000;
const DAY = 24 * HOUR;

export function isoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** local midnight of a YYYY-MM-DD date */
const dayStart = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (date: string, n: number) => {
  const d = dayStart(date);
  d.setDate(d.getDate() + n);
  return isoDate(d);
};
const mondayOf = (date: string) => {
  const d = dayStart(date);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - dow);
  return isoDate(d);
};
const localDateOf = (iso: string) => isoDate(new Date(iso));

const e1rm = (s: SetRec) => (s.weightKg == null || s.reps == null || s.reps <= 0 ? 0 : s.reps === 1 ? s.weightKg : s.weightKg * (1 + s.reps / 30));
const volume = (s: SetRec) => (s.weightKg == null || s.reps == null ? 0 : s.weightKg * s.reps);

function user(): UserRec {
  if (!db.user) throw new ApiError('No profile on this phone yet', 401);
  return db.user;
}

const exerciseOrThrow = (id: number): ExerciseDef => {
  const e = EXERCISE_BY_ID.get(Number(id));
  if (!e) throw notFound('Exercise');
  return e;
};

/** Sets for one exercise, newest session first. */
function setsForExercise(exerciseId: number, limit: number): { session: SessionRec; set: SetRec }[] {
  const out: { session: SessionRec; set: SetRec }[] = [];
  const sorted = [...db.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const s of sorted) {
    for (const set of s.sets) {
      if (set.exerciseId === exerciseId) {
        out.push({ session: s, set });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------ profile ------------------------------------------------------------ */

export function profile(): Profile {
  const u = user();
  const p = u.activeProgramId ? PROGRAM_BY_ID.get(u.activeProgramId) : undefined;
  return {
    id: 1, email: 'Stored only on this phone', name: u.name, sex: u.sex, age: u.age, heightCm: u.heightCm,
    weightKg: u.weightKg, targetWeightKg: u.targetWeightKg, activityLevel: u.activityLevel, goal: u.goal,
    experience: u.experience, stepGoal: u.stepGoal, trainingDaysPerWeek: u.trainingDaysPerWeek,
    activeProgramId: p?.id, activeProgramName: p?.name,
    onboarded: u.sex != null && u.age != null && u.heightCm != null && u.weightKg != null && u.goal != null,
  };
}

export async function createProfile(name: string): Promise<Profile> {
  const n = (name ?? '').trim();
  if (!n) throw badRequest('Tell us your name.');
  if (n.length > 60) throw badRequest('Name is too long.');
  db.user = {
    name: n, stepGoal: 8000, trainingDaysPerWeek: 4, experience: 'BEGINNER', activityLevel: 'LIGHT', onboarded: false,
    createdAt: new Date().toISOString(),
  };
  await save('user');
  return profile();
}

function range(v: unknown, min: number, max: number, label: string) {
  if (v == null) return;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw badRequest(`${label} must be between ${min} and ${max}`);
}

/** a value that must be one of a fixed list (or left out) */
function choice(v: unknown, list: readonly string[], label: string) {
  if (v != null && !list.includes(v as string)) throw badRequest(`Unknown ${label}`);
}

export async function updateProfile(r: Partial<Profile>): Promise<Profile> {
  const u = user();
  range(r.age, 13, 100, 'Age');
  range(r.heightCm, 100, 250, 'Height');
  range(r.weightKg, 30, 300, 'Weight');
  range(r.targetWeightKg, 30, 300, 'Goal weight');
  range(r.stepGoal, 1000, 50000, 'Step goal');
  range(r.trainingDaysPerWeek, 1, 7, 'Workouts per week');
  choice(r.sex, ['MALE', 'FEMALE'], 'sex');
  choice(r.goal, ['FAT_LOSS', 'MUSCLE_GAIN', 'STRENGTH', 'GENERAL_FITNESS'], 'goal');
  choice(r.activityLevel, ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE'], 'activity level');
  choice(r.experience, ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'], 'experience');
  if (r.name != null && typeof r.name !== 'string') throw badRequest('Name must be text');
  if (r.name != null && r.name.trim().length > 60) throw badRequest('Name is too long.');
  if (r.name != null && r.name.trim()) u.name = r.name.trim();
  if (r.sex != null) u.sex = r.sex;
  if (r.age != null) u.age = r.age;
  if (r.heightCm != null) u.heightCm = r.heightCm;
  if (r.weightKg != null) {
    const changed = r.weightKg !== u.weightKg;
    u.weightKg = r.weightKg;
    if (changed) db.weights[isoDate()] = r.weightKg;
  }
  if (r.targetWeightKg != null) u.targetWeightKg = r.targetWeightKg;
  if (r.activityLevel != null) u.activityLevel = r.activityLevel;
  if (r.goal != null) {
    const first = u.goal == null;
    u.goal = r.goal;
    if (first && r.stepGoal == null) u.stepGoal = r.goal === 'FAT_LOSS' ? 10000 : 8000;
  }
  if (r.experience != null) u.experience = r.experience;
  if (r.stepGoal != null) u.stepGoal = r.stepGoal;
  if (r.trainingDaysPerWeek != null) u.trainingDaysPerWeek = r.trainingDaysPerWeek;
  await save('user', 'weights');
  return profile();
}

export function weightHistory(): WeightPoint[] {
  return Object.entries(db.weights)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, weightKg]) => ({ date, weightKg }));
}

export async function logWeight(body: { weightKg: number; date?: string }): Promise<WeightPoint[]> {
  const u = user();
  const kg = Number(body?.weightKg);
  if (!Number.isFinite(kg) || kg < 30 || kg > 300) throw badRequest('Weight must be between 30 and 300');
  const date = body.date ?? isoDate();
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(dayStart(date).getTime())) throw badRequest('Date must be YYYY-MM-DD');
  if (date > isoDate()) throw badRequest("Weight can't be logged for a future day");
  db.weights[date] = kg;
  if (date >= isoDate()) u.weightKg = kg;
  await save('weights', 'user');
  return weightHistory();
}

/* ------------------------------------------------------------ exercises ------------------------------------------------------------ */

const summary = (e: ExerciseDef): ExerciseSummary => ({
  id: e.id, slug: e.slug, name: e.name, primaryMuscles: sortMuscles(e.primary), equipment: e.equipment,
  pattern: e.pattern, difficulty: e.difficulty, timed: e.timed,
});

export function searchExercises(q?: string, muscle?: string, equipment?: string, level?: string): ExerciseSummary[] {
  const needle = (q ?? '').trim().toLowerCase();
  const m = muscle as Muscle | undefined;
  return EXERCISES
    .filter((e) => !needle || e.name.toLowerCase().includes(needle))
    .filter((e) => !m || e.primary.includes(m) || e.secondary.includes(m))
    .filter((e) => !equipment || e.equipment === equipment)
    .filter((e) => !level || e.difficulty === level)
    .sort((a, b) => {
      const pa = m && a.primary.includes(m) ? 0 : 1, pb = m && b.primary.includes(m) ? 0 : 1;
      return pa - pb || a.name.localeCompare(b.name);
    })
    .map(summary);
}

export function exercise(id: number): Exercise {
  const e = exerciseOrThrow(id);
  return {
    ...summary(e), secondaryMuscles: sortMuscles(e.secondary), instructions: e.instructions, tips: e.tips,
    mediaUrl: undefined, compound: e.compound,
  };
}

const setDto = (s: SetRec): SetEntry => ({
  exerciseId: s.exerciseId, exerciseName: EXERCISE_BY_ID.get(s.exerciseId)?.name ?? 'Exercise', exerciseOrder: s.exerciseOrder,
  setNumber: s.setNumber, weightKg: s.weightKg, reps: s.reps, durationSec: s.durationSec, rpe: s.rpe, warmup: s.warmup,
});

export function exerciseHistory(exerciseId: number): ExerciseHistory {
  const rows = setsForExercise(Number(exerciseId), 200);
  const bySession = new Map<number, { session: SessionRec; sets: SetRec[] }>();
  let bestWeight: number | undefined, bestReps: number | undefined, best1rm = 0;
  for (const { session, set } of rows) {
    if (!bySession.has(session.id)) bySession.set(session.id, { session, sets: [] });
    bySession.get(session.id)!.sets.push(set);
    if (set.warmup) continue;
    if (set.weightKg != null && (bestWeight == null || set.weightKg > bestWeight)) bestWeight = set.weightKg;
    if (set.reps != null && (bestReps == null || set.reps > bestReps)) bestReps = set.reps;
    best1rm = Math.max(best1rm, e1rm(set));
  }
  const sessions = [...bySession.values()].slice(0, 20).map(({ session, sets }) => ({
    sessionId: session.id, date: session.startedAt,
    sets: [...sets].sort((a, b) => a.setNumber - b.setNumber).map(setDto),
  }));
  return { exerciseId: Number(exerciseId), bestWeightKg: bestWeight, bestEstimated1Rm: best1rm > 0 ? r1(best1rm) : undefined, bestReps, sessions };
}

/* ------------------------------------------------------------ progression ------------------------------------------------------------ */

interface Suggestion { weightKg?: number; tip?: string; trend?: 'up' | 'same' | 'down' }
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : String(v));
const roundHalf = (v: number) => Math.round(v * 2) / 2;

function increment(e: ExerciseDef): number {
  switch (e.equipment) {
    case 'BARBELL': case 'MACHINE': return e.compound ? 2.5 : 1.25;
    case 'DUMBBELL': case 'KETTLEBELL': return 2;
    case 'CABLE': return 2.5;
    default: return 1;
  }
}

export function suggest(e: ExerciseDef, repsMin?: number, repsMax?: number, durationSec?: number): Suggestion {
  const recent = setsForExercise(e.id, 40);
  const groups = new Map<number, SetRec[]>();
  for (const { session, set } of recent) {
    if (set.warmup) continue;
    if (!groups.has(session.id)) groups.set(session.id, []);
    groups.get(session.id)!.push(set);
  }
  const bySession = [...groups.values()];

  if (e.timed) {
    const goal = durationSec ?? 30;
    if (!bySession.length) return { tip: `Aim for ${goal} seconds with perfect form.` };
    const durations = bySession[0].map((s) => s.durationSec).filter((x): x is number => x != null);
    const best = durations.length ? Math.min(...durations) : 0;
    if (best >= goal) return { tip: `You held ${best}s on every set last time. Try ${best + 10}s today.` };
    return { tip: `Last time your shortest set was ${best}s. Push toward ${goal}s.` };
  }
  const min = repsMin ?? 8;
  const max = repsMax ?? Math.max(min, 12);
  if (!bySession.length) {
    if (e.equipment === 'BODYWEIGHT') return { tip: 'First time: focus on clean, controlled reps. Stop 1–2 reps before failure.' };
    return { tip: `First time: pick a weight you could lift for ${max + 2} reps, then do ${max}. Log it and you'll get a target next time.` };
  }
  const last = bySession[0];
  const lastReps = last.map((s) => String(s.reps ?? 0)).join(', ');
  const weights = last.map((s) => s.weightKg).filter((x): x is number => x != null);
  const lastWeight = weights.length ? Math.max(...weights) : 0;
  const allHitTop = last.every((s) => s.reps != null && s.reps >= max);
  const missed = last.some((s) => s.reps == null || s.reps < min);
  const missedBefore = bySession.length > 1 && bySession[1].some((s) => s.reps == null || s.reps < min);

  if (lastWeight <= 0) {
    if (allHitTop) return { tip: `You hit ${max}+ reps on every set (${lastReps}). Make it harder: slow 3-second lowering, a pause, or add weight.` };
    return { tip: `Beat last time (${lastReps}): add one rep to any set.` };
  }
  if (allHitTop) {
    const next = roundHalf(lastWeight + increment(e));
    return { weightKg: next, trend: 'up', tip: `Top of the range on every set last time (${lastReps} @ ${fmtW(lastWeight)}). Go up to ${fmtW(next)}.` };
  }
  if (missed && missedBefore) {
    const next = roundHalf(lastWeight * 0.9);
    return { weightKg: next, trend: 'down', tip: `Two sessions below ${min} reps. Back off to ${fmtW(next)}, build back up with clean reps.` };
  }
  if (missed) return { weightKg: lastWeight, trend: 'same', tip: `Stay at ${fmtW(lastWeight)} and aim for at least ${min} reps on every set (last: ${lastReps}).` };
  return { weightKg: lastWeight, trend: 'same', tip: `Same weight, add a rep where you can (last: ${lastReps} @ ${fmtW(lastWeight)}). Move up once every set hits ${max}.` };
}

/* ------------------------------------------------------------ programs ------------------------------------------------------------ */

function planned(it: ProgramItem | (Omit<ProgramItem, 'exercise'> & { exercise: ExerciseDef }), withSuggestions: boolean): PlannedExercise {
  const e = it.exercise;
  const s = withSuggestions ? suggest(e, it.repsMin, it.repsMax, it.durationSec) : {};
  return {
    exerciseId: e.id, name: e.name, pattern: e.pattern, equipment: e.equipment, primaryMuscles: sortMuscles(e.primary),
    timed: e.timed, sets: it.sets, repsMin: it.repsMin, repsMax: it.repsMax, durationSec: it.durationSec,
    restSec: it.restSec, notes: it.notes, suggestedWeightKg: s.weightKg, coachTip: s.tip,
  };
}

const estimateMinutes = (items: { sets: number; durationSec?: number; restSec: number }[], floor: number) => {
  const seconds = items.reduce((a, i) => a + i.sets * ((i.durationSec ?? 40) + i.restSec), 0);
  return Math.max(floor, Math.round(seconds / 60 / 5) * 5);
};

/** Apply the user's saved "always swap" choices to a program item (only to a compatible replacement). */
function withSwap(it: ProgramItem): { item: ProgramItem; from?: ExerciseDef } {
  const to = db.user?.swaps?.[it.exercise.id];
  const repl = to != null ? EXERCISE_BY_ID.get(to) : undefined;
  if (!repl || repl.timed !== it.exercise.timed) return { item: it };
  return { item: { ...it, exercise: repl }, from: it.exercise };
}

function workoutDto(d: ProgramDay, withSuggestions: boolean): ProgramWorkout {
  const items = d.items.map(withSwap);
  const exercises = applyLayout(`p:${d.id}`, items.map(({ item, from }) => ({
    ...planned(item, withSuggestions),
    swappedFrom: from ? { exerciseId: from.id, name: from.name } : undefined,
  })), withSuggestions);
  return {
    id: d.id, dayIndex: d.dayIndex, name: d.name, focus: d.focus,
    estimatedMinutes: estimateMinutes(exercises.map((e) => ({ sets: e.sets, durationSec: e.durationSec, restSec: e.restSec })), 10),
    muscles: sortMuscles(exercises.flatMap((e) => EXERCISE_BY_ID.get(e.exerciseId)?.primary ?? [])),
    exercises,
  };
}

/* ------------------------------------------------------------ the user's version of a workout ------------------------------------------------------------ */

/**
 * Weights saved with "Update workout", moved up when the progression says the user has earned more weight (so a
 * saved workout keeps progressing: 60/65/70 kg with every set at the top of the range becomes 62.5/67.5/72.5).
 */
function savedWeights(it: DayLayout['exercises'][number], withSuggestions: boolean): (number | null)[] | undefined {
  const ws = it.weights ?? [];
  if (!ws.some((w) => w != null)) return undefined;
  const e = EXERCISE_BY_ID.get(it.exerciseId);
  if (!withSuggestions || !e || e.timed) return ws;
  const top = Math.max(...ws.filter((w): w is number => w != null));
  const s = suggest(e, it.repsMin, it.repsMax, it.durationSec);
  const up = s.trend === 'up' && s.weightKg != null && s.weightKg > top ? s.weightKg - top : 0;
  return up ? ws.map((w) => (w == null ? null : roundHalf(w + up))) : ws;
}

/** A program day as the user last chose to keep it: their exercises, in their order, with their sets and weights. */
function applyLayout(key: string, list: PlannedExercise[], withSuggestions: boolean): PlannedExercise[] {
  const lay = db.user?.layouts?.[key];
  if (!lay?.exercises.length) return list;
  const pool = [...list];
  return lay.exercises.flatMap((it) => {
    const i = pool.findIndex((p) => p.exerciseId === it.exerciseId);
    let base = i >= 0 ? pool.splice(i, 1)[0] : undefined;
    if (!base) {
      const e = EXERCISE_BY_ID.get(it.exerciseId);
      if (!e) return [];
      base = planned({ exercise: e, sets: it.sets, repsMin: it.repsMin, repsMax: it.repsMax, durationSec: it.durationSec, restSec: it.restSec ?? 90, notes: it.notes }, withSuggestions);
    }
    return [{ ...base, sets: it.sets, setWeights: savedWeights(it, withSuggestions) }];
  });
}

/** The weights saved for a routine's exercises (its exercises and sets are kept in the routine itself). */
function withSavedWeights(key: string, list: PlannedExercise[], withSuggestions: boolean): PlannedExercise[] {
  const lay = db.user?.layouts?.[key];
  if (!lay) return list;
  const pool = [...lay.exercises];
  return list.map((p) => {
    const i = pool.findIndex((x) => x.exerciseId === p.exerciseId);
    if (i < 0) return p;
    const it = pool.splice(i, 1)[0];
    return { ...p, setWeights: savedWeights(it, withSuggestions) };
  });
}

export interface LayoutInput {
  exerciseId: number; sets: number; weights?: (number | null)[];
  repsMin?: number; repsMax?: number; durationSec?: number; restSec?: number; notes?: string;
}

/** "Update workout": keep this version of a program day ("p:<id>") or routine ("c:<id>") for next time. */
export async function saveLayout(req: { key?: string; exercises?: LayoutInput[] }) {
  const u = user();
  const key = String(req.key ?? '');
  const m = /^(p|c):(\d+)$/.exec(key);
  if (!m) throw badRequest('Unknown workout');
  const list = (req.exercises ?? []).filter((x) => EXERCISE_BY_ID.has(Number(x.exerciseId))).slice(0, 40);
  if (!list.length) throw badRequest('Add at least one exercise.');
  const num = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
  const clean = list.map((x) => ({
    exerciseId: Number(x.exerciseId),
    sets: Math.max(1, Math.min(20, Math.round(Number(x.sets) || 1))),
    weights: (x.weights ?? []).slice(0, 20).map((w) => { const n = num(w); return n != null && n >= 0 && n <= 1000 ? n : null; }),
    repsMin: num(x.repsMin), repsMax: num(x.repsMax), durationSec: num(x.durationSec), restSec: num(x.restSec),
    notes: x.notes?.trim() || undefined,
  }));
  if (m[1] === 'p') {
    if (!PROGRAM_DAY_BY_ID.has(Number(m[2]))) throw notFound('Workout');
  } else {
    // a routine keeps its own exercises and sets, so the editor shows the update too
    const w = customOrThrow(Number(m[2]));
    w.exercises = clean.map((r) => ({
      exerciseId: r.exerciseId, sets: r.sets, repsMin: r.repsMin, repsMax: r.repsMax, durationSec: r.durationSec,
      restSec: r.restSec ?? 90, notes: r.notes,
    }));
    w.updatedAt = new Date().toISOString();
    await save('custom');
  }
  u.layouts = { ...(u.layouts ?? {}), [key]: { savedAt: new Date().toISOString(), exercises: clean } };
  await save('user');
  return { ok: true };
}

/* ------------------------------------------------------------ swaps / alternatives ------------------------------------------------------------ */

/**
 * Exercises that can stand in for `id` when the equipment isn't available: same kind of set (timed vs reps) and at
 * least one shared primary muscle. Ranked by how closely they match (shared primary muscles, same movement
 * pattern, compound vs isolation, shared secondary muscles), with beginner-unsuitable ones last for beginners.
 */
export function alternatives(id: number, repsMin?: number, repsMax?: number, durationSec?: number) {
  const base = exerciseOrThrow(id);
  const level = db.user?.experience ?? 'BEGINNER';
  const familiar = new Set(db.sessions.flatMap((s) => s.sets.map((x) => x.exerciseId)));
  return EXERCISES
    .filter((e) => e.id !== base.id && e.timed === base.timed && e.primary.some((m) => base.primary.includes(m)))
    .map((e) => {
      const shared = e.primary.filter((m) => base.primary.includes(m));
      const union = new Set([...e.primary, ...base.primary]).size;
      const secShared = e.secondary.filter((m) => base.secondary.includes(m) || base.primary.includes(m)).length;
      let score = (shared.length / union) * 6 + (e.pattern === base.pattern ? 2 : 0) + (e.compound === base.compound ? 1 : 0) + secShared * 0.3;
      if (level === 'BEGINNER' && e.difficulty === 'ADVANCED') score -= 3;
      if (level !== 'ADVANCED' && e.difficulty === 'ADVANCED') score -= 1;
      if (familiar.has(e.id)) score += 0.3;
      return { e, shared, score };
    })
    .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name))
    .slice(0, 24)
    .map(({ e, shared }) => {
      const s = suggest(e, repsMin, repsMax, durationSec);
      return {
        ...summary(e), sharedMuscles: sortMuscles(shared), samePattern: e.pattern === base.pattern,
        suggestedWeightKg: s.weightKg, coachTip: s.tip,
      };
    });
}

/** Planned-exercise data (suggested weight + coach tip) for a replacement chosen in the swap sheet. */
export function suggestionFor(id: number, repsMin?: number, repsMax?: number, durationSec?: number) {
  const s = suggest(exerciseOrThrow(id), repsMin, repsMax, durationSec);
  return { suggestedWeightKg: s.weightKg, coachTip: s.tip };
}

/** Remember (or forget, with toId null) "always use toId instead of fromId" in program workouts. */
export async function setSwapPreference(fromId: number, toId: number | null) {
  const u = user();
  const from = exerciseOrThrow(fromId);
  const swaps = { ...(u.swaps ?? {}) };
  if (toId == null) delete swaps[from.id];
  else {
    const to = exerciseOrThrow(toId);
    if (to.timed !== from.timed) throw badRequest(`${to.name} can't replace ${from.name}`);
    if (to.id === from.id) delete swaps[from.id];
    else swaps[from.id] = to.id;
  }
  u.swaps = swaps;
  await save('user');
  return { swaps };
}

const goalLabel: Record<Goal, string> = {
  FAT_LOSS: 'Fat loss', MUSCLE_GAIN: 'Muscle building', STRENGTH: 'Strength', GENERAL_FITNESS: 'General fitness',
};
const LEVELS: Level[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

function programSummary(p: ProgramDef): ProgramSummary {
  return {
    id: p.id, slug: p.slug, name: p.name, goal: p.goal, goalLabel: goalLabel[p.goal], level: p.level,
    daysPerWeek: p.daysPerWeek, durationWeeks: p.durationWeeks, noEquipment: p.noEquipment, description: p.description,
    color: p.color, muscles: sortMuscles(p.days.flatMap((d) => d.items.flatMap((i) => i.exercise.primary))),
    active: db.user?.activeProgramId === p.id,
  };
}

export function listPrograms(goal?: string, level?: string): ProgramSummary[] {
  const preferred = db.user?.goal;
  const experience = db.user?.experience;
  return PROGRAMS
    .filter((p) => !goal || p.goal === goal)
    .filter((p) => !level || p.level === level)
    .sort((a, b) =>
      (a.goal === preferred ? 0 : 1) - (b.goal === preferred ? 0 : 1)
      || (a.level === experience ? 0 : 1) - (b.level === experience ? 0 : 1)
      || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
    .map(programSummary);
}

export function programDetail(id: number): ProgramDetail {
  const p = PROGRAM_BY_ID.get(Number(id));
  if (!p) throw notFound('Program');
  return { summary: programSummary(p), workouts: p.days.map((d) => workoutDto(d, false)) };
}

export async function activateProgram(id: number): Promise<Profile> {
  const u = user();
  const p = PROGRAM_BY_ID.get(Number(id));
  if (!p) throw notFound('Program');
  u.activeProgramId = p.id;
  u.activeProgramStartedOn = isoDate();
  await save('user');
  return profile();
}

export async function deactivateProgram(): Promise<Profile> {
  const u = user();
  u.activeProgramId = undefined;
  u.activeProgramStartedOn = undefined;
  await save('user');
  return profile();
}

export function programWorkoutPlan(id: number): ProgramWorkout {
  const found = PROGRAM_DAY_BY_ID.get(Number(id));
  if (!found) throw notFound('Workout');
  return workoutDto(found.day, true);
}

/* ------------------------------------------------------------ custom workouts ------------------------------------------------------------ */

function customDto(w: CustomRec, withSuggestions: boolean): CustomWorkout {
  const items = w.exercises
    .map((c) => ({ ...c, exercise: EXERCISE_BY_ID.get(c.exerciseId) }))
    .filter((c): c is typeof c & { exercise: ExerciseDef } => !!c.exercise);
  return {
    id: w.id, name: w.name, notes: w.notes, estimatedMinutes: estimateMinutes(items, 5),
    muscles: sortMuscles(items.flatMap((i) => i.exercise.primary)),
    exercises: withSavedWeights(`c:${w.id}`, items.map((i) => planned(i, withSuggestions)), withSuggestions), updatedAt: w.updatedAt,
  };
}

const customOrThrow = (id: number) => {
  const w = db.custom.find((c) => c.id === Number(id));
  if (!w) throw notFound('Workout');
  return w;
};

export const listCustom = () =>
  [...db.custom].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((w) => customDto(w, false));
export const getCustom = (id: number) => customDto(customOrThrow(id), false);
export const planCustom = (id: number) => customDto(customOrThrow(id), true);

function applyCustom(w: CustomRec, req: { name?: string; notes?: string; exercises?: CustomExerciseInput[] }) {
  const name = (req.name ?? '').trim();
  if (!name) throw badRequest('Give your workout a name.');
  if (name.length > 80) throw badRequest('Name must be 80 characters or fewer.');
  if ((req.notes ?? '').length > 1000) throw badRequest('Notes must be 1000 characters or fewer.');
  const list = req.exercises ?? [];
  if (!list.length) throw badRequest('Add at least one exercise.');
  if (list.length > 40) throw badRequest('A workout can have at most 40 exercises.');
  w.name = name;
  w.notes = req.notes?.trim() ? req.notes.trim() : undefined;
  w.updatedAt = new Date().toISOString();
  w.exercises = list.map((r) => {
    const ex = exerciseOrThrow(r.exerciseId);
    range(r.sets, 1, 20, `${ex.name}: sets`);
    range(r.restSec, 0, 900, `${ex.name}: rest`);
    const base = { exerciseId: ex.id, sets: Number(r.sets), restSec: Number(r.restSec ?? 0), notes: r.notes?.trim() || undefined };
    if (ex.timed) {
      range(r.durationSec, 5, 3600, `${ex.name}: seconds`);
      return { ...base, durationSec: r.durationSec ?? 30 };
    }
    range(r.repsMin, 1, 100, `${ex.name}: reps`);
    range(r.repsMax, 1, 100, `${ex.name}: reps`);
    const min = r.repsMin ?? r.repsMax ?? 8;
    const max = r.repsMax ?? Math.max(min, 12);
    if (min > max) throw badRequest(`${ex.name}: minimum reps can't be above maximum reps.`);
    return { ...base, repsMin: min, repsMax: max };
  });
}

export async function createCustom(req: any): Promise<CustomWorkout> {
  user();
  const now = new Date().toISOString();
  const w: CustomRec = { id: 0, name: '', createdAt: now, updatedAt: now, exercises: [] };
  applyCustom(w, req);
  w.id = nextId();
  db.custom.push(w);
  await save('custom');
  return customDto(w, false);
}

export async function updateCustom(id: number, req: any): Promise<CustomWorkout> {
  const w = customOrThrow(id);
  const copy: CustomRec = { ...w, exercises: [...w.exercises] };
  applyCustom(copy, req); // validate fully before touching stored data
  Object.assign(w, copy);
  await save('custom');
  return customDto(w, false);
}

export async function deleteCustom(id: number): Promise<void> {
  customOrThrow(id);
  db.custom = db.custom.filter((c) => c.id !== Number(id));
  await save('custom');
}

/* ------------------------------------------------------------ workouts ------------------------------------------------------------ */

function workoutSummary(w: SessionRec, prs: string[]): WorkoutSummary {
  const working = w.sets.filter((s) => !s.warmup);
  const muscles = sortMuscles(working.flatMap((s) => EXERCISE_BY_ID.get(s.exerciseId)?.primary ?? []));
  const minutes = Math.floor((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 60000);
  return {
    id: w.id, name: w.name, startedAt: w.startedAt, finishedAt: w.finishedAt, durationMin: Math.max(0, minutes),
    setCount: working.length, totalVolumeKg: Math.round(working.reduce((a, s) => a + volume(s), 0)),
    caloriesBurned: w.caloriesBurned, muscles, personalRecords: prs,
  };
}

export async function logWorkout(req: any): Promise<WorkoutSummary> {
  const u = user();
  const name = String(req?.name ?? '').trim();
  if (!name) throw badRequest('name is required');
  const sets: any[] = Array.isArray(req?.sets) ? req.sets : [];
  if (!sets.length) throw badRequest('Log at least one set');
  const started = Date.parse(req.startedAt), finished = Date.parse(req.finishedAt);
  if (!Number.isFinite(started) || !Number.isFinite(finished)) throw badRequest('startedAt and finishedAt are required');
  if (finished <= started) throw badRequest('finishedAt must be after startedAt');
  for (const s of sets) {
    if (!EXERCISE_BY_ID.has(Number(s.exerciseId))) throw badRequest('Unknown exercise in workout');
    if (s.rpe != null) range(s.rpe, 1, 10, 'RPE');
  }

  const ids = new Set(sets.map((s) => Number(s.exerciseId)));
  const previousBest = new Map<number, number>();
  ids.forEach((id) => previousBest.set(id, Math.max(0, ...setsForExercise(id, 300).filter((x) => !x.set.warmup).map((x) => e1rm(x.set)))));

  const seconds = (finished - started) / 1000;
  const step = Math.max(1, Math.floor(seconds / Math.max(1, sets.length)));
  let t = started;
  const recs: SetRec[] = sets.map((s) => {
    t += step * 1000;
    return {
      exerciseId: Number(s.exerciseId), exerciseOrder: Number(s.exerciseOrder ?? 0), setNumber: Number(s.setNumber ?? 1),
      weightKg: s.weightKg ?? undefined, reps: s.reps ?? undefined, durationSec: s.durationSec ?? undefined,
      rpe: s.rpe ?? undefined, warmup: !!s.warmup, performedAt: new Date(t).toISOString(),
    };
  });
  const mets = recs.map((s) => EXERCISE_BY_ID.get(s.exerciseId)!.met);
  const avgMet = mets.reduce((a, b) => a + b, 0) / mets.length || 5;
  const w: SessionRec = {
    id: nextId(), name, startedAt: new Date(started).toISOString(), finishedAt: new Date(finished).toISOString(),
    notes: req.notes || undefined, caloriesBurned: Math.round(avgMet * (u.weightKg ?? 70) * (seconds / 3600)), sets: recs,
  };
  const pd = req.programWorkoutId != null ? PROGRAM_DAY_BY_ID.get(Number(req.programWorkoutId)) : undefined;
  if (pd) {
    w.programWorkoutId = pd.day.id;
    w.programId = pd.program.id;
  }
  db.sessions.push(w);
  await save('sessions');

  const bestNow = new Map<number, number>();
  recs.filter((s) => !s.warmup).forEach((s) => bestNow.set(s.exerciseId, Math.max(bestNow.get(s.exerciseId) ?? 0, e1rm(s))));
  const prs: string[] = [];
  bestNow.forEach((best, id) => {
    const prev = previousBest.get(id) ?? 0;
    if (prev > 0 && best > prev) prs.push(EXERCISE_BY_ID.get(id)!.name);
  });
  return workoutSummary(w, prs);
}

export function listWorkouts(limit = 50): WorkoutSummary[] {
  return [...db.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, Math.min(limit, 200))
    .map((w) => workoutSummary(w, []));
}

/** every workout started in one calendar month ("2026-12"), oldest first: fills the Progress calendar */
export function workoutsInMonth(month: string): WorkoutSummary[] {
  if (!/^\d{4}-\d{2}$/.test(month ?? '')) throw badRequest('Month must look like 2026-12');
  return db.sessions
    .filter((s) => localDateOf(s.startedAt).startsWith(month))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((w) => workoutSummary(w, []));
}

const sessionOrThrow = (id: number) => {
  const w = db.sessions.find((s) => s.id === Number(id));
  if (!w) throw notFound('Workout');
  return w;
};

export function workoutDetail(id: number): WorkoutDetail {
  const w = sessionOrThrow(id);
  return { summary: workoutSummary(w, []), notes: w.notes, sets: w.sets.map(setDto) };
}

export async function deleteWorkout(id: number): Promise<void> {
  sessionOrThrow(id);
  db.sessions = db.sessions.filter((s) => s.id !== Number(id));
  await save('sessions');
}

function workoutsOn(date: string): WorkoutSummary[] {
  return db.sessions.filter((s) => localDateOf(s.startedAt) === date)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map((w) => workoutSummary(w, []));
}

export function streak(): number {
  const today = isoDate();
  const days = new Set(db.sessions.map((s) => localDateOf(s.startedAt)));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function workoutStats(): WorkoutStats {
  const today = isoDate();
  const weekStart = mondayOf(today);
  const from = addDays(weekStart, -49);
  const weeks = Array.from({ length: 8 }, (_, i) => ({ weekStart: addDays(from, i * 7), workouts: 0, volumeKg: 0 }));
  const muscleSets = new Map<Muscle, number>();
  const thirtyAgo = dayStart(addDays(today, -30)).getTime();
  for (const w of db.sessions) {
    const d = localDateOf(w.startedAt);
    const wk = weeks.find((x) => x.weekStart === mondayOf(d));
    if (wk) {
      wk.workouts++;
      wk.volumeKg += w.sets.filter((s) => !s.warmup).reduce((a, s) => a + volume(s), 0);
    }
    if (Date.parse(w.startedAt) > thirtyAgo) {
      for (const s of w.sets) {
        if (s.warmup) continue;
        const e = EXERCISE_BY_ID.get(s.exerciseId);
        e?.primary.forEach((m) => muscleSets.set(m, (muscleSets.get(m) ?? 0) + 1));
        e?.secondary.forEach((m) => muscleSets.set(m, (muscleSets.get(m) ?? 0) + 0.5));
      }
    }
  }
  return {
    totalWorkouts: db.sessions.length, currentStreakDays: streak(),
    workoutsThisWeek: weeks.find((w) => w.weekStart === weekStart)?.workouts ?? 0,
    weeks: weeks.map((w) => ({ ...w, volumeKg: Math.round(w.volumeKg) })),
    muscleSetsLast30Days: MUSCLE_ORDER.map((m) => ({ muscle: m, displayName: MUSCLES[m].name, sets: muscleSets.get(m) ?? 0 })),
  };
}

/* ------------------------------------------------------------ recovery & suggestions ------------------------------------------------------------ */

const FATIGUE_PER_SET = 15;

export function weeklyTarget(m: Muscle, goal: Goal): number {
  const base = goal === 'MUSCLE_GAIN' ? 14 : goal === 'GENERAL_FITNESS' ? 8 : 10;
  return MUSCLES[m].large ? base : Math.max(4, Math.round(base * 0.6));
}

export function recovery(): MuscleRecovery[] {
  const u = user();
  const now = Date.now();
  const fatigue = new Map<Muscle, number>(), weekly = new Map<Muscle, number>(), last = new Map<Muscle, number>();
  const add = (m: Muscle, weight: number, hours: number, at: number) => {
    weekly.set(m, (weekly.get(m) ?? 0) + weight);
    const remaining = Math.max(0, 1 - hours / MUSCLES[m].recoveryHours);
    if (remaining > 0) fatigue.set(m, (fatigue.get(m) ?? 0) + weight * remaining);
    if (!last.has(m) || at > last.get(m)!) last.set(m, at);
  };
  for (const w of db.sessions) {
    for (const s of w.sets) {
      const at = Date.parse(s.performedAt);
      if (s.warmup || at < now - 7 * DAY) continue;
      const hours = (now - at) / HOUR;
      const e = EXERCISE_BY_ID.get(s.exerciseId);
      e?.primary.forEach((m) => add(m, 1, hours, at));
      e?.secondary.forEach((m) => add(m, 0.5, hours, at));
    }
  }
  const goal = u.goal ?? 'GENERAL_FITNESS';
  return MUSCLE_ORDER.map((m) => ({
    muscle: m, displayName: MUSCLES[m].name,
    recoveryPercent: Math.round(Math.max(0, 100 - (fatigue.get(m) ?? 0) * FATIGUE_PER_SET)),
    setsLast7Days: r1(weekly.get(m) ?? 0), weeklyTargetSets: weeklyTarget(m, goal),
    lastTrained: last.has(m) ? new Date(last.get(m)!).toISOString() : undefined,
  }));
}

function plannedFor(e: ExerciseDef, goal: Goal): PlannedExercise {
  const sets = 3;
  let min = 8, max = 12, rest = 75;
  if (goal === 'FAT_LOSS') { min = 12; max = 15; rest = 45; }
  else if (goal === 'MUSCLE_GAIN') { min = 8; max = 12; rest = e.compound ? 120 : 75; }
  else if (goal === 'STRENGTH') { min = e.compound ? 3 : 8; max = e.compound ? 5 : 12; rest = e.compound ? 180 : 90; }
  const duration = e.timed ? 40 : undefined;
  return planned({ exercise: e, sets, repsMin: e.timed ? undefined : min, repsMax: e.timed ? undefined : max, durationSec: duration, restSec: rest }, true);
}

export function nextWorkout(): NextWorkout {
  const u = user();
  const rec = recovery();
  const byMuscle = new Map(rec.map((r) => [r.muscle, r]));
  const rest = rec.filter((r) => r.recoveryPercent < 50).sort((a, b) => a.recoveryPercent - b.recoveryPercent).map((r) => r.muscle);

  const p = u.activeProgramId ? PROGRAM_BY_ID.get(u.activeProgramId) : undefined;
  if (p && p.days.length) {
    let nextIdx = 0;
    const lastDone = [...db.sessions].filter((s) => s.programId === p.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    if (lastDone?.programWorkoutId != null) {
      const i = p.days.findIndex((d) => d.id === lastDone.programWorkoutId);
      if (i >= 0) nextIdx = (i + 1) % p.days.length;
    }
    const d = p.days[nextIdx];
    const plan = workoutDto(d, true);
    const vals = plan.muscles.map((m) => byMuscle.get(m)?.recoveryPercent ?? 100);
    const readiness = Math.round(vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 100);
    const prefix = `Day ${nextIdx + 1} of ${p.name}.`;
    const reason = readiness >= 80 ? `${prefix} Target muscles are fresh, so push for progress today.`
      : readiness >= 55 ? `${prefix} Some muscles are still recovering; keep 2 reps in reserve.`
        : `${prefix} These muscles are still sore. Consider a rest day, a walk, or lighter weights today.`;
    return { source: 'PROGRAM', programId: p.id, programWorkoutId: d.id, name: d.name, reason, readinessPercent: readiness, focusMuscles: plan.muscles, restMuscles: rest, exercises: plan.exercises };
  }

  // smart session: most recovered, most under-trained muscles
  const goal = u.goal ?? 'GENERAL_FITNESS';
  const score = (r: MuscleRecovery) => {
    const deficit = Math.max(0, r.weeklyTargetSets - r.setsLast7Days) / Math.max(1, r.weeklyTargetSets);
    return (r.recoveryPercent / 100) * (0.3 + deficit);
  };
  const ranked = rec.filter((r) => r.recoveryPercent >= 70).sort((a, b) => score(b) - score(a));
  const focus: Muscle[] = ranked.map((r) => r.muscle as Muscle).filter((m) => MUSCLES[m].large).slice(0, 3);
  const small = ranked.map((r) => r.muscle as Muscle).find((m) => !MUSCLES[m].large && !focus.includes(m));
  if (small) focus.push(small);
  if (!focus.length) {
    return { source: 'SMART', name: 'Active recovery', reason: 'Most muscles are still recovering. Go for a 30–45 min brisk walk and stretch. Your steps count too.', readinessPercent: 40, focusMuscles: [], restMuscles: rest, exercises: [] };
  }
  const familiar = new Set(db.sessions.flatMap((s) => s.sets.map((x) => x.exerciseId)));
  const level = u.experience ?? 'BEGINNER';
  const chosen = new Set<number>();
  const plannedList: PlannedExercise[] = [];
  for (const m of focus) {
    const perMuscle = MUSCLES[m].large ? 2 : 1;
    EXERCISES
      .filter((e) => e.primary.includes(m) && !e.timed && !chosen.has(e.id) && e.equipment !== 'CARDIO_MACHINE')
      .filter((e) => level === 'ADVANCED' || e.difficulty !== 'ADVANCED')
      .filter((e) => level !== 'BEGINNER' || e.difficulty === 'BEGINNER' || familiar.has(e.id))
      .filter((e) => !e.primary.some((pm) => rest.includes(pm)))
      .sort((a, b) => (a.compound ? 0 : 1) - (b.compound ? 0 : 1)
        || (familiar.has(a.id) ? 0 : 1) - (familiar.has(b.id) ? 0 : 1)
        || (a.equipment === 'MACHINE' ? 1 : 0) - (b.equipment === 'MACHINE' ? 1 : 0)
        || a.name.localeCompare(b.name))
      .slice(0, perMuscle)
      .forEach((e) => { chosen.add(e.id); plannedList.push(plannedFor(e, goal)); });
  }
  if (goal === 'FAT_LOSS') {
    const mc = EXERCISES.find((e) => e.slug === 'mountain-climber');
    if (mc) plannedList.push(plannedFor(mc, goal));
  }
  const names = focus.map((m) => MUSCLES[m].name).join(', ');
  const vals = focus.map((m) => byMuscle.get(m)?.recoveryPercent ?? 100);
  return {
    source: 'SMART', name: `${names} session`,
    reason: `Built for today: ${names} are recovered and below your weekly target.${rest.length ? ' Avoiding muscles that still need rest.' : ''}`,
    readinessPercent: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length), focusMuscles: focus, restMuscles: rest, exercises: plannedList,
  };
}

/* ------------------------------------------------------------ nutrition ------------------------------------------------------------ */

const ACTIVITY: Record<string, number> = { SEDENTARY: 1.2, LIGHT: 1.375, MODERATE: 1.55, ACTIVE: 1.725, VERY_ACTIVE: 1.9 };

export function targets(u: UserRec): MacroTargets {
  const weight = u.weightKg ?? 70, height = u.heightCm ?? 170, age = u.age ?? 30;
  const bmr = 10 * weight + 6.25 * height - 5 * age + (u.sex === 'FEMALE' ? -161 : 5);
  const tdee = bmr * ACTIVITY[u.activityLevel ?? 'LIGHT'];
  const goal = u.goal ?? 'GENERAL_FITNESS';
  let calories = tdee, proteinPerKg = 1.6, fatShare = 0.3;
  if (goal === 'FAT_LOSS') { calories = tdee * 0.8; proteinPerKg = 2.2; fatShare = 0.25; }
  else if (goal === 'MUSCLE_GAIN') { calories = tdee * 1.1; proteinPerKg = 2.0; fatShare = 0.25; }
  else if (goal === 'STRENGTH') { calories = tdee * 1.05; proteinPerKg = 1.8; fatShare = 0.28; }
  calories = Math.max(calories, u.sex === 'FEMALE' ? 1200 : 1500);
  const proteinWeight = goal === 'FAT_LOSS' && u.targetWeightKg != null ? Math.max(u.targetWeightKg, weight * 0.85) : weight;
  const protein = Math.round(proteinWeight * proteinPerKg);
  const fat = Math.round((calories * fatShare) / 9);
  const carbs = Math.max(50, Math.round((calories - protein * 4 - fat * 9) / 4));
  return {
    calories: Math.round(calories / 10) * 10, proteinG: protein, carbsG: carbs, fatG: fat,
    fiberG: Math.round((calories / 1000) * 14), waterMl: Math.round(weight * 35),
  };
}

const foodDto = (f: typeof db.foods[number]): FoodEntry => ({
  id: f.id, date: f.date, meal: f.meal, name: f.name, portion: f.portion, calories: r1(f.calories), proteinG: r1(f.proteinG),
  carbsG: r1(f.carbsG), fatG: r1(f.fatG), fiberG: r1(f.fiberG), source: f.source, confidence: f.confidence,
});

function totals(list: typeof db.foods): MacroTotals {
  const sum = (k: 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG') => r1(list.reduce((a, f) => a + f[k], 0));
  return { calories: sum('calories'), proteinG: sum('proteinG'), carbsG: sum('carbsG'), fatG: sum('fatG'), fiberG: sum('fiberG') };
}

function gap(key: string, label: string, consumed: number, target: number, progress: number, suggestion: string): NutrientGap {
  const pct = target <= 0 ? 0 : Math.round((consumed / target) * 100);
  const expected = target * progress;
  const status: NutrientGap['status'] = consumed > target * 1.1 ? 'OVER' : consumed >= target * 0.9 ? 'ON_TRACK' : consumed < expected * 0.7 ? 'LOW' : 'OK';
  const unit = key === 'calories' ? ' kcal' : ' g';
  const hint = status === 'LOW' ? `Need ${Math.round(target - consumed)}${unit} more. Try: ${suggestion}`
    : status === 'OVER' ? (key === 'calories' ? 'Over target today. A longer walk helps balance it out.' : 'Above target today.')
      : status === 'ON_TRACK' ? 'Target reached. Nice.' : `${Math.round(target - consumed)}${unit} left for today.`;
  return { nutrient: key, label, consumed: r1(consumed), target: r1(target), percent: pct, status, suggestion: hint };
}

/** a YYYY-MM-DD date that is real and not in the future (`what` names it in the error) */
function pastDate(v: unknown, what: string): string {
  const date = v == null || v === '' ? isoDate() : v;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || isoDate(dayStart(date)) !== date) throw badRequest('Date must be YYYY-MM-DD');
  if (date > isoDate()) throw badRequest(`${what} can't be logged for a future day`);
  return date;
}

/**
 * Calories added to a day's food budget for being active: half of what workouts, counted steps and logged activities
 * burned. Half, because every burn figure is an estimate and eating all of it back tends to undo a deficit.
 */
export function dayBonus(date: string): number {
  const workoutKcal = db.sessions.reduce((a, s) => (localDateOf(s.startedAt) === date ? a + (s.caloriesBurned ?? 0) : a), 0);
  return bonusOf(workoutKcal, stepsDay(date).calories, activityKcalOn(date));
}
const bonusOf = (workoutKcal: number, stepsKcal: number, activityKcal: number) => Math.round((workoutKcal + stepsKcal + activityKcal) * 0.5);

export function nutritionDay(date: string, extraBurned: number = dayBonus(date)): DayNutrition {
  const u = user();
  const t = targets(u);
  const list = db.foods.filter((f) => f.date === date).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const c = totals(list);
  let progress = 1;
  if (date === isoDate()) {
    const now = new Date();
    const h = now.getHours() + now.getMinutes() / 60;
    progress = Math.min(1, Math.max(0.15, (h - 7) / 14));
  }
  const gaps = [
    gap('protein', 'Protein', c.proteinG, t.proteinG, progress, 'Paneer 100 g (18 g), chicken breast 100 g (31 g), 3 eggs (18 g), curd/Greek yogurt 200 g (10–20 g), whey scoop (24 g), soya chunks 50 g (26 g)'),
    gap('fiber', 'Fibre', c.fiberG, t.fiberG, progress, 'Rolled oats, rajma/chana/dal, guava or apple with skin, salad with cucumber & carrot, chia seeds'),
    gap('carbs', 'Carbs', c.carbsG, t.carbsG, progress, 'Rice, roti, oats, banana, sweet potato. Time them around your workout'),
    gap('fat', 'Fat', c.fatG, t.fatG, progress, 'A handful of almonds/peanuts, 1 tsp ghee or olive oil, eggs, avocado'),
    gap('calories', 'Calories', c.calories, t.calories + extraBurned, progress, 'Balanced meal: protein + whole-grain carb + vegetables'),
  ];
  return {
    date, targets: t, consumed: c,
    remaining: {
      calories: r1(t.calories + extraBurned - c.calories), proteinG: r1(t.proteinG - c.proteinG), carbsG: r1(t.carbsG - c.carbsG),
      fatG: r1(t.fatG - c.fatG), fiberG: r1(t.fiberG - c.fiberG),
    },
    caloriesBurnedEstimate: extraBurned, gaps, entries: list.map(foodDto), waterMl: db.water[date] ?? 0,
  };
}

export async function addFoods(reqs: FoodEntryInput[]): Promise<FoodEntry[]> {
  user();
  if (!Array.isArray(reqs) || !reqs.length) throw badRequest('Nothing to add');
  for (const r of reqs) {
    if (!r.name?.trim()) throw badRequest('Food name is required');
    if ([r.calories, r.proteinG, r.carbsG, r.fatG, r.fiberG].some((v) => !(Number(v) >= 0))) throw badRequest("Nutrition values can't be negative");
    // a typo like 99999 kcal would wreck every total and chart
    if (Number(r.calories) > 10000 || [r.proteinG, r.carbsG, r.fatG, r.fiberG].some((v) => Number(v) > 2000)) {
      throw badRequest('Those numbers look too high for one food');
    }
  }
  const now = new Date().toISOString();
  const added = reqs.map((r) => {
    const f = {
      id: nextId(), date: r.date ?? isoDate(), meal: r.meal ?? 'SNACK', name: r.name.trim(), portion: r.portion || undefined,
      calories: Number(r.calories), proteinG: Number(r.proteinG), carbsG: Number(r.carbsG), fatG: Number(r.fatG),
      fiberG: Number(r.fiberG), source: r.source ?? 'MANUAL', confidence: r.confidence, createdAt: now,
    };
    db.foods.push(f);
    return f;
  });
  await save('foods');
  return added.map(foodDto);
}

export async function deleteFood(id: number): Promise<void> {
  if (!db.foods.some((f) => f.id === Number(id))) throw notFound('Food entry');
  db.foods = db.foods.filter((f) => f.id !== Number(id));
  await save('foods');
}

export function nutritionWeek(): DayCalories[] {
  const t = targets(user());
  const today = isoDate();
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - 6);
    const m = totals(db.foods.filter((f) => f.date === d));
    return { date: d, calories: m.calories, proteinG: m.proteinG, targetCalories: t.calories, targetProteinG: t.proteinG };
  });
}

/* ------------------------------------------------------------ water ------------------------------------------------------------ */

export function waterDay(date?: string): WaterDay {
  const d = pastDate(date, 'Water');
  return { date: d, ml: db.water[d] ?? 0, goalMl: targets(user()).waterMl };
}

/** add (or, with a negative amount, take back) water for a day; the day's total stays between 0 and 10 litres */
export async function addWater(r: { date?: string; ml: number }): Promise<WaterDay> {
  user();
  const date = pastDate(r?.date, 'Water');
  const ml = Number(r?.ml);
  if (!Number.isFinite(ml) || ml === 0 || Math.abs(ml) > 5000) throw badRequest('Water must be between -5000 and 5000 ml');
  const next = Math.round(Math.min(10000, Math.max(0, (db.water[date] ?? 0) + ml)));
  if (next > 0) db.water[date] = next;
  else delete db.water[date];
  await save('water');
  return waterDay(date);
}

/* ------------------------------------------------------------ other activities ------------------------------------------------------------ */

export const activityKinds = (): ActivityKind[] => ACTIVITIES.map((a) => ({ key: a.key, name: a.name, group: a.group, met: a.met }));

const activityKcalOn = (date: string) => db.activities.reduce((a, x) => (x.date === date ? a + x.kcal : a), 0);

export function activitiesDay(date?: string): ActivityDay {
  const d = pastDate(date, 'Activity');
  const entries: ActivityEntry[] = db.activities
    .filter((a) => a.date === d)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((a) => ({ id: a.id, date: a.date, kind: a.kind, name: ACTIVITY_BY_KEY.get(a.kind)?.name ?? a.kind, minutes: a.minutes, kcal: a.kcal }));
  const totalKcal = entries.reduce((a, e) => a + e.kcal, 0);
  return { date: d, entries, totalKcal, bonusKcal: Math.round(totalKcal * 0.5) };
}

/** log time spent on an activity; the calories are worked out now, from its MET value and today's body weight */
export async function logActivity(r: { date?: string; kind: string; minutes: number }): Promise<ActivityDay> {
  const u = user();
  const date = pastDate(r?.date, 'Activity');
  const def = typeof r?.kind === 'string' ? ACTIVITY_BY_KEY.get(r.kind) : undefined;
  if (!def) throw badRequest('Unknown activity');
  const minutes = Number(r?.minutes);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) throw badRequest('Minutes must be between 1 and 600');
  db.activities.push({
    id: nextId(), date, kind: def.key, minutes, kcal: activityKcal(def.met, u.weightKg ?? 70, minutes), createdAt: new Date().toISOString(),
  });
  await save('activities');
  return activitiesDay(date);
}

export async function deleteActivity(id: number): Promise<void> {
  if (!db.activities.some((a) => a.id === Number(id))) throw notFound('Activity');
  db.activities = db.activities.filter((a) => a.id !== Number(id));
  await save('activities');
}

/* ------------------------------------------------------------ food diary trend ------------------------------------------------------------ */

/** every day from `from` to `to` (both YYYY-MM-DD, at most 92 days, nothing after today): eaten, drunk and the budget */
export function nutritionTrend(from: string, to: string): NutritionTrend {
  const t = targets(user());
  const ok = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && isoDate(dayStart(d)) === d;
  if (!ok(from) || !ok(to)) throw badRequest('Date must be YYYY-MM-DD');
  const today = isoDate();
  const end = to > today ? today : to;
  if (from > end) return { targets: t, days: [] };
  if (dayStart(end).getTime() - dayStart(from).getTime() > 92 * DAY) throw badRequest('Ask for 92 days or fewer');
  // one pass over each log, not one per day
  const inRange = (d: string) => d >= from && d <= end;
  const byDay = new Map<string, typeof db.foods>();
  for (const f of db.foods) {
    if (!inRange(f.date)) continue;
    const list = byDay.get(f.date);
    if (list) list.push(f); else byDay.set(f.date, [f]);
  }
  const add = (m: Map<string, number>, d: string, v: number) => m.set(d, (m.get(d) ?? 0) + v);
  const workoutKcal = new Map<string, number>(), actKcal = new Map<string, number>();
  for (const s of db.sessions) { const d = localDateOf(s.startedAt); if (inRange(d)) add(workoutKcal, d, s.caloriesBurned ?? 0); }
  for (const a of db.activities) if (inRange(a.date)) add(actKcal, a.date, a.kcal);
  const out: NutritionTrendDay[] = [];
  for (let d = from; d <= end; d = addDays(d, 1)) {
    const list = byDay.get(d) ?? [];
    const m = totals(list);
    const bonus = bonusOf(workoutKcal.get(d) ?? 0, stepsDay(d).calories, actKcal.get(d) ?? 0);
    out.push({
      date: d, calories: m.calories, proteinG: m.proteinG, carbsG: m.carbsG, fatG: m.fatG, fiberG: m.fiberG,
      waterMl: db.water[d] ?? 0, budget: t.calories + bonus, logged: list.length > 0,
    });
  }
  return { targets: t, days: out };
}

const foodItem = (f: FoodDef): FoodItem => ({
  id: f.id, name: f.name, portion: f.portion, calories: f.calories, proteinG: f.proteinG, carbsG: f.carbsG, fatG: f.fatG,
  fiberG: f.fiberG, group: f.group,
});
const FOOD_BY_NAME = new Map(FOODS.map((f) => [f.name.toLowerCase(), f]));
const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Food list search. Every word typed must match the name or one of its regional names/spellings (so "paneer
 * masala", "thayir sadam" and "golgappa" all work). Names starting with the search come first, then whole-word
 * matches, then matches only through another name. An empty search lists common foods for the time of day.
 */
export function searchFoods(q?: string, meal?: Meal): FoodItem[] {
  const words = fold(q ?? '').split(' ').filter(Boolean);
  if (!words.length) {
    const names = POPULAR[meal ?? mealNow()];
    const first = names.map((n) => FOOD_BY_NAME.get(n.toLowerCase())).filter((f): f is FoodDef => !!f);
    return [...first, ...FOODS.filter((f) => !first.includes(f))].slice(0, 60).map(foodItem);
  }
  const scored = FOODS.map((f) => {
    const name = fold(f.name);
    const all = `${name} ${fold(f.aliases ?? '')}`;
    if (!words.every((w) => all.includes(w))) return null;
    const phrase = words.join(' ');
    let score = 0;
    if (name.startsWith(phrase)) score += 6;
    else if (name.includes(phrase)) score += 4;
    score += words.filter((w) => new RegExp(`\\b${w}`).test(name)).length * 2;
    score += words.filter((w) => name.includes(w)).length;
    return { f, score };
  }).filter((x): x is { f: FoodDef; score: number } => !!x);
  return scored.sort((a, b) => b.score - a.score || a.f.name.length - b.f.name.length).slice(0, 50).map((x) => foodItem(x.f));
}

const DIRECT = new Map(Object.entries(FOOD_FOR_LABEL).map(([l, f]) => [labelKey(l), f]));
/** how much a look-alike dish counts toward its food, compared with an exact match */
const LOOK_WEIGHT = 0.85;
/** how strongly the user's own corrections steer later scans */
const LEARN_WEIGHT = 3;
/** the Indian model's share of the answer when it is sure (it is far more accurate on the dishes it knows) */
const INDIAN_WEIGHT = 0.65;
/** how much a stand-in answer (see INDIAN_STAND_IN) keeps when the world model sees nothing of it itself */
const STAND_IN_PRIOR = 0.15;

/**
 * The scanner's guesses turned into FitForge foods, most likely first. Two models speak:
 *  - the Indian food model (labels starting "in:"): 80 Indian dishes, accurate on them;
 *  - the world food model: ~2,000 dishes. Every dish it considered adds its score to the food it is logged as
 *    (exact matches fully, look-alikes slightly less), so five weak "curry-like" guesses add up to one Chicken curry.
 * Foods the user picked before for a dish count strongly in both. The Indian model's say grows with how sure it is,
 * so a burger (which it has never seen and is unsure about) is left to the world model. Each score is the food's
 * share, 0..1. Dishes with no food on the list follow, so the screen can say what it looked like.
 */
export function matchScan(req: { guesses?: { label: string; score: number }[] }): ScanGuess[] {
  const guesses = (Array.isArray(req.guesses) ? req.guesses : [])
    .slice(0, 80)
    .map((g) => ({ label: String(g?.label ?? ''), score: Math.max(0, Math.min(1, Number(g?.score) || 0)) }))
    .filter((g) => g.label);
  const indian = guesses.filter((g) => g.label.startsWith(INDIAN_PREFIX));
  const world = guesses.filter((g) => !g.label.startsWith(INDIAN_PREFIX));

  type Pool = Map<string, { score: number; label: string; best: number }>;
  const unknown: ScanGuess[] = [];
  const pool = (list: typeof guesses, total: number, foodOf: (k: string, label: string) => [string, number] | undefined): Pool => {
    const foods: Pool = new Map();
    const add = (name: string, score: number, label: string) => {
      const def = FOOD_BY_NAME.get(name.toLowerCase());
      if (!def || score <= 0) return false;
      const cur = foods.get(def.name) ?? { score: 0, label, best: 0 };
      cur.score += score / total;
      if (score > cur.best) { cur.best = score; cur.label = label; }
      foods.set(def.name, cur);
      return true;
    };
    for (const g of list) {
      const k = labelKey(g.label);
      let known = false;
      const learned = db.scanLearn?.[k];
      if (learned) {
        const n = Object.values(learned).reduce((a, c) => a + c, 0);
        for (const [name, c] of Object.entries(learned)) known = add(name, g.score * LEARN_WEIGHT * (c / (n + 1)), g.label) || known;
      }
      const hit = foodOf(k, g.label);
      if (hit) known = add(hit[0], g.score * hit[1], g.label) || known;
      if (!known && list === world) unknown.push({ label: g.label, score: g.score / total });
    }
    return foods;
  };

  const worldTotal = world.reduce((a, g) => a + g.score, 0) || 1;
  const worldFoods = pool(world, worldTotal, (k, label) => {
    const direct = DIRECT.get(k) ?? (FOOD_BY_NAME.has(label.toLowerCase()) ? label : undefined);
    if (direct) return [direct, 1];
    if (LOOKS_LIKE[k]) return [LOOKS_LIKE[k], LOOK_WEIGHT];
    return undefined;
  });
  const indianFoods = pool(indian, 1, (_k, label) => {
    const name = INDIAN_FOOD[label.slice(INDIAN_PREFIX.length)];
    return name ? [name, 1] : undefined;
  });

  // the Indian model's stand-in answers (fries read as banana chips): share its vote by what the world model sees
  for (const [food, alts] of Object.entries(INDIAN_STAND_IN)) {
    const v = indianFoods.get(food);
    if (!v) continue;
    const seen = alts.map((a) => [a, worldFoods.get(a)?.score ?? 0] as const).filter(([, s]) => s > 0);
    if (!seen.length) continue;
    const keep = STAND_IN_PRIOR + (worldFoods.get(food)?.score ?? 0);
    const total = keep + seen.reduce((a, [, s]) => a + s, 0);
    const vote = v.score;
    v.score = (vote * keep) / total;
    for (const [alt, s] of seen) {
      const cur = indianFoods.get(alt) ?? { score: 0, label: v.label, best: 0 };
      cur.score += (vote * s) / total;
      cur.best = Math.max(cur.best, cur.score);
      indianFoods.set(alt, cur);
    }
  }

  // how much the Indian model counts: fully once it is at least 50% sure of one dish, nothing when it isn't there
  const sure = Math.max(0, ...indian.map((g) => g.score));
  const wIndian = world.length ? INDIAN_WEIGHT * Math.min(1, sure / 0.5) : indian.length ? 1 : 0;
  const wWorld = 1 - wIndian;
  const all = new Map<string, { score: number; label: string; best: number }>();
  for (const [pool2, wt] of [[worldFoods, wWorld], [indianFoods, wIndian]] as const) {
    for (const [name, v] of pool2) {
      const cur = all.get(name) ?? { score: 0, label: v.label, best: 0 };
      cur.score += v.score * wt;
      if (v.score * wt > cur.best) { cur.best = v.score * wt; cur.label = v.label; }
      all.set(name, cur);
    }
  }
  const matched: ScanGuess[] = [...all.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .map(([name, v]) => ({ label: v.label, score: Math.min(1, v.score), food: foodItem(FOOD_BY_NAME.get(name.toLowerCase())!) }));
  return [...matched.slice(0, 8), ...unknown.map((u) => ({ ...u, score: u.score * wWorld })).slice(0, 3)];
}

/**
 * Learn from what the user actually logged after a scan: the dishes the model saw most are linked to that food on
 * this phone, so the next photo of the same meal comes out right. The top dish counts most.
 */
export async function learnScan(req: { labels?: string[]; food?: string }): Promise<{ ok: true }> {
  const def = FOOD_BY_NAME.get(String(req.food ?? '').toLowerCase());
  const raw = (Array.isArray(req.labels) ? req.labels : []).map((l) => String(l ?? '')).filter(Boolean);
  if (!def || !raw.length) throw badRequest('A food and the scanned dishes are needed');
  // each model's top dish counts fully, its next two less
  const rank = { indian: 0, world: 0 };
  const learn = (db.scanLearn ??= {});
  for (const l of raw) {
    const src = l.startsWith(INDIAN_PREFIX) ? 'indian' : 'world';
    const w = [1, 0.5, 0.25][rank[src]++];
    const k = labelKey(l);
    if (!w || !k) continue;
    const row = (learn[k] ??= {});
    row[def.name] = Math.min(20, (row[def.name] ?? 0) + w);
  }
  // keep it small: the dishes picked most recently and most often stay
  const keys = Object.keys(learn);
  if (keys.length > 400) keys.slice(0, keys.length - 400).forEach((k) => delete learn[k]);
  await save('scanLearn');
  return { ok: true };
}

function mealNow(): Meal {
  const h = new Date().getHours();
  return h < 11 ? 'BREAKFAST' : h < 16 ? 'LUNCH' : h < 19 ? 'SNACK' : 'DINNER';
}

/**
 * Quick picks for a meal: the foods the user logs most at that meal (last 60 days; foods typed in by hand too, with
 * the amounts they logged), then common dishes for that meal not already listed.
 */
export function foodSuggestions(meal?: Meal): FoodSuggestions {
  const m = meal ?? mealNow();
  const since = isoDate(new Date(Date.now() - 60 * DAY));
  const counts = new Map<string, { n: number; last: FoodRec }>();
  for (const f of db.foods) {
    if (f.date < since) continue;
    const key = f.name.toLowerCase();
    const c = counts.get(key) ?? { n: 0, last: f };
    // the same meal counts double, so lunch shows lunch habits first
    c.n += f.meal === m ? 2 : 0.5;
    if (f.createdAt >= c.last.createdAt) c.last = f;
    counts.set(key, c);
  }
  const usual = [...counts.entries()]
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 10)
    .map(([key, { last }], i) => {
      const def = FOOD_BY_NAME.get(key);
      if (def) return foodItem(def);
      return {
        id: -(i + 1), name: last.name, portion: last.portion ?? '1 serving', calories: last.calories, proteinG: last.proteinG,
        carbsG: last.carbsG, fatG: last.fatG, fiberG: last.fiberG,
      };
    });
  const taken = new Set(usual.map((u) => u.name.toLowerCase()));
  const common = POPULAR[m]
    .map((n) => FOOD_BY_NAME.get(n.toLowerCase()))
    .filter((f): f is FoodDef => !!f && !taken.has(f.name.toLowerCase()))
    .map(foodItem);
  return { usual, common };
}

/* ------------------------------------------------------------ steps ------------------------------------------------------------ */

function stepsDto(date: string, steps: number): Steps {
  const u = user();
  const km = (steps * (u.heightCm ?? 170) * 0.415) / 100_000;
  return { date, steps, goal: u.stepGoal ?? 8000, distanceKm: r1(km), calories: Math.round(km * (u.weightKg ?? 70) * 0.57) };
}

export const stepsDay = (date: string) => stepsDto(date, db.steps[date]?.steps ?? 0);

export async function recordSteps(r: { date?: string; steps: number; source?: string }): Promise<Steps> {
  user();
  range(r?.steps, 0, 200000, 'Steps');
  if (r?.steps == null) throw badRequest('Steps are required');
  const date = r.date ?? isoDate();
  const manual = (r.source ?? '').toUpperCase() === 'MANUAL';
  const prev = db.steps[date]?.steps ?? 0;
  db.steps[date] = { steps: manual ? Number(r.steps) : Math.max(prev, Number(r.steps)), source: manual ? 'MANUAL' : 'DEVICE' };
  await save('steps');
  return stepsDay(date);
}

export function stepsRange(days: number): Steps[] {
  const n = Math.max(1, Math.min(days || 7, 90));
  const today = isoDate();
  return Array.from({ length: n }, (_, i) => stepsDay(addDays(today, i - n + 1)));
}

/* ------------------------------------------------------------ dashboard ------------------------------------------------------------ */

export function dashboard(): Dashboard {
  const u = user();
  const today = isoDate();
  const st = stepsDay(today);
  const todays = workoutsOn(today);
  const day = nutritionDay(today, dayBonus(today));
  const stats = workoutStats();
  const weeklyTargetN = u.trainingDaysPerWeek ?? 4;
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = (u.name ?? '').split(' ')[0];

  const insights: string[] = [];
  const protein = day.gaps.find((g) => g.nutrient === 'protein' && g.status === 'LOW');
  if (protein) insights.push(`Protein is behind: ${Math.round(protein.consumed)} of ${Math.round(protein.target)} g. Add a protein-rich snack.`);
  if (h >= 16 && st.steps < st.goal * 0.6) insights.push(`${st.goal - st.steps} steps to go. A 20-minute walk is about 2,000 steps.`);
  if (st.steps >= st.goal) insights.push(`Step goal smashed: ${st.steps} steps today.`);
  if (todays.length) insights.push('Workout done today. Prioritise protein and 7–9 hours of sleep for recovery.');
  else if (stats.workoutsThisWeek < weeklyTargetN) insights.push(`${weeklyTargetN - stats.workoutsThisWeek} more workout(s) to hit your weekly target of ${weeklyTargetN}.`);
  if (u.goal === 'FAT_LOSS' && day.consumed.calories > day.targets.calories + day.caloriesBurnedEstimate) insights.push('Over your calorie budget today. Lighter dinner, or an extra walk evens it out.');
  if (stats.totalWorkouts === 0) insights.push('Pick a program in Train to get a guided plan, or tap Start on today\'s suggestion.');

  return {
    greeting: first ? `${part}, ${first}` : part, date: today, nutrition: day, steps: st, todaysWorkouts: todays,
    nextWorkout: nextWorkout(), recovery: recovery(), streakDays: stats.currentStreakDays,
    workoutsThisWeek: stats.workoutsThisWeek, weeklyWorkoutTarget: weeklyTargetN, insights,
  };
}
