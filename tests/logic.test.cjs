/**
 * Logic tests for the on-device data layer (no phone needed): run with
 *   node tests/logic.test.cjs           (all tests)
 *   node tests/logic.test.cjs --stress  (also the large-data timing run)
 * TypeScript is compiled on the fly with sucrase; AsyncStorage is replaced by an in-memory map.
 */
const Module = require('module');
const path = require('path');
const assert = require('assert/strict');

// ---------- in-memory AsyncStorage ----------
const mem = new Map();
const AsyncStorageMock = {
  getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: async (k, v) => void mem.set(k, String(v)),
  removeItem: async (k) => void mem.delete(k),
  multiGet: async (ks) => ks.map((k) => [k, mem.has(k) ? mem.get(k) : null]),
  multiSet: async (pairs) => pairs.forEach(([k, v]) => mem.set(k, String(v))),
  multiRemove: async (ks) => ks.forEach((k) => mem.delete(k)),
  getAllKeys: async () => [...mem.keys()],
};
/** the biggest single value; Android can't read one over 2 MB */
const biggestValue = () => Math.max(0, ...[...mem.values()].map((v) => v.length));
const STUBS = {
  '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorageMock },
  'react-native': { Platform: { OS: 'android' }, Alert: { alert() {} } },
  // the food scanner's phone-only parts (only its pure helpers are tested here)
  'react-native-fast-tflite': { loadTensorflowModel: () => Promise.reject(new Error('no model in tests')) },
  'expo-image-manipulator': { manipulateAsync: () => Promise.reject(new Error('no images in tests')), SaveFormat: { JPEG: 'jpeg' } },
  'expo-file-system': { deleteAsync: () => Promise.resolve() },
};
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (STUBS[req]) return STUBS[req];
  return origLoad.apply(this, arguments);
};
require('sucrase/register/ts');

const SRC = path.join(__dirname, '..', 'src');
const store = require(path.join(SRC, 'local/store.ts'));
const S = require(path.join(SRC, 'local/services.ts'));
const { handle } = require(path.join(SRC, 'local/router.ts'));
const U = require(path.join(SRC, 'utils/units.ts'));
const I = require(path.join(SRC, 'i18n/index.ts'));
const { KEYS } = require(path.join(SRC, 'i18n/keys.ts'));

const api = (method, url, body) => handle(method, url, body);
const loadFoodScan = () => require(path.join(SRC, 'utils/foodScan.ts'));
let passed = 0, failed = 0;
const results = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    results.push(['PASS', name]);
  } catch (e) {
    failed++;
    results.push(['FAIL', name + ' -> ' + (e && e.message ? e.message.split('\n')[0] : e)]);
  }
}
async function rejects(p, re) {
  let err;
  try { await p; } catch (e) { err = e; }
  assert.ok(err, 'expected an error');
  if (re) assert.match(String(err.message), re);
}
const iso = (d) => S.isoDate(d);
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

async function freshUser() {
  await store.wipe();
  await S.createProfile('Tester');
  await api('PUT', '/profile', { sex: 'MALE', age: 30, heightCm: 176, weightKg: 72, goal: 'STRENGTH', activityLevel: 'LIGHT', experience: 'BEGINNER' });
}
function anyExerciseId(timed = false) {
  return S.searchExercises().find((e) => !!e.timed === timed).id;
}
function workoutBody(when = new Date(), sets = 3, exId = anyExerciseId()) {
  const start = new Date(when.getTime() - 45 * 60000);
  return {
    name: 'Test session', startedAt: start.toISOString(), finishedAt: when.toISOString(),
    sets: Array.from({ length: sets }, (_, i) => ({ exerciseId: exId, exerciseOrder: 0, setNumber: i + 1, weightKg: 40 + i * 5, reps: 8 })),
  };
}

