/**
 * Data access for the screens. In this on-device edition there is no server: every call is answered by the local
 * router (src/local/router.ts) using data stored privately on the phone.
 */
import { handle } from '../local/router';
import { ApiError } from './errors';

export { ApiError };

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; timeoutMs?: number };

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  try {
    return (await handle(opts.method ?? 'GET', path, opts.body)) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (__DEV__) console.warn('local api error', path, e); // release builds don't write the phone's log
    throw new ApiError((e as Error)?.message || 'Something went wrong', 500);
  }
}

/** Local calendar date as YYYY-MM-DD */
export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
