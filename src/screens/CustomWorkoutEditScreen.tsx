import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { CustomExerciseInput, CustomWorkout, ExerciseSummary, PlannedExercise } from '../api/types';
import type { StackProps } from '../navigation';
import { Button, Card, ErrorBanner, Field, Loading, styles } from '../components/ui';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { ExercisePicker } from '../components/ExercisePicker';
import { Alert } from '../utils/alert';
import { colors, font, muscleLabels, radius, space } from '../theme';
import { Stagger } from '../components/motion';

type Row = {
  key: string;
  exerciseId: number; name: string; pattern: ExerciseSummary['pattern']; equipment: ExerciseSummary['equipment'];
  primaryMuscles: string[]; timed: boolean;
  sets: number; repsMin: string; repsMax: string; durationSec: number; restSec: number;
};

let seq = 0;
const key = () => `row-${seq++}`;

const fromPlanned = (p: PlannedExercise): Row => ({
  key: key(), exerciseId: p.exerciseId, name: p.name, pattern: p.pattern, equipment: p.equipment,
  primaryMuscles: p.primaryMuscles, timed: p.timed, sets: p.sets,
  repsMin: p.repsMin != null ? String(p.repsMin) : '8', repsMax: p.repsMax != null ? String(p.repsMax) : '12',
  durationSec: p.durationSec ?? 30, restSec: p.restSec,
});

