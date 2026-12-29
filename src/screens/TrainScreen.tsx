import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { CustomWorkout, Dashboard, Equipment, ExerciseSummary, Goal, Level, ProgramSummary } from '../api/types';
import { Alert } from '../utils/alert';
import { useFocusedQuery, useRootNav } from '../hooks/useApi';
import { useBackClose } from '../hooks/useBackClose';
import { Button, Card, Chip, EmptyState, ErrorBanner, Loading, Pill, Segmented, SectionLabel, styles } from '../components/ui';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { colors, equipmentLabels, font, goalLabels, muscleLabels, radius, space, titleCase } from '../theme';
import { usePrefs, type TrainLayout } from '../context/PrefsContext';
import { Stagger } from '../components/motion';

const MUSCLE_FILTERS = ['CHEST', 'UPPER_BACK', 'LATS', 'SHOULDERS', 'TRAPS', 'BICEPS', 'TRICEPS', 'FOREARMS', 'ABS', 'OBLIQUES', 'LOWER_BACK', 'QUADS', 'HAMSTRINGS', 'GLUTES', 'CALVES'];
/** the muscle tiles on the overview: the groups people look for most */
const MUSCLE_TILES = ['CHEST', 'LATS', 'SHOULDERS', 'BICEPS', 'TRICEPS', 'ABS', 'QUADS', 'HAMSTRINGS', 'GLUTES'];
const EQUIPMENT_FILTERS: Equipment[] = ['BODYWEIGHT', 'DUMBBELL', 'BARBELL', 'MACHINE', 'CABLE', 'KETTLEBELL', 'BAND', 'CARDIO_MACHINE'];
const LEVELS: Level[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];
export const LEVEL_COLORS: Record<Level, string> = { BEGINNER: '#1FB866', INTERMEDIATE: '#DDA000', ADVANCED: '#F0643C' };

type TrainTab = 'programs' | 'mine' | 'warmups' | 'exercises';
const TAB_TITLES: Record<TrainTab, string> = { programs: 'Programs', mine: 'My workouts', warmups: 'Warm-ups & cool-downs', exercises: 'Exercise library' };

/**
 * Train has two layouts, switched with the toggle by the title (or in Profile › Settings):
 * - Overview: one page with every section in short form, each with "See all" to its full list
 * - Tabs: the four full lists behind tabs
 */
export default function TrainScreen() {
  const { train, setTrain } = usePrefs();
  const [tab, setTab] = useState<TrainTab>('programs');
  // Overview only: a full list opened from "See all" (null = the overview itself)
  const [open, setOpen] = useState<{ tab: TrainTab; muscle?: string; search?: boolean } | null>(null);

  // Android back button closes a full list opened from the overview
  useBackClose(train === 'overview' && !!open, () => setOpen(null));

  const switchTo = (l: TrainLayout) => {
    if (l === train) return;
    if (l === 'tabs' && open) setTab(open.tab); // keep showing the list the user was in
    setOpen(null);
    setTrain(l);
  };

  const body = train === 'tabs'
    ? <List tab={tab} />
    : open
      ? <List tab={open.tab} muscle={open.muscle} search={open.search} />
      : <Overview open={(tab, extra) => setOpen({ tab, ...extra })} />;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {train === 'overview' && open ? (
            <Pressable onPress={() => setOpen(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Back to Train')} style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <Ionicons name="chevron-back" size={26} color={colors.text} />
              <Text style={[font.h2, { flexShrink: 1 }]} numberOfLines={1}>{TAB_TITLES[open.tab]}</Text>
            </Pressable>
          ) : (
            <Text style={[font.h1, { flex: 1 }]}>Train</Text>
          )}
          <LayoutToggle value={train} onChange={switchTo} />
        </View>
        {train === 'tabs' && (
          <View style={{ marginTop: space.md }}>
            <Segmented<TrainTab>
              options={[
                { value: 'programs', label: 'Programs' }, { value: 'mine', label: 'Mine' },
                { value: 'warmups', label: 'Warm-ups' }, { value: 'exercises', label: 'Exercises' },
              ]}
              value={tab}
              onChange={setTab}
            />
          </View>
        )}
      </View>
      {body}
    </SafeAreaView>
  );
}

/** two small icon buttons: one-page overview / tabs */
function LayoutToggle({ value, onChange }: { value: TrainLayout; onChange: (l: TrainLayout) => void }) {
  const item = (l: TrainLayout, icon: keyof typeof Ionicons.glyphMap, label: string) => {
    const on = value === l;
    return (
      <Pressable
        onPress={() => onChange(l)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={t(label)}
        hitSlop={4}
        style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm, backgroundColor: on ? colors.card2 : 'transparent' }}
      >
        <Ionicons name={icon} size={18} color={on ? colors.primary : colors.muted} />
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, padding: 3, borderWidth: 1, borderColor: colors.border }}>
      {item('overview', 'grid-outline', 'Overview layout')}
      {item('tabs', 'list-outline', 'Tabs layout')}
    </View>
  );
}

