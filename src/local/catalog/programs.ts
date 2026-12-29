/**
 * Built-in training programs for every level. IDs: program = position + 1 (ONLY APPEND new programs);
 * program day = programId * 100 + day number, so logged workouts keep pointing at the right day.
 */
import type { Goal, Level } from '../../api/types';
import { EXERCISE_BY_SLUG, ExerciseDef } from './exercises';

export interface ProgramItem {
  exercise: ExerciseDef;
  sets: number;
  repsMin?: number;
  repsMax?: number;
  durationSec?: number;
  restSec: number;
  notes?: string;
}
export interface ProgramDay { id: number; dayIndex: number; name: string; focus: string; items: ProgramItem[] }
export interface ProgramDef {
  id: number; slug: string; name: string; goal: Goal; level: Level; daysPerWeek: number; durationWeeks: number;
  noEquipment: boolean; color: string; description: string; days: ProgramDay[];
}

type It = [string, number, number | null, number | null, number | null, number];
const r = (slug: string, sets: number, min: number, max: number, rest: number): It => [slug, sets, min, max, null, rest];
const t = (slug: string, sets: number, sec: number, rest: number): It => [slug, sets, null, null, sec, rest];
const day = (name: string, focus: string, ...items: It[]) => ({ name, focus, items });

interface Def {
  slug: string; name: string; goal: Goal; level: Level; days: number; weeks: number; noEq: boolean; color: string;
  desc: string; workouts: { name: string; focus: string; items: It[] }[];
}

