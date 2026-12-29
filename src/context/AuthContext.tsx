/**
 * Local profile + app lock. There are no accounts or passwords in the on-device edition: the profile lives on the
 * phone. An optional PIN (stored only as a salted SHA-256 hash in the Android Keystore via SecureStore) and
 * fingerprint/face unlock keep the app private if someone else picks up the phone.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from '../utils/storage';
import { api } from '../api/client';
import type { Profile } from '../api/types';
import * as Local from '../local/services';
import { importJson, ready, wipe } from '../local/store';

const PIN_KEY = 'fitforge.pin';
const BIO_KEY = 'fitforge.biometric';
/** wrong-PIN count and lock-out end, kept in the Keystore so closing the app doesn't reset them */
const TRIES_KEY = 'fitforge.pin.tries';

/** Wait after every 5th wrong PIN in a row: 30 s, 1 min, 5 min, 15 min, then 1 hour each time. */
const LOCKOUTS_MS = [30_000, 60_000, 300_000, 900_000, 3_600_000];

type Tries = { fails: number; until: number };
async function readTries(): Promise<Tries> {
  try {
    const t = JSON.parse((await SecureStore.getItemAsync(TRIES_KEY)) ?? '');
    return { fails: Number(t.fails) || 0, until: Number(t.until) || 0 };
  } catch {
    return { fails: 0, until: 0 };
  }
}
const writeTries = (t: Tries) => SecureStore.setItemAsync(TRIES_KEY, JSON.stringify(t));
const clearTries = () => SecureStore.deleteItemAsync(TRIES_KEY);

interface AuthState {
  loading: boolean;
  /** kept so screens written for the server version still work: non-null whenever a profile exists */
  token: string | null;
  profile: Profile | null;
  locked: boolean;
  pinEnabled: boolean;
  pinLength: number;
  biometricEnabled: boolean;
  biometricAvailable: boolean;
  createProfile(name: string): Promise<void>;
  restoreBackup(json: string): Promise<void>;
  refreshProfile(): Promise<void>;
  updateProfile(patch: Partial<Profile> & { onboarded?: boolean }): Promise<Profile>;
  setProfile(p: Profile): void;
  setPin(pin: string): Promise<void>;
  removePin(): Promise<void>;
  setBiometric(on: boolean): Promise<void>;
  /** ok, or the time (epoch ms) until which no PIN is accepted after too many wrong ones */
  unlock(pin: string): Promise<{ ok: boolean; waitUntil?: number }>;
  /** epoch ms the PIN lock-out ends (0 = none) when the lock screen opens */
  pinWaitUntil: number;
  unlockWithBiometrics(): Promise<boolean>;
  lockNow(): void;
  eraseAll(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

async function hashPin(pin: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinLength, setPinLength] = useState(4);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pinWaitUntil, setPinWaitUntil] = useState(0);
  const pinRef = useRef(false);
  pinRef.current = pinEnabled;

  useEffect(() => {
    (async () => {
      try {
        await ready();
        const pin = await SecureStore.getItemAsync(PIN_KEY);
        const bio = (await SecureStore.getItemAsync(BIO_KEY)) === '1';
        setPinEnabled(!!pin);
        if (pin) setPinLength(JSON.parse(pin).len ?? 4);
        setBiometricEnabled(!!pin && bio);
        setLocked(!!pin);
        if (pin) setPinWaitUntil((await readTries()).until);
        if (Platform.OS !== 'web') {
          const has = await LocalAuthentication.hasHardwareAsync();
          const enrolled = has && (await LocalAuthentication.isEnrolledAsync());
          setBiometricAvailable(enrolled);
        }
        try {
          setProfile(Local.profile());
        } catch {
          setProfile(null);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // lock again whenever the app goes to the background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' && pinRef.current) setLocked(true);
    });
    return () => sub.remove();
  }, []);

  const unlockWithBiometrics = useCallback(async () => {
    if (Platform.OS === 'web') return false;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock FitForge', cancelLabel: 'Use PIN', disableDeviceFallback: true });
    if (r.success) {
      await clearTries();
      setPinWaitUntil(0);
      setLocked(false);
    }
    return r.success;
  }, []);

  const value = useMemo<AuthState>(() => ({
    loading,
    token: profile ? 'local' : null,
    profile,
    locked,
    pinEnabled,
    pinLength,
    biometricEnabled,
    biometricAvailable,
    pinWaitUntil,
    createProfile: async (name) => {
      setProfile(await Local.createProfile(name));
    },
    restoreBackup: async (json) => {
      await importJson(json);
      try {
        setProfile(Local.profile());
      } catch {
        setProfile(null);
      }
    },
    refreshProfile: async () => {
      setProfile(await api<Profile>('/profile'));
    },
    updateProfile: async (patch) => {
      const p = await api<Profile>('/profile', { method: 'PUT', body: patch });
      setProfile(p);
      return p;
    },
    setProfile,
    setPin: async (pin) => {
      if (!/^\d{4,8}$/.test(pin)) throw new Error('Use 4 to 8 digits.');
      const salt = Crypto.randomUUID();
      await SecureStore.setItemAsync(PIN_KEY, JSON.stringify({ salt, hash: await hashPin(pin, salt), len: pin.length }));
      await clearTries();
      setPinEnabled(true);
      setPinLength(pin.length);
    },
    removePin: async () => {
      await SecureStore.deleteItemAsync(PIN_KEY);
      await SecureStore.deleteItemAsync(BIO_KEY);
      await clearTries();
      setPinEnabled(false);
      setBiometricEnabled(false);
      setLocked(false);
    },
    setBiometric: async (on) => {
      await SecureStore.setItemAsync(BIO_KEY, on ? '1' : '0');
      setBiometricEnabled(on);
    },
    unlock: async (pin) => {
      const raw = await SecureStore.getItemAsync(PIN_KEY);
      if (!raw) {
        setLocked(false);
        return { ok: true };
      }
      // checked here, not only on screen, so it holds however the PIN is entered
      const tries = await readTries();
      if (tries.until > Date.now()) return { ok: false, waitUntil: tries.until };
      const { salt, hash } = JSON.parse(raw);
      if ((await hashPin(pin, salt)) === hash) {
        await clearTries();
        setPinWaitUntil(0);
        setLocked(false);
        return { ok: true };
      }
      const fails = tries.fails + 1;
      const until = fails % 5 === 0 ? Date.now() + LOCKOUTS_MS[Math.min(fails / 5 - 1, LOCKOUTS_MS.length - 1)] : 0;
      await writeTries({ fails, until });
      setPinWaitUntil(until);
      return { ok: false, waitUntil: until || undefined };
    },
    unlockWithBiometrics,
    lockNow: () => {
      if (pinEnabled) setLocked(true);
    },
    eraseAll: async () => {
      await wipe();
      await SecureStore.deleteItemAsync(PIN_KEY);
      await SecureStore.deleteItemAsync(BIO_KEY);
      await clearTries();
      setPinEnabled(false);
      setBiometricEnabled(false);
      setLocked(false);
      setProfile(null);
    },
  }), [loading, profile, locked, pinWaitUntil, pinEnabled, pinLength, biometricEnabled, biometricAvailable, unlockWithBiometrics]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
