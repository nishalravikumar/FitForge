/**
 * Quest system: daily quests with XP rewards, levels and ranks, four stats, penalty quests for missed training days,
 * and the avatar that evolves as you train. Everything is computed on the device from the logged workouts.
 *
 * - Training days follow "training days per week" from the profile (e.g. 3 = Mon/Wed/Fri).
 * - Main quest: on a training day, do your workout; on a rest day, a recovery task.
 * - Side quests: three small daily tasks scaled to your level; some tick themselves (steps, meals, routines).
 * - A training day that passes with no workout adds a Penalty Quest: a short bodyweight circuit. While a penalty is
 *   outstanding, workout XP is reduced by 25%. Clearing it restores full XP and gives a bonus.
 * - Avatar: the male or female demo body you pick; its evolution ring fills as XP grows and each muscle group's
 *   development rises as you log sets for it.
 */
import { db, save, type GameRec } from './store';
import { EXERCISES, EXERCISE_BY_ID } from './catalog/exercises';
import { badRequest } from '../api/errors';
import * as S from './services';
import type { ActivePlan, AvatarLook, GameState, PlannedExercise, Quest, Rewards, StatKey, WorkoutSummary } from '../api/types';

const CARDIO = new Set(['RUN', 'JUMP_ROPE', 'BURPEE', 'MOUNTAIN_CLIMBER', 'JUMPING_JACK', 'HIGH_KNEES', 'CYCLING', 'ROWING', 'WALK', 'JUMP_SQUAT', 'THRUSTER']);
const PLYO = new Set(['BURPEE', 'JUMP_SQUAT', 'JUMP_ROPE', 'JUMPING_JACK', 'HIGH_KNEES', 'MOUNTAIN_CLIMBER', 'RUN']);
/** sets per muscle group for the avatar's muscle to look fully developed */
const FULL_GROWTH_SETS = 240;
/** XP for the avatar's evolution ring to fill */
const FULL_EVOLUTION_XP = 9000;

/* ------------------------------------------------------------ helpers ------------------------------------------------------------ */

const today = () => S.isoDate();
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return S.isoDate(d);
};
const weekday = (date: string) => new Date(`${date}T12:00:00`).getDay(); // 0 = Sunday

const TRAINING_DAYS: Record<number, number[]> = {
  1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6],
};
export function isTrainingDay(date: string): boolean {
  const n = Math.min(7, Math.max(1, db.user?.trainingDaysPerWeek ?? 3));
  return TRAINING_DAYS[n].includes(weekday(date));
}

/** the demo body matching the profile, until the user picks one */
function defaultAvatar() {
  return { sex: db.user?.sex === 'FEMALE' ? 'FEMALE' : 'MALE' };
}

function game(): GameRec {
  if (!db.game) {
    db.game = {
      startDate: today(), xp: 0, stats: { STR: 1, END: 1, AGI: 1, VIT: 1 }, muscleSets: {}, avatar: defaultAvatar(),
      rewarded: {}, routines: {}, penalties: [], questStreak: 0,
    };
  }
  db.game.avatar ??= defaultAvatar();
  return db.game;
}

/** XP needed to go from level n to n+1 */
const xpStep = (n: number) => 100 + (n - 1) * 30;
export function levelOf(xp: number) {
  let level = 1, rest = xp;
  while (rest >= xpStep(level)) { rest -= xpStep(level); level++; }
  return { level, into: rest, need: xpStep(level) };
}
export function rankOf(level: number) {
  if (level >= 50) return 'S';
  if (level >= 35) return 'A';
  if (level >= 20) return 'B';
  if (level >= 10) return 'C';
  if (level >= 5) return 'D';
  return 'E';
}
const TITLES: Record<string, string> = {
  E: 'Novice Lifter', D: 'Iron Initiate', C: 'Steel Disciple', B: 'Elite Athlete', A: 'Peak Performer', S: 'Apex Champion',
};

