export type Muscle =
  | 'CHEST' | 'SHOULDERS' | 'BICEPS' | 'TRICEPS' | 'FOREARMS' | 'ABS' | 'OBLIQUES' | 'TRAPS'
  | 'LATS' | 'UPPER_BACK' | 'LOWER_BACK' | 'GLUTES' | 'QUADS' | 'HAMSTRINGS' | 'CALVES';

/** display name, typical recovery hours after a hard session, and whether it is a large muscle group */
export const MUSCLES: Record<Muscle, { name: string; recoveryHours: number; large: boolean }> = {
  CHEST: { name: 'Chest', recoveryHours: 72, large: true },
  SHOULDERS: { name: 'Shoulders', recoveryHours: 48, large: true },
  BICEPS: { name: 'Biceps', recoveryHours: 48, large: false },
  TRICEPS: { name: 'Triceps', recoveryHours: 48, large: false },
  FOREARMS: { name: 'Forearms', recoveryHours: 36, large: false },
  ABS: { name: 'Abs', recoveryHours: 36, large: false },
  OBLIQUES: { name: 'Obliques', recoveryHours: 36, large: false },
  TRAPS: { name: 'Traps', recoveryHours: 48, large: false },
  LATS: { name: 'Lats', recoveryHours: 72, large: true },
  UPPER_BACK: { name: 'Upper back', recoveryHours: 72, large: true },
  LOWER_BACK: { name: 'Lower back', recoveryHours: 72, large: false },
  GLUTES: { name: 'Glutes', recoveryHours: 72, large: true },
  QUADS: { name: 'Quads', recoveryHours: 72, large: true },
  HAMSTRINGS: { name: 'Hamstrings', recoveryHours: 72, large: true },
  CALVES: { name: 'Calves', recoveryHours: 48, large: false },
};

/** enum order, used for stable sorting (same as the original server) */
export const MUSCLE_ORDER = Object.keys(MUSCLES) as Muscle[];

export const sortMuscles = (list: Iterable<Muscle>): Muscle[] => {
  const set = new Set(list);
  return MUSCLE_ORDER.filter((m) => set.has(m));
};
