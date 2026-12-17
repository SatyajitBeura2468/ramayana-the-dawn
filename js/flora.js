// Phase 3.5 flora: 3 instanced tree archetypes (Sal/Teak, Palash+Kadamba, bamboo), wind grass, wildflowers, ferns, boulders, fallen logs.
// Phase 3.7b: ultra-dense and biased toward the playable corridors, plus river reeds around every pond and pool.
import * as THREE from 'three';
import { pbr, rep, merge, windHook, rockGeo, paint } from './gfx.js';

const S = Math.sin, C = Math.cos;

function sph(r, x, y, z, sy, seed) {
  const g = new THREE.SphereGeometry(r, 8, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), n = 1 + 0.16 * S(px * 2.3 + seed) * C(pz * 2.1 + seed) + 0.1 * S(py * 3 + seed * 2);
    p.setXYZ(i, px * n, py * n, pz * n);
  }
  g.computeVertexNormals(); g.scale(1, sy, 1); g.translate(x, y, z); return g;
}
function grassGeo() {
  const pos = [], nor = [], col = [], f = v => v - Math.floor(v);
  for (let b = 0; b < 7; b++) {
    const a = b / 7 * 6.283 + 0.3 * b, r = 0.04 + 0.12 * f(b * 0.618), cx = C(a) * r, cz = S(a) * r, yaw = a * 1.7 + b, w = 0.055 + 0.02 * f(b * 0.37), h = 0.45 + 0.4 * f(b * 0.71 + 0.2), lean = 0.1 + 0.14 * f(b * 0.93);
    const dx = C(yaw), dz = S(yaw), tx = cx + C(yaw + 1.57) * lean, tz = cz + S(yaw + 1.57) * lean;
    const L = [cx - dx * w, 0, cz - dz * w], R = [cx + dx * w, 0, cz + dz * w], Tp = [tx, h, tz];
    for (const tri of [[L, R, Tp], [R, L, Tp]]) for (const v of tri) { pos.push(v[0], v[1], v[2]); nor.push(0, 1, 0); if (v[1] > 0) col.push(0.52, 0.68, 0.22); else col.push(0.1, 0.2, 0.06); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
function frondGeo() {
  const pos = [], nor = [], col = [];
  for (let f = 0; f < 7; f++) {
    const a = f / 7 * 6.283 + 0.4, dx = C(a), dz = S(a), px = -dz, pz = dx, rows = [];
    for (let j = 0; j <= 4; j++) { const t = j / 4, d = t * 1.1, y = 0.18 + 0.7 * S(t * 1.6) - 0.5 * t * t, w = 0.18 * S(Math.PI * (t * 0.9 + 0.05)); rows.push([[dx * d - px * w, y, dz * d - pz * w], [dx * d + px * w, y, dz * d + pz * w], t]); }
    for (let j = 0; j < 4; j++) {
      const A0 = rows[j][0], B0 = rows[j][1], A1 = rows[j + 1][0], B1 = rows[j + 1][1], t0 = rows[j][2], t1 = rows[j + 1][2];
      const tris = [[A0, B0, A1, t0, t0, t1], [B0, B1, A1, t0, t1, t1], [B0, A0, A1, t0, t0, t1], [B1, B0, A1, t1, t0, t1]];
      for (const q of tris) for (let k = 0; k < 3; k++) { const v = q[k], t = q[3 + k]; pos.push(v[0], v[1], v[2]); nor.push(0, 1, 0); col.push(0.12 + 0.25 * t, 0.22 + 0.35 * t, 0.06 + 0.12 * t); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export function buildFlora(scene, W, X) {
  const { rng, ZONES, dense, water } = X, D = new THREE.Object3D(), Co = new THREE.Color();
  W.flowerSpots = []; W.pathDense = dense;   // Phase 3.7b: shared with fauna (rabbits) and dressing
  const gy = (x, z) => W.groundY(x, z);   // Phase 3.6a: everything stands on the rolling terrain
  const nearPath = (x, z, pad) => { const p2 = pad * pad; for (let i = 0; i < dense.length; i++) { const dx = dense[i].x - x, dz = dense[i].z - z; if (dx * dx + dz * dz < p2) return true; } return false; };
  const zd = (x, z, k) => Math.hypot(x - ZONES[k][0], z - ZONES[k][1]);
  const inFalls = (x, z) => z < -180 && Math.abs(x + 15) < 90;
  const waterNear = (x, z, pad) => { for (const b of water) if (Math.hypot(x - b.x, z - b.z) < b.r * 1.45 + pad) return true; return false; };
  const placed = [];
  const free = (x, z, r) => { for (let i = 0; i < placed.length; i++) { const p = placed[i], dx = p.x - x, dz = p.z - z, m = p.r + r; if (dx * dx + dz * dz < m * m) return false; } return true; };
  const treeOk = (x, z, r) => zd(x, z, 'ashram') > 42 && zd(x, z, 'glade') > 46 && zd(x, z, 'banyan') > 46 && !inFalls(x, z) && !nearPath(x, z, 5.5) && !waterNear(x, z, 5) && free(x, z, r);

  // Phase 3.7b: placement is biased toward the corridors the player actually walks (golden paths, Ashram outskirts, Glade), all within r < 220 m
  const [gx0, gz0] = ZONES.glade;
  const pickTree = () => {
    const r = rng();
    if (r < 0.42 && dense.length) { const p = dense[(rng() * dense.length) | 0], a = rng() * 6.28, d = 7 + rng() * 36; return [p.x + C(a) * d, p.z + S(a) * d]; }
    if (r < 0.64) { const a = rng() * 6.28, d = 36 + rng() * 62; return [ZONES.ashram[0] + C(a) * d, ZONES.ashram[1] + S(a) * d]; }
    if (r < 0.8) { const a = rng() * 6.28, d = 42 + rng() * 50; return [gx0 + C(a) * d, gz0 + S(a) * d]; }
    const a = rng() * 6.28, d = Math.sqrt(rng()) * 220; return [C(a) * d, S(a) * d];
  };

  // ---- 1) Towering Sal/Teak: flared bark trunk + 3-cluster leafy crown (580) ----
  const barkM = pbr('bark', 1, 3, { color: 0xcdbfae }), leafM = pbr('leaf', 2, 2, { color: 0xffffff });
  const NS = 580, sT = new THREE.InstancedMesh(merge([new THREE.CylinderGeometry(0.3, 0.5, 9, 7, 3).translate(0, 4.5, 0), new THREE.CylinderGeometry(0.5, 1.0, 1.4, 7, 1).translate(0, 0.7, 0)]), barkM, NS);
  const sC = new THREE.InstancedMesh(merge([sph(2.7, 0, 8.6, 0, 0.85, 1), sph(2.2, 1.3, 10.6, 0.5, 0.85, 2), sph(1.9, -1.1, 12, -0.6, 0.85, 3)]), leafM, NS);
  sT.castShadow = sC.castShadow = true; sT.receiveShadow = true;
  let n = 0, tries = 0; const salPos = [];
  while (n < NS && tries++ < 90000) {
    const [x, z] = pickTree(), s = 0.9 + rng() * 0.6;
    if (Math.hypot(x, z) > 258 || !treeOk(x, z, 1.4 * s)) continue;
    D.position.set(x, gy(x, z) - 0.15 * s, z); D.scale.setScalar(s); D.rotation.set(0, rng() * 6.28, 0); D.updateMatrix();
    sT.setMatrixAt(n, D.matrix); sC.setMatrixAt(n, D.matrix); sC.setColorAt(n, Co.setHSL(0.24 + rng() * 0.09, 0.42 + rng() * 0.2, 0.34 + rng() * 0.14));
    placed.push({ x, z, r: 1.4 * s }); salPos.push([x, z, s]); W.obstacles.push({ x, z, r: 0.75 * s }); n++;
  }
  sT.count = sC.count = n; scene.add(sT, sC); W.treeSpots = salPos;   // Phase 3.7b: monkeys perch in these

  // ---- 2) Flowering Palash (crimson/saffron, along paths) + Kadamba (gold, Ashram edge): 130 ----
  const NP = 130;
  const pT = new THREE.InstancedMesh(merge([new THREE.CylinderGeometry(0.22, 0.38, 5.2, 6).translate(0, 2.6, 0), new THREE.CylinderGeometry(0.1, 0.16, 2.2, 5).translate(0, 1.1, 0).rotateZ(0.7).translate(0.2, 4.6, 0), new THREE.CylinderGeometry(0.1, 0.16, 2.2, 5).translate(0, 1.1, 0).rotateZ(-0.7).translate(-0.2, 4.4, 0)]), barkM, NP);
  const pC = new THREE.InstancedMesh(merge([sph(1.7, 0.3, 6.3, 0, 0.7, 4), sph(1.5, -0.5, 5.9, 0.5, 0.7, 5)]), leafM, NP);
  const bl = [[0.9, 6.9, 0.4], [-0.8, 7.0, -0.3], [0.2, 7.3, 0.9], [-0.4, 6.7, 1.0], [1.3, 6.4, -0.6], [-1.2, 6.3, 0.6], [0.1, 7.5, -0.7]].map(p => new THREE.SphereGeometry(0.65, 7, 5).translate(p[0], p[1], p[2]));
  const pB = new THREE.InstancedMesh(merge(bl), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, normalMap: rep('leafN', 2, 2), emissive: 0x2a1000 }), NP);
  pT.castShadow = pC.castShadow = pB.castShadow = true;
  const bcol = [0xd8203a, 0xff8a1a, 0xffc42e]; let n2 = 0; tries = 0;
  while (n2 < NP && tries++ < 50000) {
    let x, z;
    if (n2 < 88 && dense.length) { const p = dense[(rng() * dense.length) | 0], a = rng() * 6.28, d = 6 + rng() * 8; x = p.x + C(a) * d; z = p.z + S(a) * d; }
    else { const a = rng() * 6.28, d = 32 + rng() * 10; x = ZONES.ashram[0] + C(a) * d; z = ZONES.ashram[1] + S(a) * d; }
    const s = 0.9 + rng() * 0.4;
    if (Math.hypot(x, z) > 255 || zd(x, z, 'ashram') < 31 || zd(x, z, 'glade') < 40 || zd(x, z, 'banyan') < 44 || inFalls(x, z) || nearPath(x, z, 4.5) || waterNear(x, z, 4) || !free(x, z, 1.6 * s)) continue;
    D.position.set(x, gy(x, z) - 0.1 * s, z); D.scale.setScalar(s); D.rotation.set(0, rng() * 6.28, 0); D.updateMatrix();
    pT.setMatrixAt(n2, D.matrix); pC.setMatrixAt(n2, D.matrix); pB.setMatrixAt(n2, D.matrix);
    pC.setColorAt(n2, Co.setHSL(0.26 + rng() * 0.06, 0.45, 0.38)); pB.setColorAt(n2, Co.setHex(n2 < 88 ? bcol[rng() < 0.55 ? 0 : 1] : bcol[2]));
    placed.push({ x, z, r: 1.6 * s }); W.obstacles.push({ x, z, r: 0.5 * s }); n2++;
  }
  pT.count = pC.count = pB.count = n2; scene.add(pT, pC, pB);

  // ---- 3) Bamboo groves around the Whispering Lotus Glade (24 clumps x 10 stalks) ----
  const NB = 240, stalkG = [new THREE.CylinderGeometry(0.075, 0.095, 12, 6, 6).translate(0, 6, 0)];
  for (let k = 1; k <= 8; k++) stalkG.push(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 6).translate(0, k * 1.4, 0));
  const bS = new THREE.InstancedMesh(merge(stalkG), pbr('bamboo', 1, 4, { color: 0xd6dc9c }), NB);
  const plume = []; for (const yy of [8.6, 10.1, 11.6]) for (let i = 0; i < 5; i++) plume.push(new THREE.PlaneGeometry(0.2, 1.4).translate(0, 0.7, 0).rotateX(-1.0).rotateY(i * 1.256 + yy).translate(0, yy, 0));
  const bL = new THREE.InstancedMesh(merge(plume), new THREE.MeshStandardMaterial({ color: 0x7aa23a, side: THREE.DoubleSide, roughness: 1 }), NB);
  bS.castShadow = bL.castShadow = true; let nb = 0; tries = 0;
  const [gx, gz] = ZONES.glade;
  for (let c = 0, att = 0; c < 24 && att < 400; att++) {   // retry until 24 clumps (240 stalks) are placed
    const a = rng() * 6.283, d = 30 + rng() * 22, cx = gx + C(a) * d, cz = gz + S(a) * d;
    if (nearPath(cx, cz, 6) || waterNear(cx, cz, 3) || !free(cx, cz, 2.6)) continue;
    c++; placed.push({ x: cx, z: cz, r: 2.6 });
    let k = 0; while (k < 10 && nb < NB) {
      const x = cx + (rng() - 0.5) * 5, z = cz + (rng() - 0.5) * 5, s = 0.8 + rng() * 0.5;
      D.position.set(x, gy(x, z), z); D.scale.set(s, s, s); D.rotation.set((rng() - 0.5) * 0.12, rng() * 6.28, (rng() - 0.5) * 0.12); D.updateMatrix();
      bS.setMatrixAt(nb, D.matrix); bL.setMatrixAt(nb, D.matrix); const tc = Co.setHSL(0.17 + rng() * 0.08, 0.4, 0.55 + rng() * 0.15); bS.setColorAt(nb, tc); bL.setColorAt(nb, Co.setHSL(0.24 + rng() * 0.06, 0.5, 0.45)); nb++; k++;
    }
    W.obstacles.push({ x: cx, z: cz, r: 2.4 });
  }
  bS.count = bL.count = nb; scene.add(bS, bL);

  // ---- Boulders (65+, 4 instanced variants) ----
  const bGeo = [1, 2, 3, 4].map(rockGeo), bMat = pbr('rock', 2, 2, { color: 0xa4b090 }), boul = [];
  for (let v = 0; v < 4; v++) {
    const m = new THREE.InstancedMesh(bGeo[v], bMat, 17); m.castShadow = m.receiveShadow = true; let k = 0; tries = 0;
    while (k < 17 && tries++ < 5000) {
      const a = rng() * 6.28, r = Math.sqrt(rng()) * 255, x = C(a) * r, z = S(a) * r, s = 0.8 + rng() * 1.4;
      if (zd(x, z, 'ashram') < 36 || zd(x, z, 'glade') < 40 || zd(x, z, 'banyan') < 44 || inFalls(x, z) || nearPath(x, z, 4.5) || waterNear(x, z, 3) || !free(x, z, 1.5 * s)) continue;
      D.position.set(x, gy(x, z) + s * 0.3 - 0.1 * s, z); D.scale.set(s * 1.15, s * 0.75, s); D.rotation.set(0, rng() * 6.28, 0); D.updateMatrix(); m.setMatrixAt(k, D.matrix);
      m.setColorAt(k, Co.setHSL(0.2 + rng() * 0.08, 0.15 + rng() * 0.2, 0.55 + rng() * 0.2));
      placed.push({ x, z, r: 1.5 * s }); boul.push([x, z, s]); if (s > 1.2) W.obstacles.push({ x, z, r: 0.85 * s }); k++;
    }
    m.count = k; scene.add(m);
  }
  // ---- Fallen moss-covered logs (28) ----
  const NL = 28, logs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.38, 0.45, 5, 8).rotateZ(Math.PI / 2), pbr('mossLog', 1, 2, { color: 0xc8d0b0 }), NL); logs.castShadow = logs.receiveShadow = true;
  let nl = 0; tries = 0;
  while (nl < NL && tries++ < 8000) {
    const a = rng() * 6.28, r = Math.sqrt(rng()) * 250, x = C(a) * r, z = S(a) * r, s = 0.8 + rng() * 0.6, yaw = rng() * 6.28;
    if (zd(x, z, 'ashram') < 36 || zd(x, z, 'glade') < 40 || zd(x, z, 'banyan') < 44 || inFalls(x, z) || nearPath(x, z, 5) || waterNear(x, z, 3) || !free(x, z, 3 * s)) continue;
    const lx = C(yaw) * 2.5 * s, lz = -S(yaw) * 2.5 * s, g1 = gy(x + lx, z + lz), g2 = gy(x - lx, z - lz);   // log axis is local +X: pitch it along the slope
    D.position.set(x, (g1 + g2) / 2 + 0.4 * s - 0.05, z); D.scale.set(s, s, s); D.rotation.set(0, yaw, Math.atan2(g1 - g2, 5 * s) + (rng() - 0.5) * 0.06); D.updateMatrix(); logs.setMatrixAt(nl, D.matrix);
    placed.push({ x, z, r: 3 * s }); for (const d of [-1.8, 0, 1.8]) W.obstacles.push({ x: x + C(yaw) * d * s, z: z - S(yaw) * d * s, r: 0.55 * s }); nl++;
  }
  logs.count = nl; scene.add(logs);

  // ---- Ground cover ----
  const grassOk = (x, z) => Math.hypot(x, z) < 262 && zd(x, z, 'ashram') > 31 && zd(x, z, 'banyan') > 44 && !(z < -190 && Math.abs(x + 15) < 70) && !waterNear(x, z, 1.5) && !nearPath(x, z, 2.9);
  const gMat = windHook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'grass', 0.4, 1.8);
  const NG = 14000, gI = new THREE.InstancedMesh(grassGeo(), gMat, NG); let gn = 0; tries = 0;
  const pick = () => {   // Phase 3.7b: clustered densely around clearings, paths, hills and ponds
    const r = rng();
    if (r < 0.2) { const a = rng() * 6.28, d = 31 + rng() * 52; return [ZONES.ashram[0] + C(a) * d, ZONES.ashram[1] + S(a) * d]; }
    if (r < 0.36) { const a = rng() * 6.28, d = 12 + rng() * 50; return [gx + C(a) * d, gz + S(a) * d]; }
    if (r < 0.68 && dense.length) { const p = dense[(rng() * dense.length) | 0], a = rng() * 6.28, d = 3.5 + rng() * 10; return [p.x + C(a) * d, p.z + S(a) * d]; }
    if (r < 0.76 && water.length) { const b = water[(rng() * water.length) | 0], a = rng() * 6.28, d = b.r * (1.0 + rng() * 0.6); return [b.x + C(a) * d, b.z + S(a) * d]; }
    const a = rng() * 6.28, d = Math.sqrt(rng()) * 235; return [C(a) * d, S(a) * d];
  };
  while (gn < NG && tries++ < 2800) {
    const [px, pz] = pick(), pr = 2.2 + rng() * 2.3, cnt = 14 + ((rng() * 12) | 0);
    for (let k = 0; k < cnt && gn < NG; k++) {
      const a = rng() * 6.28, d = Math.sqrt(rng()) * pr, x = px + C(a) * d, z = pz + S(a) * d;
      if (!grassOk(x, z)) continue;
      const s = 0.8 + rng() * 1.0; D.position.set(x, gy(x, z) - 0.02, z); D.scale.set(s, s * (0.8 + rng() * 0.6), s); D.rotation.set(0, rng() * 6.28, 0); D.updateMatrix();
      gI.setMatrixAt(gn, D.matrix); gI.setColorAt(gn, Co.setRGB(0.8 + rng() * 0.3, 0.9 + rng() * 0.2, 0.7 + rng() * 0.2)); gn++;
    }
  }
  gI.count = gn; scene.add(gI);

  // wildflowers: marigold / lotus pink / jasmine / wild yellow clusters near Ashram, paths and the Glade
  const NF = 1500, stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.014, 0.4, 4).translate(0, 0.2, 0), windHook(new THREE.MeshStandardMaterial({ color: 0x4a7a2a, roughness: 1 }), 'stem', 0.5, 2.0), NF);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 6, 4).scale(1, 0.7, 1).translate(0, 0.42, 0), windHook(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: 0x2a1c00 }), 'bloom', 0.5, 2.0), NF);
  const fcol = { ashram: [0xff8c00, 0xfdfdf0], path: [0xffe030, 0xfdfdf0, 0xff7aa8], glade: [0xff7aa8, 0xffe030, 0xfdfdf0] };
  let nf = 0; tries = 0;
  while (nf < NF && tries++ < 8000) {
    const r = rng(), kind = r < 0.34 ? 'ashram' : r < 0.62 ? 'path' : 'glade'; let cx, cz;
    if (kind === 'ashram') { const a = rng() * 6.28, d = 32 + rng() * 26; cx = ZONES.ashram[0] + C(a) * d; cz = ZONES.ashram[1] + S(a) * d; }
    else if (kind === 'path' && dense.length) { const p = dense[(rng() * dense.length) | 0], a = rng() * 6.28, d = 3.2 + rng() * 2.5; cx = p.x + C(a) * d; cz = p.z + S(a) * d; }
    else { const a = rng() * 6.28, d = 15 + rng() * 22; cx = gx + C(a) * d; cz = gz + S(a) * d; }
    if (!grassOk(cx, cz)) continue;
    const pal = fcol[kind], hex = pal[(rng() * pal.length) | 0], cnt = 6 + ((rng() * 9) | 0); W.flowerSpots.push([cx, cz]);
    for (let k = 0; k < cnt && nf < NF; k++) {
      const a = rng() * 6.28, d = rng() * 1.6, x = cx + C(a) * d, z = cz + S(a) * d; if (!grassOk(x, z)) continue;
      const s = 0.7 + rng() * 0.7; D.position.set(x, gy(x, z) - 0.02, z); D.scale.setScalar(s); D.rotation.set(0, rng() * 6.28, 0); D.updateMatrix();
      stems.setMatrixAt(nf, D.matrix); heads.setMatrixAt(nf, D.matrix); heads.setColorAt(nf, Co.setHex(hex)); nf++;
    }
  }
  stems.count = heads.count = nf; scene.add(stems, heads);

  // ferns / leafy shrubs around tree bases and rocks (750)
  const NFR = 750, fern = new THREE.InstancedMesh(frondGeo(), windHook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'fern', 0.25, 1.4), NFR); let nfr = 0; tries = 0;
  while (nfr < NFR && tries++ < 14000) {
    const base = rng() < 0.75 && salPos.length ? salPos[(rng() * salPos.length) | 0] : (boul.length ? boul[(rng() * boul.length) | 0] : salPos[0]);
    if (!base) break;
    const a = rng() * 6.28, d = 1.3 + rng() * 2.0 * base[2], x = base[0] + C(a) * d, z = base[1] + S(a) * d;
    if (nearPath(x, z, 3) || waterNear(x, z, 2)) continue;
    const s = 0.8 + rng() * 0.9; D.position.set(x, gy(x, z) - 0.02, z); D.scale.setScalar(s); D.rotation.set(0, rng() * 6.28, 0); D.updateMatrix();
    fern.setMatrixAt(nfr, D.matrix); fern.setColorAt(nfr, Co.setRGB(0.8 + rng() * 0.4, 0.9 + rng() * 0.25, 0.7 + rng() * 0.2)); nfr++;
  }
  fern.count = nfr; scene.add(fern);

  // ---- Phase 3.7b: 420 river reeds / cattails ringing the Lotus Pond, the Thunder Falls pool and the plunge pool ----
  const reedParts = [];
  [[0, 0, 0.05, 0.0], [0.05, 0.03, -0.08, 0.1], [-0.05, -0.03, 0.1, -0.12]].forEach(([ox, oz, tz, tx], i) => {
    const h = 1.5 + i * 0.25;
    reedParts.push(paint(new THREE.CylinderGeometry(0.012, 0.02, h, 4).translate(0, h / 2, 0).rotateZ(tz).rotateX(tx).translate(ox, 0, oz), () => [0.22 + i * 0.04, 0.42, 0.14]));
    if (i < 2) reedParts.push(paint(new THREE.CylinderGeometry(0.034, 0.034, 0.24, 6).translate(0, h * 0.86, 0).rotateZ(tz).rotateX(tx).translate(ox, 0, oz), () => [0.32, 0.18, 0.08]));   // brown cattail head
  });
  const NR = 420, reeds = new THREE.InstancedMesh(merge(reedParts), windHook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'reed', 0.3, 1.8), NR); let nr = 0; tries = 0;
  while (nr < NR && tries++ < 8000 && water.length) {
    const b = water[nr % water.length], a = rng() * 6.283, d = b.r * (0.97 + rng() * 0.42), x = b.x + C(a) * d, z = b.z + S(a) * d;
    if (nearPath(x, z, 2.6) || (Math.abs(x + 10) < 5.5 && z < -192 && z > -256)) continue;   // keep the path and the causeway clear
    const s = 0.8 + rng() * 0.8; D.position.set(x, gy(x, z) - 0.05, z); D.scale.set(s, s * (0.8 + rng() * 0.5), s); D.rotation.set(0, rng() * 6.28, 0); D.updateMatrix(); reeds.setMatrixAt(nr, D.matrix); nr++;
  }
  reeds.count = nr; scene.add(reeds);
  return { trees: n + n2 + nb, grass: gn, flowers: nf, ferns: nfr, reeds: nr };
}
