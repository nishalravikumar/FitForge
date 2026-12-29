const DARK = {
  bg: '#0B0D12',
  card: '#151821',
  card2: '#1E222D',
  border: '#272C38',
  text: '#F2F4F8',
  muted: '#959CAE',
  faint: '#5D6476',
  /** emerald from the app icon */
  primary: '#2EDB7F',
  primaryText: '#05140C',
  /** links and highlights */
  accent: '#6EA8FF',
  danger: '#FF5C6C',
  warning: '#FFBE45',
  success: '#2EDB7F',
  protein: '#FF7A59',
  carbs: '#F5B83D',
  fat: '#3CCBC4',
  fiber: '#A78BFA',
  calories: '#2EDB7F',
  steps: '#6EA8FF',
  water: '#38BDF8',
  musclePrimary: '#FF5C6C',
  muscleSecondary: '#FF9F6B',
  body: '#272C38',
  /** a finished set or warm-up */
  doneBg: '#122419',
  /** the next set to do */
  activeBg: '#1A1F2B',
  /** a picked option */
  selectedBg: '#11251A',
  /** penalty quest card */
  dangerBg: '#2A1418',
  /** a "good news" card and its border */
  goodBg: '#10201A',
  goodBorder: '#1F4A33',
  warnBorder: '#4A3A1A',
  /** text on the accent colour (rest timer) */
  onAccent: '#0B0D12',
  /** an untrained muscle on the muscle map */
  idle: '#3A3F4C',
};

const LIGHT: typeof DARK = {
  bg: '#F4F6F9',
  card: '#FFFFFF',
  card2: '#EBEEF3',
  border: '#DCE0E8',
  text: '#141821',
  muted: '#5A6172',
  faint: '#9AA0AE',
  primary: '#12A35A',
  primaryText: '#FFFFFF',
  accent: '#2F6FE0',
  danger: '#D9343F',
  warning: '#B77400',
  success: '#12A35A',
  protein: '#E0562F',
  carbs: '#BD8500',
  fat: '#0E9A93',
  fiber: '#7353D6',
  calories: '#12A35A',
  steps: '#2F6FE0',
  water: '#0284C7',
  musclePrimary: '#E2383E',
  muscleSecondary: '#F07F3E',
  body: '#D6D9E1',
  doneBg: '#E1F5E9',
  activeBg: '#E8EEFB',
  selectedBg: '#E3F5EA',
  dangerBg: '#FCE8E9',
  goodBg: '#E6F6EC',
  goodBorder: '#B2DEC3',
  warnBorder: '#E8C98A',
  onAccent: '#FFFFFF',
  idle: '#C9CDD6',
};

export type ThemeMode = 'dark' | 'light';

/**
 * The current colours. Screens read them while drawing, so switching the theme changes this object in place and
 * the app redraws everything (see ThemeContext).
 */
export const colors: typeof DARK = { ...DARK };
export let themeMode: ThemeMode = 'dark';

export function applyTheme(mode: ThemeMode) {
  themeMode = mode;
  Object.assign(colors, mode === 'light' ? LIGHT : DARK);
}

export type Density = 'comfortable' | 'compact';
const SPACE: Record<Density, { xs: number; sm: number; md: number; lg: number; xl: number; xxl: number }> = {
  comfortable: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 },
  compact: { xs: 3, sm: 6, md: 9, lg: 12, xl: 18, xxl: 24 },
};
/** spacing; "Compact" layout tightens it (changed in place, the app redraws like a theme switch) */
export const space = { ...SPACE.comfortable };
export let density: Density = 'comfortable';
export function applyDensity(d: Density) {
  density = d === 'compact' ? 'compact' : 'comfortable';
  Object.assign(space, SPACE[density]);
}
const fs = (n: number) => (density === 'compact' ? Math.round(n * 0.92) : n);
export const radius = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 };

/** text styles; their colours follow the theme */
export const font = {
  get h1() { return { fontSize: fs(28), fontWeight: '800' as const, color: colors.text }; },
  get h2() { return { fontSize: fs(22), fontWeight: '700' as const, color: colors.text }; },
  get h3() { return { fontSize: fs(17), fontWeight: '700' as const, color: colors.text }; },
  get body() { return { fontSize: fs(15), color: colors.text }; },
  get small() { return { fontSize: fs(13), color: colors.muted, lineHeight: fs(18) }; },
  get tiny() { return { fontSize: 11, color: colors.muted }; },
};

/** 0% recovered = red, 50% = amber, 100% = green */
export function recoveryColor(pct: number): string {
  if (pct >= 85) return '#2EDB7F';
  if (pct >= 65) return '#C6F25A';
  if (pct >= 45) return '#FFC85C';
  if (pct >= 25) return '#FF9F6B';
  return '#FF5A5F';
}

export const goalLabels: Record<string, string> = {
  FAT_LOSS: 'Fat loss',
  MUSCLE_GAIN: 'Build muscle',
  STRENGTH: 'Get stronger',
  GENERAL_FITNESS: 'Stay fit',
};

export const muscleLabels: Record<string, string> = {
  CHEST: 'Chest', SHOULDERS: 'Shoulders', BICEPS: 'Biceps', TRICEPS: 'Triceps', FOREARMS: 'Forearms',
  ABS: 'Abs', OBLIQUES: 'Obliques', TRAPS: 'Traps', LATS: 'Lats', UPPER_BACK: 'Upper back',
  LOWER_BACK: 'Lower back', GLUTES: 'Glutes', QUADS: 'Quads', HAMSTRINGS: 'Hamstrings', CALVES: 'Calves',
};

export const equipmentLabels: Record<string, string> = {
  BARBELL: 'Barbell', DUMBBELL: 'Dumbbell', KETTLEBELL: 'Kettlebell', CABLE: 'Cable', MACHINE: 'Machine',
  BODYWEIGHT: 'Bodyweight', BAND: 'Band', CARDIO_MACHINE: 'Cardio',
};

export const titleCase = (s: string) =>
  s.toLowerCase().split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