function List({ tab, muscle, search }: { tab: TrainTab; muscle?: string; search?: boolean }) {
  if (tab === 'programs') return <Programs />;
  if (tab === 'mine') return <MyWorkouts />;
  if (tab === 'warmups') return <WarmUps />;
  return <Exercises initialMuscle={muscle} autoFocus={search} />;
}

/* ───────────────────────────── Overview ───────────────────────────── */

type Preset = { id: string; kind: 'warmup' | 'cooldown'; title: string; description: string; emoji: string; muscles: string[]; minutes: number; moves: number };

function SeeAll({ onPress, label = 'See all' }: { onPress: () => void; label?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{label}</Text>
      <Ionicons name="chevron-forward" size={14} color={colors.accent} />
    </Pressable>
  );
}

function Overview({ open }: { open: (tab: TrainTab, extra?: { muscle?: string; search?: boolean }) => void }) {
  const nav = useRootNav();
  const dash = useFocusedQuery<Dashboard>('/dashboard');
  const programs = useFocusedQuery<ProgramSummary[]>('/programs');
  const mine = useFocusedQuery<CustomWorkout[]>('/custom-workouts');
  const presets = useFocusedQuery<Preset[]>('/routines/presets');
  const exercises = useFocusedQuery<ExerciseSummary[]>('/exercises');
  const [goal, setGoal] = useState<Goal | null>(null);
  const [starting, setStarting] = useState<number | null>(null);

  const next = dash.data?.nextWorkout;
  const active = programs.data?.find((p) => p.active);
  const shownPrograms = (programs.data ?? [])
    .filter((p) => !goal || p.goal === goal)
    .sort((a, b) => Number(b.active) - Number(a.active))
    .slice(0, 4);
  const muscleCount = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of exercises.data ?? []) for (const x of e.primaryMuscles) m[x] = (m[x] ?? 0) + 1;
    return m;
  }, [exercises.data]);
  const refreshing = dash.refreshing || programs.refreshing || mine.refreshing;
  const refresh = () => { dash.refresh(); programs.refresh(); mine.refresh(); presets.refresh(); exercises.refresh(); };
  const error = dash.error ?? programs.error ?? mine.error;

  const startMine = async (w: CustomWorkout) => {
    setStarting(w.id);
    try {
      const plan = await api<CustomWorkout>(`/custom-workouts/${w.id}/plan`);
      nav.navigate('ActiveWorkout', { plan: { name: plan.name, customWorkoutId: w.id, exercises: plan.exercises } });
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setStarting(null);
    }
  };
  const startNext = () => {
    if (!next || next.exercises.length === 0) return;
    nav.navigate('ActiveWorkout', { plan: { name: next.name, programWorkoutId: next.programWorkoutId ?? undefined, exercises: next.exercises } });
  };

  if (!dash.data && !programs.data && dash.loading) return <Loading />;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
    >
