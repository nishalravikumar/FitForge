/**
 * Snap meal: point the camera at the plate and press the shutter. An on-device model (bundled with the app, no
 * internet) names the dish; the app shows its approximate calories and protein for a standard portion, two other
 * possibilities, and Save / Discard. The photo is deleted as soon as it has been scanned.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { Alert } from '../utils/alert';
import { api } from '../api/client';
import type { FoodEntryInput, FoodItem, Meal, ScanGuess } from '../api/types';
import { mealForNow, StackProps } from '../navigation';
import { Button, Card, Chip, styles } from '../components/ui';
import { colors, font, space } from '../theme';
import { prepareFoodModel, scanAvailable, scanFood, type RawGuess } from '../utils/foodScan';
import { INDIAN_PREFIX } from '../local/catalog/indianLabels';

/** the framing square on the camera preview, as a share of its width / height (kept in step with the guide below) */
const GUIDE = { left: 0.1, top: 0.18, size: 0.8 };

const MEALS: Meal[] = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];
const label = (m: string) => m.charAt(0) + m.slice(1).toLowerCase();
const r1 = (v: number) => Math.round(v * 10) / 10;
const pct = (s: number) => `${Math.round(s * 100)}%`;

type Stage = 'camera' | 'scanning' | 'result';

export default function FoodSnapScreen({ route, navigation }: StackProps<'FoodCapture'>) {
  const [meal, setMeal] = useState<Meal>(route.params?.meal ?? mealForNow());
  const date = route.params?.date;
  const [perm, requestPerm, recheckPerm] = useCameraPermissions();
  // coming back from the phone's settings page: pick up a camera permission granted there
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') recheckPerm(); });
    return () => sub.remove();
  }, [recheckPerm]);
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [stage, setStage] = useState<Stage>('camera');
  const [photo, setPhoto] = useState<string | null>(null);
  const [guesses, setGuesses] = useState<ScanGuess[]>([]);
  const [chosen, setChosen] = useState<FoodItem | null>(null);
  const [qty, setQty] = useState(1);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<FoodItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // the preview's size (to find the framing square on the photo) and what the model saw (to learn from the save)
  const [preview, setPreview] = useState<{ w: number; h: number } | null>(null);
  const seen = useRef<RawGuess[]>([]);

  // load the model while the camera starts, so pressing the shutter doesn't wait for it
  useEffect(() => {
    prepareFoodModel().catch((e) => setProblem(`The food model couldn't load: ${e?.message ?? e}`));
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'web' && perm && !perm.granted && perm.canAskAgain) requestPerm();
  }, [perm, requestPerm]);

  const dropPhoto = useCallback((uri: string | null) => {
    if (uri && Platform.OS !== 'web') FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }, []);
  useEffect(() => () => dropPhoto(photo), [photo, dropPhoto]);

  const showGuesses = (g: ScanGuess[]) => {
    setGuesses(g);
    setChosen(g.find((x) => x.food)?.food ?? null);
    setQty(1);
    setStage('result');
  };

  const snap = async () => {
    setProblem(null);
    setStage('scanning');
    try {
      let uri = '';
      if (Platform.OS !== 'web') {
        // (not skipping processing: the camera turns the photo the right way up, so the framing square lines up)
        const pic = await cam.current?.takePictureAsync({ quality: 0.6, exif: false, shutterSound: false });
        if (!pic?.uri) throw new Error('No photo was taken');
        uri = pic.uri;
        setPhoto(uri);
      }
      const frame = preview
        ? { previewW: preview.w, previewH: preview.h, x: preview.w * GUIDE.left, y: preview.h * GUIDE.top, size: preview.w * GUIDE.size }
        : undefined;
      const raw = await scanFood(uri, 30, frame);
      seen.current = raw;
      const matched = await api<ScanGuess[]>('/nutrition/scan-match', { method: 'POST', body: { guesses: raw } });
      showGuesses(matched);
    } catch (e: any) {
      setProblem(e?.message ?? 'Could not scan the photo');
      showGuesses([]);
    }
  };

  const discard = () => {
    dropPhoto(photo);
    setPhoto(null);
    setGuesses([]);
    setChosen(null);
    setQ('');
    setProblem(null);
    seen.current = [];
    setStage('camera');
  };

  useEffect(() => {
    if (!q.trim()) return setResults([]);
    const t = setTimeout(() => {
      api<FoodItem[]>(`/nutrition/foods?q=${encodeURIComponent(q)}&meal=${meal}`).then((r) => setResults(r.slice(0, 8))).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [q, meal]);

  const save = async () => {
    if (!chosen) return;
    setSaving(true);
    try {
      const entry: FoodEntryInput = {
        date, meal, name: chosen.name, portion: qty === 1 ? chosen.portion : `${qty}× ${chosen.portion}`,
        calories: Math.round(chosen.calories * qty), proteinG: r1(chosen.proteinG * qty), carbsG: r1(chosen.carbsG * qty),
        fatG: r1(chosen.fatG * qty), fiberG: r1(chosen.fiberG * qty), source: 'CAMERA',
      };
      await api('/nutrition/entries', { method: 'POST', body: [entry] });
      // teach the scanner what this meal really was (kept on this phone), so the next photo of it comes out right
      if (seen.current.length) {
        api('/nutrition/scan-learn', { method: 'POST', body: { labels: [
          ...seen.current.filter((g) => g.label.startsWith(INDIAN_PREFIX)).slice(0, 2),
          ...seen.current.filter((g) => !g.label.startsWith(INDIAN_PREFIX)).slice(0, 3),
        ].map((g) => g.label), food: chosen.name } }).catch(() => {});
      }
      dropPhoto(photo);
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('Could not save', e.message);
    } finally {
      setSaving(false);
    }
  };

  /* ---------- camera ---------- */
  if (stage !== 'result') {
    const canUseCamera = Platform.OS !== 'web' && perm?.granted;
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {canUseCamera ? (
          <CameraView ref={cam} style={{ flex: 1 }} facing="back" animateShutter={false} onCameraReady={() => setReady(true)}
            onLayout={(e) => setPreview({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
            <Ionicons name="camera" size={48} color="#fff" />
            <Text style={{ color: '#fff', textAlign: 'center', marginTop: space.md }}>
              {Platform.OS === 'web'
                ? 'Food scanning works in the phone app.'
                : perm && !perm.granted
                  ? 'FitForge needs the camera to scan your meal. Allow it below, or in your phone settings.'
                  : 'Starting the camera…'}
            </Text>
            {Platform.OS !== 'web' && perm && !perm.granted && <View style={{ marginTop: space.md }}><Button
                title="Allow camera"
                // once the user has said no for good, Android won't ask again: open this app's settings page instead
                onPress={() => (perm.canAskAgain ? requestPerm() : Linking.openSettings())}
              /></View>}
          </View>
        )}

        {/* frame guide */}
        {canUseCamera && (
          <View pointerEvents="none" style={{ position: 'absolute', left: `${GUIDE.left * 100}%`, width: `${GUIDE.size * 100}%`, top: `${GUIDE.top * 100}%`, aspectRatio: 1, borderWidth: 2, borderColor: '#ffffffaa', borderRadius: 24 }} />
        )}
        <View style={{ position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' }}>
          <Text style={{ color: '#fff', backgroundColor: '#0008', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, overflow: 'hidden' }}>
            Fit one dish inside the square
          </Text>
        </View>

        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, paddingBottom: 36, paddingTop: 16, alignItems: 'center', backgroundColor: '#0006' }}>
          {stage === 'scanning' ? (
            <View style={{ alignItems: 'center', height: 76, justifyContent: 'center' }}>
              <ActivityIndicator color="#fff" size="large" />
              <Text style={{ color: '#fff', marginTop: 6 }}>Scanning…</Text>
            </View>
          ) : (
            <Pressable
              onPress={snap}
              disabled={Platform.OS !== 'web' && (!canUseCamera || !ready)}
              accessibilityRole="button"
              accessibilityLabel="Take photo and scan"
              style={({ pressed }) => ({ width: 76, height: 76, borderRadius: 38, borderWidth: 5, borderColor: '#fff', backgroundColor: pressed ? '#fff8' : '#fff3', opacity: Platform.OS !== 'web' && (!canUseCamera || !ready) ? 0.4 : 1 })}
            />
          )}
          <Pressable onPress={() => setStage('result')} style={{ marginTop: 12 }} accessibilityRole="button">
            <Text style={{ color: '#fff', textDecorationLine: 'underline' }}>Pick the food myself</Text>
          </Pressable>
          {!scanAvailable && Platform.OS === 'web' && <Text style={{ color: '#fffa', fontSize: 11, marginTop: 6 }}>(browser preview)</Text>}
        </View>
      </View>
    );
  }

  /* ---------- result ---------- */
  // how sure the scan is about the food it picked (the food's share of everything the model saw)
  const pickedGuess = guesses.find((g) => g.food && g.food.name === chosen?.name);
  const unsure = !pickedGuess || pickedGuess.score < 0.35;
  const others = guesses.filter((g) => g.food && g.food.name !== chosen?.name).slice(0, 2);
  const unknown = guesses.filter((g) => !g.food).slice(0, 2);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 60 }]} keyboardShouldPersistTaps="handled">
      {photo && (
        <Image source={{ uri: photo }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: colors.card }} resizeMode="cover" accessibilityLabel="Your meal photo" />
      )}

      {problem && <Text style={[font.small, { color: colors.danger }]}>{problem}</Text>}

      {chosen ? (
        <Card>
          <Text style={[font.tiny, { color: colors.muted }]}>
            {guesses.some((g) => g.food?.name === chosen.name) ? (unsure ? 'BEST GUESS (NOT SURE)' : 'LOOKS LIKE') : 'YOU PICKED'}
          </Text>
          <Text style={[font.h2, { marginTop: 2 }]}>{chosen.name}</Text>
          <View style={{ alignItems: 'center', marginTop: space.md }}>
            <Text style={[font.h1, { color: colors.primary }]} accessibilityLabel={`About ${Math.round(chosen.calories * qty)} calories`}>
              ≈ {Math.round(chosen.calories * qty)} kcal
            </Text>
            <Text style={{ color: colors.text, marginTop: 4, fontWeight: '600' }}>Protein {Math.round(chosen.proteinG * qty)} g</Text>
            <Text style={[font.small, { marginTop: 2 }]}>
              Carbs {Math.round(chosen.carbsG * qty)} g · Fat {Math.round(chosen.fatG * qty)} g · Fibre {Math.round(chosen.fiberG * qty)} g
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: space.md, gap: 12 }}>
            <Pressable onPress={() => setQty((v) => Math.max(0.5, v - 0.5))} hitSlop={8} accessibilityLabel="Smaller portion">
              <Ionicons name="remove-circle" size={32} color={colors.muted} />
            </Pressable>
            <Text style={{ color: colors.text, fontWeight: '700', minWidth: 140, textAlign: 'center' }}>{qty}× {chosen.portion}</Text>
            <Pressable onPress={() => setQty((v) => v + 0.5)} hitSlop={8} accessibilityLabel="Bigger portion">
              <Ionicons name="add-circle" size={32} color={colors.primary} />
            </Pressable>
          </View>
          <Text style={[font.tiny, { marginTop: space.sm, textAlign: 'center' }]}>Approximate, for a standard portion: adjust if your plate is bigger or smaller.</Text>
        </Card>
      ) : (
        <Card>
          <Text style={font.h3}>{guesses.length ? "Couldn't match this to a food" : 'What did you eat?'}</Text>
          <Text style={[font.small, { marginTop: 4 }]}>
            {unknown.length ? `It looked like ${unknown.map((g) => g.label).join(' or ')}, which isn't in the food list. ` : ''}
            Search below to pick the closest food.
          </Text>
        </Card>
      )}

      {others.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text style={[font.tiny, { color: colors.muted }]}>OR IS IT…</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {others.map((g) => (
              <Chip key={g.label} small label={`${g.food!.name} · ${g.food!.calories} kcal (${pct(g.score)})`} onPress={() => { setChosen(g.food!); setQty(1); }} />
            ))}
          </View>
        </View>
      )}

      <TextInput value={q} onChangeText={setQ} placeholder={t("Not right? Search: dosa, rajma chawal, egg curry…")} placeholderTextColor={colors.faint} style={styles.input} accessibilityLabel="Search foods" />
      {results.map((f) => (
        <Pressable key={f.id} onPress={() => { setChosen(f); setQty(1); setQ(''); }} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '600' }}>{f.name}</Text>
            <Text style={font.small}>{f.portion} · P {f.proteinG}g</Text>
          </View>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{f.calories} kcal</Text>
        </Pressable>
      ))}

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {MEALS.map((m) => <Chip key={m} label={label(m)} active={meal === m} onPress={() => setMeal(m)} />)}
      </ScrollView>

      <Button title={t('Save to {meal}', { meal: t(label(meal)) })} icon="checkmark" disabled={!chosen} loading={saving} onPress={save} />
      <Button title="Discard" variant="ghost" icon="trash-outline" onPress={discard} />
    </ScrollView>
  );
}