const sessionsOn = (date: string) => db.sessions.filter((s) => S.isoDate(new Date(s.startedAt)) === date);
const level = () => levelOf(game().xp).level;
const beginner = () => (db.user?.experience ?? 'BEGINNER') === 'BEGINNER';
/** side-quest size grows slowly with level */
const scale = (base: number) => {
  const n = base * (beginner() ? 1 : 1.5) * (1 + Math.min(level(), 60) * 0.04);
  return n >= 20 ? Math.round(n / 5) * 5 : Math.round(n);
};

/* ------------------------------------------------------------ avatar ------------------------------------------------------------ */

export function avatarLook(): AvatarLook {
  const g = game();
  const a = g.avatar!;
  const growth: Record<string, number> = {};
  Object.entries(g.muscleSets).forEach(([m, n]) => { growth[m] = Math.min(1, n / FULL_GROWTH_SETS); });
  return {
    sex: a.sex === 'FEMALE' ? 'FEMALE' : 'MALE',
    evolution: Math.min(1, Math.max(0, g.xp / FULL_EVOLUTION_XP)),
    growth,
  };
}

/** the avatar is one of the two demo bodies; anything else is refused and changes nothing */
export async function setAvatar(body: any) {
  const g = game();
  if (body?.sex !== 'MALE' && body?.sex !== 'FEMALE') throw badRequest('Choose the male or female body');
  g.avatar = { sex: body.sex }; // also drops fields older versions kept here
  await save('game');
  return avatarLook();
}

/* ------------------------------------------------------------ penalties ------------------------------------------------------------ */

/** Look at every finished day since the last check and add a penalty for each missed training day. */
function evaluateMissedDays(): boolean {
  const g = game();
  const yesterday = addDays(today(), -1);
  let d = g.evaluatedThrough ? addDays(g.evaluatedThrough, 1) : g.startDate;
  if (d < g.startDate) d = g.startDate;
  let changed = false;
  let guard = 0;
  while (d <= yesterday && guard++ < 60) {
    if (isTrainingDay(d) && sessionsOn(d).length === 0 && !g.penalties.some((p) => p.date === d)) {
      const name = new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
      g.penalties.push({ id: `pen-${d}`, date: d, reason: `Missed training on ${name}` });
      changed = true;
    }
    d = addDays(d, 1);
  }
  if (g.evaluatedThrough !== yesterday && yesterday >= g.startDate) {
    g.evaluatedThrough = yesterday;
    changed = true;
  }
  // at most 3 outstanding: old debts expire rather than piling up forever
  if (g.penalties.length > 3) {
    g.penalties = g.penalties.slice(-3);
    changed = true;
  }
  return changed;
}

const findEx = (slug: string) => EXERCISES.find((e) => e.slug === slug);

/** The penalty circuit: short, bodyweight-only, scaled to experience. */
export function penaltyPlan(): ActivePlan {
  const rounds = 3; // like every workout: 3 sets of each
  const pick: [string, number | null, number | null][] = [
    ['burpee', beginner() ? 6 : 10, null],
    ['bodyweight-squat', beginner() ? 15 : 25, null],
    [beginner() ? 'knee-push-up' : 'push-up', beginner() ? 8 : 15, null],
    ['mountain-climber', null, 30],
    ['plank', null, beginner() ? 30 : 45],
  ];
  const exercises: PlannedExercise[] = pick
    .map(([slug, reps, sec]) => {
      const e = findEx(slug);
      if (!e) return null;
      return {
        exerciseId: e.id, name: e.name, pattern: e.pattern, equipment: e.equipment, primaryMuscles: e.primary, timed: e.timed,
        sets: rounds, repsMin: reps ?? undefined, repsMax: reps ?? undefined, durationSec: e.timed ? sec ?? 30 : undefined, restSec: 30,
      } as PlannedExercise;
    })
    .filter((x): x is PlannedExercise => !!x);
  return { name: 'Penalty Quest', exercises, kind: 'PENALTY' };
}

/* ------------------------------------------------------------ quests ------------------------------------------------------------ */