<Stagger>
      {error && <ErrorBanner message={error} onRetry={refresh} />}

      {/* a search box that opens the exercise library, ready to type */}
      <Pressable
        onPress={() => open('exercises', { search: true })}
        accessibilityRole="search"
        style={[styles.input, { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }]}
      >
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={{ color: colors.faint, marginLeft: 8, fontSize: 16 }}>Search exercises</Text>
      </Pressable>

      {/* ── Up next ── */}
      {next && next.exercises.length > 0 && (
        <Card style={{ borderWidth: 1.5, borderColor: (active?.color ?? colors.primary) + '88' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pill text={next.source === 'PROGRAM' ? 'NEXT IN YOUR PROGRAM' : 'SUGGESTED FOR TODAY'} color={active?.color ?? colors.primary} />
            <Text style={[font.tiny, { color: colors.primary, fontWeight: '700' }]}>{t('{n}% ready', { n: next.readinessPercent })}</Text>
          </View>
          <Text style={[font.h2, { marginTop: space.sm }]} numberOfLines={2}>{next.name}</Text>
          <Text style={[font.small, { marginTop: 2 }]}>
            {t('{n} exercises · {s} sets', { n: next.exercises.length, s: next.exercises.reduce((a, e) => a + e.sets, 0) })}
            {active ? ` · ${active.name}` : ''}
          </Text>
          {next.focusMuscles.length > 0 && (
            <Text style={[font.tiny, { marginTop: 4 }]} numberOfLines={1}>
              {next.focusMuscles.slice(0, 5).map((m) => muscleLabels[m] ?? m).join(' · ')}
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
            <Button title="Start workout" icon="play" onPress={startNext} style={{ flex: 1 }} />
            {active && <Button title="Program" icon="calendar-outline" variant="ghost" onPress={() => nav.navigate('ProgramDetail', { id: active.id })} />}
          </View>
        </Card>
      )}

      {/* ── Quick start ── */}
      <SectionLabel title="Quick start" />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <QuickTile icon="add" color={colors.primary} label="Empty workout" onPress={() => nav.navigate('ActiveWorkout', { plan: { name: 'Workout', exercises: [] } })} />
        <QuickTile icon="flame-outline" color={colors.warning} label="Warm-up" onPress={() => nav.navigate('GuidedRoutine', { kind: 'warmup', muscles: next?.focusMuscles ?? [], preset: next?.focusMuscles?.length ? undefined : 'full-body-warmup' })} />
        {/* with no workouts yet, "Build your own workout" right below does this */}
        {!!mine.data?.length && <QuickTile icon="create-outline" color={colors.accent} label="Build a workout" onPress={() => nav.navigate('CustomWorkoutEdit', {})} />}
      </View>

      {/* ── My workouts ── */}
      <SectionLabel title="My workouts" right={mine.data && mine.data.length > 0 ? <SeeAll onPress={() => open('mine')} /> : undefined} />
      {mine.data && mine.data.length === 0 ? (
        <Pressable
          onPress={() => nav.navigate('CustomWorkoutEdit', {})}
          accessibilityRole="button"
          style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radius.lg, padding: space.lg, flexDirection: 'row', alignItems: 'center' }}
        >
          <Ionicons name="add-circle-outline" size={26} color={colors.accent} />
          <View style={{ marginLeft: space.md, flex: 1 }}>
            <Text style={[font.body, { fontWeight: '700' }]}>Build your own workout</Text>
            <Text style={font.small}>Pick exercises, sets and rest. Saved on this phone.</Text>
          </View>
        </Pressable>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} style={{ marginHorizontal: -space.lg }}>
          <View style={{ width: space.lg - space.sm }} />
          {(mine.data ?? []).map((w) => (
            <Card key={w.id} onPress={() => nav.navigate('CustomWorkoutEdit', { id: w.id })} style={{ width: 230 }}>
              <Text style={font.h3} numberOfLines={1}>{w.name}</Text>
              <Text style={[font.small, { marginTop: 2 }]} numberOfLines={1}>
                {t('{n} exercises · ~{m} min', { n: w.exercises.length, m: w.estimatedMinutes })}
              </Text>
              <Text style={[font.tiny, { marginTop: 4 }]} numberOfLines={1}>
                {w.muscles.slice(0, 3).map((m) => muscleLabels[m] ?? m).join(' · ') || ' '}
              </Text>
              <Button title="Start" icon="play" small loading={starting === w.id} onPress={() => startMine(w)} style={{ marginTop: space.md }} />
            </Card>
          ))}
          <View style={{ width: space.lg - space.sm }} />
        </ScrollView>
      )}

      {/* ── Programs ── */}
      <SectionLabel title="Programs" right={<SeeAll onPress={() => open('programs')} />} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: -space.sm }}>
        <Chip small label="All" active={!goal} onPress={() => setGoal(null)} />
        {(Object.keys(goalLabels) as Goal[]).map((g) => (
          <Chip small key={g} label={goalLabels[g]} active={goal === g} onPress={() => setGoal(g)} />
        ))}
      </ScrollView>
      <Card style={{ paddingVertical: space.xs }}>
        {shownPrograms.length === 0 && <Text style={[font.small, { paddingVertical: space.md }]}>No programs match</Text>}
        {shownPrograms.map((p, i) => (
          <ProgramRow key={p.id} p={p} divider={i > 0} onPress={() => nav.navigate('ProgramDetail', { id: p.id })} />
        ))}
      </Card>

      {/* ── Warm-ups ── */}
      <SectionLabel title="Warm-ups & cool-downs" right={<SeeAll onPress={() => open('warmups')} />} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} style={{ marginHorizontal: -space.lg }}>
        <View style={{ width: space.lg - space.sm }} />
        {(presets.data ?? []).map((p) => {
          const c = p.kind === 'warmup' ? colors.warning : colors.accent;
          return (
            <Pressable
              key={p.id}
              onPress={() => nav.navigate('GuidedRoutine', { kind: p.kind, muscles: p.muscles, name: p.title, preset: p.id })}
              accessibilityRole="button"
              accessibilityLabel={p.title}
              style={({ pressed }) => ({ width: 150, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: colors.border + '99', borderTopWidth: 3, borderTopColor: c, opacity: pressed ? 0.8 : 1 })}
            >
              <Text style={{ fontSize: 24 }}>{p.emoji}</Text>
              <Text style={[font.body, { fontWeight: '700', marginTop: 6 }]} numberOfLines={2}>{p.title}</Text>
              <Text style={[font.tiny, { color: c, marginTop: 4, fontWeight: '700' }]}>
                {t('~{n} min', { n: p.minutes })} · {t(p.kind === 'warmup' ? 'Warm-up' : 'Cool-down')}
              </Text>
            </Pressable>
          );
        })}
        <View style={{ width: space.lg - space.sm }} />
      </ScrollView>

      {/* ── Exercise library ── */}
      <SectionLabel
        title="Exercise library"
        right={<SeeAll label={exercises.data ? t('All {n}', { n: exercises.data.length }) : t('See all')} onPress={() => open('exercises')} />}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {MUSCLE_TILES.map((m) => (
          <Pressable
            key={m}
            onPress={() => open('exercises', { muscle: m })}
            accessibilityRole="button"
            accessibilityLabel={muscleLabels[m]}
            style={({ pressed }) => ({ width: '31.5%', flexGrow: 1, backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: space.md, paddingHorizontal: space.sm, alignItems: 'center', borderWidth: 1, borderColor: colors.border + '99', opacity: pressed ? 0.75 : 1 })}
          >
            <Text style={[font.body, { fontWeight: '700' }]} numberOfLines={1}>{muscleLabels[m]}</Text>
            <Text style={font.tiny}>{t('{n} moves', { n: muscleCount[m] ?? 0 })}</Text>
          </Pressable>
        ))}
      </View>
    </Stagger>
