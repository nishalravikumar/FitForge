/**
 * Developer tool (web preview only, opened with ?anatomy=1): renders the front + back muscle chart layers in
 * assets/anatomy (MuscleMap.tsx) from the TalktoFit male body (MIT, see assets/ttf/LICENSE-talktofit.txt), standing in
 * a jumping-jack pose:
 *  - base: the clay body, evenly lit;
 *  - one mask per muscle group: the areas TalktoFit marks for that muscle, gathered from every clip on the same body;
 *  - shade / shine: the shadows and highlights of the lit body, laid over the tinted muscles so they keep their shape.
 * Each picture is posted to a receiver on this computer (http://localhost:9123). Never shown in the app.
 *
 * ?strip=1 renders a few frames of the pose clip instead, to choose ?at= (0..1, the point in the clip).
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import * as THREE from 'three';
import { loadClip, loadRig, TTF_EXERCISES } from './files';
import { buildClip, draw } from './TtfDemo';
import { Skin } from './skin';

/** each half of the 960 x 860 chart */
const W = 480;
const H = 860;

/** FitForge's muscle groups (MuscleMap) and the TalktoFit muscles they are made of */
const GROUPS: Record<string, string[]> = {
  chest: ['Chest'],
  shoulders: ['Front Delts', 'Side Delts', 'Rear Delts'],
  biceps: ['Biceps'],
  triceps: ['Triceps'],
  forearms: ['Forearms'],
  traps: ['Traps'],
  upper_back: ['Upper Back'],
  lats: ['Lats'],
  lower_back: ['Lower Back'],
  abs: ['Core'],
  obliques: ['Obliques'],
  glutes: ['Glutes'],
  quads: ['Quads'],
  hamstrings: ['Hamstrings'],
  calves: ['Calves'],
};

async function send(name: string, data: string) {
  await fetch('http://localhost:9123/' + name, { method: 'POST', body: data }).catch(() => {});
}

const toLinear = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };

