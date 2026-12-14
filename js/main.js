// Main: renderer, input, player controller, camera, HUD, game flow, pause/settings.
import * as THREE from 'three';
import { loadAssets } from './assets.js';
import { buildWorld, ZONES } from './world.js';
import { createRama } from './characters.js';
import { Combat, ASTRAS } from './combat.js';
import { Story } from './story.js';
import { audio } from './audio.js';

const $ = id => document.getElementById(id);
const show = (id, v = true) => $(id).classList.toggle('hidden', !v);

let state = 'loading', paused = false, shakeAmt = 0, waypoint = null;
let renderer, scene, camera, world, rama, combat, story;
const keys = {};
let shiftHeld = false;   // Phase 3.6a: mirrors e.shiftKey on every key event so Shift can never stick or be missed
const set = { sens: 1, mouse: true };
const pl = { yaw: Math.PI, pitch: 0.25, vy: 0, grounded: true, speed: 0, sprint: false };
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
  gameOver() {
    state = 'dead'; show('gameover', true);
    $('goStats').textContent = `Wave ${story.wave} \u00b7 ${combat.player.kills} asuras slain`;
    if (document.pointerLockElement) document.exitPointerLock();
  }
};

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
    $('cmpArrow').style.transform = `rotate(${-(Math.atan2(dx, dz) - pl.yaw)}rad)`;
    $('cmpDist').textContent = Math.round(Math.hypot(dx, dz)) + 'm';
  }
}

function updatePlayer(dt) {
  const p = combat.player; if (!p.alive) return;
  const g = rama.group, wasGround = pl.grounded;
  // Phase 3.6a: WASD and Arrow keys both work; Shift sprints reliably (11.5 vs walk 6.0).
  pl.yaw += ((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0)) * 2.4 * dt;
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const shift = !!(keys.ShiftLeft || keys.ShiftRight || shiftHeld);
  const run = shift && !p.aim;
  const sp = (run ? 11.5 : 6) * (p.aim ? 0.55 : 1) * (f < 0 ? 0.6 : 1) * (p.drawing ? 0.7 : 1);
  g.position.x += Math.sin(pl.yaw) * f * sp * dt; g.position.z += Math.cos(pl.yaw) * f * sp * dt;
  if (keys.Space && pl.grounded) { pl.vy = 8; pl.grounded = false; }
  pl.vy -= 24 * dt; g.position.y += pl.vy * dt;
  let gy = world.groundY(g.position.x, g.position.z);   // rolling terrain height (0.3 on top of the Thunder Falls stone bridge)
  if (wasGround && pl.vy <= 0 && g.position.y - gy < 0.5 && g.position.y > gy) g.position.y = gy;   // stick to the ground when running downhill (no fake "mid-air")
  if (g.position.y <= gy) { g.position.y = gy; pl.vy = 0; pl.grounded = true; }
  world.resolve(g.position, 0.5);
  gy = world.groundY(g.position.x, g.position.z); if (pl.grounded) g.position.y = gy;   // re-ground after collision pushes
  const speed = Math.abs(f) * sp;
  pl.speed = speed; pl.sprint = run && Math.abs(f) > 0;
  world.waterStep(dt, g.position, speed, !wasGround && pl.grounded);   // Phase 3.5: wading / jump splashes
  g.rotation.y = pl.yaw;
  rama.setMotion(speed, f < 0 ? -1 : 1, pl.sprint);
  Object.assign(rama.pose, { grounded: pl.grounded, vy: pl.vy, aim: p.aim, pitch: -(pl.pitch - 0.25) * 0.55 });   // Phase 3.6b: feeds the bone-layer animation (jump, landing, archer stance)
}

