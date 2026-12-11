// World: sky dome, Dynamic Atmosphere Controller, ground, forest, perimeter ridge, Zone 1 (Siddhashrama).
// Phase 2 adds Zones 2-4, golden path, sculpted crags, Obsidian Gate.
import * as THREE from 'three';
import { A } from './assets.js';

export const ZONES = { ashram: [0, -10], glade: [110, -20], banyan: [-125, -45], falls: [-10, -210] };

const rng = (s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(1337);

// Atmosphere presets per Act
export const PRE = {
  dawn:    { top: 0xe8833a, hor: 0xffd08a, fog: 0xffc98a, fogD: 0.006, sunCol: 0xffb060, sunI: 1.1,  hemiI: 0.55, elev: 0.2 },
  mist:    { top: 0x7fc8c0, hor: 0xdff5e0, fog: 0xcfeedd, fogD: 0.010, sunCol: 0xfff1c9, sunI: 1.2,  hemiI: 0.8,  elev: 0.6 },
  eclipse: { top: 0x1b0a2e, hor: 0x8a1020, fog: 0x3a0e1c, fogD: 0.014, sunCol: 0x802020, sunI: 0.25, hemiI: 0.25, elev: 0.5 },
  storm:   { top: 0x0d1033, hor: 0x3a2a6e, fog: 0x1c1840, fogD: 0.016, sunCol: 0x6070c0, sunI: 0.35, hemiI: 0.3,  elev: 0.45 },
  newdawn: { top: 0xffb36b, hor: 0xfff0b8, fog: 0xffe2a8, fogD: 0.005, sunCol: 0xffd890, sunI: 1.5,  hemiI: 0.7,  elev: 0.25 }
};

class Atmosphere {
  constructor(apply) {
    this.apply = apply; this.name = 'dawn';
    this.cur = this.make('dawn'); this.from = this.cur; this.to = this.cur; this.t = 1; this.dur = 1;
  }
  make(n) {
    const p = PRE[n];
    return { top: new THREE.Color(p.top), hor: new THREE.Color(p.hor), fog: new THREE.Color(p.fog), sunCol: new THREE.Color(p.sunCol), fogD: p.fogD, sunI: p.sunI, hemiI: p.hemiI, elev: p.elev };
  }
  clone(s) {
    return { top: s.top.clone(), hor: s.hor.clone(), fog: s.fog.clone(), sunCol: s.sunCol.clone(), fogD: s.fogD, sunI: s.sunI, hemiI: s.hemiI, elev: s.elev };
  }
  set(n, dur = 4) {
    if (!PRE[n]) return;
    this.name = n; this.from = this.clone(this.cur); this.to = this.make(n); this.t = 0; this.dur = Math.max(0.01, dur);
  }
  update(dt) {
    this.t = Math.min(1, this.t + dt / this.dur);
    const k = this.t * this.t * (3 - 2 * this.t), f = this.from, o = this.to, c = this.cur;
    c.top.copy(f.top).lerp(o.top, k); c.hor.copy(f.hor).lerp(o.hor, k);
    c.fog.copy(f.fog).lerp(o.fog, k); c.sunCol.copy(f.sunCol).lerp(o.sunCol, k);
    c.fogD = f.fogD + (o.fogD - f.fogD) * k; c.sunI = f.sunI + (o.sunI - f.sunI) * k;
    c.hemiI = f.hemiI + (o.hemiI - f.hemiI) * k; c.elev = f.elev + (o.elev - f.elev) * k;
    this.apply(c);
  }
}

function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.28 * Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 1.7) + 0.18 * Math.sin(y * 5 + seed * 2.3);
    p.setXYZ(i, x * n, y * n, z * n);
  }
  g.computeVertexNormals();
  return g;
}

function rangoliTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'); x.translate(256, 256);
  const cols = ['#ff4d6d', '#ffd24a', '#ffffff', '#ff9a2e', '#7be8b8'];
  for (let r = 0; r < 5; r++) {
    const R = 240 - r * 44; x.fillStyle = cols[r];
    for (let i = 0; i < 12; i++) { x.save(); x.rotate(i / 12 * Math.PI * 2); x.beginPath(); x.ellipse(R * 0.68, 0, R * 0.3, R * 0.11, 0, 0, 7); x.fill(); x.restore(); }
  }
  x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill();
  return new THREE.CanvasTexture(c);
}

