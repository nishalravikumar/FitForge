import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { Button, Field, styles } from '../components/ui';
import { colors, font, radius, space } from '../theme';

/** First launch: create the on-device profile (just a name), or restore a backup. */
export default function AuthScreen() {
  const { createProfile, restoreBackup } = useAuth();
  const [name, setName] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [backup, setBackup] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setError(null);
    if (!name.trim()) return setError('Tell us your name.');
    setBusy(true);
    try {
      await createProfile(name.trim());
    } catch (e: any) {
      setError(e.message ?? 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setError(null);
    if (!backup.trim()) return setError('Paste the backup text first.');
    setBusy(true);
    try {
      await restoreBackup(backup);
    } catch (e: any) {
      setError(e.message ?? 'Could not restore that backup');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.xl, flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: space.xxl }}>
            {/* the launcher icon itself, so the first screen matches what the user tapped */}
            <Image source={require('../../assets/icon.png')} style={{ width: 88, height: 88, borderRadius: 24 }} accessibilityLabel="FitForge" />
            <Text style={[font.h1, { marginTop: space.lg }]}>FitForge</Text>
            <Text style={[font.small, { textAlign: 'center', marginTop: 6 }]}>
              Training programs for every level, 3D exercise guides, workout logging, nutrition and steps.
            </Text>
          </View>

          <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, marginBottom: space.xl, gap: 10 }}>
            <Ionicons name="lock-closed" size={18} color={colors.primary} style={{ marginTop: 2 }} />
            <Text style={[font.small, { flex: 1, lineHeight: 19 }]}>
              Private by design: no account, no internet. Everything you log stays on this phone. You can add a PIN lock in Profile.
            </Text>
          </View>

          {!restoring ? (
            <>
              <Field label="Your name" value={name} onChangeText={setName} placeholder={t("What should we call you?")} autoCapitalize="words" />
              {error && <Text style={{ color: colors.danger, marginBottom: space.md }}>{error}</Text>}
              <Button title="Get started" onPress={start} loading={busy} />
              <Button title="Restore from a backup" variant="ghost" style={{ marginTop: space.sm }} onPress={() => { setError(null); setRestoring(true); }} />
            </>
          ) : (
            <>
              <Text style={[font.small, { marginBottom: space.sm }]}>Paste the backup text you exported from FitForge (Profile → Export backup).</Text>
              <TextInput
                value={backup}
                onChangeText={setBackup}
                multiline
                placeholder='{"app":"fitforge-local", ...}'
                placeholderTextColor={colors.faint}
                accessibilityLabel="Backup text"
                style={{ minHeight: 140, maxHeight: 260, backgroundColor: colors.card, color: colors.text, borderRadius: radius.md, padding: space.md, textAlignVertical: 'top', marginBottom: space.md }}
              />
              {error && <Text style={{ color: colors.danger, marginBottom: space.md }}>{error}</Text>}
              <Button title="Restore" onPress={restore} loading={busy} />
              <Button title="Back" variant="ghost" style={{ marginTop: space.sm }} onPress={() => { setError(null); setRestoring(false); }} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
