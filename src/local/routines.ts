/**
 * Guided warm-ups and cool-downs, built for the day's workout.
 *
 * Warm-up (~5 min): a gentle pulse raiser, dynamic mobility for the joints the workout loads, then one or two light
 * activation moves. Cool-down (~5 min): easy movement to bring the heart rate down, static stretches for the muscles
 * just trained (held, never bounced), and slow breathing. Every move has a 3D demo (pattern) and plain coaching cues.
 */
import { db } from './store';
import type { GuidedMove, GuidedRoutine } from '../api/types';

type Region = 'UPPER' | 'LOWER' | 'CORE';
type Stage = 'pulse' | 'mobility' | 'activation' | 'easy' | 'stretch' | 'breathe';

interface Move {
  slug: string; name: string; pattern: string; stage: Stage; sec: number; perSide?: boolean;
  /** muscles this move prepares (warm-up) or stretches (cool-down) */
  muscles: string[];
  cues: string[];
  /** too intense for a beginner's warm-up */
  notBeginner?: boolean;
}

const REGION: Record<string, Region> = {
  CHEST: 'UPPER', SHOULDERS: 'UPPER', TRICEPS: 'UPPER', BICEPS: 'UPPER', FOREARMS: 'UPPER', LATS: 'UPPER',
  UPPER_BACK: 'UPPER', TRAPS: 'UPPER', QUADS: 'LOWER', HAMSTRINGS: 'LOWER', GLUTES: 'LOWER', CALVES: 'LOWER',
  ADDUCTORS: 'LOWER', ABDUCTORS: 'LOWER', ABS: 'CORE', OBLIQUES: 'CORE', LOWER_BACK: 'CORE',
};

