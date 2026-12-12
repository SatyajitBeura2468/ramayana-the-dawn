// Asset loading: PBR textures + GLB models, CORS-enabled, with procedural fallbacks if offline.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SU from 'three/examples/jsm/utils/SkeletonUtils.js';

const PH = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/';
const ph = (n, k) => `${PH}${n}/${n}_${k}_1k.jpg`;
const TJ = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r128/examples/';
const KH = 'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/';

// core:1 => loaded. world.js / characters.js flip extra flags at import time.
export const TEX_DEFS = {
  floor:        { url: ph('leaves_forest_ground', 'diff'),   fb: '#3b4a24', rep: [70, 70], core: 1 },
  floorN:       { url: ph('leaves_forest_ground', 'nor_gl'), fb: '#8080ff', rep: [70, 70], linear: 1, core: 1 },
  path:         { url: ph('grass_path_2', 'diff'),           fb: '#8a7a3a', rep: [2, 12] },
  mud:          { url: ph('brown_mud_leaves_01', 'diff'),    fb: '#5a4228', rep: [8, 8], core: 1 },
  rock:         { url: ph('mossy_rock', 'diff'),             fb: '#5a5e48', rep: [2, 2], core: 1 },
  rockN:        { url: ph('mossy_rock', 'nor_gl'),           fb: '#8080ff', rep: [2, 2], linear: 1, core: 1 },
  gorge:        { url: ph('rock_wall_02', 'diff'),           fb: '#6a6258', rep: [3, 3] },
  sandstone:    { url: ph('large_sandstone_blocks_01', 'diff'), fb: '#b89a6a', rep: [2, 2], core: 1 },
  redSandstone: { url: ph('red_sandstone_pavement', 'diff'), fb: '#a8583a', rep: [3, 3] },
  bark:         { url: ph('bark_brown_02', 'diff'),          fb: '#5a3e24', rep: [1, 3], core: 1 },
  thatch:       { url: ph('thatch_roof_angled', 'diff'),     fb: '#a88a4a', rep: [2, 2], core: 1 },
  linen:        { url: ph('rough_linen', 'diff'),            fb: '#e8d8b0', rep: [3, 3], core: 1 },
  linenN:       { url: ph('rough_linen', 'nor_gl'),          fb: '#8080ff', rep: [3, 3], linear: 1, core: 1 },
  oak:          { url: ph('oak_wood_planks', 'diff'),        fb: '#7a5530', rep: [1, 1], core: 1 },
  metal:        { url: ph('metal_plate', 'diff'),            fb: '#9a9a9a', rep: [1, 1], core: 1 },
  metalR:       { url: ph('metal_plate', 'rough'),           fb: '#808080', rep: [1, 1], linear: 1 },
  leather:      { url: ph('fabric_leather_02', 'diff'),      fb: '#4a2a1a', rep: [2, 2] },
  slate:        { url: ph('castle_wall_slates', 'diff'),     fb: '#2a2a32', rep: [2, 2] },
  volcanic:     { url: ph('volcanic_rock_tiles', 'diff'),    fb: '#3a2a26', rep: [2, 2] },
  water:        { url: TJ + 'textures/waternormals.jpg',     fb: '#8080ff', rep: [6, 6], linear: 1 },
  lava:         { url: TJ + 'textures/lava/lavatile.jpg',    fb: '#d2531a', rep: [1, 1] },
  // ---- Phase 3.5 (all core) ----
  barkN:        { url: ph('bark_brown_02', 'nor_gl'),        fb: '#8080ff', rep: [1, 3], linear: 1, core: 1 },
  sandstoneN:   { url: ph('large_sandstone_blocks_01', 'nor_gl'), fb: '#8080ff', rep: [2, 2], linear: 1, core: 1 },
  volcanicN:    { url: ph('volcanic_rock_tiles', 'nor_gl'),  fb: '#8080ff', rep: [2, 2], linear: 1, core: 1 },
  grass:        { url: ph('grass_ground', 'diff'),           fb: '#4a7a2a', rep: [8, 8], core: 1 },
  grassN:       { url: ph('grass_ground', 'nor_gl'),         fb: '#8080ff', rep: [8, 8], linear: 1, core: 1 },
  leaf:         { url: ph('leafy_grass', 'diff'),            fb: '#3f6a24', rep: [3, 3], core: 1 },
  leafN:        { url: ph('leafy_grass', 'nor_gl'),          fb: '#8080ff', rep: [3, 3], linear: 1, core: 1 },
  pebble:       { url: ph('ganges_river_pebbles', 'diff'),   fb: '#9a9080', rep: [4, 4], core: 1 },
  pebbleN:      { url: ph('ganges_river_pebbles', 'nor_gl'), fb: '#8080ff', rep: [4, 4], linear: 1, core: 1 },
  bamboo:       { url: ph('bamboo_wall', 'diff'),            fb: '#b9b070', rep: [1, 4], core: 1 },
  mossLog:      { url: ph('moss_wood', 'diff'),              fb: '#4a5a30', rep: [1, 2], core: 1 },
  cobble:       { url: ph('cobblestone_01', 'diff'),         fb: '#8a8478', rep: [3, 3], core: 1 },
  cobbleN:      { url: ph('cobblestone_01', 'nor_gl'),       fb: '#8080ff', rep: [3, 3], linear: 1, core: 1 }
};