</ScrollView>
  );
}

function QuickTile({ icon, color, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; color: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      style={({ pressed }) => ({ flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, paddingVertical: space.md, alignItems: 'center', borderWidth: 1, borderColor: colors.border + '99', opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <Text style={[font.small, { color: colors.text, fontWeight: '700', marginTop: 6, textAlign: 'center' }]} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

/** one program as a compact row: colour bar, name, level · days · weeks */
function ProgramRow({ p, divider, onPress, description }: { p: ProgramSummary; divider?: boolean; onPress: () => void; description?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={p.name}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, borderTopWidth: divider ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: p.color, marginRight: space.md }} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[font.body, { fontWeight: '700', flexShrink: 1 }]} numberOfLines={1}>{p.name}</Text>
          {p.active && <Ionicons name="checkmark-circle" size={16} color={colors.primary} style={{ marginLeft: 6 }} />}
        </View>
        <Text style={[font.small, { marginTop: 2 }]} numberOfLines={1}>
          <Text style={{ color: LEVEL_COLORS[p.level], fontWeight: '700' }}>{titleCase(p.level)}</Text>
          {' · '}{t('{n}×/week', { n: p.daysPerWeek })}{' · '}{t('{n} weeks', { n: p.durationWeeks })}
          {p.noEquipment ? ` · ${t('No equipment')}` : ''}
        </Text>
        {description && <Text style={[font.small, { marginTop: 4 }]} numberOfLines={2}>{p.description}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.faint} style={{ marginLeft: space.sm }} />
    </Pressable>
  );
}

/* ───────────────────────────── Full lists ───────────────────────────── */

/** Ready-made warm-ups and cool-downs, usable with any workout (custom ones included) or on their own. */
function WarmUps() {
  const nav = useRootNav();
  const { data, error, loading, reload } = useFocusedQuery<Preset[]>('/routines/presets');
  if (loading && !data) return <Loading />;
  const section = (kind: 'warmup' | 'cooldown') => (data ?? []).filter((p) => p.kind === kind);
  const card = (p: Preset, i: number) => {
    const c = p.kind === 'warmup' ? colors.warning : colors.accent;
    return (
      <Pressable
        key={p.id}
        onPress={() => nav.navigate('GuidedRoutine', { kind: p.kind, muscles: p.muscles, name: p.title, preset: p.id })}
        accessibilityRole="button"
        accessibilityLabel={p.title}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c + '22', alignItems: 'center', justifyContent: 'center', marginRight: space.md }}>
          <Text style={{ fontSize: 22 }}>{p.emoji}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[font.body, { fontWeight: '700' }]}>{p.title}</Text>
          <Text style={font.small} numberOfLines={2}>{p.description}</Text>
          <Text style={[font.tiny, { marginTop: 2, color: c, fontWeight: '700' }]}>{t('~{n} min', { n: p.minutes })} · {t('{n} moves', { n: p.moves })} · {t('no equipment')}</Text>
        </View>
        <Ionicons name="play-circle" size={30} color={c} />
      </Pressable>
    );
  };
  return (
    <ScrollView contentContainerStyle={styles.content}>
<Stagger>
      {error && <ErrorBanner message={error} onRetry={reload} />}
      <Text style={[font.small, { lineHeight: 19 }]}>
        Guided, follow-along routines with a 3D demo for every move. Do a warm-up before any workout (your own ones too) and a cool-down after.
      </Text>
      <SectionLabel title="Warm-ups" />
      <Card style={{ paddingVertical: space.xs }}>{section('warmup').map(card)}</Card>
      <SectionLabel title="Cool-downs & stretches" />
      <Card style={{ paddingVertical: space.xs }}>{section('cooldown').map(card)}</Card>
    </Stagger>
</ScrollView>
  );
}