const MOVES: Move[] = [
  /* ---------- warm-up: pulse raisers ---------- */
  { slug: 'march', name: 'March in place', pattern: 'MARCH', stage: 'pulse', sec: 60, muscles: [],
    cues: ['Lift each knee to hip height', 'Swing the opposite arm', 'Breathe steadily, you should still be able to talk'] },
  { slug: 'jumping-jacks', name: 'Jumping jacks', pattern: 'JUMPING_JACK', stage: 'pulse', sec: 45, muscles: [], notBeginner: true,
    cues: ['Land softly on the balls of your feet', 'Arms all the way overhead', 'Keep a steady rhythm, not a sprint'] },
  { slug: 'high-knees', name: 'Easy high knees', pattern: 'HIGH_KNEES', stage: 'pulse', sec: 30, muscles: ['QUADS', 'GLUTES'], notBeginner: true,
    cues: ['Stay light and quick', 'Knees up toward hip height', 'Pump the arms'] },
  { slug: 'butt-kicks', name: 'Butt kicks', pattern: 'BUTT_KICK', stage: 'pulse', sec: 30, muscles: ['HAMSTRINGS', 'QUADS'], notBeginner: true,
    cues: ['Heels up toward your glutes', 'Stay tall, don\'t lean forward', 'Quick, light steps'] },

  /* ---------- warm-up: dynamic mobility ---------- */
  { slug: 'arm-circles', name: 'Arm circles', pattern: 'ARM_CIRCLES', stage: 'mobility', sec: 30,
    muscles: ['SHOULDERS', 'CHEST', 'UPPER_BACK', 'TRAPS'],
    cues: ['Straight arms, big slow circles', '15 s forward, then 15 s backward', 'Keep your ribs down, don\'t arch'] },
  { slug: 'arm-swings', name: 'Arm swings (open & hug)', pattern: 'ARM_SWING', stage: 'mobility', sec: 30,
    muscles: ['CHEST', 'SHOULDERS', 'UPPER_BACK', 'BICEPS'],
    cues: ['Swing the arms wide open, then hug yourself', 'Alternate which arm is on top', 'Feel the chest open up'] },
  { slug: 'torso-twist', name: 'Standing torso twists', pattern: 'TORSO_TWIST', stage: 'mobility', sec: 30,
    muscles: ['OBLIQUES', 'ABS', 'LOWER_BACK', 'UPPER_BACK', 'LATS'],
    cues: ['Feet planted, hips facing forward', 'Turn your chest side to side', 'Let the arms follow, stay relaxed'] },
  { slug: 'leg-swings', name: 'Leg swings', pattern: 'LEG_SWING', stage: 'mobility', sec: 30, perSide: true,
    muscles: ['HAMSTRINGS', 'GLUTES', 'QUADS'],
    cues: ['Hold a wall or rack for balance', 'Swing forward and back, letting the range grow', 'Keep the standing knee soft'] },
  { slug: 'hip-openers', name: 'Side leg swings', pattern: 'HIP_ABDUCTION', stage: 'mobility', sec: 30, perSide: true,
    muscles: ['GLUTES', 'ADDUCTORS', 'ABDUCTORS'],
    cues: ['Hold on for balance', 'Swing the leg out to the side and back across', 'Keep your torso upright'] },
  { slug: 'inchworm', name: 'Inchworm', pattern: 'INCHWORM', stage: 'mobility', sec: 40,
    muscles: ['HAMSTRINGS', 'SHOULDERS', 'ABS', 'CHEST'],
    cues: ['Fold forward and put your hands down (bend the knees if needed)', 'Walk the hands out to a plank', 'Walk them back and stand up tall'] },
  { slug: 'lunge-twist', name: 'Lunge with rotation', pattern: 'LUNGE_TWIST', stage: 'mobility', sec: 40, perSide: true,
    muscles: ['QUADS', 'GLUTES', 'OBLIQUES', 'HAMSTRINGS'],
    cues: ['Step into a lunge, front knee over the ankle', 'Rotate your chest toward the front leg', 'Come back up and switch sides'] },

  /* ---------- warm-up: activation ---------- */
  { slug: 'bw-squat', name: 'Bodyweight squats', pattern: 'SQUAT', stage: 'activation', sec: 40,
    muscles: ['QUADS', 'GLUTES', 'HAMSTRINGS'],
    cues: ['Feet shoulder-width, toes slightly out', 'Sit back and down, chest up', 'Slow and controlled, about 10 reps'] },
  { slug: 'glute-bridge', name: 'Glute bridges', pattern: 'GLUTE_BRIDGE', stage: 'activation', sec: 40,
    muscles: ['GLUTES', 'HAMSTRINGS', 'LOWER_BACK'],
    cues: ['Lie on your back, feet flat', 'Squeeze the glutes and lift the hips', 'Pause 1 s at the top, about 12 reps'] },
  { slug: 'wall-pushup', name: 'Wall / incline push-ups', pattern: 'WALL_PUSHUP', stage: 'activation', sec: 40,
    muscles: ['CHEST', 'TRICEPS', 'SHOULDERS'],
    cues: ['Hands on a wall or bench, body in a straight line', 'Lower the chest under control', 'Easy reps, just waking the muscles up'] },
  { slug: 'band-pull-apart', name: 'Pull-aparts (band or no band)', pattern: 'PULL_APART', stage: 'activation', sec: 40,
    muscles: ['UPPER_BACK', 'SHOULDERS', 'TRAPS', 'LATS'],
    cues: ['Arms straight in front at shoulder height', 'Pull the hands apart, squeezing the shoulder blades', 'Return slowly, about 15 reps'] },
  { slug: 'dead-bug', name: 'Dead bug', pattern: 'DEAD_BUG', stage: 'activation', sec: 40,
    muscles: ['ABS', 'OBLIQUES', 'LOWER_BACK'],
    cues: ['Press your lower back into the floor', 'Extend the opposite arm and leg slowly', 'Breathe out as you reach'] },
  { slug: 'bird-dog', name: 'Bird dog', pattern: 'BIRD_DOG', stage: 'activation', sec: 40,
    muscles: ['LOWER_BACK', 'GLUTES', 'ABS'],
    cues: ['On all fours, back flat', 'Reach the opposite arm and leg long', 'Hold 2 s, then switch'] },
  { slug: 'calf-raises', name: 'Calf raises', pattern: 'CALF_RAISE', stage: 'activation', sec: 30,
    muscles: ['CALVES'],
    cues: ['Rise onto the balls of your feet', 'Pause at the top', 'Lower slowly, about 15 reps'] },

  { slug: 'shoulder-rolls', name: 'Shoulder rolls', pattern: 'SHOULDER_ROLLS', stage: 'mobility', sec: 30,
    muscles: ['TRAPS', 'SHOULDERS', 'UPPER_BACK'],
    cues: ['Lift the shoulders up to your ears', 'Roll them back and down', 'Slow circles, 15 s each direction'] },
  { slug: 'cat-cow', name: 'Cat–cow', pattern: 'CAT_COW', stage: 'mobility', sec: 40,
    muscles: ['LOWER_BACK', 'UPPER_BACK', 'ABS'],
    cues: ['On hands and knees, hands under shoulders', 'Round the back up as you breathe out', 'Let the belly drop and look up as you breathe in'] },
  { slug: 't-raises', name: 'Bent-over T raises', pattern: 'REAR_DELT_FLY', stage: 'activation', sec: 40,
    muscles: ['UPPER_BACK', 'SHOULDERS', 'TRAPS'],
    cues: ['Hinge forward with a flat back', 'Raise straight arms out to the sides, thumbs up', 'Squeeze the shoulder blades, about 12 reps'] },

  /* ---------- cool-down: easy movement ---------- */
  { slug: 'easy-walk', name: 'Easy walk', pattern: 'WALK', stage: 'easy', sec: 60, muscles: [],
    cues: ['Walk slowly around the gym or in place', 'Let your breathing settle', 'Shake out the arms and legs'] },

  /* ---------- cool-down: static stretches (hold, breathe, no bouncing) ---------- */
  { slug: 'quad-stretch', name: 'Standing quad stretch', pattern: 'QUAD_STRETCH', stage: 'stretch', sec: 30, perSide: true,
    muscles: ['QUADS'],
    cues: ['Hold a wall for balance', 'Pull your heel toward your glute', 'Knees together, hips pushed slightly forward'] },
  { slug: 'hamstring-fold', name: 'Seated forward fold', pattern: 'SEATED_FOLD', stage: 'stretch', sec: 40,
    muscles: ['HAMSTRINGS', 'LOWER_BACK', 'CALVES'],
    cues: ['Sit with legs straight out', 'Hinge from the hips and reach toward your toes', 'Stop at a gentle stretch, never pain'] },
  { slug: 'hip-flexor', name: 'Kneeling hip-flexor stretch', pattern: 'HIP_FLEXOR_STRETCH', stage: 'stretch', sec: 30, perSide: true,
    muscles: ['QUADS', 'GLUTES', 'ABS'],
    cues: ['Kneel with one foot forward', 'Squeeze the back glute and shift the hips forward', 'Reach the arms up for extra stretch'] },
  { slug: 'knee-to-chest', name: 'Knee to chest', pattern: 'KNEE_TO_CHEST', stage: 'stretch', sec: 30, perSide: true,
    muscles: ['GLUTES', 'LOWER_BACK', 'HAMSTRINGS'],
    cues: ['Lie on your back', 'Hug one knee into your chest', 'Keep the other leg long and relaxed'] },
  { slug: 'calf-stretch', name: 'Wall calf stretch', pattern: 'CALF_STRETCH', stage: 'stretch', sec: 30, perSide: true,
    muscles: ['CALVES'],
    cues: ['Hands on a wall, one foot back', 'Back heel down, back leg straight', 'Lean in until you feel the calf'] },
  { slug: 'chest-opener', name: 'Chest opener', pattern: 'CHEST_OPENER', stage: 'stretch', sec: 30,
    muscles: ['CHEST', 'SHOULDERS', 'BICEPS'],
    cues: ['Clasp your hands behind your back', 'Straighten the arms and lift them gently', 'Chest proud, shoulders down'] },
  { slug: 'triceps-stretch', name: 'Overhead triceps stretch', pattern: 'TRICEP_STRETCH', stage: 'stretch', sec: 30, perSide: true,
    muscles: ['TRICEPS', 'LATS', 'SHOULDERS'],
    cues: ['Reach one hand down your back', 'Gently press the elbow with the other hand', 'Keep your head up'] },
  { slug: 'childs-pose', name: "Child's pose", pattern: 'CHILDS_POSE', stage: 'stretch', sec: 45,
    muscles: ['LATS', 'LOWER_BACK', 'UPPER_BACK', 'SHOULDERS', 'GLUTES'],
    cues: ['Kneel, sit back on your heels', 'Walk the hands forward and rest your forehead down', 'Breathe into your back'] },
  { slug: 'cobra', name: 'Cobra stretch', pattern: 'COBRA', stage: 'stretch', sec: 30,
    muscles: ['ABS', 'CHEST', 'OBLIQUES'],
    cues: ['Lie face down, hands under the shoulders', 'Press up gently, hips stay on the floor', 'Only go as high as is comfortable'] },
  { slug: 'down-dog', name: 'Downward dog', pattern: 'DOWN_DOG', stage: 'stretch', sec: 40,
    muscles: ['HAMSTRINGS', 'CALVES', 'SHOULDERS', 'LATS'],
    cues: ['Hands and feet on the floor, hips high', 'Push the chest toward your thighs', 'Pedal the heels toward the floor'] },

  { slug: 'cross-body', name: 'Cross-body shoulder stretch', pattern: 'CROSS_BODY_STRETCH', stage: 'stretch', sec: 30, perSide: true,
    muscles: ['SHOULDERS', 'UPPER_BACK', 'TRICEPS'],
    cues: ['Bring one straight arm across your chest', 'Hook it with the other arm just above the elbow', 'Pull gently, shoulders relaxed and down'] },
  { slug: 'figure-four', name: 'Figure-four glute stretch', pattern: 'FIGURE_FOUR', stage: 'stretch', sec: 30, perSide: true,
    muscles: ['GLUTES', 'LOWER_BACK'],
    cues: ['Lie on your back, cross one ankle over the other knee', 'Pull the bottom thigh toward you', 'Keep the head and shoulders relaxed on the floor'] },
  { slug: 'butterfly', name: 'Butterfly stretch', pattern: 'BUTTERFLY', stage: 'stretch', sec: 40,
    muscles: ['ADDUCTORS', 'GLUTES', 'LOWER_BACK'],
    cues: ['Sit tall, soles of the feet together', 'Let the knees fall out to the sides', 'Hinge forward slightly from the hips'] },

  /* ---------- cool-down: breathing ---------- */
  { slug: 'breathe', name: 'Deep breaths with arm raise', pattern: 'BREATHE_REACH', stage: 'breathe', sec: 45, muscles: [],
    cues: ['Breathe in through the nose as the arms rise', 'Breathe out slowly as they lower', 'Let your heart rate come down'] },
];

