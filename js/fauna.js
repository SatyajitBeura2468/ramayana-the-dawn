// Phase 3.7b: extra wildlife that the player actually sees around the Ashram, the golden paths, the Glade and the ponds:
// Sacred Ashram cows (Nandini's herd), forest langur monkeys, bounding rabbits, soaring eagles, dragonflies and 10 more koi.
// Everything is procedural (merged vertex-coloured meshes, a few draw calls per animal) and rides world.groundY.
import * as THREE from 'three';
import { merge, paint } from './gfx.js';

const rr = (a, b) => a + Math.random() * (b - a);
const hexRGB = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const angD = (a, b) => ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const ell = (x, y, z, sx, sy, sz) => new THREE.SphereGeometry(1, 9, 6).scale(sx, sy, sz).translate(x, y, z);
const P = (geo, hex) => { const c = hexRGB(hex); return paint(geo, () => c); };
const vmat = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.85 }, o || {}));
const tube = (pts, r, seg = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))), seg, r, 5);
const grp = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const mk = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };

// ===================================================== COWS (Nandini's herd) =====================================================
function cowGeos() {
  const cream = 0xf2ead8, pink = 0xd8a8a0, horn = 0xe8dcc0;
  const body = merge([P(ell(0, 1.05, 0, 0.5, 0.48, 1.0), cream), P(ell(0, 1.12, 0.55, 0.42, 0.44, 0.5), cream), P(ell(0, 1.18, -0.7, 0.4, 0.42, 0.45), cream), P(ell(0, 1.58, 0.35, 0.2, 0.18, 0.28), cream), P(ell(0, 0.66, -0.45, 0.15, 0.12, 0.2), pink)]);
  const head = [P(new THREE.CylinderGeometry(0.16, 0.22, 0.6, 7).rotateX(1.1).translate(0, -0.05, 0.28), cream), P(ell(0, -0.14, 0.58, 0.2, 0.22, 0.3), cream), P(ell(0, -0.27, 0.86, 0.14, 0.12, 0.12), pink)];
  for (const s of [-1, 1]) {
    head.push(P(tube([[s * 0.13, 0.06, 0.4], [s * 0.26, 0.1, 0.42], [s * 0.36, 0.24, 0.44], [s * 0.34, 0.4, 0.5]], 0.028), horn));   // curved horns
    head.push(P(ell(s * 0.24, 0.0, 0.42, 0.13, 0.05, 0.07), cream));                                                                    // ears
  }
  return { body, head: merge(head), leg: P(new THREE.CylinderGeometry(0.075, 0.06, 0.92, 6).translate(0, -0.46, 0), cream), hoof: P(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 6).translate(0, -0.93, 0), 0x2a2018), tail: merge([P(new THREE.CylinderGeometry(0.02, 0.025, 0.8, 4).translate(0, -0.4, 0), cream), P(ell(0, -0.86, 0, 0.05, 0.1, 0.05), 0x6a5a48)]) };
}
function makeCow(G, mat, home, label) {
  const g = new THREE.Group(), bob = grp(g, 0, 0, 0); mk(G.body, mat, bob);
  const neck = grp(bob, 0, 1.38, 0.86); mk(G.head, mat, neck); const tail = grp(bob, 0, 1.3, -1.0); mk(G.tail, mat, tail);
  const legs = []; for (const p of [[-0.25, 0.92, 0.55], [0.25, 0.92, 0.55], [-0.24, 0.92, -0.62], [0.24, 0.92, -0.62]]) { const l = grp(bob, p[0], p[1], p[2]); mk(G.leg, mat, l); mk(G.hoof, mat, l); legs.push(l); }
  g.position.set(home.x + rr(-5, 5), 0, home.z + rr(-5, 5));
  const c = { group: g, name: label, st: 'graze', timer: rr(3, 9), tx: g.position.x, tz: g.position.z, yaw: rr(0, 6.28), tyaw: 0, ph: Math.random() * 6, seed: Math.random() * 6, sp: 0 }; c.tyaw = c.yaw;
  c.update = (dt, t, world) => {
    const p = g.position; c.timer -= dt;
    if (c.timer <= 0) { if (c.st === 'graze') { const a = rr(0, 6.28), r = rr(2, 8); c.tx = home.x + Math.cos(a) * r; c.tz = home.z + Math.sin(a) * r; c.st = 'walk'; c.timer = 14; } else { c.st = 'graze'; c.timer = rr(6, 14); } }
    let sp = 0;
    if (c.st === 'walk') { sp = 0.65; c.tyaw = Math.atan2(c.tx - p.x, c.tz - p.z); if (Math.hypot(c.tx - p.x, c.tz - p.z) < 0.8) { c.st = 'graze'; c.timer = rr(6, 14); } }
    c.yaw += angD(c.tyaw, c.yaw) * Math.min(1, dt * 1.6); p.x += Math.sin(c.yaw) * sp * dt; p.z += Math.cos(c.yaw) * sp * dt; world.resolve(p, 0.8); p.y = world.groundY(p.x, p.z); g.rotation.y = c.yaw;
    c.ph += dt * sp * 2.6; const amp = sp > 0 ? 0.35 : 0; legs.forEach((l, i) => { l.rotation.x = Math.sin(c.ph + (i === 1 || i === 2 ? Math.PI : 0)) * amp; });
    const graze = c.st === 'graze'; neck.rotation.x += ((graze ? 0.85 + 0.12 * Math.sin(t * 1.3 + c.seed) : 0.12 + 0.06 * Math.sin(t * 0.9)) - neck.rotation.x) * Math.min(1, dt * 2.5);   // gentle head nodding
    tail.rotation.z = Math.sin(t * 2.1 + c.timer) * 0.35; tail.rotation.x = 0.15 + Math.sin(t * 1.4) * 0.08; bob.position.y = sp > 0 ? Math.abs(Math.sin(c.ph)) * 0.02 : 0;
  };
  return c;
}