export default function AnatomyMaker() {
  const [log, setLog] = useState('starting');
  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(window.location.search);
      const poseClip = q.get('clip') ?? 'jumping-jack';
      const at = Number(q.get('at') ?? '0.25');
      const l = await buildClip(poseClip, 'male');
      l.group.children.forEach((o, i) => { o.visible = i === 0; }); // the body only
      const figure = l.group.children[0] as THREE.Mesh;
      const mat = figure.material as THREE.MeshStandardMaterial;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(1);
      renderer.setSize(W, H, false);
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
      // the same lights as the exercise pictures, fixed to the camera so the back view is lit the same way
      const lights = new THREE.Group();
      lights.add(new THREE.HemisphereLight(0xffffff, 0xb9c3cf, 1.5));
      for (const [p, i] of [[[-2.5, 5, 3.5], 2.1], [[2, 2, -3], 0.9], [[1, 0, 2], 0.5]] as const) {
        const d = new THREE.DirectionalLight(0xffffff, i);
        d.position.set(p[0], p[1], p[2]);
        lights.add(d);
      }
      camera.add(lights);
      const ambient = new THREE.AmbientLight(0xffffff, 2.2);
      scene.add(camera, ambient, l.group);

      const read = document.createElement('canvas');
      read.width = W; read.height = H;
      const rctx = read.getContext('2d', { willReadFrequently: true })!;
      const shot = () => {
        renderer.render(scene, camera);
        rctx.clearRect(0, 0, W, H);
        rctx.drawImage(renderer.domElement, 0, 0);
        return rctx.getImageData(0, 0, W, H).data;
      };

      const pose = (t: number) => {
        const f = Math.min(l.skin.frames - 1, Math.floor(l.skin.frames * t));
        draw(l, f, { good: 1 });
        l.skin.pose(f, { good: 1 }, true); // a copy of the posed skin on the processor, for the framing
        const p = l.skin.points;
        const min = new THREE.Vector3(Infinity, Infinity, Infinity);
        const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
        for (let i = 0; i < p.length; i += 3) {
          min.min(new THREE.Vector3(p[i], p[i + 1], p[i + 2]));
          max.max(new THREE.Vector3(p[i], p[i + 1], p[i + 2]));
        }
        return { min, max };
      };
      const aim = (box: { min: THREE.Vector3; max: THREE.Vector3 }, back: boolean, wide = 0) => {
        const c = box.min.clone().add(box.max).multiplyScalar(0.5);
        let h = (box.max.y - box.min.y) * 1.04;
        const w = Math.max(wide, box.max.x - box.min.x) * 1.06;
        if (w > (h * W) / H) h = (w * H) / W;
        const hw = (h * W) / H / 2;
        Object.assign(camera, { left: -hw, right: hw, top: h / 2, bottom: -h / 2 });
        camera.updateProjectionMatrix();
        camera.position.set(c.x, c.y, c.z + (back ? -10 : 10));
        camera.lookAt(c);
      };

      const paint = l.paint;
      const attr = l.body.getAttribute('paint') as THREE.BufferAttribute;
      const setPaint = (w: Float32Array | null) => {
        l.skin.weld.forEach((id, i) => attr.setX(i, w ? w[id] : 0));
        attr.needsUpdate = true;
      };
      setPaint(null);
      paint.most.value = 0;

      // ?strip=1: a few frames of the clip, to choose the pose
      if (q.has('strip')) {
        lights.visible = true; ambient.visible = false;
        for (let i = 0; i < 10; i++) {
          aim(pose(i / 10), false);
          shot();
          await send(`strip-${i}.png`, renderer.domElement.toDataURL('image/png'));
        }
        setLog('strip sent');
        await send('done.txt', 'data:,strip');
        return;
      }

      // the muscle areas: each clip marks its own muscles as faces of its body (rig); gather them from every clip,
      // per rig (the male body comes with three hand shapes, numbered apart)
      const rigName = l.header.rig;
      const clipMuscles = new Map<string, string[]>();
      for (const e of Object.values(TTF_EXERCISES)) if (!clipMuscles.has(e.clip)) clipMuscles.set(e.clip, e.muscles.map((m) => m.name));
      const byRig = new Map<string, { skin: Skin; idx: Uint16Array; faces: Record<string, Set<number>>; clips: number }>();
      const notes: string[] = [];
      for (const [clip, names] of clipMuscles) {
        const c = await loadClip(clip, 'male');
        const counts = c.header.counts;
        if (counts.length - 1 !== names.length) { notes.push(`${clip}: ${counts.length - 1} groups for ${names.length} muscles`); continue; }
        let r = byRig.get(c.header.rig);
        if (!r) {
          const rig = await loadRig(c.header.rig);
          r = { skin: new Skin(c, rig), idx: rig.array('indices', Uint16Array), faces: {}, clips: 0 };
          byRig.set(c.header.rig, r);
        }
        const f = c.array('faces', Uint16Array);
        let off = 0;
        for (let g = 1; g < counts.length; g++) {
          const n = counts[g] / 3;
          const set = (r.faces[names[g - 1]] ??= new Set());
          for (let i = off; i < off + n; i++) set.add(f[i]);
          off += n;
        }
        if (off !== f.length) notes.push(`${clip}: ${f.length} faces, groups cover ${off}`);
        r.clips++;
      }
      for (const [name, r] of byRig) notes.push(`${name}: ${r.clips} clips; ` + Object.entries(r.faces).map(([k, s]) => `${k} ${s.size}`).join(', '));

      // per skin vertex of a rig: the share of its triangles inside the muscle, softened along the skin (as paint.ts)
      const weightsOn = (r: { skin: Skin; idx: Uint16Array; faces: Record<string, Set<number>> }, names: string[]) => {
        const { skin, idx } = r;
        const nV = skin.spans.length;
        const tri = skin.triangles;
        const around = new Float32Array(nV);
        for (let i = 0; i < tri.length; i++) around[tri[i]]++;
        const want = new Set<number>();
        for (const n of names) r.faces[n]?.forEach((x) => want.add(x));
        const w = new Float32Array(nV);
        if (!want.size) return w;
        for (let fi = 0; fi < idx.length / 3; fi++) {
          if (!want.has(fi)) continue;
          for (let k = 0; k < 3; k++) w[skin.weld[idx[3 * fi + k]]] += 1;
        }
        for (let i = 0; i < nV; i++) w[i] = around[i] ? w[i] / around[i] : 0;
        const next = new Float32Array(nV);
        for (let pass = 0; pass < 3; pass++) {
          for (let i = 0; i < tri.length; i += 3) {
            const s = (w[tri[i]] + w[tri[i + 1]] + w[tri[i + 2]]) / 3;
            next[tri[i]] += s; next[tri[i + 1]] += s; next[tri[i + 2]] += s;
          }
          for (let i = 0; i < nV; i++) w[i] = around[i] ? next[i] / around[i] : 0;
          next.fill(0);
        }
        return w;
      };
      // other rigs' vertices -> the nearest vertex of the pose's rig, by their rest places (same body, other hands)
      const target = l.skin;
      const CELL = 0.03;
      const grid = new Map<string, number[]>();
      const cellOf = (x: number, y: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
      for (let i = 0; i < target.spans.length; i++) {
        const key = cellOf(target.rest[3 * i], target.rest[3 * i + 1], target.rest[3 * i + 2]);
        (grid.get(key) ?? grid.set(key, []).get(key)!).push(i);
      }
      const nearest = (x: number, y: number, z: number) => {
        const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
        let best = -1, bd = 0.02 * 0.02; // further than 2 cm: a hand part the pose's body doesn't have
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          for (const j of grid.get(`${cx + a},${cy + b},${cz + c}`) ?? []) {
            const d = (target.rest[3 * j] - x) ** 2 + (target.rest[3 * j + 1] - y) ** 2 + (target.rest[3 * j + 2] - z) ** 2;
            if (d < bd) { bd = d; best = j; }
          }
        }
        return best;
      };
      const weights: Record<string, Float32Array> = {};
      for (const [k, names] of Object.entries(GROUPS)) {
        const w = new Float32Array(target.spans.length);
        const hit = new Float32Array(target.spans.length);
        for (const [name, r] of byRig) {
          const wr = weightsOn(r, names);
          if (name === rigName) { for (let i = 0; i < w.length; i++) w[i] = Math.max(w[i], wr[i]); continue; }
          // carried over: averaged where several vertices land on one
          const sum = new Float32Array(w.length);
          hit.fill(0);
          for (let i = 0; i < r.skin.spans.length; i++) {
            const j = nearest(r.skin.rest[3 * i], r.skin.rest[3 * i + 1], r.skin.rest[3 * i + 2]);
            if (j >= 0) { sum[j] += wr[i]; hit[j]++; }
          }
          for (let i = 0; i < w.length; i++) if (hit[i]) w[i] = Math.max(w[i], sum[i] / hit[i]);
        }
        weights[k] = w;
      }

      // render both views
      const full = (n: number) => new Uint8ClampedArray(2 * W * H * n);
      const lit = full(4), flat = full(4);
      const masks = Object.fromEntries(Object.keys(GROUPS).map((k) => [k, full(1)]));
      const box = pose(at);
      const wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
      const put = (dst: Uint8ClampedArray, src: Uint8ClampedArray, half: number, ch: number, pick?: (s: Uint8ClampedArray, i: number) => number) => {
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const s = 4 * (y * W + x);
          const d = y * 2 * W + half * W + x;
          if (pick) dst[d] = pick(src, s);
          else for (let c = 0; c < ch; c++) dst[ch * d + c] = src[s + c];
        }
      };
      const map = mat.map;
      for (const half of [0, 1]) {
        aim(box, half === 1, wide);
        mat.map = map; mat.color.set(0xcad5e1); mat.needsUpdate = true;
        paint.most.value = 0;
        lights.visible = true; ambient.visible = false;
        put(lit, shot(), half, 4);
        lights.visible = false; ambient.visible = true;
        put(flat, shot(), half, 4);
        // masks: a white body painted pure red where the muscle is; the red share left over is the muscle's weight
        mat.map = null; mat.color.set(0xffffff); mat.needsUpdate = true;
        paint.tint.value.setRGB(1, 0, 0); paint.most.value = 1; paint.gain.value = 1; paint.bias.value = 0;
        for (const k of Object.keys(GROUPS)) {
          setPaint(weights[k]);
          put(masks[k], shot(), half, 1, (s, i) => {
            const r = toLinear(s[i]);
            if (s[i + 3] < 8 || r <= 0) return 0;
            return Math.round(255 * Math.max(0, Math.min(1, 1 - toLinear(s[i + 1]) / r)) * (s[i + 3] / 255));
          });
        }
        setPaint(null);
        setLog(`view ${half + 1} of 2 rendered`);
      }
      mat.map = map; mat.color.set(0xcad5e1); mat.needsUpdate = true;

      // base = the even clay scaled to the lit body's typical brightness; shade / shine carry the rest of the lighting
      const lum = (a: Uint8ClampedArray, i: number) => (a[i] + a[i + 1] + a[i + 2]) / 3;
      const ratios: number[] = [];
      for (let i = 0; i < lit.length; i += 4) if (lit[i + 3] > 240 && lum(flat, i) > 4) ratios.push(lum(lit, i) / lum(flat, i));
      ratios.sort((a, b) => a - b);
      const scale = ratios[Math.floor(ratios.length * 0.55)] ?? 1;
      const N = 2 * W * H;
      const base = new Uint8ClampedArray(4 * N), shade = new Uint8ClampedArray(4 * N), shine = new Uint8ClampedArray(4 * N);
      for (let p = 0; p < N; p++) {
        const i = 4 * p;
        const a = lit[i + 3];
        if (a === 0) continue;
        for (let c = 0; c < 3; c++) base[i + c] = flat[i + c] * scale;
        base[i + 3] = a;
        const B = Math.max(1, lum(base, i)), L = lum(lit, i);
        shine[i] = shine[i + 1] = shine[i + 2] = 255;
        if (L < B) shade[i + 3] = 255 * (1 - L / B) * (a / 255);
        else if (B < 255) shine[i + 3] = 255 * ((L - B) / (255 - B)) * (a / 255);
      }

      const out = document.createElement('canvas');
      out.width = 2 * W; out.height = H;
      const octx = out.getContext('2d')!;
      const save = async (name: string, px: Uint8ClampedArray) => {
        octx.putImageData(new ImageData(px, 2 * W, H), 0, 0);
        await send(name, out.toDataURL('image/png'));
      };
      await save('base.png', base);
      await save('shade.png', shade);
      await save('shine.png', shine);
      const colours = [[239, 68, 68], [245, 158, 11], [34, 197, 94], [59, 130, 246], [168, 85, 247]];
      const preview = Uint8ClampedArray.from(base);
      let n = 0;
      for (const [k, m] of Object.entries(masks)) {
        const px = new Uint8ClampedArray(4 * N);
        const [r, g, b] = colours[n++ % colours.length];
        for (let p = 0; p < N; p++) {
          px[4 * p] = px[4 * p + 1] = px[4 * p + 2] = 255;
          px[4 * p + 3] = m[p];
          const t = (m[p] / 255) * 0.85;
          preview[4 * p] += (r - preview[4 * p]) * t;
          preview[4 * p + 1] += (g - preview[4 * p + 1]) * t;
          preview[4 * p + 2] += (b - preview[4 * p + 2]) * t;
        }
        await save(`${k}.png`, px);
      }
      for (let p = 0; p < N; p++) {
        for (let c = 0; c < 3; c++) {
          const v = preview[4 * p + c] * (1 - shade[4 * p + 3] / 255);
          preview[4 * p + c] = v + (255 - v) * (shine[4 * p + 3] / 255);
        }
      }
      await save('preview-all.png', preview);
      await save('preview-lit.png', lit);
      setLog('finished\n' + notes.join('\n'));
      await send('done.txt', 'data:,' + encodeURIComponent(notes.join('\n')));
    })().catch((e) => setLog('failed: ' + (e?.stack ?? e)));
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: '#16181D', padding: 20 }}>
      <Text style={{ color: '#fff' }} accessibilityLabel="anatomy-progress">{log}</Text>
    </View>
  );
}