export const MODEL_DEFS = {
  soldier:  { url: TJ + 'models/gltf/Soldier.glb', core: 1 },
  xbot:     { url: TJ + 'models/gltf/Xbot.glb', core: 1 },
  cesium:   { url: KH + 'CesiumMan/glTF-Binary/CesiumMan.glb' },
  fox:      { url: KH + 'Fox/glTF-Binary/Fox.glb' },
  horse:    { url: TJ + 'models/gltf/Horse.glb' },
  parrot:   { url: TJ + 'models/gltf/Parrot.glb' },
  stork:    { url: TJ + 'models/gltf/Stork.glb' },
  flamingo: { url: TJ + 'models/gltf/Flamingo.glb', core: 1 }   // Phase 3.5 (procedural bird fallback in characters.js)
};

export const A = { tex: {}, models: {}, offline: false, glow: null };

// Shared soft radial glow (sprites / point particles)
(function () {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  A.glow = new THREE.CanvasTexture(c);
})();

function proc(def) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = def.fb; x.fillRect(0, 0, 128, 128);
  if (!def.linear) {
    for (let i = 0; i < 500; i++) {
      x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.08})`;
      x.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
    }
  }
  return new THREE.CanvasTexture(c);
}

function loadTex(def) {
  return new Promise(res => {
    let done = false;
    const fin = (t, fallback) => {
      if (done) return; done = true;
      if (fallback) A.offline = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(def.rep[0], def.rep[1]);
      if (!def.linear) t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 4;
      res(t);
    };
    const tm = setTimeout(() => fin(proc(def), true), 20000);
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(def.url, t => { clearTimeout(tm); fin(t, false); }, undefined, () => { clearTimeout(tm); fin(proc(def), true); });
  });
}

function loadModel(def) {
  return new Promise(res => {
    let done = false;
    const fin = v => { if (done) return; done = true; if (!v) A.offline = true; res(v); };
    const tm = setTimeout(() => fin(null), 25000);
    const loader = new GLTFLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(def.url, g => { clearTimeout(tm); fin(g); }, undefined, () => { clearTimeout(tm); fin(null); });
  });
}

export async function loadAssets(onProgress = () => {}) {
  const tk = Object.keys(TEX_DEFS).filter(k => TEX_DEFS[k].core);
  const mk = Object.keys(MODEL_DEFS).filter(k => MODEL_DEFS[k].core);
  const total = tk.length + mk.length;
  let n = 0;
  const tick = () => onProgress(++n / total);
  await Promise.all([
    ...tk.map(k => loadTex(TEX_DEFS[k]).then(t => { A.tex[k] = t; tick(); })),
    ...mk.map(k => loadModel(MODEL_DEFS[k]).then(g => { A.models[k] = g; tick(); }))
  ]);
  return A;
}

const cloneSkinned = (SU.SkeletonUtils && SU.SkeletonUtils.clone) || SU.clone;

// Returns { obj, anims } or null when the model failed to load (caller builds a primitive fallback).
export function cloneModel(key) {
  const m = A.models[key];
  if (!m) return null;
  return { obj: cloneSkinned(m.scene), anims: m.animations || [] };
}
