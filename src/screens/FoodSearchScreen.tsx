import React, { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../i18n/Text';
import { numOnly } from '../utils/units';
import { t } from '../i18n';
import { Alert } from '../utils/alert';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { FoodEntryInput, FoodItem, Meal } from '../api/types';
import { mealForNow, StackProps } from '../navigation';
import { Button, Card, Chip, Field, Segmented, styles } from '../components/ui';
import { colors, font, space } from '../theme';

export default function FoodSearchScreen({ route, navigation }: StackProps<'FoodSearch'>) {
  const [mode, setMode] = useState<'search' | 'manual'>('search');
  const [meal, setMeal] = useState<Meal>(route.params?.meal ?? mealForNow());
  const date = route.params?.date;

  const save = async (entries: FoodEntryInput[]) => {
    try {
      await api('/nutrition/entries', { method: 'POST', body: entries });
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('Could not save', e.message);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ padding: space.lg, gap: space.md }}>
        <Segmented options={[{ value: 'search', label: 'Food list' }, { value: 'manual', label: 'Manual entry' }]} value={mode} onChange={setMode} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {(['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'] as Meal[]).map((m) => (
            <Chip key={m} label={m.charAt(0) + m.slice(1).toLowerCase()} active={meal === m} onPress={() => setMeal(m)} />
          ))}
          <Chip label="📷 Snap meal" onPress={() => navigation.replace('FoodCapture', { meal, date })} />
        </ScrollView>
      </View>
      {mode === 'search' ? <Search meal={meal} date={date} onSave={save} /> : <Manual meal={meal} date={date} onSave={save} />}
    </KeyboardAvoidingView>
  );
}

function Search({ meal, date, onSave }: { meal: Meal; date?: string; onSave: (e: FoodEntryInput[]) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<FoodItem[]>([]);
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [servings, setServings] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      api<FoodItem[]>(`/nutrition/foods?q=${encodeURIComponent(q)}&meal=${meal}`).then(setResults).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [q, meal]);

  if (selected) {
    const s = servings;
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <Text style={font.h2}>{selected.name}</Text>
          <Text style={font.small}>Per serving: {selected.portion}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: space.xl }}>
            <Pressable onPress={() => setServings(Math.max(0.5, s - 0.5))} hitSlop={10}><Ionicons name="remove-circle" size={40} color={colors.muted} /></Pressable>
            <Text style={[font.h1, { marginHorizontal: space.xl }]}>{s}×</Text>
            <Pressable onPress={() => setServings(s + 0.5)} hitSlop={10}><Ionicons name="add-circle" size={40} color={colors.primary} /></Pressable>
          </View>
          <Text style={[font.h2, { textAlign: 'center', color: colors.primary }]}>{Math.round(selected.calories * s)} kcal</Text>
          <Text style={{ color: colors.text, textAlign: 'center', marginTop: 4 }}>
            P {+(selected.proteinG * s).toFixed(1)}g · C {+(selected.carbsG * s).toFixed(1)}g · F {+(selected.fatG * s).toFixed(1)}g · Fibre {+(selected.fiberG * s).toFixed(1)}g
          </Text>
        </Card>
        <Button
          title="Add to diary"
          icon="checkmark"
          onPress={() =>
            onSave([{
              date, meal, name: selected.name, portion: s === 1 ? selected.portion : `${s}× ${selected.portion}`,
              calories: Math.round(selected.calories * s), proteinG: +(selected.proteinG * s).toFixed(1),
              carbsG: +(selected.carbsG * s).toFixed(1), fatG: +(selected.fatG * s).toFixed(1),
              fiberG: +(selected.fiberG * s).toFixed(1), source: 'DATABASE',
            }])
          }
        />
        <Button title="Back to list" variant="ghost" onPress={() => { setSelected(null); setServings(1); }} />
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.lg }}>
        <TextInput value={q} onChangeText={setQ} placeholder={t("Search: roti, sambar, biryani, golgappa…")} placeholderTextColor={colors.faint} style={styles.input} />
      </View>
      <FlatList
        data={results}
        keyExtractor={(f) => String(f.id)}
        contentContainerStyle={{ padding: space.lg }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable onPress={() => setSelected(item)} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border, flexDirection: 'row' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>{item.name}</Text>
              <Text style={font.small}>{item.portion} · P {item.proteinG}g · C {item.carbsG}g · F {item.fatG}g</Text>
            </View>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{Math.round(item.calories)}</Text>
          </Pressable>
        )}
        ListEmptyComponent={<Text style={[font.small, { textAlign: 'center', marginTop: space.xl }]}>Not in the list? Try another name (e.g. "thayir sadam" or "curd rice"), or use Manual entry.</Text>}
      />
    </View>
  );
}

function Manual({ meal, date, onSave }: { meal: Meal; date?: string; onSave: (e: FoodEntryInput[]) => void }) {
  const [f, setF] = useState({ name: '', portion: '', calories: '', protein: '', carbs: '', fat: '', fiber: '' });
  const n = (s: string) => Math.max(0, parseFloat(s.replace(',', '.')) || 0);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  // auto-calculate calories from macros if left empty
  const derived = Math.round(n(f.protein) * 4 + n(f.carbs) * 4 + n(f.fat) * 9);
  const missing = !f.name.trim() || (n(f.calories) === 0 && derived === 0);
  const tooBig = (n(f.calories) || derived) > 5000 || [f.protein, f.carbs, f.fat, f.fiber].some((v) => n(v) > 500);

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Field label="Food name" value={f.name} onChangeText={set('name')} placeholder={t("e.g. Chicken shawarma")} />
      <Field label="Portion (optional)" value={f.portion} onChangeText={set('portion')} placeholder={t("e.g. 1 wrap")} />
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}><Field label="Protein (g)" value={f.protein} onChangeText={(v) => set('protein')(numOnly(v, true, 5))} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Field label="Carbs (g)" value={f.carbs} onChangeText={(v) => set('carbs')(numOnly(v, true, 5))} keyboardType="decimal-pad" /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}><Field label="Fat (g)" value={f.fat} onChangeText={(v) => set('fat')(numOnly(v, true, 5))} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Field label="Fibre (g)" value={f.fiber} onChangeText={(v) => set('fiber')(numOnly(v, true, 5))} keyboardType="decimal-pad" /></View>
      </View>
      <Field label={`Calories (kcal)${derived > 0 ? ` · from macros: ${derived}` : ''}`} value={f.calories} onChangeText={(v) => set('calories')(numOnly(v, false, 5))} keyboardType="number-pad" placeholder={derived > 0 ? String(derived) : ''} />
      {tooBig ? (
        <Text style={[font.small, { color: colors.danger, marginBottom: space.sm }]}>That looks too high for one food. Check the numbers (up to 5000 kcal and 500 g).</Text>
      ) : missing ? (
        <Text style={[font.small, { marginBottom: space.sm }]}>Enter a name and the calories (or protein, carbs and fat).</Text>
      ) : null}
      <Button
        title="Add to diary"
        icon="checkmark"
        disabled={missing || tooBig}
        onPress={() =>
          onSave([{
            date, meal, name: f.name.trim(), portion: f.portion || undefined,
            calories: n(f.calories) || derived, proteinG: n(f.protein), carbsG: n(f.carbs), fatG: n(f.fat), fiberG: n(f.fiber),
            source: 'MANUAL',
          }])
        }
      />
    </ScrollView>
  );
}
