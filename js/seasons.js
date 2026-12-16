// Phase 3.7b: four Indian seasons (Ritus), cycled live with T or chosen in Settings (plus an Auto-Cycle toggle).
//   Vasanta (Spring): drifting pink / saffron petals, warm golden sunlight, vibrant tint.
//   Varsha (Monsoon): slanted 3D rain streaks, raindrop rings on ponds, rain ambience, emerald wet-mist, thunder + lightning.
//   Sharad (Autumn): spiralling amber / crimson leaves on wind gusts, warm amber light.
//   Hemanta (Winter Mist): low silver ground-fog banks, frost-mist motes, cool gold rays.
// Every particle layer lives in a local 55 m volume that follows the player (positions wrap around him), so it is always dense
// around Rama at almost zero GPU cost: instanced quads, one LineSegments for rain, a few sprites and one Points cloud.
import * as THREE from 'three';

export const RITUS = [
  { key: 'vasanta', name: 'Vasanta', sub: 'Spring' },
  { key: 'varsha', name: 'Varsha', sub: 'Monsoon' },
  { key: 'sharad', name: 'Sharad', sub: 'Autumn' },
  { key: 'hemanta', name: 'Hemanta', sub: 'Winter Mist' }
];
// atmosphere modifiers (applied after world.update every frame) and particle layer weights
const CFG = [
  { fog: 0xffe2d4, fogMix: 0.22, fogMul: 0.9, sun: 0xffd470, sunMix: 0.5, sunMul: 1.12, hemi: 0xd4ffc4, hemiMix: 0.25, hemiMul: 1.06, petal: 1, rain: 0, leaf: 0, mist: 0 },
  { fog: 0x4f8a78, fogMix: 0.6, fogMul: 1.9, sun: 0x9ab8b0, sunMix: 0.6, sunMul: 0.68, hemi: 0x3a7a68, hemiMix: 0.45, hemiMul: 0.85, petal: 0, rain: 1, leaf: 0, mist: 0 },
  { fog: 0xe8b070, fogMix: 0.42, fogMul: 1.15, sun: 0xffb050, sunMix: 0.6, sunMul: 1.05, hemi: 0xffd090, hemiMix: 0.35, hemiMul: 1.0, petal: 0, rain: 0, leaf: 1, mist: 0 },
  { fog: 0xd6e2ee, fogMix: 0.65, fogMul: 1.8, sun: 0xfff0c0, sunMix: 0.45, sunMul: 0.95, hemi: 0xbcd0e8, hemiMix: 0.4, hemiMul: 1.0, petal: 0, rain: 0, leaf: 0, mist: 1 }
];
const NUM = ['fogMix', 'fogMul', 'sunMix', 'sunMul', 'hemiMix', 'hemiMul', 'petal', 'rain', 'leaf', 'mist'], COL = ['fog', 'sun', 'hemi'];
const H = 27.5, rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (v, c) => { const d = v - c; return d > H ? v - 2 * H : d < -H ? v + 2 * H : v; };

