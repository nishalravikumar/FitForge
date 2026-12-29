import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../i18n/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { styles } from '../components/ui';
import { colors, font, space } from '../theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

export default function LockScreen() {
  const { unlock, unlockWithBiometrics, biometricEnabled, biometricAvailable, profile, pinLength, pinWaitUntil } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  // a lock-out from before the app was closed still applies
  const [waitUntil, setWaitUntil] = useState(pinWaitUntil);
  const [, tick] = useState(0);
  const canBio = biometricEnabled && biometricAvailable;

  useEffect(() => {
    if (canBio) unlockWithBiometrics().catch(() => {});
  }, [canBio, unlockWithBiometrics]);

  // cool-down after repeated wrong PINs (it grows each time: see AuthContext)
  useEffect(() => {
    if (!waitUntil) return;
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [waitUntil]);
  const left = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));
  const leftText = left >= 120 ? `${Math.ceil(left / 60)} min` : `${left} s`;
  const waiting = waitUntil > Date.now();

  const press = async (k: string) => {
    if (waiting) return;
    if (k === 'bio') return canBio && unlockWithBiometrics().catch(() => {});
    if (k === 'del') return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, pinLength);
    setPin(next);
    setError(null);
    if (next.length < pinLength) return;
    const r = await unlock(next);
    if (r.ok) return;
    setPin('');
    if (r.waitUntil) setWaitUntil(r.waitUntil);
    else setError('Wrong PIN');
  };

  return (
    <SafeAreaView style={[styles.screen, { justifyContent: 'center', alignItems: 'center', padding: space.xl }]}>
      <Ionicons name="lock-closed" size={36} color={colors.primary} />
      <Text style={[font.h2, { marginTop: space.md }]}>{profile?.name ? `Hi ${profile.name.split(' ')[0]}` : 'FitForge'}</Text>
      <Text style={[font.small, { marginTop: 4 }]}>Enter your PIN to unlock</Text>

      <View style={{ flexDirection: 'row', gap: 12, marginVertical: space.xl, minHeight: 16 }} accessibilityLabel={`${pin.length} digits entered`}>
        {Array.from({ length: pinLength }).map((_, i) => (
          <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i < pin.length ? colors.primary : colors.border }} />
        ))}
      </View>
      <Text style={{ color: colors.danger, minHeight: 20, marginBottom: space.md }}>
        {waiting ? `Too many wrong PINs. Try again in ${leftText}.` : error ?? ''}
      </Text>

      <View style={{ width: 270, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
        {KEYS.map((k) => {
          if (k === 'bio' && !canBio) return <View key={k} style={{ width: 76, height: 76 }} />;
          return (
            <Pressable key={k} onPress={() => press(k)} accessibilityLabel={k === 'bio' ? 'Unlock with fingerprint' : k === 'del' ? 'Delete digit' : `Digit ${k}`} style={keyStyle()}>
              {k === 'bio' ? <Ionicons name="finger-print" size={28} color={colors.primary} />
                : k === 'del' ? <Ionicons name="backspace-outline" size={26} color={colors.text} />
                  : <Text style={{ color: colors.text, fontSize: 26, fontWeight: '600' }}>{k}</Text>}
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const keyStyle = () => ({ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.card, alignItems: 'center' as const, justifyContent: 'center' as const });