const DEFS: Def[] = [
  // ================================================== BEGINNER ==================================================
  { slug: 'beginner-full-body', name: 'Beginner Full Body', goal: 'GENERAL_FITNESS', level: 'BEGINNER', days: 3, weeks: 8, noEq: false, color: '#6C8CFF',
    desc: "Three full-body sessions a week that teach the key movement patterns. Ideal if you're new to the gym or coming back after a break. Add weight whenever you hit the top of the rep range.",
    workouts: [
      day('Full Body A', 'Squat, push, pull', r('goblet-squat', 3, 8, 12, 90), r('incline-dumbbell-press', 3, 8, 12, 90), r('lat-pulldown', 3, 8, 12, 90), r('glute-bridge', 3, 12, 15, 60), t('plank', 3, 30, 45)),
      day('Full Body B', 'Hinge, press, row', r('romanian-deadlift', 3, 8, 12, 90), r('dumbbell-shoulder-press', 3, 8, 12, 90), r('seated-cable-row', 3, 10, 12, 75), r('walking-lunge', 2, 10, 12, 75), r('crunch', 3, 12, 20, 45)),
      day('Full Body C', 'Legs, chest, back', r('leg-press', 3, 10, 12, 90), r('push-up', 3, 6, 15, 75), r('dumbbell-row', 3, 10, 12, 75), r('lateral-raise', 2, 12, 15, 60), r('hammer-curl', 2, 10, 12, 60), r('triceps-pushdown', 2, 10, 12, 60)),
    ] },
  { slug: 'fat-loss-burn', name: 'Fat Loss Burn', goal: 'FAT_LOSS', level: 'BEGINNER', days: 4, weeks: 8, noEq: false, color: '#FF7A59',
    desc: "Strength circuits with short rests plus finishers to keep your heart rate up. Lifting preserves muscle while you're in a calorie deficit; pair it with your step goal and protein target.",
    workouts: [
      day('Full Body Circuit', 'Total body + conditioning', r('goblet-squat', 3, 12, 15, 45), r('push-up', 3, 8, 15, 45), r('dumbbell-row', 3, 12, 15, 45), r('kettlebell-swing', 3, 15, 20, 45), t('mountain-climber', 3, 30, 30)),
      day('Upper Body + Cardio', 'Chest, back, shoulders', r('incline-dumbbell-press', 3, 10, 15, 60), r('lat-pulldown', 3, 10, 15, 60), r('dumbbell-shoulder-press', 3, 10, 15, 60), r('face-pull', 3, 15, 20, 45), t('brisk-walk', 1, 900, 0)),
      day('Lower Body + Core', 'Legs, glutes, abs', r('leg-press', 3, 12, 15, 60), r('romanian-deadlift', 3, 10, 12, 60), r('walking-lunge', 3, 12, 16, 60), r('glute-bridge', 3, 15, 20, 45), t('plank', 3, 40, 30), r('crunch', 3, 15, 20, 30)),
      day('Metabolic Finisher', 'Conditioning', r('burpee', 4, 8, 12, 45), r('kettlebell-swing', 4, 15, 20, 45), r('bodyweight-squat', 3, 15, 20, 30), t('jump-rope', 4, 60, 30), t('treadmill-run', 1, 600, 0)),
    ] },
  { slug: 'home-shred', name: 'Home Bodyweight Shred', goal: 'FAT_LOSS', level: 'BEGINNER', days: 3, weeks: 6, noEq: true, color: '#FFC85C',
    desc: 'No equipment needed. Fast-paced full-body sessions you can do in your living room in about 30 minutes.',
    workouts: [
      day('Shred A', 'Full body', r('bodyweight-squat', 4, 15, 20, 40), r('push-up', 4, 8, 15, 40), r('glute-bridge', 3, 15, 20, 30), t('mountain-climber', 3, 30, 30), t('plank', 3, 30, 30)),
      day('Shred B', 'Legs + core', r('walking-lunge', 3, 12, 16, 40), r('bodyweight-squat', 3, 20, 25, 40), r('burpee', 3, 8, 12, 45), r('crunch', 3, 15, 20, 30), t('plank', 2, 45, 30)),
      day('Shred C', 'Conditioning', r('burpee', 4, 10, 12, 40), r('push-up', 3, 10, 15, 40), t('mountain-climber', 4, 40, 20), r('glute-bridge', 3, 20, 25, 30), t('jumping-jack', 3, 60, 30)),
    ] },
  { slug: 'upper-lower-builder', name: 'Upper / Lower Muscle Builder', goal: 'MUSCLE_GAIN', level: 'BEGINNER', days: 4, weeks: 10, noEq: false, color: '#7CFF6B',
    desc: 'Four sessions a week alternating upper and lower body. Each muscle is hit twice a week with moderate volume: the sweet spot for building muscle as a beginner-to-intermediate lifter.',
    workouts: [
      day('Upper A', 'Chest, back, shoulders, arms', r('barbell-bench-press', 4, 6, 10, 150), r('barbell-row', 4, 6, 10, 120), r('dumbbell-shoulder-press', 3, 8, 12, 90), r('lat-pulldown', 3, 10, 12, 90), r('barbell-curl', 2, 10, 12, 60), r('triceps-pushdown', 2, 10, 12, 60)),
      day('Lower A', 'Quads focus', r('barbell-back-squat', 4, 6, 10, 180), r('romanian-deadlift', 3, 8, 12, 120), r('leg-extension', 3, 10, 15, 75), r('standing-calf-raise', 4, 10, 15, 60), r('crunch', 3, 12, 20, 45)),
      day('Upper B', 'Back, chest, shoulders, arms', r('pull-up', 4, 5, 10, 120), r('incline-dumbbell-press', 4, 8, 12, 120), r('seated-cable-row', 3, 10, 12, 90), r('lateral-raise', 3, 12, 15, 60), r('hammer-curl', 2, 10, 12, 60), r('overhead-triceps-extension', 2, 10, 12, 60)),
      day('Lower B', 'Hamstrings & glutes focus', r('conventional-deadlift', 3, 5, 8, 180), r('bulgarian-split-squat', 3, 8, 12, 90), r('hip-thrust', 3, 8, 12, 90), r('lying-leg-curl', 3, 10, 15, 75), r('standing-calf-raise', 3, 10, 15, 60), r('hanging-leg-raise', 3, 8, 15, 60)),
    ] },
  { slug: 'strength-5x5', name: 'Strength 5x5', goal: 'STRENGTH', level: 'BEGINNER', days: 3, weeks: 12, noEq: false, color: '#5CC8FF',
    desc: 'Three days a week of heavy compound lifts, alternating workouts A and B. Add 2.5 kg every session you complete all 5x5. Simple, proven, effective.',
    workouts: [
      day('Workout A', 'Squat, bench, row', r('barbell-back-squat', 5, 5, 5, 180), r('barbell-bench-press', 5, 5, 5, 180), r('barbell-row', 5, 5, 5, 150), t('plank', 2, 45, 60)),
      day('Workout B', 'Squat, press, deadlift', r('barbell-back-squat', 5, 5, 5, 180), r('overhead-press', 5, 5, 5, 180), r('conventional-deadlift', 1, 5, 5, 180), r('pull-up', 3, 5, 8, 120)),
    ] },
  { slug: 'gym-starter-machines', name: 'Gym Starter: Machines', goal: 'GENERAL_FITNESS', level: 'BEGINNER', days: 3, weeks: 6, noEq: false, color: '#4FD1C5',
    desc: 'Your first weeks in the gym, using machines that guide the movement so you can focus on effort, not balance. Builds a base of strength before moving to free weights.',
    workouts: [
      day('Machines A', 'Push + legs', r('leg-press', 3, 10, 15, 90), r('machine-chest-press', 3, 10, 12, 90), r('machine-shoulder-press', 3, 10, 12, 75), r('leg-extension', 2, 12, 15, 60), r('triceps-pushdown', 2, 12, 15, 60), t('plank', 2, 30, 45)),
      day('Machines B', 'Pull + legs', r('lat-pulldown', 3, 10, 12, 90), r('seated-cable-row', 3, 10, 12, 90), r('lying-leg-curl', 3, 10, 15, 75), r('reverse-pec-deck', 2, 12, 15, 60), r('cable-curl', 2, 12, 15, 60), r('crunch', 2, 15, 20, 45)),
      day('Machines C', 'Full body', r('smith-machine-squat', 3, 10, 12, 90), r('pec-deck', 3, 12, 15, 60), r('assisted-pull-up', 3, 6, 10, 90), r('seated-calf-raise', 3, 12, 15, 45), t('stationary-bike', 1, 600, 0)),
    ] },
  { slug: 'dumbbell-only-full-body', name: 'Dumbbell Only Full Body', goal: 'MUSCLE_GAIN', level: 'BEGINNER', days: 3, weeks: 8, noEq: false, color: '#F687B3',
    desc: 'Just a pair of dumbbells and a bench. Perfect for home gyms or a busy gym floor. Three full-body sessions that build muscle everywhere.',
    workouts: [
      day('Dumbbell A', 'Legs, chest, back', r('goblet-squat', 4, 8, 12, 90), r('dumbbell-bench-press', 4, 8, 12, 90), r('dumbbell-row', 3, 10, 12, 75), r('lateral-raise', 3, 12, 15, 60), r('dumbbell-curl', 2, 10, 12, 60)),
      day('Dumbbell B', 'Hinge, shoulders, arms', r('dumbbell-romanian-deadlift', 4, 8, 12, 90), r('dumbbell-shoulder-press', 3, 8, 12, 90), r('chest-supported-row', 3, 10, 12, 75), r('dumbbell-kickback', 2, 12, 15, 60), r('hammer-curl', 2, 10, 12, 60)),
      day('Dumbbell C', 'Single-leg, upper chest, core', r('bulgarian-split-squat', 3, 8, 12, 90), r('incline-dumbbell-press', 3, 8, 12, 90), r('dumbbell-pullover', 3, 10, 12, 75), r('rear-delt-fly', 3, 12, 15, 60), r('russian-twist', 3, 16, 24, 45)),
    ] },
  { slug: 'core-foundations', name: 'Core Foundations', goal: 'GENERAL_FITNESS', level: 'BEGINNER', days: 3, weeks: 4, noEq: true, color: '#A3E635',
    desc: 'A short, no-equipment block that builds a strong, stable core and healthy lower back. Great on its own or alongside any program on off days.',
    workouts: [
      day('Core A', 'Anti-extension', r('dead-bug', 3, 8, 12, 45), t('plank', 3, 30, 45), r('glute-bridge', 3, 12, 15, 45), r('crunch', 3, 12, 15, 45)),
      day('Core B', 'Stability', r('bird-dog', 3, 8, 12, 45), t('side-plank', 3, 25, 30), r('lying-leg-raise', 3, 8, 12, 45), r('back-extension', 2, 10, 15, 60)),
      day('Core C', 'Rotation', r('bicycle-crunch', 3, 16, 24, 45), r('russian-twist', 3, 16, 24, 45), t('mountain-climber', 3, 30, 30), t('plank', 2, 45, 45)),
    ] },
  { slug: 'cardio-kickstart', name: 'Cardio Kickstart', goal: 'FAT_LOSS', level: 'BEGINNER', days: 3, weeks: 6, noEq: false, color: '#FB923C',
    desc: 'Low-impact cardio that builds fitness without beating up your joints. Each week, add a few minutes or a little more resistance.',
    workouts: [
      day('Steady State', 'Easy cardio', t('brisk-walk', 1, 1200, 60), t('stationary-bike', 1, 600, 0)),
      day('Intervals', 'Short efforts', t('rowing-machine', 4, 120, 60), t('jumping-jack', 3, 40, 40), t('elliptical', 1, 600, 0)),
      day('Mixed', 'Cardio + core', t('stationary-bike', 1, 900, 60), t('plank', 3, 30, 30), r('glute-bridge', 3, 15, 20, 30), t('brisk-walk', 1, 600, 0)),
    ] },

  // ================================================== INTERMEDIATE ==================================================
  { slug: 'ppl-hypertrophy', name: 'Push Pull Legs Hypertrophy', goal: 'MUSCLE_GAIN', level: 'INTERMEDIATE', days: 6, weeks: 12, noEq: false, color: '#B48CFF',
    desc: 'The classic 6-day split for maximum muscle growth. Run the six days in order and take a rest day whenever recovery dips. Higher volume, so eat in a slight surplus.',
    workouts: [
      day('Push A', 'Chest, shoulders, triceps', r('barbell-bench-press', 4, 6, 8, 150), r('overhead-press', 3, 8, 10, 120), r('incline-dumbbell-press', 3, 8, 12, 90), r('lateral-raise', 4, 12, 15, 60), r('triceps-pushdown', 3, 10, 12, 60), r('overhead-triceps-extension', 2, 10, 12, 60)),
      day('Pull A', 'Back, rear delts, biceps', r('pull-up', 4, 6, 10, 120), r('barbell-row', 4, 8, 10, 120), r('seated-cable-row', 3, 10, 12, 90), r('face-pull', 3, 15, 20, 60), r('barbell-curl', 3, 8, 12, 60), r('hammer-curl', 2, 10, 12, 60)),
      day('Legs A', 'Quads, glutes, calves', r('barbell-back-squat', 4, 6, 8, 180), r('romanian-deadlift', 3, 8, 10, 120), r('leg-press', 3, 10, 15, 90), r('leg-extension', 3, 12, 15, 60), r('standing-calf-raise', 4, 10, 15, 60), r('hanging-leg-raise', 3, 10, 15, 60)),
      day('Push B', 'Shoulders, upper chest, triceps', r('dumbbell-shoulder-press', 4, 8, 10, 120), r('incline-dumbbell-press', 4, 8, 10, 120), r('dips', 3, 8, 12, 90), r('cable-fly', 3, 12, 15, 60), r('lateral-raise', 4, 12, 20, 45), r('triceps-pushdown', 3, 12, 15, 60)),
      day('Pull B', 'Lats, upper back, biceps', r('lat-pulldown', 4, 8, 12, 90), r('dumbbell-row', 4, 8, 12, 90), r('face-pull', 3, 15, 20, 60), r('kettlebell-swing', 3, 12, 15, 60), r('hammer-curl', 3, 10, 12, 60), r('barbell-curl', 2, 10, 12, 60)),
      day('Legs B', 'Hamstrings, glutes, calves', r('conventional-deadlift', 3, 4, 6, 180), r('bulgarian-split-squat', 3, 8, 12, 90), r('hip-thrust', 4, 8, 12, 90), r('lying-leg-curl', 3, 10, 15, 60), r('standing-calf-raise', 4, 12, 15, 60), t('plank', 3, 60, 45)),
    ] },
  { slug: 'upper-lower-power-size', name: 'Upper / Lower Power & Size', goal: 'MUSCLE_GAIN', level: 'INTERMEDIATE', days: 4, weeks: 10, noEq: false, color: '#38BDF8',
    desc: 'Two heavy "power" days for strength and two higher-rep "size" days for muscle. A great next step once beginner programs stop giving you progress.',
    workouts: [
      day('Upper Power', 'Heavy press & pull', r('barbell-bench-press', 4, 3, 5, 180), r('barbell-row', 4, 3, 5, 180), r('overhead-press', 3, 5, 8, 150), r('pull-up', 3, 5, 8, 120), r('barbell-curl', 2, 6, 10, 90), r('skull-crusher', 2, 6, 10, 90)),
      day('Lower Power', 'Heavy squat & hinge', r('barbell-back-squat', 4, 3, 5, 180), r('conventional-deadlift', 3, 3, 5, 180), r('leg-press', 3, 10, 15, 120), r('lying-leg-curl', 3, 6, 10, 90), r('standing-calf-raise', 4, 6, 10, 60)),
      day('Upper Size', 'Volume for growth', r('incline-dumbbell-press', 4, 8, 12, 90), r('cable-fly', 3, 12, 15, 60), r('seated-cable-row', 4, 8, 12, 90), r('lat-pulldown', 3, 10, 12, 75), r('lateral-raise', 3, 12, 20, 45), r('incline-dumbbell-curl', 3, 10, 12, 60), r('rope-pushdown', 3, 10, 15, 60)),
      day('Lower Size', 'Volume for growth', r('front-squat', 4, 8, 12, 120), r('romanian-deadlift', 3, 8, 12, 90), r('walking-lunge', 3, 10, 12, 75), r('leg-extension', 3, 12, 15, 60), r('seated-leg-curl', 3, 12, 15, 60), r('seated-calf-raise', 4, 12, 20, 45)),
    ] },
  { slug: 'classic-body-part-split', name: 'Classic 5-Day Body Part Split', goal: 'MUSCLE_GAIN', level: 'INTERMEDIATE', days: 5, weeks: 10, noEq: false, color: '#F472B6',
    desc: 'One muscle group per day with lots of exercise variety. Each muscle gets a big session once a week and a full week to recover.',
    workouts: [
      day('Chest', 'Chest + abs', r('barbell-bench-press', 4, 6, 10, 150), r('incline-dumbbell-press', 3, 8, 12, 90), r('machine-chest-press', 3, 10, 12, 75), r('cable-fly', 3, 12, 15, 60), r('decline-push-up', 2, 10, 15, 60), r('cable-woodchop', 3, 12, 15, 45)),
      day('Back', 'Back width & thickness', r('pull-up', 4, 6, 10, 120), r('t-bar-row', 4, 8, 10, 120), r('lat-pulldown', 3, 10, 12, 90), r('seated-cable-row', 3, 10, 12, 90), r('straight-arm-pulldown', 3, 12, 15, 60), r('back-extension', 3, 12, 15, 60)),
      day('Shoulders', 'Delts + traps', r('overhead-press', 4, 6, 10, 150), r('arnold-press', 3, 8, 12, 90), r('lateral-raise', 4, 12, 15, 45), r('rear-delt-fly', 3, 12, 15, 45), r('upright-row', 3, 10, 12, 60), r('dumbbell-shrug', 3, 12, 15, 60)),
      day('Legs', 'Quads, hamstrings, calves', r('barbell-back-squat', 4, 6, 10, 180), r('leg-press', 3, 10, 15, 120), r('romanian-deadlift', 3, 8, 12, 120), r('leg-extension', 3, 12, 15, 60), r('lying-leg-curl', 3, 10, 15, 60), r('standing-calf-raise', 4, 10, 15, 60)),
      day('Arms', 'Biceps, triceps, forearms', r('close-grip-bench-press', 3, 6, 10, 120), r('barbell-curl', 3, 8, 12, 75), r('skull-crusher', 3, 8, 12, 75), r('incline-dumbbell-curl', 3, 10, 12, 60), r('rope-pushdown', 3, 12, 15, 60), r('hammer-curl', 3, 10, 12, 60), t('farmers-carry', 3, 40, 60)),
    ] },
  { slug: 'glute-leg-builder', name: 'Glute & Leg Builder', goal: 'MUSCLE_GAIN', level: 'INTERMEDIATE', days: 4, weeks: 8, noEq: false, color: '#E879F9',
    desc: 'Three lower-body days focused on glutes, hamstrings and quads, plus one upper-body day to stay balanced.',
    workouts: [
      day('Glutes', 'Glute focus', r('hip-thrust', 4, 8, 12, 120), r('bulgarian-split-squat', 3, 8, 12, 90), r('cable-glute-kickback', 3, 12, 15, 45), r('cable-hip-abduction', 3, 15, 20, 45), r('single-leg-glute-bridge', 2, 10, 15, 45)),
      day('Quads', 'Squat focus', r('barbell-back-squat', 4, 6, 10, 180), r('leg-press', 3, 10, 15, 120), r('dumbbell-step-up', 3, 10, 12, 75), r('leg-extension', 3, 12, 15, 60), r('seated-calf-raise', 3, 12, 20, 45)),
      day('Upper', 'Balanced upper body', r('lat-pulldown', 3, 10, 12, 90), r('dumbbell-bench-press', 3, 8, 12, 90), r('seated-cable-row', 3, 10, 12, 75), r('dumbbell-shoulder-press', 3, 10, 12, 75), r('face-pull', 3, 15, 20, 45), t('plank', 3, 45, 45)),
      day('Hamstrings', 'Hinge focus', r('romanian-deadlift', 4, 8, 10, 120), r('good-morning', 3, 8, 12, 90), r('lying-leg-curl', 3, 10, 15, 60), r('sumo-deadlift', 3, 6, 8, 150), r('back-extension', 3, 12, 15, 60)),
    ] },
  { slug: 'hiit-conditioning', name: 'HIIT Conditioning', goal: 'FAT_LOSS', level: 'INTERMEDIATE', days: 3, weeks: 6, noEq: false, color: '#F87171',
    desc: 'Short, intense interval sessions that torch calories and build work capacity. About 30 minutes each. Keep rest short and effort high.',
    workouts: [
      day('HIIT A', 'Full body intervals', r('dumbbell-thruster', 4, 10, 12, 45), r('burpee', 4, 10, 12, 45), r('kettlebell-swing', 4, 15, 20, 45), t('high-knees', 4, 30, 30), t('rowing-machine', 1, 300, 0)),
      day('HIIT B', 'Legs & lungs', r('jump-squat', 4, 12, 15, 45), r('walking-lunge', 3, 12, 16, 45), t('jump-rope', 5, 60, 30), t('mountain-climber', 4, 40, 20), t('stair-climber', 1, 600, 0)),
      day('HIIT C', 'Upper + core', r('push-up', 4, 10, 20, 40), r('inverted-row', 4, 8, 12, 40), r('bicycle-crunch', 3, 20, 30, 30), t('jumping-jack', 4, 45, 20), t('stationary-bike', 4, 60, 60)),
    ] },
  { slug: 'calisthenics-progressions', name: 'Calisthenics Progressions', goal: 'GENERAL_FITNESS', level: 'INTERMEDIATE', days: 3, weeks: 8, noEq: false, color: '#FACC15',
    desc: 'Bodyweight strength with just a pull-up bar and a bench. Move to a harder variation once you can do the top of the rep range on every set.',
    workouts: [
      day('Push', 'Chest, shoulders, triceps', r('push-up', 4, 10, 20, 75), r('dips', 4, 6, 12, 90), r('decline-push-up', 3, 8, 15, 75), r('diamond-push-up', 3, 8, 12, 60), t('plank', 3, 45, 45)),
      day('Pull', 'Back & biceps', r('pull-up', 4, 5, 10, 120), r('chin-up', 3, 5, 10, 120), r('inverted-row', 3, 8, 15, 75), r('hanging-knee-raise', 3, 10, 15, 60), r('bird-dog', 3, 10, 12, 45)),
      day('Legs & Core', 'Legs + abs', r('bulgarian-split-squat', 4, 8, 12, 90), r('jump-squat', 3, 10, 12, 75), r('single-leg-glute-bridge', 3, 10, 15, 60), r('single-leg-calf-raise', 3, 12, 20, 45), r('lying-leg-raise', 3, 10, 15, 45), t('side-plank', 3, 30, 30)),
    ] },
  { slug: 'full-body-strength', name: 'Full Body Strength 3-Day', goal: 'STRENGTH', level: 'INTERMEDIATE', days: 3, weeks: 10, noEq: false, color: '#60A5FA',
    desc: 'Each session trains a squat, a press, a pull and a hinge with heavy sets. Build real strength in three hours a week.',
    workouts: [
      day('Day 1', 'Squat & bench', r('barbell-back-squat', 4, 4, 6, 180), r('barbell-bench-press', 4, 4, 6, 180), r('barbell-row', 3, 6, 8, 120), r('romanian-deadlift', 2, 8, 10, 120), r('hanging-leg-raise', 3, 8, 12, 60)),
      day('Day 2', 'Deadlift & press', r('conventional-deadlift', 3, 3, 5, 210), r('overhead-press', 4, 4, 6, 180), r('pull-up', 4, 5, 8, 120), r('front-squat', 3, 6, 8, 150), t('farmers-carry', 3, 40, 60)),
      day('Day 3', 'Volume', r('barbell-back-squat', 3, 6, 8, 150), r('close-grip-bench-press', 3, 6, 8, 150), r('t-bar-row', 3, 8, 10, 120), r('hip-thrust', 3, 8, 10, 90), r('ab-wheel-rollout', 3, 6, 10, 60)),
    ] },

  // ================================================== ADVANCED ==================================================
  { slug: 'advanced-ppl', name: 'Advanced Push Pull Legs', goal: 'MUSCLE_GAIN', level: 'ADVANCED', days: 6, weeks: 12, noEq: false, color: '#C084FC',
    desc: 'High-volume 6-day split for experienced lifters. Heavy compounds first, then pump work. Needs good sleep, food and recovery: deload every 5th week.',
    workouts: [
      day('Push Heavy', 'Strength + chest', r('barbell-bench-press', 5, 4, 6, 180), r('overhead-press', 4, 6, 8, 150), r('incline-dumbbell-press', 3, 8, 10, 90), r('dips', 3, 8, 12, 90), r('cable-lateral-raise', 4, 12, 15, 45), r('skull-crusher', 3, 8, 12, 60)),
      day('Pull Heavy', 'Strength + back', r('conventional-deadlift', 4, 3, 5, 210), r('pull-up', 4, 6, 10, 120), r('t-bar-row', 4, 6, 10, 120), r('face-pull', 3, 15, 20, 45), r('barbell-curl', 4, 8, 10, 60), r('barbell-shrug', 3, 10, 12, 60)),
      day('Legs Heavy', 'Squat strength', r('barbell-back-squat', 5, 4, 6, 210), r('romanian-deadlift', 4, 6, 8, 150), r('hack-squat', 3, 8, 12, 120), r('lying-leg-curl', 3, 10, 12, 60), r('standing-calf-raise', 5, 8, 12, 60), r('toes-to-bar', 3, 8, 12, 60)),
      day('Push Volume', 'Pump + shoulders', r('incline-barbell-bench-press', 4, 8, 10, 120), r('arnold-press', 4, 8, 12, 90), r('pec-deck', 3, 12, 15, 60), r('lateral-raise', 5, 12, 20, 45), r('rope-pushdown', 3, 12, 15, 45), r('overhead-triceps-extension', 3, 10, 15, 60)),
      day('Pull Volume', 'Pump + arms', r('lat-pulldown', 4, 10, 12, 90), r('chest-supported-row', 4, 10, 12, 90), r('straight-arm-pulldown', 3, 12, 15, 60), r('reverse-pec-deck', 3, 15, 20, 45), r('incline-dumbbell-curl', 3, 10, 12, 60), r('hammer-curl', 3, 10, 12, 60)),
      day('Legs Volume', 'Glutes + hamstrings', r('front-squat', 4, 6, 10, 150), r('hip-thrust', 4, 8, 12, 90), r('bulgarian-split-squat', 3, 10, 12, 90), r('seated-leg-curl', 4, 10, 15, 60), r('seated-calf-raise', 4, 15, 20, 45), r('ab-wheel-rollout', 3, 8, 12, 60)),
    ] },
  { slug: 'powerbuilding-4-day', name: 'Powerbuilding 4-Day', goal: 'STRENGTH', level: 'ADVANCED', days: 4, weeks: 12, noEq: false, color: '#22D3EE',
    desc: 'Heavy low-rep work on the big three lifts plus bodybuilding accessories. Get stronger and look like it.',
    workouts: [
      day('Squat Day', 'Squat + legs', r('barbell-back-squat', 5, 2, 4, 240), r('front-squat', 3, 5, 6, 180), r('walking-lunge', 3, 10, 12, 90), r('leg-extension', 3, 12, 15, 60), r('ab-wheel-rollout', 3, 8, 12, 60)),
      day('Bench Day', 'Bench + push', r('barbell-bench-press', 5, 2, 4, 240), r('close-grip-bench-press', 3, 5, 6, 180), r('incline-dumbbell-press', 3, 8, 12, 90), r('lateral-raise', 4, 12, 15, 45), r('skull-crusher', 3, 8, 12, 60)),
      day('Deadlift Day', 'Deadlift + pull', r('conventional-deadlift', 5, 2, 4, 240), r('barbell-row', 4, 5, 8, 150), r('pull-up', 4, 6, 10, 120), r('good-morning', 3, 8, 10, 90), r('barbell-curl', 3, 8, 12, 60)),
      day('Press Day', 'Overhead + upper', r('overhead-press', 5, 3, 5, 210), r('dips', 4, 6, 10, 120), r('chin-up', 4, 6, 10, 120), r('face-pull', 3, 15, 20, 45), r('barbell-shrug', 3, 8, 12, 60), t('farmers-carry', 3, 45, 60)),
    ] },
  { slug: 'strength-wave', name: 'Strength Wave 4-Day', goal: 'STRENGTH', level: 'ADVANCED', days: 4, weeks: 12, noEq: false, color: '#818CF8',
    desc: 'One main lift per day with heavy top sets, followed by back-off volume and targeted assistance. Push the top sets hard, keep the rest crisp.',
    workouts: [
      day('Overhead Press', 'Press focus', r('overhead-press', 4, 3, 5, 210), r('overhead-press', 3, 8, 10, 120), r('incline-dumbbell-press', 3, 8, 12, 90), r('chin-up', 4, 6, 10, 90), r('rear-delt-fly', 3, 15, 20, 45)),
      day('Deadlift', 'Pull focus', r('conventional-deadlift', 4, 2, 4, 240), r('romanian-deadlift', 3, 8, 10, 120), r('barbell-row', 4, 6, 10, 120), r('lying-leg-curl', 3, 10, 12, 60), r('hanging-leg-raise', 3, 10, 15, 60)),
      day('Bench Press', 'Bench focus', r('barbell-bench-press', 4, 3, 5, 210), r('barbell-bench-press', 3, 8, 10, 120), r('dumbbell-row', 4, 8, 12, 90), r('dips', 3, 8, 12, 90), r('rope-pushdown', 3, 12, 15, 45)),
      day('Squat', 'Squat focus', r('barbell-back-squat', 4, 3, 5, 240), r('front-squat', 3, 6, 8, 150), r('bulgarian-split-squat', 3, 8, 10, 90), r('back-extension', 3, 12, 15, 60), r('ab-wheel-rollout', 3, 8, 12, 60)),
    ] },
  { slug: 'athlete-conditioning', name: 'Athlete Conditioning', goal: 'FAT_LOSS', level: 'ADVANCED', days: 4, weeks: 8, noEq: false, color: '#FB7185',
    desc: 'Demanding strength-endurance and conditioning for experienced trainees. Big compound circuits, explosive work and hard intervals.',
    workouts: [
      day('Power', 'Explosive full body', r('trap-bar-deadlift', 4, 4, 6, 150), r('jump-squat', 4, 6, 8, 90), r('dumbbell-thruster', 4, 8, 10, 75), r('pull-up', 4, 6, 10, 90), t('rowing-machine', 5, 60, 60)),
      day('Engine', 'Intervals', t('rowing-machine', 6, 120, 60), r('burpee', 5, 12, 15, 45), r('kettlebell-swing', 5, 20, 25, 45), t('jump-rope', 5, 60, 30)),
      day('Strength Circuit', 'Upper + core', r('barbell-bench-press', 4, 6, 8, 120), r('t-bar-row', 4, 8, 10, 90), r('dips', 3, 10, 15, 60), r('toes-to-bar', 3, 8, 12, 60), t('farmers-carry', 4, 45, 45)),
      day('Legs & Lungs', 'Lower + conditioning', r('front-squat', 4, 6, 8, 150), r('walking-lunge', 4, 12, 16, 60), r('jump-squat', 3, 10, 12, 60), t('stair-climber', 1, 900, 60), t('high-knees', 4, 30, 30)),
    ] },
  { slug: 'advanced-calisthenics', name: 'Advanced Calisthenics', goal: 'GENERAL_FITNESS', level: 'ADVANCED', days: 3, weeks: 8, noEq: false, color: '#FDE047',
    desc: 'Hard bodyweight skills for strong trainees: one-sided push-ups, pistol squats, toes-to-bar and ab wheel rollouts.',
    workouts: [
      day('Push Skills', 'Pressing strength', r('archer-push-up', 4, 5, 8, 120), r('dips', 4, 10, 15, 90), r('decline-push-up', 3, 12, 20, 75), r('diamond-push-up', 3, 10, 15, 60), r('ab-wheel-rollout', 3, 8, 12, 60)),
      day('Pull Skills', 'Pulling strength', r('pull-up', 5, 8, 12, 120), r('chin-up', 4, 8, 12, 120), r('inverted-row', 3, 12, 15, 60), r('toes-to-bar', 4, 6, 10, 90), t('side-plank', 3, 45, 30)),
      day('Leg Skills', 'Single-leg strength', r('pistol-squat', 4, 4, 8, 120), r('jump-squat', 4, 8, 12, 75), r('single-leg-romanian-deadlift', 3, 8, 12, 75), r('single-leg-calf-raise', 4, 15, 20, 45), r('dead-bug', 3, 10, 12, 45)),
    ] },
  // ================================================== ANIME TRAINING ARCS (original programs, genre-inspired) ==================================================
  { slug: 'hero-100-challenge', name: 'Hero 100 Challenge 百', goal: 'GENERAL_FITNESS', level: 'INTERMEDIATE', days: 5, weeks: 8, noEq: false, color: '#FFD25C',
    desc: 'The legendary anime hero routine: 100 push-ups, 100 sit-ups, 100 squats and a run, every training day. Split into sets of 10 so anyone can build up to it. Swap push-ups for knee push-ups at first. 継続は力なり: consistency is power.',
    workouts: [
      day('Hero Day · 百回', '100 push-ups, sit-ups, squats + run', r('push-up', 10, 10, 10, 45), r('crunch', 10, 10, 10, 30), r('bodyweight-squat', 10, 10, 10, 30), t('treadmill-run', 1, 1200, 0)),
      day('Hero Recovery · 回復', 'Lighter volume, mobility', r('push-up', 5, 10, 10, 45), r('crunch', 5, 10, 10, 30), r('bodyweight-squat', 5, 10, 10, 30), t('plank', 3, 45, 30), t('brisk-walk', 1, 1200, 0)),
    ] },
  { slug: 'shinobi-conditioning', name: 'Shinobi Speed & Agility 忍', goal: 'GENERAL_FITNESS', level: 'INTERMEDIATE', days: 4, weeks: 8, noEq: false, color: '#5B7BD5',
    desc: 'Train like a ninja: explosive legs, fast feet, a rock-solid core and the pulling strength to climb anything. Short rests, lots of jumping, single-leg balance work. 一歩ずつ: one step at a time.',
    workouts: [
      day('Speed Drills · 速', 'Explosive legs + footwork', r('jump-squat', 4, 8, 12, 60), t('high-knees', 4, 30, 30), r('bulgarian-split-squat', 3, 8, 10, 75), r('burpee', 3, 8, 12, 60), t('jump-rope', 3, 60, 30)),
      day('Climbing Strength · 登', 'Pull-ups + grip + core', r('pull-up', 5, 5, 10, 90), r('inverted-row', 3, 10, 15, 60), r('hanging-knee-raise', 3, 10, 15, 60), t('farmers-carry', 3, 40, 60), t('side-plank', 3, 30, 30)),
      day('Shadow Core · 影', 'Rotation + stability', r('russian-twist', 3, 20, 30, 45), r('bicycle-crunch', 3, 20, 30, 45), r('dead-bug', 3, 10, 12, 45), r('bird-dog', 3, 10, 12, 45), t('mountain-climber', 4, 30, 30), t('plank', 3, 45, 30)),
      day('Balance & Power · 均衡', 'Single-leg + plyo', r('pistol-squat', 3, 3, 6, 90), r('single-leg-romanian-deadlift', 3, 8, 10, 60), r('dumbbell-step-up', 3, 10, 12, 60), r('push-up', 4, 12, 20, 45), t('jumping-jack', 3, 60, 30)),
    ] },
  { slug: 'sea-captain-strength', name: 'Sea Captain Strength 船長', goal: 'STRENGTH', level: 'INTERMEDIATE', days: 4, weeks: 10, noEq: false, color: '#E0533D',
    desc: 'Built for hauling ropes and anchors: heavy pulls, iron grip, a strong back and shoulders, plus rowing for endurance on long voyages. 根性: guts!',
    workouts: [
      day('Haul the Anchor · 錨', 'Deadlift + back', r('conventional-deadlift', 5, 3, 5, 180), r('barbell-row', 4, 6, 8, 120), r('pull-up', 4, 5, 8, 120), t('farmers-carry', 4, 40, 60), r('barbell-shrug', 3, 10, 12, 60)),
      day('Raise the Mast · 帆', 'Overhead + shoulders', r('overhead-press', 5, 4, 6, 150), r('dips', 3, 8, 12, 90), r('lateral-raise', 3, 12, 15, 60), r('face-pull', 3, 15, 20, 45), r('hammer-curl', 3, 10, 12, 60)),
      day('Rough Seas · 嵐', 'Legs + conditioning', r('front-squat', 4, 5, 8, 150), r('walking-lunge', 3, 10, 12, 90), r('kettlebell-swing', 4, 15, 20, 60), t('rowing-machine', 1, 900, 0)),
      day('Captain\'s Core · 心', 'Grip + abs', r('chin-up', 4, 6, 10, 90), r('t-bar-row', 3, 8, 10, 90), r('hanging-leg-raise', 3, 8, 12, 60), r('ab-wheel-rollout', 3, 8, 12, 60), t('side-plank', 3, 40, 30)),
    ] },
  { slug: 'magic-knight-power', name: 'Magic Knight Power 魔', goal: 'MUSCLE_GAIN', level: 'INTERMEDIATE', days: 4, weeks: 10, noEq: false, color: '#9B5DE5',
    desc: 'No magic? Then out-train everyone. Heavy compound lifts for raw power, sword-swing rotation for the core and big arm days for swinging a giant blade. 限界突破: break your limits.',
    workouts: [
      day('Iron Body · 鉄', 'Squat + legs', r('barbell-back-squat', 5, 5, 8, 180), r('romanian-deadlift', 4, 8, 10, 120), r('leg-press', 3, 10, 12, 90), r('standing-calf-raise', 4, 12, 15, 60), r('cable-woodchop', 3, 12, 12, 45)),
      day('Blade Arms · 剣', 'Chest + arms', r('barbell-bench-press', 5, 5, 8, 150), r('incline-dumbbell-press', 3, 8, 12, 90), r('barbell-curl', 4, 8, 12, 60), r('skull-crusher', 4, 8, 12, 60), r('hammer-curl', 3, 10, 12, 60)),
      day('Anti-Magic Back · 背', 'Back + rear delts', r('pull-up', 5, 5, 8, 120), r('barbell-row', 4, 6, 10, 120), r('lat-pulldown', 3, 10, 12, 90), r('rear-delt-fly', 3, 12, 15, 60), t('farmers-carry', 3, 40, 60)),
      day('Limit Break · 限界', 'Full-body finisher', r('dumbbell-thruster', 4, 8, 12, 75), r('burpee', 4, 10, 12, 60), r('cable-woodchop', 3, 12, 12, 45), r('ab-wheel-rollout', 3, 8, 12, 60), t('stair-climber', 1, 600, 0)),
    ] },
  { slug: 'limit-break-hiit', name: 'Limit Break HIIT 限界突破', goal: 'FAT_LOSS', level: 'BEGINNER', days: 3, weeks: 6, noEq: true, color: '#FF4D5E',
    desc: 'Short, intense, no-equipment sessions for your living room. Each round you push a little past where you stopped last time. 七転び八起き: fall seven times, stand up eight.',
    workouts: [
      day('Awakening · 覚醒', 'Full-body intervals', t('jumping-jack', 4, 40, 20), r('bodyweight-squat', 4, 15, 20, 30), r('knee-push-up', 4, 8, 12, 30), t('mountain-climber', 4, 30, 30), t('plank', 3, 30, 30)),
      day('Training Arc · 修行', 'Legs + core', r('reverse-lunge', 4, 10, 12, 30), r('glute-bridge', 4, 15, 20, 30), t('high-knees', 4, 30, 30), r('bicycle-crunch', 3, 20, 24, 30), t('wall-sit', 3, 40, 30)),
      day('Final Form · 最終', 'Max effort', r('burpee', 5, 8, 10, 40), r('jump-squat', 4, 10, 12, 40), r('push-up', 4, 8, 15, 40), t('mountain-climber', 4, 40, 20), t('side-plank', 2, 30, 20)),
    ] },];

