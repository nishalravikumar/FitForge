import React, { useLayoutEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '../i18n/Text';
import { Alert } from '../utils/alert';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { SetEntry, WorkoutDetail } from '../api/types';
import { useFocusedQuery } from '../hooks/useApi';
import type { StackProps } from '../navigation';
import { Card, ErrorBanner, Loading, Stat, styles } from '../components/ui';
import { MuscleMap } from '../components/MuscleMap';
import { colors, font, space } from '../theme';
import { wNum, wStr, wUnit } from '../utils/units';
import { t } from '../i18n';
import { Stagger } from '../components/motion';

export default function WorkoutDetailScreen({ route, navigation }: StackProps<'WorkoutDetail'>) {
  const { id } = route.params;
  const { data, error, loading, reload } = useFocusedQuery<WorkoutDetail>(`/workouts/${id}`);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: data?.summary.name ?? 'Workout',
      headerRight: () => (
        <Pressable
          hitSlop={10}
          onPress={() =>
            Alert.alert('Delete workout?', 'This cannot be undone.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete', style: 'destructive',
                onPress: async () => {
                  try {
                    await api(`/workouts/${id}`, { method: 'DELETE' });
                    navigation.goBack();
                  } catch (e: any) {
                    Alert.alert('Error', e.message);
                  }
                },
              },
            ])
          }
        >
          <Ionicons name="trash-outline" size={22} color={colors.danger} />
        </Pressable>
      ),
    });
  }, [navigation, data, id]);

  if (loading && !data) return <Loading />;
  if (error || !data) return <View style={styles.content}><ErrorBanner message={error ?? 'Not found'} onRetry={reload} /></View>;

  const s = data.summary;
  const groups: { name: string; exerciseId: number; sets: SetEntry[] }[] = [];
  data.sets.forEach((set) => {
    const g = groups.find((x) => x.exerciseId === set.exerciseId && groups[groups.length - 1] === x);
    if (g) g.sets.push(set);
    else groups.push({ name: set.exerciseName, exerciseId: set.exerciseId, sets: [set] });
  });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
<Stagger>
      <Text style={font.small}>
        {new Date(s.startedAt).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
      </Text>
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <Stat label="minutes" value={s.durationMin} />
          <Stat label="sets" value={s.setCount} />
          <Stat label={t('{unit} volume', { unit: wUnit() })} value={Math.round(wNum(s.totalVolumeKg)).toLocaleString()} />
          <Stat label="kcal" value={s.caloriesBurned ?? 0} />
        </View>
      </Card>
      <Card>
        <MuscleMap primary={s.muscles} width={290} />
      </Card>
      {groups.map((g, gi) => (
        <Card key={gi} onPress={() => navigation.navigate('ExerciseDetail', { id: g.exerciseId })}>
          <Text style={[font.h3, { color: colors.accent, marginBottom: space.sm }]}>{g.name}</Text>
          {g.sets.map((x, i) => (
            <View key={i} style={{ flexDirection: 'row', paddingVertical: 4 }}>
              <Text style={{ color: colors.muted, width: 40 }}>{x.setNumber}</Text>
              <Text style={{ color: colors.text }}>
                {x.durationSec ? `${x.durationSec} s` : `${x.weightKg != null ? `${wStr(x.weightKg)} ${wUnit()}` : 'Bodyweight'} × ${x.reps ?? 0}`}
              </Text>
            </View>
          ))}
        </Card>
      ))}
    </Stagger>
</ScrollView>
  );
}
