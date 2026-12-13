// World: sky, Dynamic Atmosphere, 4 story zones, golden paths, forest/flora, living Ashram, water + falls, Obsidian Gate. (Phase 3.5 modularised.)
import * as THREE from 'three';
import { A, TEX_DEFS } from './assets.js';
import { audio } from './audio.js';
import { T, rep, pbr, rockGeo, fadeTex, makeRng, WIND, PT_SCALE, validateShaders } from './gfx.js';
import { SKY, buildSky, buildRays, buildMotes } from './skyfx.js';
import { buildWater } from './water.js';
import { buildFlora } from './flora.js';
import { buildAshram } from './ashram.js';
import { buildDressing } from './dressing.js';
import { makeFire } from './fire.js';
import { heightAt, surfY, normalAt, GROUND_SIZE, GROUND_SEG } from './terrain.js';

// Phase 2 needs these extra textures (flags are read when main.js calls loadAssets, after all modules evaluate).
['path', 'gorge', 'redSandstone', 'volcanic', 'slate', 'water'].forEach(k => { TEX_DEFS[k].core = 1; });

export const ZONES = { ashram: [0, -10], glade: [110, -20], banyan: [-125, -45], falls: [-10, -210] };

const M = o => new THREE.MeshStandardMaterial(o);

export const PRE = {
  dawn:    { top: 0xe8833a, hor: 0xffd08a, fog: 0xffc98a, fogD: 0.006, sunCol: 0xffb060, sunI: 1.1,  hemiI: 0.55, elev: 0.2 },
  mist:    { top: 0x7fc8c0, hor: 0xdff5e0, fog: 0xcfeedd, fogD: 0.010, sunCol: 0xfff1c9, sunI: 1.2,  hemiI: 0.8,  elev: 0.6 },
  eclipse: { top: 0x1b0a2e, hor: 0x8a1020, fog: 0x3a0e1c, fogD: 0.014, sunCol: 0x802020, sunI: 0.25, hemiI: 0.25, elev: 0.5 },
  storm:   { top: 0x0d1033, hor: 0x3a2a6e, fog: 0x1c1840, fogD: 0.016, sunCol: 0x6070c0, sunI: 0.35, hemiI: 0.3,  elev: 0.45 },
  newdawn: { top: 0xffb36b, hor: 0xfff0b8, fog: 0xffe2a8, fogD: 0.005, sunCol: 0xffd890, sunI: 1.5,  hemiI: 0.7,  elev: 0.25 }
};

class Atmosphere {
  constructor(apply) { this.apply = apply; this.name = 'dawn'; this.cur = this.make('dawn'); this.from = this.cur; this.to = this.cur; this.t = 1; this.dur = 1; }
  make(n) { const p = PRE[n]; return { top: new THREE.Color(p.top), hor: new THREE.Color(p.hor), fog: new THREE.Color(p.fog), sunCol: new THREE.Color(p.sunCol), fogD: p.fogD, sunI: p.sunI, hemiI: p.hemiI, elev: p.elev }; }
  clone(s) { return { top: s.top.clone(), hor: s.hor.clone(), fog: s.fog.clone(), sunCol: s.sunCol.clone(), fogD: s.fogD, sunI: s.sunI, hemiI: s.hemiI, elev: s.elev }; }
  set(n, dur = 4) { if (!PRE[n]) return; this.name = n; this.from = this.clone(this.cur); this.to = this.make(n); this.t = 0; this.dur = Math.max(0.01, dur); }
  update(dt) {
    this.t = Math.min(1, this.t + dt / this.dur);
    const k = this.t * this.t * (3 - 2 * this.t), f = this.from, o = this.to, c = this.cur;
    c.top.copy(f.top).lerp(o.top, k); c.hor.copy(f.hor).lerp(o.hor, k); c.fog.copy(f.fog).lerp(o.fog, k); c.sunCol.copy(f.sunCol).lerp(o.sunCol, k);
    c.fogD = f.fogD + (o.fogD - f.fogD) * k; c.sunI = f.sunI + (o.sunI - f.sunI) * k; c.hemiI = f.hemiI + (o.hemiI - f.hemiI) * k; c.elev = f.elev + (o.elev - f.elev) * k;
    this.apply(c);
  }
}

