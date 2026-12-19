// Main: renderer, input, player controller, camera, HUD, game flow, pause/settings.
import * as THREE from 'three';
import { loadAssets } from './assets.js';
import { buildWorld, ZONES } from './world.js';
import { createRama } from './characters.js';
import { Combat, ASTRAS } from './combat.js';
import { Story } from './story.js';
import { audio } from './audio.js';
import { createSeasons, RITUS } from './seasons.js';   // Phase 3.7b: four Indian seasons

const $ = id => document.getElementById(id);
const show = (id, v = true) => $(id).classList.toggle('hidden', !v);

let state = 'loading', paused = false, shakeAmt = 0, waypoint = null, lastMode = 'endless';
let renderer, scene, camera, world, rama, combat, story, seasons, toastT = 0;
const keys = {};
let shiftHeld = false;   // Phase 3.6a: mirrors e.shiftKey on every key event so Shift can never stick or be missed
const set = { sens: 1, mouse: true };
const cam = { yaw: Math.PI, pitch: 0.25, idle: 9, bobT: 0, bobW: 0, roll: 0 };   // Phase 3.7a: camera orbit is separate from Rama's facing
const pl = { facingYaw: Math.PI, turnRate: 0, iz: 0, vy: 0, grounded: true, speed: 0, sprint: false };
const clock = new THREE.Clock();

const hud = {
  flash(c) { const f = $('flash'); f.style.background = c; f.style.opacity = 0.45; setTimeout(() => { f.style.opacity = 0; }, 120); },
  shake(a) { shakeAmt = Math.max(shakeAmt, a); },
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
    if (on) { rama.setMotion(0, 1, false); pl.speed = 0; pl.sprint = false; if (document.pointerLockElement) document.exitPointerLock(); }
  },
  teleport(x, z, yaw) { rama.group.position.set(x, world.groundY(x, z), z); rama.group.rotation.y = yaw; pl.facingYaw = yaw; pl.vy = 0; pl.grounded = true; pl.speed = 0; },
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
const _foot = new THREE.Vector3();

function updatePlayer(dt) {
  const p = combat.player; if (!p.alive) return;
  const g = rama.group, wasGround = pl.grounded;
  // Phase 3.7a: camera-relative movement. W/Up forward, S/Down back, A/Left left, D/Right right (relative to the camera orbit yaw).
  const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  pl.iz = iz;
  const shift = !!(keys.ShiftLeft || keys.ShiftRight || shiftHeld);
  const locked = p.aim || p.drawing || p.rapid;                    // aiming or drawing: Rama faces the camera and strafes
  const run = shift && !p.aim;
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -fz, rz = fx;   // camera forward / right on the ground plane
  let dx = fx * iz + rx * ix, dz = fz * iz + rz * ix; const dl = Math.hypot(dx, dz), moving = dl > 0.01;
  if (moving) { dx /= dl; dz /= dl; }                              // normalised: no faster diagonals
  // Phase 3.7a stride matching: walk 4.6 m/s (Xbot walk clip timeScale = speed / 2.2), sprint 10.2 m/s (run clip timeScale = speed / 5.4)
  let sp = (run ? 10.2 : 4.6) * (p.aim ? 0.55 : 1) * (p.drawing ? 0.7 : 1);
  // facing: toward the movement direction when free, locked to the camera when aiming
  const prevFace = pl.facingYaw, target = locked ? cam.yaw : moving ? Math.atan2(dx, dz) : pl.facingYaw;
  pl.facingYaw += angDiff(target, pl.facingYaw) * (1 - Math.exp(-(locked ? 18 : 12) * dt));
  const tr = angDiff(pl.facingYaw, prevFace) / Math.max(dt, 1e-4); pl.turnRate += (Math.max(-9, Math.min(9, tr)) - pl.turnRate) * (1 - Math.exp(-10 * dt));
  const fwd = Math.sin(pl.facingYaw) * dx + Math.cos(pl.facingYaw) * dz;   // >0 moving the way Rama faces
  if (locked && moving && fwd < -0.3) sp *= 0.75;                  // backpedal while aiming
  if (moving) { g.position.x += dx * sp * dt; g.position.z += dz * sp * dt; }
  if (keys.Space && pl.grounded) { pl.vy = 8; pl.grounded = false; }
  pl.vy -= 24 * dt; g.position.y += pl.vy * dt;
  let gy = world.groundY(g.position.x, g.position.z);   // rolling terrain height (0.3 on top of the Thunder Falls stone bridge)
  if (wasGround && pl.vy <= 0 && g.position.y - gy < 0.5 && g.position.y > gy) g.position.y = gy;   // stick to the ground when running downhill (no fake "mid-air")
  if (g.position.y <= gy) { g.position.y = gy; pl.vy = 0; pl.grounded = true; }
  world.resolve(g.position, 0.5);
  gy = world.groundY(g.position.x, g.position.z); if (pl.grounded) g.position.y = gy;   // re-ground after collision pushes
  const speed = moving ? sp : 0;
  pl.speed = speed; pl.sprint = run && moving;
  world.waterStep(dt, g.position, speed, !wasGround && pl.grounded);   // Phase 3.5: wading / jump splashes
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
  if (!world.inWater(x, z)) combat.parts.burst(_foot.set(x, world.groundY(x, z) + 0.06, z), 0xb9a888, pl.sprint ? 6 : 3, pl.sprint ? 2.4 : 1.4, 0.55, -1.5);
}

