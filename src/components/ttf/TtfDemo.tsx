/**
 * Plays an exercise clip (realistic body, real gym equipment, working muscles coloured, and the common mistakes) in
 * FitForge's 3D view. Scene code follows TalktoFit's web player (web/src/player/index.ts, MIT, Copyright (c) 2026
 * Mustafa Cihat Aykas), rewritten for react-three-fiber on the phone. The body is moved on the graphics card (gpu.ts).
 * Development builds show how fast it runs in the corner: frames per second, the milliseconds the processor spends
 * on each frame's joints, and how long the clip took to load.
 */
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, PixelRatio, Pressable, ScrollView, View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import * as THREE from 'three';
import { Text } from '../../i18n/Text';
import { t } from '../../i18n';
import { colors } from '../../theme';
import { Canvas, useFrame, useThree } from './fiber';
import type { Asset, ClipHeader, Framing, Header, Sex } from './asset';
import { Skin, type Weights } from './skin';
import { paintMuscles, paintSpot } from './paint';
import { loadClip, loadEquipment, loadRig, loadSkin, TTF_EXERCISES } from './files';
import { gpuSkin, skinShader, type GpuSkin } from './gpu';

const FOV = 6;
const GOOD = 0x03d173;
const BAD = 0xff2417;
const ACCENT = 0xff5a4e;
const STEEL = [0xd4dcde, 0xbac1c2];
const ease = (x: number) => x * x * (3 - 2 * x);
/** the stage behind every demo, and the colour of its small print */
export const DEMO_BG = '#16181D';
export const DEMO_HINT = '#6B7280';
/** the speed readout in the corner: development builds only */
const SHOW_STATS = __DEV__;

interface Mistake { id: string; region: string; label: string }
interface Stats { fps: number; poseMs: number; loadMs: number }

/** `sex` is the avatar the user picked (Avatar screen); `forms` false hides the good/bad form buttons */
export function TtfDemo({ slug, sex, size, playing, bg = DEMO_BG, hint = DEMO_HINT, forms = true }: {
  slug: string; sex: Sex; size: number; playing: boolean; bg?: string; hint?: string; forms?: boolean;
}) {
  const ex = TTF_EXERCISES[slug];
  const [mistake, setMistake] = useState<Mistake | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const yaw = useRef(0);
  const drag = useRef<{ start: number; until: number } | null>(null);
  const focused = useScreenFocused();
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderGrant: () => { drag.current = { start: yaw.current, until: Infinity }; },
    onPanResponderMove: (_e, g) => { if (drag.current) yaw.current = drag.current.start - (g.dx / size) * Math.PI * 1.4; },
    onPanResponderRelease: () => { if (drag.current) drag.current.until = Date.now() + 2500; },
    onPanResponderTerminate: () => { if (drag.current) drag.current.until = Date.now() + 2500; },
  }), [size]);
  useEffect(() => { setReady(false); setProblem(null); }, [sex]);

  const chip = (label: string, on: boolean, onPress: () => void, tint = colors.primary) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, marginRight: 6,
        borderColor: on ? tint : colors.border, backgroundColor: on ? tint + '22' : 'transparent' }}>
      <Text style={{ color: on ? tint : colors.text, fontWeight: '700', fontSize: 12 }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ width: size }}>
      <View style={{ width: size, height: size, borderRadius: 16, overflow: 'hidden', backgroundColor: bg }} {...pan.panHandlers}>
        <Canvas
          frameloop={playing && focused ? 'always' : 'demand'}
          camera={{ fov: FOV, near: 0.1, far: 200, position: [0, 1, 30] }}
          gl={{ antialias: true }}
          dpr={Math.min(2, PixelRatio.get())}
          // three.js reads each shader's compile log on first use; on Android that log can come back empty when a demo
          // is closed mid-compile, and three then crashes on `.trim()`. The check is a debugging aid, so only dev keeps it.
          onCreated={({ gl }) => { gl.debug.checkShaderErrors = __DEV__; }}
          style={{ flex: 1 }}
        >
          <color attach="background" args={[bg]} />
          <hemisphereLight args={[0xffffff, 0xb9c3cf, 1.5]} />
          <directionalLight position={[-2.5, 5, 3.5]} intensity={2.1} />
          <directionalLight position={[2, 2, -3]} intensity={0.9} />
          <directionalLight position={[1, 0, 2]} intensity={0.5} />
          <Clip
            key={sex} clip={ex.clip} sex={sex} muscles={ex.muscles.map((m) => m.share)} mistake={mistake} playing={playing}
            yaw={yaw} drag={drag} onReady={() => setReady(true)} onProblem={setProblem} onStats={SHOW_STATS ? setStats : undefined}
          />
        </Canvas>
        {!ready && !problem && (
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}>
            <ActivityIndicator color={hint} size="large" />
          </View>
        )}
        {problem && (
          <Text style={{ position: 'absolute', left: 8, right: 8, top: 8, fontSize: 11, color: hint }}>
            {SHOW_STATS ? `3D couldn't load: ${problem}` : t("The 3D demo couldn't load.")}
          </Text>
        )}
        {SHOW_STATS && stats && (
          <Text style={{ position: 'absolute', left: 8, top: 6, fontSize: 10, color: hint }}>
            {stats.fps} fps · {stats.poseMs} ms · {stats.loadMs} ms
          </Text>
        )}
        <Text style={{ position: 'absolute', right: 8, bottom: 6, fontSize: 10, color: hint }}>⟲ drag to rotate</Text>
      </View>
      {forms && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          {chip(t('Good form'), !mistake, () => setMistake(null), colors.primary)}
          {ex.mistakes.map((m) => chip(m.label, mistake?.id === m.id, () => setMistake(mistake?.id === m.id ? null : m), colors.danger))}
        </ScrollView>
      )}
    </View>
  );
}

