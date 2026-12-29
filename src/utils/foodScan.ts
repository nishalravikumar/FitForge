/**
 * On-device food recognition (Android/iOS). Nothing leaves the phone. Two models look at each photo:
 *  - an Indian food model trained for FitForge on the Khana dataset (80 everyday Indian dishes; Khana is for
 *    non-commercial research and education use, so this model is optional and not in the public source), and
 *  - Google's AIY food classifier (~2,000 dishes from around the world, Apache-2.0), for everything else.
 * Their answers are combined when the guesses are matched to foods (local/services.ts matchScan).
 *
 * Each photo is looked at several ways and the answers averaged: the square the user framed on screen (mapped onto
 * the photo), the same square mirrored, a slightly wider view of it, and the photo's centre.
 */
import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import jpeg from 'jpeg-js';
import { toByteArray } from 'base64-js';
import { FOOD_LABELS } from '../local/catalog/foodLabels';
import { INDIAN_LABELS, INDIAN_PREFIX } from '../local/catalog/indianLabels';

export interface RawGuess { label: string; score: number }

/** where the framing square sat on the camera preview (screen points): lets the scan look where the user aimed */
export interface ScanFrame { previewW: number; previewH: number; x: number; y: number; size: number }

interface Net {
  model: TensorflowModel;
  labels: string[];
  /** label prefix (so the matcher knows which model said it) */
  prefix: string;
  /** what a float input expects for a white pixel: 1 (0..1 floats) or 255 (0..255 floats) */
  white: number;
  /** output position 0 is a "background" class to skip */
  background: boolean;
}

let nets: Promise<Net[]> | null = null;

/**
 * The Indian model's bundled file, or null when this build has none (the public source leaves it out; see
 * metro.config.js). A bundled file is a number on Android/iOS and a URL on the web; a missing one is an empty module.
 */
function indianModelAsset(): number | string | null {
  const m = require('../../assets/models/food/indian_food.tflite');
  return typeof m === 'number' || typeof m === 'string' ? m : null;
}

/** Start loading the models (call when the camera opens, so the first scan doesn't wait for them). */
export function prepareFoodModel(): Promise<Net[]> {
  if (!nets) {
    const indian = indianModelAsset();
    nets = Promise.all([
      ...(indian == null ? [] : [loadTensorflowModel(indian as any).then(
        (model): Net => ({ model, labels: INDIAN_LABELS, prefix: INDIAN_PREFIX, white: 255, background: false }))]),
      loadTensorflowModel(require('../../assets/models/food/food_v1.tflite')).then(
        (model): Net => ({ model, labels: FOOD_LABELS, prefix: '', white: 1, background: true })),
    ]);
    nets.catch(() => { nets = null; });
  }
  return nets;
}

export const scanAvailable = true;

type Box = { x: number; y: number; s: number };

/** the framing square in photo pixels (the preview shows the photo scaled to cover the screen, centred) */
export function frameToPhoto(f: ScanFrame, w: number, h: number): Box {
  const k = Math.max(f.previewW / w, f.previewH / h);
  const offX = (f.previewW - w * k) / 2, offY = (f.previewH - h * k) / 2;
  return clampBox({ x: (f.x - offX) / k, y: (f.y - offY) / k, s: f.size / k }, w, h);
}

function clampBox(b: Box, w: number, h: number): Box {
  const s = Math.max(16, Math.min(b.s, w, h));
  return { x: Math.round(Math.max(0, Math.min(w - s, b.x))), y: Math.round(Math.max(0, Math.min(h - s, b.y))), s: Math.round(s) };
}

const grow = (b: Box, k: number, w: number, h: number): Box =>
  clampBox({ x: b.x - (b.s * (k - 1)) / 2, y: b.y - (b.s * (k - 1)) / 2, s: b.s * k }, w, h);

/** mirror an RGB image left-to-right */
function mirror(rgb: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(rgb.length);
  for (let y = 0; y < h; y++) {
    const row = y * w * 3;
    for (let x = 0; x < w; x++) {
      const a = row + x * 3, b = row + (w - 1 - x) * 3;
      out[b] = rgb[a]; out[b + 1] = rgb[a + 1]; out[b + 2] = rgb[a + 2];
    }
  }
  return out;
}

/** image copies the scan writes to the cache are deleted straight after use: meal photos never pile up */
const forget = (uri: string | undefined) => {
  if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
};

/** The models' top guesses for a photo, most likely first within each model. */
export async function scanFood(uri: string, top = 30, frame?: ScanFrame): Promise<RawGuess[]> {
  const loaded = await prepareFoodModel();

  // work on a smaller copy (fast), already turned the right way up by the camera
  const small = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 640 } }], { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG });
  try {
    return await guess(loaded, small, top, frame);
  } finally {
    forget(small.uri);
  }
}

async function guess(loaded: Net[], small: ImageManipulator.ImageResult, top: number, frame?: ScanFrame): Promise<RawGuess[]> {
  const { width: w, height: h } = small;
  const centre: Box = clampBox({ x: (w - Math.min(w, h)) / 2, y: (h - Math.min(w, h)) / 2, s: Math.min(w, h) }, w, h);
  const aim = frame ? frameToPhoto(frame, w, h) : grow(centre, 0.85, w, h);
  const views: [Box, number, boolean][] = [[aim, 1, false], [aim, 1, true], [grow(aim, 1.3, w, h), 0.8, false], [centre, 0.6, false]];

  const pixels = async (b: Box, W: number, H: number): Promise<Uint8Array> => {
    const r = await ImageManipulator.manipulateAsync(
      small.uri,
      [{ crop: { originX: b.x, originY: b.y, width: b.s, height: b.s } }, { resize: { width: W, height: H } }],
      { compress: 1, format: ImageManipulator.SaveFormat.JPEG, base64: true },
    );
    forget(r.uri); // only the base64 copy is needed
    const img = jpeg.decode(toByteArray(r.base64 ?? ''), { useTArray: true, formatAsRGBA: false });
    if (img.width !== W || img.height !== H) throw new Error(`Unexpected image size ${img.width}x${img.height}`);
    return img.data as Uint8Array;
  };

  const out: RawGuess[] = [];
  for (const net of loaded) {
    const input = net.model.inputs[0];
    const H = input.shape[1] || 224, W = input.shape[2] || 224;
    const scale = net.model.outputs[0].dataType === 'uint8' ? 1 / 255 : 1;
    let sum: Float32Array | null = null;
    let weights = 0;
    const cache = new Map<Box, Uint8Array>();
    for (const [box, wt, flip] of views) {
      let rgb = cache.get(box) ?? (await pixels(box, W, H));
      cache.set(box, rgb);
      if (flip) rgb = mirror(rgb, W, H);
      const data = input.dataType === 'float32' ? Float32Array.from(rgb, (v) => (v / 255) * net.white) : new Uint8Array(rgb);
      const [res] = await net.model.run([data]);
      const p = res as ArrayLike<number>;
      if (!sum) sum = new Float32Array(p.length);
      for (let i = 0; i < p.length; i++) sum[i] += Number(p[i]) * scale * wt;
      weights += wt;
    }
    Array.from(sum!, (v, i) => ({ i, s: v / weights }))
      .filter((x) => (!net.background || x.i > 0) && net.labels[x.i] && net.labels[x.i] !== '__background__')
      .sort((a, b) => b.s - a.s)
      .slice(0, top)
      .forEach((x) => out.push({ label: net.prefix + net.labels[x.i], score: x.s }));
  }
  return out;
}
