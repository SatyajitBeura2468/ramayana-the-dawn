// Main: renderer, input, player controller, camera, HUD, game flow, pause/settings.
import * as THREE from 'three';
import { loadAssets } from './assets.js';
import { buildWorld, ZONES } from './world.js';
import { createRama } from './characters.js';
import { Combat, ASTRAS } from './combat.js';
import { Story } from './story.js';
import { audio } from './audio.js';
import { createSeasons, RITUS } from './seasons.js';   // Phase 3.7b: four Indian seasons
import { Juice } from './juice.js';   // Phase 4.1: shake, hit-stop, damage numbers, dust, stuck arrows
import { slopeGrad } from './terrain.js';

const $ = id => document.getElementById(id);
const show = (id, v = true) => $(id).classList.toggle('hidden', !v);

let state = 'loading', paused = false, waypoint = null, lastMode = 'endless';
let renderer, scene, camera, world, rama, combat, story, seasons, juice, toastT = 0;
const keys = {};
let shiftHeld = false;   // Phase 3.6a: mirrors e.shiftKey on every key event so Shift can never stick or be missed
const set = { sens: 1, mouse: true };
const cam = { yaw: Math.PI, pitch: 0.25, idle: 9, bobT: 0, bobW: 0, roll: 0, clip: 1, dip: 0, dipV: 0 };   // Phase 4.1: boom clip (camera collision) + landing dip spring   // Phase 3.7a: camera orbit is separate from Rama's facing
const pl = { facingYaw: Math.PI, turnRate: 0, iz: 0, vy: 0, grounded: true, speed: 0, sprint: false, vx: 0, vz: 0, kx: 0, kz: 0, jumpBuf: 0, coyote: 0, jumping: false };   // Phase 4.1: momentum, knockback, jump buffer / coyote time
const clock = new THREE.Clock();

const hud = {
  flash(c) { const f = $('flash'); f.style.background = c; f.style.opacity = 0.45; setTimeout(() => { f.style.opacity = 0; }, 120); },
  shake(a) { if (juice) juice.trauma(a); },
  knock(x, z, m) { const l = Math.hypot(x, z) || 1; pl.kx += x / l * m; pl.kz += z / l * m; },   // hurt knockback
  banner(t, sub = '') {
    const b = $('banner'); b.querySelector('h2').textContent = t; b.querySelector('p').textContent = sub;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  },
  setObjective(t) { $('objective').textContent = t; },
  setWaypoint(v) { waypoint = v; $('compass').classList.toggle('off', !v); },
  dialogue(name, text) { show('dlgName', true); $('dlgName').textContent = name; $('dlgText').textContent = text; show('dialogue', !!text); },
  // Phase 4: title cards, letterboxed cinematic, teleport cut, end of story
  card(t, sub) { const c = $('titleCard'); if (!t) { c.classList.remove('show'); return; } c.querySelector('h2').textContent = t; c.querySelector('p').textContent = sub; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); },
  cine(on) {
    document.body.classList.toggle('cine', on);
    if (state === 'play' || on) show('hud', !on);
    if (on) { rama.setMotion(0, 1, false); pl.speed = 0; pl.vx = pl.vz = pl.kx = pl.kz = 0; pl.sprint = false; if (document.pointerLockElement) document.exitPointerLock(); }
  },
  teleport(x, z, yaw) { rama.group.position.set(x, world.groundY(x, z), z); rama.group.rotation.y = yaw; pl.facingYaw = yaw; pl.vy = 0; pl.grounded = true; pl.speed = 0; pl.vx = pl.vz = pl.kx = pl.kz = 0; },
  finishStory() { state = 'title'; show('hud', false); showCredits(); },
  gameOver() {
    state = 'dead'; show('gameover', true);
    $('goStats').textContent = story.mode === 'story' ? `Act ${story.campaign.actRoman()} \u00b7 ${combat.player.kills} asuras slain` : `Wave ${story.wave} \u00b7 ${combat.player.kills} asuras slain`;
    $('goHint').textContent = story.mode === 'story' ? 'Press R to restart this Act' : 'Press R to rise again';
    if (document.pointerLockElement) document.exitPointerLock();
  }
};

// Phase 3.7b: subtle HUD season toast
function toast(text) { const el = $('seasonToast'); el.textContent = text; el.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => { el.style.opacity = 0; }, 2600); }