// ===================================================== LANGUR MONKEYS =====================================================
function monkeyGeos() {
  const grey = 0x8c8a82, face = 0x1c1814, light = 0xc8c4b8;
  return {
    body: merge([P(ell(0, 0.56, 0, 0.17, 0.22, 0.14), grey), P(ell(0, 0.36, -0.02, 0.15, 0.14, 0.14), grey), P(ell(0, 0.6, 0.06, 0.12, 0.14, 0.08), light)]),
    head: merge([P(ell(0, 0.08, 0.04, 0.11, 0.11, 0.11), face), P(ell(0, 0.14, 0.0, 0.135, 0.1, 0.12), light), P(ell(0, 0.03, 0.12, 0.06, 0.05, 0.05), 0x3a302a), P(ell(-0.11, 0.08, 0.0, 0.03, 0.045, 0.02), face), P(ell(0.11, 0.08, 0.0, 0.03, 0.045, 0.02), face)]),
    arm: P(new THREE.CylinderGeometry(0.04, 0.035, 0.42, 5).translate(0, -0.21, 0), grey), leg: P(new THREE.CylinderGeometry(0.055, 0.04, 0.4, 5).translate(0, -0.2, 0), grey),
    tail: P(tube([[0, 0, 0], [0, -0.1, -0.22], [0, 0.1, -0.45], [0, 0.4, -0.55], [0, 0.62, -0.42]], 0.028, 10), grey)
  };
}
function makeMonkey(G, mat, perches) {
  const g = new THREE.Group(), bodyG = grp(g, 0, 0, 0); mk(G.body, mat, bodyG);
  const head = grp(bodyG, 0, 0.72, 0.04); mk(G.head, mat, head);
  const arms = [-1, 1].map(s => { const a = grp(bodyG, s * 0.2, 0.72, 0); mk(G.arm, mat, a); return a; });
  const legs = [-1, 1].map(s => { const l = grp(bodyG, s * 0.1, 0.32, 0); mk(G.leg, mat, l); l.rotation.x = -1.2; return l; });
  const tail = grp(bodyG, 0, 0.34, -0.1); mk(G.tail, mat, tail);
  const m = { group: g, perches, cur: 0, st: 'sit', timer: rr(2, 7), hop: 0, hopDur: 1, from: null, to: null, ph: Math.random() * 6, scratch: 0, yaw: rr(0, 6.28) };
  g.scale.setScalar(1.15); const pp0 = perches[0]; g.position.set(pp0.x, pp0.y, pp0.z);
  m.update = (dt, t, pp, world) => {
    const p = g.position, dx = pp.x - p.x, dz = pp.z - p.z, dist = Math.hypot(dx, dz);
    if (m.st === 'sit') {
      m.timer -= dt; const want = dist < 22 ? Math.atan2(dx, dz) : m.yaw; m.yaw += angD(want, m.yaw) * Math.min(1, dt * 2); g.rotation.y = m.yaw;
      const chat = dist < 14; head.rotation.x = chat ? Math.sin(t * 16 + m.ph) * 0.22 : Math.sin(t * 0.8 + m.ph) * 0.06; head.rotation.y = Math.sin(t * 0.6 + m.ph) * (chat ? 0.15 : 0.5);
      m.scratch -= dt; if (m.scratch <= 0 && Math.random() < dt * 0.15) m.scratch = 1.4;
      arms[0].rotation.x = m.scratch > 0 ? -1.9 + Math.sin(t * 15) * 0.35 : -0.2 + Math.sin(t * 1.1 + m.ph) * 0.05; arms[1].rotation.x = -0.2 + Math.sin(t * 1.3 + m.ph) * 0.05;
      tail.rotation.z = Math.sin(t * 1.6 + m.ph) * 0.35; bodyG.rotation.x = 0.1;
      if ((m.timer <= 0 || dist < 3.2) && perches.length > 1) {   // hop to another perch (the one farthest from Rama when startled)
        let best = null, bd = -1; for (let i = 0; i < perches.length; i++) { if (i === m.cur) continue; const q = perches[i], d = dist < 3.2 ? Math.hypot(q.x - pp.x, q.z - pp.z) : Math.random(); if (d > bd) { bd = d; best = i; } }
        m.from = { x: p.x, y: p.y, z: p.z }; m.cur = best; m.to = perches[best]; m.hop = 0; m.hopDur = 0.5 + Math.hypot(m.to.x - p.x, m.to.z - p.z) * 0.07; m.st = 'hop'; m.yaw = Math.atan2(m.to.x - p.x, m.to.z - p.z); g.rotation.y = m.yaw; m.timer = rr(3, 10);
      }
    } else {
      m.hop += dt / m.hopDur; const u = Math.min(1, m.hop), e = u * u * (3 - 2 * u);
      p.x = m.from.x + (m.to.x - m.from.x) * e; p.z = m.from.z + (m.to.z - m.from.z) * e; p.y = m.from.y + (m.to.y - m.from.y) * e + Math.sin(Math.PI * u) * (0.7 + m.hopDur * 0.5);
      arms[0].rotation.x = arms[1].rotation.x = -2.4 * Math.sin(Math.PI * u); bodyG.rotation.x = 0.5 * Math.sin(Math.PI * u); tail.rotation.z = Math.sin(t * 9) * 0.2;
      if (u >= 1) { m.st = 'sit'; bodyG.rotation.x = 0.1; }
    }
  };
  return m;
}

