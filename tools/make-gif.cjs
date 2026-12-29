#!/usr/bin/env node
/**
 * Makes docs/demo.gif, the README animation, from frames rendered by the web preview:
 *   1. npx expo start --web, then open http://localhost:8081/?thumbs=1&gif=1 with a receiver saving the posted
 *      PNGs (gif-<clip>-<frame>.png and gif-<clip>-meta.txt) into one folder (see ThumbMaker.tsx)
 *   2. node tools/make-gif.cjs <that folder> [out.gif] [size]
 * Uses only pngjs (already a dependency). One shared 256-colour palette (median cut), plain LZW, looping forever.
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const [dir, outArg, sizeArg] = process.argv.slice(2);
if (!dir) { console.error('usage: node tools/make-gif.cjs <frames folder> [out.gif] [size]'); process.exit(1); }
const out = outArg || path.join(__dirname, '..', 'docs', 'demo.gif');
const SIZE = Number(sizeArg || 320);

// --- read and shrink the frames (box filter) ---
const names = fs.readdirSync(dir).filter((n) => /^gif-\d+-\d+\.png$/.test(n)).sort();
const clips = [...new Set(names.map((n) => n.split('-')[1]))];
const frames = [];
for (const name of names) {
  const png = PNG.sync.read(fs.readFileSync(path.join(dir, name)));
  const k = png.width / SIZE;
  const px = new Uint8Array(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = Math.floor(y * k); yy < Math.floor((y + 1) * k); yy++) for (let xx = Math.floor(x * k); xx < Math.floor((x + 1) * k); xx++) {
      const i = (yy * png.width + xx) * 4; r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; n++;
    }
    const o = (y * SIZE + x) * 3; px[o] = r / n; px[o + 1] = g / n; px[o + 2] = b / n;
  }
  frames.push({ clip: name.split('-')[1], px });
}
// frame time: each clip plays one loop at its own speed (30 frames a second when the clip doesn't say)
const delayOf = {};
for (const c of clips) {
  const metaFile = path.join(dir, `gif-${c}-meta.txt`);
  const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
  const count = frames.filter((f) => f.clip === c).length;
  const seconds = meta.frames ? meta.frames / (meta.fps || 30) : 2.4;
  delayOf[c] = Math.max(4, Math.round((seconds / count) * 100)); // hundredths of a second
}

// --- one palette for all frames: median cut over a 5-bit colour histogram ---
const hist = new Map();
for (const f of frames) for (let i = 0; i < f.px.length; i += 3) {
  const key = ((f.px[i] >> 3) << 10) | ((f.px[i + 1] >> 3) << 5) | (f.px[i + 2] >> 3);
  hist.set(key, (hist.get(key) || 0) + 1);
}
let boxes = [[...hist.entries()].map(([k, n]) => [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4, n])];
while (boxes.length < 256) {
  // split the box with the largest (range x pixel count)
  let best = -1, bestScore = 0, bestAxis = 0;
  boxes.forEach((b, i) => {
    if (b.length < 2) return;
    let total = 0;
    for (const c of b) total += c[3];
    for (let a = 0; a < 3; a++) {
      let lo = 255, hi = 0;
      for (const c of b) { if (c[a] < lo) lo = c[a]; if (c[a] > hi) hi = c[a]; }
      const s = (hi - lo) * Math.sqrt(total);
      if (s > bestScore) { bestScore = s; best = i; bestAxis = a; }
    }
  });
  if (best < 0) break;
  const b = boxes[best].sort((p, q) => p[bestAxis] - q[bestAxis]);
  let half = 0, total = 0;
  for (const c of b) total += c[3];
  let cut = 0;
  for (; cut < b.length - 1; cut++) { half += b[cut][3]; if (half >= total / 2) break; }
  boxes.splice(best, 1, b.slice(0, cut + 1), b.slice(cut + 1));
}
const palette = boxes.map((b) => {
  let r = 0, g = 0, bl = 0, n = 0;
  for (const c of b) { r += c[0] * c[3]; g += c[1] * c[3]; bl += c[2] * c[3]; n += c[3]; }
  return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
});
while (palette.length < 256) palette.push([0, 0, 0]);
// the background is most of every frame: give its exact colour the palette entry closest to it, so it isn't tinted
{
  const count = new Map();
  for (const f of frames) for (let i = 0; i < f.px.length; i += 3 * 7) {
    const key = (f.px[i] << 16) | (f.px[i + 1] << 8) | f.px[i + 2];
    count.set(key, (count.get(key) || 0) + 1);
  }
  const bg = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const rgb = [(bg >> 16) & 255, (bg >> 8) & 255, bg & 255];
  let at = 0, d = Infinity;
  palette.forEach((p, i) => { const e = (p[0] - rgb[0]) ** 2 + (p[1] - rgb[1]) ** 2 + (p[2] - rgb[2]) ** 2; if (e < d) { d = e; at = i; } });
  palette[at] = rgb;
}
const nearest = new Map();
const index = (r, g, b) => {
  const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
  let v = nearest.get(key);
  if (v === undefined) {
    let d = Infinity;
    palette.forEach((p, i) => { const e = (p[0] - r) ** 2 * 2 + (p[1] - g) ** 2 * 4 + (p[2] - b) ** 2 * 3; if (e < d) { d = e; v = i; } });
    nearest.set(key, v);
  }
  return v;
};

// --- LZW (GIF flavour, 8-bit codes) ---
function lzw(indices) {
  const bytes = [];
  let acc = 0, bits = 0;
  const put = (code, size) => { acc |= code << bits; bits += size; while (bits >= 8) { bytes.push(acc & 255); acc >>>= 8; bits -= 8; } };
  const CLEAR = 256, END = 257;
  let size = 9, next = 258, dict = new Map();
  put(CLEAR, size);
  let w = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const c = indices[i];
    const key = w * 256 + c;
    const hit = dict.get(key);
    if (hit !== undefined) { w = hit; continue; }
    put(w, size);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      put(CLEAR, size); dict = new Map(); next = 258; size = 9;
    }
    w = c;
  }
  put(w, size); put(END, size);
  if (bits > 0) bytes.push(acc & 255);
  return bytes;
}

// --- write the file ---
const parts = [];
const u16 = (n) => [n & 255, (n >> 8) & 255];
parts.push(Buffer.from('GIF89a'), Buffer.from([...u16(SIZE), ...u16(SIZE), 0xf7, 0, 0]), Buffer.from(palette.flat()));
parts.push(Buffer.from([0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0])); // loop forever
for (const f of frames) {
  const idx = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < idx.length; i++) idx[i] = index(f.px[i * 3], f.px[i * 3 + 1], f.px[i * 3 + 2]);
  parts.push(Buffer.from([0x21, 0xf9, 4, 0, ...u16(delayOf[f.clip]), 0, 0]));
  parts.push(Buffer.from([0x2c, 0, 0, 0, 0, ...u16(SIZE), ...u16(SIZE), 0]));
  const data = lzw(idx);
  const block = [8];
  for (let i = 0; i < data.length; i += 255) { const s = data.slice(i, i + 255); block.push(s.length, ...s); }
  block.push(0);
  parts.push(Buffer.from(block));
}
parts.push(Buffer.from([0x3b]));
fs.writeFileSync(out, Buffer.concat(parts));
console.log(`${frames.length} frames, ${clips.length} clips, delays ${JSON.stringify(delayOf)} -> ${out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