function buildSlots() {
  const s = $('slots');
  ASTRAS.forEach((a, i) => { const d = document.createElement('div'); d.className = 'slot'; d.id = 'slot' + i; d.innerHTML = `<b>${i}</b>${a.name}`; s.appendChild(d); });
  const x = document.createElement('div'); x.className = 'slot cd'; x.id = 'slotX'; x.innerHTML = '<b>X</b>Raksha'; s.appendChild(x);
}

function updateHud() {
  const p = combat.player;
  $('hpFill').style.width = (p.hp / p.maxHp * 100) + '%'; $('hpTxt').textContent = Math.ceil(p.hp);
  $('enFill').style.width = p.energy + '%';
  $('sanj').textContent = '\u2756'.repeat(p.sanj);
  $('waveTxt').textContent = story.hudText();
  ASTRAS.forEach((a, i) => { const e = $('slot' + i); e.classList.toggle('on', p.arrow === i); e.classList.toggle('locked', !p.unlocked[i]); e.classList.toggle('low', p.energy < a.cost); });
  $('slotX').style.setProperty('--cd', (p.shieldCd > 0 ? (1 - p.shieldCd / 6) * 100 : 100) + '%');
  $('cross').classList.toggle('on', p.aim && p.alive); $('cross').classList.toggle('lock', !!combat.lock);
  if (waypoint) {
    const g = rama.group.position, dx = waypoint.x - g.x, dz = waypoint.z - g.z;
    $('cmpArrow').style.transform = `rotate(${-(Math.atan2(dx, dz) - cam.yaw)}rad)`;
    $('cmpDist').textContent = Math.round(Math.hypot(dx, dz)) + 'm';
  }
}

const angDiff = (a, b) => ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;   // shortest signed angle a - b
const _foot = new THREE.Vector3(), _grad = { x: 0, z: 0 };