// ===================================================== RABBITS =====================================================
function rabbitGeo() {
  const brown = 0x9a7a52;
  return merge([P(ell(0, 0.14, 0, 0.1, 0.1, 0.17), brown), P(ell(0, 0.13, -0.08, 0.1, 0.1, 0.1), brown), P(ell(0, 0.2, 0.17, 0.065, 0.065, 0.08), brown), P(ell(-0.032, 0.33, 0.15, 0.02, 0.09, 0.03), 0xb89870), P(ell(0.032, 0.33, 0.15, 0.02, 0.09, 0.03), 0xb89870), P(ell(0, 0.15, -0.18, 0.04, 0.04, 0.04), 0xf4f0e8)]);
}
function makeRabbit(geo, mat, home) {
  const g = new THREE.Group(); mk(geo, mat, g);
  g.position.set(home.x, 0, home.z);
  const r = { group: g, st: 'sit', timer: rr(1, 6), hopT: 0, yaw: rr(0, 6.28), tyaw: 0, home, vx: 0, vz: 0, flee: 0 }; r.tyaw = r.yaw;
  r.update = (dt, t, pp, world) => {
    const p = g.position, dx = pp.x - p.x, dz = pp.z - p.z, dist = Math.hypot(dx, dz);
    if (r.st !== 'dart' && dist < 7.5) { r.st = 'dart'; r.flee = rr(2, 3.2); r.tyaw = Math.atan2(-dx, -dz) + rr(-0.6, 0.6); }
    r.timer -= dt; let hopY = 0;
    if (r.st === 'dart') {
      r.flee -= dt; r.hopT += dt / 0.26; const u = r.hopT % 1; hopY = Math.sin(Math.PI * u) * 0.26;
      r.yaw += angD(r.tyaw, r.yaw) * Math.min(1, dt * 10); p.x += Math.sin(r.yaw) * 6.2 * dt; p.z += Math.cos(r.yaw) * 6.2 * dt; world.resolve(p, 0.3);
      if (r.flee <= 0) { r.st = 'sit'; r.timer = rr(3, 9); }
    } else if (r.st === 'sit') {
      g.rotation.z = 0; if (r.timer <= 0) { r.st = 'wander'; r.timer = rr(1, 2.2); r.tyaw = rr(0, 6.28); }
    } else {   // slow nibbling hops
      r.hopT += dt / 0.4; const u = r.hopT % 1; hopY = Math.sin(Math.PI * u) * 0.1; r.yaw += angD(r.tyaw, r.yaw) * Math.min(1, dt * 5); p.x += Math.sin(r.yaw) * 0.8 * dt; p.z += Math.cos(r.yaw) * 0.8 * dt;
      if (r.timer <= 0) { r.st = 'sit'; r.timer = rr(2, 8); }
    }
    p.y = world.groundY(p.x, p.z) + hopY; g.rotation.y = r.yaw; g.rotation.x = r.st === 'dart' ? -0.25 * Math.cos(Math.PI * (r.hopT % 1)) : 0.0; g.scale.y = r.st === 'sit' ? 1 + 0.03 * Math.sin(t * 7 + r.yaw) : 1;
  };
  return r;
}

