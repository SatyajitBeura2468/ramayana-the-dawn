// Phase 3.5 living Ashram: 4 huts, Yagna Mandapa, entrance Torana, wind flag, charred-log fire, ritual props, sage circle spots, Tulsi shrines.
import * as THREE from 'three';
import { T, rep, pbr, merge, Pts, guardHook, rpl } from './gfx.js';
import { makeFire, makeSmoke } from './fire.js';
import { makeDiyas } from './dressing.js';

function rangoliTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'); x.translate(256, 256);
  const cols = ['#ff4d6d', '#ffd24a', '#ffffff', '#ff9a2e', '#7be8b8'];
  for (let r = 0; r < 5; r++) { const R = 240 - r * 44; x.fillStyle = cols[r]; for (let i = 0; i < 12; i++) { x.save(); x.rotate(i / 12 * Math.PI * 2); x.beginPath(); x.ellipse(R * 0.68, 0, R * 0.3, R * 0.11, 0, 0, 7); x.fill(); x.restore(); } }
  x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill();
  return new THREE.CanvasTexture(c);
}
function reedTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#b89a5a'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 4) { x.fillStyle = i % 8 ? '#a8894a' : '#c8aa68'; x.fillRect(i, 0, 3, 128); }
  for (let j = 0; j < 128; j += 16) { x.fillStyle = 'rgba(60,40,10,.35)'; x.fillRect(0, j, 128, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
}
function flagTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#ff8c1a'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#ffd24a'; x.lineWidth = 5; x.strokeRect(2.5, 2.5, 123, 59);
  x.fillStyle = '#ffd24a'; x.beginPath(); x.arc(64, 32, 14, 0, 7); x.fill();
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.beginPath(); x.moveTo(64 + Math.cos(a) * 17, 32 + Math.sin(a) * 17); x.lineTo(64 + Math.cos(a) * 25, 32 + Math.sin(a) * 25); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}