// Phase 4.1: real momentum. Velocity eases toward the input (no instant start / stop), slopes slow the climb and speed the descent,
// water drags, jumps have coyote time + input buffering + variable height + air momentum, hard landings kick up dust and dip the camera,
// hits knock Rama back, and Rama is solid against trunks, pillars and asuras (he slides along them instead of sticking).
function updatePlayer(dt) {
  const p = combat.player; if (!p.alive) return;
  const g = rama.group, wasGround = pl.grounded;
  const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  pl.iz = iz;
  const shift = !!(keys.ShiftLeft || keys.ShiftRight || shiftHeld);
  const locked = p.aim || p.drawing || p.rapid;                    // aiming or drawing: Rama faces the camera and strafes
  const run = shift && !p.aim;
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -fz, rz = fx;   // camera forward / right on the ground plane
  let dx = fx * iz + rx * ix, dz = fz * iz + rz * ix; const dl = Math.hypot(dx, dz), moving = dl > 0.01;
  if (moving) { dx /= dl; dz /= dl; }                              // normalised: no faster diagonals
  let sp = (run ? 10.2 : 4.6) * (p.aim ? 0.55 : 1) * (p.drawing ? 0.7 : 1);
  const prevFace = pl.facingYaw, target = locked ? cam.yaw : moving ? Math.atan2(dx, dz) : pl.facingYaw;
  pl.facingYaw += angDiff(target, pl.facingYaw) * (1 - Math.exp(-(locked ? 18 : 12) * dt));
  const tr = angDiff(pl.facingYaw, prevFace) / Math.max(dt, 1e-4); pl.turnRate += (Math.max(-9, Math.min(9, tr)) - pl.turnRate) * (1 - Math.exp(-10 * dt));
  const fwd = Math.sin(pl.facingYaw) * dx + Math.cos(pl.facingYaw) * dz;   // >0 moving the way Rama faces
  if (locked && moving && fwd < -0.3) sp *= 0.75;                  // backpedal while aiming
  if (moving && pl.grounded) {
    slopeGrad(g.position.x, g.position.z, _grad);
    sp *= Math.max(0.62, Math.min(1.22, 1 - 0.95 * (_grad.x * dx + _grad.z * dz)));   // uphill is slower, downhill faster
    if (world.inWater(g.position.x, g.position.z)) sp *= 0.78;     // wading drag
  }
  // ---- momentum ----
  const k = pl.grounded ? (moving ? (run ? 9 : 13) : 12) : 3.2, a = 1 - Math.exp(-k * dt);   // ground: snappy but not instant; air: keeps momentum, limited steering
  pl.vx += ((moving ? dx * sp : 0) - pl.vx) * a; pl.vz += ((moving ? dz * sp : 0) - pl.vz) * a;
  const kx = pl.kx, kz = pl.kz, kd = Math.exp(-8 * dt); pl.kx *= kd; pl.kz *= kd;   // hurt knockback decays fast
  const bx0 = g.position.x, bz0 = g.position.z, ex = (pl.vx + kx) * dt, ez = (pl.vz + kz) * dt;
  g.position.x += ex; g.position.z += ez;
  // ---- jump: input buffer, coyote time, variable height, heavier fall ----
  pl.jumpBuf = Math.max(0, pl.jumpBuf - dt); pl.coyote = pl.grounded ? 0.12 : Math.max(0, pl.coyote - dt);
  if ((pl.jumpBuf > 0 || keys.Space) && (pl.grounded || pl.coyote > 0) && !pl.jumping) {
    pl.vy = 9.2; pl.grounded = false; pl.jumping = true; pl.jumpBuf = 0; pl.coyote = 0;
    if (juice && !world.inWater(g.position.x, g.position.z)) juice.puff(g.position.x, world.groundY(g.position.x, g.position.z) + 0.1, g.position.z, { n: 3, size: 0.5, spread: 0.9, rise: 0.3, op: 0.3 });
  }
  if (pl.jumping && !keys.Space && pl.vy > 4.5) pl.vy = 4.5;      // let go early = short hop
  pl.vy -= (pl.vy < 0 ? 36 : 26) * dt; g.position.y += pl.vy * dt;
  let gy = world.groundY(g.position.x, g.position.z);   // rolling terrain height (0.3 on top of the Thunder Falls stone bridge)
  if (wasGround && pl.vy <= 0 && g.position.y - gy < 0.5 && g.position.y > gy) g.position.y = gy;   // stick to the ground when running downhill (no fake "mid-air")
  let landed = false;
  if (g.position.y <= gy) {
    const impact = -pl.vy; landed = !pl.grounded;
    g.position.y = gy; pl.vy = 0; pl.grounded = true; pl.jumping = false;
    if (landed && impact > 6) {   // hard landing: dust ring, thud, camera dip, a little lost momentum
      const lk = Math.min(1, (impact - 6) / 12);
      if (juice && !world.inWater(g.position.x, g.position.z)) juice.ring(g.position.x, gy + 0.05, g.position.z, 2 + 3 * lk, 6 + Math.round(6 * lk), { size: 0.45 + 0.4 * lk, op: 0.3 });
      audio.noise(0.12, 0.08 + 0.12 * lk, 200, 'lowpass', 70); audio.tone(58, 0.14, 'sine', 0.08 + 0.1 * lk, 36);
      cam.dipV -= 2 + 6 * lk; hud.shake(0.03 + 0.12 * lk); pl.vx *= 1 - 0.3 * lk; pl.vz *= 1 - 0.3 * lk;
    }
  }
  // ---- solid: trunks, pillars, asuras ----
  world.resolve(g.position, 0.5); combat.separatePlayer(g.position, 0.5); world.resolve(g.position, 0.5);
  const cx = g.position.x - bx0 - ex, cz = g.position.z - bz0 - ez, cl = Math.hypot(cx, cz);
  if (cl > 1e-4) { const nx = cx / cl, nz = cz / cl, vn = pl.vx * nx + pl.vz * nz; if (vn < 0) { pl.vx -= vn * nx; pl.vz -= vn * nz; } }   // slide along what we hit
  gy = world.groundY(g.position.x, g.position.z); if (pl.grounded) g.position.y = gy;   // re-ground after collision pushes
  const speed = Math.hypot(pl.vx, pl.vz) < 0.15 ? 0 : Math.hypot(pl.vx, pl.vz);   // the REAL speed: strides and footsteps match the motion, even when blocked
  pl.speed = speed; pl.sprint = run && moving && speed > 5;
  world.waterStep(dt, g.position, speed, landed);   // Phase 3.5: wading / jump splashes
  g.rotation.y = pl.facingYaw;
  rama.setMotion(speed, locked && fwd < -0.3 ? -1 : 1, pl.sprint);
  Object.assign(rama.pose, { grounded: pl.grounded, vy: pl.vy, aim: p.aim, pitch: -(cam.pitch - 0.25) * 0.55, turn: speed > 1 ? pl.turnRate : 0 });   // feeds the bone-layer animation
  footsteps();
}