const _t = new THREE.Vector3(), _want = new THREE.Vector3(), _look = new THREE.Vector3();
function updateCamera(dt) {
  const g = rama.group, p = combat.player;
  // gently swing the camera behind Rama while he runs (not while orbiting by hand, aiming, or coming toward the camera)
  cam.idle += dt;
  if (!p.aim && !p.drawing && pl.speed > 1 && pl.iz >= 0 && cam.idle > 1.2) cam.yaw += angDiff(pl.facingYaw, cam.yaw) * (1 - Math.exp(-0.9 * dt));
  const dist = p.aim ? 3.4 : 6.8, side = p.aim ? 1.0 : 0;
  _t.set(g.position.x, g.position.y + 1.6, g.position.z);
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -fz, rz = fx, cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  _want.set(_t.x - fx * dist * cp + rx * side, _t.y + dist * sp, _t.z - fz * dist * cp + rz * side);
  camera.position.lerp(_want, 1 - Math.exp(-(p.aim ? 14 : 9) * dt));   // a touch of lag when running, snappy when aiming
  // damped walk / run bob (off when aiming)
  const wantBob = pl.grounded && pl.speed > 1 && !p.aim ? 1 : 0; cam.bobW += (wantBob - cam.bobW) * (1 - Math.exp(-6 * dt)); cam.bobT += pl.speed * dt * 0.62;
  camera.position.y += Math.sin(cam.bobT * 2) * (pl.sprint ? 0.05 : 0.028) * cam.bobW;
  const camFloor = world.groundY(camera.position.x, camera.position.z) + 0.5; if (camera.position.y < camFloor) camera.position.y = camFloor;   // never dip below the hills
  _look.set(_t.x + fx * 10, _t.y - sp * 10, _t.z + fz * 10);
  if (shakeAmt > 0.001) { camera.position.x += (Math.random() - 0.5) * shakeAmt; camera.position.y += (Math.random() - 0.5) * shakeAmt; shakeAmt *= Math.exp(-8 * dt); }
  camera.lookAt(_look);
  const bank = Math.max(-0.045, Math.min(0.045, -pl.turnRate * 0.007 * (p.aim ? 0 : 1))); cam.roll += (bank - cam.roll) * (1 - Math.exp(-5 * dt)); camera.rotateZ(cam.roll);   // subtle banking in turns
  const fov = p.aim ? 50 : pl.sprint ? 66 : 60;   // wider FOV while sprinting
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-8 * dt)); camera.updateProjectionMatrix(); }
}

function titleCamera(t) {
  const [cx, cz] = ZONES.ashram, a = t * 0.1;
  camera.position.set(cx + Math.cos(a) * 40, 14, cz + Math.sin(a) * 40); camera.lookAt(cx, 3, cz);
}

function placeRama(x, z, yaw) {
  rama.group.position.set(x, world.groundY(x, z), z); cam.yaw = yaw; cam.pitch = 0.25; cam.idle = 9; pl.facingYaw = yaw; pl.turnRate = 0; pl.vy = 0; pl.grounded = true; pl.speed = 0; pl.sprint = false;
  camera.position.set(x - Math.sin(yaw) * 6, world.groundY(x, z) + 4, z - Math.cos(yaw) * 6);
}
// Phase 4: one entry point for both modes; R restarts the current mode (Story restarts the current Act)
function begin(mode, act = 0) {
  audio.init(); audio.conch(); lastMode = mode;
  show('title', false); show('credits', false); show('gameover', false); show('pause', false); show('settings', false); document.body.classList.remove('cine'); show('hud', true);
  state = 'play'; paused = false; $('titleCard').classList.remove('show');
  combat.reset(mode !== 'story'); hud.setWaypoint(null);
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
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (state === 'title' || state === 'loading') { world.update(dt, t, _titlePos); seasons.update(dt, t, _titlePos); titleCamera(t); }
  else if (!paused) {
    story.update(dt); const cin = story.inCine(); if (!cin) updatePlayer(dt);
    combat.update(dt);
    rama.update(dt, pl.speed);   // actual movement speed (walk 4.6, sprint 10.2)
    world.update(dt, t, rama.group.position); seasons.update(dt, t, rama.group.position);
    if (cin) story.cineCamera(camera); else updateCamera(dt);   // Phase 4: scripted camera during the epilogue
    updateHud();   // seasons after world: modifiers sit on top of the Act atmosphere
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
  story = new Story(combat, hud, world);
  seasons = createSeasons(scene, world, audio, r => { $('setSeason').value = RITUS.indexOf(r); toast('Ritu: ' + r.name + ' (' + r.sub + ')'); }); world.seasons = seasons; $('setSeason').value = 0;
  world.validate(renderer, camera);   // Phase 3.5: swap in stock materials if any custom shader fails to link
  buildSlots(); bindInput();
  show('loading', false); show('title', true); state = 'title';
  loop();
}
boot().catch(err => { console.error(err); $('loadtxt').textContent = 'Failed to load: ' + err.message; });
