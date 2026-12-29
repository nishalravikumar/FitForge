import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, Switch, View } from 'react-native';
import { Text } from '../i18n/Text';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { Equipment, ExerciseAlternative, PlannedExercise } from '../api/types';
import { Button, Chip, EmptyState, Pill, styles } from './ui';
import { animateLayout } from './motion';
import { ExerciseAnimation } from './ExerciseAnimation';
import { colors, equipmentLabels, font, muscleLabels, radius, space, titleCase } from '../theme';

const LEVEL_COLORS: Record<string, string> = { BEGINNER: '#1FB866', INTERMEDIATE: '#DDA000', ADVANCED: '#F0643C' };

/**
 * "Swap exercise": alternatives that train the same muscles, for when a machine or bar is taken or the gym doesn't
 * have it. Filter by the equipment you have, preview each option in 3D, and optionally remember the choice for
 * future sessions of the program.
 */
export const SwapSheet = React.memo(SwapSheetImpl);

function SwapSheetImpl({
  exercise, inProgram, doneSets = 0, onClose, onSwap,
}: {
  exercise: PlannedExercise | null;
  /** true when the workout comes from a program, so "always use this" makes sense */
  inProgram: boolean;
  /** sets already ticked for this exercise: swapping clears them, so the sheet says so up front */
  doneSets?: number;
  onClose: () => void;
  onSwap: (alt: ExerciseAlternative, remember: boolean) => void;
}) {
  const [list, setList] = useState<ExerciseAlternative[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [remember, setRemember] = useState(false);

  useEffect(() => {
    setList(null);
    setError(null);
    setEquipment(null);
    setOpen(null);
    setRemember(false);
    if (!exercise) return;
    const q = new URLSearchParams();
    if (exercise.repsMin != null) q.set('repsMin', String(exercise.repsMin));
    if (exercise.repsMax != null) q.set('repsMax', String(exercise.repsMax));
    if (exercise.durationSec != null) q.set('durationSec', String(exercise.durationSec));
    api<ExerciseAlternative[]>(`/exercises/${exercise.exerciseId}/alternatives?${q}`)
      .then(setList)
      .catch((e) => setError(e.message));
  }, [exercise]);

  const equipments = useMemo(() => [...new Set((list ?? []).map((a) => a.equipment))], [list]);
  const shown = useMemo(() => (list ?? []).filter((a) => !equipment || a.equipment === equipment), [list, equipment]);
  // one tap swaps once: a second tap while the sheet is closing must not swap again
  const picked = useRef(false);
  useEffect(() => { picked.current = false; }, [exercise]);
  const pick = (a: ExerciseAlternative) => {
    if (picked.current) return;
    picked.current = true;
    onSwap(a, remember);
  };

  return (
    <Modal visible={!!exercise} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.screen, { padding: space.lg }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={font.h2}>Swap exercise</Text>
            {exercise && (
              <Text style={font.small}>
                Instead of <Text style={{ color: colors.text, fontWeight: '700' }}>{exercise.name}</Text> · same muscles:{' '}
                {exercise.primaryMuscles.map((m) => muscleLabels[m] ?? m).join(', ')}
              </Text>
            )}
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <Ionicons name="close" size={28} color={colors.text} />
          </Pressable>
        </View>

        {equipments.length > 1 && (
          <View>
            <Text style={[font.tiny, { marginTop: space.md, marginBottom: 6 }]}>WHAT DOES YOUR GYM HAVE?</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Chip small label="Any equipment" active={!equipment} onPress={() => setEquipment(null)} color={colors.accent} />
              {equipments.map((eq) => (
                <Chip small key={eq} label={equipmentLabels[eq] ?? eq} active={equipment === eq} onPress={() => setEquipment(eq)} color={colors.accent} />
              ))}
            </ScrollView>
          </View>
        )}

        {inProgram && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, backgroundColor: colors.card, borderRadius: radius.md, padding: space.md }}>
            <Text style={{ color: colors.text, flex: 1 }}>Always use my pick in this program{'\n'}<Text style={font.tiny}>Otherwise it's just for today</Text></Text>
            <Switch value={remember} onValueChange={setRemember} trackColor={{ true: colors.primary, false: colors.border }} accessibilityLabel="Always use my pick" />
          </View>
        )}

        {doneSets > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, backgroundColor: colors.warning + '1F', borderRadius: radius.md, padding: space.sm }}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.warning} style={{ marginRight: 8 }} />
            <Text style={[font.small, { flex: 1, color: colors.text }]}>The sets you ticked for it will be cleared.</Text>
          </View>
        )}

        {error && <Text style={{ color: colors.danger, marginTop: space.md }}>{error}</Text>}
        {!list && !error && <ActivityIndicator color={colors.primary} style={{ marginTop: space.xl }} />}

        <FlatList
          data={shown}
          keyExtractor={(a) => String(a.id)}
          style={{ marginTop: space.md }}
          contentContainerStyle={{ gap: space.sm, paddingBottom: space.xl }}
          initialNumToRender={6}
          windowSize={5}
          extraData={open}
          ListEmptyComponent={list ? <EmptyState icon="swap-horizontal" title="No alternatives" subtitle="Try another equipment filter." /> : null}
          renderItem={({ item, index }) => {
            const expanded = open === item.id;
            return (
              <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: space.sm, borderWidth: 1, borderColor: expanded ? colors.primary + '66' : 'transparent' }}>
                <Pressable onPress={() => { animateLayout(240); setOpen(expanded ? null : item.id); }} style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityRole="button">
                  <ExerciseAnimation variant={item.id} size={60} playing={false} />
                  <View style={{ flex: 1, marginLeft: space.md }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{item.name}</Text>
                    <Text style={font.small}>
                      {equipmentLabels[item.equipment] ?? item.equipment} · <Text style={{ color: LEVEL_COLORS[item.difficulty] }}>{titleCase(item.difficulty)}</Text>
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                      {index === 0 && !equipment && <Pill text="Best match" color={colors.primary} />}
                      {item.samePattern && <Pill text="Same movement" color={colors.accent} />}
                      {item.sharedMuscles.map((m) => <Pill key={m} text={muscleLabels[m] ?? m} color={colors.musclePrimary} />)}
                    </View>
                  </View>
                  {!expanded && (
                    <Pressable
                      onPress={() => pick(item)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Use ${item.name}`}
                      style={({ pressed }) => ({
                        flexDirection: 'row', alignItems: 'center', marginLeft: 8, paddingHorizontal: 12, height: 34,
                        borderRadius: radius.pill, backgroundColor: colors.primary, opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <Ionicons name="swap-horizontal" size={15} color={colors.primaryText} />
                      <Text style={{ color: colors.primaryText, fontWeight: '800', fontSize: 13, marginLeft: 4 }}>Use</Text>
                    </Pressable>
                  )}
                  {expanded && <Ionicons name="chevron-up" size={22} color={colors.muted} style={{ marginLeft: 8 }} />}
                </Pressable>
                {expanded && (
                  <View style={{ alignItems: 'center', marginTop: space.sm }}>
                    <ExerciseAnimation variant={item.id} size={220} />
                    {!!item.coachTip && <Text style={[font.small, { color: colors.text, marginTop: space.sm, alignSelf: 'stretch' }]}>🎯 {item.coachTip}</Text>}
                    <Button title="Use this exercise" icon="swap-horizontal" small style={{ marginTop: space.sm, alignSelf: 'stretch' }} onPress={() => pick(item)} />
                  </View>
                )}
              </View>
            );
          }}
        />
      </View>
    </Modal>
  );
}
