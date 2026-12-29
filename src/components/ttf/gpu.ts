/**
 * Moves the TalktoFit body on the graphics card. The processor only works out the 19 joints each frame (Skin.pose
 * with skin = false); every vertex then finds its own place in the vertex shader, from tables kept in textures:
 * the same maths as Skin.bend (plain matrix blend, dual quaternions for the arms), after TalktoFit's Android
 * shader (android/player/.../Shaders.kt, MIT, Copyright (c) 2026 Mustafa Cihat Aykas). Normals are the rest-pose
 * normals turned with the vertex's blended rotation, so no second pass is needed.
 *
 * Why: moving 22,000 vertices and their normals in JavaScript took ~230 ms a frame without a JIT (the phone's
 * engine has none), i.e. about 4 frames a second.
 */
import * as THREE from 'three';
import type { Skin } from './skin';

const W = 256;

function table(data: Float32Array, count: number, channels: 1 | 4) {
  const rows = Math.max(1, Math.ceil(count / W));
  const full = new Float32Array(W * rows * channels);
  full.set(data.subarray(0, Math.min(data.length, full.length)));
  const tex = new THREE.DataTexture(full, W, rows, channels === 4 ? THREE.RGBAFormat : THREE.RedFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export interface GpuSkin {
  uniforms: Record<string, { value: unknown }>;
  /** copy this frame's joints to the graphics card (call after skin.pose(f, w, false)) */
  update(): void;
  dispose(): void;
}

/** Sets up `geometry` (drawn vertices) and the textures and uniforms for the shader in `skinShader`. */
export function gpuSkin(skin: Skin, geometry: THREE.BufferGeometry): GpuSkin {
  const n = skin.spans.length; // vertices of the seamless skin
  const joints = skin.joints.length;

  // rest normals, from the rest-pose triangles
  const rest = skin.rest;
  const nrm = new Float32Array(3 * n);
  const tri = skin.triangles;
  for (let i = 0; i < tri.length; i += 3) {
    const a = 3 * tri[i], b = 3 * tri[i + 1], c = 3 * tri[i + 2];
    const ux = rest[b] - rest[a], uy = rest[b + 1] - rest[a + 1], uz = rest[b + 2] - rest[a + 2];
    const vx = rest[c] - rest[a], vy = rest[c + 1] - rest[a + 1], vz = rest[c + 2] - rest[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    nrm[a] += x; nrm[a + 1] += y; nrm[a + 2] += z;
    nrm[b] += x; nrm[b + 1] += y; nrm[b + 2] += z;
    nrm[c] += x; nrm[c + 1] += y; nrm[c + 2] += z;
  }

  // per skin vertex: A = rest place + first bind entry, B = rest normal + count (+1024 for the arms' dual quaternions)
  const A = new Float32Array(4 * n);
  const B = new Float32Array(4 * n);
  let start = 0;
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(nrm[3 * i], nrm[3 * i + 1], nrm[3 * i + 2]) || 1;
    A[4 * i] = rest[3 * i]; A[4 * i + 1] = rest[3 * i + 1]; A[4 * i + 2] = rest[3 * i + 2]; A[4 * i + 3] = start;
    B[4 * i] = nrm[3 * i] / l; B[4 * i + 1] = nrm[3 * i + 1] / l; B[4 * i + 2] = nrm[3 * i + 2] / l;
    B[4 * i + 3] = skin.spans[i] + (skin.arm[i] ? 1024 : 0);
    start += skin.spans[i];
  }
  const tA = table(A, n, 4);
  const tB = table(B, n, 4);
  const tBind = table(Float32Array.from(skin.bind), skin.bones.length, 4);
  const tBone = table(Float32Array.from(skin.bones), skin.bones.length, 1);

  // drawn vertices: which skin vertex each is; position/normal at rest only so three.js has them
  const weld = skin.weld;
  const pos = new Float32Array(3 * weld.length);
  const nor = new Float32Array(3 * weld.length);
  const w = new Float32Array(weld.length);
  for (let i = 0; i < weld.length; i++) {
    const k = weld[i];
    w[i] = k;
    for (let c = 0; c < 3; c++) { pos[3 * i + c] = rest[3 * k + c]; nor[3 * i + c] = B[4 * k + c]; }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute('aWeld', new THREE.BufferAttribute(w, 1));

  const rows = new Float32Array(12 * joints);
  const real = new Float32Array(4 * joints);
  const dual = new Float32Array(4 * joints);
  const uniforms = {
    ttfA: { value: tA }, ttfB: { value: tB }, ttfBind: { value: tBind }, ttfBone: { value: tBone },
    ttfRows: { value: rows }, ttfReal: { value: real }, ttfDual: { value: dual },
  };
  return {
    uniforms,
    update() {
      rows.set(skin.now);
      real.set(skin.real);
      dual.set(skin.dual);
    },
    dispose() { for (const t of [tA, tB, tBind, tBone]) t.dispose(); },
  };
}

/** Shader code for MeshStandardMaterial.onBeforeCompile: replaces the vertex's place and normal. */
export function skinShader(shader: { vertexShader: string }, joints: number) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
attribute float aWeld;
uniform sampler2D ttfA;
uniform sampler2D ttfB;
uniform sampler2D ttfBind;
uniform sampler2D ttfBone;
uniform vec4 ttfRows[${3 * joints}];
uniform vec4 ttfReal[${joints}];
uniform vec4 ttfDual[${joints}];
ivec2 ttfAt(int i) { return ivec2(i % ${W}, i / ${W}); }`)
    .replace('#include <beginnormal_vertex>', `
int ttfI = int(aWeld + 0.5);
vec4 ttfa = texelFetch(ttfA, ttfAt(ttfI), 0);
vec4 ttfb = texelFetch(ttfB, ttfAt(ttfI), 0);
int ttfStart = int(ttfa.w + 0.5);
bool ttfArm = ttfb.w > 1023.5;
int ttfCount = int(ttfb.w + 0.5) - (ttfArm ? 1024 : 0);
vec4 ttfQ = vec4(0.0);
vec4 ttfD = vec4(0.0);
vec3 ttfP = vec3(0.0);
for (int k = 0; k < 32; k++) {
  if (k >= ttfCount) break;
  ivec2 at = ttfAt(ttfStart + k);
  int j = int(texelFetch(ttfBone, at, 0).r + 0.5);
  vec4 b = texelFetch(ttfBind, at, 0);
  float w = b.w;
  if (dot(ttfQ, ttfReal[j]) < 0.0) w = -w;
  ttfQ += w * ttfReal[j];
  ttfD += w * ttfDual[j];
  ttfP += vec3(dot(ttfRows[3 * j], b), dot(ttfRows[3 * j + 1], b), dot(ttfRows[3 * j + 2], b));
}
float ttfS = 1.0 / max(length(ttfQ), 1e-12);
ttfQ *= ttfS;
ttfD *= ttfS;
if (ttfArm) {
  vec3 r = ttfa.xyz;
  ttfP = r + 2.0 * cross(ttfQ.xyz, cross(ttfQ.xyz, r) + ttfQ.w * r);
  ttfP += 2.0 * (ttfQ.w * ttfD.xyz - ttfD.w * ttfQ.xyz + cross(ttfQ.xyz, ttfD.xyz));
}
vec3 ttfN = ttfb.xyz;
ttfN = ttfN + 2.0 * cross(ttfQ.xyz, cross(ttfQ.xyz, ttfN) + ttfQ.w * ttfN);
vec3 objectNormal = ttfN;
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`)
    .replace('#include <begin_vertex>', 'vec3 transformed = ttfP;');
}