const regionsOf = (muscles: string[]) => new Set(muscles.map((m) => REGION[m]).filter(Boolean));

/** Best `n` moves of a stage for these muscles, covering different muscles rather than repeating one. */
function pick(stage: Stage, muscles: string[], n: number, beginner: boolean, fallback: string[] = []): Move[] {
  const pool = MOVES.filter((m) => m.stage === stage && !(beginner && m.notBeginner));
  const target = muscles.length ? muscles : fallback;
  const covered = new Set<string>();
  const chosen: Move[] = [];
  for (let k = 0; k < n; k++) {
    let best: Move | undefined;
    let bestScore = 0;
    for (const m of pool) {
      if (chosen.includes(m)) continue;
      const hits = m.muscles.filter((x) => target.includes(x));
      const score = hits.filter((x) => !covered.has(x)).length * 2 + hits.length;
      if (score > bestScore) { best = m; bestScore = score; }
    }
    if (!best) break;
    chosen.push(best);
    best.muscles.forEach((x) => covered.add(x));
  }
  return chosen;
}

const toDto = (m: Move): GuidedMove => ({
  slug: m.slug, name: m.name, pattern: m.pattern, durationSec: m.sec, perSide: !!m.perSide, cues: m.cues, muscles: m.muscles,
});

/* ------------------------------------------------------------ ready-made routines ------------------------------------------------------------ */