export interface Loaded {
  skin: Skin; gpu: GpuSkin; group: THREE.Group; body: THREE.BufferGeometry; header: ClipHeader;
  props: [number | null, THREE.Object3D][]; parts: THREE.Mesh[]; rigid: THREE.Mesh[];
  paint: Record<'tint' | 'bias' | 'gain' | 'most', { value: any }>;
}

function Clip({ clip, sex, muscles, mistake, playing, yaw, drag, onReady, onProblem, onStats }: {
  clip: string; sex: Sex; muscles: number[]; mistake: Mistake | null; playing: boolean;
  yaw: React.MutableRefObject<number>; drag: React.MutableRefObject<{ start: number; until: number } | null>;
  onReady: () => void; onProblem: (m: string) => void; onStats?: (s: Stats) => void;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const { camera, size } = useThree();
  const clock = useRef(0);
  const weights = useRef<Weights>({ good: 1 });
  const change = useRef<{ from: Weights; to: string; time: number } | null>(null);
  const view = useRef<{ target: THREE.Vector3; from: THREE.Vector3; distance: number } | null>(null);
  const aim = useRef<{ guide: Framing; aspect: number; want: ReturnType<typeof frame> } | null>(null);
  const meter = useRef({ frames: 0, poseMs: 0, since: 0, loadMs: 0 });

  // load the clip, its body, skin picture and equipment, and build the scene
  useEffect(() => {
    let alive = true;
    const t0 = Date.now();
    buildClip(clip, sex).then((l) => {
      if (!alive) return;
      meter.current.loadMs = Date.now() - t0;
      setLoaded(l);
    }).catch((e) => alive && onProblem(String(e?.message ?? e).slice(0, 120)));
    return () => { alive = false; };
  }, [clip, sex]);

  // free the GPU copies when this clip goes away
  useEffect(() => () => {
    loaded?.gpu.dispose();
    loaded?.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
    });
  }, [loaded]);

  // muscle colours, or the marked spot of a mistake
  useEffect(() => {
    if (!loaded) return;
    const { skin, body, header, paint } = loaded;
    const radius = mistake && header.guides?.[mistake.id]?.radius;
    if (mistake && radius) skin.pose(Math.floor(clock.current), weights.current);
    const spot = mistake && radius ? paintSpot(skin, mistake.region, radius) : null;
    const w = spot ?? paintMuscles(skin, muscles.map((o) => 0.8 * o), 0);
    paint.tint.value.set(spot ? BAD : ACCENT);
    paint.most.value = spot ? 0.9 : 0.8;
    paint.gain.value = spot ? 1.2 : 1;
    const attr = body.getAttribute('paint') as THREE.BufferAttribute;
    skin.weld.forEach((id, i) => attr.setX(i, w[id]));
    attr.needsUpdate = true;
    // blend into the mistake (or back to good form), and move the camera to where it shows
    const to = mistake ? mistake.id : 'good';
    if (weights.current[to] !== 1) change.current = { from: { ...weights.current }, to, time: 0 };
  }, [loaded, mistake]);

  // first frame drawn: hide the spinner
  useEffect(() => { if (loaded) { draw(loaded, 0, weights.current); onReady(); } }, [loaded]);

  useFrame((_s, delta) => {
    if (!loaded) return;
    const dt = Math.min(1 / 12, delta);
    const { skin, header } = loaded;
    if (change.current) {
      const c = change.current;
      c.time += dt;
      const k = Math.min(1, c.time / 0.6);
      const w: Weights = Object.fromEntries(Object.entries(c.from).map(([m, v]) => [m, v * (1 - ease(k))]));
      w[c.to] = (w[c.to] ?? 0) + ease(k);
      weights.current = k === 1 ? { [c.to]: 1 } : w;
      if (k === 1) change.current = null;
    }
    if (playing) {
      const rush = skin.rushes ? (weights.current.tempo ?? 0) : 0;
      clock.current = (clock.current + dt * header.fps * (1 + rush)) % skin.frames;
    }
    const t0 = onStats ? performance.now() : 0;
    draw(loaded, Math.floor(clock.current), weights.current);
    const ms = onStats ? performance.now() - t0 : 0;

    // camera: the exercise's own view (or the mistake's), turning slowly unless a finger moved it
    const guide = (mistake && header.guides?.[mistake.id]) || header.camera;
    const aspect = size.width / size.height;
    // the wanted view only changes with the mistake shown or the canvas size, not every frame
    if (!aim.current || aim.current.guide !== guide || aim.current.aspect !== aspect) aim.current = { guide, aspect, want: frame(guide, aspect) };
    const want = aim.current.want;
    if (!view.current) view.current = { target: want.target.clone(), from: want.from.clone(), distance: want.distance };
    const v = view.current;
    const k = 1 - Math.exp(-dt * 6);
    v.target.lerp(want.target, k);
    v.from.lerp(want.from, k).normalize();
    v.distance += (want.distance - v.distance) * k;
    const free = !drag.current || Date.now() > drag.current.until;
    if (free && playing && !mistake) yaw.current += dt * (Math.PI * 2) / 60;
    const dir = look.copy(v.from).applyAxisAngle(UP, yaw.current);
    camera.position.copy(v.target).addScaledVector(dir, v.distance);
    camera.lookAt(v.target);

    if (!onStats) return;
    const m = meter.current;
    m.frames++;
    m.poseMs += ms;
    m.since += delta;
    if (m.since >= 1) {
      onStats({ fps: Math.round(m.frames / m.since), poseMs: Math.round(m.poseMs / m.frames), loadMs: m.loadMs });
      m.frames = 0; m.poseMs = 0; m.since = 0;
    }
  });

  return loaded ? <primitive object={loaded.group} /> : null;
}

