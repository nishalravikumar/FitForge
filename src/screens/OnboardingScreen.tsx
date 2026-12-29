import React, { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../i18n/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import type { ProgramSummary } from '../api/types';
import { Button, Card, Pill, styles } from '../components/ui';
import { BodyFields, GoalPicker, LifestyleFields, ProfileDraft, draftFromProfile, draftToPatch, validateBody } from '../components/ProfileForm';
import { colors, font, space, titleCase } from '../theme';

const STEPS = ['Your goal', 'About you', 'Your lifestyle', 'Pick a program'];

export default function OnboardingScreen() {
  const { profile, updateProfile, eraseAll } = useAuth();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<ProfileDraft>(draftFromProfile(profile));
  const [error, setError] = useState<string | null>(null);
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [programId, setProgramId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (step === 3 && d.goal) {
      api<ProgramSummary[]>(`/programs?goal=${d.goal}`)
        .then((list) => {
          setPrograms(list);
          const days = d.trainingDaysPerWeek;
          const best = [...list].sort((a, b) => Math.abs(a.daysPerWeek - days) - Math.abs(b.daysPerWeek - days))[0];
          setProgramId(best?.id ?? null);
        })
        .catch(() => setPrograms([]));
    }
  }, [step, d.goal, d.trainingDaysPerWeek]);

  // Android back button / back swipe steps back through the questions instead of closing the app
  useEffect(() => {
    if (step === 0 || busy) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setError(null); setStep((s) => Math.max(0, s - 1)); return true; });
    return () => sub.remove();
  }, [step, busy]);

  const next = async () => {
    setError(null);
    if (step === 0 && !d.goal) return setError('Choose a goal to continue.');
    if (step === 1) {
      const err = validateBody(d);
      if (err) return setError(err);
    }
    if (step < 3) return setStep(step + 1);

    setBusy(true);
    try {
      if (programId) await api(`/programs/${programId}/activate`, { method: 'POST' });
      await updateProfile(draftToPatch(d)); // profile becomes "onboarded" -> app opens
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            {step > 0 ? (
              <Pressable onPress={() => setStep(step - 1)} hitSlop={12}>
                <Ionicons name="chevron-back" size={26} color={colors.text} />
              </Pressable>
            ) : (
              <Pressable onPress={eraseAll} hitSlop={12} accessibilityRole="button">
                <Text style={{ color: colors.muted }}>Start over</Text>
              </Pressable>
            )}
            <Text style={font.small}>Step {step + 1} of {STEPS.length}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: space.md }}>
            {STEPS.map((_, i) => (
              <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.primary : colors.card2 }} />
            ))}
          </View>
          <Text style={[font.h1, { marginTop: space.lg }]}>{STEPS[step]}</Text>
          <Text style={[font.small, { marginTop: 4, marginBottom: space.lg }]}>
            {[
              `Hi ${profile?.name?.split(' ')[0] ?? ''}! What do you want to achieve?`,
              'We use this to set your calorie and protein targets.',
              'This fine-tunes your daily calories and training plan.',
              'Follow a ready-made plan, or skip and get smart daily suggestions.',
            ][step]}
          </Text>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {step === 0 && <GoalPicker d={d} set={setD} />}
          {step === 1 && <BodyFields d={d} set={setD} />}
          {step === 2 && <LifestyleFields d={d} set={setD} />}
          {step === 3 && (
            <View>
              {programs.map((p) => (
                <Card
                  key={p.id}
                  onPress={() => setProgramId(programId === p.id ? null : p.id)}
                  style={{ marginBottom: space.md, borderWidth: 1.5, borderColor: programId === p.id ? colors.primary : colors.border }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, backgroundColor: p.color, marginRight: space.md }} />
                    <View style={{ flex: 1 }}>
                      <Text style={font.h3}>{p.name}</Text>
                      <Text style={[font.small, { marginTop: 4 }]}>
                        {p.daysPerWeek} days/week · {p.durationWeeks} weeks · {titleCase(p.level)}
                        {p.noEquipment ? ' · No equipment' : ''}
                      </Text>
                    </View>
                    {programId === p.id && <Ionicons name="checkmark-circle" size={24} color={colors.primary} />}
                  </View>
                  <Text style={[font.small, { marginTop: space.sm }]} numberOfLines={3}>{p.description}</Text>
                  {p.daysPerWeek === d.trainingDaysPerWeek && <View style={{ marginTop: 8 }}><Pill text="Matches your schedule" color={colors.primary} /></View>}
                </Card>
              ))}
              <Pressable onPress={() => setProgramId(null)} style={{ padding: space.md, alignItems: 'center' }}>
                <Text style={{ color: programId == null ? colors.primary : colors.muted, fontWeight: '600' }}>
                  {programId == null ? '✓ ' : ''}No program: suggest workouts based on my recovery
                </Text>
              </Pressable>
            </View>
          )}
        </ScrollView>

        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, backgroundColor: colors.bg }}>
          {error && <Text style={{ color: colors.danger, marginBottom: space.sm }}>{error}</Text>}
          <Button title={step === 3 ? "Let's go" : 'Continue'} onPress={next} loading={busy} icon={step === 3 ? 'rocket' : undefined} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
