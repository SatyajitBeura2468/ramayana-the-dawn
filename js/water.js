// Phase 3.5 water: animated wave/fresnel/foam shader, pebble banks, wet rocks, interactive splash (rings + droplets + sound),
// koi, 3-curtain Thunder Falls with churning foam + mist, sunlit rainbow.
import * as THREE from 'three';
import { A } from './assets.js';
import { pbr, rep, Pts, guardMeshes, rockGeo, stripTex, merge } from './gfx.js';
import { SKY } from './skyfx.js';
import { audio } from './audio.js';

const WVS = [
  'uniform float uTime; uniform float uAmp; varying vec3 vWorld; varying vec2 vLocal;',
  '#include <fog_pars_vertex>',
  'void main(){',
  '  vec3 p = position;',
  '  float w = sin(p.x * 0.8 + uTime * 1.3) * cos(p.z * 0.7 - uTime * 1.1) + 0.5 * sin((p.x + p.z) * 1.6 + uTime * 2.0);',
  '  p.y += w * uAmp; vLocal = position.xz;',
  '  vec4 wp = modelMatrix * vec4(p, 1.0); vWorld = wp.xyz;',
  '  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;',
  '  #include <fog_vertex>',
  '}'
].join('\n');
const WFS = [
  'uniform sampler2D uNormal; uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uOp; uniform float uR; uniform float uFoamW;',
  'varying vec3 vWorld; varying vec2 vLocal;',
  '#include <fog_pars_fragment>',
  'void main(){',
  '  vec2 w = vWorld.xz;',
  '  vec3 n1 = texture2D(uNormal, w * 0.09 + vec2(uTime * 0.03, uTime * 0.012)).xyz * 2.0 - 1.0;',
  '  vec3 n2 = texture2D(uNormal, w * 0.15 + vec2(-uTime * 0.022, -uTime * 0.034)).xyz * 2.0 - 1.0;',
  '  vec3 N = normalize(vec3((n1.x + n2.x) * 0.55, 1.0, (n1.y + n2.y) * 0.55));',
  '  vec3 V = normalize(cameraPosition - vWorld);',
  '  float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.0);',
  '  vec3 R = reflect(-V, N);',
  '  vec3 sky = mix(uHor, uTop, pow(clamp(R.y, 0.0, 1.0), 0.5));',
  '  float d = length(vLocal) / uR;',
  '  vec3 base = mix(uDeep, uShallow, smoothstep(0.25, 1.0, d));',
  '  vec3 L = normalize(uSunDir); float rl = max(dot(R, L), 0.0);',
  '  float sp = pow(rl, 220.0) * 3.0 + pow(rl, 18.0) * 0.18;',
  '  vec3 col = mix(base, sky, clamp(fres * 1.1, 0.0, 1.0)) + uSunCol * sp;',
  '  float ang = atan(vLocal.y, vLocal.x);',
  '  float edge = d + n1.x * 0.02 + sin(uTime * 1.3 + ang * 9.0) * 0.008;',
  '  float foam = smoothstep(1.0 - uFoamW, 1.0 - uFoamW * 0.3, edge) * (0.75 + 0.25 * sin(uTime * 2.0 + ang * 14.0));',
  '  col = mix(col, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.8);',
  '  float fade = 1.0 - smoothstep(0.985, 1.0, d);',
  '  gl_FragColor = vec4(col, clamp(uOp + fres * 0.15 + foam * 0.4, 0.0, 1.0) * fade);',
  '  #include <tonemapping_fragment>',
  '  #include <encodings_fragment>',
  '  #include <fog_fragment>',
  '}'
].join('\n');

const FOV = 'varying vec2 vL; void main(){ vL = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FOF = [
  'uniform float uTime; uniform float uIn; uniform float uOut; uniform float uDir; varying vec2 vL;',
  'float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float ns(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }',
  'void main(){',
  '  float r = length(vL); float ang = atan(vL.y, vL.x);',
  '  float band = smoothstep(uIn, uIn + 1.2, r) * (1.0 - smoothstep(uOut - 2.0, uOut, r));',
  '  vec2 q = vec2(ang * 2.0 + uTime * 0.6 * uDir, r * 0.9 - uTime * 1.1);',
  '  float n = ns(q * 2.0) * 0.6 + ns(q * 5.0 + uTime) * 0.4;',
  '  gl_FragColor = vec4(0.95, 0.98, 1.0, band * smoothstep(0.38, 0.75, n) * 0.85);',
  '}'
].join('\n');

