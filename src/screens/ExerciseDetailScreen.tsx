import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { Text } from '../i18n/Text';
import { api } from '../api/client';
import type { Exercise, ExerciseHistory } from '../api/types';
import type { StackProps } from '../navigation';
import { Card, ErrorBanner, Loading, Pill, Stat, styles } from '../components/ui';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { MuscleLegend, MuscleMap } from '../components/MuscleMap';
import { colors, equipmentLabels, font, muscleLabels, space, titleCase } from '../theme';
import { wStr, wUnit } from '../utils/units';
import { Stagger } from '../components/motion';

export default function ExerciseDetailScreen({ route, navigation }: StackProps<'ExerciseDetail'>) {
  const { id } = route.params;
  const { width } = useWindowDimensions();
  const [ex, setEx] = useState<Exercise | null>(null);
  const [history, setHistory] = useState<ExerciseHistory | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    api<Exercise>(`/exercises/${id}`).then(setEx).catch((e) => setError(e.message));
    api<ExerciseHistory>(`/exercises/${id}/history`).then(setHistory).catch(() => {});
  };
  useEffect(load, [id]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: ex?.name ?? '' });
  }, [navigation, ex]);

  if (error) return <View style={styles.content}><ErrorBanner message={error} onRetry={load} /></View>;
  if (!ex) return <Loading />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
<Stagger>
      <View style={{ alignItems: 'center' }}>
        <ExerciseAnimation variant={ex.id} mediaUrl={ex.mediaUrl} size={Math.min(width - space.lg * 2, 460)} />
        <Text style={[font.tiny, { marginTop: 6 }]}>Highlighted = working muscles</Text>
      </View>

      <View>
        <Text style={font.h1}>{ex.name}</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: space.sm, flexWrap: 'wrap' }}>
          <Pill text={equipmentLabels[ex.equipment] ?? ex.equipment} />
          <Pill text={titleCase(ex.difficulty)} color={colors.muted} />
          {ex.compound && <Pill text="Compound" color={colors.primary} />}
        </View>
      </View>

      <Card>
        <Text style={[font.h3, { marginBottom: space.sm }]}>Muscles worked</Text>
        <MuscleMap primary={ex.primaryMuscles} secondary={ex.secondaryMuscles} width={290} />
        <MuscleLegend mode="worked" />
        <Text style={[font.small, { marginTop: space.md }]}>
          <Text style={{ color: colors.musclePrimary, fontWeight: '700' }}>Primary: </Text>
          {ex.primaryMuscles.map((m) => muscleLabels[m] ?? m).join(', ')}
          {ex.secondaryMuscles.length > 0 && (
            <>
              {'\n'}
              <Text style={{ color: colors.muscleSecondary, fontWeight: '700' }}>Secondary: </Text>
              {ex.secondaryMuscles.map((m) => muscleLabels[m] ?? m).join(', ')}
            </>
          )}
        </Text>
      </Card>

      <Card>
        <Text style={[font.h3, { marginBottom: space.sm }]}>How to do it</Text>
        {ex.instructions.map((step, i) => (
          <View key={i} style={{ flexDirection: 'row', marginTop: space.sm }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center', marginRight: space.md }}>
              <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>{i + 1}</Text>
            </View>
            <Text style={{ color: colors.text, flex: 1, lineHeight: 21 }}>{step}</Text>
          </View>
        ))}
      </Card>

      {ex.tips.length > 0 && (
        <Card>
          <Text style={[font.h3, { marginBottom: space.sm }]}>Coaching tips</Text>
          {ex.tips.map((t, i) => (
            <Text key={i} style={{ color: colors.text, marginTop: 6, lineHeight: 21 }}>💡 {t}</Text>
          ))}
        </Card>
      )}

      {history && history.sessions.length > 0 && (
        <Card>
          <Text style={[font.h3, { marginBottom: space.md }]}>Your history</Text>
          <View style={{ flexDirection: 'row', marginBottom: space.md }}>
            {history.bestWeightKg != null && <Stat label="best weight" value={wStr(history.bestWeightKg)} unit={wUnit()} />}
            {history.bestEstimated1Rm != null && <Stat label="est. 1RM" value={wStr(history.bestEstimated1Rm)} unit={wUnit()} color={colors.primary} />}
            {history.bestReps != null && <Stat label="most reps" value={history.bestReps} />}
          </View>
          {history.sessions.slice(0, 6).map((s) => (
            <View key={s.sessionId} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: colors.border }}>
              <Text style={font.small}>{new Date(s.date).toLocaleDateString()}</Text>
              <Text style={{ color: colors.text, marginTop: 2 }}>
                {s.sets
                  .filter((x) => !x.warmup)
                  .map((x) => (x.durationSec ? `${x.durationSec}s` : `${x.weightKg != null ? wStr(x.weightKg) : 'BW'}×${x.reps ?? 0}`))
                  .join('   ')}
              </Text>
            </View>
          ))}
        </Card>
      )}
    </Stagger>
</ScrollView>
  );
}
