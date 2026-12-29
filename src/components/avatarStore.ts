/** The current avatar, shared by every 3D demo. Loaded from the on-device quest data and updated when changed. */
import { useEffect, useSyncExternalStore } from 'react';
import { api } from '../api/client';
import type { AvatarLook, GameState } from '../api/types';

/** until the profile is read: the male body, nothing developed yet */
const DEFAULT_LOOK: AvatarLook = { sex: 'MALE', evolution: 0, growth: {} };

let look: AvatarLook = DEFAULT_LOOK;
let loaded = false;
const listeners = new Set<() => void>();

export function setAvatarLook(l: AvatarLook) {
  look = l;
  loaded = true;
  listeners.forEach((f) => f());
}

export async function refreshAvatar() {
  try {
    const g = await api<GameState>('/game');
    setAvatarLook(g.avatar);
  } catch {
    /* no profile yet: keep the default body */
  }
}

export function useAvatarLook(): AvatarLook {
  const l = useSyncExternalStore(
    (f) => { listeners.add(f); return () => { listeners.delete(f); }; },
    () => look,
    () => look,
  );
  useEffect(() => { if (!loaded) { loaded = true; refreshAvatar(); } }, []);
  return l;
}
