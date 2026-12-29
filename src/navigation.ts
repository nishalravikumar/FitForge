import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ActivePlan, Meal, WorkoutSummary } from './api/types';

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  ProgramDetail: { id: number };
  ExerciseDetail: { id: number };
  /** opens in preview mode (timer stopped); resume = continue the workout saved on the device */
  ActiveWorkout: { plan: ActivePlan; resume?: boolean };
  /** create (no id) or edit a custom workout */
  CustomWorkoutEdit: { id?: number } | undefined;
  WorkoutComplete: { summary: WorkoutSummary };
  /** guided warm-up (before) or cool-down stretches (after), tailored to the muscles trained */
  GuidedRoutine: { kind: 'warmup' | 'cooldown'; muscles: string[]; name?: string; token?: string; preset?: string };
  /** choose the avatar used in every 3D demo, see its evolution and stats */
  Avatar: undefined;
  WorkoutDetail: { id: number };
  FoodCapture: { meal?: Meal; date?: string };
  FoodSearch: { meal?: Meal; date?: string };
  /** log walks, sports, yoga and other activities outside the gym */
  ActivityLog: { date?: string } | undefined;
  Licences: undefined;
};

export type TabParamList = {
  Today: undefined;
  Train: undefined;
  /** date: open the diary on that day (from the Progress food calendar) */
  Nutrition: { date?: string } | undefined;
  Progress: undefined;
  Profile: undefined;
};

export type StackProps<T extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, T>;

/** Meal guess from the time of day */
export function mealForNow(): Meal {
  const h = new Date().getHours();
  if (h < 11) return 'BREAKFAST';
  if (h < 16) return 'LUNCH';
  if (h < 18) return 'SNACK';
  return 'DINNER';
}
