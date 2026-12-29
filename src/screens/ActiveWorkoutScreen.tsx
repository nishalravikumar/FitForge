import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '../i18n/Text';
import { Alert } from '../utils/alert';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { api } from '../api/client';
import type { Exercise, ExerciseAlternative, ExerciseSummary, PlannedExercise, WorkoutSummary } from '../api/types';
import type { StackProps } from '../navigation';
import { Button, Card, styles } from '../components/ui';
import { animateLayout, Bar, PressableScale, SlideUp, usePop } from '../components/motion';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { ExercisePicker } from '../components/ExercisePicker';
import { SwapSheet } from '../components/SwapSheet';
import { SwipeRow } from '../components/SwipeRow';
import { wasRoutineDone } from '../utils/routineEvents';
import { clearDraft, loadDraft, saveDraft, type DraftExercise, type DraftRow } from '../utils/workoutDraft';
import { colors, font, muscleLabels, radius, space } from '../theme';
import { JP } from '../utils/motivation';
import { nextRestQuote } from '../utils/restQuotes';
import { numOnly, convertTyped, toKg, units, wStr, wUnit } from '../utils/units';

type SetRow = DraftRow;
type ExState = DraftExercise & { showDemo: boolean };

let keySeq = 0;
const newKey = () => `ex-${Date.now().toString(36)}-${keySeq++}`;

function fromPlan(p: PlannedExercise): ExState {
  const n = Math.max(1, p.sets);
  // the weights saved with "Update workout" for each set, otherwise the progression's suggestion
  const saved = p.setWeights?.length ? p.setWeights : null;
  const weights = Array.from({ length: n }, (_, i) => {
    const w = saved ? saved[Math.min(i, saved.length - 1)] : p.suggestedWeightKg;
    return w != null ? wStr(w) : '';
  });
  return {
    ...p,
    key: newKey(),
    showDemo: false,
    plannedSets: n,
    remembered: !!p.swappedFrom,
    startWeights: weights,
    rows: weights.map((weight) => ({
      weight,
      reps: '',
      duration: p.durationSec != null ? String(p.durationSec) : '',
      done: false,
    })),
  };
}