export const PROGRAMS: ProgramDef[] = DEFS.map((d, i) => {
  const id = i + 1;
  return {
    id, slug: d.slug, name: d.name, goal: d.goal, level: d.level, daysPerWeek: d.days, durationWeeks: d.weeks,
    noEquipment: d.noEq, color: d.color, description: d.desc,
    days: d.workouts.map((w, di) => ({
      id: id * 100 + di + 1,
      dayIndex: di,
      name: w.name,
      focus: w.focus,
      items: w.items.map(([slug, sets, min, max, sec, rest]) => {
        const ex = EXERCISE_BY_SLUG.get(slug);
        if (!ex) throw new Error(`Unknown exercise "${slug}" in program ${d.slug}`);
        // every exercise is 3 working sets; a single long cardio block (e.g. 10 min on the stair climber) stays one
        return { exercise: ex, sets: ex.timed && sets === 1 ? 1 : 3, repsMin: min ?? undefined, repsMax: max ?? undefined, durationSec: sec ?? undefined, restSec: rest };
      }),
    })),
  };
});

export const PROGRAM_BY_ID = new Map(PROGRAMS.map((p) => [p.id, p]));
export const PROGRAM_DAY_BY_ID = new Map(PROGRAMS.flatMap((p) => p.days.map((d) => [d.id, { program: p, day: d }] as const)));
