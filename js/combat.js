// Combat: bow, arrows, 5 Astras, Raksha shield, Sanjeevani, Tulsi shrines, enemy AI, particles, decals. (Phase 3.5: water splashes, lastShot for wildlife.)
// Phase 4.1: swept projectiles, crosshair ray aim with target lead, headshots, piercing full-draw arrows, stuck arrows, homing reflected bolts,
// solid enemies (mass, hop, slide, finite turn rate, facing cone), particle ground bounce, and juice hooks (numbers, hit-stop, dust).
import * as THREE from 'three';
import { createEnemy, RES } from './characters.js';

export const ASTRAS = [
  { key: 'normal', name: 'Arrow',  cost: 0,  col: 0xffe9a0, dmg: 18,  rad: 0 },
  { key: 'agni',   name: 'Agni',   cost: 12, col: 0xff5a1a, dmg: 40,  rad: 6 },
  { key: 'varuna', name: 'Varuna', cost: 14, col: 0x3aa0ff, dmg: 30,  rad: 6.5 },
  { key: 'vayu',   name: 'Vayu',   cost: 18, col: 0xcfeeff, dmg: 25,  rad: 7 },
  { key: 'naga',   name: 'Naga',   cost: 24, col: 0x5aff5a, dmg: 20,  rad: 6 },
  { key: 'brahma', name: 'Brahma', cost: 70, col: 0xffd24a, dmg: 180, rad: 11 }
];
const G = 9;
const angDiff = (a, b) => ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;   // shortest signed angle a - b
const M = e => e.mass || 1;
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3(), _c = new THREE.Color(), _n0 = new THREE.Vector3(), _n1 = new THREE.Vector3();

function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