(async () => {
  /* ================= units ================= */
  await test('units: metric shows kg, 2 dp max', () => {
    U.setUnitsNow('metric');
    assert.equal(U.wUnit(), 'kg');
    assert.equal(U.wStr(72.575), '72.58');
    assert.equal(U.toKg('72.5'), 72.5);
  });
  await test('units: imperial converts kg <-> lb', () => {
    U.setUnitsNow('imperial');
    assert.equal(U.wUnit(), 'lb');
    assert.equal(U.wStr(72), '158.7');
    assert.ok(Math.abs(U.toKg('160') - 72.575) < 0.001);
    U.setUnitsNow('metric');
  });
  await test('units: height ft/in round trip', () => {
    const { ft, inch } = U.cmToFtIn(176);
    assert.deepEqual([ft, inch], [5, 9]);
    assert.ok(Math.abs(U.ftInToCm(5, 9) - 175.26) < 0.1);
    U.setUnitsNow('imperial');
    assert.match(U.fmtH(176), /5′\s?9″/);
    U.setUnitsNow('metric');
  });
  await test('units: empty / bad input gives no weight (negative)', () => {
    for (const bad of ['', 'abc', '-', ' ']) assert.equal(U.toKg(bad) ?? null, null, `"${bad}"`);
  });
  await test('units: converting a typed value between systems', () => {
    assert.equal(U.convertTyped('100', 'metric', 'imperial'), '220.5');
    assert.equal(U.convertTyped('', 'metric', 'imperial'), '');
  });

  await test('number boxes: letters and extra dots are dropped (negative)', () => {
    assert.equal(U.numOnly('abc'), '');
    assert.equal(U.numOnly('12abc.5.5'), '12.55');
    assert.equal(U.numOnly('72,5'), '72.5');
    assert.equal(U.numOnly('8.5', false), '85');
    assert.equal(U.numOnly('-10'), '10');
    assert.equal(U.numOnly('1234567890', false, 3), '123');
    assert.equal(U.numOnly('1a2.5.5kg9999', true, 6), '12.55'); // at most 2 decimals
    assert.equal(U.numOnly('007'), '7');
    assert.equal(U.numOnly('0.5'), '0.5');
    assert.equal(U.numOnly('0'), '0');
  });

  /* ================= i18n ================= */
  await test('i18n: English singular for one item, plural otherwise', () => {
    assert.equal(I.singularEn('1 exercises · 3 sets'), '1 exercise · 3 sets');
    assert.equal(I.singularEn('11 exercises · 1 sets'), '11 exercises · 1 set');
    assert.equal(I.singularEn('2.1 sets'), '2.1 sets');
  });
  await test('talktofit: the bench press clip loads on both bodies and every frame and mistake gives a whole, finite body', () => {
    const fs = require('fs');
    const A = path.join(SRC, '../assets/ttf');
    const { readClip, Asset } = require(path.join(SRC, 'components/ttf/asset.ts'));
    const { Skin } = require(path.join(SRC, 'components/ttf/skin.ts'));
    const { paintMuscles, paintSpot } = require(path.join(SRC, 'components/ttf/paint.ts'));
    const buf = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
    for (const sex of ['male', 'female']) {
      const clip = readClip(buf(`${A}/clips/barbell-bench-press-${sex}.bin`));
      const rigName = clip.header.rig;
      const rig = new Asset(JSON.parse(fs.readFileSync(`${A}/rigs/${rigName}.json`, 'utf8')), buf(`${A}/rigs/${rigName}.bin`));
      for (const e of [clip.header.prop, ...(clip.header.pieces ?? []).map((p) => p[0])].filter(Boolean)) {
        assert.ok(fs.existsSync(`${A}/equipment/${e}.bin`), `equipment ${e} bundled`);
      }
      const skin = new Skin(clip, rig);
      assert.ok(skin.frames > 30, 'frames');
      const t0 = Date.now();
      for (const w of [{ good: 1 }, { flare: 1 }, { half: 1 }, { hips: 1 }, { good: 0.5, flare: 0.5 }]) {
        for (let f = 0; f < skin.frames; f += 7) {
          skin.pose(f, w);
          for (let i = 0; i < skin.points.length; i += 97) assert.ok(Number.isFinite(skin.points[i]) && Math.abs(skin.points[i]) < 4, `${sex} point ${i}`);
        }
      }
      const perFrame = (Date.now() - t0) / (5 * Math.ceil(skin.frames / 7));
      const w = paintMuscles(skin, [0.8, 0.48, 0.48], 0);
      assert.ok(w.some((x) => x > 0.3), 'chest painted');
      assert.ok(paintSpot(skin, 'elbows', clip.header.guides.flare.radius), 'mistake spot');
      console.log(`      ${sex}: ${skin.points.length / 3} points, ${perFrame.toFixed(1)} ms per frame on this PC`);
    }
  });
  await test('talktofit: every exercise and warm-up move has a clip on both bodies, with its files bundled, and it moves', () => {
    const fs = require('fs');
    const A = path.join(SRC, '../assets/ttf');
    require.extensions['.bin'] = (m) => { m.exports = 1; }; // bundled files: only their presence matters here
    const { TTF_EXERCISES, CLIPS, SHARED } = require(path.join(SRC, 'components/ttf/catalog.ts'));
    const { readClip, Asset } = require(path.join(SRC, 'components/ttf/asset.ts'));
    const { Skin } = require(path.join(SRC, 'components/ttf/skin.ts'));
    const { EXERCISES } = require(path.join(SRC, 'local/catalog/exercises.ts'));
    const { ROUTINE_MOVES } = require(path.join(SRC, 'local/routines.ts'));
    const buf = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
    const missing = EXERCISES.filter((e) => !TTF_EXERCISES[e.slug]).map((e) => e.slug);
    assert.deepStrictEqual(missing, [], 'every exercise has a clip');
    const moves = new Set(Object.values(ROUTINE_MOVES).flat().map((m) => m.slug));
    const noMove = [...moves].filter((s) => !TTF_EXERCISES['move:' + s]);
    assert.deepStrictEqual(noMove, ['breathe'], 'every warm-up move except breathing has a clip');
    const rigs = new Map();
    const clips = [...new Set(Object.values(TTF_EXERCISES).map((e) => e.clip))];
    for (const id of clips) for (const sex of ['male', 'female']) {
      assert.ok(CLIPS[`${id}-${sex}`], `${id}-${sex} listed`);
      const clip = readClip(buf(`${A}/clips/${id}-${sex}.bin`));
      const h = clip.header;
      for (const k of [`rigs/${h.rig}`, ...[h.prop, h.stationary, ...(h.pieces ?? []).map((p) => p[0]), ...(h.rigid ?? [])].filter(Boolean).map((e) => `equipment/${e}`)]) {
        assert.ok(SHARED[k] && fs.existsSync(`${A}/${k}.bin`) && fs.existsSync(`${A}/${k}.json`), `${id}: ${k} bundled`);
      }
      if (!rigs.has(h.rig)) rigs.set(h.rig, new Asset(JSON.parse(fs.readFileSync(`${A}/rigs/${h.rig}.json`, 'utf8')), buf(`${A}/rigs/${h.rig}.bin`)));
      const skin = new Skin(clip, rigs.get(h.rig));
      assert.ok(skin.joints.length <= 32 && Math.max(...skin.spans) <= 32, `${id}: fits the shader`);
      let moved = 0;
      skin.pose(0, { good: 1 }, false);
      const first = Float32Array.from(skin.now);
      for (const f of [Math.floor(skin.frames / 3), Math.floor((2 * skin.frames) / 3)]) {
        skin.pose(f, { good: 1 }, false);
        for (const x of skin.now) assert.ok(Number.isFinite(x), `${id} finite`);
        moved = Math.max(moved, ...skin.now.map((x, i) => Math.abs(x - first[i])));
      }
      assert.ok(moved > 0.01 || /plank|wall-sit|stretch|hold/.test(id), `${id}: the body moves`);
    }
    console.log(`      ${clips.length} clips x 2 bodies, ${rigs.size} rigs`);
  });
  await test('talktofit: the graphics-card skinning puts every vertex where the original CPU skinning does', () => {
    const fs = require('fs');
    const THREE = require('three');
    const A = path.join(SRC, '../assets/ttf');
    const { readClip, Asset } = require(path.join(SRC, 'components/ttf/asset.ts'));
    const { Skin } = require(path.join(SRC, 'components/ttf/skin.ts'));
    const { gpuSkin } = require(path.join(SRC, 'components/ttf/gpu.ts'));
    const buf = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
    for (const sex of ['male', 'female']) {
      const clip = readClip(buf(`${A}/clips/barbell-bench-press-${sex}.bin`));
      const rig = new Asset(JSON.parse(fs.readFileSync(`${A}/rigs/${clip.header.rig}.json`, 'utf8')), buf(`${A}/rigs/${clip.header.rig}.bin`));
      const skin = new Skin(clip, rig);
      assert.ok(Math.max(...skin.spans) <= 32, 'shader loop covers every vertex');
      const g = gpuSkin(skin, new THREE.BufferGeometry());
      const U = g.uniforms;
      const tA = U.ttfA.value.image.data, tB = U.ttfB.value.image.data, tBind = U.ttfBind.value.image.data, tBone = U.ttfBone.value.image.data;
      // the vertex shader, line by line, in JavaScript
      const shade = (i) => {
        const rows = U.ttfRows.value, real = U.ttfReal.value, dual = U.ttfDual.value;
        const st = Math.round(tA[4 * i + 3]);
        const arm = tB[4 * i + 3] > 1023.5;
        const cnt = Math.round(tB[4 * i + 3]) - (arm ? 1024 : 0);
        const q = [0, 0, 0, 0], d = [0, 0, 0, 0], p = [0, 0, 0];
        for (let k = 0; k < cnt; k++) {
          const c = st + k, j = Math.round(tBone[c]);
          const b = [tBind[4 * c], tBind[4 * c + 1], tBind[4 * c + 2], tBind[4 * c + 3]];
          let w = b[3];
          if (q[0] * real[4 * j] + q[1] * real[4 * j + 1] + q[2] * real[4 * j + 2] + q[3] * real[4 * j + 3] < 0) w = -w;
          for (let e = 0; e < 4; e++) { q[e] += w * real[4 * j + e]; d[e] += w * dual[4 * j + e]; }
          for (let r = 0; r < 3; r++) { const o = 4 * (3 * j + r); p[r] += rows[o] * b[0] + rows[o + 1] * b[1] + rows[o + 2] * b[2] + rows[o + 3] * b[3]; }
        }
        if (!arm) return p;
        const s = 1 / Math.hypot(...q);
        const Q = q.map((x) => x * s), D = d.map((x) => x * s);
        const r = [tA[4 * i], tA[4 * i + 1], tA[4 * i + 2]];
        const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const qv = Q.slice(0, 3), inner = cr(qv, r).map((x, e) => x + Q[3] * r[e]), outer = cr(qv, inner);
        const t = cr(qv, D.slice(0, 3));
        return r.map((x, e) => x + 2 * outer[e] + 2 * (Q[3] * D[e] - D[3] * Q[e] + t[e]));
      };
      let worst = 0;
      for (const w of [{ good: 1 }, { flare: 1 }, { hips: 0.4, good: 0.6 }]) {
        for (let f = 0; f < skin.frames; f += 13) {
          skin.pose(f, w, false);
          g.update();
          skin.pose(f, w); // the original, on the processor
          for (let i = 0; i < skin.spans.length; i += 11) {
            const p = shade(i);
            worst = Math.max(worst, Math.hypot(p[0] - skin.points[3 * i], p[1] - skin.points[3 * i + 1], p[2] - skin.points[3 * i + 2]));
          }
        }
      }
      assert.ok(worst < 1e-4, `${sex}: worst vertex off by ${(worst * 1000).toFixed(3)} mm`);
      console.log(`      ${sex}: worst difference ${(worst * 1e6).toFixed(1)} µm`);
    }
  });
  await test('i18n: every language table has exactly the shared keys', () => {
    for (const l of I.LANGS) {
      if (l.code === 'en') continue;
      const table = require(path.join(SRC, `i18n/lang/${l.code}.ts`)).default;
      const extra = Object.keys(table).filter((k) => !KEYS.includes(k));
      const missing = KEYS.filter((k) => !table[k]);
      assert.deepEqual([l.code, extra, missing], [l.code, [], []]);
    }
  });
  await test('i18n: translation, placeholder fill and English fallback', () => {
    I.setLangNow('de');
    assert.equal(I.t('Save'), 'Speichern');
    assert.equal(I.t('Weight ({unit})', { unit: 'kg' }), 'Gewicht (kg)');
    assert.equal(I.t('A sentence nobody translated'), 'A sentence nobody translated');
    I.setLangNow('xx'); // unknown code (negative) falls back to English
    assert.equal(I.lang, 'en');
    assert.equal(I.t('Save'), 'Save');
  });

  /* ================= profile ================= */
  await test('profile: create + onboard', async () => {
    await freshUser();
    const p = await api('GET', '/profile');
    assert.equal(p.name, 'Tester');
    assert.equal(p.onboarded, true);
  });
  await test('profile: empty name rejected (negative)', async () => {
    await rejects(S.createProfile('   '), /name/i);
  });
  await test('profile: out-of-range values rejected (negative)', async () => {
    await freshUser();
    await rejects(api('PUT', '/profile', { age: 5 }), /Age/);
    await rejects(api('PUT', '/profile', { heightCm: 400 }), /Height/);
    await rejects(api('PUT', '/profile', { weightKg: 10 }), /Weight/);
    await rejects(api('PUT', '/profile', { trainingDaysPerWeek: 9 }), /Workouts per week/);
    const p = await api('GET', '/profile');
    assert.equal(p.age, 30, 'a rejected change must not be stored');
  });
  await test('weight: log valid and reject invalid', async () => {
    await freshUser();
    const pts = await api('POST', '/profile/weight', { weightKg: 71.4 });
    assert.equal(pts[pts.length - 1].weightKg, 71.4);
    await rejects(api('POST', '/profile/weight', { weightKg: 'abc' }), /Weight/);
    await rejects(api('POST', '/profile/weight', { weightKg: 0 }), /Weight/);
  });

  /* ================= workouts ================= */
  await test('workout: log, list, detail, stats, delete', async () => {
    await freshUser();
    const w = await api('POST', '/workouts', workoutBody());
    assert.equal(w.setCount, 3);
    assert.ok(w.totalVolumeKg > 0);
    const list = await api('GET', '/workouts?limit=10');
    assert.equal(list.length, 1);
    const det = await api('GET', `/workouts/${w.id}`);
    assert.equal(det.sets.length, 3);
    const st = await api('GET', '/workouts/stats');
    assert.equal(st.totalWorkouts, 1);
    await api('DELETE', `/workouts/${w.id}`);
    assert.equal((await api('GET', '/workouts')).length, 0);
  });
  await test('workout: bad input rejected (negative)', async () => {
    await freshUser();
    await rejects(api('POST', '/workouts', { ...workoutBody(), name: '' }), /name/);
    await rejects(api('POST', '/workouts', { ...workoutBody(), sets: [] }), /at least one set/);
    const b = workoutBody();
    await rejects(api('POST', '/workouts', { ...b, finishedAt: b.startedAt }), /after/);
    await rejects(api('POST', '/workouts', { ...b, sets: [{ exerciseId: 999999, reps: 5 }] }), /Unknown exercise/);
    await rejects(api('GET', '/workouts/424242'), /not found/i);
  });
  await test('workout: personal record detected on a heavier set', async () => {
    await freshUser();
    const ex = anyExerciseId();
    await api('POST', '/workouts', workoutBody(daysAgo(3), 3, ex));
    const heavy = workoutBody(new Date(), 1, ex);
    heavy.sets[0].weightKg = 200;
    const w = await api('POST', '/workouts', heavy);
    assert.equal(w.personalRecords.length, 1);
  });
  await test('streak counts consecutive days', async () => {
    await freshUser();
    for (const n of [2, 1, 0]) await api('POST', '/workouts', workoutBody(daysAgo(n)));
    assert.equal(S.streak(), 3);
  });

  /* ================= nutrition ================= */
  await test('nutrition: add, totals, delete', async () => {
    await freshUser();
    const day = iso();
    const added = await api('POST', '/nutrition/entries', [
      { date: day, meal: 'LUNCH', name: 'Dal', calories: 300, proteinG: 15, carbsG: 40, fatG: 8, fiberG: 6, source: 'MANUAL' },
      { date: day, meal: 'DINNER', name: 'Roti', calories: 120, proteinG: 4, carbsG: 22, fatG: 2, fiberG: 3, source: 'MANUAL' },
    ]);
    assert.equal(added.length, 2);
    const n = await api('GET', `/nutrition/day?date=${day}`);
    assert.equal(Math.round(n.consumed.calories), 420);
    assert.equal(Math.round(n.consumed.proteinG), 19);
    await api('DELETE', `/nutrition/entries/${added[0].id}`);
    const n2 = await api('GET', `/nutrition/day?date=${day}`);
    assert.equal(Math.round(n2.consumed.calories), 120);
  });
  await test('nutrition: invalid food rejected (negative)', async () => {
    await freshUser();
    await rejects(api('POST', '/nutrition/entries', [{ date: iso(), meal: 'LUNCH', name: '', calories: 100 }]));
    await rejects(api('POST', '/nutrition/entries', [{ date: iso(), meal: 'LUNCH', name: 'X', calories: -5 }]));
    const ok = { date: iso(), meal: 'LUNCH', name: 'Shake', calories: 200, proteinG: 25, carbsG: 10, fatG: 3, fiberG: 1 };
    await rejects(api('POST', '/nutrition/entries', [{ ...ok, calories: 99999 }])); // typo-sized numbers
    await rejects(api('POST', '/nutrition/entries', [{ ...ok, proteinG: 5000 }]));
    assert.equal((await api('POST', '/nutrition/entries', [ok])).length, 1);
    await rejects(api('DELETE', '/nutrition/entries/987654'));
  });
  /* ================= water, other activities, food diary ================= */
  await test('water: glasses add up, a glass can be taken back, never below zero, shown on the day', async () => {
    await freshUser();
    assert.deepEqual(await api('GET', '/water'), { date: iso(), ml: 0, goalMl: 72 * 35 });
    await api('POST', '/water', { ml: 250 });
    await api('POST', '/water', { ml: 500 });
    let w = await api('POST', '/water', { ml: -250 });
    assert.equal(w.ml, 500);
    assert.equal((await api('GET', `/nutrition/day?date=${iso()}`)).waterMl, 500);
    assert.equal((await api('GET', '/dashboard')).nutrition.waterMl, 500);
    w = await api('POST', '/water', { ml: -2000 });
    assert.equal(w.ml, 0);
    assert.equal(store.db.water[iso()], undefined, 'an empty day leaves nothing stored');
    // an earlier day is its own total
    await api('POST', '/water', { date: iso(daysAgo(2)), ml: 750 });
    assert.equal((await api('GET', `/water?date=${iso(daysAgo(2))}`)).ml, 750);
    assert.equal((await api('GET', '/water')).ml, 0);
    // never more than 10 litres a day
    for (let i = 0; i < 3; i++) await api('POST', '/water', { ml: 5000 });
    assert.equal((await api('GET', '/water')).ml, 10000);
    // survives a restart
    await store.reload();
    assert.equal((await api('GET', '/water')).ml, 10000);
  });
  await test('water: bad amounts and dates are refused, nothing changes (negative)', async () => {
    await freshUser();
    await rejects(api('POST', '/water', { ml: 0 }), /between/);
    await rejects(api('POST', '/water', { ml: 'lots' }), /between/);
    await rejects(api('POST', '/water', { ml: 5001 }), /between/);
    await rejects(api('POST', '/water', {}), /between/);
    await rejects(api('POST', '/water', { ml: 250, date: iso(daysAgo(-1)) }), /future/);
    await rejects(api('POST', '/water', { ml: 250, date: '2026-02-30' }), /YYYY-MM-DD/);
    await rejects(api('POST', '/water', { ml: 250, date: '__proto__' }), /YYYY-MM-DD/);
    await rejects(api('GET', '/water?date=tomorrow'), /YYYY-MM-DD/);
    assert.deepEqual(store.db.water, {});
  });
  await test('activities: every activity in the list has a sensible MET value and a unique key', () => {
    const kinds = S.activityKinds();
    assert.ok(kinds.length >= 25);
    assert.equal(new Set(kinds.map((k) => k.key)).size, kinds.length);
    for (const k of kinds) {
      assert.ok(k.met >= 1.5 && k.met <= 16, `${k.key} MET ${k.met}`);
      assert.ok(['WALK_RUN', 'CYCLE_SWIM', 'SPORTS', 'CLASSES', 'EVERYDAY'].includes(k.group), k.key);
    }
    for (const k of ['walk-brisk', 'cycling', 'swimming', 'yoga', 'cricket', 'badminton', 'dancing', 'skipping']) assert.ok(kinds.some((x) => x.key === k), k);
  });
  await test('activities: calories from MET and body weight; half goes to the food budget on Today and Nutrition; delete', async () => {
    await freshUser();
    const before = (await api('GET', '/dashboard')).nutrition.caloriesBurnedEstimate;
    const day = await api('POST', '/activities', { kind: 'cricket', minutes: 60 });
    // 4.8 MET × 3.5 × 72 kg ÷ 200 × 60 min
    assert.equal(day.entries[0].kcal, Math.round(4.8 * 3.5 * 72 / 200 * 60));
    assert.equal(day.entries[0].name, 'Cricket');
    await api('POST', '/activities', { kind: 'yoga', minutes: 30 });
    const d = await api('GET', '/activities');
    assert.equal(d.entries.length, 2);
    assert.equal(d.totalKcal, d.entries[0].kcal + d.entries[1].kcal);
    assert.equal(d.bonusKcal, Math.round(d.totalKcal / 2));
    const after = (await api('GET', '/dashboard')).nutrition.caloriesBurnedEstimate;
    assert.ok(Math.abs(after - before - d.bonusKcal) <= 1, `${after} - ${before} vs ${d.bonusKcal}`);
    // the Nutrition tab shows the same budget as Today
    assert.equal((await api('GET', `/nutrition/day?date=${iso()}`)).caloriesBurnedEstimate, after);
    // another day's activity doesn't touch today
    await api('POST', '/activities', { kind: 'swimming', minutes: 45, date: iso(daysAgo(1)) });
    assert.equal((await api('GET', '/activities')).entries.length, 2);
    await api('DELETE', `/activities/${d.entries[0].id}`);
    assert.equal((await api('GET', '/activities')).entries.length, 1);
    await store.reload();
    assert.equal((await api('GET', '/activities')).entries.length, 1, 'kept after a restart');
  });
  await test('activities: unknown kinds, odd minutes and future days are refused (negative)', async () => {
    await freshUser();
    await rejects(api('POST', '/activities', { kind: 'teleporting', minutes: 30 }), /Unknown activity/);
    await rejects(api('POST', '/activities', { kind: '__proto__', minutes: 30 }), /Unknown activity/);
    await rejects(api('POST', '/activities', { kind: { k: 1 }, minutes: 30 }), /Unknown activity/);
    await rejects(api('POST', '/activities', { kind: 'yoga', minutes: 0 }), /Minutes/);
    await rejects(api('POST', '/activities', { kind: 'yoga', minutes: 601 }), /Minutes/);
    await rejects(api('POST', '/activities', { kind: 'yoga', minutes: 12.5 }), /Minutes/);
    await rejects(api('POST', '/activities', { kind: 'yoga', minutes: '30; drop' }), /Minutes/);
    await rejects(api('POST', '/activities', { kind: 'yoga', minutes: 30, date: iso(daysAgo(-1)) }), /future/);
    await rejects(api('DELETE', '/activities/987654'), /not found/i);
    assert.equal(store.db.activities.length, 0);
  });
  await test('food diary: each day eaten, drunk and its budget; on-target days; ranges checked (negative too)', async () => {
    await freshUser();
    const t = (await api('GET', `/nutrition/day?date=${iso()}`)).targets;
    const y = iso(daysAgo(1));
    await api('POST', '/nutrition/entries', [{ date: y, meal: 'LUNCH', name: 'Thali', calories: t.calories, proteinG: 60, carbsG: 200, fatG: 50, fiberG: 20 }]);
    await api('POST', '/water', { date: y, ml: 2000 });
    await api('POST', '/activities', { date: y, kind: 'running', minutes: 30 });
    const r = await api('GET', `/nutrition/trend?from=${iso(daysAgo(6))}&to=${iso()}`);
    assert.equal(r.days.length, 7);
    assert.equal(r.targets.calories, t.calories);
    const dy = r.days.find((d) => d.date === y);
    assert.equal(dy.logged, true);
    assert.equal(dy.calories, t.calories);
    assert.equal(dy.proteinG, 60);
    assert.equal(dy.waterMl, 2000);
    const run = Math.round(9.8 * 3.5 * 72 / 200 * 30);
    assert.equal(dy.budget, t.calories + Math.round(run * 0.5), 'the budget includes that day\'s activity bonus');
    assert.equal(r.days.filter((d) => d.logged).length, 1);
    assert.equal(r.days[6].date, iso());
    // the budget in the diary matches the Nutrition tab for that day
    assert.equal(dy.budget, t.calories + (await api('GET', `/nutrition/day?date=${y}`)).caloriesBurnedEstimate);
    // a month that runs past today stops at today
    const ahead = await api('GET', `/nutrition/trend?from=${iso(daysAgo(2))}&to=${iso(daysAgo(-20))}`);
    assert.equal(ahead.days.length, 3);
    assert.equal((await api('GET', `/nutrition/trend?from=${iso(daysAgo(-3))}&to=${iso(daysAgo(-5))}`)).days.length, 0);
    await rejects(api('GET', '/nutrition/trend?from=2026-01-01&to=nope'), /YYYY-MM-DD/);
    await rejects(api('GET', '/nutrition/trend'), /YYYY-MM-DD/);
    await rejects(api('GET', `/nutrition/trend?from=${iso(daysAgo(200))}&to=${iso()}`), /92 days/);
  });
  await test('backup: water and activities survive export/import; tampered ones are cleaned (security, negative)', async () => {
    await freshUser();
    await api('POST', '/water', { ml: 750 });
    const a = await api('POST', '/activities', { kind: 'badminton', minutes: 40 });
    const good = JSON.parse(store.exportJson());
    await store.wipe();
    await store.importJson(JSON.stringify(good));
    assert.equal(store.db.water[iso()], 750);
    assert.equal(store.db.activities.length, 1);
    assert.equal(store.db.activities[0].kcal, a.entries[0].kcal);
    const d = good.data;
    d.water = JSON.parse('{"__proto__":{"polluted":1},"2026-01-01":500,"soon":300,"2026-01-02":-5,"2026-01-03":99999,"2026-01-04":"lots"}');
    d.activities.push(
      { id: 500, date: '2026-01-01', kind: 'yoga', minutes: 30, kcal: 90 },
      { id: 501, date: '2026-01-01', kind: 'flying', minutes: 30, kcal: 90 },
      { id: 502, date: 'today', kind: 'yoga', minutes: 30, kcal: 90 },
      { id: 503, date: '2026-01-01', kind: 'yoga', minutes: 9999, kcal: 90 },
      { id: 504, date: '2026-01-01', kind: 'yoga', minutes: 30, kcal: 1e9 },
      null, 'x',
    );
    await store.importJson(JSON.stringify(good));
    assert.equal({}.polluted, undefined, 'no prototype pollution');
    assert.deepEqual(store.db.water, { '2026-01-01': 500 });
    assert.deepEqual(store.db.activities.map((x) => x.id).sort((p, q) => p - q), [a.entries[0].id, 500]);
    assert.ok(store.db.seq >= 500, 'new ids never collide with restored ones');
    // backups made before these features load with empty water and activities
    delete good.data.water; delete good.data.activities;
    await store.importJson(JSON.stringify(good));
    assert.deepEqual(store.db.water, {});
    assert.deepEqual(store.db.activities, []);
    assert.ok(await api('GET', '/dashboard'));
  });
  await test('nutrition: food search finds Indian dishes, empty search still lists', async () => {
    await freshUser();
    const r = await api('GET', '/nutrition/foods?q=paneer');
    assert.ok(r.length > 0 && /paneer/i.test(r[0].name));
    assert.ok((await api('GET', '/nutrition/foods?q=')).length > 0);
    assert.equal((await api('GET', '/nutrition/foods?q=zzzzqqq')).length, 0);
  });
  await test('nutrition: scan match maps model labels, ignores junk', async () => {
    await freshUser();
    const m = await api('POST', '/nutrition/scan-match', { guesses: [{ label: 'Biryani', score: 0.8 }] });
    assert.ok(Array.isArray(m) ? m.length >= 0 : m);
    await api('POST', '/nutrition/scan-match', { guesses: [{ label: '###', score: 0.1 }] });
    await api('POST', '/nutrition/scan-match', {});
  });
  await test('scan: look-alike dishes count toward Indian foods, weak guesses pool, unknown dishes kept', async () => {
    await freshUser();
    // a dosa photo: the model only knows crêpes (its label has an odd character) and injera
    const crepe = require(path.join(SRC, 'local/catalog/foodLabels.ts')).FOOD_LABELS.find((l) => /^Cr.pe$/.test(l));
    let m = await api('POST', '/nutrition/scan-match', { guesses: [{ label: crepe, score: 0.3 }, { label: 'Pizza bagel', score: 0.2 }] });
    assert.equal(m[0].food.name, 'Plain dosa');
    // five weak curry-ish guesses beat one stronger unrelated dish
    m = await api('POST', '/nutrition/scan-match', { guesses: [
      { label: 'Lasagne', score: 0.25 }, { label: 'Gulai', score: 0.12 }, { label: 'Chicken curry', score: 0.1 },
      { label: 'Massaman curry', score: 0.08 }, { label: 'Red curry', score: 0.06 }, { label: 'Japanese curry', score: 0.05 },
    ] });
    assert.equal(m.find((g) => g.food).food.name, 'Chicken curry');
    assert.ok(m.find((g) => g.food).score > 0.35, 'pooled score is confident');
    assert.ok(m.some((g) => !g.food && g.label === 'Lasagne'), 'unknown dish still reported');
    // garbage in: no crash, scores clamped
    m = await api('POST', '/nutrition/scan-match', { guesses: [{ label: 'Idli', score: 7 }, { score: 0.2 }, null] });
    assert.equal(m[0].food.name, 'Idli');
    assert.ok(m[0].score <= 1);
  });
  await test('scan: the Indian model leads when sure, the world model when it is not', async () => {
    await freshUser();
    const { INDIAN_LABELS, INDIAN_FOOD } = require(path.join(SRC, 'local/catalog/indianLabels.ts'));
    const { FOODS } = require(path.join(SRC, 'local/catalog/foods.ts'));
    assert.equal(INDIAN_LABELS.length, 80);
    const names = new Set(FOODS.map((f) => f.name));
    for (const l of INDIAN_LABELS) assert.ok(names.has(INDIAN_FOOD[l]), `${l} -> ${INDIAN_FOOD[l]} is a food`);
    // a pav bhaji photo the world model calls "Sloppy joe" (unknown to FitForge) and "Chili con carne"
    let m = await api('POST', '/nutrition/scan-match', { guesses: [
      { label: 'in:pav bhaji', score: 0.82 }, { label: 'in:misal pav', score: 0.08 },
      { label: 'Sloppy joe', score: 0.4 }, { label: 'Chicken curry', score: 0.2 },
    ] });
    assert.equal(m[0].food.name, 'Pav bhaji');
    assert.ok(m[0].score > 0.5, 'confident');
    // a burger: the Indian model has never seen one and is unsure, so the world model decides
    m = await api('POST', '/nutrition/scan-match', { guesses: [
      { label: 'in:vada pav', score: 0.18 }, { label: 'in:dabeli', score: 0.15 }, { label: 'in:garlic bread', score: 0.1 },
      { label: 'Hamburger', score: 0.7 }, { label: 'Cheeseburger', score: 0.1 },
    ] });
    assert.equal(m.find((g) => g.food).food.name, 'Hamburger');
    // only the Indian model answered (no world guesses): it is used alone
    m = await api('POST', '/nutrition/scan-match', { guesses: [{ label: 'in:idli', score: 0.3 }] });
    assert.equal(m[0].food.name, 'Idli');
    // learning remembers both models' labels
    await api('POST', '/nutrition/scan-learn', { labels: ['in:dabeli', 'in:vada pav', 'Hamburger'], food: 'Vada pav' });
    m = await api('POST', '/nutrition/scan-match', { guesses: [{ label: 'in:dabeli', score: 0.6 }, { label: 'Hamburger', score: 0.5 }] });
    assert.equal(m[0].food.name, 'Vada pav');
  });
  await test('scan: fries are not banana chips; real banana chips stay banana chips', async () => {
    await freshUser();
    const { FOOD_LABELS, FOOD_FOR_LABEL, LOOKS_LIKE, INDIAN_STAND_IN, labelKey } = require(path.join(SRC, 'local/catalog/foodLabels.ts'));
    const { FOODS } = require(path.join(SRC, 'local/catalog/foods.ts'));
    const names = new Set(FOODS.map((f) => f.name));
    const keys = new Set(FOOD_LABELS.map(labelKey));
    // every fries link points at a real model dish and a real food
    for (const [l, f] of Object.entries(FOOD_FOR_LABEL)) { assert.ok(keys.has(labelKey(l)), `model knows ${l}`); assert.ok(names.has(f), `${f} is a food`); }
    for (const [k, f] of Object.entries(LOOKS_LIKE)) assert.ok(names.has(f), `${k} -> ${f} is a food`);
    for (const k of ['potatowedges', 'potatoskins', 'friedplantain']) assert.ok(keys.has(k), `model knows ${k}`);
    for (const [f, alts] of Object.entries(INDIAN_STAND_IN)) for (const a of [f, ...alts]) assert.ok(names.has(a), a);
    // the fries photo from the report: the Indian model is sure it is banana chips (it has never seen fries);
    // the world model has no plain fries either and spreads over its fries dishes
    let m = await api('POST', '/nutrition/scan-match', { guesses: [
      { label: 'in:banana chips', score: 0.81 }, { label: 'in:murukku', score: 0.06 },
      { label: 'Potato wedges', score: 0.22 }, { label: 'Moules-frites', score: 0.08 }, { label: 'Cheese fries', score: 0.06 },
      { label: 'Fish and chips', score: 0.05 }, { label: 'Tempura', score: 0.05 }, { label: 'Churro', score: 0.04 },
    ] });
    assert.equal(m[0].food.name, 'French fries', JSON.stringify(m.slice(0, 3).map((g) => [g.food?.name, g.score.toFixed(2)])));
    assert.ok(m.slice(1, 3).some((g) => g.food?.name === 'Banana chips'), 'banana chips still offered as the next pick');
    // a real plate of banana chips: the world model sees no fries, so the Indian model's answer stands
    m = await api('POST', '/nutrition/scan-match', { guesses: [
      { label: 'in:banana chips', score: 0.85 },
      { label: 'Fried plantain', score: 0.2 }, { label: 'Chips and dip', score: 0.08 }, { label: 'Tostada', score: 0.05 }, { label: 'Papadum', score: 0.05 },
    ] });
    assert.equal(m[0].food.name, 'Banana chips');
    // ...even when the world model also has a faint fries guess
    m = await api('POST', '/nutrition/scan-match', { guesses: [
      { label: 'in:banana chips', score: 0.85 },
      { label: 'Fried plantain', score: 0.25 }, { label: 'Cheese fries', score: 0.03 }, { label: 'Papadum', score: 0.1 },
    ] });
    assert.equal(m[0].food.name, 'Banana chips');
    // and fries can be found by typing, in English and Indian English
    for (const q of ['french fries', 'fries', 'finger chips']) assert.equal(S.searchFoods(q)[0].name, 'French fries', q);
    assert.equal(S.searchFoods('wafers')[0].name, 'Potato chips / wafers');
  });
  await test('scan: learns from what the user logs, on this phone, and survives a restart (negative too)', async () => {
    await freshUser();
    const seen = [{ label: 'Okonomiyaki', score: 0.3 }, { label: 'Pajeon', score: 0.1 }, { label: 'Chicken curry', score: 0.15 }];
    let m = await api('POST', '/nutrition/scan-match', { guesses: seen });
    assert.equal(m[0].food.name, 'Onion uttapam');
    // the user says it was a masala dosa, twice
    await api('POST', '/nutrition/scan-learn', { labels: ['Okonomiyaki', 'Chicken curry', 'Pajeon'], food: 'Masala dosa' });
    m = await api('POST', '/nutrition/scan-match', { guesses: seen });
    assert.equal(m[0].food.name, 'Masala dosa', 'one correction already steers the next scan');
    await store.reload();
    m = await api('POST', '/nutrition/scan-match', { guesses: seen });
    assert.equal(m[0].food.name, 'Masala dosa', 'learning kept after restart');
    await rejects(api('POST', '/nutrition/scan-learn', { labels: ['Okonomiyaki'], food: 'Not a food' }));
    await rejects(api('POST', '/nutrition/scan-learn', { labels: [], food: 'Idli' }));
    // backup round trip keeps it; wipe clears it
    const backup = store.exportJson();
    await store.wipe();
    assert.deepEqual(store.db.scanLearn, {});
    await store.importJson(backup);
    assert.ok(store.db.scanLearn.okonomiyaki['Masala dosa'] > 0);
  });
  await test('scan: the framing square on screen maps onto the right part of the photo', () => {
    const { frameToPhoto } = loadFoodScan();
    // 400x800 preview showing a 640x853 portrait photo (cover-scaled): square at 10%/18%, 80% wide
    const b = frameToPhoto({ previewW: 400, previewH: 800, x: 40, y: 144, size: 320 }, 640, 853);
    const k = Math.max(400 / 640, 800 / 853), offX = (400 - 640 * k) / 2;
    assert.ok(Math.abs(b.x - (40 - offX) / k) <= 1 && Math.abs(b.y - 144 / k) <= 1 && Math.abs(b.s - 320 / k) <= 1, JSON.stringify(b));
    // never outside the photo
    const c = frameToPhoto({ previewW: 400, previewH: 800, x: -50, y: 790, size: 999 }, 640, 853);
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.s <= 640 && c.y + c.s <= 853, JSON.stringify(c));
  });

  /* ================= steps / programs / custom ================= */
  await test('steps: record and reject negative', async () => {
    await freshUser();
    await api('POST', '/steps', { steps: 6543, source: 'MANUAL' });
    const r = await api('GET', '/steps?days=7');
    assert.equal(r[r.length - 1].steps, 6543);
    await rejects(api('POST', '/steps', { steps: -1 }));
  });
  await test('programs: list, activate, next workout, deactivate', async () => {
    await freshUser();
    const progs = await api('GET', '/programs');
    assert.ok(progs.length >= 20);
    await api('POST', `/programs/${progs[0].id}/activate`);
    assert.equal((await api('GET', '/profile')).activeProgramId, progs[0].id);
    const d = await api('GET', '/dashboard');
    assert.equal(d.nextWorkout.source, 'PROGRAM');
    await api('POST', '/programs/deactivate');
    assert.equal((await api('GET', '/profile')).activeProgramId ?? null, null);
    await rejects(api('POST', '/programs/999999/activate'));
  });
  await test('custom workouts: create, update, plan, delete; bad input rejected', async () => {
    await freshUser();
    const ex = anyExerciseId();
    const c = await api('POST', '/custom-workouts', { name: 'Mine', exercises: [{ exerciseId: ex, sets: 3, repsMin: 8, repsMax: 12, restSec: 90 }] });
    await api('PUT', `/custom-workouts/${c.id}`, { name: 'Mine 2', exercises: [{ exerciseId: ex, sets: 4, repsMin: 6, repsMax: 8, restSec: 120 }] });
    assert.equal((await api('GET', `/custom-workouts/${c.id}`)).name, 'Mine 2');
    assert.ok((await api('GET', `/custom-workouts/${c.id}/plan`)).exercises.length === 1);
    await rejects(api('POST', '/custom-workouts', { name: 'Bad', exercises: [] }), /at least one/);
    await rejects(api('POST', '/custom-workouts', { name: 'Bad', exercises: [{ exerciseId: ex, sets: 3, repsMin: 12, repsMax: 6, restSec: 60 }] }), /minimum reps/);
    await rejects(api('POST', '/custom-workouts', { name: 'Bad', exercises: [{ exerciseId: ex, sets: 99, restSec: 60 }] }), /sets/);
    await api('DELETE', `/custom-workouts/${c.id}`);
    await rejects(api('GET', `/custom-workouts/${c.id}`));
  });
  await test('exercises: search, detail, alternatives, unknown id', async () => {
    await freshUser();
    const all = await api('GET', '/exercises');
    assert.ok(all.length > 50);
    assert.ok((await api('GET', '/exercises?q=squat')).length > 0);
    const id = all[0].id;
    assert.equal((await api('GET', `/exercises/${id}`)).id, id);
    assert.ok(Array.isArray(await api('GET', `/exercises/${id}/alternatives`)));
    await rejects(api('GET', '/exercises/999999'));
  });
  await test('calendar: workouts of one month only; bad month rejected (negative)', async () => {
    await freshUser();
    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15, 18);
    await api('POST', '/workouts', workoutBody(now));
    await api('POST', '/workouts', workoutBody(lastMonth));
    const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    assert.equal((await api('GET', `/workouts/month?m=${ym(now)}`)).length, 1);
    assert.equal((await api('GET', `/workouts/month?m=${ym(lastMonth)}`)).length, 1);
    assert.equal((await api('GET', '/workouts/month?m=1999-01')).length, 0);
    await rejects(api('GET', '/workouts/month?m=garbage'));
    await rejects(api('GET', '/workouts/month'));
  });
  await test('swap: alternatives share a muscle; saved swap set and cleared; bad swap rejected (negative)', async () => {
    await freshUser();
    const all = await api('GET', '/exercises');
    const base = all.find((e) => !e.timed);
    const alts = await api('GET', `/exercises/${base.id}/alternatives?repsMin=8&repsMax=12`);
    assert.ok(alts.length > 0);
    assert.ok(alts.every((a) => a.id !== base.id && a.timed === base.timed));
    assert.ok(alts.every((a) => a.primaryMuscles.some((m) => base.primaryMuscles.includes(m))));
    const saved = await api('PUT', `/exercises/${base.id}/swap`, { toExerciseId: alts[0].id });
    assert.equal(saved.swaps[base.id], alts[0].id);
    const cleared = await api('PUT', `/exercises/${base.id}/swap`, { toExerciseId: null });
    assert.equal(cleared.swaps[base.id], undefined);
    const timed = all.find((e) => e.timed);
    await rejects(api('PUT', `/exercises/${base.id}/swap`, { toExerciseId: timed.id }));
  });
  await test('game: quests load and a workout gives XP', async () => {
    await freshUser();
    const g0 = await api('GET', '/game');
    assert.ok(g0.quests.length > 0);
    await api('POST', '/workouts', workoutBody());
    const g1 = await api('GET', '/game');
    assert.ok(g1.xpIntoLevel + g1.level * 1000 > g0.xpIntoLevel + g0.level * 1000);
  });
  await test('avatar: choosing the male or female body sticks; anything else is rejected and changes nothing (negative)', async () => {
    await freshUser();
    const f = await api('PUT', '/game/avatar', { sex: 'FEMALE' });
    assert.equal(f.sex, 'FEMALE');
    assert.equal((await api('GET', '/game')).avatar.sex, 'FEMALE');
    for (const bad of ['female', 'OTHER', '', 7, true]) {
      await rejects(api('PUT', '/game/avatar', { sex: bad }), /male or female/);
    }
    assert.equal((await api('GET', '/game')).avatar.sex, 'FEMALE', 'bad input left the choice alone');
    const m = await api('PUT', '/game/avatar', { sex: 'MALE' });
    assert.equal(m.sex, 'MALE');
    const g = await api('GET', '/game');
    assert.ok(g.avatar.evolution >= 0 && g.avatar.evolution <= 1, 'evolution 0..1');
    for (const v of Object.values(g.avatar.growth)) assert.ok(v >= 0 && v <= 1, 'growth 0..1');
  });
  await test('avatar: every exercise and warm-up clip has a still picture for both bodies, and the growth colours stay valid', () => {
    const fs = require('fs');
    require.extensions['.bin'] = (m) => { m.exports = 1; };
    require.extensions['.jpg'] = (m) => { m.exports = 1; };
    require.extensions['.png'] = (m) => { m.exports = 1; };
    const { TTF_EXERCISES } = require(path.join(SRC, 'components/ttf/catalog.ts'));
    const { THUMBS } = require(path.join(SRC, 'components/ttf/thumbs.ts'));
    const T = path.join(SRC, '../assets/ttf/thumbs');
    for (const e of Object.values(TTF_EXERCISES)) for (const sex of ['male', 'female']) {
      const k = `${e.clip}-${sex}`;
      assert.ok(THUMBS[k], `${k} listed`);
      const size = fs.statSync(`${T}/${k}.jpg`).size;
      assert.ok(size > 1000 && size < 40000, `${k} is a real picture (${size} bytes)`);
    }
    for (const sex of ['male', 'female']) assert.ok(fs.statSync(path.join(SRC, `../assets/portraits/ttf-${sex}.png`)).size > 5000, `${sex} portrait`);
    // Gauge3D imports react-native-svg, so check the colour scale on its own copy of the maths
    const src = fs.readFileSync(path.join(SRC, 'components/Gauge3D.tsx'), 'utf8');
    assert.ok(/export function growthColor/.test(src));
    const mix = (a, b, k) => '#' + [0, 1, 2].map((i) => Math.round(parseInt(a.slice(1 + 2 * i, 3 + 2 * i), 16) + (parseInt(b.slice(1 + 2 * i, 3 + 2 * i), 16) - parseInt(a.slice(1 + 2 * i, 3 + 2 * i), 16)) * k).toString(16).padStart(2, '0')).join('');
    const growthColor = (v) => { const x = Math.max(0, Math.min(1, v)); return x < 0.5 ? mix('#3b82f6', '#a855f7', x / 0.5) : mix('#a855f7', '#f5b300', (x - 0.5) / 0.5); };
    for (const v of [-5, 0, 0.25, 0.5, 0.99, 1, 7, NaN]) assert.match(Number.isNaN(v) ? growthColor(0) : growthColor(v), /^#[0-9a-f]{6}$/, `colour for ${v}`);
  });
  await test('router: unknown route is a 404 (negative)', async () => {
    await rejects(api('GET', '/nope'), /Not found/);
  });

  /* ================= backup ================= */
  await test('backup: export -> wipe -> import restores everything', async () => {
    await freshUser();
    await api('POST', '/workouts', workoutBody());
    await api('POST', '/nutrition/entries', [{ date: iso(), meal: 'LUNCH', name: 'Dal', calories: 300, proteinG: 15, carbsG: 40, fatG: 8, fiberG: 6, source: 'MANUAL' }]);
    const json = store.exportJson();
    await store.wipe();
    assert.equal(store.db.sessions.length, 0);
    await store.importJson(json);
    assert.equal(store.db.sessions.length, 1);
    assert.equal(store.db.foods.length, 1);
    assert.equal(store.db.user.name, 'Tester');
  });
  await test('backup: garbage and foreign JSON rejected, data untouched (negative)', async () => {
    await freshUser();
    await api('POST', '/workouts', workoutBody());
    await rejects(store.importJson('not json'), /not valid JSON/);
    await rejects(store.importJson('{"app":"other","data":{}}'), /doesn't look like/);
    assert.equal(store.db.sessions.length, 1);
  });
  await test('backup: a tampered backup is cleaned, never breaks the app (security, negative)', async () => {
    await freshUser();
    await api('POST', '/workouts', workoutBody());
    const good = JSON.parse(store.exportJson());
    const d = good.data;
    // the real records stay, broken and hostile ones are dropped or fixed
    d.sessions.push({ id: 'x' }, null, 7, { id: 99, startedAt: 'not a date' }, { id: 100, startedAt: new Date().toISOString(), sets: [{ exerciseId: -1 }, { exerciseId: 1, reps: 'NaN', weightKg: 1e9 }] });
    d.foods.push({ id: 5, date: '2026-01-01', name: { evil: true } }, { id: 6, date: 'yesterday', name: 'x' });
    d.user.name = 'A'.repeat(500); d.user.sex = 'ROBOT'; d.user.age = 'old'; d.user.stepGoal = -5;
    d.weights = { '2026-01-01': 70, nope: 80, '2026-01-02': 'heavy', '2026-01-03': 9999 };
    d.scanLearn = JSON.parse('{"__proto__":{"polluted":1},"dal":{"Dal tadka":3,"__proto__":5}}');
    d.game = { startDate: 'soon', xp: 'lots' };
    d.custom = [{ id: 3, name: '' }, { id: 4, name: 'Legs', exercises: [{ exerciseId: 1, sets: 99 }, { exerciseId: 2, sets: 3 }] }];
    await store.importJson(JSON.stringify(good));
    assert.equal({}.polluted, undefined, 'no prototype pollution');
    assert.equal(store.db.user.name.length, 60);
    assert.equal(store.db.user.sex, undefined);
    assert.equal(store.db.user.age, undefined);
    assert.equal(store.db.user.stepGoal, 8000);
    assert.deepEqual(Object.keys(store.db.weights), ['2026-01-01']);
    assert.equal(store.db.sessions.length, 2, 'the real workout + the one valid extra');
    const extra = store.db.sessions.find((s) => s.id === 100);
    assert.equal(extra.sets.length, 1);
    assert.equal(extra.sets[0].reps, undefined);
    assert.equal(extra.sets[0].weightKg, undefined);
    assert.equal(store.db.foods.length, 0);
    assert.deepEqual(store.db.scanLearn, { dal: { 'Dal tadka': 3 } });
    assert.equal(store.db.game, undefined, 'broken quest data starts fresh');
    assert.deepEqual(store.db.custom.map((c) => [c.name, c.exercises.length]), [['Legs', 1]]);
    assert.ok(store.db.seq >= 100, 'new ids never collide with restored ones');
    // and the app keeps working on the result, including after a restart
    await store.reload();
    assert.ok((await api('GET', '/dashboard')));
    assert.ok((await api('GET', '/game')).avatar.sex);
    await rejects(store.importJson('x'.repeat(50 * 1024 * 1024 + 1)), /too large/);
  });
  await test('profile & weight: unknown choices, long names and odd dates are refused (security, negative)', async () => {
    await freshUser();
    await rejects(api('PUT', '/profile', { sex: 'ROBOT' }), /Unknown sex/);
    await rejects(api('PUT', '/profile', { goal: 'FLY' }), /Unknown goal/);
    await rejects(api('PUT', '/profile', { activityLevel: 1 }), /Unknown activity/);
    await rejects(api('PUT', '/profile', { experience: 'GOD' }), /Unknown experience/);
    await rejects(api('PUT', '/profile', { name: 'x'.repeat(61) }), /too long/);
    await rejects(api('PUT', '/profile', { name: 42 }), /text/);
    await rejects(api('PUT', '/profile', { targetWeightKg: 5 }), /Goal weight/);
    await rejects(api('POST', '/profile/weight', { weightKg: 70, date: '__proto__' }), /YYYY-MM-DD/);
    await rejects(api('POST', '/profile/weight', { weightKg: 70, date: '2999-01-01' }), /future/);
    const p = await api('GET', '/profile');
    assert.equal(p.sex, 'MALE');
    assert.equal(p.goal, 'STRENGTH');
    assert.equal(p.name, 'Tester');
    const pts = await api('POST', '/profile/weight', { weightKg: 70, date: '2026-01-05' });
    assert.ok(pts.some((x) => x.date === '2026-01-05' && x.weightKg === 70));
  });

  /* ================= storage ================= */
  await test('storage: data survives an app restart', async () => {
    await freshUser();
    await api('POST', '/workouts', workoutBody());
    await store.reload();
    assert.equal(store.db.sessions.length, 1);
    assert.equal(store.db.user.name, 'Tester');
  });
  await test('storage: 5 years of data stays under the 2 MB Android limit per value and reloads intact', async () => {
    await freshUser();
    const ex = anyExerciseId();
    for (let n = 0; n < 1100; n++) {
      const end = daysAgo(n); const start = new Date(end.getTime() - 3600000);
      const sets = Array.from({ length: 24 }, (_, i) => ({ exerciseId: ex, exerciseOrder: i % 6, setNumber: (i % 4) + 1, weightKg: 40, reps: 8, warmup: false, performedAt: start.toISOString() }));
      store.db.sessions.push({ id: store.nextId(), name: 'Old ' + n, startedAt: start.toISOString(), finishedAt: end.toISOString(), caloriesBurned: 300, sets });
    }
    await store.save('sessions');
    assert.ok(biggestValue() < 2 * 1024 * 1024 * 0.5, `biggest value ${biggestValue()} chars`);
    await api('POST', '/workouts', workoutBody()); // an append after chunking
    await store.reload();
    assert.equal(store.db.sessions.length, 1101);
    // shrinking back to one piece removes the old pieces
    store.db.sessions = store.db.sessions.slice(-2);
    await store.save('sessions');
    assert.equal([...mem.keys()].filter((k) => k.includes('sessions#')).length, 0);
    await store.reload();
    assert.equal(store.db.sessions.length, 2);
  });
  await test('storage: values saved the old way (one entry) still load', async () => {
    await store.wipe();
    mem.set('fitforge.local.user', JSON.stringify({ name: 'Old format', stepGoal: 8000, trainingDaysPerWeek: 3, onboarded: true, createdAt: '2025-01-01' }));
    mem.set('fitforge.local.sessions', '[]');
    await store.reload();
    assert.equal(store.db.user.name, 'Old format');
  });
  await test('storage: wipe also removes the pieces', async () => {
    await store.wipe();
    assert.equal([...mem.keys()].filter((k) => k.startsWith('fitforge.local.')).length, 0);
  });

  /* ================= stress ================= */
  if (process.argv.includes('--stress')) {
    await freshUser();
    const exIds = S.searchExercises().filter((e) => !e.timed).slice(0, 40).map((e) => e.id);
    // 3 years of training: ~4 sessions a week, 24 sets each; 6 foods a day; daily weight and steps
    const DAYS = 3 * 365;
    for (let n = DAYS; n >= 0; n--) {
      const day = daysAgo(n);
      const ds = iso(day);
      if (n % 7 < 4) {
        const end = new Date(day); end.setHours(19, 0, 0, 0);
        const start = new Date(end.getTime() - 60 * 60000);
        const sets = [];
        for (let i = 0; i < 24; i++) sets.push({ exerciseId: exIds[(n + i) % exIds.length], exerciseOrder: i % 6, setNumber: (i % 4) + 1, weightKg: 20 + (i % 10) * 5, reps: 8, warmup: false, performedAt: start.toISOString() });
        store.db.sessions.push({ id: store.nextId(), name: 'Stress ' + n, startedAt: start.toISOString(), finishedAt: end.toISOString(), caloriesBurned: 300, sets });
      }
      for (let f = 0; f < 6; f++) {
        store.db.foods.push({ id: store.nextId(), date: ds, meal: ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'][f % 4], name: 'Food ' + f, calories: 350, proteinG: 20, carbsG: 40, fatG: 10, fiberG: 5, source: 'MANUAL', createdAt: day.toISOString() });
      }
      store.db.weights[ds] = 72 + Math.sin(n / 30);
      store.db.steps[ds] = { steps: 6000 + (n % 5) * 1000, source: 'DEVICE' };
      store.db.water[ds] = 1500 + (n % 4) * 250;
      if (n % 3 === 0) store.db.activities.push({ id: store.nextId(), date: ds, kind: 'walk-brisk', minutes: 30, kcal: 160, createdAt: day.toISOString() });
    }
    await store.save();
    const sizeKb = Math.round(store.exportJson().length / 1024);
    const time = async (label, fn, runs = 5) => {
      await fn();
      const t0 = process.hrtime.bigint();
      for (let i = 0; i < runs; i++) await fn();
      const ms = Number(process.hrtime.bigint() - t0) / 1e6 / runs;
      results.push([ms > 150 ? 'SLOW' : 'TIME', `${label}: ${ms.toFixed(1)} ms`]);
      return ms;
    };
    results.push(['INFO', `stress data: ${store.db.sessions.length} workouts, ${store.db.sessions.length * 24} sets, ${store.db.foods.length} foods, backup ${sizeKb} KB`]);
    await time('GET /dashboard (Today)', () => api('GET', '/dashboard'));
    await time('GET /game (quests)', () => api('GET', '/game'));
    await time('GET /workouts/stats (Progress)', () => api('GET', '/workouts/stats'));
    await time('GET /workouts?limit=30 (History)', () => api('GET', '/workouts?limit=30'));
    await time('GET /nutrition/day (Nutrition)', () => api('GET', `/nutrition/day?date=${iso()}`));
    await time('GET /nutrition/week', () => api('GET', '/nutrition/week'));
    await time('GET /nutrition/trend 30 days (Progress)', () => api('GET', `/nutrition/trend?from=${iso(daysAgo(29))}&to=${iso()}`));
    await time('GET /nutrition/trend 92 days (largest)', () => api('GET', `/nutrition/trend?from=${iso(daysAgo(91))}&to=${iso()}`));
    await time('POST /water (one glass)', () => api('POST', '/water', { ml: 250 }), 3);
    await time('POST /activities (log one)', () => api('POST', '/activities', { kind: 'yoga', minutes: 20 }), 3);
    await time('GET /recovery', () => api('GET', '/recovery'));
    await time('GET /exercises/:id/history', () => api('GET', `/exercises/${exIds[0]}/history`));
    await time('GET /exercises/:id/suggestion', () => api('GET', `/exercises/${exIds[0]}/suggestion?repsMin=8&repsMax=12`));
    await time('GET /nutrition/foods?q=dal (search)', () => api('GET', '/nutrition/foods?q=dal'));
    await time('POST /workouts (log one more)', () => api('POST', '/workouts', workoutBody(new Date(), 24, exIds[0])), 3);
    await time('save all to storage', () => store.save(), 3);
    await time('export backup', () => store.exportJson(), 3);
    const big = store.exportJson();
    const counts = [store.db.sessions.length, store.db.foods.length, store.db.activities.length, Object.keys(store.db.water).length];
    await time('import backup (every record checked)', () => store.importJson(big), 3);
    assert.deepEqual([store.db.sessions.length, store.db.foods.length, store.db.activities.length, Object.keys(store.db.water).length], counts, 'a real backup loses nothing');
  }

  for (const [s, n] of results) console.log(`${s.padEnd(4)}  ${n}`);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