interface PresetDef {
  id: string; kind: 'warmup' | 'cooldown'; title: string; description: string; emoji: string; muscles: string[];
  /** move slugs in order; 'PULSE' = march for beginners, jumping jacks otherwise */
  slugs: string[];
}

const PRESETS: PresetDef[] = [
  { id: 'full-body-warmup', kind: 'warmup', emoji: '⚡', title: 'Full-body warm-up', description: 'Before any full-body or mixed session.',
    muscles: ['QUADS', 'GLUTES', 'CHEST', 'UPPER_BACK', 'SHOULDERS', 'HAMSTRINGS', 'ABS'],
    slugs: ['PULSE', 'arm-circles', 'torso-twist', 'leg-swings', 'inchworm', 'bw-squat', 'glute-bridge'] },
  { id: 'push-warmup', kind: 'warmup', emoji: '💪', title: 'Push day warm-up', description: 'Chest, shoulders and triceps: bench, presses, dips.',
    muscles: ['CHEST', 'SHOULDERS', 'TRICEPS'],
    slugs: ['PULSE', 'shoulder-rolls', 'arm-circles', 'arm-swings', 'cat-cow', 'wall-pushup', 'band-pull-apart'] },
  { id: 'pull-warmup', kind: 'warmup', emoji: '🧗', title: 'Pull day warm-up', description: 'Back and biceps: rows, pull-ups, pulldowns.',
    muscles: ['LATS', 'UPPER_BACK', 'BICEPS', 'TRAPS'],
    slugs: ['PULSE', 'shoulder-rolls', 'arm-circles', 'torso-twist', 'cat-cow', 'band-pull-apart', 't-raises'] },
  { id: 'leg-warmup', kind: 'warmup', emoji: '🦵', title: 'Leg day warm-up', description: 'Squats, deadlifts, lunges and leg machines.',
    muscles: ['QUADS', 'HAMSTRINGS', 'GLUTES', 'CALVES'],
    slugs: ['PULSE', 'leg-swings', 'hip-openers', 'lunge-twist', 'bw-squat', 'glute-bridge', 'calf-raises'] },
  { id: 'arms-shoulders-warmup', kind: 'warmup', emoji: '🏋️', title: 'Shoulders & arms warm-up', description: 'Overhead pressing, raises and arm work.',
    muscles: ['SHOULDERS', 'BICEPS', 'TRICEPS', 'FOREARMS'],
    slugs: ['PULSE', 'shoulder-rolls', 'arm-circles', 'arm-swings', 'band-pull-apart', 't-raises', 'wall-pushup'] },
  { id: 'core-warmup', kind: 'warmup', emoji: '🎯', title: 'Core & lower-back warm-up', description: 'Before ab work or heavy lifting days.',
    muscles: ['ABS', 'OBLIQUES', 'LOWER_BACK', 'GLUTES'],
    slugs: ['PULSE', 'torso-twist', 'cat-cow', 'dead-bug', 'bird-dog', 'glute-bridge'] },
  { id: 'cardio-warmup', kind: 'warmup', emoji: '🏃', title: 'Run / HIIT warm-up', description: 'Before running, cycling, rowing or circuits.',
    muscles: ['QUADS', 'HAMSTRINGS', 'CALVES', 'GLUTES'],
    slugs: ['march', 'butt-kicks', 'high-knees', 'leg-swings', 'lunge-twist', 'calf-raises'] },

  { id: 'full-body-cooldown', kind: 'cooldown', emoji: '🌙', title: 'Full-body cool-down', description: 'After any session: the main muscle groups.',
    muscles: ['QUADS', 'HAMSTRINGS', 'CHEST', 'LATS', 'GLUTES'],
    slugs: ['easy-walk', 'quad-stretch', 'hamstring-fold', 'chest-opener', 'childs-pose', 'down-dog', 'breathe'] },
  { id: 'push-cooldown', kind: 'cooldown', emoji: '💪', title: 'Push day cool-down', description: 'Chest, front shoulders and triceps.',
    muscles: ['CHEST', 'SHOULDERS', 'TRICEPS'],
    slugs: ['easy-walk', 'chest-opener', 'cross-body', 'triceps-stretch', 'cobra', 'childs-pose', 'breathe'] },
  { id: 'pull-cooldown', kind: 'cooldown', emoji: '🧗', title: 'Pull day cool-down', description: 'Lats, upper back and biceps.',
    muscles: ['LATS', 'UPPER_BACK', 'BICEPS'],
    slugs: ['easy-walk', 'childs-pose', 'cross-body', 'chest-opener', 'cat-cow', 'down-dog', 'breathe'] },
  { id: 'leg-cooldown', kind: 'cooldown', emoji: '🦵', title: 'Leg day cool-down', description: 'Quads, hamstrings, hips, glutes and calves.',
    muscles: ['QUADS', 'HAMSTRINGS', 'GLUTES', 'CALVES'],
    slugs: ['easy-walk', 'quad-stretch', 'hip-flexor', 'hamstring-fold', 'figure-four', 'butterfly', 'calf-stretch', 'breathe'] },
  { id: 'arms-shoulders-cooldown', kind: 'cooldown', emoji: '🏋️', title: 'Shoulders & arms cool-down', description: 'Delts, triceps and biceps.',
    muscles: ['SHOULDERS', 'TRICEPS', 'BICEPS'],
    slugs: ['cross-body', 'triceps-stretch', 'chest-opener', 'childs-pose', 'breathe'] },
  { id: 'back-relief', kind: 'cooldown', emoji: '🧘', title: 'Lower-back relief', description: 'Gentle mobility for a stiff back (no pain allowed).',
    muscles: ['LOWER_BACK', 'GLUTES', 'HAMSTRINGS'],
    slugs: ['cat-cow', 'knee-to-chest', 'figure-four', 'childs-pose', 'cobra', 'breathe'] },
];