class Particles {
  constructor(scene, max, tex) {
    this.max = max; this.cursor = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.base = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grav = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = geo;
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.55, map: tex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.points.frustumCulled = false; scene.add(this.points);
  }
  burst(p, hex, n, speed = 6, life = 0.8, grav = -4) {
    _c.setHex(hex);
    for (let k = 0; k < n; k++) {
      const i = this.cursor++ % this.max, j = i * 3;
      this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
      _v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.3 + Math.random()));
      this.vel[j] = _v.x; this.vel[j + 1] = _v.y; this.vel[j + 2] = _v.z;
      this.base[j] = _c.r; this.base[j + 1] = _c.g; this.base[j + 2] = _c.b;
      this.life[i] = this.maxLife[i] = life * (0.5 + Math.random() * 0.5); this.grav[i] = grav;
    }
  }
  update(dt) {
    const gf = this.ground, dr = Math.exp(-0.7 * dt);   // Phase 4.1: air drag, and sparks / dust bounce off the real terrain instead of sinking through it
    for (let i = 0; i < this.max; i++) {
      const j = i * 3;
      if (this.life[i] > 0) {
        this.life[i] -= dt; this.vel[j + 1] += this.grav[i] * dt; this.vel[j] *= dr; this.vel[j + 2] *= dr;
        this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
        if (gf && this.vel[j + 1] < 0 && this.pos[j + 1] < 8) {
          const gy = gf(this.pos[j], this.pos[j + 2]) + 0.04;
          if (this.pos[j + 1] < gy) { this.pos[j + 1] = gy; this.vel[j + 1] = this.vel[j + 1] < -2 ? -this.vel[j + 1] * 0.35 : 0; this.vel[j] *= 0.6; this.vel[j + 2] *= 0.6; }
        }
        const k = Math.max(0, this.life[i] / this.maxLife[i]);
        this.col[j] = this.base[j] * k; this.col[j + 1] = this.base[j + 1] * k; this.col[j + 2] = this.base[j + 2] * k;
      } else { this.col[j] = this.col[j + 1] = this.col[j + 2] = 0; }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}

const newPlayer = () => ({
  hp: 100, maxHp: 100, energy: 100, sanj: 1, maxSanj: 2, shieldT: 0, shieldCd: 0, alive: true, lastHit: -99, arrow: 0,
  unlocked: [true, true, true, true, true, true], draw: 0, drawing: false, rapid: false, aim: false, fireCd: 0, kills: 0, invuln: 0
});

export class Combat {
  constructor(scene, camera, world, rama, audio, hud) {
    Object.assign(this, { scene, camera, world, rama, audio, hud });
    this.enemies = []; this.proj = []; this.decals = []; this.fx = []; this.onKill = null; this.onBossPhase = null; this.time = 0; this.lock = null; this.healTick = 0; this.lastShot = -99;
    this.soft = softTex();
    this.parts = new Particles(scene, 2600, this.soft); this.parts.ground = (x, z) => world.groundY(x, z); this.juice = null;   // juice is attached by main.js
    this.player = newPlayer();
    this.mz = new THREE.Vector3(); this.ap = new THREE.Vector3();
    this.aimGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 40 }, () => new THREE.Vector3()));
    this.aimLine = new THREE.Line(this.aimGeo, new THREE.LineBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.8 }));
    this.aimLine.frustumCulled = false; this.aimLine.visible = false; scene.add(this.aimLine);
    this.landMark = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.55, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.landMark.visible = false; scene.add(this.landMark);   // Phase 4.1: where the arrow will land
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffc84a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.shield.visible = false; scene.add(this.shield);
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 28).rotateX(-Math.PI / 2);   // Phase 3.7a: shared ground shockwave ring
    this.shaftGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.2, 5).rotateX(Math.PI / 2);
    this.tipGeo = new THREE.ConeGeometry(0.05, 0.22, 6).rotateX(Math.PI / 2);
    this.fletchGeo = new THREE.BoxGeometry(0.12, 0.01, 0.2);
    this.shaftMat = new THREE.MeshStandardMaterial({ color: 0x8a6030, roughness: 0.8 });
    this.goldMat = new THREE.MeshStandardMaterial({ color: 0xffd24a, metalness: 0.8, roughness: 0.4 });
    this.scorchTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  }

  clearEnemies() {   // Phase 4: epilogue / act changes
    this.enemies.forEach(e => this.scene.remove(e.group, e.barBack, e.barFront)); this.enemies.length = 0;
    this.proj.forEach(q => this.scene.remove(q.mesh)); this.proj.length = 0;
  }

  aliveCount() { return this.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0); }

  reset(unlockAll = true) {
    this.enemies.forEach(e => this.scene.remove(e.group, e.barBack, e.barFront)); this.enemies.length = 0;
    this.proj.forEach(q => this.scene.remove(q.mesh)); this.proj.length = 0;
    this.decals.forEach(d => this.scene.remove(d.mesh)); this.decals.length = 0;
    const keep = this.player.unlocked;
    this.player = newPlayer();
    if (!unlockAll) this.player.unlocked = [true, false, false, false, false, false]; else this.player.unlocked = [true, true, true, true, true, true];
    void keep;
  }

  spawn(type, pos, mods) {
    const e = createEnemy(type, mods);
    e.group.position.set(pos.x, this.world.groundY(pos.x, pos.z), pos.z);   // Phase 3.6a: spawn on the rolling terrain
    e.vel = { x: 0, z: 0 }; e.lift = 0; e.lv = 0; e.mass = Math.max(1, Math.pow(e.def.scale || 1, 1.5)); e.slide = null; e.dotAcc = 0; e.dotLast = -9; e.faced = false;   // Phase 4.1 physics state
    this.scene.add(e.group, e.barBack, e.barFront);
    this.enemies.push(e);
    return e;
  }

  // ---------- input actions ----------
  startDraw() { const p = this.player; if (!p.alive || p.drawing) return; p.drawing = true; p.draw = 0; this.audio.draw(); }
  releaseDraw() { const p = this.player; if (!p.drawing) return; p.drawing = false; if (p.alive) this.fireShot(Math.max(0.25, p.draw)); p.draw = 0; }
  selectArrow(i) { const p = this.player; if (p.unlocked[i]) { p.arrow = i; this.audio.click(); } }
  toggleAim() { this.player.aim = !this.player.aim; this.audio.click(); }
  raksha() {
    const p = this.player;
    if (!p.alive || p.shieldCd > 0 || p.energy < 25) { this.audio.empty(); return; }
    p.energy -= 25; p.shieldT = 1.4; p.shieldCd = 6; this.audio.shield(); this.rama.onShield && this.rama.onShield();   // 0.4 s dual-arm sweep
  }

  muzzle() {
    const g = this.rama.group, y = g.rotation.y;
    return this.mz.set(g.position.x + Math.sin(y) * 0.7, g.position.y + 1.45, g.position.z + Math.cos(y) * 0.7);
  }
  // Phase 4.1: ray against enemies, obstacles (cylinders) and the terrain. Returns the distance of the first hit, or maxD.
  castRay(o, d, maxD, startD) {
    let best = maxD;
    const cyl = (cx, cz, r, y0, y1) => {
      const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z; if (a < 1e-6) return;
      const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, disc = b * b - a * c; if (disc < 0) return;
      const t = (-b - Math.sqrt(disc)) / a; if (t < startD || t >= best) return;
      const y = o.y + d.y * t; if (y >= y0 && y <= y1) best = t;
    };
    for (const e of this.enemies) { if (e.dead) continue; const g = e.group.position; cyl(g.x, g.z, e.r + 0.15, g.y - 0.1, g.y + e.h); }
    for (const ob of this.world.obstacles) {
      const dx = ob.x - o.x, dz = ob.z - o.z, rr = maxD + ob.r; if (dx * dx + dz * dz > rr * rr) continue;
      const gy = this.world.groundY(ob.x, ob.z); cyl(ob.x, ob.z, ob.r, gy - 0.5, gy + (ob.h || 9));
    }
    for (let t = startD; t < best; t += 1.5) {   // terrain: march, then bisect
      if (o.y + d.y * t < this.world.groundY(o.x + d.x * t, o.z + d.z * t)) {
        let lo = Math.max(startD, t - 1.5), hi = t;
        for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2; if (o.y + d.y * m < this.world.groundY(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
        if (hi < best) best = hi; break;
      }
    }
    return best;
  }
  // The arrow aims at exactly what the crosshair is over (ray cast), so close targets are no longer missed by the camera / muzzle parallax.
  // With aim assist on, it locks the nearest enemy and leads a moving target by its velocity.
  aimPoint(speed = 60) {
    const cam = this.camera, p = this.player, t = this.ap;
    cam.getWorldDirection(_d);
    this.lock = null;
    if (p.aim) {
      let best = 0.22;
      for (const e of this.enemies) {
        if (e.dead) continue;
        _q.copy(e.group.position); _q.y += e.h * 0.6;
        if (_q.distanceTo(this.rama.group.position) > 55) continue;
        _q.project(cam); if (_q.z > 1) continue;
        const d2 = Math.hypot(_q.x, _q.y);
        if (d2 < best) { best = d2; this.lock = e; }
      }
    }
    if (this.lock) {
      const e = this.lock; t.copy(e.group.position); t.y += e.h * 0.6;
      const tof = Math.min(1.2, this.mz.distanceTo(t) / speed);
      if (e.vel) { t.x += e.vel.x * tof * 0.9; t.z += e.vel.z * tof * 0.9; }
    } else {
      const rg = this.rama.group.position, startD = Math.max(0, (rg.x - cam.position.x) * _d.x + (rg.y + 1.4 - cam.position.y) * _d.y + (rg.z - cam.position.z) * _d.z);
      const dist = this.castRay(cam.position, _d, 90, startD);
      t.copy(cam.position).addScaledVector(_d, dist >= 90 ? 70 : dist);
    }
    const tg = this.world.groundY(t.x, t.z) + 0.2; if (t.y < tg) t.y = tg;
    return t;
  }
  launchVel(o, t, speed) {
    const v = new THREE.Vector3().subVectors(t, o), dist = Math.max(1, v.length());
    v.normalize().multiplyScalar(speed);
    v.y += 0.5 * G * Math.min(3.5, dist / speed);   // exact drop compensation for the flight time dist / speed
    return v;
  }

  makeArrow(idx) {
    const a = ASTRAS[idx], g = new THREE.Group();
    const tip = new THREE.Mesh(this.tipGeo, new THREE.MeshStandardMaterial({ color: idx ? a.col : 0xcccccc, emissive: idx ? a.col : 0x000000, metalness: 0.8, roughness: 0.3 }));
    tip.position.z = 0.6;
    const fl = new THREE.Mesh(this.fletchGeo, this.goldMat); fl.position.z = -0.5;
    g.add(new THREE.Mesh(this.shaftGeo, this.shaftMat), tip, fl);
    if (idx) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: a.col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.scale.setScalar(1.6); s.position.z = 0.5; g.add(s);
    }
    return g;
  }

  fireShot(power) {
    const p = this.player, a = ASTRAS[p.arrow];
    if (!p.alive || !p.unlocked[p.arrow]) return false;
    if (p.energy < a.cost) { this.audio.empty(); this.hud.flash('#1b3a8a'); return false; }
    p.energy -= a.cost; this.lastShot = this.time;      // wildlife (deer) reacts to shots
    this.rama.onFire && this.rama.onFire();              // Phase 3.6b: crisp release snap
    const o = this.muzzle().clone(), spd = 28 + 42 * power, t = this.aimPoint(spd).clone();
    const v = this.launchVel(o, t, spd);
    const mesh = this.makeArrow(p.arrow); mesh.position.copy(o); this.scene.add(mesh);
    // a perfect (full) draw with a plain arrow pierces through the first asura
    this.proj.push({ kind: 'arrow', mesh, vel: v, idx: p.arrow, dmg: 14 + 20 * power, life: 4, owner: 'player', spin: Math.random() * 6.283, pierce: p.arrow === 0 && power >= 0.97 ? 1 : 0, hit: null, trailT: 0 });
    this.audio.shoot(); this.hud.shake(0.02 + 0.05 * power);
    if (this.juice) this.juice.puff(o.x, o.y - 0.1, o.z, { n: 1, size: 0.3, grow: 3, life: 0.35, col: 0xffe9a0, spread: 0.3, rise: 0.1, op: 0.3 });
    return true;
  }

  // ---------- damage ----------
  damage(e, amt, kind = '') {
    if (e.dead) return;
    let a = amt, ab = 0;
    if (e.shield > 0) { ab = Math.min(e.shield, a); e.shield -= ab; a -= ab; }
    e.hp -= a; e.flash = 0.12; this.audio.hit();
    if (this.juice) { _v.copy(e.group.position); _v.y += e.h + 0.5; if (a > 0.5) this.juice.number(_v, a, kind); else if (ab > 0.5) this.juice.number(_v, ab, 'shield'); this.juice.marker(false); }
    if (a > 0 && e.stag < 0.1) e.stag = 0.25;   // Phase 3.6b: torso + head snap back
    if (e.hp <= 0) this.kill(e);
  }
  dot(e, amt, kind = 'burn') {   // damage over time, shown as one number every 0.6 s instead of a flood
    if (e.dead) return; e.hp -= amt; e.dotAcc += amt;
    if (this.juice && this.time - e.dotLast > 0.6 && e.dotAcc >= 1) { _v.copy(e.group.position); _v.y += e.h + 0.3; this.juice.number(_v, e.dotAcc, kind, 0.7); e.dotAcc = 0; e.dotLast = this.time; }
    if (e.hp <= 0) this.kill(e);
  }
  kill(e) {
    e.dead = true; e.deathT = 0; e.atkT = -1; e.castT = -1; e.anim.play('idle', 0.15, 1);
    const p = this.player; p.energy = Math.min(100, p.energy + 8); p.kills++;
    this.audio.kill();
    _v.copy(e.group.position); _v.y += e.h * 0.5;
    this.parts.burst(_v, 0xff6a2a, 24 + Math.round((e.def.scale || 1) * 12), 5, 0.8, -6);
    const kp = this.rama.group.position, kx = e.group.position.x - kp.x, kz = e.group.position.z - kp.z, kl = Math.hypot(kx, kz) || 1;
    e.kb.x += kx / kl * 5 / M(e); e.kb.z += kz / kl * 5 / M(e);   // the killing blow shoves the body back; it slides to a stop
    if (this.juice) { this.juice.kill(e); this.juice.puff(e.group.position.x, e.group.position.y + 0.3, e.group.position.z, { n: 4, size: 0.9 * (e.def.scale || 1), spread: 1.6 }); }
    if (e.def.boss) { this.hud.shake(0.55); this.hud.flash('#ffe9a0'); }
    this.scene.remove(e.barBack, e.barFront);
    if (this.onKill) this.onKill(e);
  }
  hurtPlayer(d, src) {
    const p = this.player, pp = this.rama.group.position;
    if (!p.alive || p.invuln > 0) return;
    if (p.shieldT > 0) { this.audio.reflect(); this.hud.shake(0.05); if (this.juice) { _v.set(pp.x, pp.y + 2.3, pp.z); this.juice.number(_v, 'BLOCKED', 'shield'); this.juice.hitstop(0.04); } return; }
    p.hp -= d; p.lastHit = this.time; this.rama.onHit && this.rama.onHit();   // 0.2 s torso flinch
    this.audio.hurt(); this.hud.flash('#a01010'); this.hud.shake(0.15 + Math.min(0.2, d / 200));
    if (src && this.hud.knock) this.hud.knock(pp.x - src.x, pp.z - src.z, Math.min(8, 3 + d * 0.15));   // real knockback
    if (this.juice) { _v.set(pp.x, pp.y + 2.3, pp.z); this.juice.number(_v, d, 'hurt'); this.juice.hitstop(0.05); }
    if (p.hp <= 0) this.playerDown();
  }
  playerDown() {
    const p = this.player, pos = this.rama.group.position;
    if (p.sanj > 0) {
      p.sanj--; p.hp = p.maxHp * 0.45; p.invuln = 2.5;
      this.audio.revive(); this.hud.banner('SANJEEVANI', 'Rama rises again'); this.hud.flash('#ffe9a0'); this.hud.shake(0.4); if (this.juice) this.juice.slow(0.7, 0.3);
      _v.set(pos.x, pos.y + 1, pos.z); this.parts.burst(_v, 0xffd24a, 80, 8, 1.2, -2);
      this.enemies.forEach(e => { if (e.dead) return; const dx = e.group.position.x - pos.x, dz = e.group.position.z - pos.z, d = Math.hypot(dx, dz) || 1; if (d < 12) { e.kb.x += dx / d * 14; e.kb.z += dz / d * 14; e.status.stun = 1; } });
    } else { p.alive = false; p.hp = 0; p.drawing = false; this.hud.gameOver(); }
  }

  explode(pos, idx) {
    const a = ASTRAS[idx];
    this.lastShot = this.time;
    this.parts.burst(pos, a.col, 60 + (idx === 5 ? 120 : 0), 9, 0.9, -3);
    this.audio.astra(idx); this.hud.shake(idx === 5 ? 0.7 : 0.25);
    if (this.juice) {
      const egy = this.world.groundY(pos.x, pos.z);
      this.juice.ring(pos.x, egy + 0.1, pos.z, 3 + a.rad * 0.55, 8 + Math.round(a.rad), { size: 0.7 + a.rad * 0.08, col: 0x8a7a60 });
      this.juice.hitstop(idx === 5 ? 0.1 : 0.045); if (idx === 5) { this.hud.flash('#ffe9a0'); this.juice.slow(0.5, 0.4); }
    }
    const ring = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: a.col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.copy(pos); this.scene.add(ring); this.fx.push({ mesh: ring, t: 0, dur: 0.45, to: a.rad });
    // Astra landing on water: big splash (rings + droplets + sound) and no scorch decal on the surface
    const wet = pos.y < 1.5 && this.world.splash && this.world.splash(pos.x, pos.z, 1.4 + a.rad * 0.18);
    if (!wet) {
      if (this.decals.length > 24) { const d = this.decals.shift(); this.scene.remove(d.mesh); }
      const dm = new THREE.Mesh(new THREE.CircleGeometry(a.rad * 0.5, 20), new THREE.MeshBasicMaterial({ map: this.scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      const dgy = this.world.groundY(pos.x, pos.z); dm.position.set(pos.x, dgy + 0.07, pos.z);   // Phase 3.6a: scorch decal lies on the slope
      dm.quaternion.setFromUnitVectors(_n0.set(0, 0, 1), this.world.normalAt(pos.x, pos.z, _n1)); this.scene.add(dm); this.decals.push({ mesh: dm, t: 12 });
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      _q.copy(e.group.position); _q.y += e.h * 0.5;
      const dist = _q.distanceTo(pos), reach = a.rad + e.r;
      if (dist > reach) continue;
      const fall = Math.max(0.4, 1 - 0.6 * (dist / reach)), mult = RES[e.type][idx];
      if (mult > 0) this.damage(e, a.dmg * fall * mult);
      const s = e.status;
      if (idx === 1 && mult > 0) s.burn = 5;
      if (idx === 2) s.slow = 5;
      if ((idx === 3 || idx === 5) && mult > 0) s.stun = 0.8;
      if (idx === 4 && mult > 0) s.poison = 6;
      const kbS = idx === 3 ? 9 : idx === 5 ? 16 : idx === 1 ? 3 : 0;
      if (kbS) { const dx = e.group.position.x - pos.x, dz = e.group.position.z - pos.z, d = Math.hypot(dx, dz) || 1, f = (e.def.boss ? 0.33 : 1) / M(e); e.kb.x += dx / d * kbS * fall * f; e.kb.z += dz / d * kbS * fall * f; }
      const hop = [0, 2.5, 0, 5.5, 0, 8][idx] * fall / M(e); if (hop > 0.6 && !e.dead && e.lift < 0.05) e.lv = hop;   // blast lifts asuras off the ground
    }
  }

  // ---------- per-frame ----------
  update(dt) {
    this.time += dt;
    const p = this.player, rg = this.rama.group;
    if (p.alive) {
      p.energy = Math.min(100, p.energy + 8 * dt);
      p.invuln = Math.max(0, p.invuln - dt); p.shieldT = Math.max(0, p.shieldT - dt); p.shieldCd = Math.max(0, p.shieldCd - dt); p.fireCd -= dt;
      if (this.time - p.lastHit > 5 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 3 * dt);
      if (p.drawing) { const w = p.draw; p.draw = Math.min(1, p.draw + dt / 0.6); if (w < 1 && p.draw >= 1) { this.audio.tone(980, 0.1, 'sine', 0.07, 1500); _v.copy(this.muzzle()); this.parts.burst(_v, 0xffe9a0, 10, 2.5, 0.4, 0); } }   // perfect-draw ping
      this.rama.setDraw(p.drawing ? p.draw : p.rapid ? 0.5 : 0);
      if (p.rapid && p.fireCd <= 0) p.fireCd = this.fireShot(0.6) ? (p.arrow ? 0.5 : 0.22) : 0.4;
      // Tulsi shrines
      this.healTick -= dt;
      for (const s of this.world.shrines) {
        if (s.pool <= 0) { s.cd -= dt; if (s.cd <= 0) s.pool = 60; continue; }
        if (rg.position.distanceTo(s.pos) < 3.2 && p.hp < p.maxHp) {
          const h = Math.min(14 * dt, s.pool, p.maxHp - p.hp); p.hp += h; s.pool -= h;
          if (s.pool <= 0) { s.pool = 0; s.cd = 25; }
          if (this.healTick <= 0) { _v.set(rg.position.x, rg.position.y + 0.6, rg.position.z); this.parts.burst(_v, 0x66ff99, 6, 2, 0.8, 2); this.audio.heal(); this.healTick = 0.3; }
        }
      }
    }
    if (this.juice) this.juice.setHp(p.alive ? p.hp / p.maxHp : 1);
    // shield visual
    this.shield.visible = p.shieldT > 0;
    if (this.shield.visible) { this.shield.position.set(rg.position.x, rg.position.y + 1, rg.position.z); const k = 1 + Math.sin(this.time * 18) * 0.05; this.shield.scale.setScalar(k); this.shield.material.opacity = 0.15 + 0.2 * Math.min(1, p.shieldT); }
    // enemies
    _r.setFromMatrixColumn(this.camera.matrixWorld, 0);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      this.updateEnemy(e, dt);
      if (e.dead && e.deathT > 2.2) { this.scene.remove(e.group); this.enemies.splice(i, 1); }
    }
    this.updateProj(dt);
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.t += dt; const k = f.t / f.dur;
      f.mesh.scale.setScalar(0.3 + f.to * k); f.mesh.material.opacity = 0.5 * (1 - k);
      if (k >= 1) { this.scene.remove(f.mesh); this.fx.splice(i, 1); }
    }
    for (let i = this.decals.length - 1; i >= 0; i--) { const d = this.decals[i]; d.t -= dt; d.mesh.material.opacity = Math.min(1, d.t / 3); if (d.t <= 0) { this.scene.remove(d.mesh); this.decals.splice(i, 1); } }
    this.parts.update(dt);
    this.updateAim();
  }

  // Phase 4.1: Rama is solid. Asuras can no longer be walked through; the heavier body wins the push.
  separatePlayer(pos, r) {
    for (const e of this.enemies) {
      if (e.dead) continue;
      const g = e.group.position, dx = pos.x - g.x, dz = pos.z - g.z, m = e.r * 0.8 + r, d2 = dx * dx + dz * dz;
      if (d2 >= m * m || d2 < 1e-6 || pos.y > g.y + e.h) continue;
      const d = Math.sqrt(d2), k = (m - d) / d, wp = M(e) / (M(e) + 1);   // share of the correction Rama takes
      pos.x += dx * k * wp; pos.z += dz * k * wp; g.x -= dx * k * (1 - wp); g.z -= dz * k * (1 - wp);
    }
  }

  // Phase 3.7a: ground shockwave ring + dust cloud (Danava smash, Kumbhakarna footsteps and smash)
  ringFx(x, z, r, col) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, this.world.groundY(x, z) + 0.12, z); this.scene.add(m); this.fx.push({ mesh: m, t: 0, dur: 0.65, to: r });
  }
  stomp(x, z, S, big) {
    _v.set(x, this.world.groundY(x, z) + 0.2, z); this.parts.burst(_v, S.dust, big ? S.n : Math.ceil(S.n * 0.6), 3.5 + S.r * 0.25, 0.9, -1.5);
    if (this.juice) this.juice.ring(x, this.world.groundY(x, z) + 0.1, z, 2 + S.r * 0.5, big ? 12 : 6, { size: 0.6 + S.r * 0.1, col: S.dust });
    if (S.ring) this.ringFx(x, z, big ? S.r : S.r * 0.7, S.ring);
    const pp = this.rama.group.position, d = Math.hypot(pp.x - x, pp.z - z); if (d < S.r * 2.5) this.hud.shake(Math.min(0.2, (big ? 0.2 : 0.08) * (1 - d / (S.r * 2.5))));
  }

  updateEnemy(e, dt) {
    const g = e.group, pl = this.rama.group.position;
    if (e.dead) {
      // Phase 3.6b collapse: 0-0.55 s knees buckle + hips drop (AsuraRig), then it topples BACKWARD onto the ground (group tilt about its own x axis)
      e.deathT += dt; const tp = Math.min(1, Math.max(0, (e.deathT - 0.5) / 0.6)), P = e.pose;
      g.position.x += e.kb.x * dt; g.position.z += e.kb.z * dt; const kdd = Math.exp(-5 * dt); e.kb.x *= kdd; e.kb.z *= kdd; this.world.resolve(g.position, e.r * 0.6);   // the body slides to a stop
      P.dead = true; P.deathT = e.deathT; g.rotation.x = -(Math.PI / 2) * tp * tp;
      const dgy = this.world.groundY(g.position.x, g.position.z), sc = e.def.scale;
      g.position.y = dgy + 0.22 * sc * tp + (e.deathT > 1.3 ? -(e.deathT - 1.3) * 0.8 : 0); e.anim.update(0, 0); return;
    }
    const s = e.status;
    if (s.burn > 0) { s.burn -= dt; this.dot(e, 8 * dt, 'burn'); }
    if (s.poison > 0) { s.poison -= dt; this.dot(e, 6 * dt, 'poison'); }
    if (e.dead) return;
    s.slow -= dt; s.stun -= dt; e.atk -= dt; e.cd -= dt;
    if (e.def.regen) e.hp = Math.min(e.maxHp, e.hp + e.def.regen * dt);
    const dx = pl.x - g.position.x, dz = pl.z - g.position.z, dist = Math.hypot(dx, dz) || 0.01;
    const want = Math.atan2(dx, dz);   // Phase 4.1: finite turn rate (heavier and mid-swing = slower), so circling an asura really works
    if (!e.faced) { g.rotation.y = want; e.faced = true; }
    else g.rotation.y += angDiff(want, g.rotation.y) * (1 - Math.exp(-(e.def.boss ? 4.5 : 8) * (e.atkT >= 0 || e.castT >= 0 ? 0.3 : 1) * (s.stun > 0 ? 0 : 1) * dt));
    let sp = e.speed * (s.slow > 0 ? 0.4 : 1), dir = 1;
    if (s.stun > 0) sp = 0;
    if (e.stag > 0) e.stag -= dt;
    e.freeze = false; if (e.type === 'subahu') this.subahuAI(e, dt, dist);   // Phase 4 boss logic
    if (e.freeze || s.stun > 0) sp = 0;
    const reach = e.r + 0.9;
    if (e.def.ranged) {
      if (dist < 9) dir = -0.6; else if (dist < 16) sp = 0;
      if (s.stun > 0 && e.castT >= 0) { e.castT = -1; e.cd = 0.8; }                                   // a stun breaks the cast
      if (e.castT >= 0) {                                                                              // Phase 3.6b: 0.45 s cast (arms overhead, torso arch) THEN the shadow bolt
        sp = 0; e.castT += dt;
        if (e.castT >= 0.45) { this.enemyBolt(e); e.castT = -1; e.cd = e.def.boss ? 1.4 : 2.6; }
      } else if (s.stun <= 0 && dist > 9 && dist < 26 && e.cd <= 0) {
        e.castT = 0.0001; e.cd = 99; sp = 0;
        if (e.def.mist) { _v.set(g.position.x, g.position.y + 0.9, g.position.z); this.parts.burst(_v, e.def.mist, 26, 3.5, 0.9, 0.5); }   // phantom mist burst when the cast begins
      }
    } else {
      if (dist <= reach) sp = 0;
      if (e.atkT >= 0) sp = 0;
      // Phase 3.6b: telegraphed 0.75 s melee: wind-up 0-0.35, smash 0.35-0.5 (damage lands at 0.42 ONLY if Rama is still in reach and not airborne), recovery 0.5-0.75
      if (e.atkT < 0 && s.stun <= 0 && dist <= reach + 0.3 && e.atk <= 0) { e.atkT = 0.0001; e.atk = 1.1; e.hitDone = false; }
      if (e.atkT >= 0) {
        if (s.stun > 0) e.atkT = -1;                                                                   // stun interrupts the swing
        else {
          e.atkT += dt;
          if (e.atkT >= 0.35 && e.atkT < 0.5 && dist > e.r * 0.5 + 0.3) { g.position.x += dx / dist * 5 * dt; g.position.z += dz / dist * 5 * dt; }   // forward lunge
          if (!e.hitDone && e.atkT >= 0.42) {
            e.hitDone = true;
            const fa = (Math.sin(g.rotation.y) * dx + Math.cos(g.rotation.y) * dz) / dist;   // facing cone: get behind it and the swing misses
            if (dist <= reach + 0.5 && fa > 0.25 && this.rama.group.position.y - this.world.groundY(pl.x, pl.z) < 0.5) this.hurtPlayer(e.dmg, g.position);   // jump, sidestep or circle and it whiffs
            _v.set(g.position.x + dx / dist * (e.r + 0.5), g.position.y + 0.1, g.position.z + dz / dist * (e.r + 0.5)); this.parts.burst(_v, 0xc8b090, 14, 3.2, 0.7, -2);   // dust burst
            if (e.def.stomp) this.stomp(_v.x, _v.z, e.def.stomp, true);                                    // heavy stomp: dust + shockwave ring (Danava, Kumbhakarna)
            if (this.audio.noise) this.audio.noise(0.3, 0.22, 700, 'bandpass', 2600);                    // swing whoosh
          }
          if (e.atkT >= 0.75) e.atkT = -1;
        }
      }
    }
    let mx = dx / dist, mz = dz / dist;
    if (e.slide && e.slide.t > 0) { e.slide.t -= dt; mx = mx * 0.25 + e.slide.x * 0.75; mz = mz * 0.25 + e.slide.z * 0.75; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml; }   // slide around a trunk instead of pushing into it
    if (e.lift > 0.15) sp *= 0.35;   // airborne from a blast: no running
    const px0 = g.position.x, pz0 = g.position.z;
    g.position.x += (mx * sp * dir + e.kb.x) * dt; g.position.z += (mz * sp * dir + e.kb.z) * dt;
    const kd = Math.exp(-4 * dt); e.kb.x *= kd; e.kb.z *= kd;
    for (const o of this.enemies) {
      if (o === e || o.dead) continue;
      const ox = g.position.x - o.group.position.x, oz = g.position.z - o.group.position.z, m = e.r + o.r, d2 = ox * ox + oz * oz;
      if (d2 < m * m && d2 > 1e-4) { const d = Math.sqrt(d2), k = (m - d) * 0.5 / d; g.position.x += ox * k; g.position.z += oz * k; }
    }
    const bx = g.position.x, bz = g.position.z; this.world.resolve(g.position, e.r);
    const ex = g.position.x - bx, ez = g.position.z - bz, em = Math.hypot(ex, ez);
    if (em > 0.004 && sp > 0.5) { let tx = -ez / em, tz = ex / em; if (tx * dx + tz * dz < 0) { tx = -tx; tz = -tz; } e.slide = { x: tx, z: tz, t: 0.5 }; }
    const iv = 1 / Math.max(dt, 1e-4), ka = Math.min(1, dt * 10); e.vel.x += ((g.position.x - px0) * iv - e.vel.x) * ka; e.vel.z += ((g.position.z - pz0) * iv - e.vel.z) * ka;   // measured velocity (for aim lead)
    if (e.lift > 0 || e.lv > 0) {   // blast hop: simple ballistic arc
      e.lv -= 22 * dt; e.lift += e.lv * dt;
      if (e.lift <= 0) { if (e.lv < -4 && this.juice) this.juice.puff(g.position.x, this.world.groundY(g.position.x, g.position.z) + 0.2, g.position.z, { n: 3, size: 0.9 * Math.max(1, e.def.scale), spread: 1.6 }); e.lift = 0; e.lv = 0; }
    }
    g.position.y = this.world.groundY(g.position.x, g.position.z) + e.lift + (e.def.hover ? 0.35 + 0.1 * Math.sin(this.time * 2.2 + e.phase) : 0);   // follow the hills; Mayavi levitates (+0.35 m, bobbing)
    const T = e.def.trail;
    if (T && sp > 2.5 && Math.random() < dt * T[1]) { _v.set(g.position.x - Math.sin(g.rotation.y) * 0.6 + (Math.random() - 0.5) * 0.4, g.position.y + 0.3 + Math.random() * 0.9, g.position.z - Math.cos(g.rotation.y) * 0.6 + (Math.random() - 0.5) * 0.4); this.parts.burst(_v, T[0], 1, 0.7, 0.55, 0.3); }   // speed sparks / phantom mist trail
    const ST = e.def.stomp;
    if (ST && ST.steps && sp > 0.4) { e.stepAcc += sp * dt; if (e.stepAcc > ST.stride) { e.stepAcc = 0; this.stomp(g.position.x, g.position.z, ST, false); } }   // titan footfall shockwave
    if (s.stun > 0 || sp < 0.2) e.anim.play('idle', 0.2, 1); else e.anim.play(sp > 5 ? 'run' : 'walk', 0.2, Math.max(0.6, sp / 4));
    const P = e.pose; P.atkT = e.atkT; P.castT = e.castT; P.stag = Math.max(0, e.stag); P.stagAmp = e.def.boss ? 0.45 : 1; P.stun = s.stun > 0; P.dead = false; P.spd = sp; P.shield = e.shield > 0;
    e.anim.update(dt, sp);
    // flash + bars
    if (e.flash > 0) { e.flash -= dt; e.mats.forEach(m => m.emissive && m.emissive.setHex(e.flash > 0 ? 0xff4020 : e.baseEm)); }
    const frac = Math.max(0, e.hp / e.maxHp), w = Math.max(1, e.def.scale) * 1.2;
    _v.set(g.position.x, g.position.y + e.h + 0.5, g.position.z);
    e.barBack.position.copy(_v); e.barBack.scale.set(w, 0.14, 1);
    e.barFront.position.copy(_v).addScaledVector(_r, w * (frac - 1) / 2); e.barFront.scale.set(Math.max(0.001, w * frac), 0.1, 1);
  }

  // Phase 4: Subahu two-phase fight.
  // Phase I: bolt volleys (3-fan, reflect with X) + a 0.9 s telegraphed ground shockwave (JUMP it).
  // Phase II (hp < 50%): roar, 360 shield, 3 Rakshasa adds (2 more every 14 s), 5-bolt volleys, wider and faster shockwaves; breaking the shield stuns him 1.6 s.
  subahuAI(e, dt, dist) {
    const pl = this.rama.group.position, g = e.group.position, s = e.status;
    const A = e.ai || (e.ai = { p: 1, sw: -1, swR: 9, swCd: 6, volCd: 4, addCd: 14, adds: [], hadShield: false });
    A.adds = A.adds.filter(a => !a.dead);
    const addAround = type => { const a = Math.random() * 6.283; return this.spawn(type, { x: g.x + Math.cos(a) * 6, z: g.z + Math.sin(a) * 6 }, { spd: 1.1, hp: 1, dmg: 1 }); };
    if (A.p === 1 && e.hp <= e.maxHp * 0.5) {
      A.p = 2; e.shield = 360; A.hadShield = true; A.sw = -1; A.swCd = 2.5; A.volCd = 2.5; A.addCd = 14;
      this.ringFx(g.x, g.z, 14, 0xff3020); this.hud.shake(0.6); this.audio.thunder();
      for (let k = 0; k < 3; k++) A.adds.push(addAround('rakshasa'));
      if (this.onBossPhase) this.onBossPhase(e, 2);
    }
    if (A.hadShield && e.shield <= 0) {   // shield broken: stagger window
      A.hadShield = false; s.stun = 1.6; A.sw = -1; e.castT = -1; e.stag = 0.4; this.hud.banner('SHIELD BROKEN', 'Strike now!'); this.audio.thunder();
      _v.set(g.x, g.y + 2, g.z); this.parts.burst(_v, 0xffc040, 80, 9, 1, -2); this.ringFx(g.x, g.z, 10, 0xffc040);
    }
    if (e.dead || s.stun > 0) return;
    if (A.p === 2 && A.adds.length < 2) { A.addCd -= dt; if (A.addCd <= 0) { A.addCd = 14; for (let k = 0; k < 2; k++) A.adds.push(addAround('rakshasa')); } }
    if (A.sw >= 0) {   // shockwave wind-up: the danger radius glows on the ground, he plants himself
      e.freeze = true; A.sw += dt; e.cd = Math.max(e.cd, 0.5);   // no bolts mid wind-up
      for (let k = 0; k < 4; k++) { const a = Math.random() * 6.283; _v.set(g.x + Math.cos(a) * A.swR, this.world.groundY(g.x, g.z) + 0.25, g.z + Math.sin(a) * A.swR); this.parts.burst(_v, 0xff7a30, 1, 0.6, 0.45, 1.5); }
      if (A.sw >= 0.9) {
        A.sw = -1; A.swCd = A.p === 2 ? 5 : 8;
        this.ringFx(g.x, g.z, A.swR, 0xff3020); this.stomp(g.x, g.z, { dust: 0x6a5040, n: 40, r: A.swR * 0.4, ring: 0xff6a30 }, true);
        this.audio.noise(0.5, 0.4, 300, 'lowpass', 60); this.audio.tone(55, 0.6, 'sine', 0.3, 30);
        if (dist < A.swR && pl.y - this.world.groundY(pl.x, pl.z) < 0.4) this.hurtPlayer(e.dmg * 1.1, g);   // airborne Rama clears it
      }
      return;
    }
    A.swCd -= dt; A.volCd -= dt;
    if (A.swCd <= 0 && dist < 15) { A.sw = 0.0001; A.swR = A.p === 2 ? 12 : 9; e.castT = -1; return; }
    if (A.volCd <= 0 && e.castT < 0 && dist > 6) {
      const n = A.p === 2 ? 5 : 3; A.volCd = A.p === 2 ? 5.5 : 8;
      for (let k = 0; k < n; k++) this.enemyBolt(e, (k - (n - 1) / 2) * 0.28, 0.6);
    }
  }

  enemyBolt(e, off = 0, k = 1) {
    const pl = this.rama.group.position, o = new THREE.Vector3(e.group.position.x, e.group.position.y + e.h * 0.7, e.group.position.z);
    const v = new THREE.Vector3(pl.x, pl.y + 1.1, pl.z).sub(o).normalize().multiplyScalar(16);
    if (off) { const c = Math.cos(off), sn = Math.sin(off), x = v.x; v.x = x * c + v.z * sn; v.z = v.z * c - x * sn; }   // fan volley
    const m = new THREE.Group();
    m.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9a40ff })));
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0xb060ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(2); m.add(sp);
    m.position.copy(o); this.scene.add(m);
    this.proj.push({ kind: 'bolt', mesh: m, vel: v, dmg: e.dmg * 1.2 * k, life: 4, owner: 'enemy', src: e, age: 0 });
  }

  updateProj(dt) {
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const q = this.proj[i]; q.life -= dt; let dead = q.life <= 0;
      if (q.kind === 'arrow') {
        const sp = q.vel.length(), n = Math.max(2, Math.ceil(sp * dt / 0.35)), h = dt / n;   // swept in <= 0.35 m steps: no tunnelling through enemies or posts at low FPS
        for (let s = 0; s < n && !dead; s++) { q.vel.y -= G * h; q.mesh.position.addScaledVector(q.vel, h); dead = this.arrowHit(q); }
        if (!dead) {
          _v.copy(q.mesh.position).add(q.vel); q.mesh.lookAt(_v); q.spin += dt * 14; q.mesh.rotateZ(q.spin);   // fletching spin
          if (q.idx) this.parts.burst(q.mesh.position, ASTRAS[q.idx].col, 1, 0.5, 0.35, 0);
          else if ((q.trailT -= dt) <= 0) { q.trailT = 0.025; this.parts.burst(q.mesh.position, 0xffe9a0, 1, 0.15, 0.22, 0); }
        }
      } else dead = this.boltUpdate(q, dt) || dead;
      if (dead) { if (!q.stuck) this.scene.remove(q.mesh); this.proj.splice(i, 1); }
    }
  }

  // plain arrows stay in the world: stuck in the ground / a trunk, or in the body they hit (and quiver)
  stickArrow(q, parent) {
    if (!this.juice || q.idx) return;
    q.stuck = true; _v.copy(q.vel).normalize(); q.mesh.position.addScaledVector(_v, parent ? 0.25 : 0.4);
    this.juice.stick(q.mesh, parent || null);
  }

  arrowHit(q) {
    const p = q.mesh.position;
    for (const e of this.enemies) {
      if (e.dead || (q.hit && q.hit.has(e))) continue;
      const g = e.group.position, dx = p.x - g.x, dz = p.z - g.z, rr = e.r + 0.2;
      if (dx * dx + dz * dz < rr * rr && p.y > g.y - 0.1 && p.y < g.y + e.h) {
        if (q.idx === 0) {
          const head = p.y > g.y + e.h * 0.8, vl = Math.hypot(q.vel.x, q.vel.z) || 1;   // top fifth of the body is a headshot
          this.damage(e, q.dmg * RES[e.type][0] * (head ? 1.8 : 1), head ? 'head' : '');
          e.kb.x += q.vel.x / vl * 2.2 / M(e); e.kb.z += q.vel.z / vl * 2.2 / M(e);
          this.parts.burst(p, head ? 0xffd24a : 0xff4a2a, head ? 14 : 8, 3, 0.4, -6);
          if (this.juice) { this.juice.hitstop(head ? 0.065 : 0.03); if (head) this.audio.tone(1500, 0.14, 'triangle', 0.09, 2400); }
          if (q.pierce > 0) { q.pierce--; (q.hit || (q.hit = new Set())).add(e); q.vel.multiplyScalar(0.8); q.dmg *= 0.7; return false; }
          this.stickArrow(q, e.group);
        } else this.explode(p, q.idx);
        return true;
      }
    }
    for (const o of this.world.obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z;
      if (dx * dx + dz * dz < o.r * o.r && p.y < this.world.groundY(o.x, o.z) + (o.h || 9)) {
        if (q.idx) this.explode(p, q.idx); else { this.parts.burst(p, 0xffe9a0, 6, 3, 0.3, -6); this.stickArrow(q, null); }
        return true;
      }
    }
    // arrow / Astra entering a pond or the Thunder Falls pool: splash + ripples
    const wb = this.world.inWater ? this.world.inWater(p.x, p.z) : null;
    if (wb && p.y <= wb.y + 0.03) {
      if (q.idx) { p.y = wb.y + 0.05; this.explode(p, q.idx); } else this.world.splash(p.x, p.z, 0.9);
      return true;
    }
    const agy = this.world.groundY(p.x, p.z);   // arrows strike the real terrain surface
    if (p.y <= agy + 0.05) {
      p.y = Math.max(p.y, agy + 0.05);
      if (q.idx) this.explode(p, q.idx);
      else { this.parts.burst(p, 0x8a6a3a, 5, 2, 0.3, -6); if (this.juice) this.juice.puff(p.x, agy + 0.1, p.z, { n: 2, size: 0.5, grow: 2, life: 0.5, spread: 0.6, rise: 0.4, op: 0.35 }); this.stickArrow(q, null); }
      return true;
    }
    return false;
  }

  boltUpdate(q, dt) {
    const p = q.mesh.position; p.addScaledVector(q.vel, dt); q.age += dt;
    this.parts.burst(p, q.owner === 'enemy' ? 0xa040ff : 0xffd24a, 1, 0.4, 0.3, 0);   // comet trail
    if (q.owner === 'enemy') {
      const pp = this.rama.group.position, d = Math.hypot(p.x - pp.x, p.z - pp.z, p.y - (pp.y + 1.1));
      if (this.player.shieldT > 0 && d < 2.6) {   // Raksha reflects the bolt straight back at whoever cast it, a little faster
        q.owner = 'player'; q.life = 3.5; const s = q.src;
        if (s && !s.dead) { _v.set(s.group.position.x - p.x, s.group.position.y + s.h * 0.6 - p.y, s.group.position.z - p.z).normalize(); const rs = q.vel.length() * 1.5; q.vel.copy(_v).multiplyScalar(rs); }
        else q.vel.multiplyScalar(-1.3);
        this.audio.reflect(); this.parts.burst(p, 0xffd24a, 16, 5, 0.4, 0); if (this.juice) this.juice.hitstop(0.05);
        return false;
      }
      if (Math.hypot(p.x - pp.x, p.z - pp.z) < 0.6 && p.y > pp.y - 0.1 && p.y < pp.y + 1.95) { this.hurtPlayer(q.dmg, p); this.parts.burst(p, 0xa040ff, 12, 4, 0.4, 0); return true; }   // capsule, not a sphere
    } else {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const g = e.group.position;
        if (Math.hypot(p.x - g.x, p.z - g.z) < e.r + 0.4 && p.y < g.y + e.h && p.y > g.y) { this.damage(e, q.src === e ? 90 : 60, 'reflect'); this.parts.burst(p, 0xffd24a, 20, 6, 0.5, 0); if (this.juice) this.juice.hitstop(0.07); return true; }
      }
    }
    if (q.age > 0.3) for (const o of this.world.obstacles) {   // trunks and pillars now block bolts: take cover
      const dx = p.x - o.x, dz = p.z - o.z;
      if (dx * dx + dz * dz < o.r * o.r && p.y < this.world.groundY(o.x, o.z) + (o.h || 9)) { this.parts.burst(p, q.owner === 'enemy' ? 0xa040ff : 0xffd24a, 10, 3, 0.4, -2); return true; }
    }
    if (p.y < 0.3 && this.world.inWater && this.world.splash(p.x, p.z, 0.8)) return true;   // bolt hits water
    if (p.y < this.world.groundY(p.x, p.z)) { this.parts.burst(p, q.owner === 'enemy' ? 0xa040ff : 0xffd24a, 8, 3, 0.4, -4); return true; }
    return Math.hypot(p.x, p.z) > this.world.half + 30;
  }

  // Phase 4.1: the preview uses the same power and drop model as the real arrow, stops where it will land, and shows a landing ring.
  updateAim() {
    const p = this.player, vis = p.aim && p.alive;
    this.aimLine.visible = vis; this.landMark.visible = vis;
    if (!vis) { this.lock = null; return; }
    const pw = Math.max(0.25, p.drawing ? p.draw : 0.6), spd = 28 + 42 * pw;
    const o = this.muzzle().clone(), t = this.aimPoint(spd).clone();
    const v = this.launchVel(o, t, spd), pos = o.clone(), arr = this.aimGeo.attributes.position, tof = Math.min(3.5, o.distanceTo(t) / spd);
    let done = false;
    for (let i = 0; i < 40; i++) {
      if (!done && i > 0) {
        v.y -= G * 0.06; pos.addScaledVector(v, 0.06);
        if (i * 0.06 >= tof) { pos.copy(t); done = true; }
        else { const gy = this.world.groundY(pos.x, pos.z); if (pos.y < gy) { pos.y = gy + 0.05; done = true; } }
      }
      arr.setXYZ(i, pos.x, pos.y, pos.z);
    }
    arr.needsUpdate = true;
    this.aimLine.material.opacity = 0.3 + 0.55 * (p.drawing ? p.draw : 0.3);
    const lm = this.landMark, k = 1 + 0.12 * Math.sin(this.time * 8) + (this.lock ? 0.6 : 0);
    lm.position.set(t.x, this.world.groundY(t.x, t.z) + 0.12, t.z); lm.scale.setScalar(k); lm.material.color.setHex(this.lock ? 0xff4a3a : 0xffd24a);
  }
}
