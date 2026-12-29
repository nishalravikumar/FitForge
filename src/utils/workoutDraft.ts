/**
 * The workout in progress, kept on the device so leaving the screen, a phone call or the app being closed never
 * loses your logged sets or the timer. Cleared when the workout is saved or discarded.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ActivePlan, PlannedExercise } from '../api/types';
import type { UnitSystem } from './units';

export type DraftRow = { weight: string; reps: string; duration: string; done: boolean };
/** startWeights: each set's weight when the workout began, to tell what the user changed */
export type DraftExercise = PlannedExercise & { key: string; rows: DraftRow[]; plannedSets: number; remembered?: boolean; startWeights?: string[] };

export interface WorkoutDraft {
  plan: ActivePlan;
  exercises: DraftExercise[];
  /** epoch ms when Start was pressed */
  startedAt: number;
  warmedUp: boolean;
  savedAt: number;
  /** units the weights were typed in */
  unit?: UnitSystem;
}

const KEY = 'fitforge.local.draft';
let cache: WorkoutDraft | null | undefined;

export async function loadDraft(): Promise<WorkoutDraft | null> {
  if (cache !== undefined) return cache;
  try {
    const s = await AsyncStorage.getItem(KEY);
    cache = s ? (JSON.parse(s) as WorkoutDraft) : null;
  } catch {
    cache = null;
  }
  return cache;
}

export async function saveDraft(d: WorkoutDraft): Promise<void> {
  cache = d;
  await AsyncStorage.setItem(KEY, JSON.stringify(d));
}

export async function clearDraft(): Promise<void> {
  cache = null;
  await AsyncStorage.removeItem(KEY);
}
