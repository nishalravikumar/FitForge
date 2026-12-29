/**
 * Browser preview: the food model only runs in the phone app. For testing the screens, set
 * `window.__ffscan = [{ label: 'Hyderabadi biryani', score: 0.7 }, ...]` (development builds only).
 */
export interface RawGuess { label: string; score: number }
export interface ScanFrame { previewW: number; previewH: number; x: number; y: number; size: number }

export const scanAvailable = false;

export function prepareFoodModel(): Promise<null> {
  return Promise.resolve(null);
}

export async function scanFood(_uri: string, _top?: number, _frame?: ScanFrame): Promise<RawGuess[]> {
  const fake = __DEV__ ? (globalThis as any).__ffscan : undefined;
  if (Array.isArray(fake)) return fake;
  throw new Error('Food scanning works in the phone app.');
}