const bySlug = (s: string) => MOVES.find((m) => m.slug === s);

export function presets() {
  const beginner = (db.user?.experience ?? 'BEGINNER') === 'BEGINNER';
  return PRESETS.map((p) => {
    const r = presetRoutine(p, beginner);
    return { id: p.id, kind: p.kind, title: p.title, description: p.description, emoji: p.emoji, muscles: p.muscles, minutes: r.minutes, moves: r.moves.length };
  });
}

function presetRoutine(p: PresetDef, beginner: boolean): GuidedRoutine {
  const moves = p.slugs
    .map((s) => (s === 'PULSE' ? bySlug(beginner ? 'march' : 'jumping-jacks') : bySlug(s)))
    .filter((m): m is Move => !!m)
    // beginners get the gentler version of high-intensity moves
    .map((m) => (beginner && m.notBeginner && m.stage === 'pulse' ? bySlug('march')! : m))
    .filter((m, i, a) => a.indexOf(m) === i)
    .map(toDto);
  const warm = p.kind === 'warmup';
  return {
    kind: p.kind, title: p.title, minutes: minutes(moves), moves,
    intro: warm
      ? 'Raise your heart rate, loosen the joints you\'re about to load and wake up the working muscles. Move smoothly, no stretching to the limit yet.'
      : 'Hold each stretch still and breathe slowly. It should feel like gentle tension, never pain.',
    tip: warm
      ? 'Then do 1–2 light ramp-up sets of your first exercise before your working sets.'
      : 'Drink some water and get protein in your next meal to help recovery.',
  };
}

