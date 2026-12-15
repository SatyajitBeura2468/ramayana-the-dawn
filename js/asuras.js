// Phase 3.7a: every asura type gets its own silhouette, bone-parented weapons and ornaments, and a persistent animated elemental
// aura + ground/particle effect. Geometries and most materials are cached and shared between enemies of every type, so the cost
// of a crowd stays tiny (a handful of draw calls per asura, no PointLights).
import * as THREE from 'three';

const geos = {}, mats = {};
const GE = (k, f) => geos[k] || (geos[k] = f());
const MA = (k, f) => mats[k] || (mats[k] = f());
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (c, o) => MA('s' + c + (o ? JSON.stringify(o) : ''), () => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6 }, o || {})));
const add = (c, op = 0.8) => MA('a' + c + '_' + op, () => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- shared particle emitter: a Points cloud per asura, positions animated in the asura's local space ----------
function ptsMat(K, color, size, additive, op) {
  return MA('p' + color + '_' + size + '_' + additive + '_' + op, () => new THREE.PointsMaterial({ size, color, map: K.A.glow || null, transparent: true, opacity: op, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
}
// o: n, color, size, additive, op, h (travel height), y0, rise (cycles per sec * h), r (radius), anchors [[x, z, y0?]], orbit (rad/s), vortex
function emitter(K, o) {
  const n = o.n, pa = new Float32Array(n * 3), ph = Float32Array.from({ length: n }, (_, i) => (i * 0.6180339) % 1), an = o.anchors || [[0, 0]], h = o.h || 1;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  const pts = new THREE.Points(geo, ptsMat(K, o.color, o.size, o.additive !== false, o.op || 0.8)); pts.frustumCulled = false; K.g.add(pts);
  K.fx.push((dt, t) => {
    for (let i = 0; i < n; i++) {
      const u = (ph[i] + t * (o.rise || 0.5) / h) % 1, a = (o.orbit ? t * o.orbit : 0) + i * 2.399 + (o.vortex ? u * 7 : 0), q = an[i % an.length];
      const rad = (o.r || 0) * (o.vortex ? 1 - u * 0.75 : o.orbit ? 1 : 0.25 + 0.75 * ((i % 5) / 5));
      pa[i * 3] = q[0] + Math.cos(a) * rad; pa[i * 3 + 1] = (q[2] !== undefined ? q[2] : (o.y0 || 0)) + u * h + (o.orbit ? Math.sin(t * 1.7 + i) * 0.2 : 0); pa[i * 3 + 2] = q[1] + Math.sin(a) * rad;
    }
    geo.attributes.position.needsUpdate = true;
  });
}
// flat glowing ring / disc on the ground under the feet (per-asura material so opacity can flicker)
function groundRing(K, r0, r1, color, op, spin) {
  const m = new THREE.Mesh(GE('ring' + r0 + '_' + r1, () => new THREE.RingGeometry(r0, r1, 32).rotateX(-Math.PI / 2)), add(color, op).clone()); m.position.y = 0.05; K.g.add(m);
  K.fx.push((dt, t) => { m.rotation.y += dt * (spin || 0); m.material.opacity = op * (0.75 + 0.25 * Math.sin(t * 9 + r1)); });
  return m;
}
let _rune = null;
const runeTex = () => {
  if (_rune) return _rune;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineCap = 'round'; x.translate(128, 128);
  x.beginPath(); x.arc(0, 0, 120, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 90, 0, 7); x.stroke();
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 2) / 6 * 6.283; x.beginPath(); x.moveTo(Math.cos(a) * 90, Math.sin(a) * 90); x.lineTo(Math.cos(b) * 90, Math.sin(b) * 90); x.stroke(); }
  for (let i = 0; i < 12; i++) { x.save(); x.rotate(i / 12 * 6.283); x.translate(0, -105); x.beginPath(); x.moveTo(0, -9); x.lineTo(((i * 7) % 5 - 2) * 3, 0); x.lineTo(0, 9); x.stroke(); x.restore(); }
  return (_rune = new THREE.CanvasTexture(c));
};

// ---------- gear builders (all return a group whose origin is the grip / mount point) ----------
function blade(o) {   // curved talwar / dagger: blade along +Y bending toward +Z
  const w = new THREE.Group(), inner = new THREE.Group(); inner.position.y = -0.04; w.add(inner);
  const geo = GE('blade' + o.len + '_' + o.curve, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(0, 0.14, 0), V3(0, 0.14 + o.len * 0.35, o.curve * 0.1), V3(0, 0.14 + o.len * 0.7, o.curve * 0.45), V3(0, 0.14 + o.len, o.curve)]), 12, o.w || 0.045, 4));
  const bm = new THREE.MeshStandardMaterial({ color: o.color, emissive: o.emissive, emissiveIntensity: o.glow, metalness: 0.7, roughness: 0.25 });
  const bl = mesh(geo, bm); bl.scale.x = 0.35; inner.add(bl);
  inner.add(mesh(GE('hilt', () => new THREE.CylinderGeometry(0.025, 0.03, 0.26, 6)), std(0x3a2418)), mesh(GE('guard', () => new THREE.BoxGeometry(0.17, 0.03, 0.05)), std(0xc8a040, { metalness: 0.8 }), 0, 0.14, 0));
  w.userData.heat = k => { bm.emissiveIntensity = o.glow + k * 1.3; };
  return w;
}
function gada(K, o) {   // spiked mace; optional flames
  const w = new THREE.Group(), inner = new THREE.Group(), hm = new THREE.MeshStandardMaterial({ color: o.color, roughness: 0.4, metalness: 0.7, emissive: o.emissive || 0, emissiveIntensity: o.eIn || 0.25 });
  inner.position.y = -0.25; w.add(inner);
  inner.add(mesh(GE('gada_h' + o.len, () => new THREE.CylinderGeometry(0.04 * o.len, 0.05 * o.len, o.len, 6)), std(o.wood || 0x6a4a2a, { roughness: 1 }), 0, o.len / 2, 0));
  inner.add(mesh(GE('gada_s' + o.hr, () => new THREE.SphereGeometry(o.hr, 10, 8)), hm, 0, o.len, 0));
  const cone = GE('gada_c' + o.hr, () => new THREE.ConeGeometry(o.hr * 0.2, o.hr * 0.65, 5)), ns = o.spikes || 6;
  for (let i = 0; i < ns; i++) { const a = i / ns * 6.283, sp = mesh(cone, hm, Math.cos(a) * o.hr, o.len, Math.sin(a) * o.hr); sp.rotation.z = -Math.cos(a) * 1.4; sp.rotation.x = Math.sin(a) * 1.4; inner.add(sp); }
  if (o.flame) for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(GE('gada_f' + o.hr + i, () => new THREE.ConeGeometry(o.hr * (1 - i * 0.25), o.hr * 2.2, 8)), add([0xff3a10, 0xff8a20, 0xffe060][i], 0.8)); f.position.y = o.len + o.hr * 1.3; inner.add(f);
    K.fx.push((dt, t) => { f.scale.set(1 + Math.sin(t * 11 + i) * 0.1, 1 + Math.sin(t * 15 + i * 2) * 0.2, 1); });
  }
  w.userData.heat = k => { hm.emissive.setHex(o.glowHex || 0xff3010); hm.emissiveIntensity = (o.eIn || 0.25) + k * 0.9; };
  return w;
}
function hammer(o) {   // massive stone war-hammer
  const w = new THREE.Group(), inner = new THREE.Group(); inner.position.y = -0.3; w.add(inner);
  const hm = new THREE.MeshStandardMaterial({ color: o.color, roughness: 0.9, metalness: 0.1, emissive: 0, emissiveIntensity: 0.3 });
  inner.add(mesh(GE('ham_h', () => new THREE.CylinderGeometry(0.07, 0.09, 1.7, 6)), std(0x4a3a2a, { roughness: 1 }), 0, 0.85, 0));
  inner.add(mesh(GE('ham_b', () => new THREE.BoxGeometry(0.85, 0.5, 0.5)), hm, 0, 1.75, 0));
  for (const s of [-1, 1]) inner.add(mesh(GE('ham_band', () => new THREE.BoxGeometry(0.06, 0.56, 0.56)), std(0x2a2a30, { metalness: 0.7 }), s * 0.25, 1.75, 0));
  w.userData.heat = k => { hm.emissive.setHex(0xff6a20); hm.emissiveIntensity = k * 0.6; };
  return w;
}
function staff(o) {   // long staff topped with a crackling orb
  const w = new THREE.Group(), inner = new THREE.Group(); inner.position.y = -0.6; w.add(inner);
  inner.add(mesh(GE('stf', () => new THREE.CylinderGeometry(0.035, 0.04, 2.4, 6)), std(0x1a1a3a, { metalness: 0.6, roughness: 0.4 }), 0, 1.2, 0));
  const om = new THREE.MeshBasicMaterial({ color: o.color }), orb = new THREE.Mesh(GE('orb', () => new THREE.SphereGeometry(0.15, 10, 8)), om); orb.position.y = 2.5; inner.add(orb);
  inner.add(mesh(GE('stf_c', () => new THREE.TorusGeometry(0.2, 0.025, 6, 14)), std(0xffd060, { metalness: 0.8 }), 0, 2.5, 0).rotateX(Math.PI / 2));
  w.userData.heat = k => { orb.scale.setScalar(1 + k * 0.6); };
  return w;
}
function horns(K, color, size, em, y = 1.86) {
  const hm = std(color, { roughness: 0.5, emissive: em || 0, emissiveIntensity: 0.7 }), g = GE('horn' + size, () => new THREE.TorusGeometry(size, size * 0.2, 6, 10, Math.PI * 0.8));
  [-1, 1].forEach(s => { const h = mesh(g, hm); h.scale.x = s; K.put('head', h, [s * 0.1, y, 0], [0, 0, -0.3]); });
}
function armorSet(K, mat, o) {   // pauldrons on the arm bones, chest plate on Spine2, belt on the Hips
  o = o || {};
  [['lArm', 1], ['rArm', -1]].forEach(([k, sd]) => {
    const q = K.wpos(k), p = mesh(GE('pld' + (o.pr || 0.24), () => new THREE.SphereGeometry(o.pr || 0.24, 10, 8)), mat); p.scale.set(o.sx || 1, 0.7, o.sz || 1); K.put(k, p, [q.x + sd * 0.05, q.y + 0.06, q.z]);
    for (let i = 0; i < (o.spikes || 0); i++) { const sp = mesh(GE('pspk', () => new THREE.ConeGeometry(0.045, 0.2, 5)), mat); K.put(k, sp, [q.x + sd * (0.12 + i * 0.1), q.y + 0.16 + (i === 1 ? 0.06 : 0), q.z + (i - 1) * 0.07], [0, 0, -sd * 0.9]); }
  });
  const c = K.wpos('chest'), h = K.wpos('hips');
  K.put('chest', mesh(GE('plate', () => new THREE.CylinderGeometry(0.3, 0.26, 0.45, 10)), mat), [0, c.y, c.z]);
  K.put('hips', mesh(GE('belt', () => new THREE.TorusGeometry(0.28, 0.05, 6, 14)), mat), [0, h.y + 0.02, h.z], [Math.PI / 2, 0, 0]);
}
function hold(K, w, key) {   // bind-pose grip: handle points inward/forward, which becomes up/forward in the relaxed pose
  if (K.bones) {
    const hp = K.wpos(key), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(key === 'rHand' ? 0.7 : -0.7, 0, 0.7).normalize());
    K.put(key, w, [hp.x, hp.y, hp.z], q);
  } else { w.position.set(key === 'rHand' ? 0.55 : -0.55, 0.95, 0.4); w.rotation.x = 1.1; K.g.add(w); }
  return w;
}