// ===================================================== EAGLES =====================================================
function makeEagle(i) {
  const g = new THREE.Group(), brown = new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.9, side: THREE.DoubleSide }), tip = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.9, side: THREE.DoubleSide }), white = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.8, side: THREE.DoubleSide });
  mk(merge([P(ell(0, 0, 0, 0.14, 0.12, 0.4), 0x4a3322), P(ell(0, 0.03, 0.42, 0.09, 0.09, 0.1), 0xf0eee6), P(new THREE.ConeGeometry(0.03, 0.12, 5).rotateX(Math.PI / 2).translate(0, 0.01, 0.56), 0xe0b030)]), vmat({ roughness: 0.8 }), g);
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42).rotateX(-Math.PI / 2).translate(0, 0, -0.5), white); g.add(tail);
  const wings = [-1, 1].map(s => {
    const w = grp(g, s * 0.1, 0.04, 0.05), inner = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.55).rotateX(-Math.PI / 2).translate(s * 0.375, 0, 0), brown); w.add(inner);
    const out = grp(w, s * 0.75, 0, 0); out.add(new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4).rotateX(-Math.PI / 2).translate(s * 0.35, 0, -0.04), tip)); return { w, out, s };
  });
  g.scale.setScalar(2.3);
  const dir = i % 2 ? 1 : -1;
  return { group: g, wings, cx: [-20, 70, -90, 20][i % 4] + rr(-20, 20), cz: [-40, -20, -60, 50][i % 4] + rr(-20, 20), r: rr(42, 85), h: rr(36, 54), sp: dir * rr(0.07, 0.11), ang: rr(0, 6.28), ph: rr(0, 6) };
}
function updateEagle(e, dt, t) {
  e.ang += e.sp * dt; const s = Math.sign(e.sp), g = e.group;
  g.position.set(e.cx + Math.cos(e.ang) * e.r, e.h + Math.sin(e.ang * 2.3 + e.ph) * 3, e.cz + Math.sin(e.ang) * e.r);
  g.rotation.order = 'YZX'; g.rotation.y = Math.atan2(-Math.sin(e.ang) * s, Math.cos(e.ang) * s); g.rotation.z = -s * 0.32 + Math.sin(t * 0.7 + e.ph) * 0.05;
  e.wings.forEach(w => { w.w.rotation.z = w.s * (0.12 + Math.sin(t * 1.3 + e.ph) * 0.05); w.out.rotation.z = w.s * (0.08 + Math.sin(t * 1.3 + e.ph + 0.8) * 0.1); });
}