export function buildAshram(scene, W, X) {
  const { rng } = X, [cx, cz] = X.ZONES.ashram, S = Math.sin, C = Math.cos;
  const stone = pbr('sandstone', 2, 2), wood = pbr('oak', 1, 1), thatch = pbr('thatch', 2, 2, { color: 0xd8c080 });
  const brass = new THREE.MeshStandardMaterial({ map: T('metal'), color: 0xe0b040, metalness: 0.55, roughness: 0.4, emissive: 0x3a2606 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xc27a42, metalness: 0.55, roughness: 0.38, emissive: 0x2a1204 });
  const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (parent || scene).add(m); return m; };
  const MG = [], garland = (ax, ay, az, bx, by, bz, n, sag) => { for (let i = 0; i <= n; i++) { const t = i / n; MG.push([ax + (bx - ax) * t, ay + (by - ay) * t - S(t * Math.PI) * sag, az + (bz - az) * t]); } };
  const strand = (x, y, z, len, n) => { for (let i = 0; i < n; i++) MG.push([x, y - i * (len / n), z]); };

  // ---- fire pit, charred glowing logs, shader flames, embers, smoke, warm bounce light ----
  mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.5, 14), stone, cx, 0.25, cz); W.obstacles.push({ x: cx, z: cz, r: 1.7 });
  const charM = new THREE.MeshStandardMaterial({ map: rep('volcanic', 1, 1), normalMap: rep('volcanicN', 1, 1), emissiveMap: T('lava'), emissive: 0xff6a20, emissiveIntensity: 1, color: 0x6a5a52, roughness: 1 });
  for (let k = 0; k < 6; k++) { const pv = new THREE.Group(); pv.position.set(cx, 0, cz); pv.rotation.y = k / 6 * 6.283; const l = mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.4, 6), charM, 0.5, 0.66, 0, pv); l.rotation.z = Math.PI / 2 - 0.35; scene.add(pv); }
  const fire = makeFire(scene, W, { x: cx, y: 0.55, z: cz, w: 1.9, h: 3.0, embers: 90, smoke: 14 });
  const fireLight = new THREE.PointLight(0xff8a30, 2.6, 34); fireLight.position.set(cx, 2.4, cz); scene.add(fireLight);
  let boost = 0;
  W.flick.push(t => { boost = Math.max(0, boost - 0.016); fireLight.intensity = 2.6 + Math.sin(t * 17) * 0.3 + Math.sin(t * 5.3) * 0.3 + boost * 1.2; charM.emissiveIntensity = 1 + 0.25 * Math.sin(t * 7) + boost * 0.4; });

  // ---- rangoli (just inside the entrance) ----
  const rang = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.MeshBasicMaterial({ map: rangoliTex(), transparent: true, opacity: 0.95, depthWrite: false }));
  rang.rotation.x = -Math.PI / 2; rang.position.set(cx, 0.06, cz + 9.6); scene.add(rang);

  // ---- Yagna Mandapa: 4 carved pillars, saffron-gold sloped roof ----
  const goldRoof = new THREE.MeshStandardMaterial({ map: T('metal'), color: 0xe8962a, metalness: 0.3, roughness: 0.5, emissive: 0x2a1204 });
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const px = cx + sx * 2.4, pz = cz + sz * 2.4;
    mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.7, 10), wood, px, 1.85, pz); mesh(new THREE.BoxGeometry(0.6, 0.2, 0.6), stone, px, 0.1, pz); mesh(new THREE.BoxGeometry(0.6, 0.2, 0.6), wood, px, 3.75, pz);
    for (const y of [0.6, 1.8, 3.2]) { const r = mesh(new THREE.TorusGeometry(0.25, 0.04, 6, 14), brass, px, y, pz); r.rotation.x = Math.PI / 2; }
    W.obstacles.push({ x: px, z: pz, r: 0.35 });
  }
  for (const [bx, bz, ry] of [[0, 2.4, 0], [0, -2.4, 0], [2.4, 0, Math.PI / 2], [-2.4, 0, Math.PI / 2]]) { const b = mesh(new THREE.BoxGeometry(5.2, 0.22, 0.3), wood, cx + bx, 3.65, cz + bz); b.rotation.y = ry; garland(cx + bx - (ry ? 0 : 2.4), 3.5, cz + bz - (ry ? 2.4 : 0), cx + bx + (ry ? 0 : 2.4), 3.5, cz + bz + (ry ? 2.4 : 0), 10, 0.5); }
  const roof = mesh(new THREE.ConeGeometry(4.3, 1.8, 4), goldRoof, cx, 4.8, cz); roof.rotation.y = Math.PI / 4;
  mesh(new THREE.SphereGeometry(0.16, 8, 6), brass, cx, 5.8, cz); mesh(new THREE.ConeGeometry(0.1, 0.4, 6), brass, cx, 6.05, cz);

  // ---- sacred circle: 6 seats at R 4.2-5.2 around the fire (Vishwamitra due north) + Tulsi-tending sage ----
  const reed = new THREE.MeshStandardMaterial({ map: reedTex(), roughness: 1 }), spots = [];
  [[-90, 5.2], [-30, 4.4], [30, 4.8], [90, 4.2], [150, 5.0], [210, 4.5]].forEach(([deg, R]) => {
    const a = deg * Math.PI / 180, x = cx + C(a) * R, z = cz + S(a) * R;
    mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.05, 20), reed, x, 0.04, z); spots.push({ x, z, yaw: Math.atan2(cx - x, cz - z), R });
  });

  // ---- ritual props ----
  const kal = new THREE.LatheGeometry([[0.01, 0], [0.12, 0], [0.2, 0.08], [0.24, 0.22], [0.2, 0.36], [0.12, 0.42], [0.14, 0.48], [0.17, 0.54]].map(p => new THREE.Vector2(p[0], p[1])), 14);
  const coco = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.9 }), leafG = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 1 });
  for (let k = 0; k < 4; k++) {
    const a = (22.5 + 90 * k) * Math.PI / 180, x = cx + C(a) * 2.6, z = cz + S(a) * 2.6;
    mesh(kal, brass, x, 0.05, z); mesh(new THREE.SphereGeometry(0.11, 8, 6), coco, x, 0.68, z);
    for (let i = 0; i < 5; i++) { const l = mesh(new THREE.ConeGeometry(0.05, 0.3, 4), leafG, x + C(i * 1.256) * 0.12, 0.64, z + S(i * 1.256) * 0.12); l.rotation.set(S(i * 1.256) * 0.6, 0, -C(i * 1.256) * 0.6); }
  }
  const logGeo = merge([[0, 0.07, -0.15], [0, 0.07, 0], [0, 0.07, 0.15], [0, 0.2, -0.075], [0, 0.2, 0.075]].map(p => new THREE.CylinderGeometry(0.07, 0.07, 0.8, 6).rotateZ(Math.PI / 2).translate(p[0], p[1], p[2])));
  const sand = new THREE.MeshStandardMaterial({ map: T('oak'), color: 0xd8b078, roughness: 1 });
  mesh(logGeo, sand, cx - 2.9, 0, cz + 0.2); mesh(logGeo, sand, cx + 2.9, 0, cz - 0.3).rotation.y = 0.5;
  mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.16, 10), brass, cx + 0.3, 0.08, cz - 3.4);
  for (const [lx, lz, ry] of [[0.7, -3.1, 0.6], [-0.1, -3.8, -0.4]]) { const g = new THREE.Group(); g.position.set(cx + lx, 0.04, cz + lz); g.rotation.y = ry; const h = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.7, 5), copper, 0, 0.03, 0, g); h.rotation.z = Math.PI / 2; mesh(new THREE.SphereGeometry(0.06, 8, 6), copper, 0.35, 0.04, 0, g); scene.add(g); }
  const NPT = 80, petals = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), NPT), D = new THREE.Object3D(), pc = [0xff9a10, 0xff7aa8, 0xfdfdf0, 0xd8203a];
  for (let i = 0; i < NPT; i++) { const a = rng() * 6.28, r = 1.9 + rng() * 3.7; D.position.set(cx + C(a) * r, 0.095, cz + S(a) * r); D.rotation.set(0, rng() * 6.28, 0); D.scale.setScalar(0.8 + rng()); D.updateMatrix(); petals.setMatrixAt(i, D.matrix); petals.setColorAt(i, new THREE.Color(pc[i % 4])); }
  scene.add(petals);
  for (const a of [67.5, 247.5]) {          // 2 smoking brass incense burners
    const r = a * Math.PI / 180, x = cx + C(r) * 3.1, z = cz + S(r) * 3.1;
    mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.5, 8), brass, x, 0.25, z); mesh(new THREE.CylinderGeometry(0.2, 0.1, 0.14, 10), brass, x, 0.57, z); mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff6a20 }), x, 0.66, z);
    makeSmoke(scene, W, { x, y: 0.72, z, n: 16, life: 5, rise: 0.55, curl: 1.7, spread: 0.45, size: 0.55, alpha: 0.22, color: [0.88, 0.88, 0.9] });
  }
  const dl = []; for (let i = 0; i < 16; i++) dl.push({ x: cx + C(i / 16 * 6.283) * 8, z: cz + S(i / 16 * 6.283) * 8 });
  for (let i = 0; i < 8; i++) dl.push({ x: (i - 3.5) * 0.8, z: 6.6 }); makeDiyas(scene, W, dl);

  // ---- Ahuti: golden sparks arc from a sage's hand into the flames ----
  const AN = 120, AP = new Pts(scene, AN, { additive: true }), av = new Float32Array(AN * 3), al = new Float32Array(AN); let ac = 0; const pend = [];
  const ahuti = (fx, fy, fz) => {
    for (let k = 0; k < 14; k++) {
      const i = ac++ % AN, Tm = 0.7 + Math.random() * 0.25;
      AP.pos[i * 3] = fx; AP.pos[i * 3 + 1] = fy; AP.pos[i * 3 + 2] = fz;
      av[i * 3] = (cx - fx) / Tm + (Math.random() - 0.5) * 0.5; av[i * 3 + 1] = (0.9 - fy) / Tm + 0.5 * 9 * Tm; av[i * 3 + 2] = (cz - fz) / Tm + (Math.random() - 0.5) * 0.5;
      al[i] = Tm + 0.5; AP.col[i * 3] = 1; AP.col[i * 3 + 1] = 0.82; AP.col[i * 3 + 2] = 0.3; AP.size[i] = 0.12;
    }
    pend.push(0.75);
  };
  W.anim.push(dt => {
    for (let i = 0; i < AN; i++) { if (al[i] > 0) { al[i] -= dt; av[i * 3 + 1] -= 9 * dt; for (let q = 0; q < 3; q++) AP.pos[i * 3 + q] += av[i * 3 + q] * dt; AP.alpha[i] = Math.min(1, al[i] * 2); if (AP.pos[i * 3 + 1] < 0.5) al[i] = 0; } else AP.hide(i); }
    AP.flush();
    for (let i = pend.length - 1; i >= 0; i--) { pend[i] -= dt; if (pend[i] <= 0) { pend.splice(i, 1); fire.boost(1); boost = 1; } }
  });

  // ---- Ashram Entrance Torana (0,4) with marigold garlands ----
  for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.2, 0.24, 5.4, 8), wood, s * 3, 2.7, 4); mesh(new THREE.SphereGeometry(0.2, 8, 6), brass, s * 3, 5.5, 4); W.obstacles.push({ x: s * 3, z: 4, r: 0.35 }); }
  mesh(new THREE.BoxGeometry(6.8, 0.3, 0.3), wood, 0, 5.2, 4); mesh(new THREE.BoxGeometry(6.2, 0.2, 0.25), wood, 0, 4.2, 4);
  const arch = mesh(new THREE.TorusGeometry(2.6, 0.08, 6, 20, Math.PI), brass, 0, 5.2, 4);
  garland(-3, 5.0, 4, 3, 5.0, 4, 18, 0.9); garland(-3, 4.1, 4, 3, 4.1, 4, 16, 0.6);
  for (let i = 0; i < 7; i++) strand(-2.7 + i * 0.9, 4.1, 4, 0.7 + (i % 3) * 0.3, 5);
  for (const s of [-1, 1]) makeFire(scene, W, { x: s * 4.6, y: 1.1, z: 4, w: 1.0, h: 1.6, embers: 24, smoke: 6 }), mesh(new THREE.CylinderGeometry(0.5, 0.3, 1.1, 8), brass, s * 4.6, 0.55, 4);

  // ---- 4 detailed huts (door frame, woven thatch roof, marigold toran) ----
  for (const [x, z] of [[-18, -24], [16, -28], [-27, -6], [25, -2]]) {
    const yaw = Math.atan2(cx - x, cz - z), g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
    mesh(new THREE.CylinderGeometry(2.2, 2.2, 2.2, 14), wood, 0, 1.1, 0, g); mesh(new THREE.ConeGeometry(3.1, 2.4, 14), thatch, 0, 3.4, 0, g); mesh(new THREE.TorusGeometry(2.7, 0.1, 6, 24), thatch, 0, 2.3, 0, g).rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(1.0, 1.7, 0.1), new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1 }), 0, 0.85, 2.2, g);
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.16, 1.9, 0.18), wood, s * 0.6, 0.95, 2.24, g); mesh(new THREE.BoxGeometry(1.5, 0.16, 0.2), wood, 0, 1.9, 2.24, g);
    const sy = Math.sin(yaw), cy = Math.cos(yaw), wx = (lx, ly, lz) => [x + lx * cy + lz * sy, ly, z - lx * sy + lz * cy];
    for (let i = 0; i <= 7; i++) { const t = i / 7, p = wx(-0.75 + 1.5 * t, 1.85 - Math.sin(t * Math.PI) * 0.25, 2.3); MG.push(p); }
    for (let i = 0; i < 4; i++) { const p = wx(-0.5 + i * 0.33, 1.8, 2.3); strand(p[0], p[1], p[2], 0.45 + (i % 2) * 0.2, 3); }
    W.obstacles.push({ x, z, r: 2.6 });
  }

  // ---- tall flagpole with wind-rippling saffron flag ----
  const fx = 9, fz = 1; mesh(new THREE.CylinderGeometry(0.09, 0.13, 9, 8), wood, fx, 4.5, fz); mesh(new THREE.SphereGeometry(0.16, 8, 6), brass, fx, 9.1, fz); W.obstacles.push({ x: fx, z: fz, r: 0.3 });
  const fm = new THREE.MeshStandardMaterial({ map: flagTex(), side: THREE.DoubleSide, roughness: 0.9, emissive: 0x2a1000 });
  guardHook(fm, 'flag', sh => {
    const WT = { value: 0 }; fm.userData.t = WT; sh.uniforms.uTime = WT;
    sh.vertexShader = 'uniform float uTime;\n' + rpl(sh.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\nfloat fk = position.x / 2.6; transformed.z += sin(position.x * 3.2 - uTime * 4.5) * 0.22 * fk + sin(position.x * 6.0 - uTime * 7.0 + position.y * 2.0) * 0.05 * fk; transformed.y += sin(position.x * 2.0 - uTime * 3.0) * 0.06 * fk;');
  });
  const flag = mesh(new THREE.PlaneGeometry(2.6, 1.4, 14, 4).translate(1.3, 0, 0), fm, fx, 8.1, fz); flag.castShadow = false;
  W.anim.push((dt, t) => { if (fm.userData.t) fm.userData.t.value = t; });

  // ---- marigold garland beads (one InstancedMesh) ----
  const mgI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 6, 5), new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: 0x4a2200 }), MG.length), mc = [0xff9a10, 0xff7a00, 0xffc030];
  MG.forEach((p, i) => { D.position.set(p[0], p[1], p[2]); D.rotation.set(0, 0, 0); D.scale.setScalar(0.8 + rng() * 0.5); D.updateMatrix(); mgI.setMatrixAt(i, D.matrix); mgI.setColorAt(i, new THREE.Color(mc[i % 3])); });
  scene.add(mgI);

  // ---- Tulsi shrines (healing; combat.js reads W.shrines) ----
  const ringGeo = new THREE.TorusGeometry(1.1, 0.06, 6, 24), shr = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3, x = cx + C(a) * 15, z = cz + S(a) * 15;
    mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.35, 12), stone, x, 0.18, z); mesh(new THREE.ConeGeometry(0.35, 0.9, 7), new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 1 }), x, 0.8, z);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x66ff99, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.5, z); scene.add(ring);
    W.shrines.push({ pos: new THREE.Vector3(x, 0, z), pool: 60, cd: 0, ring }); W.obstacles.push({ x, z, r: 0.9 }); shr.push([x, z]);
  }
  const tx = shr[0][0] - 1.5, tz = shr[0][1] + 1.4;
  W.ritual = { center: { x: cx, z: cz }, spots, tulsi: { x: tx, z: tz, yaw: Math.atan2(shr[0][0] - tx, shr[0][1] - tz) }, ahuti };
}
