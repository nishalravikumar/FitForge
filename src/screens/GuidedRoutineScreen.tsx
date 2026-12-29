import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../i18n/Text';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { api } from '../api/client';
import type { GuidedMove, GuidedRoutine } from '../api/types';
import type { StackProps } from '../navigation';
import { Button, Card, styles } from '../components/ui';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { markRoutineDone } from '../utils/routineEvents';
import { colors, font, muscleLabels, radius, space } from '../theme';
import { JP } from '../utils/motivation';

type Step = { move: GuidedMove; side?: 'Left side' | 'Right side' };
const READY_SEC = 5;

/** Guided warm-up / cool-down: a timed follow-along with a 3D demo and cues for every move. */
export default function GuidedRoutineScreen({ route, navigation }: StackProps<'GuidedRoutine'>) {
  const { kind, muscles, name, token, preset } = route.params;
  const [earned, setEarned] = useState<number | null>(null);
  const accent = kind === 'warmup' ? colors.warning : colors.accent;
  const [routine, setRoutine] = useState<GuidedRoutine | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<'ready' | 'work'>('ready');
  const [endAt, setEndAt] = useState(0);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const q = new URLSearchParams({ muscles: muscles.join(',') });
    if (name) q.set('name', name);
    if (preset) q.set('preset', preset);
    api<GuidedRoutine>(`/routines/${kind}?${q}`).then(setRoutine).catch((e) => setError(e.message));
  }, [kind, muscles, name, preset]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: kind === 'warmup' ? 'Warm-up' : 'Cool-down' });
  }, [navigation, kind]);

  const steps: Step[] = useMemo(
    () =>
      (routine?.moves ?? []).flatMap((m) =>
        m.perSide ? [{ move: m, side: 'Left side' as const }, { move: m, side: 'Right side' as const }] : [{ move: m }],
      ),
    [routine],
  );

  const running = started && !finished && pausedLeft == null;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [running]);

  const left = pausedLeft ?? Math.max(0, (endAt - now) / 1000);
  const step = steps[index];
  const total = phase === 'ready' ? READY_SEC : step?.move.durationSec ?? 1;

  const beginStep = (i: number, p: 'ready' | 'work') => {
    setIndex(i);
    setPhase(p);
    setPausedLeft(null);
    const sec = p === 'ready' ? READY_SEC : steps[i].move.durationSec;
    setEndAt(Date.now() + sec * 1000);
    setNow(Date.now());
  };

  const complete = () => {
    setFinished(true);
    markRoutineDone(kind, token);
    api<{ xp: number }>('/game/routine', { method: 'POST', body: { kind } }).then((r) => setEarned(r.xp)).catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const next = () => {
    if (index + 1 >= steps.length) return complete();
    // switching sides of the same move needs no "get ready" pause beyond a short one
    beginStep(index + 1, 'ready');
  };

  // advance when the clock runs out
  useEffect(() => {
    if (!running || left > 0) return;
    if (phase === 'ready') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      beginStep(index, 'work');
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      next();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, running]);

  const togglePause = () => {
    if (pausedLeft != null) {
      setEndAt(Date.now() + pausedLeft * 1000);
      setNow(Date.now());
      setPausedLeft(null);
    } else setPausedLeft(left);
  };

  const back = () => (index > 0 ? beginStep(index - 1, 'ready') : beginStep(0, 'ready'));
  const addTime = () => {
    if (pausedLeft != null) setPausedLeft(pausedLeft + 10);
    else setEndAt(endAt + 10_000);
  };

  if (error) {
    return (
      <View style={[styles.screen, { padding: space.lg }]}>
        <Text style={{ color: colors.danger }}>{error}</Text>
      </View>
    );
  }
  if (!routine) return <View style={[styles.screen, { justifyContent: 'center' }]}><ActivityIndicator color={colors.primary} /></View>;

  /* ---------------- finished ---------------- */
  if (finished) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { alignItems: 'stretch' }]}>
        <View style={{ alignItems: 'center', marginTop: space.xl }}>
          <Text style={{ fontSize: 60 }}>{kind === 'warmup' ? '🔥' : '🧘'}</Text>
          <Text style={[font.h1, { marginTop: space.sm, textAlign: 'center' }]}>{kind === 'warmup' ? 'Warmed up!' : 'Cool-down done'}</Text>
          <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 18, marginTop: 4, textAlign: 'center' }}>{kind === 'warmup' ? ` · ` : ` · `}</Text>
          <Text style={[font.small, { marginTop: 4, textAlign: 'center' }]}>{routine.moves.length} moves · about {routine.minutes} min</Text>
          {earned != null && earned > 0 && (
            <Text style={{ color: '#4FD1FF', fontWeight: '900', marginTop: space.sm, letterSpacing: 1 }}>QUEST REWARD +{earned} XP · +1 VIT</Text>
          )}
        </View>
        {routine.tip && (
          <Card style={{ borderWidth: 1, borderColor: accent }}>
            <Text style={{ color: colors.text }}>💡 {routine.tip}</Text>
          </Card>
        )}
        <Button title={kind === 'warmup' && token ? 'Back to my workout' : 'Done'} icon={kind === 'warmup' && token ? 'barbell' : 'checkmark'} onPress={() => navigation.goBack()} />
      </ScrollView>
    );
  }

  /* ---------------- overview ---------------- */
  if (!started) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Card>
          <Text style={[font.h2, { color: accent }]}>{routine.title}</Text>
          <Text style={[font.small, { marginTop: 2 }]}>
            About {routine.minutes} min · {routine.moves.length} moves · no equipment needed
          </Text>
          <Text style={{ color: colors.text, marginTop: space.sm, lineHeight: 20 }}>{routine.intro}</Text>
        </Card>
        <Button title={`Start ${kind === 'warmup' ? 'warm-up' : 'cool-down'}`} icon="play" onPress={() => { setStarted(true); beginStep(0, 'ready'); }} />
        {routine.moves.map((m, i) => (
          <Pressable
            key={m.slug}
            onPress={() => { setStarted(true); beginStep(steps.findIndex((s) => s.move.slug === m.slug), 'ready'); }}
            accessibilityRole="button"
            accessibilityLabel={`Start from ${m.name}`}
            style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.lg, padding: space.sm }}
          >
            <ExerciseAnimation variant={`move:${m.slug}`} size={64} playing={false} />
            <View style={{ flex: 1, marginLeft: space.md }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{i + 1}. {m.name}</Text>
              <Text style={font.small}>
                {m.durationSec}s{m.perSide ? ' each side' : ''}
                {m.muscles.length ? ` · ${m.muscles.slice(0, 3).map((x) => muscleLabels[x] ?? x).join(', ')}` : ''}
              </Text>
            </View>
          </Pressable>
        ))}
        {routine.tip && <Text style={[font.small, { textAlign: 'center' }]}>💡 {routine.tip}</Text>}
        <Button title="Skip" variant="ghost" onPress={() => navigation.goBack()} />
      </ScrollView>
    );
  }

  /* ---------------- player ---------------- */
  const upNext = steps[index + 1];
  const pct = Math.min(1, Math.max(0, 1 - left / total));
  const ready = phase === 'ready';
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { alignItems: 'stretch' }]}>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {steps.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < index ? accent : i === index ? accent + '88' : colors.border }} />
        ))}
      </View>
      <Text style={[font.tiny, { textAlign: 'center' }]}>
        MOVE {routine.moves.indexOf(step.move) + 1} OF {routine.moves.length}
      </Text>

      <View style={{ alignItems: 'center' }}>
        <Text style={[font.h2, { textAlign: 'center' }]}>{step.move.name}</Text>
        {step.side && <Text style={{ color: accent, fontWeight: '800', marginTop: 2 }}>{step.side}</Text>}
        <View style={{ marginTop: space.sm }}>
          <ExerciseAnimation variant={`move:${step.move.slug}`} size={250} />
        </View>
      </View>

      <View style={{ alignItems: 'center' }}>
        <Text style={{ color: ready ? colors.muted : accent, fontWeight: '800', letterSpacing: 1 }}>
          {pausedLeft != null ? 'PAUSED' : ready ? 'GET READY' : kind === 'cooldown' && step.move.pattern !== 'WALK' && step.move.pattern !== 'BREATHE_REACH' ? 'HOLD & BREATHE' : 'GO'}
        </Text>
        <Text style={{ color: colors.text, fontSize: 56, fontWeight: '900' }} accessibilityLabel={`${Math.ceil(left)} seconds left`}>
          {Math.ceil(left)}
        </Text>
        <View style={{ alignSelf: 'stretch', height: 8, backgroundColor: colors.card2, borderRadius: 4, overflow: 'hidden' }}>
          <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: ready ? colors.muted : accent }} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.md }}>
        <RoundBtn icon="play-skip-back" label="Previous move" onPress={back} />
        <RoundBtn icon={pausedLeft != null ? 'play' : 'pause'} label={pausedLeft != null ? 'Resume' : 'Pause'} onPress={togglePause} big color={accent} />
        <RoundBtn icon="play-skip-forward" label="Next move" onPress={next} />
      </View>
      <Pressable onPress={addTime} style={{ alignSelf: 'center' }} accessibilityRole="button" accessibilityLabel="Add 10 seconds">
        <Text style={{ color: colors.muted, fontWeight: '700' }}>＋10 s</Text>
      </Pressable>

      <Card>
        <Text style={[font.h3, { marginBottom: 6 }]}>How to do it</Text>
        {step.move.cues.map((c) => (
          <Text key={c} style={{ color: colors.text, marginTop: 4, lineHeight: 20 }}>• {c}</Text>
        ))}
      </Card>

      {upNext && (
        <Text style={[font.small, { textAlign: 'center' }]}>
          Up next: <Text style={{ color: colors.text, fontWeight: '700' }}>{upNext.move.name}{upNext.side ? ` (${upNext.side.toLowerCase()})` : ''}</Text>
        </Text>
      )}
      <Button title={`End ${kind === 'warmup' ? 'warm-up' : 'cool-down'}`} variant="ghost" onPress={() => navigation.goBack()} />
    </ScrollView>
  );
}

function RoundBtn({ icon, label, onPress, big, color }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; big?: boolean; color?: string }) {
  const s = big ? 68 : 52;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: s, height: s, borderRadius: s / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: big ? color : colors.card2, opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name={icon} size={big ? 32 : 22} color={big ? colors.primaryText : colors.text} />
    </Pressable>
  );
}