function sideQuestPool(date: string): Quest[] {
  const g = game();
  const stepsGoal = db.user?.stepGoal ?? 8000;
  const steps = db.steps[date]?.steps ?? 0;
  const meals = db.foods.filter((f) => f.date === date).length;
  const routines = g.routines[date] ?? [];
  const pushups = scale(beginner() ? 8 : 10);
  return [
    { id: 'pushups', kind: 'SIDE', title: `${pushups} push-ups`, detail: beginner() ? 'Knee push-ups count. Split into mini-sets if needed.' : 'Any time today, split however you like.', xp: 25, done: false, action: 'CHECK', target: pushups, unit: 'reps' },
    { id: 'squats', kind: 'SIDE', title: `${scale(15)} bodyweight squats`, detail: 'Full depth, controlled.', xp: 25, done: false, action: 'CHECK', target: scale(15), unit: 'reps' },
    { id: 'plank', kind: 'SIDE', title: `Plank for ${scale(30)} s`, detail: 'One hold or several, it adds up.', xp: 25, done: false, action: 'CHECK', target: scale(30), unit: 's' },
    { id: 'steps', kind: 'SIDE', title: `Walk ${stepsGoal.toLocaleString()} steps`, detail: `${steps.toLocaleString()} so far today. Ticks itself when you reach it.`, xp: 30, done: steps >= stepsGoal },
    { id: 'meals', kind: 'SIDE', title: 'Log 2 meals', detail: `${meals} logged today. Ticks itself.`, xp: 20, done: meals >= 2 },
    { id: 'warmup', kind: 'SIDE', title: 'Finish a guided warm-up', detail: 'Any warm-up from a workout or the Warm-ups tab.', xp: 20, done: routines.includes('warmup'), action: 'WARMUP' },
    { id: 'cooldown', kind: 'SIDE', title: 'Finish a cool-down', detail: 'Stretch after training.', xp: 20, done: routines.includes('cooldown'), action: 'COOLDOWN' },
    { id: 'water', kind: 'SIDE', title: 'Drink 2 litres of water', detail: 'Tick it when done.', xp: 15, done: false, action: 'CHECK' },
  ];
}

/** Three side quests for the day, chosen the same way all day long. */
function sideQuests(date: string, training: boolean): Quest[] {
  const pool = sideQuestPool(date);
  const seed = date.split('-').reduce((a, x) => a * 31 + Number(x), 7);
  const fixed = training ? ['warmup', 'cooldown'] : ['steps'];
  const rest = pool.filter((q) => !fixed.includes(q.id));
  const chosen = [...fixed.map((id) => pool.find((q) => q.id === id)!)];
  let i = seed % rest.length;
  while (chosen.length < 3) {
    const q = rest[i % rest.length];
    if (!chosen.includes(q)) chosen.push(q);
    i += 3;
  }
  const done = game().rewarded[date] ?? [];
  return chosen.map((q) => ({ ...q, done: q.done || done.includes(q.id) }));
}

function mainQuest(date: string, training: boolean): Quest {
  const g = game();
  const sessions = sessionsOn(date);
  if (training) {
    let name = 'your workout';
    try { name = S.nextWorkout().name; } catch { /* no profile yet */ }
    const doneToday = sessions.some((s) => !s.notes?.startsWith('[PENALTY]'));
    return {
      id: 'main', kind: 'MAIN', title: doneToday ? `Training complete: ${sessions[0].name}` : `Complete today's training: ${name}`,
      detail: 'Log at least one workout today.', xp: 100, done: doneToday, action: 'WORKOUT',
    };
  }
  const routines = g.routines[date] ?? [];
  const steps = db.steps[date]?.steps ?? 0;
  const done = routines.length > 0 || steps >= (db.user?.stepGoal ?? 8000) || sessions.length > 0;
  return {
    id: 'main', kind: 'RECOVERY', title: 'Active recovery', detail: 'Rest day: finish any warm-up or stretch routine, or reach your step goal.',
    xp: 50, done, action: 'COOLDOWN',
  };
}

