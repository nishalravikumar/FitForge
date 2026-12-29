/**
 * The TalktoFit exercise files bundled with FitForge (assets/ttf, from https://github.com/cihataykas/talktofit-3d-exercises,
 * MIT; the gym machines from gym3d, MIT: see assets/ttf/LICENSE-*.txt). Every exercise has a clip (catalog.ts), both bodies.
 * Everything is read from inside the app; nothing is downloaded.
 */
import { Platform } from 'react-native';
import { Asset as ExpoAsset } from 'expo-asset';
import * as THREE from 'three';
import { clearOldCopies, readBundled } from './bundled';
import { Asset, readClip, type ClipHeader, type Header, type RigHeader, type Sex } from './asset';

import { CLIPS, SHARED as SHARED_FILES, TTF_EXERCISES } from './catalog';

export { TTF_EXERCISES };
const SHARED = SHARED_FILES as Record<string, [Header, number]>;
/** the skin pictures, as raw 1024x1024 grey bytes (made from TalktoFit's greyscale .jpg; no decoding needed) */
const SKINS: Record<Sex, number> = {
  male: require('../../../assets/ttf/skins/male.l8.bin'),
  female: require('../../../assets/ttf/skins/female.l8.bin'),
};

async function bytes(mod: number): Promise<ArrayBuffer> {
  if (Platform.OS !== 'web') return readBundled(mod);
  const res = await fetch(ExpoAsset.fromModule(mod).uri);
  return res.arrayBuffer();
}

// rigs, equipment and skins are shared by many clips: read each once. The two bodies' rigs and skins stay in
// memory; equipment is kept for the most recently used pieces only, so browsing every exercise can't fill memory.
const cache = new Map<string, Promise<unknown>>();
const KEEP_EQUIPMENT = 40;
function once<T>(key: string, make: () => Promise<T>): Promise<T> {
  let p = cache.get(key) as Promise<T> | undefined;
  if (p) {
    // most recently used last
    cache.delete(key);
    cache.set(key, p);
    return p;
  }
  p = make();
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  const kept = [...cache.keys()].filter((k) => k.startsWith('equipment/'));
  for (const k of kept.slice(0, Math.max(0, kept.length - KEEP_EQUIPMENT))) cache.delete(k);
  return p;
}

export const hasTtf = (slug?: string) => !!slug && slug in TTF_EXERCISES;

export async function loadClip(clip: string, sex: Sex) {
  const mod = CLIPS[`${clip}-${sex}`];
  if (mod == null) throw new Error(`no clip ${clip}-${sex}`);
  return readClip(await bytes(mod));
}

function shared<H extends Header>(key: string): Promise<Asset<H>> {
  return once(key, async () => {
    const entry = SHARED[key];
    if (!entry) throw new Error(`missing file ${key}`);
    return new Asset(entry[0] as H, await bytes(entry[1]));
  });
}
export const loadRig = (name: string) => shared<RigHeader>(`rigs/${name}`);
export const loadEquipment = (name: string) => shared<Header>(`equipment/${name}`);

/** the skin picture as a texture (grey copied into red, green and blue) */
export function loadSkin(sex: Sex): Promise<THREE.DataTexture> {
  return once(`skin/${sex}`, async () => {
    const grey = new Uint8Array(await bytes(SKINS[sex]));
    const side = Math.round(Math.sqrt(grey.length));
    const rgba = new Uint8Array(4 * grey.length);
    const words = new Uint32Array(rgba.buffer); // little-endian: one write per pixel
    for (let i = 0; i < grey.length; i++) { const g = grey[i]; words[i] = 0xff000000 | (g << 16) | (g << 8) | g; }
    const tex = new THREE.DataTexture(rgba, side, side, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false; // the rigs count v from the top of the picture
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  });
}

let tidied = false;
/** read the chosen body's skin picture and its most used rig ahead of time (errors are ignored: the demo retries) */
export function preloadBody(sex: Sex) {
  if (!tidied && Platform.OS !== 'web') {
    tidied = true;
    clearOldCopies().catch(() => {}); // housekeeping only
  }
  loadSkin(sex).catch(() => {});
  if (`rigs/body-grip-${sex}` in SHARED) loadRig(`body-grip-${sex}`).catch(() => {});
}

export type { ClipHeader, Sex };
