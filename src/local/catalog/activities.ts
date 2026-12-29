/**
 * Activities logged outside the gym (walks, sports, classes, chores), each with its MET value: how many times more
 * energy it uses than sitting still. Values are rounded from the Compendium of Physical Activities (2024) for a
 * typical, moderate effort, so the calories they give are estimates, not measurements.
 *
 * Calories burned = MET × 3.5 × body weight (kg) ÷ 200 × minutes (the standard ACSM conversion).
 */
export type ActivityGroup = 'WALK_RUN' | 'CYCLE_SWIM' | 'SPORTS' | 'CLASSES' | 'EVERYDAY';

export interface ActivityDef { key: string; name: string; group: ActivityGroup; met: number }

export const ACTIVITY_GROUPS: { key: ActivityGroup; label: string; icon: string }[] = [
  { key: 'WALK_RUN', label: 'Walking & running', icon: 'walk-outline' },
  { key: 'CYCLE_SWIM', label: 'Cycling & swimming', icon: 'bicycle-outline' },
  { key: 'SPORTS', label: 'Sports', icon: 'tennisball-outline' },
  { key: 'CLASSES', label: 'Yoga, dance & classes', icon: 'body-outline' },
  { key: 'EVERYDAY', label: 'Everyday activity', icon: 'home-outline' },
];

export const ACTIVITIES: ActivityDef[] = [
  { key: 'walk-easy', name: 'Walking, easy pace', group: 'WALK_RUN', met: 3.0 },
  { key: 'walk-brisk', name: 'Brisk walking', group: 'WALK_RUN', met: 4.3 },
  { key: 'hiking', name: 'Hiking / trekking', group: 'WALK_RUN', met: 6.0 },
  { key: 'stairs', name: 'Climbing stairs', group: 'WALK_RUN', met: 8.0 },
  { key: 'jogging', name: 'Jogging (about 8 km/h)', group: 'WALK_RUN', met: 8.0 },
  { key: 'running', name: 'Running (about 10 km/h)', group: 'WALK_RUN', met: 9.8 },
  { key: 'running-fast', name: 'Running fast (about 12 km/h)', group: 'WALK_RUN', met: 11.5 },
  { key: 'cycling-easy', name: 'Cycling, easy', group: 'CYCLE_SWIM', met: 4.0 },
  { key: 'cycling', name: 'Cycling, moderate', group: 'CYCLE_SWIM', met: 8.0 },
  { key: 'swimming-easy', name: 'Swimming, easy', group: 'CYCLE_SWIM', met: 6.0 },
  { key: 'swimming', name: 'Swimming laps', group: 'CYCLE_SWIM', met: 8.3 },
  { key: 'cricket', name: 'Cricket', group: 'SPORTS', met: 4.8 },
  { key: 'football', name: 'Football', group: 'SPORTS', met: 7.0 },
  { key: 'badminton', name: 'Badminton', group: 'SPORTS', met: 5.5 },
  { key: 'tennis', name: 'Tennis', group: 'SPORTS', met: 7.3 },
  { key: 'table-tennis', name: 'Table tennis', group: 'SPORTS', met: 4.0 },
  { key: 'basketball', name: 'Basketball', group: 'SPORTS', met: 6.5 },
  { key: 'volleyball', name: 'Volleyball', group: 'SPORTS', met: 4.0 },
  { key: 'kabaddi', name: 'Kabaddi', group: 'SPORTS', met: 6.5 },
  { key: 'yoga', name: 'Yoga', group: 'CLASSES', met: 2.5 },
  { key: 'power-yoga', name: 'Power yoga', group: 'CLASSES', met: 4.0 },
  { key: 'pilates', name: 'Pilates', group: 'CLASSES', met: 3.0 },
  { key: 'dancing', name: 'Dancing', group: 'CLASSES', met: 5.0 },
  { key: 'zumba', name: 'Zumba / aerobics', group: 'CLASSES', met: 6.5 },
  { key: 'skipping', name: 'Skipping rope', group: 'CLASSES', met: 11.0 },
  { key: 'martial-arts', name: 'Martial arts', group: 'CLASSES', met: 5.3 },
  { key: 'stretching', name: 'Stretching', group: 'CLASSES', met: 2.3 },
  { key: 'housework', name: 'Housework (cleaning, mopping)', group: 'EVERYDAY', met: 3.3 },
  { key: 'gardening', name: 'Gardening', group: 'EVERYDAY', met: 3.8 },
  { key: 'playing-kids', name: 'Playing with children', group: 'EVERYDAY', met: 4.0 },
];

export const ACTIVITY_BY_KEY = new Map(ACTIVITIES.map((a) => [a.key, a]));

/** estimated calories for `minutes` of an activity at `met`, for someone weighing `kg` */
export const activityKcal = (met: number, kg: number, minutes: number) => Math.round(((met * 3.5 * kg) / 200) * minutes);