// ===================================================== MAIN =====================================================
export function createFauna(scene, world) {
  const ZA = [0, -10], ZG = [110, -20];
  const out = { cows: [], monkeys: [], rabbits: [], eagles: [] };

  // ---- 5 sacred cows (Nandini and her herd) grazing on the meadow just outside Siddhashrama ----
  const cG = cowGeos(), cMat = vmat({ roughness: 0.8 });
  ['Nandini', 'Kapila', 'Surabhi', 'Shyama', 'Gauri'].forEach(n => { const c = makeCow(cG, cMat, { x: -40, z: 10 }, n); c.group.position.y = world.groundY(c.group.position.x, c.group.position.z); scene.add(c.group); out.cows.push(c); });

  // ---- 8 langur monkeys perched in trees near the Ashram and on the ground around the Glade ruins; hop between perches ----
  const mG = monkeyGeos(), mMat = vmat({ roughness: 0.9 }), trees = world.treeSpots || [], branchGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.3, 5).rotateZ(Math.PI / 2), branchMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 });
  const nearTrees = (ax, az, rad, n) => trees.filter(t => Math.hypot(t[0] - ax, t[1] - az) < rad).sort(() => Math.random() - 0.5).slice(0, n);
  const anchors = [[34, -36], [-34, -38], [30, 14], [-30, -8], [ZG[0] - 24, ZG[1] - 12], [ZG[0] + 20, ZG[1] + 18], [ZG[0] - 6, ZG[1] + 30], [ZG[0] + 28, ZG[1] - 22]];
  anchors.forEach((a, i) => {
    const ts = nearTrees(a[0], a[1], i < 4 ? 30 : 36, 3), perches = [];
    ts.forEach((t, k) => {
      const ang = rr(0, 6.28), base = world.groundY(t[0], t[1]);
      if (k === 0) { const y = base + 2.3 * t[2], px = t[0] + Math.cos(ang) * 0.7 * t[2], pz = t[1] + Math.sin(ang) * 0.7 * t[2]; perches.push({ x: px, y: y + 0.12, z: pz }); const br = new THREE.Mesh(branchGeo, branchMat); br.position.set(t[0] + Math.cos(ang) * 0.5 * t[2], y, t[1] + Math.sin(ang) * 0.5 * t[2]); br.rotation.y = -ang; scene.add(br); }
      else perches.push({ x: t[0] + Math.cos(ang) * 1.3 * t[2], y: world.groundY(t[0] + Math.cos(ang) * 1.3 * t[2], t[1] + Math.sin(ang) * 1.3 * t[2]), z: t[1] + Math.sin(ang) * 1.3 * t[2] });
    });
    if (perches.length < 2) { for (let k = 0; k < 3; k++) { const x = a[0] + rr(-5, 5), z = a[1] + rr(-5, 5); perches.push({ x, y: world.groundY(x, z), z }); } }   // ground perches near the ruins
    const m = makeMonkey(mG, mMat, perches); scene.add(m.group); out.monkeys.push(m);
  });

  // ---- 10 forest rabbits near the golden paths and grass patches ----
  const rGeo = rabbitGeo(), rMat = vmat({ roughness: 1 }), pd = world.pathDense || [];
  for (let i = 0; i < 10; i++) {
    let x, z; if (pd.length) { const p = pd[(Math.random() * pd.length) | 0], a = rr(0, 6.28), d = rr(4, 9); x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; } else { x = rr(-60, 60); z = rr(-60, 60); }
    const r = makeRabbit(rGeo, rMat, { x, z }); r.group.position.y = world.groundY(x, z); scene.add(r.group); out.rabbits.push(r);
  }

  // ---- 4 high-soaring eagles ----
  for (let i = 0; i < 4; i++) { const e = makeEagle(i); scene.add(e.group); out.eagles.push(e); }

  // ---- 40 dragonflies over the ponds and pools (instanced) ----
  const bodies = (world.water || []).filter(b => b.r > 5), ND = bodies.length ? 40 : 0;
  const dfBody = new THREE.InstancedMesh(merge([new THREE.CylinderGeometry(0.01, 0.007, 0.22, 4).rotateX(Math.PI / 2), new THREE.SphereGeometry(0.02, 5, 4).translate(0, 0, 0.12)]), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3, emissive: 0x101820 }), Math.max(1, ND));
  const wGeo = merge([new THREE.PlaneGeometry(0.2, 0.045).rotateX(-Math.PI / 2).translate(0.1, 0, 0.03), new THREE.PlaneGeometry(0.17, 0.04).rotateX(-Math.PI / 2).translate(0.085, 0, -0.02)]);
  const wMat = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const dfL = new THREE.InstancedMesh(wGeo, wMat, Math.max(1, ND)), dfR = new THREE.InstancedMesh(wGeo.clone().scale(-1, 1, 1), wMat, Math.max(1, ND));
  dfBody.frustumCulled = dfL.frustumCulled = dfR.frustumCulled = false; const dfc = [0x2a7fd0, 0xd03a2a, 0x2aa86a, 0x7a3ad0, 0xe0a020], df = [];
  for (let i = 0; i < ND; i++) { const b = bodies[i % bodies.length]; df.push({ b, a: rr(0, 6.28), rad: b.r * rr(0.2, 1.05), h: rr(0.5, 1.7), f: [rr(0.5, 1.1), rr(0.7, 1.4), rr(0.6, 1.2)], ph: rr(0, 6.28) }); dfBody.setColorAt(i, new THREE.Color(dfc[i % 5])); }
  if (ND) { dfBody.count = dfL.count = dfR.count = ND; scene.add(dfBody, dfL, dfR); }
  const DD = new THREE.Object3D(), DW = new THREE.Object3D(), dpos = (d, t) => [d.b.x + Math.cos(d.a + t * d.f[0] * 0.5) * d.rad + Math.sin(t * d.f[1] * 2.3 + d.ph) * 0.6, d.b.y + d.h + Math.sin(t * d.f[2] * 1.7 + d.ph) * 0.3, d.b.z + Math.sin(d.a * 1.3 + t * d.f[0] * 0.4) * d.rad + Math.cos(t * d.f[2] * 2.1 + d.ph) * 0.6];

  // ---- 10 extra koi (the pond already has 10) swimming slow circuits in the larger ponds ----
  const kb = bodies.filter(b => b.r > 8), NK = kb.length ? 10 : 0;
  const koi = new THREE.InstancedMesh(merge([ell(0, 0, 0, 0.09, 0.07, 0.28), new THREE.ConeGeometry(0.09, 0.24, 4).rotateX(-Math.PI / 2).scale(1, 0.25, 1).translate(0, 0, -0.34)]), new THREE.MeshStandardMaterial({ roughness: 0.45, emissive: 0x2a1000 }), Math.max(1, NK)), kd = [], KD = new THREE.Object3D(), kcol = [0xff7a1a, 0xf4f0e6, 0xff9a3a, 0xffffff, 0xff6a10];
  for (let i = 0; i < NK; i++) { const b = kb[i % kb.length]; kd.push({ b, ph: rr(0, 6.28), sp: rr(0.16, 0.3), rad: b.r * rr(0.25, 0.7), s: rr(0.45, 0.75) }); koi.setColorAt(i, new THREE.Color(kcol[i % 5])); }
  koi.frustumCulled = false; if (NK) { koi.count = NK; scene.add(koi); }

  return {
    silent: false,
    setSilent(v) { out.eagles.forEach(e => { e.group.visible = !v; }); },
    update(dt, t, pp) {
      out.cows.forEach(c => c.update(dt, t, world)); out.monkeys.forEach(m => m.update(dt, t, pp, world)); out.rabbits.forEach(r => r.update(dt, t, pp, world)); out.eagles.forEach(e => updateEagle(e, dt, t));
      for (let i = 0; i < ND; i++) {
        const d = df[i], p = dpos(d, t), q = dpos(d, t + 0.05), fl = Math.sin(t * 58 + d.ph) * 0.55;
        DD.position.set(p[0], p[1], p[2]); DD.rotation.set(0, Math.atan2(q[0] - p[0], q[2] - p[2]), 0); DD.updateMatrix(); dfBody.setMatrixAt(i, DD.matrix);
        DW.position.copy(DD.position); DW.rotation.set(0, DD.rotation.y, fl); DW.updateMatrix(); dfR.setMatrixAt(i, DW.matrix); DW.rotation.z = -fl; DW.updateMatrix(); dfL.setMatrixAt(i, DW.matrix);
      }
      if (ND) dfBody.instanceMatrix.needsUpdate = dfL.instanceMatrix.needsUpdate = dfR.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NK; i++) {
        const k = kd[i], a = t * k.sp + k.ph, a2 = a + 0.04, rad = k.rad * (1 + 0.15 * Math.sin(a * 3 + k.ph));
        const x = k.b.x + Math.cos(a) * rad, z = k.b.z + Math.sin(a) * rad, x2 = k.b.x + Math.cos(a2) * rad, z2 = k.b.z + Math.sin(a2) * rad;
        KD.position.set(x, k.b.y - 0.11 + 0.02 * Math.sin(t * 2 + k.ph), z); KD.rotation.set(0, Math.atan2(x2 - x, z2 - z), Math.sin(t * 5 + k.ph) * 0.14); KD.scale.setScalar(k.s); KD.updateMatrix(); koi.setMatrixAt(i, KD.matrix);
      }
      if (NK) koi.instanceMatrix.needsUpdate = true;
    }
  };
}