export function buildWorld(scene) {
  const W = { obstacles: [], shrines: [], flick: [], half: 213, sunDir: new THREE.Vector3(0.7, 0.3, -0.5), waypoint: null };
  scene.fog = new THREE.FogExp2(0xffc98a, 0.006);

  // Sky dome
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 hor;varying vec3 vP;void main(){float h=normalize(vP).y;float t=pow(clamp(h,0.,1.),.55);gl_FragColor=vec4(mix(hor,top,t),1.);}'
  }));
  sky.renderOrder = -1; scene.add(sky);
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), new THREE.MeshBasicMaterial({ fog: false }));
  scene.add(sunMesh);

  // Lights
  const hemi = new THREE.HemisphereLight(0xffffff, 0x3a2a18, 0.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -60; sc.right = sc.top = 60; sc.near = 1; sc.far = 300;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);
  W.sun = sun; W.hemi = hemi;

  W.atmosphere = new Atmosphere(c => {
    sky.material.uniforms.top.value.copy(c.top); sky.material.uniforms.hor.value.copy(c.hor);
    scene.fog.color.copy(c.fog); scene.fog.density = c.fogD;
    sun.color.copy(c.sunCol); sun.intensity = c.sunI;
    hemi.intensity = c.hemiI; hemi.color.copy(c.hor);
    sunMesh.material.color.copy(c.sunCol);
    W.sunDir.set(Math.cos(c.elev) * 0.8, Math.sin(c.elev), -Math.cos(c.elev) * 0.6).normalize();
  });
  W.atmosphere.update(0.016);
  W.setAtmosphere = (n, d = 4) => W.atmosphere.set(n, d);

  // Ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(560, 560), new THREE.MeshStandardMaterial({ map: A.tex.floor || null, normalMap: A.tex.floorN || null, roughness: 1, color: 0x9aa27a }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const mud = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ map: A.tex.mud || null, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
  mud.rotation.x = -Math.PI / 2; mud.position.set(ZONES.ashram[0], 0.03, ZONES.ashram[1]); mud.receiveShadow = true; scene.add(mud);

  // Forest (instanced)
  const N = 110, dummy = new THREE.Object3D();
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 5, 6).translate(0, 2.5, 0), new THREE.MeshStandardMaterial({ map: A.tex.bark || null, roughness: 1 }), N);
  const canopy = new THREE.InstancedMesh(new THREE.ConeGeometry(3, 6, 7).translate(0, 7, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), N);
  trunks.castShadow = canopy.castShadow = true;
  const col = new THREE.Color(); let n = 0, tries = 0;
  while (n < N && tries++ < 4000) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 205, x = Math.cos(a) * r, z = Math.sin(a) * r;
    let ok = Math.hypot(x - ZONES.ashram[0], z - ZONES.ashram[1]) > 42;
    for (const k of ['glade', 'banyan', 'falls']) if (Math.hypot(x - ZONES[k][0], z - ZONES[k][1]) < 32) ok = false;
    if (!ok) continue;
    const s = 0.8 + rng() * 0.6;
    dummy.position.set(x, 0, z); dummy.scale.setScalar(s); dummy.rotation.y = rng() * 6.28; dummy.updateMatrix();
    trunks.setMatrixAt(n, dummy.matrix); canopy.setMatrixAt(n, dummy.matrix);
    canopy.setColorAt(n, col.setHSL(0.28 + rng() * 0.05, 0.45, 0.2 + rng() * 0.1));
    W.obstacles.push({ x, z, r: 0.8 * s });
    n++;
  }
  trunks.count = canopy.count = n;
  scene.add(trunks, canopy);

  // Perimeter ridge ring (replaces invisible wall; Phase 2 refines)
  const rg = [1, 2, 3, 4].map(rockGeo);
  const rockMat = new THREE.MeshStandardMaterial({ map: A.tex.rock || null, normalMap: A.tex.rockN || null, roughness: 1, color: 0xb0b0a0 });
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * Math.PI * 2 + rng() * 0.05, r = 222 + rng() * 10;
    const m = new THREE.Mesh(rg[i % 4], rockMat);
    const sx = 7 + rng() * 7, sy = 6 + rng() * 7, sz = 7 + rng() * 7;
    m.scale.set(sx, sy, sz); m.position.set(Math.cos(a) * r, sy * 0.3, Math.sin(a) * r); m.rotation.y = rng() * 6.28;
    m.castShadow = m.receiveShadow = true; scene.add(m);
    W.obstacles.push({ x: m.position.x, z: m.position.z, r: sx * 0.8 });
  }

  // ---- Zone 1: Siddhashrama Clearing ----
  const [cx, cz] = ZONES.ashram;
  const stone = new THREE.MeshStandardMaterial({ map: A.tex.sandstone || null, roughness: 1 });
  const fire = new THREE.Group(); fire.position.set(cx, 0, cz); scene.add(fire);
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.5, 14), stone); pit.position.y = 0.25; pit.castShadow = pit.receiveShadow = true; fire.add(pit);
  const flames = [];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.7 - i * 0.15, 2.2 - i * 0.3, 8), new THREE.MeshBasicMaterial({ color: [0xff5a10, 0xff9a20, 0xffe060][i], transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    f.position.y = 1.3 + i * 0.1; fire.add(f); flames.push(f);
  }
  const fireLight = new THREE.PointLight(0xff8a30, 2, 28); fireLight.position.set(cx, 2.2, cz); scene.add(fireLight);
  W.flick.push(t => { fireLight.intensity = 2 + Math.sin(t * 17) * 0.3 + Math.sin(t * 5.3) * 0.3; flames.forEach((f, i) => { f.scale.set(1 + Math.sin(t * 9 + i) * 0.08, 1 + Math.sin(t * 13 + i * 2) * 0.15, 1); }); });
  W.obstacles.push({ x: cx, z: cz, r: 1.7 });

  const rang = new THREE.Mesh(new THREE.CircleGeometry(5.5, 48), new THREE.MeshBasicMaterial({ map: rangoliTex(), transparent: true, opacity: 0.95, depthWrite: false }));
  rang.rotation.x = -Math.PI / 2; rang.position.set(cx, 0.06, cz + 5.5); scene.add(rang);

  const diyaBase = new THREE.MeshStandardMaterial({ color: 0xb5532a, roughness: 0.9 });
  const diyaFlame = new THREE.MeshBasicMaterial({ color: 0xffd060 });
  const dg = new THREE.CylinderGeometry(0.18, 0.12, 0.1, 8), fg = new THREE.SphereGeometry(0.1, 8, 6);
  const diyas = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, x = cx + Math.cos(a) * 8, z = cz + Math.sin(a) * 8;
    const b = new THREE.Mesh(dg, diyaBase); b.position.set(x, 0.07, z);
    const f = new THREE.Mesh(fg, diyaFlame); f.position.set(x, 0.22, z); f.scale.y = 1.6;
    scene.add(b, f); diyas.push(f);
  }
  W.flick.push(t => diyas.forEach((f, i) => { f.scale.y = 1.5 + Math.sin(t * 11 + i * 1.7) * 0.35; }));

  const ringGeo = new THREE.TorusGeometry(1.1, 0.06, 6, 24);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3, x = cx + Math.cos(a) * 15, z = cz + Math.sin(a) * 15;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.35, 12), stone); plat.position.set(x, 0.18, z); plat.castShadow = plat.receiveShadow = true;
    const plant = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 7), new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 1 })); plant.position.set(x, 0.8, z);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x66ff99, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.5, z);
    scene.add(plat, plant, ring);
    W.shrines.push({ pos: new THREE.Vector3(x, 0, z), pool: 60, cd: 0, ring });
    W.obstacles.push({ x, z, r: 0.9 });
  }

  const wood = new THREE.MeshStandardMaterial({ map: A.tex.oak || null, roughness: 1 });
  const thatch = new THREE.MeshStandardMaterial({ map: A.tex.thatch || null, roughness: 1, color: 0xd8c080 });
  for (const [x, z] of [[-18, -24], [16, -28]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 2.2, 12), wood); w.position.set(x, 1.1, z);
    const r = new THREE.Mesh(new THREE.ConeGeometry(3.1, 2.4, 12), thatch); r.position.set(x, 3.4, z);
    w.castShadow = r.castShadow = true; scene.add(w, r);
    W.obstacles.push({ x, z, r: 2.6 });
  }

  W.resolve = (pos, r) => {
    for (const o of W.obstacles) {
      const dx = pos.x - o.x, dz = pos.z - o.z, m = o.r + r, d2 = dx * dx + dz * dz;
      if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2), k = (m - d) / d; pos.x += dx * k; pos.z += dz * k; }
    }
    const rr = Math.hypot(pos.x, pos.z);
    if (rr > W.half) { pos.x *= W.half / rr; pos.z *= W.half / rr; }
  };

  W.followCamera = cam => {
    sky.position.copy(cam.position);
    sunMesh.position.copy(cam.position).addScaledVector(W.sunDir, 430);
  };

  W.update = (dt, t, pp) => {
    W.atmosphere.update(dt);
    W.flick.forEach(f => f(t));
    W.shrines.forEach(s => { s.ring.material.opacity = 0.2 + 0.65 * (s.pool / 60); s.ring.position.y = 0.5 + Math.sin(t * 2 + s.pos.x) * 0.05; });
    sun.position.copy(pp).addScaledVector(W.sunDir, 100); sun.target.position.copy(pp);
  };

  return W;
}