function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createSeasons(scene, world, audio, onChange) {
  const D = new THREE.Object3D(), tmp = new THREE.Color();
  const cur = {}; NUM.forEach(k => { cur[k] = CFG[0][k]; }); COL.forEach(k => { cur[k] = new THREE.Color(CFG[0][k]); });
  const S = { index: 0, auto: false, autoT: 70, thunderT: 14 };

  // ---------- falling quads (petals / leaves) ----------
  function quadLayer(n, w, h, colors) {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 1, depthWrite: false }), n);
    m.frustumCulled = false; m.visible = false;
    const st = Array.from({ length: n }, (_, i) => { m.setColorAt(i, tmp.setHex(colors[i % colors.length])); return { x: 0, y: 0, z: 0, ph: Math.random() * 6.28, fall: rnd(0.5, 1.4), sp: rnd(0.6, 1.6) }; });
    scene.add(m); return { m, st, init: false };
  }
  const petals = quadLayer(360, 0.13, 0.09, [0xff8fb0, 0xffb3c8, 0xff9a3c, 0xffc060, 0xfff0e8, 0xe83a5a]);
  const leaves = quadLayer(380, 0.19, 0.14, [0xe08a20, 0xc83a18, 0xf0b030, 0x9a4a18, 0xd86a20, 0xb82a20]);
  function stepQuads(L, dt, t, pp, alpha, kind) {
    L.m.visible = alpha > 0.01; if (!L.m.visible) return; L.m.material.opacity = Math.min(1, alpha);
    const gust = 1.2 + 1.1 * Math.sin(t * 0.35) * Math.sin(t * 0.13 + 1);
    for (let i = 0; i < L.st.length; i++) {
      const p = L.st[i];
      if (!L.init) { p.x = pp.x + rnd(-H, H); p.z = pp.z + rnd(-H, H); p.y = pp.y + rnd(-3, 14); }
      if (kind === 'petal') { p.x += (0.5 + Math.sin(t * 0.9 + p.ph) * 0.7) * dt; p.z += Math.cos(t * 0.7 + p.ph) * 0.5 * dt; p.y -= p.fall * 0.7 * dt; }
      else { p.x += (gust * p.sp + Math.cos(t * 1.6 + p.ph) * 1.1) * dt; p.z += (Math.sin(t * 1.6 + p.ph) * 1.1 + gust * 0.25) * dt; p.y -= p.fall * 0.9 * dt; }
      p.x = wrap(p.x, pp.x); p.z = wrap(p.z, pp.z);
      if (p.y < pp.y - 3) p.y += 17; else if (p.y > pp.y + 14) p.y -= 17;
      D.position.set(p.x, p.y, p.z); D.rotation.set(t * 2.1 * p.sp + p.ph, t * 1.5 + p.ph * 2, t * 1.1 * p.sp); D.scale.setScalar(1); D.updateMatrix(); L.m.setMatrixAt(i, D.matrix);
    }
    L.init = true; L.m.instanceMatrix.needsUpdate = true;
  }

  // ---------- rain: 1100 slanted streaks that follow the player ----------
  const NRAIN = 1100, rp = new Float32Array(NRAIN * 6), rs = Array.from({ length: NRAIN }, () => ({ x: 0, y: 0, z: 0 }));
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xc4d6e2, transparent: true, opacity: 0.4, depthWrite: false });
  const rain = new THREE.LineSegments(rg, rainMat); rain.frustumCulled = false; rain.visible = false; scene.add(rain); let rainInit = false;
  const RV = [3.6, -26, 1.4];
  // raindrop rings on ponds and pools
  const ringGeo = new THREE.RingGeometry(0.82, 1, 20).rotateX(-Math.PI / 2), rings = [], NRING = 26; let ringAcc = 0;
  for (let i = 0; i < NRING; i++) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xdff0ff, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; scene.add(m); rings.push({ m, life: 1 }); }
  function stepRain(dt, pp, alpha) {
    rain.visible = alpha > 0.01; rainMat.opacity = 0.4 * alpha;
    if (rain.visible) {
      for (let i = 0; i < NRAIN; i++) {
        const p = rs[i];
        if (!rainInit) { p.x = pp.x + rnd(-H, H); p.z = pp.z + rnd(-H, H); p.y = pp.y + rnd(-3, 22); }
        p.x += RV[0] * dt; p.y += RV[1] * dt; p.z += RV[2] * dt; p.x = wrap(p.x, pp.x); p.z = wrap(p.z, pp.z);
        if (p.y < pp.y - 3) p.y += 25;
        const j = i * 6; rp[j] = p.x; rp[j + 1] = p.y; rp[j + 2] = p.z; rp[j + 3] = p.x - RV[0] * 0.032; rp[j + 4] = p.y - RV[1] * 0.032; rp[j + 5] = p.z - RV[2] * 0.032;
      }
      rainInit = true; rg.attributes.position.needsUpdate = true;
    }
    const bodies = world.water || [];
    if (alpha > 0.05 && bodies.length) {
      ringAcc += dt * 18 * alpha;
      while (ringAcc >= 1) {
        ringAcc -= 1; const b = bodies[(Math.random() * bodies.length) | 0];
        if (Math.hypot(b.x - pp.x, b.z - pp.z) > b.r + 80) continue;
        const r = rings.find(q => q.life >= 1); if (!r) break; const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * b.r * 0.92;
        r.m.position.set(b.x + Math.cos(a) * d, b.y + 0.04, b.z + Math.sin(a) * d); r.life = 0; r.m.visible = true;
      }
    }
    for (const r of rings) { if (r.life >= 1) { r.m.visible = false; continue; } r.life = Math.min(1, r.life + dt / 0.7); r.m.scale.setScalar(0.12 + 0.8 * r.life); r.m.material.opacity = 0.55 * (1 - r.life) * Math.min(1, alpha * 2); }
  }

  // ---------- Hemanta: silver ground-fog banks + frost-mist motes ----------
  const bankMat = new THREE.SpriteMaterial({ map: softTex(), color: 0xdce8f2, transparent: true, opacity: 0, depthWrite: false }), banks = [];
  for (let i = 0; i < 22; i++) { const s = new THREE.Sprite(bankMat); s.scale.set(rnd(16, 26), rnd(5, 8), 1); s.visible = false; scene.add(s); banks.push({ s, x: 0, z: 0, ph: rnd(0, 6), y: rnd(0.6, 2.2) }); }
  const NM = 240, mpos = new Float32Array(NM * 3), ms = Array.from({ length: NM }, () => ({ x: 0, y: 0, z: 0, ph: Math.random() * 6 }));
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mpos, 3));
  const moteMat = new THREE.PointsMaterial({ size: 0.2, color: 0xeaf4ff, map: softTex(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const motes = new THREE.Points(mg, moteMat); motes.frustumCulled = false; motes.visible = false; scene.add(motes); let mistInit = false;
  function stepMist(dt, t, pp, alpha) {
    const on = alpha > 0.01; motes.visible = on; banks.forEach(b => { b.s.visible = on; }); if (!on) return;
    bankMat.opacity = 0.2 * alpha; moteMat.opacity = 0.6 * alpha;
    for (const b of banks) {
      if (!mistInit) { b.x = pp.x + rnd(-H * 1.6, H * 1.6); b.z = pp.z + rnd(-H * 1.6, H * 1.6); }
      b.x += (0.7 + Math.sin(t * 0.2 + b.ph) * 0.3) * dt; b.z += 0.25 * dt;
      const d = b.x - pp.x, e = b.z - pp.z, L = H * 1.7; if (d > L) b.x -= 2 * L; else if (d < -L) b.x += 2 * L; if (e > L) b.z -= 2 * L; else if (e < -L) b.z += 2 * L;
      b.s.position.set(b.x, world.groundY(b.x, b.z) + b.y + Math.sin(t * 0.4 + b.ph) * 0.2, b.z);
    }
    for (let i = 0; i < NM; i++) {
      const p = ms[i]; if (!mistInit) { p.x = pp.x + rnd(-H, H); p.z = pp.z + rnd(-H, H); p.y = pp.y + rnd(-1, 5); }
      p.x = wrap(p.x + (0.4 + Math.sin(t * 0.5 + p.ph) * 0.3) * dt, pp.x); p.z = wrap(p.z + Math.cos(t * 0.4 + p.ph) * 0.2 * dt, pp.z); p.y += Math.sin(t * 0.8 + p.ph) * 0.1 * dt; if (p.y < pp.y - 1) p.y += 6; else if (p.y > pp.y + 5) p.y -= 6;
      mpos[i * 3] = p.x; mpos[i * 3 + 1] = p.y; mpos[i * 3 + 2] = p.z;
    }
    mistInit = true; mg.attributes.position.needsUpdate = true;
  }

  // ---------- public API ----------
  S.set = (i, quiet) => { S.index = ((i % 4) + 4) % 4; S.autoT = 70; if (!quiet && onChange) onChange(RITUS[S.index]); };
  S.next = () => S.set(S.index + 1);
  S.name = () => RITUS[S.index].name + ' (' + RITUS[S.index].sub + ')';
  // dt, t, pp = player position. Call AFTER world.update so the atmosphere modifiers are applied on top of the Act's preset.
  S.update = (dt, t, pp) => {
    if (S.auto) { S.autoT -= dt; if (S.autoT <= 0) S.next(); }
    const cfg = CFG[S.index], k = 1 - Math.exp(-dt / 1.4);
    NUM.forEach(n => { cur[n] += (cfg[n] - cur[n]) * k; }); COL.forEach(n => { cur[n].lerp(tmp.setHex(cfg[n]), k); });
    stepQuads(petals, dt, t, pp, cur.petal, 'petal'); stepQuads(leaves, dt, t, pp, cur.leaf, 'leaf'); stepRain(dt, pp, cur.rain); stepMist(dt, t, pp, cur.mist);
    audio.setRain(Math.round(cur.rain * 20) / 20 * 0.7);
    if (S.index === 1) { S.thunderT -= dt; if (S.thunderT <= 0) { S.thunderT = rnd(11, 26); world.flash = 1; setTimeout(() => audio.thunder(), rnd(400, 1300)); } }   // distant thunder + lightning flash
    scene.fog.color.lerp(cur.fog, cur.fogMix); scene.fog.density *= cur.fogMul;
    world.sun.color.lerp(cur.sun, cur.sunMix); world.sun.intensity *= cur.sunMul;
    world.hemi.color.lerp(cur.hemi, cur.hemiMix); world.hemi.intensity *= cur.hemiMul;
  };
  return S;
}
