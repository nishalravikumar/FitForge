import React from 'react';
import { View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import type { ActivityLevel, Goal, Level, Profile, Sex } from '../api/types';
import { Chip, Field, OptionCard } from './ui';
import { colors, font, space } from '../theme';
import { numOnly, cmToFtIn, ftInToCm, toKg, units, wStr, wUnit } from '../utils/units';

export type ProfileDraft = {
  // weights are typed in the user's unit (kg or lb); height in cm, or feet + inches in imperial
  goal?: Goal; sex?: Sex; age: string; heightCm: string; heightFt: string; heightIn: string; weightKg: string; targetWeightKg: string;
  activityLevel?: ActivityLevel; experience?: Level; trainingDaysPerWeek: number; stepGoal: string;
  /** the saved values and how they were first shown: untouched fields keep their exact saved value (no rounding drift) */
  orig?: { heightCm?: number; weightKg?: number; targetWeightKg?: number; shown: Pick<ProfileDraft, 'heightCm' | 'heightFt' | 'heightIn' | 'weightKg' | 'targetWeightKg'> };
};

export function draftFromProfile(p?: Profile | null): ProfileDraft {
  const d: ProfileDraft = {
    goal: p?.goal ?? undefined,
    sex: p?.sex ?? undefined,
    age: p?.age != null ? String(p.age) : '',
    heightCm: p?.heightCm != null ? String(p.heightCm) : '',
    heightFt: p?.heightCm != null ? String(cmToFtIn(p.heightCm).ft) : '',
    heightIn: p?.heightCm != null ? String(cmToFtIn(p.heightCm).inch) : '',
    weightKg: wStr(p?.weightKg),
    targetWeightKg: wStr(p?.targetWeightKg),
    activityLevel: p?.activityLevel ?? 'LIGHT',
    experience: p?.experience ?? 'BEGINNER',
    trainingDaysPerWeek: p?.trainingDaysPerWeek ?? 4,
    stepGoal: p?.stepGoal != null ? String(p.stepGoal) : '8000',
  };
  d.orig = {
    heightCm: p?.heightCm ?? undefined, weightKg: p?.weightKg ?? undefined, targetWeightKg: p?.targetWeightKg ?? undefined,
    shown: { heightCm: d.heightCm, heightFt: d.heightFt, heightIn: d.heightIn, weightKg: d.weightKg, targetWeightKg: d.targetWeightKg },
  };
  return d;
}

const num = (s: string) => {
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) ? v : undefined;
};

/** height in cm from what was typed (cm, or feet + inches) */
function heightOf(d: ProfileDraft): number | undefined {
  const s = d.orig?.shown;
  if (s && d.orig?.heightCm != null && s.heightCm === d.heightCm && s.heightFt === d.heightFt && s.heightIn === d.heightIn) return d.orig.heightCm;
  if (units === 'metric') return num(d.heightCm);
  const ft = num(d.heightFt), inch = num(d.heightIn) ?? 0;
  return ft != null ? ftInToCm(ft, inch) : undefined;
}

/** a weight field in kg: the exact saved value if it wasn't changed */
function weightOf(d: ProfileDraft, key: 'weightKg' | 'targetWeightKg'): number | undefined {
  if (d.orig && d.orig[key] != null && d.orig.shown[key] === d[key]) return d.orig[key];
  return toKg(d[key]) ?? undefined;
}

export function draftToPatch(d: ProfileDraft): Partial<Profile> {
  return {
    goal: d.goal, sex: d.sex, age: num(d.age), heightCm: heightOf(d), weightKg: weightOf(d, 'weightKg'),
    targetWeightKg: weightOf(d, 'targetWeightKg'), activityLevel: d.activityLevel, experience: d.experience,
    trainingDaysPerWeek: d.trainingDaysPerWeek, stepGoal: num(d.stepGoal),
  };
}

export function validateBody(d: ProfileDraft): string | null {
  const age = num(d.age), h = heightOf(d), w = weightOf(d, 'weightKg');
  if (!d.sex) return 'Select your sex (used for calorie calculation).';
  if (!age || age < 13 || age > 100) return 'Enter an age between 13 and 100.';
  if (!h || h < 100 || h > 250) return units === 'metric' ? 'Enter height in cm (100–250).' : 'Enter height in feet and inches (3′ 4″ – 8′ 2″).';
  if (!w || w < 30 || w > 300) return units === 'metric' ? 'Enter weight in kg (30–300).' : 'Enter weight in lb (66–660).';
  return null;
}

export const GOALS: { value: Goal; title: string; subtitle: string; icon: any }[] = [
  { value: 'FAT_LOSS', title: 'Lose fat', subtitle: 'Calorie deficit, high protein, strength + cardio', icon: 'flame' },
  { value: 'MUSCLE_GAIN', title: 'Build muscle', subtitle: 'Hypertrophy training with a small surplus', icon: 'body' },
  { value: 'STRENGTH', title: 'Get stronger', subtitle: 'Heavy compound lifts, progressive overload', icon: 'barbell' },
  { value: 'GENERAL_FITNESS', title: 'Stay fit & healthy', subtitle: 'Balanced training and maintenance calories', icon: 'heart' },
];