// Phase 3.7a: footstep dust puffs + soft thuds, synced to the stride phase of the walk/run clip (two footfalls per cycle)
let lastStep = -1;
function footsteps() {
  if (!pl.grounded || pl.speed < 1.2) { lastStep = -1; return; }
  const s = rama.stridePhase() < 0.5 ? 0 : 1;
  if (lastStep < 0) { lastStep = s; return; }
  if (s === lastStep) return;
  lastStep = s;
  const g = rama.group.position, f = pl.facingYaw, side = s ? 1 : -1, x = g.x + -Math.cos(f) * 0.13 * side, z = g.z + Math.sin(f) * 0.13 * side;
  audio.noise(pl.sprint ? 0.1 : 0.08, pl.sprint ? 0.07 : 0.045, 180, 'lowpass', 70); audio.tone(pl.sprint ? 78 : 66, 0.09, 'sine', pl.sprint ? 0.06 : 0.035, 42);
  if (!world.inWater(x, z)) juice.puff(x, world.groundY(x, z) + 0.08, z, { n: pl.sprint ? 2 : 1, size: pl.sprint ? 0.55 : 0.38, grow: 2.2, life: 0.55, spread: pl.sprint ? 1.1 : 0.6, rise: 0.35, op: 0.3 });
}

const _t = new THREE.Vector3(), _want = new THREE.Vector3(), _look = new THREE.Vector3();
function updateCamera(dt) {
  const g = rama.group, p = combat.player;
  juice.unshake(camera);   // remove last frame's shake so the follow lerp never sees it
  // gently swing the camera behind Rama while he runs (not while orbiting by hand, aiming, or coming toward the camera)
  cam.idle += dt;
  if (!p.aim && !p.drawing && pl.speed > 1 && pl.iz >= 0 && cam.idle > 1.2) cam.yaw += angDiff(pl.facingYaw, cam.yaw) * (1 - Math.exp(-0.9 * dt));
  const dist = p.aim ? 3.4 : 6.8, side = p.aim ? 1.0 : 0;
  _t.set(g.position.x, g.position.y + 1.6, g.position.z);
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -fz, rz = fx, cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  cam.dipV += (-cam.dip * 90 - cam.dipV * 12) * dt; cam.dip += cam.dipV * dt;   // landing dip: a damped spring
  _want.set(_t.x - fx * dist * cp + rx * side, _t.y + dist * sp, _t.z - fz * dist * cp + rz * side);
  // camera collision: pull the boom in when a trunk or pillar is in the way, ease back out slowly (no popping)
  const bx = _want.x - _t.x, by = _want.y - _t.y, bz = _want.z - _t.z, bl2 = bx * bx + bz * bz; let f = 1;
  if (bl2 > 1e-4) for (const o of world.obstacles) {
    const ox = _t.x - o.x, oz = _t.z - o.z; if (o.r < 0.45 || ox > 14 || ox < -14 || oz > 14 || oz < -14) continue;
    const rr = o.r + 0.35, b = ox * bx + oz * bz, c = ox * ox + oz * oz - rr * rr; if (c < 0) continue;
    const disc = b * b - bl2 * c; if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / bl2;
    if (t > 0 && t < f && _t.y + by * t < world.groundY(o.x, o.z) + (o.h || 9)) f = t;
  }
  f = Math.max(0.3, f - 0.05); cam.clip += (f - cam.clip) * (1 - Math.exp(-(f < cam.clip ? 24 : 3) * dt));
  _want.set(_t.x + bx * cam.clip, _t.y + by * cam.clip + cam.dip, _t.z + bz * cam.clip);
  camera.position.lerp(_want, 1 - Math.exp(-(p.aim ? 14 : 9) * dt));   // a touch of lag when running, snappy when aiming
  // damped walk / run bob (off when aiming)
  const wantBob = pl.grounded && pl.speed > 1 && !p.aim ? 1 : 0; cam.bobW += (wantBob - cam.bobW) * (1 - Math.exp(-6 * dt)); cam.bobT += pl.speed * dt * 0.62;
  camera.position.y += Math.sin(cam.bobT * 2) * (pl.sprint ? 0.05 : 0.028) * cam.bobW;
  const camFloor = world.groundY(camera.position.x, camera.position.z) + 0.5; if (camera.position.y < camFloor) camera.position.y = camFloor;   // never dip below the hills
  _look.set(_t.x + fx * 10, _t.y - sp * 10, _t.z + fz * 10);
  camera.lookAt(_look);
  const bank = Math.max(-0.045, Math.min(0.045, -pl.turnRate * 0.007 * (p.aim ? 0 : 1))); cam.roll += (bank - cam.roll) * (1 - Math.exp(-5 * dt)); camera.rotateZ(cam.roll);   // subtle banking in turns
  juice.shake(camera, dt);   // smooth-noise trauma shake (position + roll)
  const fov = (p.aim ? 50 : pl.sprint ? 66 : 60) + juice.tr * 2.5; if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-8 * dt)); camera.updateProjectionMatrix(); }   // wider FOV while sprinting, a small punch on impacts
}

