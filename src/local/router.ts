/**
 * In-app "API": the screens still call api('/path'), but instead of an HTTP request the path is matched here and
 * handled by the on-device services. No network involved.
 */
import { ApiError } from '../api/errors';
import * as S from './services';
import { ready } from './store';
import * as R from './routines';
import * as G from './game';

const num = (q: URLSearchParams, k: string) => {
  const v = q.get(k);
  return v == null || v === '' ? undefined : Number(v);
};

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
type Handler = (m: RegExpMatchArray, q: URLSearchParams, body: any) => unknown | Promise<unknown>;

const routes: [Method, RegExp, Handler][] = [
  ['GET', /^\/profile$/, () => S.profile()],
  ['PUT', /^\/profile$/, (_m, _q, b) => S.updateProfile(b ?? {})],
  ['GET', /^\/profile\/weight$/, () => S.weightHistory()],
  ['POST', /^\/profile\/weight$/, (_m, _q, b) => S.logWeight(b)],

  ['GET', /^\/exercises$/, (_m, q) => S.searchExercises(q.get('q') ?? undefined, q.get('muscle') ?? undefined, q.get('equipment') ?? undefined, q.get('level') ?? undefined)],
  ['GET', /^\/exercises\/(\d+)$/, (m) => S.exercise(Number(m[1]))],
  ['GET', /^\/exercises\/(\d+)\/history$/, (m) => S.exerciseHistory(Number(m[1]))],
  ['GET', /^\/exercises\/(\d+)\/alternatives$/, (m, q) => S.alternatives(Number(m[1]), num(q, 'repsMin'), num(q, 'repsMax'), num(q, 'durationSec'))],
  ['GET', /^\/exercises\/(\d+)\/suggestion$/, (m, q) => S.suggestionFor(Number(m[1]), num(q, 'repsMin'), num(q, 'repsMax'), num(q, 'durationSec'))],
  ['PUT', /^\/exercises\/(\d+)\/swap$/, (m, _q, b) => S.setSwapPreference(Number(m[1]), b?.toExerciseId ?? null)],
  ['GET', /^\/routines\/presets$/, () => R.presets()],
  ['GET', /^\/routines\/(warmup|cooldown)$/, (m, q) => R.routine(m[1] as 'warmup' | 'cooldown', (q.get('muscles') ?? '').split(',').filter(Boolean), q.get('name') ?? undefined, q.get('preset') ?? undefined)],

  ['GET', /^\/game$/, () => G.state()],
  ['POST', /^\/game\/quests\/([\w-]+)\/done$/, (m) => G.completeSideQuest(m[1])],
  ['POST', /^\/game\/routine$/, (_m, _q, b) => G.routineDone(b?.kind)],
  ['PUT', /^\/game\/avatar$/, (_m, _q, b) => G.setAvatar(b ?? {})],

  ['GET', /^\/programs$/, (_m, q) => S.listPrograms(q.get('goal') ?? undefined, q.get('level') ?? undefined)],
  ['POST', /^\/programs\/deactivate$/, () => S.deactivateProgram()],
  ['GET', /^\/programs\/(\d+)$/, (m) => S.programDetail(Number(m[1]))],
  ['POST', /^\/programs\/(\d+)\/activate$/, (m) => S.activateProgram(Number(m[1]))],
  ['GET', /^\/program-workouts\/(\d+)\/plan$/, (m) => S.programWorkoutPlan(Number(m[1]))],

  ['GET', /^\/custom-workouts$/, () => S.listCustom()],
  ['PUT', /^\/layouts$/, (_m, _q, b) => S.saveLayout(b)],
  ['POST', /^\/custom-workouts$/, (_m, _q, b) => S.createCustom(b)],
  ['GET', /^\/custom-workouts\/(\d+)$/, (m) => S.getCustom(Number(m[1]))],
  ['GET', /^\/custom-workouts\/(\d+)\/plan$/, (m) => S.planCustom(Number(m[1]))],
  ['PUT', /^\/custom-workouts\/(\d+)$/, (m, _q, b) => S.updateCustom(Number(m[1]), b)],
  ['DELETE', /^\/custom-workouts\/(\d+)$/, (m) => S.deleteCustom(Number(m[1]))],

  ['POST', /^\/workouts$/, async (_m, _q, b) => G.onWorkout(await S.logWorkout(b), b)],
  ['GET', /^\/workouts$/, (_m, q) => S.listWorkouts(Number(q.get('limit') ?? 50))],
  ['GET', /^\/workouts\/stats$/, () => S.workoutStats()],
  ['GET', /^\/workouts\/month$/, (_m, q) => S.workoutsInMonth(q.get('m') ?? '')],
  ['GET', /^\/workouts\/(\d+)$/, (m) => S.workoutDetail(Number(m[1]))],
  ['DELETE', /^\/workouts\/(\d+)$/, (m) => S.deleteWorkout(Number(m[1]))],

  ['GET', /^\/recovery$/, () => S.recovery()],
  ['GET', /^\/recommendations\/next$/, () => S.nextWorkout()],

  ['GET', /^\/dashboard$/, () => S.dashboard()],
  // the same activity bonus as Today: half of what workouts, steps and other activities burned that day
  ['GET', /^\/nutrition\/day$/, (_m, q) => S.nutritionDay(q.get('date') ?? S.isoDate())],
  ['GET', /^\/nutrition\/trend$/, (_m, q) => S.nutritionTrend(q.get('from') ?? '', q.get('to') ?? '')],
  ['GET', /^\/water$/, (_m, q) => S.waterDay(q.get('date') ?? undefined)],
  ['POST', /^\/water$/, (_m, _q, b) => S.addWater(b)],
  ['GET', /^\/activities\/kinds$/, () => S.activityKinds()],
  ['GET', /^\/activities$/, (_m, q) => S.activitiesDay(q.get('date') ?? undefined)],
  ['POST', /^\/activities$/, (_m, _q, b) => S.logActivity(b)],
  ['DELETE', /^\/activities\/(\d+)$/, (m) => S.deleteActivity(Number(m[1]))],
  ['POST', /^\/nutrition\/entries$/, (_m, _q, b) => S.addFoods(b)],
  ['DELETE', /^\/nutrition\/entries\/(\d+)$/, (m) => S.deleteFood(Number(m[1]))],
  ['GET', /^\/nutrition\/foods$/, (_m, q) => S.searchFoods(q.get('q') ?? undefined, (q.get('meal') as any) || undefined)],
  ['POST', /^\/nutrition\/scan-match$/, (_m, _q, b) => S.matchScan(b)],
  ['POST', /^\/nutrition\/scan-learn$/, (_m, _q, b) => S.learnScan(b)],
  ['GET', /^\/nutrition\/foods\/suggest$/, (_m, q) => S.foodSuggestions((q.get('meal') as any) || undefined)],
  ['GET', /^\/nutrition\/week$/, () => S.nutritionWeek()],
  ['POST', /^\/nutrition\/analyze$/, () => {
    throw new ApiError('Photo analysis is not available in the on-device app. Add the food manually instead.', 503);
  }],

  ['POST', /^\/steps$/, (_m, _q, b) => S.recordSteps(b)],
  ['GET', /^\/steps$/, (_m, q) => S.stepsRange(Number(q.get('days') ?? 7))],
];

export async function handle(method: Method, url: string, body: unknown): Promise<unknown> {
  await ready();
  const [path, query = ''] = url.split('?');
  const q = new URLSearchParams(query);
  // clone the body so services never keep references to screen state
  const b = body === undefined ? undefined : JSON.parse(JSON.stringify(body));
  for (const [m, re, h] of routes) {
    if (m !== method) continue;
    const match = path.match(re);
    if (match) {
      const result = await h(match, q, b);
      // clone results too, so screens can't mutate the stored data by accident
      return result === undefined ? undefined : JSON.parse(JSON.stringify(result));
    }
  }
  throw new ApiError(`Not found: ${method} ${path}`, 404);
}
