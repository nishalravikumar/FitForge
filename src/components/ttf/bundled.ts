/**
 * Reads a file bundled inside the app (Android/iOS). Release builds keep bundled files as APK resources, which can't
 * be read directly, so each one is copied to the app's private cache the first time it's needed; later reads are
 * quick. Nothing is downloaded.
 */
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import { toByteArray } from 'base64-js';

/** the bytes of a file bundled with the app */
export async function readBundled(mod: number): Promise<ArrayBuffer> {
  const asset = Asset.fromModule(mod);
  if (!asset.localUri) await asset.downloadAsync(); // resolves the bundled copy; there is no network
  let uri = asset.localUri ?? asset.uri;
  if (!uri) throw new Error('file not found in the app');
  // an APK resource name (no scheme): copy it out to a real file first
  if (!uri.includes(':')) {
    const file = `${FileSystem.cacheDirectory}model-${asset.hash ?? asset.name}.${asset.type ?? 'bin'}`;
    if (!(await FileSystem.getInfoAsync(file)).exists) await FileSystem.copyAsync({ from: uri, to: file });
    uri = file;
  }
  const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  if (!b64) throw new Error('bundled file is empty');
  const bytes = toByteArray(b64);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/**
 * Earlier versions left copies of the old 3D characters (model-*.glb) and their pictures in the cache. They are no
 * longer used, so they are deleted once, in the background, after an update.
 */
export async function clearOldCopies(): Promise<void> {
  const dir = FileSystem.cacheDirectory;
  if (!dir) return;
  for (const name of await FileSystem.readDirectoryAsync(dir)) {
    const old = /^model-.+\.(glb|gltf)$/.test(name) || /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpeg)$/.test(name);
    if (old) await FileSystem.deleteAsync(dir + name, { idempotent: true });
  }
}