const _t = new THREE.Vector3(), _want = new THREE.Vector3(), _look = new THREE.Vector3();
function updateCamera(dt) {
  const g = rama.group, p = combat.player;
  const dist = p.aim ? 3.4 : 6.8, side = p.aim ? 1.0 : 0;
  _t.set(g.position.x, g.position.y + 1.6, g.position.z);
  const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), rx = -fz, rz = fx, cp = Math.cos(pl.pitch), sp = Math.sin(pl.pitch);
  _want.set(_t.x - fx * dist * cp + rx * side, _t.y + dist * sp, _t.z - fz * dist * cp + rz * side);
  camera.position.lerp(_want, 1 - Math.exp(-14 * dt));
  const camFloor = world.groundY(camera.position.x, camera.position.z) + 0.5; if (camera.position.y < camFloor) camera.position.y = camFloor;   // never dip below the hills
  _look.set(_t.x + fx * 10, _t.y - sp * 10, _t.z + fz * 10);
  if (shakeAmt > 0.001) { camera.position.x += (Math.random() - 0.5) * shakeAmt; camera.position.y += (Math.random() - 0.5) * shakeAmt; shakeAmt *= Math.exp(-8 * dt); }
  camera.lookAt(_look);
  const fov = p.aim ? 50 : pl.sprint ? 66 : 60;   // wider FOV while sprinting
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-8 * dt)); camera.updateProjectionMatrix(); }
}

function titleCamera(t) {
  const [cx, cz] = ZONES.ashram, a = t * 0.1;
  camera.position.set(cx + Math.cos(a) * 40, 14, cz + Math.sin(a) * 40); camera.lookAt(cx, 3, cz);
}

function startEndless() {
  audio.init(); audio.conch();
  show('title', false); show('hud', true); state = 'play';
  rama.group.position.set(0, world.groundY(0, 6), 6); pl.yaw = Math.PI; pl.pitch = 0.25; pl.vy = 0; pl.grounded = true; pl.speed = 0; pl.sprint = false;
  combat.reset(true); story.startEndless(); hud.setWaypoint(null); show('gameover', false);
  camera.position.set(0, 4, 12);
}
function toTitle() { state = 'title'; paused = false; show('credits', false); show('title', true); show('hud', false); }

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
    if (e.code === 'KeyR' && state === 'dead') startEndless();
    if (state !== 'play') return;
    if (e.code === 'Escape' || e.code === 'KeyP') setPause(!paused);
    if (e.code === 'KeyV') { setPause(true); show('settings', true); show('pause', false); }
    if (paused) return;
    const p = combat.player;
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
    pl.yaw -= e.movementX * 0.0022 * set.sens; pl.pitch = Math.max(-0.25, Math.min(0.9, pl.pitch + e.movementY * 0.0022 * set.sens));
  });
  $('btnEndless').onclick = startEndless;
  $('btnCredits').onclick = () => { audio.init(); show('title', false); const c = $('credits'); show('credits', true); const s = c.querySelector('.credits-scroll'); s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; audio.setAct('newdawn'); };
  $('btnResume').onclick = () => setPause(false);
  $('btnSettings').onclick = () => { show('pause', false); show('settings', true); };
  $('btnBack').onclick = () => { show('settings', false); show('pause', true); };
  $('setSens').oninput = e => { set.sens = +e.target.value; };
  $('setMouse').onchange = e => { set.mouse = e.target.checked; };
  $('setVol').oninput = e => audio.setVolume(+e.target.value);
  $('setShadow').onchange = e => { renderer.shadowMap.enabled = e.target.checked; world.sun.castShadow = e.target.checked; scene.traverse(o => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; }); };
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
}

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (state === 'title' || state === 'loading') { world.update(dt, t, new THREE.Vector3(0, 0, -10)); titleCamera(t); }
  else if (!paused) {
    story.update(dt); updatePlayer(dt); combat.update(dt);
    rama.update(dt, pl.speed);   // actual movement speed (walk 6, sprint 11.5)
    world.update(dt, t, rama.group.position); updateCamera(dt); updateHud();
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
  world.validate(renderer, camera);   // Phase 3.5: swap in stock materials if any custom shader fails to link
  buildSlots(); bindInput();
  show('loading', false); show('title', true); state = 'title';
  loop();
}
boot().catch(err => { console.error(err); $('loadtxt').textContent = 'Failed to load: ' + err.message; });
