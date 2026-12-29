#!/usr/bin/env node
/**
 * Writes src/licences/notices.json: the licence of every open-source package inside the app, for the in-app
 * Licences screen (their licences ask for their notices to ship with the app).
 *
 *   node tools/make-licences.cjs <bundle source map> [apk]
 *
 * - JavaScript packages: read from the source map of an Android export, so only what is really bundled is listed:
 *     npx expo export --platform android --source-maps --output-dir <dir>
 * - Android libraries: read from an APK's META-INF/*.version files (Google's AndroidX and Kotlin libraries).
 * Run it again after adding or updating a dependency.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const [mapFile, apkFile] = process.argv.slice(2);
if (!mapFile) { console.error('usage: node tools/make-licences.cjs <bundle .map> [apk]'); process.exit(1); }

// --- JavaScript packages in the bundle ---
const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
const dirs = new Set();
for (const s of map.sources) {
  const p = s.replace(/\\/g, '/');
  const i = p.lastIndexOf('node_modules/');
  if (i < 0) continue;
  const rest = p.slice(i + 'node_modules/'.length).split('/');
  const name = rest[0].startsWith('@') ? rest.slice(0, 2).join('/') : rest[0];
  // the folder on disk (nested node_modules kept)
  const abs = path.resolve(ROOT, p.slice(0, i), 'node_modules', name);
  dirs.add(fs.existsSync(abs) ? abs : path.join(ROOT, 'node_modules', name));
}

const LICENCE_FILE = /^(licen[cs]e|copying)([-.][\w.-]*)?$/i;
const licenceIn = (dir) => {
  const file = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => LICENCE_FILE.test(f));
  return file ? fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim() : '';
};
// Packages published without a licence file use the licence of the project they come from (all MIT)
const FAMILY = [
  [/^@react-native\/|^metro/, 'react-native'],
  [/^expo/, '@expo/config'],
];
const MIT = (holder) => licenceIn(path.join(ROOT, 'node_modules', 'react-native'))
  .replace(/Copyright \(c\) .*/, `Copyright (c) ${holder}`);
const HOLDER = { '@react-three/fiber': 'Poimandres' };
const packages = [];
for (const dir of [...dirs].sort()) {
  const pj = path.join(dir, 'package.json');
  if (!fs.existsSync(pj)) continue;
  const meta = JSON.parse(fs.readFileSync(pj, 'utf8'));
  const licence = typeof meta.license === 'string' ? meta.license : meta.license?.type ?? (meta.licenses || []).map((l) => l.type).join(' OR ');
  let text = licenceIn(dir);
  const family = FAMILY.find(([re]) => re.test(meta.name));
  if (!text && family) text = licenceIn(path.join(ROOT, 'node_modules', family[1]));
  if (!text && HOLDER[meta.name] && licence === 'MIT') text = MIT(HOLDER[meta.name]);
  if (!text) {
    console.warn('no licence text for', meta.name);
    // a few packages ship no licence file; their package.json names the licence and the author
    const author = typeof meta.author === 'string' ? meta.author : meta.author?.name;
    text = `${licence || 'See the package'} licence${author ? `, Copyright (c) ${author}` : ''}. Full text: see the "${licence}" licence below or https://www.npmjs.com/package/${meta.name}`;
  }
  packages.push({ name: meta.name, version: meta.version, licence: licence || 'see text', text });
}
// skip the app itself
const own = packages.filter((p) => p.name !== 'fitforge-local');
// the same text is stored once
const texts = [];
const list = own.map((p) => {
  let t = texts.indexOf(p.text);
  if (t < 0) { texts.push(p.text); t = texts.length - 1; }
  return [p.name, p.version, p.licence, t];
});

// --- Android libraries in the APK ---
const android = [];
if (apkFile) {
  const buf = fs.readFileSync(apkFile);
  // walk the zip's central directory for META-INF/<group>_<artifact>.version entries
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  const count = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    const nameLen = buf.readUInt16LE(at + 28), extra = buf.readUInt16LE(at + 30), comment = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    const m = /^META-INF\/(.+)_(.+)\.version$/.exec(name);
    if (m) {
      const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20);
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const raw = buf.subarray(start, start + size);
      const version = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8').trim();
      android.push([`${m[1]}:${m[2]}`, version]);
    }
    at += 46 + nameLen + extra + comment;
  }
  android.sort((a, b) => a[0].localeCompare(b[0]));
}

// --- FitForge itself and the bundled 3D models and food model ---
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n').trim();
const apache = read('assets/models/food/LICENSE-food_v1-Apache-2.0.txt');
const bundled = [
  ['FitForge', 'The app\'s own code', 'MIT', read('LICENSE')],
  ['TalktoFit 3D Exercises', 'Exercise clips, male and female bodies, muscle areas and mistakes; the still pictures, portraits and muscle chart are rendered from them. https://github.com/cihataykas/talktofit-3d-exercises', 'MIT', read('assets/ttf/LICENSE-talktofit.txt')],
  ['gym3d', 'Gym equipment models. https://github.com/devteamdrew/gym3d', 'MIT', read('assets/ttf/LICENSE-gym3d.txt')],
  ['AIY Vision food classifier V1', 'The Snap meal food recognition model, Copyright Google LLC, used unchanged.', 'Apache-2.0', apache],
];
let apacheAt = texts.indexOf(apache);
if (apacheAt < 0) { texts.push(apache); apacheAt = texts.length - 1; }

const out = path.join(ROOT, 'src', 'licences', 'notices.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ bundled, packages: list, texts, android, apache: apacheAt }) + '\n');
console.log(`${list.length} packages, ${texts.length} licence texts, ${android.length} Android libraries -> ${path.relative(ROOT, out)} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
const byLicence = {};
for (const p of list) byLicence[p[2]] = (byLicence[p[2]] || 0) + 1;
console.log(byLicence);