/** The user's own routines: create, edit and start them. */
function MyWorkouts() {
  const nav = useRootNav();
  const { data, error, loading, refreshing, refresh, reload } = useFocusedQuery<CustomWorkout[]>('/custom-workouts');
  const [starting, setStarting] = useState<number | null>(null);

  const start = async (w: CustomWorkout) => {
    setStarting(w.id);
    try {
      const plan = await api<CustomWorkout>(`/custom-workouts/${w.id}/plan`);
      nav.navigate('ActiveWorkout', { plan: { name: plan.name, customWorkoutId: w.id, exercises: plan.exercises } });
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setStarting(null);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
    >
<Stagger>
      <Button title="Create a workout" icon="add" onPress={() => nav.navigate('CustomWorkoutEdit', {})} />
      {error && <ErrorBanner message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && data.length === 0 && (
        <EmptyState
          icon="create-outline"
          title="No custom workouts yet"
          subtitle="Build your own routine: choose exercises, sets, reps and rest. It's saved on this phone so you can start it any time."
        />
      )}
      {(data ?? []).map((w) => (
        <Card key={w.id}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={font.h3}>{w.name}</Text>
              <Text style={font.small}>
                {t('{n} exercises · {s} sets · ~{m} min', { n: w.exercises.length, s: w.exercises.reduce((a, e) => a + e.sets, 0), m: w.estimatedMinutes })}
              </Text>
            </View>
            <Pressable onPress={() => nav.navigate('CustomWorkoutEdit', { id: w.id })} hitSlop={10} accessibilityLabel={`${t('Edit')} ${w.name}`} style={{ padding: 4 }}>
              <Ionicons name="create-outline" size={22} color={colors.muted} />
            </Pressable>
          </View>
          {w.muscles.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.sm }}>
              {w.muscles.slice(0, 5).map((m) => <Pill key={m} text={muscleLabels[m] ?? m} color={colors.accent} />)}
            </View>
          )}
          <View style={{ marginTop: space.sm }}>
            {w.exercises.slice(0, 4).map((e, i) => (
              <Text key={`${e.exerciseId}-${i}`} style={[font.small, { color: colors.text, marginTop: 2 }]} numberOfLines={1}>
                {e.sets} × {e.timed ? `${e.durationSec}s` : e.repsMin === e.repsMax ? e.repsMin : `${e.repsMin}–${e.repsMax}`}  {e.name}
              </Text>
            ))}
            {w.exercises.length > 4 && <Text style={[font.tiny, { marginTop: 2 }]}>{t('+{n} more', { n: w.exercises.length - 4 })}</Text>}
          </View>
          {!!w.notes && <Text style={[font.small, { marginTop: space.sm, fontStyle: 'italic' }]} numberOfLines={2}>{w.notes}</Text>}
          <Button title="Start" icon="play" small loading={starting === w.id} onPress={() => start(w)} style={{ marginTop: space.md }} />
        </Card>
      ))}
    </Stagger>