// =====================================================================================================
// Per-type builders: each returns { weapon } (the RightHand weapon that AsuraRig swings)
// =====================================================================================================
const BUILD = {
  // Forest Stalker: glowing crimson talwar, wild tusks, bone necklace, dark crimson smoke
  rakshasa(K) {
    const weapon = hold(K, blade({ len: 1.05, curve: 0.34, color: 0xc01818, emissive: 0xff1010, glow: 0.7, key: 'r' }), 'rHand');
    horns(K, 0xcfc4a8, 0.12, 0, 1.84);
    for (const s of [-1, 1]) { K.put('head', mesh(GE('tusk', () => new THREE.ConeGeometry(0.024, 0.16, 5)), std(0xf0e8d0)), [s * 0.05, 1.65, 0.1], [-0.55, 0, s * 0.15]); K.put('head', mesh(GE('tusk2', () => new THREE.ConeGeometry(0.016, 0.1, 4)), std(0xe0d8c0)), [s * 0.085, 1.66, 0.085], [-0.3, 0, s * 0.5]); }
    const neck = new THREE.Group(); neck.add(mesh(GE('neck', () => new THREE.TorusGeometry(0.16, 0.014, 5, 16)), std(0x3a2a1a)).rotateX(Math.PI / 2));
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, b = mesh(GE('bone', () => new THREE.ConeGeometry(0.02, 0.09, 4)), std(0xf0e8d0), Math.cos(a) * 0.16, -0.05, Math.sin(a) * 0.16); b.rotation.x = Math.PI; neck.add(b); }
    K.put('chest', neck, [0, 1.5, 0.03]);
    emitter(K, { n: 22, color: 0x5a0a14, size: 0.55, additive: false, op: 0.5, h: 1.5, rise: 0.6, r: 0.12, anchors: [[-0.3, 0, 1.45], [0.3, 0, 1.45], [-0.15, 0.05, 0.05], [0.15, 0.05, 0.05]] });
    emitter(K, { n: 10, color: 0xff3020, size: 0.12, op: 0.7, h: 1.2, rise: 0.8, r: 0.1, anchors: [[-0.3, 0, 1.5], [0.3, 0, 1.5]] });
    return { weapon };
  },

  // Armored Juggernaut: spiked bronze pauldrons, horned helm, spiked gada, glowing hex shield, amber barrier dome while shielded
  danava(K) {
    const bronze = std(0xa8742a, { metalness: 0.85, roughness: 0.35 });
    armorSet(K, bronze, { pr: 0.3, sx: 1.25, sz: 1.1, spikes: 3 });
    K.put('head', mesh(GE('helm', () => new THREE.SphereGeometry(0.128, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), bronze), [0, 1.74, 0]);
    horns(K, 0xb08040, 0.22, 0, 1.8);
    const weapon = hold(K, gada(K, { len: 1.3, hr: 0.24, color: 0x8a5a20, spikes: 8, emissive: 0xff9a20, eIn: 0.2 }), 'rHand');
    const fq = K.wpos('lFore'), sh = new THREE.Group();
    sh.add(mesh(GE('hexS', () => new THREE.CylinderGeometry(0.4, 0.4, 0.06, 6).rotateX(Math.PI / 2)), std(0x6a4a18, { metalness: 0.8, roughness: 0.4, emissive: 0xff9a20, emissiveIntensity: 0.35 })));
    const rim = new THREE.Mesh(GE('hexR', () => new THREE.TorusGeometry(0.4, 0.025, 5, 6)), add(0xffc040, 0.9)); rim.position.z = 0.035; sh.add(rim);
    K.put('lFore', sh, [fq.x, fq.y - 0.02, fq.z + 0.1]);
    const dome = new THREE.Mesh(GE('dome', () => new THREE.SphereGeometry(1.4, 18, 12)), add(0xffb030, 0.18).clone()); dome.position.y = 0.95; K.g.add(dome);
    K.fx.push((dt, t) => { dome.visible = !!K.pose.shield; const s = 1 + 0.03 * Math.sin(t * 6); dome.scale.setScalar(s); dome.material.opacity = 0.14 + 0.06 * Math.sin(t * 8); });
    emitter(K, { n: 8, color: 0xc8a060, size: 0.4, additive: false, op: 0.3, h: 0.5, rise: 0.4, r: 0.7, y0: 0.1 });
    return { weapon };
  },

  // Illusion Phantom: hovers (combat.js), tattered violet cloak, 4 orbiting rune shards, phantom mist
  mayavi(K) {
    const cm = new THREE.MeshBasicMaterial({ color: 0x8a40ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    K.g.add(mesh(GE('cloak', () => new THREE.CylinderGeometry(0.28, 0.75, 1.5, 16, 1, true)), cm, 0, 1.05, 0));
    const shards = [];
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, s = mesh(GE('tat', () => new THREE.ConeGeometry(0.1, 0.55, 3)), cm, Math.cos(a) * 0.74, 0.3, Math.sin(a) * 0.74); s.rotation.x = Math.PI; K.g.add(s); shards.push(s); }
    const au = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x1a0830, transparent: true, opacity: 0.5, depthWrite: false, map: K.A.glow || null })); au.scale.set(2.6, 3.2, 1); au.position.y = 1; K.g.add(au);
    const runes = []; for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(GE('rune', () => new THREE.OctahedronGeometry(0.085).scale(0.7, 1.7, 0.7)), add(0xb070ff, 0.9)); K.g.add(r); runes.push(r); }
    K.fx.push((dt, t) => {
      cm.opacity = 0.3 + Math.sin(t * 9) * 0.1 + (Math.random() < 0.05 ? 0.2 : 0); au.material.opacity = 0.35 + Math.sin(t * 5) * 0.15;
      shards.forEach((s, i) => { s.rotation.z = Math.sin(t * 2.4 + i * 1.3) * 0.25; s.position.y = 0.3 + Math.sin(t * 3 + i) * 0.06; });
      runes.forEach((r, i) => { const a = t * 1.8 + i * 1.5708; r.position.set(Math.cos(a) * 0.68, 1.3 + Math.sin(t * 2.2 + i * 2) * 0.12, Math.sin(a) * 0.68); r.rotation.y = t * 3 + i; });
    });
    emitter(K, { n: 22, color: 0xc080ff, size: 0.12, op: 0.9, h: 1.8, rise: 0.6, r: 0.6, orbit: 1.5, y0: 0.2 });
    emitter(K, { n: 10, color: 0x6a30b0, size: 0.6, additive: false, op: 0.28, h: 0.8, rise: 0.3, r: 0.55, y0: 0.1 });
    return { weapon: null };
  },

  // Magma Demon: flame-crown, lava shoulder vents, flickering ground fire, embers + heat smoke, flaming war-club
  agnidaitya(K) {
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, f = new THREE.Mesh(GE('fcone', () => new THREE.ConeGeometry(0.03, 0.22 + 0.0, 5)), add(i % 2 ? 0xff7a20 : 0xffc040, 0.9)); K.put('head', f, [Math.cos(a) * 0.1, 1.92, Math.sin(a) * 0.1]); K.fx.push((dt, t) => { f.scale.y = 1 + 0.35 * Math.sin(t * 13 + i * 1.7); }); }
    for (const [k, sd] of [['lArm', 1], ['rArm', -1]]) { const q = K.wpos(k); const v = new THREE.Mesh(GE('vent', () => new THREE.ConeGeometry(0.085, 0.22, 6)), add(0xff5a10, 0.95)); K.put(k, v, [q.x + sd * 0.06, q.y + 0.14, q.z]); K.fx.push((dt, t) => { v.scale.setScalar(0.85 + 0.2 * Math.sin(t * 10 + sd)); }); }
    groundRing(K, 0.7, 1.35, 0xff4a10, 0.6, 0.4);
    emitter(K, { n: 24, color: 0xff7a20, size: 0.14, op: 0.9, h: 2.4, rise: 1.2, r: 0.5, anchors: [[0, 0, 0.1], [-0.3, 0, 1.5], [0.3, 0, 1.5]] });
    emitter(K, { n: 9, color: 0x403838, size: 0.7, additive: false, op: 0.3, h: 2.8, rise: 0.5, r: 0.35, y0: 1.2 });
    const weapon = hold(K, gada(K, { len: 1.2, hr: 0.26, color: 0x2a1a14, spikes: 6, emissive: 0xff4a10, eIn: 0.8, flame: true }), 'rHand');
    return { weapon };
  },

  // Golden Swift Demon: golden-amber horned mask, twin curved daggers, swirling gold wind rings (sparks trail from combat.js)
  maricha(K) {
    const gold = std(0xe0a830, { metalness: 0.85, roughness: 0.3, emissive: 0x6a3a00, emissiveIntensity: 0.4 });
    const mask = mesh(GE('mask', () => new THREE.SphereGeometry(0.125, 10, 8)), gold); mask.scale.set(1, 1.1, 0.55); K.put('head', mask, [0, 1.72, 0.06]);
    horns(K, 0xf0b840, 0.26, 0xa06010, 1.82);
    const weapon = hold(K, blade({ len: 0.62, curve: 0.2, color: 0xffd060, emissive: 0xffa020, glow: 0.8, w: 0.035, key: 'd' }), 'rHand');
    hold(K, blade({ len: 0.62, curve: 0.2, color: 0xffd060, emissive: 0xffa020, glow: 0.8, w: 0.035, key: 'd' }), 'lHand');
    const rings = [0.45, 0.95, 1.45].map((y, i) => { const r = new THREE.Mesh(GE('wind' + i, () => new THREE.TorusGeometry(0.72 + i * 0.06, 0.012, 4, 36)), add(0xffd060, 0.7)); r.position.y = y; K.g.add(r); return r; });
    K.fx.push((dt, t) => { const sp = 1 + (K.pose.spd || 0) * 0.35; rings.forEach((r, i) => { r.rotation.x = Math.PI / 2 + Math.sin(t * 1.3 + i) * 0.3; r.rotation.y += dt * (4 + i) * sp; }); });
    emitter(K, { n: 12, color: 0xffd060, size: 0.1, op: 0.9, h: 1.6, rise: 0.9, r: 0.8, orbit: 3, y0: 0.2 });
    return { weapon };
  },

  // Venom Forest Witch: twisted antlers, bark back-spines, emerald spore cloud, regeneration tendrils
  tataka(K) {
    const bark = std(0x2a1e12, { roughness: 1 });
    for (const s of [-1, 1]) {
      const ant = new THREE.Group(), curve = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(s * 0.08, 0.16, 0.02), V3(s * 0.2, 0.28, -0.05), V3(s * 0.26, 0.46, 0.04), V3(s * 0.2, 0.62, -0.02)]);
      ant.add(mesh(GE('antler' + s, () => new THREE.TubeGeometry(curve, 10, 0.022, 5)), bark));
      for (let i = 0; i < 3; i++) { const t = mesh(GE('tine', () => new THREE.ConeGeometry(0.016, 0.16, 4)), bark, s * (0.12 + i * 0.05), 0.2 + i * 0.14, i * 0.02); t.rotation.z = -s * 0.9; ant.add(t); }
      K.put('head', ant, [s * 0.08, 1.8, 0], [0, 0, 0]);
    }
    for (let i = 0; i < 7; i++) { const sp = mesh(GE('bspine', () => new THREE.ConeGeometry(0.05, 0.3 + (i % 3) * 0.1, 5)), bark); K.put('chest', sp, [((i % 2) - 0.5) * 0.12, 1.12 + i * 0.07, -0.17], [-0.9, 0, 0]); }
    emitter(K, { n: 28, color: 0x40ff70, size: 0.16, op: 0.85, h: 1.3, rise: 0.4, r: 0.95, orbit: 1.1, y0: 0.4 });
    emitter(K, { n: 8, color: 0x1a6a30, size: 0.7, additive: false, op: 0.25, h: 0.7, rise: 0.3, r: 0.9, orbit: 0.6, y0: 0.3 });
    const tend = []; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, c = new THREE.Mesh(GE('tend', () => new THREE.ConeGeometry(0.03, 1.5, 5)), add(0x30ff60, 0.55)); c.position.set(Math.cos(a) * 0.55, 0.75, Math.sin(a) * 0.55); K.g.add(c); tend.push(c); }
    K.fx.push((dt, t) => { tend.forEach((c, i) => { const p = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.3); c.scale.set(1, 0.6 + 0.6 * p, 1); c.position.y = 0.45 * (0.6 + 0.6 * p); c.material.opacity = 0.55; }); });
    return { weapon: null };
  },

  // Colossal Titan: mossy obsidian boulder crags, massive stone war-hammer (stomp shockwaves in combat.js)
  kumbhakarna(K) {
    const obs = std(0x18141e, { metalness: 0.5, roughness: 0.35 }), moss = std(0x3a5a2a, { roughness: 1 });
    for (const [k, sd] of [['lArm', 1], ['rArm', -1]]) {
      const q = K.wpos(k);
      for (let i = 0; i < 3; i++) { const r = mesh(GE('crag' + i, () => new THREE.IcosahedronGeometry(0.2 + i * 0.05, 0).scale(1, 0.8 + i * 0.2, 1)), obs); r.rotation.set(i, i * 2, 0); K.put(k, r, [q.x + sd * (0.05 + i * 0.08), q.y + 0.1 + i * 0.12, q.z + (i - 1) * 0.08]); }
      const m = mesh(GE('moss', () => new THREE.IcosahedronGeometry(0.13, 0).scale(1.2, 0.5, 1.1)), moss); K.put(k, m, [q.x + sd * 0.1, q.y + 0.2, q.z]);
    }
    armorSet(K, std(0x6a6a76, { metalness: 0.4, roughness: 0.6 }), { pr: 0.01 });
    horns(K, 0xf0e6c8, 0.17, 0, 1.86);
    const weapon = hold(K, hammer({ color: 0x5a5a62 }), 'rHand');
    emitter(K, { n: 14, color: 0x8a7a68, size: 0.8, additive: false, op: 0.22, h: 0.7, rise: 0.3, r: 0.9, y0: 0.05 });
    return { weapon };
  },

  // Storm-Lord: indigo celestial armour, crescent crest, crackling lightning arcs, storm-cloud ring, lightning staff
  meghnad(K) {
    armorSet(K, std(0x1c1a5a, { metalness: 0.75, roughness: 0.3, emissive: 0x0a0a40, emissiveIntensity: 0.6 }), { pr: 0.26 });
    horns(K, 0xffb030, 0.17, 0xff8010, 1.86);
    const crest = new THREE.Mesh(GE('crest', () => new THREE.TorusGeometry(0.2, 0.03, 6, 20, Math.PI * 1.15)), std(0xffd060, { metalness: 0.9, roughness: 0.25, emissive: 0x40a0ff, emissiveIntensity: 0.8 })); crest.rotation.z = Math.PI * 0.925;
    K.put('head', crest, [0, 1.95, 0]);
    const weapon = hold(K, staff({ color: 0x9ae0ff }), 'rHand');
    const bolts = [], bm = add(0xa8e8ff, 0.95);
    for (let i = 0; i < 5; i++) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 3), 3)); const l = new THREE.Line(ge, bm); l.frustumCulled = false; K.g.add(l); bolts.push({ l, ge, next: Math.random() * 0.2 }); }
    K.fx.push((dt, t) => {
      for (const b of bolts) {
        b.next -= dt; if (b.next > 0) continue; b.next = rnd(0.05, 0.22); b.l.visible = Math.random() < 0.7;
        const p = b.ge.attributes.position.array, a0 = rnd(0, 6.283), y0 = rnd(0.5, 1.8), a1 = a0 + rnd(-1.2, 1.2), y1 = y0 + rnd(-0.7, 0.7);
        for (let i = 0; i < 9; i++) { const u = i / 8, a = a0 + (a1 - a0) * u, r = 0.45 + 0.35 * Math.sin(u * 3.14) + (i % 2 ? 0.12 : -0.05) * Math.random(); p[i * 3] = Math.cos(a) * r; p[i * 3 + 1] = y0 + (y1 - y0) * u + rnd(-0.07, 0.07); p[i * 3 + 2] = Math.sin(a) * r; }
        b.ge.attributes.position.needsUpdate = true;
      }
    });
    const puffs = []; for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(MA('cloud', () => new THREE.SpriteMaterial({ color: 0x1a1830, transparent: true, opacity: 0.55, depthWrite: false, map: K.A.glow || null }))); s.scale.set(1.5, 1.0, 1); K.g.add(s); puffs.push(s); }
    K.fx.push((dt, t) => { puffs.forEach((s, i) => { const a = t * 0.9 + i * 0.785; s.position.set(Math.cos(a) * 1.25, 0.3 + Math.sin(t * 1.5 + i) * 0.08, Math.sin(a) * 1.25); }); });
    groundRing(K, 0.9, 1.5, 0x6a60ff, 0.35, -0.6);
    const au = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x6040ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, map: K.A.glow || null })); au.scale.set(3, 3.4, 1); au.position.y = 1; K.g.add(au);
    K.fx.push((dt, t) => { au.material.opacity = 0.28 + Math.sin(t * 4) * 0.1; });
    return { weapon };
  },

  // Vanguard of Lanka boss: crimson-obsidian warlord, tiered crown, 3 seal rings, flaming volcanic mace, crimson rune circle + ember vortex
  subahu(K) {
    armorSet(K, std(0x2a0a12, { metalness: 0.7, roughness: 0.3, emissive: 0x5a0a10, emissiveIntensity: 0.5 }), { pr: 0.28, spikes: 2 });
    horns(K, 0xffb030, 0.18, 0xff6a10, 1.86);
    const cr = std(0xffb030, { emissive: 0xff3a10, emissiveIntensity: 0.9, metalness: 0.8, roughness: 0.3 });
    [[0.15, 1.94, 7], [0.17, 2.03, 9], [0.19, 2.12, 11]].forEach(([r, y, n], ti) => {
      K.put('head', mesh(GE('tier' + ti, () => new THREE.TorusGeometry(r, 0.028, 6, 18)), cr), [0, y, 0], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < n; i++) { const a = i / n * 6.283 + ti * 0.3; K.put('head', mesh(GE('tcone' + ti, () => new THREE.ConeGeometry(0.026, 0.16 + ti * 0.05 + (i % 2) * 0.06, 5)), cr), [Math.cos(a) * r, y + 0.1, Math.sin(a) * r]); }
    });
    K.put('head', mesh(GE('tspire', () => new THREE.ConeGeometry(0.04, 0.34, 6)), cr), [0, 2.36, 0]);
    [[1.0, 0.5, 0x4a0a1a], [1.3, 1.0, 0xb01830], [1.6, 1.5, 0x6a0a2a]].forEach(([r, y, c], i) => {
      const ring = new THREE.Mesh(GE('seal' + i, () => new THREE.TorusGeometry(r, 0.04, 6, 36)), add(c, 0.75)); ring.position.y = y; K.g.add(ring);
      K.fx.push((dt, t) => { ring.rotation.x = Math.PI / 2 + Math.sin(t * 0.8 + i) * 0.4; ring.rotation.y = t * (0.6 + i * 0.3); ring.position.y = y + Math.sin(t * 1.5 + i) * 0.1; });
    });
    const weapon = hold(K, gada(K, { len: 1.9, hr: 0.38, color: 0x1a0a0c, spikes: 8, emissive: 0xff2a10, eIn: 0.9, flame: true, glowHex: 0xff4a20 }), 'rHand');
    const circle = new THREE.Mesh(GE('circle', () => new THREE.PlaneGeometry(4.4, 4.4).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ map: runeTex(), color: 0xff2a3a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); circle.position.y = 0.06; K.g.add(circle);
    K.fx.push((dt, t) => { circle.rotation.y += dt * 0.35; circle.material.opacity = 0.55 + 0.3 * Math.sin(t * 3); circle.scale.setScalar(1 + 0.04 * Math.sin(t * 3)); });
    emitter(K, { n: 40, color: 0xff5a20, size: 0.16, op: 0.9, h: 3.2, rise: 0.9, r: 1.9, vortex: true, y0: 0.1 });
    return { weapon };
  }
};

// K = { type, def, g, bones, put, wpos, fx, A, pose }
export function dressAsura(K) {
  const b = BUILD[K.type];
  return b ? b(K) : { weapon: null };
}