/** a typed weight (in the user's unit) in kg */
const kg = (s: string | undefined) => toKg(s ?? '');
/** a typed weight as a number, in the user's unit */
const typedNum = (s: string | undefined) => {
  const v = parseFloat((s ?? '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};

/**
 * What the user changed compared with the workout as it started: exercises added, removed or reordered, the number
 * of sets, and the weights they lifted. Saved swaps don't count: they are already kept.
 */
function describeChanges(list: ExState[], original: PlannedExercise[]): string[] {
  const out: string[] = [];
  const matches = (e: ExState, p: PlannedExercise) =>
    p.exerciseId === e.exerciseId || (!!e.remembered && p.exerciseId === e.swappedFrom?.exerciseId);
  const added = list.filter((e) => !original.some((p) => matches(e, p)));
  const removed = original.filter((p) => !list.some((e) => matches(e, p)));
  if (added.length) out.push(`Added ${added.map((e) => e.name).join(', ')}`);
  if (removed.length) out.push(`Removed ${removed.map((p) => p.name).join(', ')}`);
  const kept = list.filter((e) => original.some((p) => matches(e, p)));
  const order = original.filter((p) => kept.some((e) => matches(e, p)));
  if (kept.some((e, i) => !matches(e, order[i]))) out.push('New exercise order');
  for (const e of kept) {
    const p = original.find((x) => matches(e, x))!;
    if (e.rows.length !== p.sets) out.push(`${e.name}: ${p.sets} → ${e.rows.length} sets`);
    if (e.timed) continue;
    const start = e.startWeights ?? [];
    const changed = e.rows.some((r, i) => r.done && kg(r.weight) !== kg(start[i]));
    if (changed) {
      const ws = e.rows.map((r) => typedNum(r.weight)).filter((w): w is number => w != null);
      if (ws.length) out.push(`${e.name}: ${ws.join(' / ')} ${wUnit()}`);
    }
  }
  return out;
}

const fmtClock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

/**
 * A workout: first a preview (all exercises, demos, swaps; the clock is stopped), then Start begins the timer and
 * logging. Progress is kept on the device the whole time, so leaving never loses it; leaving asks whether to keep
 * training, save, keep it for later or discard.
 */
export default function ActiveWorkoutScreen({ route, navigation }: StackProps<'ActiveWorkout'>) {
  const { plan, resume } = route.params;
  const allowLeave = useRef(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [exercises, setExercises] = useState<ExState[]>(() => (resume ? [] : plan.exercises.map(fromPlan)));
  const [restored, setRestored] = useState(!resume);
  const [now, setNow] = useState(Date.now());
  const [restEnd, setRestEnd] = useState<number | null>(null);
  // a new motivating or funny line each time a rest starts
  const [quote, setQuote] = useState(nextRestQuote);
  const resting = restEnd != null;
  useEffect(() => { if (resting) setQuote(nextRestQuote()); }, [resting]);
  const [hold, setHold] = useState<{ key: string; idx: number; end: number } | null>(null);
  const [picker, setPicker] = useState(false);
  const [swapFor, setSwapFor] = useState<ExState | null>(null);
  const [saving, setSaving] = useState(false);
  const routineToken = useRef(`${Date.now()}`);
  const [warmedUp, setWarmedUp] = useState(false);
  const muscles = [...new Set(exercises.flatMap((e) => e.primaryMuscles))];
  const started = startedAt != null;
  const startedRef = useRef(false);
  startedRef.current = started;

  // resuming a workout that was left earlier: bring back every set and the original start time
  useEffect(() => {
    if (!resume) return;
    loadDraft().then((d) => {
      if (d) {
        // weights were typed in the units of the time: convert if the setting changed since
        const from = d.unit ?? 'metric';
        // numOnly also cleans anything a past version let through (letters in a weight box)
        const conv = (s: string) => convertTyped(numOnly(s ?? '', true, 6), from, units);
        setExercises(d.exercises.map((e) => ({
          ...e, showDemo: false,
          startWeights: e.startWeights?.map(conv),
          rows: e.rows.map((r) => ({ ...r, weight: conv(r.weight) })),
        })));
        setStartedAt(d.startedAt);
        setWarmedUp(d.warmedUp);
      } else setExercises(plan.exercises.map(fromPlan));
      setRestored(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep the workout in progress on the device after every change (and when the app goes to the background)
  const latest = useRef({ exercises, startedAt, warmedUp });
  latest.current = { exercises, startedAt, warmedUp };
  const persist = () => {
    const l = latest.current;
    if (l.startedAt == null || allowLeave.current) return;
    saveDraft({
      plan, startedAt: l.startedAt, warmedUp: l.warmedUp, savedAt: Date.now(), unit: units,
      exercises: l.exercises.map(({ showDemo: _s, ...rest }) => rest),
    }).catch(() => {});
  };
  useEffect(() => {
    if (!restored) return;
    const t = setTimeout(persist, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercises, startedAt, warmedUp, restored]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') persist(); });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the warm-up screen reports back when it's finished
  useEffect(() => navigation.addListener('focus', () => {
    if (wasRoutineDone('warmup', routineToken.current)) setWarmedUp(true);
  }), [navigation]);

  const openRoutine = (kind: 'warmup' | 'cooldown') =>
    navigation.navigate('GuidedRoutine', { kind, muscles, name: plan.name, token: routineToken.current });

  // one ticking clock drives the elapsed timer, rest timer and hold timer: once a second normally, faster only while
  // a rest or hold countdown is on screen (every tick re-renders this screen)
  const fastTick = resting || hold != null;
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), fastTick ? 250 : 1000);
    return () => clearInterval(t);
  }, [fastTick]);

  useEffect(() => {
    if (restEnd && now >= restEnd) {
      setRestEnd(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    if (hold && now >= hold.end) {
      completeSet(hold.key, hold.idx, true);
      setHold(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  const doneCount = exercises.reduce((a, e) => a + e.rows.filter((r) => r.done).length, 0);
  const totalCount = exercises.reduce((a, e) => a + e.rows.length, 0);
  const volume = exercises.reduce(
    (a, e) => a + e.rows.filter((r) => r.done).reduce((v, r) => v + (parseFloat(r.weight) || 0) * (parseInt(r.reps, 10) || 0), 0),
    0,
  );
  const doneRef = useRef(0);
  doneRef.current = doneCount;

  const begin = () => {
    if (startedRef.current) return;
    const t = Date.now();
    startedRef.current = true;
    setStartedAt(t);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  /* ------------------------------------------------ leaving ------------------------------------------------ */
  const discard = async (then: () => void) => {
    allowLeave.current = true;
    await clearDraft().catch(() => {});
    then();
  };

  // Back / hardware back / swipe: preview leaves freely; a started workout asks what to do with it.
  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (e) => {
      if (allowLeave.current || !startedRef.current) return;
      e.preventDefault();
      const leave = () => navigation.dispatch(e.data.action);
      const buttons: Parameters<typeof Alert.alert>[2] = [
        { text: 'Keep training', style: 'cancel' },
      ];
      if (doneRef.current > 0) buttons.push({ text: `Save & exit (${doneRef.current} set${doneRef.current === 1 ? '' : 's'})`, onPress: () => finishOrAskRef.current() });
      buttons.push({
        text: 'Exit, resume later',
        onPress: () => { persist(); allowLeave.current = true; leave(); },
      });
      buttons.push({ text: 'Discard workout', style: 'destructive', onPress: () => discard(leave) });
      Alert.alert(
        'Leave this workout?',
        doneRef.current > 0
          ? 'Your sets and the timer are safe. Save the workout now, keep it to resume from the Today tab, or throw it away.'
          : 'The timer keeps running if you resume later from the Today tab.',
        buttons,
      );
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);

  /* ------------------------------------------------ sets ------------------------------------------------ */
  const update = (key: string, fn: (e: ExState) => ExState) =>
    setExercises((list) => list.map((e) => (e.key === key ? fn(e) : e)));

  const setField = (key: string, idx: number, field: keyof SetRow, value: string) =>
    update(key, (e) => ({ ...e, rows: e.rows.map((r, i) => (i === idx ? { ...r, [field]: value } : r)) }));

  function completeSet(key: string, idx: number, force = false) {
    begin();
    const current = exercises.find((x) => x.key === key);
    const willBeDone = force || !current?.rows[idx]?.done;
    const rest = willBeDone && current ? current.restSec : 0;
    update(key, (e) => {
      const row = e.rows[idx];
      if (!row) return e;
      const done = force ? true : !row.done;
      const filled: SetRow = {
        ...row,
        done,
        reps: e.timed ? row.reps : row.reps || String(e.repsMax ?? e.repsMin ?? 10),
        duration: e.timed ? row.duration || String(e.durationSec ?? 30) : row.duration,
      };
      // carry weight forward to the next empty set
      const rows = e.rows.map((r, i) => (i === idx ? filled : i > idx && !r.done && !r.weight && filled.weight ? { ...r, weight: filled.weight } : r));
      return { ...e, rows };
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (rest > 0) setRestEnd(Date.now() + rest * 1000);
    else if (!willBeDone) setRestEnd(null);
  }

  /** "Log set": tick the next set that isn't done yet (adding one if all are done). */
  const logNext = (e: ExState) => {
    const idx = e.rows.findIndex((r) => !r.done);
    if (idx >= 0) return completeSet(e.key, idx, true);
    const last = e.rows[e.rows.length - 1];
    const fresh = { weight: last?.weight ?? '', reps: last?.reps ?? '', duration: last?.duration ?? '', done: false };
    begin();
    animateLayout();
    update(e.key, (x) => ({ ...x, rows: [...x.rows, { ...fresh, done: true, reps: fresh.reps || String(x.repsMax ?? x.repsMin ?? 10) }] }));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (e.restSec > 0) setRestEnd(Date.now() + e.restSec * 1000);
  };

  const addSet = (key: string) => {
    animateLayout();
    update(key, (e) => {
      const last = e.rows[e.rows.length - 1];
      return { ...e, rows: [...e.rows, { weight: last?.weight ?? '', reps: '', duration: last?.duration ?? '', done: false }] };
    });
  };

  const removeSet = (key: string, idx: number) => {
    animateLayout();
    update(key, (e) => ({ ...e, rows: e.rows.length > 1 ? e.rows.filter((_, i) => i !== idx) : e.rows }));
  };

  const removeExercise = (ex: ExState) =>
    Alert.alert(`Remove ${ex.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { animateLayout(); setExercises((l) => l.filter((x) => x.key !== ex.key)); } },
    ]);

  const addExercise = (s: ExerciseSummary) => {
    setPicker(false);
    setExercises((l) => [
      ...l,
      fromPlan({
        exerciseId: s.id, name: s.name, pattern: s.pattern, equipment: s.equipment, primaryMuscles: s.primaryMuscles,
        timed: s.timed, sets: 3, repsMin: s.timed ? undefined : 8, repsMax: s.timed ? undefined : 12,
        durationSec: s.timed ? 30 : undefined, restSec: 90,
      }),
    ]);
  };

  /* ------------------------------------------------ swaps ------------------------------------------------ */
  /** Put `next` in the place of exercise `key`, keeping its set count, rep range and rest. */
  const replaceExercise = (key: string, next: Omit<PlannedExercise, 'sets' | 'repsMin' | 'repsMax' | 'durationSec' | 'restSec'>, remembered: boolean) =>
    setExercises((l) =>
      l.map((e) =>
        e.key !== key
          ? e
          : {
              ...fromPlan({ ...next, sets: e.rows.length, repsMin: e.repsMin, repsMax: e.repsMax, durationSec: e.durationSec, restSec: e.restSec, notes: e.notes }),
              plannedSets: e.plannedSets,
              remembered,
            },
      ),
    );

  const confirmClearSets = (e: ExState, then: () => void) => {
    if (!e.rows.some((r) => r.done)) return then();
    Alert.alert(`Swap ${e.name}?`, 'The sets you ticked for it will be cleared.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Swap', onPress: then },
    ]);
  };

  // No confirm dialog here: the swap sheet already warns when ticked sets will be cleared, and opening a dialog while
  // the sheet is closing could fail to show on Android, which dropped the swap.
  const applySwap = (target: ExState, alt: ExerciseAlternative, remember: boolean) => {
    setSwapFor(null);
    (async () => {
      const origin = target.swappedFrom ?? { exerciseId: target.exerciseId, name: target.name };
      const back = alt.id === origin.exerciseId;
      if (remember || (target.remembered && !back)) {
        try {
          await api(`/exercises/${origin.exerciseId}/swap`, { method: 'PUT', body: { toExerciseId: back ? null : alt.id } });
        } catch (err: any) {
          Alert.alert('Could not save the swap', err.message);
        }
      }
      replaceExercise(
        target.key,
        {
          exerciseId: alt.id, name: alt.name, pattern: alt.pattern, equipment: alt.equipment, primaryMuscles: alt.primaryMuscles,
          timed: alt.timed, suggestedWeightKg: alt.suggestedWeightKg, coachTip: alt.coachTip, swappedFrom: back ? undefined : origin,
        },
        !back && (remember || !!target.remembered),
      );
      // a hold timer or rest running for the old exercise no longer applies
      setHold((h) => (h && h.key === target.key ? null : h));
    })();
  };
  // stable callbacks for the sheets, so the clock tick doesn't re-render them
  const applySwapRef = useRef(applySwap);
  applySwapRef.current = applySwap;
  const swapForRef = useRef(swapFor);
  swapForRef.current = swapFor;
  const onSwapPicked = useCallback((alt: ExerciseAlternative, remember: boolean) => {
    const t = swapForRef.current;
    if (t) applySwapRef.current(t, alt, remember);
  }, []);
  const closeSwap = useCallback(() => setSwapFor(null), []);
  const addExerciseRef = useRef<(s: ExerciseSummary) => void>(addExercise);
  addExerciseRef.current = addExercise;
  const onPickExercise = useCallback((s: ExerciseSummary) => addExerciseRef.current(s), []);
  const closePicker = useCallback(() => setPicker(false), []);

  /** Go back to the program's original exercise (and forget a saved swap). */
  const revertSwap = (target: ExState) => {
    const origin = target.swappedFrom;
    if (!origin) return;
    confirmClearSets(target, async () => {
      try {
        const q = new URLSearchParams();
        if (target.repsMin != null) q.set('repsMin', String(target.repsMin));
        if (target.repsMax != null) q.set('repsMax', String(target.repsMax));
        if (target.durationSec != null) q.set('durationSec', String(target.durationSec));
        const [ex, s] = await Promise.all([
          api<Exercise>(`/exercises/${origin.exerciseId}`),
          api<{ suggestedWeightKg?: number; coachTip?: string }>(`/exercises/${origin.exerciseId}/suggestion?${q}`),
        ]);
        if (target.remembered) await api(`/exercises/${origin.exerciseId}/swap`, { method: 'PUT', body: { toExerciseId: null } });
        replaceExercise(
          target.key,
          { exerciseId: ex.id, name: ex.name, pattern: ex.pattern, equipment: ex.equipment, primaryMuscles: ex.primaryMuscles, timed: ex.timed, ...s },
          false,
        );
      } catch (err: any) {
        Alert.alert('Could not switch back', err.message);
      }
    });
  };

  /* ------------------------------------------------ save ------------------------------------------------ */
  const finish = async () => {
    const sets = latest.current.exercises.flatMap((e, order) =>
      e.rows
        .filter((r) => r.done)
        .map((r, i) => ({
          exerciseId: e.exerciseId,
          exerciseOrder: order,
          setNumber: i + 1,
          weightKg: r.weight ? toKg(r.weight) : null,
          reps: e.timed ? null : parseInt(r.reps, 10) || 0,
          durationSec: e.timed ? parseInt(r.duration, 10) || 0 : null,
          warmup: false,
        })),
    );
    if (sets.length === 0) {
      Alert.alert('No sets completed', 'Tick off or log at least one set to save this workout.');
      return;
    }
    const begun = latest.current.startedAt ?? Date.now();
    const finishedAt = new Date();
    if (finishedAt.getTime() - begun < 60_000) finishedAt.setTime(begun + 60_000);
    setSaving(true);
    try {
      const summary = await api<WorkoutSummary>('/workouts', {
        method: 'POST',
        body: {
          programWorkoutId: plan.programWorkoutId ?? null,
          name: plan.name,
          kind: plan.kind ?? 'NORMAL',
          warmedUp: latest.current.warmedUp,
          startedAt: new Date(begun).toISOString(),
          finishedAt: finishedAt.toISOString(),
          sets,
        },
      });
      allowLeave.current = true;
      await clearDraft().catch(() => {});
      navigation.replace('WorkoutComplete', { summary });
    } catch (e: any) {
      Alert.alert('Could not save', e.message);
    } finally {
      setSaving(false);
    }
  };

  /* ------------------------------------------------ keep the changes for next time? ------------------------------------------------ */
  // a workout that is repeated: a program day or one of the user's routines (not a smart pick, empty or penalty workout)
  const layoutKey = plan.kind === 'PENALTY' ? null
    : plan.programWorkoutId != null ? `p:${plan.programWorkoutId}`
      : plan.customWorkoutId != null ? `c:${plan.customWorkoutId}` : null;

  const saveLayoutThenFinish = async () => {
    try {
      await api('/layouts', {
        method: 'PUT',
        body: {
          key: layoutKey,
          exercises: latest.current.exercises.map((e) => ({
            exerciseId: e.exerciseId, sets: e.rows.length,
            weights: e.timed ? [] : e.rows.map((r) => kg(r.weight)),
            repsMin: e.repsMin, repsMax: e.repsMax, durationSec: e.durationSec, restSec: e.restSec, notes: e.notes,
          })),
        },
      });
    } catch (err: any) {
      Alert.alert('Could not update the workout', `${err.message}\nYour sets are still saved.`);
    }
    finish();
  };

  /** When the workout was changed, ask whether next time should use the changes or the setup it started with. */
  const finishOrAsk = () => {
    const changes = layoutKey && doneRef.current > 0 ? describeChanges(latest.current.exercises, plan.exercises) : [];
    if (!changes.length) return finish();
    const shown = changes.slice(0, 6).map((c) => `• ${c}`).join('\n') + (changes.length > 6 ? `\n• and ${changes.length - 6} more` : '');
    Alert.alert(
      `Update ${plan.name}?`,
      `You changed this workout today:\n${shown}\n\nUse these exercises, sets and weights the next time you do ${plan.name}, or keep the setup it had before? Today's sets are saved either way.`,
      [
        { text: 'Back to workout', style: 'cancel' },
        { text: 'Keep previous', onPress: () => finish() },
        { text: 'Update workout', onPress: () => { saveLayoutThenFinish(); } },
      ],
    );
  };

  const finishOrAskRef = useRef(finishOrAsk);
  finishOrAskRef.current = finishOrAsk;

  const confirmFinish = () => {
    const unfinished = totalCount - doneCount;
    if (unfinished > 0 && doneCount > 0) {
      Alert.alert('Finish workout?', `${unfinished} set(s) not ticked off. They won't be saved.`, [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Finish & save', onPress: finishOrAsk },
      ]);
    } else finishOrAsk();
  };

  const confirmFinishRef = useRef(confirmFinish);
  confirmFinishRef.current = confirmFinish;
  // only when something in the header changes (it used to be set on every clock tick)
  useLayoutEffect(() => {
    navigation.setOptions({
      title: plan.name,
      headerRight: () =>
        started ? (
          <Pressable onPress={() => confirmFinishRef.current()} hitSlop={10} accessibilityRole="button" style={{ backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill }}>
            <Text style={{ color: colors.primaryText, fontWeight: '800' }}>{saving ? 'Saving…' : 'Finish'}</Text>
          </Pressable>
        ) : null,
    });
  }, [navigation, plan.name, started, saving]);

  const elapsed = startedAt ? (now - startedAt) / 1000 : 0;
  const restLeft = restEnd ? (restEnd - now) / 1000 : 0;
  // how much of this rest is left, for the draining bar (±15 s stretches or shrinks the whole rest)
  const restFrom = useRef(0);
  if (!restEnd) restFrom.current = 0;
  else if (!restFrom.current) restFrom.current = Date.now();
  const restPct = restEnd ? Math.max(0, Math.min(100, ((restEnd - now) / Math.max(1, restEnd - restFrom.current)) * 100)) : 0;
  const plannedMin = Math.max(10, Math.round(exercises.reduce((a, e) => a + e.rows.length * ((e.durationSec ?? 40) + e.restSec), 0) / 60));
  const penalty = plan.kind === 'PENALTY';

  // the cards depend on the clock only through a running hold timer, so the ticking clock doesn't redraw them all
  const holdLeft = hold ? Math.ceil((hold.end - now) / 1000) : 0;
  const exerciseCards = useMemo(() => exercises.map((e, ei) => {
          const nextIdx = e.rows.findIndex((r) => !r.done);
          const doneHere = e.rows.filter((r) => r.done).length;
          const allDone = doneHere === e.rows.length;
          const repTarget = `${e.repsMin ?? ''}${e.repsMax && e.repsMax !== e.repsMin ? `–${e.repsMax}` : ''}`;
          return (
            <Card key={e.key} style={allDone ? { borderWidth: 1, borderColor: colors.primary + '55' } : undefined}>
              <Pressable onLongPress={() => removeExercise(e)} onPress={() => { animateLayout(260); setExercises((l) => l.map((x) => ({ ...x, showDemo: x.key === e.key ? !x.showDemo : false }))); }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {/* exercise number, turns into a tick when every set is done */}
                  <DoneBadge done={allDone} n={ei + 1} />
                  <View style={{ flex: 1 }}>
                    <Text style={font.h3} numberOfLines={2}>{e.name}</Text>
                    <Text style={font.tiny} numberOfLines={1}>{e.primaryMuscles.map((m) => muscleLabels[m] ?? m).join(' · ')}</Text>
                  </View>
                  <Pressable onPress={() => setSwapFor(e)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Swap ${e.name}`} style={iconBtn()}>
                    <Ionicons name="swap-horizontal" size={18} color={colors.accent} />
                  </Pressable>
                  <View style={[iconBtn(), { marginLeft: 6 }]} accessibilityLabel={e.showDemo ? 'Hide demo' : 'Show 3D demo'}>
                    <Ionicons name={e.showDemo ? 'chevron-up' : 'play'} size={16} color={colors.text} />
                  </View>
                </View>
                {/* the target at a glance, then progress through the sets */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md }}>
                  <MetaChip icon="layers-outline" text={String(e.rows.length)} />
                  <MetaChip icon="repeat" text={e.timed ? `${e.durationSec ?? 30}s` : repTarget || '–'} />
                  <MetaChip icon="time-outline" text={`${e.restSec}s`} />
                  <View style={{ flex: 1 }} />
                  <Text style={{ color: allDone ? colors.primary : colors.muted, fontWeight: '800', fontSize: 13 }}>{doneHere}/{e.rows.length}</Text>
                </View>
                <Bar pct={(doneHere / Math.max(1, e.rows.length)) * 100} height={4} color={colors.primary} track={colors.card2} style={{ marginTop: 8 }} />
              </Pressable>
              {e.swappedFrom && (
                <Text style={[font.tiny, { marginTop: 4 }]}>
                  ⇄ Swapped from {e.swappedFrom.name}{e.remembered ? ' (saved)' : ''} ·{' '}
                  <Text style={{ color: colors.accent, fontWeight: '700' }} onPress={() => revertSwap(e)}>Use original</Text>
                </Text>
              )}
              {e.showDemo && (
                <View style={{ alignItems: 'center', marginTop: space.md }}>
                  <ExerciseAnimation variant={e.exerciseId} size={220} />
                  <Text style={{ color: colors.accent, marginTop: 6 }} onPress={() => navigation.navigate('ExerciseDetail', { id: e.exerciseId })}>
                    Full instructions →
                  </Text>
                </View>
              )}
              {e.coachTip && (
                <View style={{ backgroundColor: colors.card2, borderRadius: radius.sm, padding: 10, marginTop: space.md }}>
                  <Text style={{ color: colors.text, fontSize: 13 }}>🎯 {e.coachTip}</Text>
                </View>
              )}

              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, marginBottom: 6, paddingHorizontal: 6 }}>
                <Text style={[font.tiny, { width: 36, textAlign: 'center', fontWeight: '700' }]}>SET</Text>
                {!e.timed && <Text style={[font.tiny, { flex: 1, textAlign: 'center', fontWeight: '700' }]}>{wUnit().toUpperCase()}</Text>}
                <Text style={[font.tiny, { flex: 1, textAlign: 'center', fontWeight: '700' }]}>{e.timed ? 'SECONDS' : 'REPS'}</Text>
                <View style={{ width: 44 }} />
              </View>
              {e.rows.map((r, i) => {
                const holding = hold && hold.key === e.key && hold.idx === i;
                const extra = i >= e.plannedSets;
                const isNext = i === nextIdx && started;
                return (
                  <SwipeRow key={i} onDelete={() => removeSet(e.key, i)} enabled={e.rows.length > 1} style={{ marginBottom: 6 }}>
                    <View
                      style={{
                        flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 6, borderRadius: radius.md,
                        borderWidth: 1, borderColor: isNext ? colors.primary + '80' : 'transparent',
                        backgroundColor: r.done ? colors.doneBg : isNext ? colors.activeBg : colors.card,
                      }}
                    >
                      {/* set number badge */}
                      <View style={{ width: 36, alignItems: 'center' }}>
                        <View style={{
                          width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
                          backgroundColor: r.done ? colors.primary + '30' : extra ? colors.warning + '25' : colors.card2,
                        }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: r.done ? colors.primary : extra ? colors.warning : colors.muted }}>{i + 1}</Text>
                        </View>
                      </View>
                      {!e.timed && (
                        <TextInput
                          value={r.weight}
                          onChangeText={(v) => setField(e.key, i, 'weight', numOnly(v, true, 6))}
                          keyboardType="decimal-pad"
                          placeholder={e.equipment === 'BODYWEIGHT' ? 'BW' : '–'}
                          placeholderTextColor={colors.faint}
                          style={cellStyle(r.done)}
                          accessibilityLabel={`Set ${i + 1} weight`}
                        />
                      )}
                      {e.timed ? (
                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                          <TextInput
                            value={holding ? String(Math.ceil((hold!.end - now) / 1000)) : r.duration}
                            onChangeText={(v) => setField(e.key, i, 'duration', numOnly(v, false, 4))}
                            keyboardType="number-pad"
                            editable={!holding}
                            style={[cellStyle(r.done), holding ? { color: colors.primary } : null]}
                            accessibilityLabel={`Set ${i + 1} seconds`}
                          />
                          {!r.done && (
                            <Pressable
                              hitSlop={8}
                              accessibilityLabel={holding ? 'Stop hold timer' : 'Start hold timer'}
                              onPress={() => {
                                begin();
                                setHold(holding ? null : { key: e.key, idx: i, end: Date.now() + (parseInt(r.duration, 10) || 30) * 1000 });
                              }}
                            >
                              <Ionicons name={holding ? 'stop-circle' : 'timer-outline'} size={24} color={colors.accent} />
                            </Pressable>
                          )}
                        </View>
                      ) : (
                        <TextInput
                          value={r.reps}
                          onChangeText={(v) => setField(e.key, i, 'reps', numOnly(v, false, 3))}
                          keyboardType="number-pad"
                          placeholder={String(e.repsMax ?? e.repsMin ?? '')}
                          placeholderTextColor={colors.faint}
                          style={cellStyle(r.done)}
                          accessibilityLabel={`Set ${i + 1} reps`}
                        />
                      )}
                      {extra && !r.done ? (
                        <Pressable onPress={() => removeSet(e.key, i)} hitSlop={6} style={{ width: 28, alignItems: 'center' }} accessibilityLabel={`Delete extra set ${i + 1}`}>
                          <Ionicons name="close" size={18} color={colors.faint} />
                        </Pressable>
                      ) : null}
                      {/* done toggle: a soft square, filled when the set is logged */}
                      <View style={{ width: 44, alignItems: 'center' }}>
                        <TickBox done={r.done} next={isNext} n={i + 1} onPress={() => completeSet(e.key, i)} />
                      </View>
                    </View>
                  </SwipeRow>
                );
              })}
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm, gap: space.sm }}>
                <PressableScale
                  onPress={() => addSet(e.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Add set to ${e.name}`}
                  style={{
                    height: 46, paddingHorizontal: 16, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center',
                    borderWidth: 1.5, borderColor: colors.border,
                  }}
                >
                  <Ionicons name="add" size={18} color={colors.text} />
                  <Text style={{ color: colors.text, fontWeight: '700', marginLeft: 4 }}>Set</Text>
                </PressableScale>
                <PressableScale
                  onPress={() => logNext(e)}
                  accessibilityRole="button"
                  accessibilityLabel={`Log set for ${e.name}`}
                  style={{
                    flex: 1, height: 46, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
                    borderRadius: radius.md, backgroundColor: allDone ? colors.card2 : colors.primary,
                  }}
                >
                  <Text style={{ color: allDone ? colors.text : colors.primaryText, fontWeight: '800', fontSize: 15 }}>Log set</Text>
                  <View style={{ marginLeft: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: allDone ? colors.border : 'rgba(0,0,0,0.15)' }}>
                    <Text style={{ color: allDone ? colors.text : colors.primaryText, fontWeight: '800', fontSize: 12 }}>
                      {allDone ? '+1' : `${nextIdx + 1}/${e.rows.length}`}
                    </Text>
                  </View>
                </PressableScale>
              </View>
            </Card>
          );
        }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [exercises, started, hold, holdLeft]);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md, backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border }}>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <TopStat
            icon="stopwatch-outline"
            color={started ? colors.primary : colors.faint}
            value={fmtClock(elapsed)}
            label={started ? 'Time' : 'Not started'}
            a11y={started ? `Elapsed ${fmtClock(elapsed)}` : 'Timer not started'}
          />
          <TopStat icon="layers-outline" color={colors.accent} value={started ? `${doneCount}/${totalCount}` : String(totalCount)} label="Sets" />
          {started
            ? <TopStat icon="barbell-outline" color={colors.warning} value={`${Math.round(volume).toLocaleString()}`} label={wUnit()} />
            : <TopStat icon="time-outline" color={colors.warning} value={`~${plannedMin}`} label="min" />}
        </View>
        {started && totalCount > 0 && (
          <Bar pct={(doneCount / totalCount) * 100} height={4} color={colors.primary} track={colors.card2} style={{ marginTop: space.sm }} />
        )}
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: started ? 230 : 120 }]} keyboardShouldPersistTaps="handled">
        {penalty && (
          <Card style={{ borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.dangerBg }}>
            <Text style={[font.h3, { color: colors.danger }]}>⚠ PENALTY QUEST</Text>
            <Text style={[font.small, { color: colors.text, marginTop: 4 }]}>
              A training day was missed. Clear this short circuit to remove the penalty and protect your streak.
            </Text>
          </Card>
        )}
        {!started && exercises.length > 0 && (
          <Card style={{ borderWidth: 1, borderColor: colors.border }}>
            <Text style={font.h3}>Preview</Text>
            <Text style={[font.small, { marginTop: 4 }]}>
              Look through today's exercises, watch the 3D demos and swap anything your gym doesn't have. The timer starts when you press Start.
            </Text>
          </Card>
        )}
        {exercises.length > 0 && (
          <Pressable
            onPress={() => openRoutine('warmup')}
            accessibilityRole="button"
            accessibilityLabel={warmedUp ? 'Warm-up done, repeat warm-up' : 'Start the warm-up'}
            style={{
              flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: space.md,
              backgroundColor: warmedUp ? colors.doneBg : colors.card, borderWidth: 1, borderColor: warmedUp ? colors.primary : colors.warning,
            }}
          >
            <Text style={{ fontSize: 26, marginRight: space.md }}>{warmedUp ? '✅' : '🔥'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[font.h3, { color: warmedUp ? colors.primary : colors.warning }]}>{warmedUp ? 'Warmed up' : 'Warm up first · ~5 min'}</Text>
              <Text style={font.small}>
                {warmedUp ? 'Tap to repeat it.' : 'Guided 3D moves for today\'s muscles. Lowers injury risk and helps you lift more.'}
              </Text>
            </View>
            <Ionicons name={warmedUp ? 'refresh' : 'play'} size={22} color={warmedUp ? colors.primary : colors.warning} />
          </Pressable>
        )}
        {exercises.length === 0 && restored && (
          <Card>
            <Text style={font.h3}>Empty workout</Text>
            <Text style={[font.small, { marginTop: 4 }]}>Add exercises to start logging.</Text>
          </Card>
        )}
        {exerciseCards}

        <Button title="Add exercise" icon="add" variant="secondary" onPress={() => setPicker(true)} />
        {exercises.length > 0 && (
          <Button title="Cool-down stretches · ~5 min" icon="leaf-outline" variant="secondary" onPress={() => openRoutine('cooldown')} />
        )}
        <Text style={[font.tiny, { textAlign: 'center' }]}>
          Tip: tap an exercise for a 3D demo · Swap if the equipment is busy · swipe a set left to delete it · long-press an exercise to remove it
        </Text>
        {started && (
          <Button title="Discard workout" variant="ghost" onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs' as never))} />
        )}
      </ScrollView>

      {!started && restored && exercises.length > 0 && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.lg, paddingBottom: space.xl, paddingTop: space.sm, backgroundColor: colors.bg }}>
          <Text style={{ textAlign: 'center', color: colors.accent, fontWeight: '800', marginBottom: 6 }}>{penalty ? JP.penalty.jp : JP.start.jp} · {penalty ? JP.penalty.en : JP.start.en}</Text>
          <Button title={penalty ? 'Start penalty quest' : 'Start workout'} icon="play" onPress={begin} />
        </View>
      )}

      {started && restEnd && (
        <SlideUp style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: space.xl, backgroundColor: colors.accent, borderRadius: radius.lg, padding: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.onAccent, fontWeight: '600' }}>{JP.rest.jp} · Rest</Text>
              <Text style={{ color: colors.onAccent, fontWeight: '900', fontSize: 30 }}>{fmtClock(restLeft)}</Text>
            </View>
            <Pressable onPress={() => setRestEnd(restEnd - 15000)} style={restBtn}><Text style={restBtnText()}>−15</Text></Pressable>
            <Pressable onPress={() => setRestEnd(restEnd + 15000)} style={restBtn}><Text style={restBtnText()}>+15</Text></Pressable>
            <Pressable onPress={() => setRestEnd(null)} style={restBtn}><Text style={restBtnText()}>Skip</Text></Pressable>
          </View>
          <Text style={{ color: colors.onAccent, marginTop: space.sm, fontSize: 14, lineHeight: 19, fontStyle: quote.kind === 'calm' ? 'italic' : 'normal' }}>
            {quote.kind === 'fun' ? '😄 ' : quote.kind === 'calm' ? '🧘 ' : '🔥 '}{quote.text}
          </Text>
          <Bar pct={restPct} height={4} ms={260} color={colors.onAccent} track="rgba(0,0,0,0.12)" style={{ marginTop: space.sm }} />
        </SlideUp>
      )}

      <ExercisePicker visible={picker} onClose={closePicker} onPick={onPickExercise} />
      <SwapSheet
        exercise={swapFor}
        inProgram={plan.programWorkoutId != null}
        doneSets={swapFor ? swapFor.rows.filter((r) => r.done).length : 0}
        onClose={closeSwap}
        onSwap={onSwapPicked}
      />
    </KeyboardAvoidingView>
  );
}

const cellStyle = (done?: boolean) => ({
  // width/minWidth 0: on web <input> has an intrinsic width and would otherwise overflow the row.
  flex: 1, width: 0, minWidth: 0, marginHorizontal: 5, height: 38, paddingVertical: 0, borderRadius: 10,
  backgroundColor: done ? 'transparent' : colors.card2, color: done ? colors.primary : colors.text,
  textAlign: 'center' as const, fontSize: 16, fontWeight: '700' as const,
});
const iconBtn = () => ({ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center' } as const);

/** one of the three stats in the bar above the workout */
function TopStat({ icon, color, value, label, a11y }: { icon: keyof typeof Ionicons.glyphMap; color: string; value: string; label: string; a11y?: string }) {
  return (
    <View accessibilityLabel={a11y} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card2, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 10 }}>
      <Ionicons name={icon} size={18} color={color} />
      <View style={{ marginLeft: 8, flexShrink: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{value}</Text>
        <Text style={{ color: colors.muted, fontSize: 11 }} numberOfLines={1}>{label}</Text>
      </View>
    </View>
  );
}

/** the done box at the end of a set row: a soft square that pops when ticked */
function TickBox({ done, next, n, onPress }: { done: boolean; next: boolean; n: number; onPress: () => void }) {
  const pop = usePop(done);
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={6}
      scaleTo={0.88}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={done ? `Untick set ${n}` : `Tick set ${n}`}
      style={{
        width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
        backgroundColor: done ? colors.primary : 'transparent',
        borderWidth: done ? 0 : 1.5, borderColor: next ? colors.primary : colors.border,
      }}
    >
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Ionicons name="checkmark" size={20} color={done ? colors.primaryText : next ? colors.primary : colors.faint} />
      </Animated.View>
    </PressableScale>
  );
}

/** the exercise's number, turning into a tick (with a pop) once every set is done */
function DoneBadge({ done, n }: { done: boolean; n: number }) {
  const pop = usePop(done);
  return (
    <Animated.View style={{
      width: 38, height: 38, borderRadius: 12, marginRight: 12, alignItems: 'center', justifyContent: 'center',
      backgroundColor: done ? colors.primary : colors.accent + '22', transform: [{ scale: pop }],
    }}>
      {done
        ? <Ionicons name="checkmark" size={22} color={colors.primaryText} />
        : <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 16 }}>{n}</Text>}
    </Animated.View>
  );
}

/** small grey chip with an icon and a value: sets / reps / rest */
function MetaChip({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card2, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 }}>
      <Ionicons name={icon} size={13} color={colors.muted} />
      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginLeft: 4 }}>{text}</Text>
    </View>
  );
}
const restBtn = { backgroundColor: 'rgba(14,15,19,0.15)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, marginLeft: 6 };
const restBtnText = () => ({ color: colors.onAccent, fontWeight: '800' as const });