/** reads a clip with its body, skin picture and equipment, and builds its scene (not yet posed or painted) */
export async function buildClip(clip: string, sex: Sex): Promise<Loaded> {
  const c = await loadClip(clip, sex);
  const h = c.header;
  const [rig, moving, fixed, texture, ...machine] = await Promise.all([
    loadRig(h.rig),
    h.prop ? loadEquipment(h.prop) : null,
    h.stationary ? loadEquipment(h.stationary) : null,
    loadSkin(sex),
    ...[...(h.pieces ?? []).map(([n]) => n), ...(h.rigid ?? [])].map((n) => loadEquipment(n)),
  ]);
  const skin = new Skin(c, rig);
  const group = new THREE.Group();
  const body = new THREE.BufferGeometry();
  const gpu = gpuSkin(skin, body);
  body.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(skin.weld.length), 1));
  body.setAttribute('uv', new THREE.BufferAttribute(rig.array('uv', Uint16Array), 2, true));
  body.setIndex(new THREE.BufferAttribute(skin.indices, 1));
  const paint = { tint: { value: new THREE.Color() }, bias: { value: 0 }, gain: { value: 0 }, most: { value: 0 } };
  const figure = new THREE.Mesh(body, skinMaterial(texture, paint, gpu, skin.joints.length));
  figure.frustumCulled = false;
  group.add(figure);
  if (fixed) group.add(equipment(fixed));
  const props: Loaded['props'] = [];
  if (moving) {
    const mesh = equipment(moving);
    const joints = skin.propJoints.length ? skin.propJoints : [null];
    joints.forEach((j, i) => props.push([j, i ? mesh.clone() : mesh]));
    group.add(...props.map(([, o]) => o));
  }
  const parts: THREE.Mesh[] = [];
  for (const part of h.parts ?? []) {
    const mesh = primitive(part);
    group.add(mesh);
    if (part.length === 4) parts.push(mesh);
    else stretch(mesh, part, 4);
  }
  const pieces = h.pieces ?? [];
  machine.forEach((a, i) => {
    const mesh = equipment(a);
    if (i < pieces.length) place(mesh, pieces[i].slice(1) as number[], 0);
    group.add(mesh);
  });
  const rigid = h.rigid?.length ? (group.children.slice(-h.rigid.length) as THREE.Mesh[]) : [];
  return { skin, gpu, group, body, header: h, props, parts, rigid, paint };
}

