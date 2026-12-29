import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { ExerciseSummary } from '../api/types';
import { Chip, EmptyState, styles } from './ui';
import { ExerciseAnimation } from './ExerciseAnimation';
import { colors, equipmentLabels, font, muscleLabels, space } from '../theme';

const MUSCLES = ['CHEST', 'UPPER_BACK', 'LATS', 'SHOULDERS', 'BICEPS', 'TRICEPS', 'ABS', 'QUADS', 'HAMSTRINGS', 'GLUTES', 'CALVES'];

/** Full-screen searchable exercise list. Used by the workout logger and the custom workout builder. */
function ExercisePickerImpl({
  visible, onClose, onPick, title = 'Add exercise',
}: { visible: boolean; onClose: () => void; onPick: (e: ExerciseSummary) => void; title?: string }) {
  const [all, setAll] = useState<ExerciseSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);

  useEffect(() => {
    if (visible && all.length === 0) {
      api<ExerciseSummary[]>('/exercises').then(setAll).catch((e) => setError(e.message));
    }
    if (!visible) { setQ(''); setMuscle(null); }
  }, [visible, all.length]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((e) => (!needle || e.name.toLowerCase().includes(needle)) && (!muscle || e.primaryMuscles.includes(muscle)));
  }, [all, q, muscle]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.screen, { padding: space.lg }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.md }}>
          <Text style={[font.h2, { flex: 1 }]}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <Ionicons name="close" size={28} color={colors.text} />
          </Pressable>
        </View>
        <TextInput value={q} onChangeText={setQ} placeholder={t("Search exercises")} placeholderTextColor={colors.faint} style={styles.input} autoFocus />
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space.md }}>
            <Chip label="All" active={!muscle} onPress={() => setMuscle(null)} />
            {MUSCLES.map((m) => (
              <Chip key={m} label={muscleLabels[m]} active={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
            ))}
          </ScrollView>
        </View>
        {error && <Text style={{ color: colors.danger, marginTop: space.md }}>{error}</Text>}
        <FlatList
          data={list}
          keyExtractor={(e) => String(e.id)}
          style={{ marginTop: space.md }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={all.length ? <EmptyState icon="search" title="No exercises found" /> : null}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onPick(item)}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
            >
              <ExerciseAnimation variant={item.id} size={48} playing={false} />
              <View style={{ flex: 1, marginLeft: space.md }}>
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>{item.name}</Text>
                <Text style={font.small}>
                  {item.primaryMuscles.map((m) => muscleLabels[m] ?? m).join(', ')} · {equipmentLabels[item.equipment]}
                </Text>
              </View>
              <Ionicons name="add-circle" size={24} color={colors.primary} />
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

/** memoised: screens with a ticking clock (the workout) re-render often, and drawing a figure is costly */
export const ExercisePicker = React.memo(ExercisePickerImpl);