const fromSummary = (s: ExerciseSummary): Row => ({
  key: key(), exerciseId: s.id, name: s.name, pattern: s.pattern, equipment: s.equipment,
  primaryMuscles: s.primaryMuscles, timed: s.timed, sets: 3, repsMin: '8', repsMax: '12', durationSec: 30, restSec: 90,
});

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const fmtRest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`);

/** Build or edit your own workout: pick exercises, then set sets × reps (or seconds) and rest for each. */
export default function CustomWorkoutEditScreen({ route, navigation }: StackProps<'CustomWorkoutEdit'>) {
  const id = route.params?.id;
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(!!id);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);

  const load = () => {
    if (!id) return;
    setLoading(true);
    api<CustomWorkout>(`/custom-workouts/${id}`)
      .then((w) => {
        setName(w.name);
        setNotes(w.notes ?? '');
        setRows(w.exercises.map(fromPlanned));
        setLoadError(null);
      })
      .catch((e) => setLoadError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [id]);

  // Unsaved changes: back / back swipe asks before throwing them away. The workout as it was when opened is the
  // baseline (an empty one for a new workout); saving or deleting leaves without asking.
  const snap = JSON.stringify({ name, notes, rows });
  const baseline = useRef<string | null>(id ? null : snap);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = snap;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);
  const dirty = useRef(false);
  dirty.current = baseline.current !== null && snap !== baseline.current;
  const leaving = useRef(false);
  useEffect(() => navigation.addListener('beforeRemove', (e) => {
    if (leaving.current || !dirty.current) return;
    e.preventDefault();
    Alert.alert('Discard changes?', 'Your changes to this workout are not saved yet.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { leaving.current = true; navigation.dispatch(e.data.action); } },
    ]);
  }), [navigation]);

  const update = (k: string, patch: Partial<Row>) => setRows((l) => l.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const move = (idx: number, dir: -1 | 1) =>
    setRows((l) => {
      const j = idx + dir;
      if (j < 0 || j >= l.length) return l;
      const copy = [...l];
      [copy[idx], copy[j]] = [copy[j], copy[idx]];
      return copy;
    });
  const remove = (k: string) => setRows((l) => l.filter((r) => r.key !== k));

  const validate = (): string | null => {
    if (!name.trim()) return 'Give your workout a name.';
    if (rows.length === 0) return 'Add at least one exercise.';
    for (const r of rows) {
      if (r.timed) continue;
      const lo = parseInt(r.repsMin, 10), hi = parseInt(r.repsMax, 10);
      if (!(lo >= 1 && lo <= 100) || !(hi >= 1 && hi <= 100)) return `${r.name}: reps must be between 1 and 100.`;
      if (lo > hi) return `${r.name}: minimum reps can't be above maximum reps.`;
    }
    return null;
  };

  const save = async () => {
    const err = validate();
    if (err) return Alert.alert('Check your workout', err);
    const body = {
      name: name.trim(),
      notes: notes.trim() || undefined,
      exercises: rows.map<CustomExerciseInput>((r) => ({
        exerciseId: r.exerciseId, sets: r.sets, restSec: r.restSec,
        ...(r.timed ? { durationSec: r.durationSec } : { repsMin: parseInt(r.repsMin, 10), repsMax: parseInt(r.repsMax, 10) }),
      })),
    };
    setSaving(true);
    try {
      await api<CustomWorkout>(id ? `/custom-workouts/${id}` : '/custom-workouts', { method: id ? 'PUT' : 'POST', body });
      leaving.current = true;
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('Could not save', e.message);
    } finally {
      setSaving(false);
    }
  };

  const del = () =>
    Alert.alert('Delete workout?', `"${name}" will be removed. Workouts you already logged are kept.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await api(`/custom-workouts/${id}`, { method: 'DELETE' });
            leaving.current = true;
            navigation.goBack();
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: id ? 'Edit workout' : 'New workout',
      headerRight: () => (
        <Pressable onPress={save} disabled={saving} hitSlop={10} style={{ backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, opacity: saving ? 0.6 : 1 }}>
          <Text style={{ color: colors.primaryText, fontWeight: '800' }}>{saving ? 'Saving…' : 'Save'}</Text>
        </Pressable>
      ),
    });
  });

  if (loading) return <Loading />;
  if (loadError) return <View style={styles.content}><ErrorBanner message={loadError} onRetry={load} /></View>;

  const totalSets = rows.reduce((a, r) => a + r.sets, 0);
  const minutes = Math.max(5, Math.round(rows.reduce((a, r) => a + r.sets * ((r.timed ? r.durationSec : 40) + r.restSec), 0) / 60 / 5) * 5);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 60 }]} keyboardShouldPersistTaps="handled">
<Stagger>
        <View>
          <Field label="Workout name" value={name} onChangeText={setName} placeholder={t("e.g. Push day, Home abs, Leg blast")} maxLength={80} />
          <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder={t("Warm-up, cues, anything to remember")} multiline maxLength={1000} style={{ minHeight: 64, textAlignVertical: 'top' }} />
        </View>

        {rows.length > 0 && (
          <Text style={font.small}>
            {rows.length} exercise{rows.length === 1 ? '' : 's'} · {totalSets} sets · ~{minutes} min
          </Text>
        )}

        {rows.map((r, i) => (
          <Card key={r.key} style={{ padding: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <ExerciseAnimation variant={r.exerciseId} size={52} playing={false} />
              <View style={{ flex: 1, marginLeft: space.md }}>
                <Text style={[font.h3, { fontSize: 16 }]}>{i + 1}. {r.name}</Text>
                <Text style={font.small}>{r.primaryMuscles.map((m) => muscleLabels[m] ?? m).join(', ')}</Text>
              </View>
              <IconBtn icon="chevron-up" label={`Move ${r.name} up`} disabled={i === 0} onPress={() => move(i, -1)} />
              <IconBtn icon="chevron-down" label={`Move ${r.name} down`} disabled={i === rows.length - 1} onPress={() => move(i, 1)} />
              <IconBtn icon="trash-outline" label={`Remove ${r.name}`} color={colors.danger} onPress={() => remove(r.key)} />
            </View>

            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md, flexWrap: 'wrap' }}>
              <Stepper label="Sets" value={String(r.sets)} onMinus={() => update(r.key, { sets: clamp(r.sets - 1, 1, 20) })} onPlus={() => update(r.key, { sets: clamp(r.sets + 1, 1, 20) })} />
              {r.timed ? (
                <Stepper
                  label="Seconds"
                  value={String(r.durationSec)}
                  onMinus={() => update(r.key, { durationSec: clamp(r.durationSec - 5, 5, 3600) })}
                  onPlus={() => update(r.key, { durationSec: clamp(r.durationSec + 5, 5, 3600) })}
                />
              ) : (
                <View style={{ flex: 1, minWidth: 120 }}>
                  <Text style={font.tiny}>REPS</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                    <NumInput value={r.repsMin} onChange={(v) => update(r.key, { repsMin: v })} label={`${r.name} minimum reps`} />
                    <Text style={{ color: colors.muted, marginHorizontal: 6 }}>to</Text>
                    <NumInput value={r.repsMax} onChange={(v) => update(r.key, { repsMax: v })} label={`${r.name} maximum reps`} />
                  </View>
                </View>
              )}
              <Stepper
                label="Rest"
                value={fmtRest(r.restSec)}
                onMinus={() => update(r.key, { restSec: clamp(r.restSec - 15, 0, 600) })}
                onPlus={() => update(r.key, { restSec: clamp(r.restSec + 15, 0, 600) })}
              />
            </View>
          </Card>
        ))}

        {rows.length === 0 && (
          <Card style={{ alignItems: 'center', paddingVertical: space.xl }}>
            <Ionicons name="barbell-outline" size={36} color={colors.faint} />
            <Text style={[font.h3, { marginTop: space.sm }]}>No exercises yet</Text>
            <Text style={[font.small, { textAlign: 'center', marginTop: 4 }]}>Add the exercises you want, in the order you'll do them.</Text>
          </Card>
        )}

        <Button title="Add exercise" icon="add" variant="secondary" onPress={() => setPicker(true)} />
        <Button title={id ? 'Save changes' : 'Save workout'} icon="checkmark" onPress={save} loading={saving} />
        {id && <Button title="Delete workout" icon="trash-outline" variant="ghost" onPress={del} />}
      </Stagger>
</ScrollView>

      <ExercisePicker
        visible={picker}
        onClose={() => setPicker(false)}
        onPick={(s) => {
          setRows((l) => [...l, fromSummary(s)]);
          setPicker(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}

function IconBtn({ icon, label, onPress, disabled, color }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean; color?: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityLabel={label} style={{ padding: 6, opacity: disabled ? 0.25 : 1 }}>
      <Ionicons name={icon} size={20} color={color ?? colors.muted} />
    </Pressable>
  );
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View>
      <Text style={font.tiny}>{label.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, backgroundColor: colors.card2, borderRadius: radius.sm }}>
        <Pressable onPress={onMinus} hitSlop={4} accessibilityLabel={`Decrease ${label}`} style={{ paddingHorizontal: 10, paddingVertical: 8 }}>
          <Ionicons name="remove" size={16} color={colors.text} />
        </Pressable>
        <Text style={{ color: colors.text, fontWeight: '800', minWidth: 34, textAlign: 'center' }}>{value}</Text>
        <Pressable onPress={onPlus} hitSlop={4} accessibilityLabel={`Increase ${label}`} style={{ paddingHorizontal: 10, paddingVertical: 8 }}>
          <Ionicons name="add" size={16} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

function NumInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <TextInput
      value={value}
      onChangeText={(v) => onChange(v.replace(/[^0-9]/g, '').slice(0, 3))}
      keyboardType="number-pad"
      accessibilityLabel={label}
      style={{
        width: 52, backgroundColor: colors.card2, color: colors.text, borderRadius: radius.sm, paddingVertical: 8,
        textAlign: 'center', fontSize: 16, fontWeight: '700',
      }}
    />
  );
}