export function routine(kind: 'warmup' | 'cooldown', muscles: string[], name?: string, preset?: string): GuidedRoutine {
  const beginner = (db.user?.experience ?? 'BEGINNER') === 'BEGINNER';
  const pd = preset ? PRESETS.find((p) => p.id === preset) : undefined;
  if (pd) return presetRoutine(pd, beginner);
  const regions = regionsOf(muscles);
  // full-body if nothing specific was trained
  const target = muscles.length ? muscles : ['QUADS', 'GLUTES', 'CHEST', 'UPPER_BACK', 'SHOULDERS', 'HAMSTRINGS', 'ABS'];
  const day = name ? ` for ${name}` : '';

  if (kind === 'warmup') {
    const pulse = beginner ? [MOVES.find((m) => m.slug === 'march')!] : [MOVES.find((m) => m.slug === 'jumping-jacks')!];
    const mobilityCount = regions.size >= 2 ? 4 : 3;
    const mobility = pick('mobility', target, mobilityCount, beginner);
    const activation = pick('activation', target, regions.size >= 2 ? 2 : 2, beginner);
    const moves = [...pulse, ...mobility, ...activation].map(toDto);
    return {
      kind, title: `Warm-up${day}`, minutes: minutes(moves), moves,
      intro: 'Raise your heart rate, loosen the joints you\'re about to load and wake up the working muscles. Move smoothly, no stretching to the limit yet.',
      tip: 'Then do 1–2 light ramp-up sets of your first exercise (about 50% and 75% of your working weight) before your real sets.',
    };
  }

  const stretches = pick('stretch', target, regions.size >= 2 ? 5 : 4, false);
  const moves = [MOVES.find((m) => m.slug === 'easy-walk')!, ...stretches, MOVES.find((m) => m.slug === 'breathe')!].map(toDto);
  return {
    kind, title: `Cool-down${day}`, minutes: minutes(moves), moves,
    intro: 'Bring your heart rate down and stretch the muscles you just trained. Hold each stretch still and breathe slowly; it should feel like gentle tension, never pain.',
    tip: 'Drink some water and get protein in your next meal to help recovery.',
  };
}

const minutes = (moves: GuidedMove[]) => Math.max(1, Math.round(moves.reduce((a, m) => a + m.durationSec * (m.perSide ? 2 : 1) + 5, 0) / 60));

/** All moves (for tests / browsing) */
export const ROUTINE_MOVES = MOVES;