/** colours the working muscles (shares in the clip's muscle order) */
export function paintWorking(l: Loaded, muscles: number[]) {
  const w = paintMuscles(l.skin, muscles.map((o) => 0.8 * o), 0);
  l.paint.tint.value.set(ACCENT);
  l.paint.most.value = 0.8;
  l.paint.gain.value = 1;
  const attr = l.body.getAttribute('paint') as THREE.BufferAttribute;
  l.skin.weld.forEach((id, i) => attr.setX(i, w[id]));
  attr.needsUpdate = true;
}

export const UP = new THREE.Vector3(0, 1, 0);
/** scratch vector for the camera direction (reused every frame instead of allocating) */
const look = new THREE.Vector3();

export function frame({ center, from, height, width }: Framing, aspect: number) {
  const tall = Math.max(height, width / aspect) * 1.08;
  return {
    target: new THREE.Vector3(...center),
    from: new THREE.Vector3(...from).normalize(),
    distance: tall / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2))),
  };
}

export function draw(l: Loaded, f: number, w: Weights) {
  const { skin, gpu, props, parts, rigid } = l;
  skin.pose(f, w, false); // joints only: the graphics card moves the skin
  gpu.update();
  for (const [joint, o] of props) {
    if (joint === null) o.position.copy(skin.bar);
    else skin.hold(joint, o.position, o.quaternion);
  }
  parts.forEach((p, i) => stretch(p, skin.ends, 6 * i));
  rigid.forEach((p, i) => place(p, skin.places, 7 * i));
}

function skinMaterial(map: THREE.Texture, paint: Loaded['paint'], gpu: GpuSkin, joints: number) {
  const material = new THREE.MeshStandardMaterial({ map, color: 0xcad5e1, roughness: 0.6, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => 'ttf-skin-' + joints;
  material.onBeforeCompile = (shader) => {
    for (const [name, uniform] of Object.entries(paint)) shader.uniforms['paint_' + name] = uniform;
    Object.assign(shader.uniforms, gpu.uniforms);
    skinShader(shader, joints);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float paint;\nvarying float vPaint;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPaint = paint;'); // (begin_vertex is taken by the skinning)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPaint;\nuniform vec3 paint_tint;\nuniform float paint_bias, paint_gain, paint_most;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float mark = smoothstep(0.0, 1.0, clamp(paint_bias + vPaint * paint_gain, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, paint_tint, paint_most * mark);`);
  };
  return material;
}

function equipment(asset: Asset<Header>) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(asset.floats('positions'), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(asset.floats('normals'), 3));
  g.setIndex(new THREE.BufferAttribute(asset.array('indices', Uint16Array), 1));
  let start = 0;
  const materials = asset.header.colors.map((color, i) => {
    g.addGroup(start, asset.header.counts[i], i);
    start += asset.header.counts[i];
    return new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide });
  });
  return new THREE.Mesh(g, materials);
}

function primitive([shape, width, depth, color]: number[]) {
  const g = shape === 0 ? new THREE.CylinderGeometry(0.5, 0.5, 1, 24) : shape === 1 ? new THREE.BoxGeometry() : new THREE.SphereGeometry(0.5, 24, 16);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: STEEL.includes(color) ? 0.35 : 0.72 }));
  mesh.scale.set(width, 1, depth);
  return mesh;
}

const head = new THREE.Vector3();
const tail = new THREE.Vector3();
function stretch(mesh: THREE.Mesh, ends: ArrayLike<number>, at: number) {
  tail.set(ends[at], ends[at + 1], ends[at + 2]);
  head.set(ends[at + 3], ends[at + 4], ends[at + 5]);
  const length = tail.distanceTo(head);
  mesh.visible = length > 0.0001;
  if (!mesh.visible) return;
  mesh.position.lerpVectors(tail, head, 0.5);
  mesh.scale.y = length;
  mesh.quaternion.setFromUnitVectors(UP, head.sub(tail).divideScalar(length));
}

function place(mesh: THREE.Mesh, at: ArrayLike<number>, i: number) {
  mesh.position.set(at[i], at[i + 1], at[i + 2]);
  mesh.quaternion.set(at[i + 3], at[i + 4], at[i + 5], at[i + 6]).normalize();
}

function useScreenFocused() {
  const nav = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => nav?.isFocused() ?? true);
  useEffect(() => {
    if (!nav) return;
    const a = nav.addListener('focus', () => setFocused(true));
    const b = nav.addListener('blur', () => setFocused(false));
    return () => { a(); b(); };
  }, [nav]);
  return focused;
}
