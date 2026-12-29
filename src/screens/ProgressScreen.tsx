import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { Alert } from '../utils/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { Steps, WeightPoint, WorkoutStats, WorkoutSummary } from '../api/types';
import { useFocusedQuery, useRootNav } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { Button, Card, EmptyState, SectionLabel, styles } from '../components/ui';
import { BarChart } from '../components/Charts';
import { MuscleBalance, WeightTrend, WorkoutCalendar } from '../components/ProgressWidgets';
import { colors, font, muscleLabels, radius, space } from '../theme';
import { numOnly, bodyRange, fmtW, toKg, wNum, wUnit } from '../utils/units';
import { Stagger } from '../components/motion';
import { FoodCalendar, NutritionTrends } from '../components/FoodDiary';

export default function ProgressScreen() {
  const nav = useRootNav();
  const { width } = useWindowDimensions();
  const { profile, refreshProfile } = useAuth();
  const stats = useFocusedQuery<WorkoutStats>('/workouts/stats');
  const history = useFocusedQuery<WorkoutSummary[]>('/workouts?limit=30');
  const weights = useFocusedQuery<WeightPoint[]>('/profile/weight');
  const steps = useFocusedQuery<Steps[]>('/steps?days=7');
  const [weightInput, setWeightInput] = useState('');

  const refreshing = stats.refreshing || history.refreshing;
  const refreshAll = () => { stats.refresh(); history.refresh(); weights.refresh(); steps.refresh(); };

  const logWeight = async () => {
    const w = toKg(weightInput);
    if (w == null || w < 30 || w > 300) return Alert.alert(t('Enter a weight between {range}', { range: bodyRange() }));
    try {
      const pts = await api<WeightPoint[]>('/profile/weight', { method: 'POST', body: { weightKg: w } });
      weights.setData(pts);
      setWeightInput('');
      refreshProfile();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const s = stats.data;
  const muscleSets = s?.muscleSetsLast30Days ?? [];
  const w = weights.data ?? [];

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={colors.primary} />}
      >
<Stagger>
        <Text style={font.h1}>Progress</Text>

        {s && (
          <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.md }}>
            <HeroStat icon="barbell" value={s.totalWorkouts} label="workouts" color={colors.accent} />
            <HeroStat icon="calendar" value={s.workoutsThisWeek} label="this week" color={colors.primary} />
            <HeroStat icon="flame" value={s.currentStreakDays} label="day streak" color={colors.warning} />
          </View>
        )}

        <SectionLabel title="Training" />
        {s && (
          <Card>
            <CardTitle icon="calendar-outline" color={colors.primary} title="Workout calendar" />
            <WorkoutCalendar weeklyTarget={profile?.trainingDaysPerWeek} thisWeek={s.workoutsThisWeek} />
          </Card>
        )}
        {s && (
          <Card>
            <CardTitle icon="stats-chart-outline" color={colors.fiber} title={t('Weekly volume ({unit})', { unit: wUnit() })} />
            <BarChart
              data={s.weeks.map((wk, i) => ({ label: i === s.weeks.length - 1 ? 'Now' : '', value: wNum(wk.volumeKg), highlight: i === s.weeks.length - 1 }))}
              color={colors.fiber}
              formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)))}
              emptyText="Finish a workout to fill this chart."
            />
          </Card>
        )}

        {s && s.totalWorkouts > 0 && (
          <Card>
            <CardTitle icon="body-outline" color={colors.accent} title="Muscle balance · last 30 days" />
            <MuscleBalance muscleSets={muscleSets} />
          </Card>
        )}

        <SectionLabel title="Body" />
        <Card>
          <CardTitle
            icon="scale-outline"
            color={colors.primary}
            title="Body weight"
            right={profile?.targetWeightKg ? t('goal {w}', { w: fmtW(profile.targetWeightKg) }) : undefined}
          />
          <WeightTrend points={w} goalKg={profile?.targetWeightKg} width={width - space.lg * 4} />
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
            <TextInput
              value={weightInput}
              onChangeText={(v) => setWeightInput(numOnly(v, true, 6))}
              placeholder={t("Today's weight ({unit})", { unit: wUnit() })}
              placeholderTextColor={colors.faint}
              keyboardType="decimal-pad"
              style={[styles.input, { flex: 1 }]}
            />
            <Button title="Log" small onPress={logWeight} />
          </View>
        </Card>

        {steps.data && (
          <Card>
            <Text style={[font.h3, { marginBottom: space.md }]}>Steps · last 7 days</Text>
            <BarChart
              data={steps.data.map((d, i) => ({
                label: new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' }),
                value: d.steps,
                highlight: i === steps.data!.length - 1,
              }))}
              target={steps.data[0]?.goal}
              color={colors.steps}
              formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))}
              emptyText="No steps counted this week yet."
            />
            <Text style={[font.small, { marginTop: space.md }]}>
              Average {Math.round(steps.data.reduce((a, d) => a + d.steps, 0) / steps.data.length).toLocaleString()} steps/day ·
              goal hit {steps.data.filter((d) => d.steps >= d.goal).length}/7 days
            </Text>
          </Card>
        )}

        <SectionLabel title="Food diary" />
        <Card>
          <CardTitle icon="calendar-number-outline" color={colors.calories} title="Food calendar" />
          <FoodCalendar />
        </Card>
        <Card>
          <CardTitle icon="trending-up-outline" color={colors.protein} title="Calories & macros" />
          <NutritionTrends />
        </Card>

        <SectionLabel title="History" />
        {history.data && history.data.length === 0 && (
          <EmptyState icon="barbell-outline" title="No workouts yet" subtitle="Finish your first workout and it'll show up here." />
        )}
        {history.data?.map((h) => (
          <Card key={h.id} onPress={() => nav.navigate('WorkoutDetail', { id: h.id })}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={font.h3}>{h.name}</Text>
                <Text style={font.small}>
                  {new Date(h.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {h.durationMin} min · {h.setCount} sets · {Math.round(wNum(h.totalVolumeKg)).toLocaleString()} {wUnit()}
                </Text>
                <Text style={[font.tiny, { marginTop: 2 }]} numberOfLines={1}>{h.muscles.map((m) => muscleLabels[m] ?? m).join(' · ')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </View>
          </Card>
        ))}
      </Stagger>
</ScrollView>
    </SafeAreaView>
  );
}

/** big coloured stat tile at the top of Progress */
function HeroStat({ icon, value, label, color }: { icon: keyof typeof Ionicons.glyphMap; value: number; label: string; color: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: color + '1A', borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: color + '40' }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: color + '30', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <Text style={{ color: colors.text, fontSize: 24, fontWeight: '800' }}>{value}</Text>
      <Text style={[font.tiny, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

/** card heading with a tinted icon */
function CardTitle({ icon, color, title, right }: { icon: keyof typeof Ionicons.glyphMap; color: string; title: string; right?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.md }}>
      <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <Text style={[font.h3, { flex: 1 }]} numberOfLines={1}>{title}</Text>
      {!!right && <Text style={[font.tiny, { color: colors.warning, fontWeight: '700' }]}>{right}</Text>}
    </View>
  );
}
