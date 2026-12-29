/**
 * Tiny in-memory channel so the guided warm-up / cool-down screen can tell the workout that opened it that it
 * finished (functions in navigation params aren't serialisable, so they're avoided).
 */
const done = new Set<string>();

export function markRoutineDone(kind: 'warmup' | 'cooldown', token?: string) {
  if (token) done.add(`${kind}:${token}`);
}

export function wasRoutineDone(kind: 'warmup' | 'cooldown', token: string) {
  return done.has(`${kind}:${token}`);
}
