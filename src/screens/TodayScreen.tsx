import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { Alert } from '../utils/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { Dashboard, Steps } from '../api/types';
import { useFocusedQuery, useRootNav } from '../hooks/useApi';
import { useStepSync } from '../hooks/useStepSync';
import { Button, Card, ErrorBanner, Loading, Pill, SectionHeader, SectionLabel, styles } from '../components/ui';
import { Ring } from '../components/Ring';
import { MuscleLegend, MuscleMap } from '../components/MuscleMap';
import { colors, font, muscleLabels, recoveryColor, space } from '../theme';
import { mealForNow } from '../navigation';
import { useFocusEffect } from '@react-navigation/native';
import { QuestPanel } from '../components/QuestPanel';
import { clearDraft, loadDraft, type WorkoutDraft } from '../utils/workoutDraft';
import { usePrefs } from '../context/PrefsContext';
import { numOnly } from '../utils/units';
import { Stagger } from '../components/motion';
import { Bar } from '../components/motion';
import { WaterCard } from '../components/WaterCard';

/** "12 min", "3 h", "2 days" */
const since = (ms: number) => {
  const m = Math.max(1, Math.round((Date.now() - ms) / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h`;
  return `${Math.round(h / 24)} days`;
};

const doneSets = (dr: WorkoutDraft) => dr.exercises.reduce((a, e) => a + e.rows.filter((r) => r.done).length, 0);

export default function TodayScreen() {
  const nav = useRootNav();
  const { data, setData, error, loading, refreshing, refresh, reload } = useFocusedQuery<Dashboard>('/dashboard');
  const [showRecovery, setShowRecovery] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const focused = usePrefs().home === 'focused';
  const [stepsInput, setStepsInput] = useState<string | null>(null);
  const [draft, setDraft] = useState<WorkoutDraft | null>(null);
  useFocusEffect(useCallback(() => { loadDraft().then((dr) => setDraft(dr?.startedAt ? dr : null)); }, []));

  const { available } = useStepSync((s: Steps) => {
    setData((d) => (d ? { ...d, steps: s } : d));
  });

  if (!data && loading) return <SafeAreaView style={styles.screen}><Loading /></SafeAreaView>;

  const saveManualSteps = async () => {
    const n = parseInt(stepsInput ?? '', 10);
    if (!Number.isFinite(n) || n < 0) return;
    try {
      const s = await api<Steps>('/steps', { method: 'POST', body: { steps: n, source: 'MANUAL' } });
      setData((d) => (d ? { ...d, steps: s } : d));
      setStepsInput(null);
    } catch (e: any) {
      Alert.alert('Could not save steps', e.message);
    }
  };

  const startNext = () => {
    if (!data?.nextWorkout || data.nextWorkout.exercises.length === 0) return;
    nav.navigate('ActiveWorkout', {
      plan: {
        name: data.nextWorkout.name,
        programWorkoutId: data.nextWorkout.programWorkoutId ?? undefined,
        exercises: data.nextWorkout.exercises,
      },
    });
  };

  const d = data;
  const n = d?.nutrition;
  const heat = d ? Object.fromEntries(d.recovery.map((r) => [r.muscle, r.recoveryPercent])) : {};
  const lows = n?.gaps.filter((g) => g.status === 'LOW') ?? [];
  const caloriesLeft = n ? Math.round(n.remaining.calories) : 0;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
      >
<Stagger>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={font.small}>{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
            <Text style={[font.h1, { fontSize: 26 }]} numberOfLines={2}>{d?.greeting ?? 'Today'}</Text>
          </View>
          {d && (
            <View style={{ alignItems: 'center', backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 6, marginLeft: space.sm }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.warning }}>🔥 {d.streakDays}</Text>
              <Text style={font.tiny}>Streak</Text>
            </View>
          )}
        </View>

        {error && <ErrorBanner message={error} onRetry={reload} />}

        {/* Workout in progress (left with "Exit, resume later" or the app was closed) */}
        {draft && (
          <Card style={{ borderWidth: 1, borderColor: colors.warning }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="timer" size={22} color={colors.warning} />
              <View style={{ flex: 1, marginLeft: space.sm }}>
                <Text style={font.h3}>Workout in progress</Text>
                <Text style={font.small}>
                  {draft.plan.name} · {doneSets(draft)} set{doneSets(draft) === 1 ? '' : 's'} done · started {since(draft.startedAt)} ago
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
              <Button title="Resume workout" icon="play" style={{ flex: 1 }} onPress={() => nav.navigate('ActiveWorkout', { plan: draft.plan, resume: true })} />
              <Button
                title="Discard"
                variant="ghost"
                onPress={() =>
                  Alert.alert(t('Discard workout'), t('This cannot be undone.'), [
                    { text: t('Cancel'), style: 'cancel' },
                    { text: t('Discard'), style: 'destructive', onPress: () => clearDraft().then(() => setDraft(null)) },
                  ])
                }
              />
            </View>
          </Card>
        )}

        {d && n && (
          <>
            {/* Next workout (while one is in progress, the card above is today's plan) */}
            {!draft && <SectionLabel title="Today's plan" />}
            {!draft && <Card style={{ backgroundColor: colors.goodBg, borderWidth: 1, borderColor: colors.goodBorder }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Pill text={d.nextWorkout.source === 'PROGRAM' ? 'NEXT IN YOUR PROGRAM' : 'SUGGESTED FOR TODAY'} color={colors.primary} />
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="pulse" size={14} color={recoveryColor(d.nextWorkout.readinessPercent)} />
                  <Text style={{ color: recoveryColor(d.nextWorkout.readinessPercent), fontWeight: '700', marginLeft: 4 }}>
                    {d.nextWorkout.readinessPercent}% ready
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', marginTop: space.md }}>
                <View style={{ flex: 1, paddingRight: space.sm }}>
                  <Text style={[font.h2]}>{d.nextWorkout.name}</Text>
                  <Text style={[font.small, { marginTop: 6 }]} numberOfLines={2}>{d.nextWorkout.reason}</Text>
                  {d.nextWorkout.exercises.length > 0 && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                      <Ionicons name="barbell-outline" size={14} color={colors.text} />
                      <Text style={[font.small, { color: colors.text, marginLeft: 4 }]}>
                        {t('{n} exercises · {s} sets', { n: d.nextWorkout.exercises.length, s: d.nextWorkout.exercises.reduce((a, e) => a + e.sets, 0) })}
                      </Text>
                    </View>
                  )}
                </View>
                <MuscleMap primary={d.nextWorkout.focusMuscles} width={110} labels={false} />
              </View>
              {d.nextWorkout.exercises.length > 0 ? (
                <Button title="Start workout" icon="play" onPress={startNext} style={{ marginTop: space.md }} />
              ) : (
                <Button title="Browse programs" variant="secondary" onPress={() => nav.navigate('Tabs', { screen: 'Train' })} style={{ marginTop: space.md }} />
              )}
              {d.todaysWorkouts.length > 0 && (
                <Text style={{ color: colors.primary, marginTop: space.sm, fontWeight: '600' }}>
                  ✓ Done today: {d.todaysWorkouts.map((w) => w.name).join(', ')}
                </Text>
              )}
            </Card>}

            {!focused && <QuestPanel onStartWorkout={startNext} />}

            <SectionLabel title="Nutrition today" />
            {/* Rings + macros + logging, in one card */}
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                <Ring
                  progress={n.consumed.calories / (n.targets.calories + n.caloriesBurnedEstimate)}
                  label={String(Math.abs(caloriesLeft))}
                  sublabel={caloriesLeft >= 0 ? 'kcal left' : 'kcal over'}
                  caption="Calories"
                  color={colors.calories}
                />
                <Ring
                  progress={n.consumed.proteinG / n.targets.proteinG}
                  label={`${Math.round(n.consumed.proteinG)}g`}
                  sublabel={`of ${n.targets.proteinG}g`}
                  caption="Protein"
                  color={colors.protein}
                />
                <Pressable onLongPress={() => setStepsInput(String(d.steps.steps))} onPress={() => available === false && setStepsInput(String(d.steps.steps))}>
                  <Ring
                    progress={d.steps.steps / d.steps.goal}
                    label={d.steps.steps >= 1000 ? `${(d.steps.steps / 1000).toFixed(1)}k` : String(d.steps.steps)}
                    sublabel={`of ${(d.steps.goal / 1000).toFixed(0)}k`}
                    caption="Steps"
                    color={colors.steps}
                  />
                </Pressable>
              </View>
              <Text style={[font.tiny, { textAlign: 'center', marginTop: space.sm }]}>
                {available === false ? t('Tap Steps to enter them') : t('{km} km walked', { km: d.steps.distanceKm })}
              </Text>
              {stepsInput != null && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, gap: space.sm }}>
                  <TextInput
                    value={stepsInput}
                    onChangeText={(v) => setStepsInput(numOnly(v, false, 6))}
                    keyboardType="number-pad"
                    style={[styles.input, { flex: 1 }]}
                    placeholder={t("Steps today")}
                    placeholderTextColor={colors.faint}
                    autoFocus
                  />
                  <Button title="Save" small onPress={saveManualSteps} />
                  <Button title="Cancel" small variant="ghost" onPress={() => setStepsInput(null)} />
                </View>
              )}
              <View style={{ height: space.sm }} />
              {lows.length > 0 && (
                <Pressable
                  onPress={() => setShowTips(!showTips)}
                  style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.xs, padding: 10, borderRadius: 10, backgroundColor: colors.card2 }}
                >
                  <Ionicons name="alert-circle" size={18} color={colors.warning} />
                  <Text style={{ color: colors.text, fontWeight: '600', flex: 1, marginLeft: 8, fontSize: 13 }}>
                    {t("What you're missing today")} ({lows.length})
                  </Text>
                  <Ionicons name={showTips ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
                </Pressable>
              )}
              {showTips && lows.map((g) => (
                <View key={g.nutrient} style={{ marginTop: space.sm, paddingHorizontal: 4 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{g.label}: {g.percent}% of target</Text>
                  <Text style={[font.small, { marginTop: 2 }]}>{g.suggestion}</Text>
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
                <Button title="Snap meal" icon="camera" style={{ flex: 1 }} onPress={() => nav.navigate('FoodCapture', { meal: mealForNow() })} />
                <Button title="Add food" icon="search" variant="secondary" style={{ flex: 1 }} onPress={() => nav.navigate('FoodSearch', { meal: mealForNow() })} />
              </View>
              <Button title="Log activity" icon="bicycle" variant="ghost" small style={{ marginTop: space.sm }} onPress={() => nav.navigate('ActivityLog')} />
            </Card>

            <Card>
              <WaterCard
                date={d.date}
                ml={n.waterMl}
                goalMl={n.targets.waterMl}
                onChange={(ml) => setData((x) => (x ? { ...x, nutrition: { ...x.nutrition, waterMl: ml } } : x))}
              />
            </Card>

            <SectionLabel title="Body" />
            {/* Week + insights */}
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <View>
                  <Text style={font.small}>This week</Text>
                  <Text style={font.h2}>{d.workoutsThisWeek} / {d.weeklyWorkoutTarget} workouts</Text>
                </View>
                <Ionicons name="calendar-outline" size={22} color={colors.muted} />
              </View>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: space.md }}>
                {Array.from({ length: d.weeklyWorkoutTarget }).map((_, i) => (
                  <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < d.workoutsThisWeek ? colors.primary : colors.card2 }} />
                ))}
              </View>
              {d.insights.length > 0 && (
                <View style={{ marginTop: space.lg }}>
                  {d.insights.slice(0, 2).map((tip, i) => (
                    <View key={i} style={{ flexDirection: 'row', marginBottom: 8 }}>
                      <Ionicons name="sparkles" size={14} color={colors.accent} style={{ marginTop: 2, marginRight: 8 }} />
                      <Text style={{ color: colors.text, flex: 1 }}>{tip}</Text>
                    </View>
                  ))}
                </View>
              )}
            </Card>

            {/* Recovery */}
            {!focused && <Card>
              <SectionHeader title="Muscle recovery" icon="body-outline" action={showRecovery ? 'Hide list' : 'Details'} onAction={() => setShowRecovery(!showRecovery)} />
              <View style={{ marginTop: space.md }}>
                <MuscleMap heat={heat} width={290} />
                <MuscleLegend mode="recovery" />
              </View>
              {d.nextWorkout.restMuscles.length > 0 && (
                <Text style={[font.small, { marginTop: space.md }]}>
                  Let these rest: {d.nextWorkout.restMuscles.map((m) => muscleLabels[m] ?? m).join(', ')}
                </Text>
              )}
              {showRecovery && (
                <View style={{ marginTop: space.md }}>
                  {[...d.recovery].sort((a, b) => a.recoveryPercent - b.recoveryPercent).map((r) => (
                    <View key={r.muscle} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
                      <Text style={{ color: colors.text, width: 100 }}>{r.displayName}</Text>
                      <Bar pct={r.recoveryPercent} height={6} color={recoveryColor(r.recoveryPercent)} track={colors.card2} style={{ flex: 1, marginHorizontal: 8 }} />
                      <Text style={{ color: colors.muted, width: 92, textAlign: 'right', fontSize: 12 }}>
                        {r.recoveryPercent}% · {r.setsLast7Days}/{r.weeklyTargetSets} sets
                      </Text>
                    </View>
                  ))}
                  <Text style={[font.tiny, { marginTop: 4 }]}>Sets = working sets in the last 7 days vs. your weekly target.</Text>
                </View>
              )}
            </Card>}
          </>
        )}
      </Stagger>
</ScrollView>
    </SafeAreaView>
  );
}
