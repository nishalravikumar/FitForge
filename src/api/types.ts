// Mirrors the backend DTOs (com.fitforge.dto.Dtos)

export type Goal = 'FAT_LOSS' | 'MUSCLE_GAIN' | 'STRENGTH' | 'GENERAL_FITNESS';
export type Level = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export type Sex = 'MALE' | 'FEMALE';
export type ActivityLevel = 'SEDENTARY' | 'LIGHT' | 'MODERATE' | 'ACTIVE' | 'VERY_ACTIVE';
export type Meal = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
export type FoodSource = 'CAMERA' | 'MANUAL' | 'DATABASE';
export type Equipment = 'BARBELL' | 'DUMBBELL' | 'KETTLEBELL' | 'CABLE' | 'MACHINE' | 'BODYWEIGHT' | 'BAND' | 'CARDIO_MACHINE';
export type Pattern = string;

export interface Profile {
  id: number;
  email: string;
  name: string;
  sex?: Sex;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  targetWeightKg?: number;
  activityLevel?: ActivityLevel;
  goal?: Goal;
  experience?: Level;
  stepGoal?: number;
  trainingDaysPerWeek?: number;
  activeProgramId?: number;
  activeProgramName?: string;
  onboarded: boolean;
}

export interface AuthResponse { token: string; profile: Profile; }

export interface ExerciseSummary {
  id: number; slug: string; name: string; primaryMuscles: string[]; equipment: Equipment;
  pattern: Pattern; difficulty: Level; timed: boolean;
}

export interface Exercise extends ExerciseSummary {
  secondaryMuscles: string[]; instructions: string[]; tips: string[]; mediaUrl?: string; compound: boolean;
}

export interface SetEntry {
  exerciseId: number; exerciseName: string; exerciseOrder: number; setNumber: number;
  weightKg?: number; reps?: number; durationSec?: number; rpe?: number; warmup: boolean;
}

export interface ExerciseHistory {
  exerciseId: number; bestWeightKg?: number; bestEstimated1Rm?: number; bestReps?: number;
  sessions: { sessionId: number; date: string; sets: SetEntry[] }[];
}

export interface PlannedExercise {
  exerciseId: number; name: string; pattern: Pattern; equipment: Equipment; primaryMuscles: string[];
  timed: boolean; sets: number; repsMin?: number; repsMax?: number; durationSec?: number; restSec: number;
  notes?: string; suggestedWeightKg?: number; coachTip?: string;
  /** set when the user's saved swap replaced the program's original exercise */
  swappedFrom?: { exerciseId: number; name: string };
  /** weight for each set, from the user's saved version of this workout (null = left empty) */
  setWeights?: (number | null)[];
}

/** A replacement option for an exercise: same muscles, possibly different equipment */
export interface ExerciseAlternative extends ExerciseSummary {
  sharedMuscles: string[]; samePattern: boolean; suggestedWeightKg?: number; coachTip?: string;
}

export interface GuidedMove {
  slug: string; name: string; pattern: string; durationSec: number; perSide: boolean; cues: string[]; muscles: string[];
}

export interface GuidedRoutine {
  kind: 'warmup' | 'cooldown'; title: string; minutes: number; intro: string; moves: GuidedMove[]; tip?: string;
}

export interface ProgramSummary {
  id: number; slug: string; name: string; goal: Goal; goalLabel: string; level: Level; daysPerWeek: number;
  durationWeeks: number; noEquipment: boolean; description: string; color: string; muscles: string[]; active: boolean;
}

export interface ProgramWorkout {
  id: number; dayIndex: number; name: string; focus: string; estimatedMinutes: number; muscles: string[];
  exercises: PlannedExercise[];
}

export interface ProgramDetail { summary: ProgramSummary; workouts: ProgramWorkout[]; }

/** A workout routine the user built themselves */
export interface CustomWorkout {
  id: number; name: string; notes?: string; estimatedMinutes: number; muscles: string[];
  exercises: PlannedExercise[]; updatedAt: string;
}

export interface CustomExerciseInput {
  exerciseId: number; sets: number; repsMin?: number; repsMax?: number; durationSec?: number; restSec: number; notes?: string;
}

export interface WorkoutSummary {
  id: number; name: string; startedAt: string; finishedAt: string; durationMin: number; setCount: number;
  totalVolumeKg: number; caloriesBurned?: number; muscles: string[]; personalRecords: string[];
  /** quest rewards earned by this workout (only on the response to saving it) */
  rewards?: Rewards;
}

export interface WorkoutDetail { summary: WorkoutSummary; notes?: string; sets: SetEntry[]; }

export interface WorkoutStats {
  totalWorkouts: number; currentStreakDays: number; workoutsThisWeek: number;
  weeks: { weekStart: string; workouts: number; volumeKg: number }[];
  muscleSetsLast30Days: { muscle: string; displayName: string; sets: number }[];
}

export interface MuscleRecovery {
  muscle: string; displayName: string; recoveryPercent: number; setsLast7Days: number; weeklyTargetSets: number;
  lastTrained?: string;
}

export interface NextWorkout {
  source: 'PROGRAM' | 'SMART'; programId?: number; programWorkoutId?: number; name: string; reason: string;
  readinessPercent: number; focusMuscles: string[]; restMuscles: string[]; exercises: PlannedExercise[];
}

