import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../i18n/Text';
import { Alert } from '../utils/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import type { Profile } from '../api/types';
import { useRootNav } from '../hooks/useApi';
import { useBackClose } from '../hooks/useBackClose';
import { Button, Card, Segmented, styles } from '../components/ui';
import { useTheme } from '../context/ThemeContext';
import { PrivacyCard } from '../components/PrivacyCard';
import { AvatarPortrait } from '../components/AvatarPortrait';
import { BodyFields, GoalPicker, LifestyleFields, ProfileDraft, draftFromProfile, draftToPatch, validateBody } from '../components/ProfileForm';
import { colors, font, goalLabels, space } from '../theme';
import { fmtH, fmtW } from '../utils/units';
import { usePrefs } from '../context/PrefsContext';
import { LANGS, t } from '../i18n';
import { goalTitle } from '../components/ProfileForm';
import { Stagger } from '../components/motion';

export default function ProfileScreen() {
  const nav = useRootNav();
  const { profile, updateProfile, setProfile } = useAuth();
  const [d, setD] = useState<ProfileDraft>(draftFromProfile(profile));
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const { mode, setMode } = useTheme();
  const { units, setUnits, lang, setLang, density, setDensity, home, setHome, train, setTrain } = usePrefs();
  const [langOpen, setLangOpen] = useState(false);
  const [moreDisplay, setMoreDisplay] = useState(false);

  useEffect(() => {
    if (!editing) setD(draftFromProfile(profile));
  }, [profile, editing]);
  // back swipe while editing closes the form (same as Cancel) instead of jumping to the Today tab
  useBackClose(editing, () => setEditing(false));

  if (!profile) return null;

  const save = async () => {
    const err = validateBody(d);
    if (err) return Alert.alert('Check your details', err);
    setSaving(true);
    try {
      await updateProfile(draftToPatch(d));
      setEditing(false);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSaving(false);
    }
  };

  const stopProgram = async () => {
    try {
      setProfile(await api<Profile>('/programs/deactivate', { method: 'POST' }));
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
<Stagger>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{profile.name?.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ marginLeft: space.md, flex: 1 }}>
            <Text style={font.h2}>{profile.name}</Text>
            <Text style={font.small}>{profile.email}</Text>
          </View>
        </View>

        {!editing ? (
          <>
            <Card>
              <InfoRow label="Goal" value={profile.goal ? goalTitle(profile.goal) ?? goalLabels[profile.goal] : '–'} />
              <InfoRow label="Weight" value={`${fmtW(profile.weightKg)}${profile.targetWeightKg ? ` → ${fmtW(profile.targetWeightKg)}` : ''}`} />
              <InfoRow label="Height" value={fmtH(profile.heightCm)} />
              <InfoRow label="Age" value={String(profile.age ?? '–')} />
              <InfoRow label="Workouts / week" value={String(profile.trainingDaysPerWeek ?? '–')} />
              <InfoRow label="Step goal" value={(profile.stepGoal ?? 8000).toLocaleString()} />
              <Button title="Edit profile & goals" variant="secondary" style={{ marginTop: space.md }} onPress={() => setEditing(true)} />
            </Card>

            <Card onPress={() => nav.navigate('Avatar')}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <AvatarPortrait size={72} />
                <View style={{ flex: 1, marginLeft: space.md }}>
                  <Text style={font.h3}>Your avatar</Text>
                  <Text style={font.small}>Choose the male or female body that demonstrates every exercise.</Text>
                </View>
                <Text style={{ color: colors.accent, fontWeight: '700' }}>Edit ›</Text>
              </View>
            </Card>

            <Card>
              <Text style={[font.h3, { marginBottom: space.md }]}>Settings</Text>

              <SettingLabel icon="contrast-outline" title="Appearance" />
              <Segmented
                value={mode}
                onChange={setMode}
                options={[{ value: 'dark', label: '🌙  ' + t('Dark') }, { value: 'light', label: '☀️  ' + t('Light') }]}
              />

              <SettingLabel icon="speedometer-outline" title="Units" />
              <Segmented
                value={units}
                onChange={setUnits}
                options={[{ value: 'metric', label: 'kg · cm' }, { value: 'imperial', label: 'lb · ft/in' }]}
              />

              <SettingLabel icon="language-outline" title="Language" />
              <Pressable
                onPress={() => setLangOpen((o) => !o)}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card2, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 }}
              >
                <Text style={{ flex: 1, color: colors.text, fontWeight: '700' }}>{LANGS.find((l) => l.code === lang)?.name ?? 'English'}</Text>
                <Ionicons name={langOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
              </Pressable>
              {langOpen && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: space.sm }}>
                  {LANGS.map((l) => (
                    <Pressable
                      key={l.code}
                      onPress={() => { setLangOpen(false); if (l.code !== lang) setLang(l.code); }}
                      accessibilityRole="button"
                      accessibilityLabel={l.english}
                      style={{
                        width: '31%', paddingVertical: 10, borderRadius: 12, alignItems: 'center',
                        borderWidth: 1.5, borderColor: l.code === lang ? colors.primary : colors.border,
                        backgroundColor: l.code === lang ? colors.selectedBg : colors.card,
                      }}
                    >
                      <Text style={{ color: colors.text, fontWeight: '700' }}>{l.name}</Text>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>{l.english}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <Text style={[font.tiny, { marginTop: space.sm }]}>Exercise and food names stay in English.</Text>

              <Pressable
                onPress={() => setMoreDisplay((o) => !o)}
                accessibilityRole="button"
                hitSlop={6}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: space.lg, paddingVertical: 6 }}
              >
                <Text style={{ color: colors.accent, fontWeight: '700' }}>{t(moreDisplay ? 'Fewer display options' : 'More display options')}</Text>
                <Ionicons name={moreDisplay ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accent} style={{ marginLeft: 4 }} />
              </Pressable>
              {moreDisplay && (
                <>
                <SettingLabel icon="grid-outline" title="Layout" />
                <Segmented
                  value={density}
                  onChange={setDensity}
                  options={[{ value: 'comfortable', label: t('Comfortable') }, { value: 'compact', label: t('Compact') }]}
                />
  
                <SettingLabel icon="home-outline" title="Home screen" />
                <Segmented
                  value={home}
                  onChange={setHome}
                  options={[{ value: 'full', label: t('Full') }, { value: 'focused', label: t('Focused') }]}
                />
                <Text style={[font.tiny, { marginTop: 6 }]}>Focused hides quests and the recovery map on Today.</Text>
  
                <SettingLabel icon="barbell-outline" title="Train screen" />
                <Segmented
                  value={train}
                  onChange={setTrain}
                  options={[{ value: 'overview', label: t('Overview') }, { value: 'tabs', label: t('Tabs') }]}
                />
                <Text style={[font.tiny, { marginTop: 6 }]}>Overview shows everything on one page. Tabs splits it into four lists.</Text>
                </>
              )}
            </Card>

            <Card>
              <Text style={font.small}>Training program</Text>
              <Text style={[font.h3, { marginTop: 4 }]}>{profile.activeProgramName ?? 'Smart suggestions (no program)'}</Text>
              <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
                {profile.activeProgramId ? (
                  <>
                    <Button title="View" small variant="secondary" onPress={() => nav.navigate('ProgramDetail', { id: profile.activeProgramId! })} />
                    <Button title="Stop program" small variant="ghost" onPress={stopProgram} />
                  </>
                ) : (
                  <Button title="Browse programs" small variant="secondary" onPress={() => nav.navigate('Tabs', { screen: 'Train' })} />
                )}
              </View>
            </Card>

            <Card>
              <Text style={font.h3}>About your numbers</Text>
              <Text style={[font.small, { marginTop: space.sm, lineHeight: 19 }]}>
                Calories use the Mifflin-St Jeor formula × your activity level, adjusted for your goal (−20% fat loss, +10% muscle gain).
                Protein is 1.6–2.2 g per kg. Half of the calories from steps and workouts are added back to your daily budget.
              </Text>
            </Card>

            <PrivacyCard />
            <Button title="Open-source licences" small variant="ghost" icon="document-text-outline" onPress={() => nav.navigate('Licences')} />
          </>
        ) : (
          <>
            <Text style={font.h3}>Goal</Text>
            <GoalPicker d={d} set={setD} />
            <Text style={font.h3}>Body</Text>
            <BodyFields d={d} set={setD} />
            <LifestyleFields d={d} set={setD} />
            <Button title="Save changes" onPress={save} loading={saving} />
            <Button title="Cancel" variant="ghost" onPress={() => setEditing(false)} />
          </>
        )}
      </Stagger>
</ScrollView>
    </SafeAreaView>
  );
}

function SettingLabel({ icon, title }: { icon: keyof typeof Ionicons.glyphMap; title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space.md, marginBottom: space.sm }}>
      <Ionicons name={icon} size={16} color={colors.muted} />
      <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 13 }}>{title}</Text>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.border }}>
      <Text style={{ color: colors.muted }}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}
