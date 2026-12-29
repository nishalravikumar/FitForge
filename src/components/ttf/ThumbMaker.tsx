/**
 * Developer tool (web preview only, opened with ?thumbs=1): renders a still picture of every TalktoFit clip on both
 * bodies, the list thumbnails, and the two avatar portraits, and posts each to a receiver on this computer
 * (http://localhost:9123), which saves them into assets/ttf/thumbs and assets/portraits. Never shown in the app.
 * With ?thumbs=1&gif=1 it renders the frames of the README animation instead.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import * as THREE from 'three';
import { TTF_EXERCISES } from './files';
import type { Sex } from './asset';
import { buildClip, draw, frame, paintWorking, UP } from './TtfDemo';

const BG = '#16181D';

async function shoot(renderer: THREE.WebGLRenderer, scene: THREE.Scene, clip: string, sex: Sex, px: number, at: number, turn: number, muscles: number[]) {
  const l = await buildClip(clip, sex);
  paintWorking(l, muscles);
  draw(l, Math.floor(l.skin.frames * at), { good: 1 });
  scene.add(l.group);
  const cam = new THREE.PerspectiveCamera(6, 1, 0.1, 200);
  const v = frame(l.header.camera, 1);
  // portraits (px > 200): closer, from the waist up
  const close = px > 200;
  if (close) v.target.y += l.header.camera.height * 0.2;
  cam.position.copy(v.target).addScaledVector(v.from.clone().applyAxisAngle(UP, turn), v.distance * (close ? 0.6 : 0.97));
  cam.lookAt(v.target);
  renderer.setSize(px, px, false);
  renderer.render(scene, cam);
  const data = renderer.domElement.toDataURL(px > 200 ? 'image/png' : 'image/jpeg', 0.86);
  scene.remove(l.group);
  l.gpu.dispose();
  l.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); [o.material].flat().forEach((m) => m.dispose()); } });
  return data;
}

async function send(name: string, data: string) {
  await fetch('http://localhost:9123/' + name, { method: 'POST', body: data }).catch(() => {});
}

/** ?gif=1: frames of a few clips for the README animation (docs/demo.gif, made by tools/make-gif.cjs) */
const GIF_CLIPS: [string, Sex][] = [['barbell-squat', 'male'], ['dumbbell-curl', 'female'], ['push-up', 'male']];
const GIF_FRAMES = 36;
async function gifFrames(renderer: THREE.WebGLRenderer, scene: THREE.Scene, setLog: (s: string) => void) {
  const px = 400;
  renderer.setSize(px, px, false);
  for (let k = 0; k < GIF_CLIPS.length; k++) {
    const [clip, sex] = GIF_CLIPS[k];
    const e = Object.values(TTF_EXERCISES).find((x) => x.clip === clip)!;
    const l = await buildClip(clip, sex);
    paintWorking(l, e.muscles.map((m) => m.share));
    scene.add(l.group);
    const cam = new THREE.PerspectiveCamera(6, 1, 0.1, 200);
    const v = frame(l.header.camera, 1);
    await send(`gif-${k}-meta.txt`, 'data:,' + encodeURIComponent(JSON.stringify({ clip, sex, frames: l.skin.frames, fps: (l.header as any).fps ?? null })));
    for (let i = 0; i < GIF_FRAMES; i++) {
      draw(l, Math.floor((l.skin.frames * i) / GIF_FRAMES), { good: 1 });
      // a gentle swing of the camera that ends where it started, so the loop is seamless
      const turn = 0.45 * Math.sin((2 * Math.PI * i) / GIF_FRAMES);
      cam.position.copy(v.target).addScaledVector(v.from.clone().applyAxisAngle(UP, turn), v.distance * 0.97);
      cam.lookAt(v.target);
      renderer.render(scene, cam);
      await send(`gif-${k}-${String(i).padStart(2, '0')}.png`, renderer.domElement.toDataURL('image/png'));
      setLog(`${clip}: ${i + 1}/${GIF_FRAMES}`);
    }
    scene.remove(l.group);
    l.gpu.dispose();
  }
}

export default function ThumbMaker() {
  const [done, setDone] = useState(0);
  const [log, setLog] = useState('starting');
  useEffect(() => {
    (async () => {
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(BG);
      scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c3cf, 1.5));
      for (const [p, i] of [[[-2.5, 5, 3.5], 2.1], [[2, 2, -3], 0.9], [[1, 0, 2], 0.5]] as const) {
        const d = new THREE.DirectionalLight(0xffffff, i);
        d.position.set(p[0], p[1], p[2]);
        scene.add(d);
      }
      if (new URLSearchParams(window.location.search).has('gif')) {
        await gifFrames(renderer, scene, setLog);
        setLog('gif frames sent');
        await send('done.txt', 'data:,gif');
        return;
      }
      const clips = new Map<string, number[]>();
      for (const e of Object.values(TTF_EXERCISES)) clips.set(e.clip, e.muscles.map((m) => m.share));
      // ?only=name-sex,... renders just those (e.g. portrait-male, burpee-female)
      const only = new URLSearchParams(window.location.search).get('only')?.split(',');
      const want = (name: string) => !only || only.includes(name);
      let n = 0;
      for (const sex of ['male', 'female'] as Sex[]) {
        const curl = TTF_EXERCISES['dumbbell-curl'];
        if (want(`portrait-${sex}`)) await send(`portrait-${sex}.png`, await shoot(renderer, scene, curl.clip, sex, 340, 0, -0.6, curl.muscles.map((m) => m.share)));
        for (const [clip, muscles] of clips) {
          if (!want(`${clip}-${sex}`)) continue;
          try {
            await send(`${clip}-${sex}.jpg`, await shoot(renderer, scene, clip, sex, 128, 0.3, 0, muscles));
          } catch (e: any) {
            setLog(`${clip}-${sex}: ${e?.message ?? e}`);
          }
          setDone(++n);
        }
      }
      setLog('finished');
      await send('done.txt', 'data:,' + n);
    })();
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: BG, padding: 20 }}>
      <Text style={{ color: '#fff' }} accessibilityLabel="thumb-progress">{done} pictures · {log}</Text>
    </View>
  );
}
