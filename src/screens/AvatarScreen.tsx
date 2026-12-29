import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Text } from '../i18n/Text';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api/client';
import type { AvatarLook, GameState } from '../api/types';
import { Card, Chip, ErrorBanner, Loading } from '../components/ui';
import { TtfDemo } from '../components/ttf/TtfDemo';
import { AvatarPortrait } from '../components/AvatarPortrait';
import { setAvatarLook } from '../components/avatarStore';
import { colors, font, radius, space } from '../theme';
import { Stagger } from '../components/motion';
import { Gauge3D, growthColor, StatRadar } from '../components/Gauge3D';
import { MuscleLegend, MuscleMap } from '../components/MuscleMap';

const MUSCLES: [string, string][] = [
  ['CHEST', 'Chest'], ['SHOULDERS', 'Shoulders'], ['BICEPS', 'Biceps'], ['TRICEPS', 'Triceps'], ['LATS', 'Lats'],
  ['UPPER_BACK', 'Upper back'], ['TRAPS', 'Traps'], ['ABS', 'Abs'], ['QUADS', 'Quads'], ['HAMSTRINGS', 'Hamstrings'],
  ['GLUTES', 'Glutes'], ['CALVES', 'Calves'], ['FOREARMS', 'Forearms'],
];
/** exercises the preview can play on the chosen body */
const PREVIEW_MOVES: { value: string; label: string }[] = [
  { value: 'dumbbell-curl', label: 'Curl' }, { value: 'bodyweight-squat', label: 'Squat' }, { value: 'overhead-press', label: 'Press' }, { value: 'push-up', label: 'Push-up' },
];
const BODIES = [
  { sex: 'MALE' as const, label: 'Male' },
  { sex: 'FEMALE' as const, label: 'Female' },
];

/** Pick the body (male or female) that demonstrates every exercise, and see how your training adds up. */
export default function AvatarScreen() {
  const { width } = useWindowDimensions();
  const [g, setG] = useState<GameState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [move, setMove] = useState('dumbbell-curl');

  const load = useCallback(() => {
    api<GameState>('/game').then((s) => { setG(s); setErr(null); }).catch((e) => setErr(e.message));
  }, []);
  useFocusEffect(load);

  const update = async (patch: Partial<AvatarLook>) => {
    if (!g) return;
    setG({ ...g, avatar: { ...g.avatar, ...patch } }); // instant preview
    try {
      const look = await api<AvatarLook>('/game/avatar', { method: 'PUT', body: patch });
      setAvatarLook(look);
      setG((cur) => (cur ? { ...cur, avatar: look } : cur));
    } catch (e: any) {
      setErr(e.message);
    }
  };

  if (!g) return err ? <ErrorBanner message={err} onRetry={load} /> : <Loading />;
  const a = g.avatar;
  const size = Math.min(width - space.lg * 2, 340);
  const pct = Math.round(a.evolution * 100);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, paddingBottom: 60 }}>
<Stagger>
      {err && <ErrorBanner message={err} />}
      <View style={{ alignItems: 'center' }}>
        <TtfDemo key={move + a.sex} slug={move} sex={a.sex === 'FEMALE' ? 'female' : 'male'} size={size} playing forms={false} />
      </View>
      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: space.sm, flexWrap: 'wrap' }}>
        {PREVIEW_MOVES.map((m) => <Chip key={m.value} small label={m.label} active={move === m.value} onPress={() => setMove(m.value)} />)}
      </View>
      <View>
          <Text style={[font.h3, { marginTop: space.xl }]}>Your avatar</Text>
          <Text style={font.small}>This body demonstrates every exercise.</Text>
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
            {BODIES.map((b) => {
              const on = (a.sex === 'FEMALE' ? 'FEMALE' : 'MALE') === b.sex;
              return (
                <Pressable
                  key={b.sex}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={b.label}
                  onPress={() => update({ sex: b.sex })}
                  style={{
                    flex: 1, alignItems: 'center', padding: space.sm, borderRadius: radius.md, backgroundColor: colors.card,
                    borderWidth: 2, borderColor: on ? colors.primary : colors.border,
                  }}
                >
                  <AvatarPortrait size={96} sex={b.sex} />
                  <Text style={{ color: colors.text, fontWeight: '700', marginTop: 6 }}>{b.label}</Text>
                </Pressable>
              );
            })}
          </View>
      </View>

      <Card style={{ marginTop: space.md }}>
        <Text style={font.h3}>Evolution</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm }}>
          <Gauge3D value={a.evolution} size={128} color="#a855f7" label={`${pct}%`} sublabel={`Lv ${g.level}`} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <StatRadar stats={g.stats} size={130} color="#22d3ee" />
          </View>
        </View>
        <Text style={[font.small, { marginTop: space.sm }]}>
          Rank {g.rank} · {g.title}. Every workout earns XP and moves the ring forward.
        </Text>
        <Text style={[font.tiny, { marginTop: 4 }]}>
          STR heavy sets · END high reps, holds and cardio · AGI jumps and conditioning · VIT warm-ups, cool-downs and showing up
        </Text>
      </Card>

      <Card style={{ marginTop: space.md }}>
        <Text style={font.h3}>Muscle development</Text>
        <View style={{ marginTop: space.sm }}>
          <MuscleMap growth={a.growth} width={Math.min(width - space.lg * 4, 320)} />
          <MuscleLegend mode="growth" />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space.md, rowGap: space.sm }}>
          {[...MUSCLES].sort((x, y) => (a.growth[y[0]] ?? 0) - (a.growth[x[0]] ?? 0)).map(([m, label]) => {
            const v = a.growth[m] ?? 0;
            return (
              <View key={m} style={{ width: '25%', alignItems: 'center' }} accessible accessibilityLabel={`${label} ${Math.round(v * 100)}%`}>
                <Gauge3D value={v} size={54} color={growthColor(v)} label={`${Math.round(v * 100)}`} />
                <Text style={[font.tiny, { marginTop: 2 }]} numberOfLines={1}>{label}</Text>
              </View>
            );
          })}
        </View>
        <Text style={[font.tiny, { marginTop: space.sm }]}>About 240 working sets fully develops a muscle group.</Text>
      </Card>
    </Stagger>
</ScrollView>
  );
}