/** Credit XP for quests that completed themselves (steps, meals, routines, recovery) exactly once. */
function creditAutoQuests(date: string, quests: Quest[]): boolean {
  const g = game();
  const done = (g.rewarded[date] ??= []);
  let changed = false;
  for (const q of quests) {
    if (!q.done || done.includes(q.id)) continue;
    // the main training quest is paid by the workout itself (see onWorkout)
    if (q.id === 'main' && q.kind === 'MAIN') continue;
    if (q.action === 'CHECK') continue; // only when the user ticks it
    done.push(q.id);
    g.xp += q.xp;
    if (q.id === 'main') bumpStreak(date);
    changed = true;
  }
  return changed;
}

function bumpStreak(date: string) {
  const g = game();
  if (g.lastQuestDay === date) return;
  g.questStreak = g.lastQuestDay === addDays(date, -1) ? g.questStreak + 1 : 1;
  g.lastQuestDay = date;
}

export async function state(): Promise<GameState> {
  const g = game();
  const date = today();
  const training = isTrainingDay(date);
  let changed = evaluateMissedDays();
  const main = mainQuest(date, training);
  const side = sideQuests(date, training);
  changed = creditAutoQuests(date, [main, ...side]) || changed;
  if (changed) await save('game');

  const quests: Quest[] = [main, ...side];
  if (g.penalties.length) {
    quests.unshift({
      id: 'penalty', kind: 'PENALTY', title: `Penalty Quest${g.penalties.length > 1 ? ` (×${g.penalties.length})` : ''}`,
      detail: `${g.penalties[0].reason}. Clear the short circuit to remove it. Until then, workout XP is reduced by 25%.`,
      xp: 60, done: false, action: 'PENALTY_WORKOUT',
    });
  }
  const lv = levelOf(g.xp);
  const rank = rankOf(lv.level);
  return {
    level: lv.level, rank, title: TITLES[rank], xp: g.xp, xpIntoLevel: lv.into, xpForLevel: lv.need,
    stats: { ...g.stats }, trainingDay: training, quests, penalties: [...g.penalties],
    penaltyPlan: g.penalties.length ? penaltyPlan() : undefined, questStreak: g.questStreak, avatar: avatarLook(),
  };
}

export async function completeSideQuest(id: string) {
  const g = game();
  const date = today();
  const q = sideQuests(date, isTrainingDay(date)).find((x) => x.id === id);
  if (!q) throw badRequest('That quest is not active today');
  if (q.action !== 'CHECK') throw badRequest('This quest completes itself');
  const done = (g.rewarded[date] ??= []);
  if (!done.includes(id)) {
    done.push(id);
    g.xp += q.xp;
    await save('game');
  }
  return state();
}

export async function routineDone(kind: string) {
  if (kind !== 'warmup' && kind !== 'cooldown') throw badRequest('kind must be warmup or cooldown');
  const g = game();
  const date = today();
  const list = (g.routines[date] ??= []);
  let xp = 0;
  if (!list.includes(kind)) {
    list.push(kind);
    g.stats.VIT += 1;
    xp = 15;
    g.xp += xp;
  }
  await save('game');
  return { xp };
}

/* ------------------------------------------------------------ workout rewards ------------------------------------------------------------ */