/** the goal's short name, in the chosen language */
export const goalTitle = (g: Goal) => { const x = GOALS.find((o) => o.value === g); return x ? t(x.title) : undefined; };

const ACTIVITY: { value: ActivityLevel; title: string; subtitle: string }[] = [
  { value: 'SEDENTARY', title: 'Mostly sitting', subtitle: 'Desk job, little walking' },
  { value: 'LIGHT', title: 'Lightly active', subtitle: 'Some walking, on your feet sometimes' },
  { value: 'MODERATE', title: 'Moderately active', subtitle: 'On your feet a lot or 8–10k steps' },
  { value: 'ACTIVE', title: 'Very active', subtitle: 'Physical job or 12k+ steps' },
  { value: 'VERY_ACTIVE', title: 'Athlete', subtitle: 'Hard training + active job' },
];

export function GoalPicker({ d, set }: { d: ProfileDraft; set: (d: ProfileDraft) => void }) {
  return (
    <View>
      {GOALS.map((g) => (
        <OptionCard key={g.value} title={g.title} subtitle={g.subtitle} icon={g.icon}
          selected={d.goal === g.value} onPress={() => set({ ...d, goal: g.value })} />
      ))}
    </View>
  );
}

export function BodyFields({ d, set }: { d: ProfileDraft; set: (d: ProfileDraft) => void }) {
  return (
    <View>
      <Text style={[font.small, { marginBottom: 6 }]}>Sex</Text>
      <View style={{ flexDirection: 'row', marginBottom: space.md }}>
        <Chip label="Male" active={d.sex === 'MALE'} onPress={() => set({ ...d, sex: 'MALE' })} />
        <Chip label="Female" active={d.sex === 'FEMALE'} onPress={() => set({ ...d, sex: 'FEMALE' })} />
      </View>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Age" value={d.age} onChangeText={(v) => set({ ...d, age: numOnly(v, false, 3) })} keyboardType="number-pad" placeholder="28" />
        </View>
        {units === 'metric' ? (
          <View style={{ flex: 1 }}>
            <Field label={t('Height (cm)')} value={d.heightCm} onChangeText={(v) => set({ ...d, heightCm: numOnly(v, true, 5) })} keyboardType="decimal-pad" placeholder="175" />
          </View>
        ) : (
          <>
            <View style={{ flex: 1 }}>
              <Field label={t('Height (ft)')} value={d.heightFt} onChangeText={(v) => set({ ...d, heightFt: numOnly(v, false, 1) })} keyboardType="number-pad" placeholder="5" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={t('Height (in)')} value={d.heightIn} onChangeText={(v) => set({ ...d, heightIn: numOnly(v, true, 4) })} keyboardType="number-pad" placeholder="9" />
            </View>
          </>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Field label={t('Weight ({unit})', { unit: wUnit() })} value={d.weightKg} onChangeText={(v) => set({ ...d, weightKg: numOnly(v, true, 6) })} keyboardType="decimal-pad" placeholder={units === 'metric' ? '78' : '172'} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={t('Goal weight ({unit})', { unit: wUnit() })} value={d.targetWeightKg} onChangeText={(v) => set({ ...d, targetWeightKg: numOnly(v, true, 6) })} keyboardType="decimal-pad" placeholder={t("Optional")} />
        </View>
      </View>
    </View>
  );
}

export function LifestyleFields({ d, set, showSteps = true }: { d: ProfileDraft; set: (d: ProfileDraft) => void; showSteps?: boolean }) {
  return (
    <View>
      <Text style={[font.h3, { marginBottom: space.sm }]}>Daily activity (outside workouts)</Text>
      {ACTIVITY.map((a) => (
        <OptionCard key={a.value} title={a.title} subtitle={a.subtitle} selected={d.activityLevel === a.value}
          onPress={() => set({ ...d, activityLevel: a.value })} />
      ))}
      <Text style={[font.h3, { marginVertical: space.sm }]}>Training experience</Text>
      <View style={{ flexDirection: 'row', marginBottom: space.lg }}>
        {(['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as Level[]).map((l) => (
          <Chip key={l} label={l.charAt(0) + l.slice(1).toLowerCase()} active={d.experience === l} onPress={() => set({ ...d, experience: l })} />
        ))}
      </View>
      <Text style={[font.h3, { marginBottom: space.sm }]}>Workouts per week</Text>
      <View style={{ flexDirection: 'row', marginBottom: space.lg }}>
        {[2, 3, 4, 5, 6].map((n) => (
          <Chip key={n} label={String(n)} active={d.trainingDaysPerWeek === n} onPress={() => set({ ...d, trainingDaysPerWeek: n })} />
        ))}
      </View>
      {showSteps && (
        <Field label="Daily step goal" value={d.stepGoal} onChangeText={(v) => set({ ...d, stepGoal: numOnly(v, false, 5) })} keyboardType="number-pad" />
      )}
      <Text style={{ color: colors.faint, fontSize: 12 }}>
        Used to calculate your calories (Mifflin-St Jeor), protein target and weekly training volume.
      </Text>
    </View>
  );
}
