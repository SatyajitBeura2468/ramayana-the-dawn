// Phase 4.1 Juice: the "feel" layer.
// Camera trauma shake (smooth noise, not random jitter), hit-stop and slow-mo, floating damage numbers, hit markers,
// soft dust puffs, arrows that stick and quiver, kill streaks and a low-HP vignette.
// Everything is pooled, so nothing allocates per frame.
import * as THREE from 'three';

const CSS = `
#jx{position:fixed;inset:0;pointer-events:none;z-index:11;overflow:hidden}
body.cine #jx{display:none}
.jx-n{position:absolute;left:0;top:0;font:700 22px Georgia,serif;color:#fff;text-shadow:0 2px 3px #000,0 0 8px rgba(0,0,0,.7);white-space:nowrap;opacity:0;will-change:transform,opacity}
.jx-n.head{color:#ffd24a;font-size:30px;text-shadow:0 2px 3px #000,0 0 14px #ff9a1a}
.jx-n.burn{color:#ff8a3a;font-size:17px}.jx-n.poison{color:#7aff7a;font-size:17px}.jx-n.shield{color:#7ad0ff;font-size:18px}
.jx-n.hurt{color:#ff5a5a;font-size:28px}.jx-n.reflect{color:#ffe9a0;font-size:26px;text-shadow:0 2px 3px #000,0 0 12px #ffc84a}
.jx-n.big{font-size:34px;color:#ffb347}
.jx-hm{position:absolute;left:50%;top:50%;width:0;height:0;opacity:0}
.jx-hm::before,.jx-hm::after{content:'';position:absolute;left:-13px;top:-1.5px;width:26px;height:3px;background:#fff;box-shadow:0 0 5px #000}
.jx-hm::before{transform:rotate(45deg)}.jx-hm::after{transform:rotate(-45deg)}
.jx-hm.kill::before,.jx-hm.kill::after{background:#ff4a3a;left:-17px;width:34px}
.jx-hm.show{animation:jxhm .22s ease-out}
@keyframes jxhm{0%{opacity:1;transform:scale(1.5)}100%{opacity:0;transform:scale(.8)}}
.jx-vig{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 45%,rgba(150,0,0,.62) 100%)}
.jx-streak{position:absolute;left:0;right:0;top:20%;text-align:center;font:700 30px Georgia,serif;letter-spacing:.2em;color:#ffd24a;text-shadow:0 0 16px #ff8a1a,0 2px 4px #000;opacity:0}
.jx-streak.show{animation:jxst 1.4s ease-out}
@keyframes jxst{0%{opacity:0;transform:scale(1.7)}12%{opacity:1;transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
`;

const NOISE = (t, s) => Math.sin(t * 19.1 + s) * 0.5 + Math.sin(t * 31.7 + s * 2.3) * 0.3 + Math.sin(t * 47.3 + s * 3.1) * 0.2;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion();
const STREAKS = ['', '', 'DOUBLE STRIKE', 'TRIPLE STRIKE', 'RAMPAGE', 'DHARMA YUDDHA'];

function dustTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Juice {
  constructor(scene, camera, world, audio) {
    Object.assign(this, { scene, camera, world, audio });
    this.tr = 0; this.stopT = 0; this.slowT = 0; this.slowS = 1; this.time = 0; this.last = new THREE.Vector3(); this.lastRoll = 0;
    // ---- DOM layer ----
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div'); root.id = 'jx'; document.body.appendChild(root);
    this.vig = document.createElement('div'); this.vig.className = 'jx-vig'; root.appendChild(this.vig);
    this.hm = document.createElement('div'); this.hm.className = 'jx-hm'; root.appendChild(this.hm);
    this.streakEl = document.createElement('div'); this.streakEl.className = 'jx-streak'; root.appendChild(this.streakEl);
    this.nums = []; this.numFree = [];
    for (let i = 0; i < 28; i++) { const el = document.createElement('div'); el.className = 'jx-n'; root.appendChild(el); this.numFree.push(el); }
    this.hpFrac = 1; this.streakN = 0; this.streakT = -99;
    // ---- dust puffs (normal-blended sprites that grow and fade) ----
    this.tex = dustTex(); this.puffs = []; this.pi = 0;
    for (let i = 0; i < 64; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; scene.add(s); this.puffs.push({ s, v: new THREE.Vector3(), t: 1, life: 1, s0: 1, s1: 2, op: 0.4, spin: 0 });
    }
    this.stuck = [];
  }

  reset() {
    this.tr = 0; this.stopT = 0; this.slowT = 0; this.streakN = 0; this.streakT = -99; this.hpFrac = 1; this.last.set(0, 0, 0);
    this.nums.forEach(n => { n.el.style.opacity = 0; this.numFree.push(n.el); }); this.nums.length = 0;
    this.puffs.forEach(p => { p.s.visible = false; p.t = 1; });
    this.stuck.forEach(a => { if (a.mesh.parent) a.mesh.parent.remove(a.mesh); }); this.stuck.length = 0;
    this.vig.style.opacity = 0;
  }

  // ---------- camera trauma ----------
  trauma(a) { this.tr = Math.min(1, this.tr + a * 1.2); }
  // call at the START of the camera update: undoes last frame's offset so the position lerp never sees the shake
  unshake(cam) { cam.position.sub(this.last); this.last.set(0, 0, 0); }
  // call at the END of the camera update (after lookAt): applies this frame's smooth-noise offset and roll
  shake(cam, dt) {
    this.tr = Math.max(0, this.tr - dt * 1.5);
    if (this.tr < 0.002) { this.lastRoll = 0; return; }
    const k = Math.pow(this.tr, 1.5), t = this.time * 1.0;
    this.last.set(NOISE(t, 1.1) * k * 0.5, NOISE(t, 7.7) * k * 0.4, NOISE(t, 13.3) * k * 0.5);
    cam.position.add(this.last); cam.rotateZ(NOISE(t, 21.9) * k * 0.035);
  }

  // ---------- time ----------
  hitstop(s) { this.stopT = Math.min(0.12, Math.max(this.stopT, s)); }
  slow(dur, scale) { this.slowT = Math.max(this.slowT, dur); this.slowS = scale; }
  // returns the scaled dt the game simulation should use this frame
  step(rdt) {
    if (this.stopT > 0) { this.stopT -= rdt; return rdt * 0.03; }
    if (this.slowT > 0) { this.slowT -= rdt; const k = this.slowT > 0.3 ? this.slowS : this.slowS + (1 - this.slowS) * (1 - Math.max(0, this.slowT) / 0.3); return rdt * k; }
    return rdt;
  }

  // ---------- floating numbers + hit markers ----------
  number(pos, text, kind = '', rise = 1) {
    const el = this.numFree.pop(); if (!el) return;
    el.className = 'jx-n ' + kind; el.textContent = typeof text === 'number' ? Math.max(1, Math.round(text)) : text;
    this.nums.push({ el, x: pos.x, y: pos.y, z: pos.z, t: 0, life: 0.95, jx: (Math.random() - 0.5) * 34, rise });
  }
  marker(kill) { const h = this.hm; h.className = 'jx-hm' + (kill ? ' kill' : ''); void h.offsetWidth; h.classList.add('show'); }
  streak(text) { const s = this.streakEl; s.textContent = text; s.classList.remove('show'); void s.offsetWidth; s.classList.add('show'); }

  // called by Combat.kill: hit marker, kill streak, kill-cam feel
  kill(e) {
    this.marker(true); this.hitstop(e.def.boss ? 0.12 : 0.06);
    this.streakN = this.time - this.streakT < 4 ? this.streakN + 1 : 1; this.streakT = this.time;
    if (this.streakN >= 2) { this.streak(STREAKS[Math.min(5, this.streakN)]); this.audio.tone(520 + this.streakN * 90, 0.18, 'triangle', 0.07, 900 + this.streakN * 90); }
    if (e.def.boss) this.slow(1.1, 0.25);
  }

  // ---------- dust ----------
  // n soft puffs at a point (footsteps, impacts, landings)
  puff(x, y, z, o = {}) {
    const n = o.n || 3, size = o.size || 0.9, grow = o.grow || 2.4, life = o.life || 0.7, col = o.col === undefined ? 0xb9a888 : o.col, sp = o.spread === undefined ? 1.2 : o.spread, rise = o.rise === undefined ? 0.6 : o.rise, op = o.op || 0.42;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[this.pi++ % this.puffs.length], a = Math.random() * 6.283, r = Math.random() * sp;
      p.s.position.set(x + Math.cos(a) * 0.15, y, z + Math.sin(a) * 0.15); p.v.set(Math.cos(a) * r, rise * (0.6 + Math.random() * 0.8), Math.sin(a) * r);
      p.t = 0; p.life = life * (0.7 + Math.random() * 0.6); p.s0 = size * (0.6 + Math.random() * 0.5); p.s1 = p.s0 * grow; p.op = op * (0.7 + Math.random() * 0.5); p.spin = (Math.random() - 0.5) * 1.4;
      p.s.material.color.setHex(col); p.s.material.rotation = Math.random() * 6.283; p.s.visible = true;
    }
  }
  // expanding ring of dust along the ground (hard landings, stomps)
  ring(x, y, z, speed, n = 12, o = {}) {
    for (let i = 0; i < n; i++) {
      const p = this.puffs[this.pi++ % this.puffs.length], a = (i / n) * 6.283 + Math.random() * 0.3;
      p.s.position.set(x + Math.cos(a) * 0.3, y + 0.1, z + Math.sin(a) * 0.3); p.v.set(Math.cos(a) * speed, 0.35, Math.sin(a) * speed);
      p.t = 0; p.life = (o.life || 0.7) * (0.8 + Math.random() * 0.4); p.s0 = (o.size || 0.8); p.s1 = p.s0 * 2.6; p.op = o.op || 0.4; p.spin = (Math.random() - 0.5);
      p.s.material.color.setHex(o.col === undefined ? 0xb9a888 : o.col); p.s.material.rotation = Math.random() * 6.283; p.s.visible = true;
    }
  }

  // ---------- stuck arrows ----------
  stick(mesh, parent) {
    if (parent) parent.attach(mesh);
    if (this.stuck.length >= 36) { const o = this.stuck.shift(); if (o.mesh.parent) o.mesh.parent.remove(o.mesh); }
    this.stuck.push({ mesh, t: 0, life: parent ? 5 : 9, base: mesh.quaternion.clone(), parented: !!parent, sc: mesh.scale.x });
  }

  // ---------- per frame ----------
  setHp(frac) { this.hpFrac = frac; }
  update(dt) {
    this.time += dt;
    // numbers
    const W = innerWidth, H = innerHeight, cam = this.camera;
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]; n.t += dt;
      const k = n.t / n.life; _p.set(n.x, n.y + n.t * 1.1 * n.rise, n.z).project(cam);
      if (k >= 1 || _p.z > 1) { n.el.style.opacity = 0; this.numFree.push(n.el); this.nums.splice(i, 1); continue; }
      const pop = n.t < 0.12 ? 1 + (1 - n.t / 0.12) * 0.7 : 1, sx = (_p.x * 0.5 + 0.5) * W + n.jx, sy = (-_p.y * 0.5 + 0.5) * H;
      n.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%) scale(${pop.toFixed(2)})`;
      n.el.style.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    }
    // dust puffs
    for (const p of this.puffs) {
      if (p.t >= p.life) { if (p.s.visible) { p.s.visible = false; } continue; }
      p.t += dt; const k = Math.min(1, p.t / p.life), d = Math.exp(-2.4 * dt);
      p.v.x *= d; p.v.z *= d; p.v.y *= Math.exp(-1.2 * dt);
      p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.s0 + (p.s1 - p.s0) * Math.sqrt(k));
      p.s.material.opacity = p.op * Math.pow(1 - k, 1.6); p.s.material.rotation += p.spin * dt;
    }
    // stuck arrows: quiver on impact, shrink away at the end, vanish with their parent
    for (let i = this.stuck.length - 1; i >= 0; i--) {
      const a = this.stuck[i]; a.t += dt;
      if (a.t > a.life || !a.mesh.parent || (a.parented && !a.mesh.parent.parent)) { if (a.mesh.parent) a.mesh.parent.remove(a.mesh); this.stuck.splice(i, 1); continue; }
      const w = Math.exp(-a.t * 8) * Math.sin(a.t * 52) * 0.11; a.mesh.quaternion.copy(a.base); a.mesh.rotateX(w);
      const left = a.life - a.t; if (left < 0.8) a.mesh.scale.setScalar(a.sc * Math.max(0.01, left / 0.8));
    }
    // vignette: pulses when HP is low
    const low = Math.max(0, Math.min(1, (0.4 - this.hpFrac) / 0.4));
    this.vig.style.opacity = low > 0 ? (low * (0.55 + 0.35 * Math.sin(this.time * 6))).toFixed(3) : 0;
  }
}