export async function onWorkout(summary: WorkoutSummary, req: any): Promise<WorkoutSummary> {
  const g = game();
  const date = today();
  const session = db.sessions.find((s) => s.id === summary.id);
  if (!session) return summary;
  evaluateMissedDays();
  const before = levelOf(g.xp).level;
  const evoBefore = Math.min(1, g.xp / FULL_EVOLUTION_XP);
  const penalty = req?.kind === 'PENALTY';
  if (penalty) session.notes = `[PENALTY] ${session.notes ?? ''}`.trim();

  // stats from the kind of work done
  const gain: Partial<Record<StatKey, number>> = {};
  let str = 0, end = 0, agi = 0;
  const grew = new Map<string, number>();
  for (const s of session.sets.filter((x) => !x.warmup)) {
    const e = EXERCISE_BY_ID.get(s.exerciseId);
    if (!e) continue;
    if (CARDIO.has(e.pattern) || e.timed) end++;
    else if ((s.reps ?? 0) > 12) end++;
    else str++;
    if (PLYO.has(e.pattern)) agi++;
    e.primary.forEach((m) => { g.muscleSets[m] = (g.muscleSets[m] ?? 0) + 1; grew.set(m, (grew.get(m) ?? 0) + 1); });
    e.secondary.forEach((m) => { g.muscleSets[m] = (g.muscleSets[m] ?? 0) + 0.4; });
  }
  const pts = (n: number) => (n > 0 ? Math.max(1, Math.round(n / 4)) : 0);
  if (pts(str)) gain.STR = pts(str);
  if (pts(end)) gain.END = pts(end);
  if (pts(agi)) gain.AGI = pts(agi);
  gain.VIT = 1;
  (Object.keys(gain) as StatKey[]).forEach((k) => { g.stats[k] += gain[k]!; });

  // XP
  const sets = summary.setCount;
  let xp = 50 + sets * 6 + summary.personalRecords.length * 20 + (req?.warmedUp ? 15 : 0);
  const questsCompleted: string[] = [];
  const notesBefore: string[] = [];
  const done = (g.rewarded[date] ??= []);
  let penaltyCleared = false;
  if (penalty) {
    // the circuit has to be mostly done (60% of its sets) to count
    const need = Math.ceil(penaltyPlan().exercises.reduce((a, e) => a + e.sets, 0) * 0.6);
    if (g.penalties.length && sets >= need) {
      g.penalties.shift();
      penaltyCleared = true;
      xp += 60;
      questsCompleted.push(
        g.penalties.length
          ? `Penalty Quest cleared · ${g.penalties.length} still to clear (XP stays reduced until all are done)`
          : 'Penalty Quest cleared · full XP restored',
      );
    } else if (g.penalties.length) {
      notesBefore.push(`Penalty not cleared: finish at least ${need} sets of the circuit (you logged ${sets}).`);
    }
  } else {
    if (g.penalties.length) xp = Math.round(xp * 0.75);
    if (isTrainingDay(date) && !done.includes('main')) {
      done.push('main');
      xp += 100;
      questsCompleted.push("Daily Quest: today's training");
      bumpStreak(date);
    }
  }
  if (summary.personalRecords.length) questsCompleted.push(`${summary.personalRecords.length} new personal record${summary.personalRecords.length > 1 ? 's' : ''}`);
  g.xp += xp;
  await save('game', 'sessions');

  const after = levelOf(g.xp).level;
  const evoAfter = Math.min(1, g.xp / FULL_EVOLUTION_XP);
  const look = avatarLook();
  const top = [...grew.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => m);
  const notes: string[] = [...notesBefore];
  const names: Record<string, string> = {
    CHEST: 'chest', SHOULDERS: 'shoulders', BICEPS: 'biceps', TRICEPS: 'triceps', FOREARMS: 'forearms', ABS: 'abs', OBLIQUES: 'waist',
    LATS: 'lats (V-taper)', UPPER_BACK: 'upper back', LOWER_BACK: 'lower back', TRAPS: 'traps', QUADS: 'quads', HAMSTRINGS: 'hamstrings',
    GLUTES: 'glutes', CALVES: 'calves',
  };
  top.forEach((m) => {
    const p = (look.growth[m] ?? 0) * 100;
    const n = grew.get(m) ?? 0;
    notes.push(`${names[m] ?? m} ${p < 10 ? p.toFixed(1) : Math.round(p)}% developed (+${n} set${n === 1 ? '' : 's'})`);
  });
  notes.push(`Evolution ${Math.round(evoBefore * 100)}% → ${Math.round(evoAfter * 100)}%`);
  if (end > str) notes.push('Mostly conditioning work: your avatar gets leaner and builds endurance.');
  else notes.push('Strength work: your avatar builds muscle where you trained.');

  const rewards: Rewards = {
    xp, stats: gain, levelBefore: before, levelAfter: after, rankAfter: rankOf(after),
    evolutionBefore: evoBefore, evolutionAfter: evoAfter, grew: top, questsCompleted, penaltyCleared, notes,
  };
  return { ...summary, rewards };
}