export interface FoodEntry {
  id: number; date: string; meal: Meal; name: string; portion?: string; calories: number; proteinG: number;
  carbsG: number; fatG: number; fiberG: number; source: FoodSource; confidence?: number;
}

export interface FoodEntryInput {
  date?: string; meal: Meal; name: string; portion?: string; calories: number; proteinG: number; carbsG: number;
  fatG: number; fiberG: number; source: FoodSource; confidence?: number;
}

export interface AnalyzedFoodItem {
  name: string; portion: string; grams: number; calories: number; proteinG: number; carbsG: number;
  fatG: number; fiberG: number; confidence: number;
}

export interface FoodItem {
  id: number; name: string; portion: string; calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number;
  /** catalog section, e.g. BREAD, RICE, DAL (absent for foods from the user's own history) */
  group?: string;
}

/** One guess from the food scanner: the dish it saw, how sure it is (0-1) and the FitForge food it is logged as */
export interface ScanGuess { label: string; score: number; food?: FoodItem }

/** Quick picks for a meal: what the user usually logs then, and common dishes for that meal */
export interface FoodSuggestions { usual: FoodItem[]; common: FoodItem[] }

export interface MacroTargets { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number; waterMl: number; }
export interface MacroTotals { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number; }

export interface NutrientGap {
  nutrient: string; label: string; consumed: number; target: number; percent: number;
  status: 'LOW' | 'OK' | 'ON_TRACK' | 'OVER'; suggestion: string;
}

export interface DayNutrition {
  date: string; targets: MacroTargets; consumed: MacroTotals; remaining: MacroTotals;
  caloriesBurnedEstimate: number; gaps: NutrientGap[]; entries: FoodEntry[];
  /** water drunk that day */
  waterMl: number;
}

/** Water drunk on one day, against the daily goal */
export interface WaterDay { date: string; ml: number; goalMl: number }

/** One kind of activity outside the gym (walk, cricket, yoga...), with its MET value */
export interface ActivityKind { key: string; name: string; group: string; met: number }
export interface ActivityEntry { id: number; date: string; kind: string; name: string; minutes: number; kcal: number }
/** activities logged on one day; bonusKcal = the half of their calories added to that day's food budget */
export interface ActivityDay { date: string; entries: ActivityEntry[]; totalKcal: number; bonusKcal: number }

/** One day of the food diary: what was eaten and drunk, against that day's calorie budget */
export interface NutritionTrendDay {
  date: string; calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number; waterMl: number;
  /** calorie target plus that day's activity bonus */
  budget: number;
  /** anything eaten was logged that day */
  logged: boolean;
}
export interface NutritionTrend { targets: MacroTargets; days: NutritionTrendDay[] }

export interface DayCalories { date: string; calories: number; proteinG: number; targetCalories: number; targetProteinG: number; }

export interface Steps { date: string; steps: number; goal: number; distanceKm: number; calories: number; }

export interface Dashboard {
  greeting: string; date: string; nutrition: DayNutrition; steps: Steps; todaysWorkouts: WorkoutSummary[];
  nextWorkout: NextWorkout; recovery: MuscleRecovery[]; streakDays: number; workoutsThisWeek: number;
  weeklyWorkoutTarget: number; insights: string[];
}

export interface WeightPoint { date: string; weightKg: number; }

/** A workout about to be performed in the Active Workout screen. */
export interface ActivePlan {
  name: string;
  programWorkoutId?: number;
  /** one of the user's own routines */
  customWorkoutId?: number;
  exercises: PlannedExercise[];
  /** PENALTY = the make-up workout for a missed training day */
  kind?: 'NORMAL' | 'PENALTY';
}

/* ------------------------------------------------------------ quests & avatar ------------------------------------------------------------ */

export type StatKey = 'STR' | 'END' | 'AGI' | 'VIT';

/** The avatar: which of the two demo bodies shows every exercise, and how far training has developed it. */
export interface AvatarLook {
  sex: 'MALE' | 'FEMALE';
  /** 0..1 overall progress, grows with XP */
  evolution: number;
  /** 0..1 per muscle group, grows with the sets you log for it */
  growth: Record<string, number>;
}

export interface Rewards {
  xp: number;
  stats: Partial<Record<StatKey, number>>;
  levelBefore: number;
  levelAfter: number;
  rankAfter: string;
  evolutionBefore: number;
  evolutionAfter: number;
  /** muscle groups that grew on the avatar */
  grew: string[];
  questsCompleted: string[];
  penaltyCleared: boolean;
  /** plain-language "what this did for your avatar" lines */
  notes: string[];
}

export interface Quest {
  id: string;
  kind: 'MAIN' | 'SIDE' | 'PENALTY' | 'RECOVERY';
  title: string;
  detail: string;
  xp: number;
  done: boolean;
  /** what tapping the quest does */
  action?: 'WORKOUT' | 'PENALTY_WORKOUT' | 'WARMUP' | 'COOLDOWN' | 'CHECK';
  target?: number;
  unit?: string;
}

export interface GameState {
  level: number;
  rank: string;
  title: string;
  xp: number;
  xpIntoLevel: number;
  xpForLevel: number;
  stats: Record<StatKey, number>;
  trainingDay: boolean;
  quests: Quest[];
  penalties: { id: string; date: string; reason: string }[];
  penaltyPlan?: ActivePlan;
  questStreak: number;
  avatar: AvatarLook;
}