function titleCamera(t) {
  const [cx, cz] = ZONES.ashram, a = t * 0.1;
  camera.position.set(cx + Math.cos(a) * 40, 14, cz + Math.sin(a) * 40); camera.lookAt(cx, 3, cz);
}

function placeRama(x, z, yaw) {
  rama.group.position.set(x, world.groundY(x, z), z); cam.yaw = yaw; cam.pitch = 0.25; cam.idle = 9; pl.facingYaw = yaw; pl.turnRate = 0; pl.vy = 0; pl.grounded = true; pl.speed = 0; pl.sprint = false; pl.vx = pl.vz = pl.kx = pl.kz = 0; pl.jumpBuf = 0; pl.coyote = 0; pl.jumping = false; cam.clip = 1; cam.dip = cam.dipV = 0;
  camera.position.set(x - Math.sin(yaw) * 6, world.groundY(x, z) + 4, z - Math.cos(yaw) * 6);
}
// Phase 4: one entry point for both modes; R restarts the current mode (Story restarts the current Act)
function begin(mode, act = 0) {
  audio.init(); audio.conch(); lastMode = mode;
  show('title', false); show('credits', false); show('gameover', false); show('pause', false); show('settings', false); document.body.classList.remove('cine'); show('hud', true);
  state = 'play'; paused = false; $('titleCard').classList.remove('show');
  combat.reset(mode !== 'story'); juice.reset(); hud.setWaypoint(null);
  if (mode === 'story') { const sp = story.campaign.startPos(act); placeRama(sp.x, sp.z, sp.yaw); story.startStory(act); }
  else { placeRama(0, 6, Math.PI); story.startEndless(); }
}
const startEndless = () => begin('endless');
function showCredits() {
  audio.init(); show('title', false); const c = $('credits'); show('credits', true);
  const s = c.querySelector('.credits-scroll'); s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; audio.setAct('newdawn');
}
function toTitle() { state = 'title'; paused = false; story.campaign.stop(); show('credits', false); show('title', true); show('hud', false); }

function setPause(v) {
  if (state !== 'play') return;
  paused = v; show('pause', v); if (!v) show('settings', false);
  if (v && document.pointerLockElement) document.exitPointerLock();
}

