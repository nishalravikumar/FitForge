import React, { useLayoutEffect, useState } from 'react';
import { ScrollView, View, Pressable } from 'react-native';
import { Text } from '../i18n/Text';
import { Alert } from '../utils/alert';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { ProgramDetail, ProgramWorkout, Profile } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useFocusedQuery } from '../hooks/useApi';
import type { StackProps } from '../navigation';
import { Button, Card, ErrorBanner, Loading, Pill, Stat, styles } from '../components/ui';
import { MuscleMap } from '../components/MuscleMap';
import { colors, font, space, titleCase } from '../theme';
import { Stagger } from '../components/motion';

export default function ProgramDetailScreen({ route, navigation }: StackProps<'ProgramDetail'>) {
  const { id } = route.params;
  const { setProfile } = useAuth();
  const { data, error, loading, reload } = useFocusedQuery<ProgramDetail>(`/programs/${id}`);
  const [busy, setBusy] = useState<number | 'activate' | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({ title: data?.summary.name ?? '' });
  }, [navigation, data]);

  if (loading && !data) return <Loading />;
  if (error || !data) return <View style={styles.content}><ErrorBanner message={error ?? 'Not found'} onRetry={reload} /></View>;

  const p = data.summary;

  const activate = async () => {
    setBusy('activate');
    try {
      const prof = await api<Profile>(p.active ? '/programs/deactivate' : `/programs/${p.id}/activate`, { method: 'POST' });
      setProfile(prof);
      reload();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setBusy(null);
    }
  };

  const start = async (w: ProgramWorkout) => {
    setBusy(w.id);
    try {
      const plan = await api<ProgramWorkout>(`/program-workouts/${w.id}/plan`);
      navigation.navigate('ActiveWorkout', { plan: { name: plan.name, programWorkoutId: plan.id, exercises: plan.exercises } });
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
<Stagger>
      <View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Pill text={p.goalLabel} color={p.color} />
          <Pill text={titleCase(p.level)} color={colors.muted} />
          {p.noEquipment && <Pill text="No equipment" color={colors.warning} />}
        </View>
        <Text style={[font.h1, { marginTop: space.sm }]}>{p.name}</Text>
        <Text style={[font.small, { marginTop: space.sm, lineHeight: 20 }]}>{p.description}</Text>
      </View>

      <Card>
        <View style={{ flexDirection: 'row' }}>
          <Stat label="days / week" value={p.daysPerWeek} />
          <Stat label="weeks" value={p.durationWeeks} />
          <Stat label="workouts" value={data.workouts.length} />
        </View>
      </Card>

      <Card>
        <Text style={[font.h3, { marginBottom: space.sm }]}>Muscles trained</Text>
        <MuscleMap primary={p.muscles} width={290} />
      </Card>

      <Button
        title={p.active ? 'Stop following this program' : 'Follow this program'}
        icon={p.active ? 'close-circle' : 'checkmark-circle'}
        variant={p.active ? 'ghost' : 'primary'}
        loading={busy === 'activate'}
        onPress={activate}
      />
      {!p.active && (
        <Text style={[font.tiny, { textAlign: 'center', marginTop: -8 }]}>
          Today's suggestion will follow this program's days in order.
        </Text>
      )}

      {data.workouts.map((w) => (
        <Card key={w.id}>
          <Pressable
            onPress={() => start(w)}
            accessibilityRole="button"
            accessibilityLabel={`Open day ${w.dayIndex + 1}, ${w.name}`}
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <View style={{ flex: 1 }}>
              <Text style={font.tiny}>DAY {w.dayIndex + 1}</Text>
              <Text style={font.h3}>{w.name}</Text>
              <Text style={font.small}>{w.focus} · ~{w.estimatedMinutes} min</Text>
            </View>
            <Button title="Open" small icon="chevron-forward" loading={busy === w.id} onPress={() => start(w)} />
          </Pressable>
          <View style={{ marginTop: space.md }}>
            {w.exercises.map((e, i) => (
              <Pressable
                key={`${e.exerciseId}-${i}`}
                onPress={() => navigation.navigate('ExerciseDetail', { id: e.exerciseId })}
                style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}
              >
                <Text style={{ color: colors.text, flex: 1 }}>{e.name}</Text>
                <Text style={{ color: colors.muted }}>
                  {e.sets} × {e.timed ? `${e.durationSec}s` : e.repsMin === e.repsMax ? e.repsMin : `${e.repsMin}–${e.repsMax}`}
                </Text>
                <Ionicons name="information-circle-outline" size={16} color={colors.faint} style={{ marginLeft: 8 }} />
              </Pressable>
            ))}
          </View>
        </Card>
      ))}
    </Stagger>
</ScrollView>
  );
}
