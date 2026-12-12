// World: sky dome, Dynamic Atmosphere Controller, 4 story zones, golden pilgrimage paths, sculpted crags, Obsidian Gate.
import * as THREE from 'three';
import { A, TEX_DEFS } from './assets.js';
import { audio } from './audio.js';

// Phase 2 needs these extra textures (flags are read when main.js calls loadAssets, after all modules evaluate).
['path', 'gorge', 'redSandstone', 'volcanic', 'slate', 'water'].forEach(k => { TEX_DEFS[k].core = 1; });

export const ZONES = { ashram: [0, -10], glade: [110, -20], banyan: [-125, -45], falls: [-10, -210] };

const rng = (s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(1337);
const T = k => A.tex[k] || null;
const M = o => new THREE.MeshStandardMaterial(o);
const rep = (t, x, y) => { if (!t) return null; const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); return c; };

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
function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.28 * Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 1.7) + 0.18 * Math.sin(y * 5 + seed * 2.3);
    p.setXYZ(i, x * n, y * n, z * n);
  }
  g.computeVertexNormals(); return g;
}
// Layered, vertex-displaced sculpted crag (terraced strata + 3 noise octaves)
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
function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
function rangoliTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'); x.translate(256, 256);
  const cols = ['#ff4d6d', '#ffd24a', '#ffffff', '#ff9a2e', '#7be8b8'];
  for (let r = 0; r < 5; r++) { const R = 240 - r * 44; x.fillStyle = cols[r]; for (let i = 0; i < 12; i++) { x.save(); x.rotate(i / 12 * Math.PI * 2); x.beginPath(); x.ellipse(R * 0.68, 0, R * 0.3, R * 0.11, 0, 0, 7); x.fill(); x.restore(); } }
  x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill();
  return new THREE.CanvasTexture(c);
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
function stripTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d'); x.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 38; i++) { x.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.5})`; x.fillRect(Math.random() * 128, 0, 2 + Math.random() * 6, 256); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function ribbon(pts, w) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = -dz * w / 2, nz = dx * w / 2, p = pts[i], v = i / (pts.length - 1);
    pos.push(p.x + nx, 0.05, p.z + nz, p.x - nx, 0.05, p.z - nz); uv.push(0, v, 1, v);
    if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildWorld(scene) {
  const W = { obstacles: [], shrines: [], flick: [], anim: [], half: 275, flash: 0, nextBolt: 6, sunDir: new THREE.Vector3(0.7, 0.3, -0.5), waypoint: null };
  const V = (x, z) => new THREE.Vector3(x, 0, z);
  W.zones = { ashram: V(...ZONES.ashram), glade: V(...ZONES.glade), banyan: V(...ZONES.banyan), falls: V(...ZONES.falls) };
  W.zoneAt = p => { let best = 'forest', bd = 45; for (const k in W.zones) { const d = Math.hypot(p.x - W.zones[k].x, p.z - W.zones[k].z); if (d < bd) { bd = d; best = k; } } return best; };
  scene.fog = new THREE.FogExp2(0xffc98a, 0.006);
  const soft = softTex();

  // ---- Sky, sun, lights ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 hor;varying vec3 vP;void main(){float h=normalize(vP).y;float t=pow(clamp(h,0.,1.),.55);gl_FragColor=vec4(mix(hor,top,t),1.);}'
  }));
  sky.renderOrder = -1; scene.add(sky);
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 12), new THREE.MeshBasicMaterial({ fog: false })); scene.add(sunMesh);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x3a2a18, 0.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -60; sc.right = sc.top = 60; sc.near = 1; sc.far = 300; sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target); W.sun = sun; W.hemi = hemi;
  const boltLight = new THREE.PointLight(0xaabbff, 0, 220); boltLight.position.set(-10, 45, -235); scene.add(boltLight);

  W.atmosphere = new Atmosphere(c => {
    sky.material.uniforms.top.value.copy(c.top); sky.material.uniforms.hor.value.copy(c.hor);
    scene.fog.color.copy(c.fog); scene.fog.density = c.fogD;
    sun.color.copy(c.sunCol); sun.intensity = c.sunI; hemi.intensity = c.hemiI; hemi.color.copy(c.hor);
    sunMesh.material.color.copy(c.sunCol);
    W.sunDir.set(Math.cos(c.elev) * 0.8, Math.sin(c.elev), -Math.cos(c.elev) * 0.6).normalize();
  });
  W.atmosphere.update(0.016);
  W.setAtmosphere = (n, d = 4) => { W.atmosphere.set(n, d); audio.setAct(n); };

  // ---- Ground ----
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), M({ map: T('floor'), normalMap: T('floorN'), roughness: 1, color: 0x9aa27a }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const disc = (r, y, mat) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 56), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; scene.add(m); return m; };
  const polyMat = o => M({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, ...o });
  disc(30, 0.03, polyMat({ map: T('mud') })).position.set(ZONES.ashram[0], 0.03, ZONES.ashram[1]);
  disc(40, 0.03, polyMat({ map: rep(T('floor'), 8, 8), color: 0x6fe08a })).position.set(ZONES.glade[0], 0.03, ZONES.glade[1]);
  disc(42, 0.03, polyMat({ map: rep(T('volcanic'), 8, 8), color: 0x8a8480 })).position.set(ZONES.banyan[0], 0.03, ZONES.banyan[1]);

  // ---- Golden pilgrimage paths ----
  const pathPts = [];
  const makePath = (to, back, seed) => {
    const from = ZONES.ashram, dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const s0 = 27, s1 = L - back, pts = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30, d = s0 + (s1 - s0) * t, off = Math.sin(t * 9 + seed) * 3 * Math.sin(Math.PI * t);
      pts.push(V(from[0] + ux * d - uz * off, from[1] + uz * d + ux * off));
    }
    pts.forEach(p => pathPts.push(p));
    const m = new THREE.Mesh(ribbon(pts, 4.5), M({ map: T('path'), color: 0xe0b860, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.receiveShadow = true; scene.add(m);
  };
  makePath(ZONES.glade, 14, 0.5); makePath([-122, -42], 9, 2.1); makePath([-10, -198], 0, 4.2);

  // ---- Forest (instanced) ----
  const N = 190, dummy = new THREE.Object3D();
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 5, 6).translate(0, 2.5, 0), M({ map: T('bark'), roughness: 1 }), N);
  const canopy = new THREE.InstancedMesh(new THREE.ConeGeometry(3, 6, 7).translate(0, 7, 0), M({ color: 0xffffff, roughness: 1, flatShading: true }), N);
  trunks.castShadow = canopy.castShadow = true;
  const col = new THREE.Color(); let n = 0, tries = 0;
  while (n < N && tries++ < 8000) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 262, x = Math.cos(a) * r, z = Math.sin(a) * r;
    let ok = Math.hypot(x - ZONES.ashram[0], z - ZONES.ashram[1]) > 42;
    for (const k of ['glade', 'banyan']) if (Math.hypot(x - ZONES[k][0], z - ZONES[k][1]) < 46) ok = false;
    if (z < -180 && Math.abs(x + 15) < 90) ok = false;
    for (let i = 0; ok && i < pathPts.length; i += 2) if (Math.hypot(x - pathPts[i].x, z - pathPts[i].z) < 5.5) ok = false;
    if (!ok) continue;
    const s = 0.8 + rng() * 0.6;
    dummy.position.set(x, 0, z); dummy.scale.setScalar(s); dummy.rotation.y = rng() * 6.28; dummy.updateMatrix();
    trunks.setMatrixAt(n, dummy.matrix); canopy.setMatrixAt(n, dummy.matrix);
    canopy.setColorAt(n, col.setHSL(0.28 + rng() * 0.05, 0.45, 0.2 + rng() * 0.1));
    W.obstacles.push({ x, z, r: 0.8 * s }); n++;
  }
  trunks.count = canopy.count = n; scene.add(trunks, canopy);

  // ---- Natural perimeter ring of rock ridges (no invisible wall) ----
  const rg = [1, 2, 3, 4].map(rockGeo);
  const rockMat = M({ map: T('rock'), normalMap: T('rockN'), roughness: 1, color: 0xb0b0a0 });
  for (let i = 0; i < 96; i++) {
    const a = i / 96 * Math.PI * 2 + rng() * 0.04, r = 284 + rng() * 14, m = new THREE.Mesh(rg[i % 4], rockMat);
    const sx = 10 + rng() * 10, sy = 9 + rng() * 14, sz = 10 + rng() * 10;
    m.scale.set(sx, sy, sz); m.position.set(Math.cos(a) * r, sy * 0.3, Math.sin(a) * r); m.rotation.y = rng() * 6.28; m.castShadow = m.receiveShadow = true; scene.add(m);
    W.obstacles.push({ x: m.position.x, z: m.position.z, r: sx * 0.8 });
  }

  // ================= ZONE 1: Siddhashrama Clearing =================
  const [cx, cz] = ZONES.ashram;
  const stone = M({ map: T('sandstone'), roughness: 1 });
  const fire = new THREE.Group(); fire.position.set(cx, 0, cz); scene.add(fire);
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.5, 14), stone); pit.position.y = 0.25; pit.castShadow = pit.receiveShadow = true; fire.add(pit);
  const flames = [];
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.7 - i * 0.15, 2.2 - i * 0.3, 8), new THREE.MeshBasicMaterial({ color: [0xff5a10, 0xff9a20, 0xffe060][i], transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); f.position.y = 1.3 + i * 0.1; fire.add(f); flames.push(f); }
  const fireLight = new THREE.PointLight(0xff8a30, 2, 28); fireLight.position.set(cx, 2.2, cz); scene.add(fireLight);
  W.flick.push(t => { fireLight.intensity = 2 + Math.sin(t * 17) * 0.3 + Math.sin(t * 5.3) * 0.3; flames.forEach((f, i) => { f.scale.set(1 + Math.sin(t * 9 + i) * 0.08, 1 + Math.sin(t * 13 + i * 2) * 0.15, 1); }); });
  W.obstacles.push({ x: cx, z: cz, r: 1.7 });
  const rang = new THREE.Mesh(new THREE.CircleGeometry(5.5, 48), new THREE.MeshBasicMaterial({ map: rangoliTex(), transparent: true, opacity: 0.95, depthWrite: false }));
  rang.rotation.x = -Math.PI / 2; rang.position.set(cx, 0.06, cz + 5.5); scene.add(rang);
  const diyaBase = M({ color: 0xb5532a, roughness: 0.9 }), diyaFlame = new THREE.MeshBasicMaterial({ color: 0xffd060 });
  const dg = new THREE.CylinderGeometry(0.18, 0.12, 0.1, 8), fg = new THREE.SphereGeometry(0.1, 8, 6), diyas = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, x = cx + Math.cos(a) * 8, z = cz + Math.sin(a) * 8;
    const b = new THREE.Mesh(dg, diyaBase); b.position.set(x, 0.07, z);
    const f = new THREE.Mesh(fg, diyaFlame); f.position.set(x, 0.22, z); f.scale.y = 1.6; scene.add(b, f); diyas.push(f);
  }
  W.flick.push(t => diyas.forEach((f, i) => { f.scale.y = 1.5 + Math.sin(t * 11 + i * 1.7) * 0.35; }));
  // marigold garlands (orange torus-strings between hut and fire posts)
  const mari = M({ color: 0xff9a10, emissive: 0x663300, roughness: 0.8 }), mg = new THREE.SphereGeometry(0.12, 6, 5);
  for (const [ax, az, bx, bz] of [[-18, -22, -10, -14], [16, -26, 9, -16]]) {
    for (let i = 0; i <= 12; i++) { const t = i / 12, m = new THREE.Mesh(mg, mari); m.position.set(ax + (bx - ax) * t, 2.6 - Math.sin(t * Math.PI) * 0.7, az + (bz - az) * t); scene.add(m); }
  }
  const ringGeo = new THREE.TorusGeometry(1.1, 0.06, 6, 24);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3, x = cx + Math.cos(a) * 15, z = cz + Math.sin(a) * 15;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.35, 12), stone); plat.position.set(x, 0.18, z); plat.castShadow = plat.receiveShadow = true;
    const plant = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 7), M({ color: 0x3f8a3a, roughness: 1 })); plant.position.set(x, 0.8, z);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x66ff99, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.5, z); scene.add(plat, plant, ring);
    W.shrines.push({ pos: new THREE.Vector3(x, 0, z), pool: 60, cd: 0, ring }); W.obstacles.push({ x, z, r: 0.9 });
  }
  const wood = M({ map: T('oak'), roughness: 1 }), thatch = M({ map: T('thatch'), roughness: 1, color: 0xd8c080 });
  for (const [x, z] of [[-18, -24], [16, -28]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 2.2, 12), wood); w.position.set(x, 1.1, z);
    const r = new THREE.Mesh(new THREE.ConeGeometry(3.1, 2.4, 12), thatch); r.position.set(x, 3.4, z); w.castShadow = r.castShadow = true; scene.add(w, r); W.obstacles.push({ x, z, r: 2.6 });
  }

  // ================= ZONE 2: Whispering Lotus Glade =================
  const [gx, gz] = ZONES.glade;
  const waterTex = rep(T('water'), 6, 6);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(13, 44), M({ color: 0x2a8a86, normalMap: waterTex, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.86, polygonOffset: true, polygonOffsetFactor: -2 }));
  pond.rotation.x = -Math.PI / 2; pond.position.set(gx - 4, 0.06, gz + 4); scene.add(pond);
  W.anim.push(dt => { if (waterTex) waterTex.offset.x += dt * 0.02; });
  const pad = M({ color: 0x2f8a3a, roughness: 0.8, side: THREE.DoubleSide }), padG = new THREE.CircleGeometry(0.8, 10).rotateX(-Math.PI / 2);
  const petal = M({ color: 0xff7aa8, emissive: 0x802040, roughness: 0.6 }), petG = new THREE.ConeGeometry(0.28, 0.55, 6);
  for (let i = 0; i < 22; i++) {
    const a = rng() * 6.28, r = Math.sqrt(rng()) * 11, x = gx - 4 + Math.cos(a) * r, z = gz + 4 + Math.sin(a) * r;
    const p = new THREE.Mesh(padG, pad); p.position.set(x, 0.1, z); p.scale.setScalar(0.8 + rng() * 0.9); scene.add(p);
    if (i % 3 === 0) { const f = new THREE.Mesh(petG, petal); f.position.set(x, 0.38, z); scene.add(f); }
  }
  const sand = M({ map: T('sandstone'), roughness: 1, color: 0xd8c098 });
  for (let i = 0; i < 10; i++) {
    if (i === 3) continue;
    const a = i / 10 * Math.PI * 2 + 0.2, x = gx + Math.cos(a) * 27, z = gz + Math.sin(a) * 27, h = 4 + rng() * 5;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.25, h, 10), sand); p.position.set(x, h / 2, z); p.castShadow = p.receiveShadow = true; scene.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.5, 2.8), sand); cap.position.set(x, h + 0.25, z); cap.castShadow = true; scene.add(cap);
    W.obstacles.push({ x, z, r: 1.3 });
  }
  for (let i = 0; i < 6; i++) { const a = rng() * 6.28, r = 14 + rng() * 14, b = new THREE.Mesh(new THREE.BoxGeometry(3, 1.1, 1.2), sand); b.position.set(gx + Math.cos(a) * r, 0.5, gz + Math.sin(a) * r); b.rotation.y = rng() * 3; b.castShadow = true; scene.add(b); W.obstacles.push({ x: b.position.x, z: b.position.z, r: 1.4 }); }
  const mist = (x, z, color, op, n2) => { for (let i = 0; i < n2; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color, opacity: op, transparent: true, depthWrite: false })); s.scale.setScalar(20 + rng() * 14); s.position.set(x + (rng() - 0.5) * 50, 2.5 + rng() * 3, z + (rng() - 0.5) * 50); scene.add(s); } };
  mist(gx, gz, 0xfff5d0, 0.2, 10);

  // ================= ZONE 3: The Scorched Banyan =================
  const [bx, bz] = ZONES.banyan;
  const char = M({ map: T('bark'), color: 0x3a2e28, roughness: 1 });
  const limb = (parent, len, r0, r1, rx, rz, y) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 6).translate(0, len / 2, 0), char); m.position.y = y; m.rotation.set(rx, 0, rz); m.castShadow = true; parent.add(m); return m; };
  const gnarled = (x, z, s) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = rng() * 6;
    const tr = limb(g, 6, 0.9, 0.4, 0.08 * (rng() - 0.5) * 4, 0.12, 0);
    for (let i = 0; i < 4; i++) { const b = limb(g, 3 + rng() * 2, 0.25, 0.08, 0.5 + rng() * 0.8, 0, 4.5 + rng()); b.rotation.y = i * 1.6 + rng(); b.rotation.order = 'YXZ'; }
    scene.add(g); W.obstacles.push({ x, z, r: 0.9 * s }); return tr;
  };
  for (let i = 0; i < 11; i++) { const a = rng() * 6.28, r = 16 + rng() * 22; gnarled(bx + Math.cos(a) * r, bz + Math.sin(a) * r, 0.9 + rng() * 0.6); }
  { const g = new THREE.Group(); g.position.set(bx - 14, 0, bz - 8);
    limb(g, 11, 2.6, 1.6, 0, 0.04, 0);
    for (let i = 0; i < 6; i++) { const b = limb(g, 9 + rng() * 3, 1, 0.3, 0.9, 0, 9); b.rotation.order = 'YXZ'; b.rotation.y = i / 6 * 6.28; }
    for (let i = 0; i < 16; i++) { const a = rng() * 6.28, r = 3 + rng() * 6, m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 8, 5).translate(0, -4, 0), char); m.position.set(Math.cos(a) * r, 8.5, Math.sin(a) * r); g.add(m); }
    scene.add(g); W.obstacles.push({ x: bx - 14, z: bz - 8, r: 2.8 }); }
  const basalt = M({ map: rep(T('volcanic'), 1, 3), color: 0x6a6460, roughness: 0.7 });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28 + 0.4, r = 26 + rng() * 5, h = 7 + rng() * 6, x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, h, 6), basalt); m.position.set(x, h / 2, z); m.rotation.y = rng() * 3; m.castShadow = true; scene.add(m); W.obstacles.push({ x, z, r: 1.9 });
  }
  // Boundary Ward altar
  const ax = bx + 3, az = bz + 3;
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
  const cragMats = [M({ map: rep(T('rock'), 3, 3), normalMap: rep(T('rockN'), 3, 3), color: 0xb8c0a8, roughness: 1 }), M({ map: rep(T('gorge'), 3, 3), color: 0xa0a0a0, roughness: 1 })];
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
  const poolTex = rep(T('water'), 8, 8);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(24, 48), M({ color: 0x2a6a9a, normalMap: poolTex, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.88, polygonOffset: true, polygonOffsetFactor: -2 }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(-12, 0.04, -232); scene.add(pool);
  const fallTex = stripTex();
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(11, 46), new THREE.MeshBasicMaterial({ map: fallTex, color: 0xcfeaff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  fall.position.set(-34, 23, -250); scene.add(fall);
  for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xffffff, opacity: 0.35, transparent: true, depthWrite: false })); s.scale.setScalar(12 + rng() * 8); s.position.set(-34 + (rng() - 0.5) * 12, 2 + rng() * 2, -246 + rng() * 6); scene.add(s); }
  W.anim.push((dt, t) => { fallTex.offset.y -= dt * 1.1; if (poolTex) poolTex.offset.y += dt * 0.03; });
  // causeway across the pool
  const bridgeMat = M({ map: rep(T('sandstone'), 1, 8), roughness: 1, color: 0xd8c098 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.4, 54), bridgeMat); deck.position.set(-10, -0.05, -224); deck.receiveShadow = deck.castShadow = true; scene.add(deck);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.5, 0.5), bridgeMat); p.position.set(-10 + s * 2.9, 0.8, -199 - i * 6); p.castShadow = true; scene.add(p); }
  for (let i = 0; i < 4; i++) { const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3, 1.4), bridgeMat); pier.position.set(-10 + (i % 2 ? 2.4 : -2.4), -1.2, -212 - Math.floor(i / 2) * 20); scene.add(pier); }
  // Obsidian Gate
  const gateG = new THREE.Group(); scene.add(gateG);
  const obs = M({ map: rep(T('slate'), 1, 4), color: 0x2a2a38, roughness: 0.35, metalness: 0.35 });
  const gz2 = -256;
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(6, 34, 6), obs); p.position.set(-10 + s * 10, 17, gz2); p.castShadow = true; gateG.add(p); W.obstacles.push({ x: -10 + s * 10, z: gz2, r: 3.8 }); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(26, 5, 6), obs); lintel.position.set(-10, 36.5, gz2); lintel.castShadow = true; gateG.add(lintel);
  const runeMat = new THREE.MeshBasicMaterial({ map: runeTex(false), color: 0xff6a20, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), runeMat); for (let k = 0; k < 7; k++) { const rr = r.clone(); rr.position.set(-10 + s * 10, 4 + k * 4.2, gz2 + 3.05); gateG.add(rr); } }
  const lr = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.2), runeMat); lr.position.set(-10, 36.5, gz2 + 3.05); gateG.add(lr);
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(14, 31), new THREE.MeshBasicMaterial({ color: 0x14040a, transparent: true, opacity: 0.96, side: THREE.DoubleSide }));
  portal.position.set(-10, 15.5, gz2); gateG.add(portal);
  [-1, 1].forEach(s => { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.6, 1.4, 8), obs); br.position.set(-10 + s * 6, 0.7, gz2 + 8); const fl = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.8, 7), new THREE.MeshBasicMaterial({ color: 0xff3a20, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); fl.position.set(-10 + s * 6, 2.2, gz2 + 8); gateG.add(br, fl); W.flick.push(t => { fl.scale.y = 1 + Math.sin(t * 12 + s) * 0.25; }); });
  const gateLight = new THREE.PointLight(0xff3a20, 1.6, 40); gateLight.position.set(-10, 6, gz2 + 6); scene.add(gateLight);
  for (const x of [-14, -10, -6]) W.obstacles.push({ x, z: gz2, r: 2.4, gate: true });
  W.gate = { open: false, portal, runeMat, pos: new THREE.Vector3(-10, 0, gz2) };
  W.openGate = () => { W.gate.open = true; portal.visible = false; W.obstacles = W.obstacles.filter(o => !o.gate); };
  W.closeGate = () => { W.gate.open = false; portal.visible = true; for (const x of [-14, -10, -6]) W.obstacles.push({ x, z: gz2, r: 2.4, gate: true }); };
  W.anim.push((dt, t) => { runeMat.opacity = 0.65 + Math.sin(t * 2.2) * 0.25; });
  W.zones.bridge = V(-10, -198); W.zones.gate = V(-10, gz2 + 6);

  // ---- Embers (Blood Eclipse) ----
  const EM = 160, emPos = new Float32Array(EM * 3), emGeo = new THREE.BufferGeometry();
  for (let i = 0; i < EM; i++) { emPos[i * 3] = (rng() - 0.5) * 70; emPos[i * 3 + 1] = rng() * 18; emPos[i * 3 + 2] = (rng() - 0.5) * 70; }
  emGeo.setAttribute('position', new THREE.BufferAttribute(emPos, 3));
  const embers = new THREE.Points(emGeo, new THREE.PointsMaterial({ size: 0.4, map: soft, color: 0xff7a30, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  embers.frustumCulled = false; embers.visible = false; scene.add(embers);

  // ---- API ----
  W.resolve = (pos, r) => {
    for (const o of W.obstacles) { const dx = pos.x - o.x, dz = pos.z - o.z, m = o.r + r, d2 = dx * dx + dz * dz; if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2), k = (m - d) / d; pos.x += dx * k; pos.z += dz * k; } }
    const rr = Math.hypot(pos.x, pos.z); if (rr > W.half) { pos.x *= W.half / rr; pos.z *= W.half / rr; }
  };
  W.followCamera = cam => { sky.position.copy(cam.position); sunMesh.position.copy(cam.position).addScaledVector(W.sunDir, 600); };
  W.update = (dt, t, pp) => {
    W.atmosphere.update(dt);
    const an = W.atmosphere.name;
    W.flick.forEach(f => f(t)); W.anim.forEach(f => f(dt, t));
    W.shrines.forEach(s => { let o = 0.2 + 0.65 * (s.pool / 60); if (an === 'eclipse') o *= Math.random() < 0.3 ? 0.15 : 0.9; s.ring.material.opacity = o; s.ring.position.y = 0.5 + Math.sin(t * 2 + s.pos.x) * 0.05; });
    embers.visible = an === 'eclipse';
    if (embers.visible) {
      for (let i = 0; i < EM; i++) {
        const j = i * 3; emPos[j + 1] += (0.8 + (i % 5) * 0.25) * dt; emPos[j] += Math.sin(t + i) * 0.5 * dt;
        if (emPos[j + 1] > 20 || Math.abs(emPos[j] - pp.x) > 38 || Math.abs(emPos[j + 2] - pp.z) > 38) { emPos[j] = pp.x + (Math.random() - 0.5) * 70; emPos[j + 1] = Math.random() * 3; emPos[j + 2] = pp.z + (Math.random() - 0.5) * 70; }
      }
      emGeo.attributes.position.needsUpdate = true;
    }
    if (an === 'storm') { W.nextBolt -= dt; if (W.nextBolt <= 0) { W.flash = 1; W.nextBolt = 4 + Math.random() * 5; audio.thunder(); } }
    W.flash *= Math.exp(-6 * dt);
    hemi.intensity += W.flash * 1.6; boltLight.intensity = W.flash * 9;
    sun.position.copy(pp).addScaledVector(W.sunDir, 100); sun.target.position.copy(pp);
  };
  return W;
}