</ScrollView>
  );
}

function Programs() {
  const nav = useRootNav();
  const [goal, setGoal] = useState<Goal | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const { data, error, loading, refreshing, refresh, reload } = useFocusedQuery<ProgramSummary[]>('/programs');
  const list = (data ?? []).filter((p) => (!goal || p.goal === goal) && (!level || p.level === level) && !p.active);
  const active = data?.find((p) => p.active);
  const showActive = active && (!goal || active.goal === goal) && (!level || active.level === level);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
    >
<Stagger>
      {error && <ErrorBanner message={error} onRetry={reload} />}
      <View style={{ gap: space.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Chip label="All" active={!goal} onPress={() => setGoal(null)} />
          {(Object.keys(goalLabels) as Goal[]).map((g) => (
            <Chip key={g} label={goalLabels[g]} active={goal === g} onPress={() => setGoal(g)} />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Chip small label="All levels" active={!level} onPress={() => setLevel(null)} color={colors.accent} />
          {LEVELS.map((l) => (
            <Chip small key={l} label={titleCase(l)} active={level === l} onPress={() => setLevel(l)} color={LEVEL_COLORS[l]} />
          ))}
        </View>
      </View>
      {loading && !data && <Loading />}
      {showActive && active && (
        <>
          <SectionLabel title="Your active program" />
          <Card style={{ paddingVertical: space.xs, borderWidth: 1.5, borderColor: active.color + '88' }}>
            <ProgramRow p={active} description onPress={() => nav.navigate('ProgramDetail', { id: active.id })} />
          </Card>
        </>
      )}
      {data && (
        <>
          <SectionLabel title={t('{n} programs', { n: list.length })} />
          {list.length === 0 ? (
            <EmptyState icon="filter" title="No programs match" subtitle="Try another goal or level." />
          ) : (
            <Card style={{ paddingVertical: space.xs }}>
              {list.map((p, i) => (
                <ProgramRow key={p.id} p={p} divider={i > 0} description onPress={() => nav.navigate('ProgramDetail', { id: p.id })} />
              ))}
            </Card>
          )}
        </>
      )}
      <Button
        title="Start an empty workout"
        icon="add"
        variant="ghost"
        onPress={() => nav.navigate('ActiveWorkout', { plan: { name: 'Workout', exercises: [] } })}
      />
    </Stagger>
</ScrollView>
  );
}

function Exercises({ initialMuscle, autoFocus }: { initialMuscle?: string; autoFocus?: boolean }) {
  const nav = useRootNav();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<string | null>(initialMuscle ?? null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const [moreFilters, setMoreFilters] = useState(false);
  const { data, error, loading, reload } = useFocusedQuery<ExerciseSummary[]>('/exercises');

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? []).filter(
      (e) => (!needle || e.name.toLowerCase().includes(needle)) && (!muscle || e.primaryMuscles.includes(muscle))
        && (!equipment || e.equipment === equipment) && (!level || e.difficulty === level),
    );
  }, [data, q, muscle, equipment, level]);
  const extra = (equipment ? 1 : 0) + (level ? 1 : 0);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={[styles.input, { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }]}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              autoFocus={autoFocus}
              placeholder={t('Search exercises')}
              placeholderTextColor={colors.faint}
              style={{ flex: 1, color: colors.text, paddingVertical: 8, marginLeft: 8, fontSize: 16 }}
            />
            {!!q && (
              <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel={t('Clear search')}>
                <Ionicons name="close-circle" size={18} color={colors.faint} />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => setMoreFilters((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={t('Filters')}
            style={{ width: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: moreFilters || extra ? colors.accent + '26' : colors.card, borderWidth: 1, borderColor: moreFilters || extra ? colors.accent : colors.border }}
          >
            <Ionicons name="options-outline" size={20} color={moreFilters || extra ? colors.accent : colors.muted} />
            {extra > 0 && (
              <View style={{ position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{extra}</Text>
              </View>
            )}
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space.md }}>
          <Chip label="All" active={!muscle} onPress={() => setMuscle(null)} />
          {/* a muscle picked on the overview goes first, so its highlighted chip is in view */}
          {(initialMuscle ? [initialMuscle, ...MUSCLE_FILTERS.filter((m) => m !== initialMuscle)] : MUSCLE_FILTERS).map((m) => (
            <Chip key={m} label={muscleLabels[m]} active={muscle === m} onPress={() => setMuscle(m)} />
          ))}
        </ScrollView>
        {moreFilters && (
          <View style={{ gap: space.sm, marginTop: space.sm }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Chip small label="Any equipment" active={!equipment} onPress={() => setEquipment(null)} color={colors.accent} />
              {EQUIPMENT_FILTERS.map((eq) => (
                <Chip small key={eq} label={equipmentLabels[eq]} active={equipment === eq} onPress={() => setEquipment(eq)} color={colors.accent} />
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row' }}>
              <Chip small label="All levels" active={!level} onPress={() => setLevel(null)} color={colors.accent} />
              {LEVELS.map((l) => (
                <Chip small key={l} label={titleCase(l)} active={level === l} onPress={() => setLevel(l)} color={LEVEL_COLORS[l]} />
              ))}
            </View>
          </View>
        )}
        {data && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm }}>
            <Text style={font.tiny}>{t('{n} of {total} exercises', { n: list.length, total: data.length })}</Text>
            {(muscle || extra > 0 || q) && (
              <Pressable onPress={() => { setMuscle(null); setEquipment(null); setLevel(null); setQ(''); }} hitSlop={8}>
                <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>Clear filters</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
      {error && <View style={{ padding: space.lg }}><ErrorBanner message={error} onRetry={reload} /></View>}
      {loading && !data ? (
        <Loading />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(e) => String(e.id)}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={10}
          windowSize={7}
          contentContainerStyle={{ padding: space.lg, gap: space.sm }}
          ListEmptyComponent={<EmptyState icon="search" title="No exercises found" />}
          renderItem={({ item }) => (
            <Pressable onPress={() => nav.navigate('ExerciseDetail', { id: item.id })} style={[styles.card, { flexDirection: 'row', alignItems: 'center', padding: space.sm }]}>
              <ExerciseAnimation variant={item.id} size={60} playing={false} />
              <View style={{ flex: 1, marginLeft: space.md }}>
                <Text style={[font.body, { fontWeight: '700' }]} numberOfLines={1}>{item.name}</Text>
                <Text style={font.small} numberOfLines={1}>
                  {item.primaryMuscles.map((m) => muscleLabels[m] ?? m).join(', ')} · {equipmentLabels[item.equipment]}
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: LEVEL_COLORS[item.difficulty], marginTop: 2 }}>{titleCase(item.difficulty)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