// ---------- geometry helpers ----------
function cragGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.22 * Math.sin(x * 2.3 + seed) * Math.cos(z * 2.1 + seed * 1.3) + 0.12 * Math.sin(x * 6 + y * 5 + seed * 2) + 0.06 * Math.sin(z * 11 + y * 9 + seed);
    const ty = y + 0.07 * Math.sin(y * 14 + seed);
    p.setXYZ(i, x * n, ty * (1 + 0.1 * Math.abs(Math.sin(x * 3 + seed))), z * n);
  }
  g.computeVertexNormals(); return g;
}
function runeTex(ring) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineCap = 'round'; x.translate(128, 128);
  if (ring) { x.beginPath(); x.arc(0, 0, 120, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 84, 0, 7); x.stroke(); }
  const r2 = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 12; i++) {
    x.save(); x.rotate(i / 12 * Math.PI * 2); x.translate(0, -102); x.beginPath(); x.moveTo(0, -12); x.lineTo((r2() - 0.5) * 22, 0); x.lineTo((r2() - 0.5) * 22, 12); x.moveTo(-8, 4); x.lineTo(8, -4); x.stroke(); x.restore();
  }
  return new THREE.CanvasTexture(c);
}
function ribbon(pts, w) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = -dz * w / 2, nz = dx * w / 2, p = pts[i], v = i / (pts.length - 1);
    pos.push(p.x + nx, surfY(p.x + nx, p.z + nz) + 0.07, p.z + nz, p.x - nx, surfY(p.x - nx, p.z - nz) + 0.07, p.z - nz); uv.push(0, v, 1, v);   // Phase 3.6a: path hugs the hills
    if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildWorld(scene) {
  const rng = makeRng(1337);
  const W = { obstacles: [], shrines: [], flick: [], anim: [], half: 275, flash: 0, nextBolt: 6, sunDir: SKY.sunDir, waypoint: null, an: 'dawn', camPos: new THREE.Vector3(0, 5, 20) };
  const V = (x, z) => new THREE.Vector3(x, 0, z);
  W.zones = { ashram: V(...ZONES.ashram), glade: V(...ZONES.glade), banyan: V(...ZONES.banyan), falls: V(...ZONES.falls) };
  W.zoneAt = p => { let best = 'forest', bd = 45; for (const k in W.zones) { const d = Math.hypot(p.x - W.zones[k].x, p.z - W.zones[k].z); if (d < bd) { bd = d; best = k; } } return best; };
  // Dry stone causeway over the Thunder Falls pool (deck: centre x = -10, 6.2 wide, z from -251 to -197, top surface at y = 0.3).
  // water.js uses onBridge to keep the bridge dry (no splashes); main.js uses groundY so Rama walks on top of the stone.
  W.onBridge = (x, z) => Math.abs(x + 10) < 3.2 && z > -251 && z < -197;
  // Phase 3.6a: rolling terrain. heightAt = analytic field; groundY = height of the rendered ground triangles (0.3 on the bridge deck).
  W.heightAt = heightAt; W.surfY = surfY; W.normalAt = normalAt;
  W.groundY = (x, z) => (W.onBridge(x, z) ? 0.3 : surfY(x, z));
  scene.fog = new THREE.FogExp2(0xffc98a, 0.006);
  const glow = A.glow;

  // ---- Sky (sun disc / Mie halo / FBM clouds / stars), lights ----
  const sky = buildSky(scene), rays = buildRays(scene), motes = buildMotes(scene);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6a5236, 0.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -60; sc.right = sc.top = 60; sc.near = 1; sc.far = 300; sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target); W.sun = sun; W.hemi = hemi;
  const boltLight = new THREE.PointLight(0xaabbff, 0, 220); boltLight.position.set(-10, 45, -235); scene.add(boltLight);
  W.atmosphere = new Atmosphere(c => {
    SKY.top.copy(c.top); SKY.hor.copy(c.hor); SKY.sunCol.copy(c.sunCol); SKY.light.value = Math.max(0.15, Math.min(1, c.sunI / 1.4));
    scene.fog.color.copy(c.fog); scene.fog.density = c.fogD;
    sun.color.copy(c.sunCol); sun.intensity = c.sunI; hemi.intensity = Math.max(0.38, c.hemiI); hemi.color.copy(c.hor);
    hemi.groundColor.setRGB(0.24 + c.hor.r * 0.3, 0.19 + c.hor.g * 0.22, 0.13 + c.hor.b * 0.16);   // never crush shadows to pitch black
    SKY.sunDir.set(Math.cos(c.elev) * 0.8, Math.sin(c.elev), -Math.cos(c.elev) * 0.6).normalize();
  });
  W.atmosphere.update(0.016);
  W.setAtmosphere = (n, d = 4) => { W.atmosphere.set(n, d); audio.setAct(n); };

  // ---- Ground + meadow discs (lush grass albedo/normal) ----
  // Rolling terrain: 660 x 660, 140 x 140 cells, every vertex y = heightAt(x, z), height-tinted vertex colours, recomputed normals.
  const gg = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE, GROUND_SEG, GROUND_SEG); gg.rotateX(-Math.PI / 2);
  { const p = gg.attributes.position, col = new Float32Array(p.count * 3), c1 = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), h = heightAt(x, z); p.setY(i, h);
      const sl = Math.hypot(heightAt(x + 2, z) - heightAt(x - 2, z), heightAt(x, z + 2) - heightAt(x, z - 2)) / 4;
      const val = Math.min(1, Math.max(0, -h / 1.8)), top = Math.min(1, Math.max(0, (h - 2.5) / 4.5)), earth = Math.min(1, sl * 1.6);
      c1.setRGB(0.92 - 0.2 * val + 0.2 * top + 0.12 * earth, 1.0 + 0.08 * val - 0.08 * top - 0.12 * earth, 0.88 - 0.1 * val - 0.12 * top - 0.12 * earth);   // valleys: richer moss, crests: sun-warmed earth
      col[i * 3] = c1.r; col[i * 3 + 1] = c1.g; col[i * 3 + 2] = c1.b;
    }
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); p.needsUpdate = true; gg.computeVertexNormals(); }
  const ground = new THREE.Mesh(gg, M({ map: rep('floor', 58, 58), normalMap: rep('floorN', 58, 58), roughness: 1, color: 0x9aa27a, vertexColors: true }));
  ground.receiveShadow = true; scene.add(ground); W.ground = ground;
  // Meadow / mud discs follow the terrain (ring geometry with every vertex lifted onto the ground surface).
  const disc = (r, y, mat, x, z) => {
    const g = new THREE.RingGeometry(0.01, r, 56, Math.max(8, Math.round(r / 2.2))); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, surfY(x + p.getX(i), z + p.getZ(i)) + y + 0.03);
    p.needsUpdate = true; g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.position.set(x, 0, z); m.receiveShadow = true; scene.add(m); return m;
  };
  const polyMat = o => M({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, ...o });
  const soft = o => polyMat({ transparent: true, alphaMap: fadeTex(), ...o });
  disc(58, 0.015, soft({ map: rep('grass', 22, 22), normalMap: rep('grassN', 22, 22), color: 0xc4d4a0 }), ZONES.ashram[0], ZONES.ashram[1]);
  disc(30, 0.03, polyMat({ map: T('mud') }), ZONES.ashram[0], ZONES.ashram[1]);
  disc(46, 0.03, soft({ map: rep('grass', 16, 16), normalMap: rep('grassN', 16, 16), color: 0xd8f0b0 }), ZONES.glade[0], ZONES.glade[1]);
  disc(42, 0.03, polyMat({ map: rep('volcanic', 8, 8), normalMap: rep('volcanicN', 8, 8), color: 0x8a8480 }), ZONES.banyan[0], ZONES.banyan[1]);

  // ---- Golden pilgrimage paths ----
  const pathPts = [], paths = [];
  const makePath = (to, back, seed) => {
    const from = ZONES.ashram, dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const s0 = 27, s1 = L - back, pts = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30, d = s0 + (s1 - s0) * t, off = Math.sin(t * 9 + seed) * 3 * Math.sin(Math.PI * t);
      pts.push(V(from[0] + ux * d - uz * off, from[1] + uz * d + ux * off));
    }
    pts.forEach(p => pathPts.push(p)); paths.push(pts);
    const m = new THREE.Mesh(ribbon(pts, 4.5), M({ map: T('path'), color: 0xe0b860, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.receiveShadow = true; scene.add(m);
  };
  makePath(ZONES.glade, 14, 0.5); makePath([-122, -42], 9, 2.1); makePath([-10, -198], 0, 4.2);
  const dense = [];
  paths.forEach(pts => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(a.distanceTo(b) / 1.2)); for (let k = 0; k < n; k++) dense.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }); } });

  // ---- Water (pond, pool, plunge pool, falls, koi, splash) ----
  buildWater(scene, W, rng);

  // ---- Forest, ground cover, boulders, logs ----
  buildFlora(scene, W, { rng, ZONES, dense, water: W.water });

  // ---- Natural perimeter ring of rock ridges ----
  const rg = [1, 2, 3, 4].map(rockGeo), rockMat = pbr('rock', 2, 2, { color: 0xb0b0a0 });
  for (let i = 0; i < 96; i++) {
    const a = i / 96 * Math.PI * 2 + rng() * 0.04, r = 284 + rng() * 14, m = new THREE.Mesh(rg[i % 4], rockMat);
    const sx = 10 + rng() * 10, sy = 9 + rng() * 14, sz = 10 + rng() * 10;
    m.scale.set(sx, sy, sz); m.position.set(Math.cos(a) * r, heightAt(Math.cos(a) * r, Math.sin(a) * r) + sy * 0.3, Math.sin(a) * r); m.rotation.y = rng() * 6.28; m.castShadow = m.receiveShadow = true; scene.add(m);
    W.obstacles.push({ x: m.position.x, z: m.position.z, r: sx * 0.8 });
  }

  // ================= ZONE 1: Siddhashrama (living ashram) =================
  buildAshram(scene, W, { rng, ZONES });
  buildDressing(scene, W, { rng, paths, ZONES, water: W.water });

  // ================= ZONE 2: Whispering Lotus Glade =================
  const [gx, gz] = ZONES.glade;
  const pad = M({ color: 0x2f8a3a, roughness: 0.8, side: THREE.DoubleSide }), padG = new THREE.CircleGeometry(0.8, 10).rotateX(-Math.PI / 2);
  const petal = M({ color: 0xff7aa8, emissive: 0x802040, roughness: 0.6 }), petG = new THREE.ConeGeometry(0.28, 0.55, 6);
  const lotus = [];   // 22 pads + blossoms, bobbed in W.anim so the pond's wave swells never clip over them
  for (let i = 0; i < 22; i++) {
    const a = rng() * 6.28, r = Math.sqrt(rng()) * 11, x = gx - 4 + Math.cos(a) * r, z = gz + 4 + Math.sin(a) * r;
    const p = new THREE.Mesh(padG, pad); p.position.set(x, 0.25, z); p.scale.setScalar(0.8 + rng() * 0.9); scene.add(p); W.flowerSpots.push([x, z]);
    let f = null;
    if (i % 3 === 0) { f = new THREE.Mesh(petG, petal); f.position.set(x, 0.52, z); scene.add(f); }
    lotus.push({ p, f, x });
  }
  W.anim.push((dt, t) => {
    for (const l of lotus) { const y = 0.25 + Math.sin(l.x * 0.8 + t * 1.3) * 0.025; l.p.position.y = y; if (l.f) l.f.position.y = y + 0.27; }
  });
  const sand = pbr('sandstone', 2, 2, { color: 0xd8c098 });
  for (let i = 0; i < 10; i++) {
    if (i === 3) continue;
    const a = i / 10 * Math.PI * 2 + 0.2, x = gx + Math.cos(a) * 27, z = gz + Math.sin(a) * 27, h = 4 + rng() * 5;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.25, h, 10), sand); p.position.set(x, h / 2, z); p.castShadow = p.receiveShadow = true; scene.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.5, 2.8), sand); cap.position.set(x, h + 0.25, z); cap.castShadow = true; scene.add(cap);
    W.obstacles.push({ x, z, r: 1.3 });
  }
  for (let i = 0; i < 6; i++) { const a = rng() * 6.28, r = 14 + rng() * 14, b = new THREE.Mesh(new THREE.BoxGeometry(3, 1.1, 1.2), sand); b.position.set(gx + Math.cos(a) * r, 0.5, gz + Math.sin(a) * r); b.rotation.y = rng() * 3; b.castShadow = true; scene.add(b); W.obstacles.push({ x: b.position.x, z: b.position.z, r: 1.4 }); }
  const mist = (x, z, color, op, n2) => { for (let i = 0; i < n2; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, opacity: op, transparent: true, depthWrite: false })); s.scale.setScalar(20 + rng() * 14); s.position.set(x + (rng() - 0.5) * 50, 2.5 + rng() * 3, z + (rng() - 0.5) * 50); scene.add(s); } };
  mist(gx, gz, 0xfff5d0, 0.2, 10);

  // ================= ZONE 3: The Scorched Banyan =================
  const [bx, bz] = ZONES.banyan;
  const char = pbr('bark', 1, 1, { color: 0x3a2e28 });
  const limb = (parent, len, r0, r1, rx, rz, y) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 6).translate(0, len / 2, 0), char); m.position.y = y; m.rotation.set(rx, 0, rz); m.castShadow = true; parent.add(m); return m; };
  const gnarled = (x, z, s) => {
    const g = new THREE.Group(); g.position.set(x, surfY(x, z), z); g.scale.setScalar(s); g.rotation.y = rng() * 6;
    limb(g, 6, 0.9, 0.4, 0.08 * (rng() - 0.5) * 4, 0.12, 0);
    for (let i = 0; i < 4; i++) { const b = limb(g, 3 + rng() * 2, 0.25, 0.08, 0.5 + rng() * 0.8, 0, 4.5 + rng()); b.rotation.y = i * 1.6 + rng(); b.rotation.order = 'YXZ'; }
    scene.add(g); W.obstacles.push({ x, z, r: 0.9 * s });
  };
  for (let i = 0; i < 11; i++) { const a = rng() * 6.28, r = 16 + rng() * 22; gnarled(bx + Math.cos(a) * r, bz + Math.sin(a) * r, 0.9 + rng() * 0.6); }
  { const g = new THREE.Group(); g.position.set(bx - 14, 0, bz - 8);
    limb(g, 11, 2.6, 1.6, 0, 0.04, 0);
    for (let i = 0; i < 6; i++) { const b = limb(g, 9 + rng() * 3, 1, 0.3, 0.9, 0, 9); b.rotation.order = 'YXZ'; b.rotation.y = i / 6 * 6.28; }
    for (let i = 0; i < 16; i++) { const a = rng() * 6.28, r = 3 + rng() * 6, m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 8, 5).translate(0, -4, 0), char); m.position.set(Math.cos(a) * r, 8.5, Math.sin(a) * r); g.add(m); }
    scene.add(g); W.obstacles.push({ x: bx - 14, z: bz - 8, r: 2.8 }); }
  const basalt = pbr('volcanic', 1, 3, { color: 0x6a6460, roughness: 0.7 });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28 + 0.4, r = 26 + rng() * 5, h = 7 + rng() * 6, x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, h, 6), basalt); m.position.set(x, surfY(x, z) + h / 2, z); m.rotation.y = rng() * 3; m.castShadow = true; scene.add(m); W.obstacles.push({ x, z, r: 1.9 });
  }
  const ax = bx + 3, az = bz + 3, stone = pbr('sandstone', 2, 2);
  const altar = new THREE.Group(); altar.position.set(ax, 0, az); scene.add(altar);
  const aBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.6, 10), stone); aBase.position.y = 0.3; const aPil = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 1.4, 8), stone); aPil.position.y = 1.3;
  const aTop = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.9, 0.35, 8), stone); aTop.position.y = 2.1; aBase.castShadow = aPil.castShadow = true; altar.add(aBase, aPil, aTop);
  const wardMat = new THREE.MeshBasicMaterial({ map: runeTex(true), color: 0xff8a30, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ward = new THREE.Mesh(new THREE.CircleGeometry(5, 40), wardMat); ward.rotation.x = -Math.PI / 2; ward.position.y = 0.08; altar.add(ward);
  const wardLight = new THREE.PointLight(0xff8a30, 1.2, 22); wardLight.position.y = 3; altar.add(wardLight);
  W.altar = { pos: new THREE.Vector3(ax, 0, az), state: 'dormant' };
  W.setAltar = s => { W.altar.state = s; const c = s === 'lit' ? 0xffe080 : s === 'black' ? 0x7a1030 : 0xff8a30; wardMat.color.setHex(c); wardLight.color.setHex(c); };
  W.obstacles.push({ x: ax, z: az, r: 2.4 });
  W.anim.push((dt, t) => { ward.rotation.z += dt * 0.25; wardMat.opacity = 0.65 + Math.sin(t * 3) * 0.2; });
  mist(bx, bz, 0x8a5a58, 0.22, 10);
  W.zones.banyanAltar = W.altar.pos;

  // ================= ZONE 4: Thunder Falls & The Obsidian Gate =================
  const cragMats = [M({ map: rep('rock', 3, 3), normalMap: rep('rockN', 3, 3), color: 0xb8c0a8, roughness: 1 }), M({ map: rep('gorge', 3, 3), color: 0xa0a0a0, roughness: 1 })];
  const cg = [11, 22, 33, 44].map(cragGeo);
  const cliff = (x, z, w, h, d, seed) => {
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(cg[(seed + k) % 4], cragMats[k % 2]);
      m.scale.set(w * (1 - k * 0.17), h * 0.5, d * (1 - k * 0.14)); m.position.set(x + (rng() - 0.5) * 5, h * 0.3 + k * h * 0.5, z + (rng() - 0.5) * 4); m.rotation.y = rng() * 6;
      m.castShadow = m.receiveShadow = true; scene.add(m);
      if (k < 2) W.obstacles.push({ x: m.position.x, z: m.position.z, r: w * 0.72 });
    }
  };
  cliff(-62, -238, 26, 30, 24, 0); cliff(42, -238, 24, 28, 22, 1); cliff(-48, -270, 36, 44, 22, 2); cliff(28, -270, 34, 38, 22, 3);
  // causeway across the pool
  const bridgeMat = pbr('sandstone', 1, 8, { color: 0xd8c098 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.4, 54), bridgeMat); deck.position.set(-10, 0.1, -224); deck.receiveShadow = deck.castShadow = true; scene.add(deck);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.5, 0.5), bridgeMat); p.position.set(-10 + s * 2.9, 0.9, -199 - i * 6); p.castShadow = true; scene.add(p); }
  for (let i = 0; i < 4; i++) { const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3, 1.4), bridgeMat); pier.position.set(-10 + (i % 2 ? 2.4 : -2.4), -1.2, -212 - Math.floor(i / 2) * 20); scene.add(pier); }
  // Obsidian Gate
  const gateG = new THREE.Group(); scene.add(gateG);
  const obs = M({ map: rep('slate', 1, 4), color: 0x2a2a38, roughness: 0.35, metalness: 0.35 });
  const gz2 = -256;
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(6, 34, 6), obs); p.position.set(-10 + s * 10, 17, gz2); p.castShadow = true; gateG.add(p); W.obstacles.push({ x: -10 + s * 10, z: gz2, r: 3.8 }); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(26, 5, 6), obs); lintel.position.set(-10, 36.5, gz2); lintel.castShadow = true; gateG.add(lintel);
  const runeMat = new THREE.MeshBasicMaterial({ map: runeTex(false), color: 0xff6a20, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), runeMat); for (let k = 0; k < 7; k++) { const rr = r.clone(); rr.position.set(-10 + s * 10, 4 + k * 4.2, gz2 + 3.05); gateG.add(rr); } }
  const lr = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.2), runeMat); lr.position.set(-10, 36.5, gz2 + 3.05); gateG.add(lr);
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(14, 31), new THREE.MeshBasicMaterial({ color: 0x14040a, transparent: true, opacity: 0.96, side: THREE.DoubleSide }));
  portal.position.set(-10, 15.5, gz2); gateG.add(portal);
  [-1, 1].forEach(s => {   // braziers: shader flames + embers + smoke (no PointLight)
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.6, 1.4, 8), obs); br.position.set(-10 + s * 6, 0.7, gz2 + 8); gateG.add(br);
    makeFire(scene, W, { x: -10 + s * 6, y: 1.4, z: gz2 + 8, w: 1.4, h: 2.4, tint: 0xff6a50, embers: 28, smoke: 7, smokeCol: [0.34, 0.3, 0.4] });
  });
  const gateLight = new THREE.PointLight(0xff3a20, 1.6, 40); gateLight.position.set(-10, 6, gz2 + 6); scene.add(gateLight);
  for (const x of [-14, -10, -6]) W.obstacles.push({ x, z: gz2, r: 2.4, gate: true });
  W.gate = { open: false, portal, runeMat, pos: new THREE.Vector3(-10, 0, gz2) };
  W.openGate = () => { W.gate.open = true; portal.visible = false; W.obstacles = W.obstacles.filter(o => !o.gate); };
  W.closeGate = () => { W.gate.open = false; portal.visible = true; for (const x of [-14, -10, -6]) W.obstacles.push({ x, z: gz2, r: 2.4, gate: true }); };
  W.anim.push((dt, t) => { runeMat.opacity = 0.65 + Math.sin(t * 2.2) * 0.25; });
  W.zones.bridge = V(-10, -198); W.zones.gate = V(-10, gz2 + 6);

  // ---- API ----
  W.resolve = (pos, r) => {
    for (const o of W.obstacles) { const dx = pos.x - o.x, dz = pos.z - o.z, m = o.r + r, d2 = dx * dx + dz * dz; if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2), k = (m - d) / d; pos.x += dx * k; pos.z += dz * k; } }
    const rr = Math.hypot(pos.x, pos.z); if (rr > W.half) { pos.x *= W.half / rr; pos.z *= W.half / rr; }
  };
  W.followCamera = cam => {
    sky.mesh.position.copy(cam.position); W.camPos.copy(cam.position);
    PT_SCALE.value = innerHeight * Math.min(devicePixelRatio || 1, 2) * 0.5 / Math.tan(cam.fov * Math.PI / 360);
  };
  W.validate = (renderer, cam) => validateShaders(renderer, scene, cam);
  let rayVis = 0;
  W.update = (dt, t, pp) => {
    W.atmosphere.update(dt);
    const an = W.an = W.atmosphere.name; WIND.value = t;
    W.flick.forEach(f => f(t)); W.anim.forEach(f => f(dt, t));
    W.shrines.forEach(s => { let o = 0.2 + 0.65 * (s.pool / 60); if (an === 'eclipse') o *= Math.random() < 0.3 ? 0.15 : 0.9; s.ring.material.opacity = o; s.ring.position.y = 0.5 + Math.sin(t * 2 + s.pos.x) * 0.05; });
    sky.update(dt, t, an); motes.update(dt, t, pp, an);
    rayVis += ((an === 'dawn' || an === 'mist' || an === 'newdawn' ? 1 : 0) - rayVis) * Math.min(1, dt * 1.2); rays.update(dt, t, pp, W.camPos, rayVis);
    if (an === 'storm') { W.nextBolt -= dt; if (W.nextBolt <= 0) { W.flash = 1; W.nextBolt = 4 + Math.random() * 5; audio.thunder(); } }
    W.flash *= Math.exp(-6 * dt);
    hemi.intensity += W.flash * 1.6; boltLight.intensity = W.flash * 9;
    sun.position.copy(pp).addScaledVector(W.sunDir, 100); sun.target.position.copy(pp);
  };
  return W;
}
