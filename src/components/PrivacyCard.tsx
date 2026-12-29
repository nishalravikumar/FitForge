import React, { useState } from 'react';
import { Platform, Pressable, Share, Switch, TextInput, View } from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { Ionicons } from '@expo/vector-icons';
import { Alert } from '../utils/alert';
import { useAuth } from '../context/AuthContext';
import { exportJson } from '../local/store';
import { Button, Card, Field } from './ui';
import { colors, font, radius, space } from '../theme';

type Mode = null | 'pin' | 'export' | 'import';

/** App lock (PIN + fingerprint), backup export/import and erase-all, all fully offline. */
export function PrivacyCard() {
  const { pinEnabled, biometricAvailable, biometricEnabled, setPin, removePin, setBiometric, lockNow, restoreBackup, eraseAll } = useAuth();
  const [mode, setMode] = useState<Mode>(null);
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setMode(null);
    setPin1('');
    setPin2('');
    setText('');
  };

  const savePin = async () => {
    if (!/^\d{4,8}$/.test(pin1)) return Alert.alert('PIN', 'Use 4 to 8 digits.');
    if (pin1 !== pin2) return Alert.alert('PIN', "The two PINs don't match.");
    setBusy(true);
    try {
      await setPin(pin1);
      close();
      Alert.alert('App lock on', 'FitForge will ask for this PIN when you open it. If you forget it, the only way back in is to clear the app data (which erases your logs), so keep a backup.');
    } finally {
      setBusy(false);
    }
  };

  const doExport = async () => {
    const json = exportJson();
    if (Platform.OS === 'web') {
      setText(json);
      setMode('export');
      return;
    }
    Alert.alert(
      'Export backup?',
      "The backup is plain text with your workouts, body weight and food log. It isn't protected by your PIN, so only save or send it somewhere private (for example your own notes or drive).",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Export', onPress: async () => {
            try {
              await Share.share({ message: json, title: 'FitForge backup' });
            } catch (e: any) {
              Alert.alert('Export failed', e?.message ?? 'Could not share the backup');
            }
          },
        },
      ],
    );
  };

  const doImport = () => {
    Alert.alert('Replace all data?', 'Everything on this phone will be replaced by the backup.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Replace', style: 'destructive', onPress: async () => {
          setBusy(true);
          try {
            await restoreBackup(text);
            close();
            Alert.alert('Backup restored');
          } catch (e: any) {
            Alert.alert('Import failed', e?.message ?? 'Not a valid backup');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const erase = () =>
    Alert.alert('Erase everything?', 'All workouts, food, weight, steps and your profile will be permanently deleted from this phone. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Erase', style: 'destructive', onPress: () => eraseAll() },
    ]);

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="shield-checkmark" size={20} color={colors.primary} />
        <Text style={font.h3}>Privacy & data</Text>
      </View>
      <Text style={[font.small, { marginTop: 6, lineHeight: 19 }]}>
        No account and no internet: your data is stored only inside this app on this phone and is never uploaded or backed up to any cloud.
      </Text>

      {/* ------------- app lock ------------- */}
      <View style={{ marginTop: space.lg }}>
        <Row icon="keypad" label="App lock (PIN)" value={pinEnabled ? 'On' : 'Off'} />
        {mode === 'pin' ? (
          <View style={{ marginTop: space.sm }}>
            <Field label="New PIN (4–8 digits)" value={pin1} onChangeText={(v) => setPin1(v.replace(/\D/g, ''))} keyboardType="number-pad" secureTextEntry maxLength={8} />
            <Field label="Repeat PIN" value={pin2} onChangeText={(v) => setPin2(v.replace(/\D/g, ''))} keyboardType="number-pad" secureTextEntry maxLength={8} />
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button title="Save PIN" small onPress={savePin} loading={busy} />
              <Button title="Cancel" small variant="ghost" onPress={close} />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm }}>
            <Button title={pinEnabled ? 'Change PIN' : 'Set a PIN'} small variant="secondary" onPress={() => setMode('pin')} />
            {pinEnabled && <Button title="Lock now" small variant="secondary" icon="lock-closed" onPress={lockNow} />}
            {pinEnabled && (
              <Button title="Remove PIN" small variant="ghost" onPress={() => Alert.alert('Remove app lock?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => removePin() }])} />
            )}
          </View>
        )}
        {pinEnabled && biometricAvailable && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.md }}>
            <Text style={{ color: colors.text }}>Unlock with fingerprint / face</Text>
            <Switch value={biometricEnabled} onValueChange={(v) => setBiometric(v)} trackColor={{ true: colors.primary, false: colors.border }} />
          </View>
        )}
      </View>

      {/* ------------- backup ------------- */}
      <View style={{ marginTop: space.lg }}>
        <Row icon="cloud-offline" label="Backup" value="Manual" />
        <Text style={[font.small, { marginTop: 4 }]}>
          Export a backup before changing phones or reinstalling. It's plain text you can save wherever you choose.
        </Text>
        {mode === 'export' && (
          <TextInput value={text} multiline editable={false} selectTextOnFocus accessibilityLabel="Backup text" style={boxStyle()} />
        )}
        {mode === 'import' && (
          <TextInput value={text} onChangeText={setText} multiline placeholder={t("Paste backup text here")} placeholderTextColor={colors.faint} accessibilityLabel="Backup text to import" style={boxStyle()} />
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm }}>
          {mode === 'import' ? (
            <>
              <Button title="Import" small onPress={doImport} loading={busy} disabled={!text.trim()} />
              <Button title="Cancel" small variant="ghost" onPress={close} />
            </>
          ) : mode === 'export' ? (
            <Button title="Done" small variant="ghost" onPress={close} />
          ) : (
            <>
              <Button title="Export backup" small variant="secondary" icon="share-outline" onPress={doExport} />
              <Button title="Import backup" small variant="secondary" icon="download-outline" onPress={() => setMode('import')} />
            </>
          )}
        </View>
      </View>

      <Pressable onPress={erase} style={{ marginTop: space.xl, alignSelf: 'flex-start' }} accessibilityRole="button">
        <Text style={{ color: colors.danger, fontWeight: '700' }}>Erase all data on this phone</Text>
      </Pressable>
    </Card>
  );
}

function Row({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Ionicons name={icon} size={17} color={colors.muted} />
      <Text style={{ color: colors.text, fontWeight: '600', marginLeft: 8, flex: 1 }}>{label}</Text>
      <Text style={{ color: colors.muted }}>{value}</Text>
    </View>
  );
}

const boxStyle = () => ({
  minHeight: 110, maxHeight: 200, marginTop: space.sm, backgroundColor: colors.card2, color: colors.text,
  borderRadius: radius.md, padding: space.md, textAlignVertical: 'top' as const, fontSize: 12,
});