function bindInput() {
  addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    shiftHeld = e.shiftKey;   // re-sync Shift on EVERY keydown (even repeats) so it never sticks or misses
    if (!$('credits').classList.contains('hidden')) { if (e.code === 'Escape' || e.code === 'Space') toTitle(); return; }
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === 'Space') pl.jumpBuf = 0.14;   // jump input buffer: press just before landing and it still jumps
    if (e.code === 'KeyR' && state === 'dead') begin(lastMode, lastMode === 'story' ? story.campaign.checkpoint : 0);
    if (state !== 'play') return;
    if (e.code === 'Escape' || e.code === 'KeyP') setPause(!paused);
    if (e.code === 'KeyV') { setPause(true); show('settings', true); show('pause', false); }
    if (paused) return;
    if (story.inCine()) { if (e.code === 'Space' || e.code === 'Enter') story.skipCine(); return; }   // Phase 4: Space skips the epilogue
    const p = combat.player;
    if (e.code === 'KeyT') seasons.next();   // cycle Vasanta, Varsha, Sharad, Hemanta
    if (e.code === 'KeyE') combat.startDraw();
    if (e.code === 'KeyF') { p.rapid = true; }
    if (e.code === 'KeyQ') combat.toggleAim();
    if (e.code === 'KeyX') combat.raksha();
    const m = /^Digit([0-5])$/.exec(e.code); if (m) combat.selectArrow(+m[1]);
  });
  addEventListener('keyup', e => {
    keys[e.code] = false; shiftHeld = e.shiftKey;
    if (e.code === 'Shift' || e.key === 'Shift') { keys.ShiftLeft = false; keys.ShiftRight = false; shiftHeld = false; }
    if (e.code === 'KeyE' && state === 'play') combat.releaseDraw();
    if (e.code === 'KeyF') combat.player.rapid = false;
  });
  addEventListener('blur', () => { shiftHeld = false; Object.keys(keys).forEach(k => { keys[k] = false; }); if (combat) { combat.player.rapid = false; combat.player.drawing = false; } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
  renderer.domElement.addEventListener('click', () => { if (state === 'play' && !paused && set.mouse && !document.pointerLockElement) renderer.domElement.requestPointerLock(); });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && state === 'play' && !paused && $('settings').classList.contains('hidden')) setPause(true); });
  document.addEventListener('mousemove', e => {
    if (document.pointerLockElement !== renderer.domElement || paused || state !== 'play') return;
    cam.yaw -= e.movementX * 0.0022 * set.sens; cam.pitch = Math.max(-0.25, Math.min(0.9, cam.pitch + e.movementY * 0.0022 * set.sens)); cam.idle = 0;
  });
  // Phase 3.7a: without pointer lock, hold the right mouse button and drag to orbit the camera
  let orbiting = false;
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
  renderer.domElement.addEventListener('mousedown', e => { if (e.button === 2) orbiting = true; });
  addEventListener('mouseup', e => { if (e.button === 2) orbiting = false; });
  document.addEventListener('mousemove', e => {
    if (!orbiting || document.pointerLockElement === renderer.domElement || paused || state !== 'play') return;
    cam.yaw -= e.movementX * 0.0055 * set.sens; cam.pitch = Math.max(-0.25, Math.min(0.9, cam.pitch + e.movementY * 0.0055 * set.sens)); cam.idle = 0;
  });
  $('btnStory').onclick = () => begin('story', 0);
  $('btnEndless').onclick = startEndless;
  $('btnCredits').onclick = showCredits;
  $('btnResume').onclick = () => setPause(false);
  $('btnSettings').onclick = () => { show('pause', false); show('settings', true); };
  $('btnBack').onclick = () => { show('settings', false); show('pause', true); };
  $('setSens').oninput = e => { set.sens = +e.target.value; };
  $('setMouse').onchange = e => { set.mouse = e.target.checked; };
  $('setVol').oninput = e => audio.setVolume(+e.target.value);
  $('setSeason').onchange = e => seasons.set(+e.target.value);
  $('setAuto').onchange = e => { seasons.auto = e.target.checked; };
  $('setShadow').onchange = e => { renderer.shadowMap.enabled = e.target.checked; world.sun.castShadow = e.target.checked; scene.traverse(o => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; }); };
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
}

const _titlePos = new THREE.Vector3(0, 0, -10);
function loop() {
  requestAnimationFrame(loop);
  const rdt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (state === 'title' || state === 'loading') { world.update(rdt, t, _titlePos); seasons.update(rdt, t, _titlePos); titleCamera(t); }
  else if (!paused) {
    const dt = juice.step(rdt);   // hit-stop and slow-mo scale the whole simulation
    story.update(dt); const cin = story.inCine(); if (!cin) updatePlayer(dt);
    combat.update(dt);
    rama.update(dt, pl.speed);   // actual movement speed (walk 4.6, sprint 10.2)
    world.update(dt, t, rama.group.position); seasons.update(dt, t, rama.group.position);
    if (cin) { juice.last.set(0, 0, 0); story.cineCamera(camera); } else updateCamera(dt);   // Phase 4: scripted camera during the epilogue
    juice.update(dt); updateHud();   // seasons after world: modifiers sit on top of the Act atmosphere
  }
  world.followCamera(camera);
  renderer.render(scene, camera);
}

async function boot() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  $('game').appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1200);
  await loadAssets(f => { $('loadfill').style.width = Math.round(f * 100) + '%'; $('loadtxt').textContent = Math.round(f * 100) + '%'; });
  world = buildWorld(scene);
  rama = createRama(); rama.group.position.set(0, 0, 6); scene.add(rama.group);
  combat = new Combat(scene, camera, world, rama, audio, hud);
  juice = new Juice(scene, camera, world, audio); combat.juice = juice;   // Phase 4.1
  story = new Story(combat, hud, world);
  seasons = createSeasons(scene, world, audio, r => { $('setSeason').value = RITUS.indexOf(r); toast('Ritu: ' + r.name + ' (' + r.sub + ')'); }); world.seasons = seasons; $('setSeason').value = 0;
  world.validate(renderer, camera);   // Phase 3.5: swap in stock materials if any custom shader fails to link
  buildSlots(); bindInput();
  show('loading', false); show('title', true); state = 'title';
  loop();
}
boot().catch(err => { console.error(err); $('loadtxt').textContent = 'Failed to load: ' + err.message; });