const RBV = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const RBF = [
  'uniform float uA; uniform float uR0; uniform float uR1; varying vec2 vP;',
  'vec3 hsv(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }',
  'void main(){',
  '  float r = length(vP); float t = (r - uR0) / (uR1 - uR0); float ang = atan(vP.y, vP.x);',
  '  float a = smoothstep(0.0, 0.18, t) * (1.0 - smoothstep(0.82, 1.0, t)) * pow(max(sin(ang), 0.0), 0.5);',
  '  gl_FragColor = vec4(hsv((1.0 - t) * 0.78), a * uA * 0.34);',
  '}'
].join('\n');

export function buildWater(scene, W, rng) {
  W.water = [];
  const bodies = W.water;

  function makeWater(cx, cz, y, R, o) {
    const uniforms = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
    Object.assign(uniforms, {
      uTime: { value: 0 }, uNormal: { value: A.tex.water }, uDeep: { value: new THREE.Color(o.deep) }, uShallow: { value: new THREE.Color(o.shallow) },
      uTop: { value: SKY.top }, uHor: { value: SKY.hor }, uSunDir: { value: SKY.sunDir }, uSunCol: { value: SKY.sunCol },
      uOp: { value: o.op }, uR: { value: R }, uAmp: { value: o.amp }, uFoamW: { value: o.foam }
    });
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: WVS, fragmentShader: WFS, fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const geo = new THREE.RingGeometry(0.02, R, 56, 14); geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(cx, y, cz); scene.add(mesh);
    guardMeshes([mesh], () => new THREE.MeshStandardMaterial({ color: o.deep, normalMap: rep('water', 6, 6), roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), 'water');
    const b = { x: cx, z: cz, y, r: R, mesh }; bodies.push(b); return b;
  }
  // Pebble bank (lathe, raised lip so the pond sits in a bowl) + wet rocks
  function shore(b) {
    const R = b.r, y = b.y;
    const pts = [[0.9, y - 0.02], [0.99, y + 0.06], [1.07, y + 0.05], [1.22, y * 0.4], [1.42, 0.004]].map(p => new THREE.Vector2(R * p[0], p[1]));
    const m = pbr('pebble', Math.round(Math.PI * 2 * R / 3.2), Math.max(2, Math.round(R * 0.52 / 3.2)), { roughness: 0.55, side: THREE.DoubleSide, color: 0xdad2c0, polygonOffset: true, polygonOffsetFactor: -2 });
    const bank = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), m); bank.position.set(b.x, 0, b.z); bank.receiveShadow = true; scene.add(bank);
    const n = Math.round(R * 1.1), rocks = new THREE.InstancedMesh(rockGeo(3), pbr('rock', 1, 1, { color: 0x7a8278, roughness: 0.3 }), n), D = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.283, r = R * (0.98 + rng() * 0.27), s = 0.35 + rng() * 0.7;
      D.position.set(b.x + Math.cos(a) * r, y * 0.4, b.z + Math.sin(a) * r); D.scale.set(s * 1.2, s * 0.7, s); D.rotation.set(0, rng() * 6.28, 0); D.updateMatrix(); rocks.setMatrixAt(i, D.matrix);
    }
    rocks.castShadow = rocks.receiveShadow = true; scene.add(rocks);
  }

  // ---- Whispering Lotus Pond (106,-16) r13 and Thunder Falls pool (-12,-232) r24 + plunge pool at the fall base ----
  const pond = makeWater(106, -16, 0.2, 13, { deep: 0x1d7a76, shallow: 0x5fbfae, op: 0.62, amp: 0.035, foam: 0.1 });
  const pool = makeWater(-12, -232, 0.12, 24, { deep: 0x1c5f92, shallow: 0x4a9cc0, op: 0.8, amp: 0.05, foam: 0.07 });
  const plunge = makeWater(-34, -246.5, 0.13, 8, { deep: 0x2a74a8, shallow: 0x7ac0dc, op: 0.85, amp: 0.07, foam: 0.16 });
  shore(pond); shore(pool); shore(plunge);

  // ---- Splash system: ripple rings + droplets + sound ----
  const rings = [], RG = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  for (let i = 0; i < 30; i++) {
    const m = new THREE.Mesh(RG, new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.visible = false; scene.add(m); rings.push({ m, t: 0, d: 1.3, delay: 0, R: 1, on: false });
  }
  let rc = 0;
  const spawnRing = (x, y, z, R, delay) => { const r = rings[rc++ % rings.length]; r.m.position.set(x, y, z); r.t = 0; r.d = 1.1 + R * 0.25; r.delay = delay; r.R = R; r.on = true; };
  const DN = 180, DP = new Pts(scene, DN, { additive: true }), dv = new Float32Array(DN * 3), dl = new Float32Array(DN), dby = new Float32Array(DN); let dc = 0, sndT = 0;
  // The stone causeway over the Thunder Falls pool is dry: no water (and so no splash) under Rama's feet or arrows while on it.
  W.inWater = (x, z) => { if (W.onBridge && W.onBridge(x, z)) return null; for (const b of bodies) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < b.r * b.r) return b; } return null; };
  W.splash = (x, z, s = 1) => {
    const b = W.inWater(x, z); if (!b) return false;
    const nr = s < 0.45 ? 1 : s < 1.2 ? 2 : 3;
    for (let k = 0; k < nr; k++) spawnRing(x, b.y + 0.05, z, 1 + 1.5 * s + k * 0.5, k * 0.13);
    const nd = Math.min(46, Math.round(8 + 18 * s));
    for (let k = 0; k < nd; k++) {
      const i = dc++ % DN, a = Math.random() * 6.283, v = (0.4 + Math.random()) * (0.8 + s * 1.2);
      DP.pos[i * 3] = x; DP.pos[i * 3 + 1] = b.y + 0.05; DP.pos[i * 3 + 2] = z;
      dv[i * 3] = Math.cos(a) * v; dv[i * 3 + 1] = (2.2 + Math.random() * 2.6) * (0.6 + s * 0.45); dv[i * 3 + 2] = Math.sin(a) * v;
      dl[i] = 0.7 + Math.random() * 0.5; dby[i] = b.y; DP.col[i * 3] = 0.9; DP.col[i * 3 + 1] = 0.96; DP.col[i * 3 + 2] = 1; DP.size[i] = 0.08 + Math.random() * 0.06;
    }
    const now = performance.now();
    if (s > 0.25 && now - sndT > 140) {
      sndT = now; const v = Math.min(0.26, 0.05 + 0.09 * s);
      audio.noise(0.3 + 0.12 * s, v, 1800, 'bandpass', 500); audio.noise(0.12, v * 0.6, 4500, 'highpass'); audio.tone(380 + Math.random() * 120, 0.12, 'sine', v * 0.35, 140);
    }
    return true;
  };
  W.anim.push(dt => {
    for (const r of rings) {
      if (!r.on) continue;
      r.t += dt; const k = (r.t - r.delay) / r.d;
      if (k < 0) { r.m.visible = false; continue; }
      if (k >= 1) { r.on = false; r.m.visible = false; continue; }
      r.m.visible = true; r.m.scale.setScalar(0.3 + r.R * k); r.m.material.opacity = 0.55 * Math.pow(1 - k, 1.3);
    }
    for (let i = 0; i < DN; i++) {
      if (dl[i] > 0) {
        dl[i] -= dt; dv[i * 3 + 1] -= 9.5 * dt;
        DP.pos[i * 3] += dv[i * 3] * dt; DP.pos[i * 3 + 1] += dv[i * 3 + 1] * dt; DP.pos[i * 3 + 2] += dv[i * 3 + 2] * dt;
        if (DP.pos[i * 3 + 1] < dby[i]) dl[i] = 0;
        DP.alpha[i] = Math.min(1, dl[i] * 3) * 0.9;
      } else DP.hide(i);
    }
    DP.flush();
  });

  // ---- Rama walking / landing in water ----
  let inW = false, stepT = 0;
  W.waterStep = (dt, pos, speed, landed) => {
    const b = W.inWater(pos.x, pos.z);
    if (b && !inW) W.splash(pos.x, pos.z, 1.1);
    inW = !!b;
    if (!b) return;
    if (landed) W.splash(pos.x, pos.z, 1.4);
    else if (speed > 0.5 && pos.y < 0.4) { stepT -= dt; if (stepT <= 0) { stepT = speed > 7.5 ? 0.22 : 0.38; W.splash(pos.x, pos.z, speed > 7.5 ? 0.55 : 0.3); } }
  };

  // ---- 10 koi under the lotus pond ----
  const body = new THREE.SphereGeometry(0.5, 8, 6).scale(0.34, 0.3, 1), tail = new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(-Math.PI / 2).scale(0.25, 1, 1).translate(0, 0, -0.62);
  const koi = new THREE.InstancedMesh(merge([body, tail]), new THREE.MeshStandardMaterial({ roughness: 0.45, emissive: 0x2a1000 }), 10), KD = new THREE.Object3D(), kc = [0xff7a1a, 0xf4f0e6, 0xff9a3a, 0xffffff, 0xff6a10];
  const kp = [];
  for (let i = 0; i < 10; i++) { koi.setColorAt(i, new THREE.Color(kc[i % 5])); kp.push({ ph: rng() * 6.28, sp: 0.18 + rng() * 0.16, s: 0.38 + rng() * 0.2 }); }
  scene.add(koi);
  const koiPos = (f, a) => { const R1 = 5.5 + 3 * Math.sin(f.ph * 3 + a * 0.2); return [pond.x - 4 + R1 * Math.cos(a) + 1.6 * Math.cos(3.1 * a + f.ph), pond.z + 4 + R1 * Math.sin(a) + 1.6 * Math.sin(2.3 * a)]; };
  W.anim.push((dt, t) => {
    for (let i = 0; i < 10; i++) {
      const f = kp[i], a = t * f.sp + f.ph, p = koiPos(f, a), q = koiPos(f, a + 0.03);
      KD.position.set(p[0] + 4, 0.09 + 0.015 * Math.sin(t * 2 + f.ph), p[1] - 4); KD.rotation.set(0, Math.atan2(q[0] - p[0], q[1] - p[1]), Math.sin(t * 5 + f.ph) * 0.12); KD.scale.setScalar(f.s); KD.updateMatrix(); koi.setMatrixAt(i, KD.matrix);
    }
    koi.instanceMatrix.needsUpdate = true;
  });

  // ---- Water uniforms ----
  W.anim.push((dt, t) => { for (const b of bodies) { const u = b.mesh.material.uniforms; if (u && u.uTime) u.uTime.value = t; } });

  // ---- Thunder Falls: 3 curtains, churning foam, mist, rainbow ----
  const FX = -34, FZ = -250;
  const cur = [[11, 0, 1.1, 0xcfeaff, 0.8, 1, 1], [9, 0.8, 1.7, 0xe6f6ff, 0.55, 1.6, 1.3], [7, 1.6, 2.4, 0xffffff, 0.4, 2.4, 1.6]].map(c => {
    const tx = stripTex(); tx.repeat.set(c[5], c[6]);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(c[0], 46), new THREE.MeshBasicMaterial({ map: tx, color: c[3], transparent: true, opacity: c[4], depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.position.set(FX, 23, FZ + c[1]); scene.add(m); return { m, tx, sp: c[2] };
  });
  W.anim.push((dt, t) => cur.forEach((c, i) => { c.tx.offset.y -= dt * c.sp; c.m.position.x = FX + Math.sin(t * 0.7 + i * 2) * 0.12; }));
  const foams = [[1.5, 7.5, 1], [3, 10.5, -1]].map((f, i) => {
    const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uIn: { value: f[0] }, uOut: { value: f[1] }, uDir: { value: f[2] } }, vertexShader: FOV, fragmentShader: FOF, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 });
    const g = new THREE.RingGeometry(0.1, f[1], 48, 4); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.position.set(FX, 0.19 + i * 0.01, FZ + 2); scene.add(m);
    guardMeshes([m], () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }), 'foam' + i);
    return mat;
  });
  W.anim.push((dt, t) => foams.forEach(m => { if (m.uniforms) m.uniforms.uTime.value = t; }));
  const MN = 30, MP = new Pts(scene, MN, { additive: false }), ml = new Float32Array(MN), mm = new Float32Array(MN), mx = new Float32Array(MN), mz = new Float32Array(MN);
  const mspawn = i => { const a = Math.random() * 6.283, r = 2 + Math.random() * 7; mx[i] = FX + Math.cos(a) * r; mz[i] = FZ + 2 + Math.sin(a) * r; mm[i] = ml[i] = 4 + Math.random() * 3; MP.col[i * 3] = 0.92; MP.col[i * 3 + 1] = 0.97; MP.col[i * 3 + 2] = 1; };
  for (let i = 0; i < MN; i++) { mspawn(i); ml[i] = Math.random() * mm[i]; }
  W.anim.push(dt => {
    for (let i = 0; i < MN; i++) {
      ml[i] -= dt; if (ml[i] <= 0) mspawn(i);
      const k = 1 - ml[i] / mm[i], j = i * 3;
      MP.pos[j] = mx[i] + k * 3; MP.pos[j + 1] = 0.4 + k * 9; MP.pos[j + 2] = mz[i] + k * 1.5;
      MP.size[i] = 3 + k * 7; MP.alpha[i] = 0.3 * Math.sin(Math.PI * k);
    }
    MP.flush();
  });
  const rbU = { uA: { value: 0 }, uR0: { value: 24 }, uR1: { value: 28 } };
  const rb = new THREE.Mesh(new THREE.RingGeometry(24, 28, 72, 1, 0, Math.PI), new THREE.ShaderMaterial({ uniforms: rbU, vertexShader: RBV, fragmentShader: RBF, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  rb.position.set(-22, 0.5, -226); rb.frustumCulled = false; scene.add(rb);
  guardMeshes([rb], () => new THREE.MeshBasicMaterial({ visible: false }), 'rainbow');
  W.anim.push(dt => { const on = W.an === 'dawn' || W.an === 'mist' || W.an === 'newdawn'; rbU.uA.value += ((on ? 1 : 0) - rbU.uA.value) * Math.min(1, dt * 0.8); rb.visible = rbU.uA.value > 0.01; });
  return { pond, pool, plunge };
}
