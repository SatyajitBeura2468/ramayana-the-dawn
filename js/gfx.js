// Phase 3.5 shared helpers: seeded rng, cached PBR materials, merged geometry, guarded shaders (+wind), batched particles, procedural bits.
import * as THREE from 'three';
import { A } from './assets.js';

export const makeRng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const T = k => A.tex[k] || null;

const _rc = {};
export function rep(k, x, y) {
  const t = A.tex[k]; if (!t) return null;
  const id = k + '|' + x + '|' + y;
  if (!_rc[id]) { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); _rc[id] = c; }
  return _rc[id];
}
// Standard material with albedo `name` and normal map `name+'N'` (when present) at the same repeat.
export function pbr(name, x = 1, y = 1, o = {}) {
  const p = Object.assign({ roughness: 1 }, o), map = rep(name, x, y), nor = rep(name + 'N', x, y);
  if (map) p.map = map; if (nor) p.normalMap = nor;
  return new THREE.MeshStandardMaterial(p);
}

// Merge geometries into one non-indexed geometry (position/normal/uv, + color when all have it).
export function merge(list) {
  const gs = list.map(g => g.index ? g.toNonIndexed() : g);
  const n = gs.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const hasC = gs.every(g => g.attributes.color), col = hasC ? new Float32Array(n * 3) : null;
  let o = 0;
  for (const g of gs) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (hasC) col.set(g.attributes.color.array, o * 3);
    o += c;
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); r.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (hasC) r.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return r;
}
export function paint(geo, fn) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = v[0]; c[i * 3 + 1] = v[1]; c[i * 3 + 2] = v[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}

// ---------- shader safety ----------
export const WIND = { value: 0 };
export const PT_SCALE = { value: 700 };
export const rpl = (src, key, str) => { if (src.indexOf(key) < 0) throw new Error('shader chunk missing: ' + key); return src.replace(key, () => str); };
const GUARDS = [];
// onBeforeCompile wrapped in try/catch (JS errors => stock material). Unique cache key per hook id.
export function guardHook(mat, id, hook) {
  mat.customProgramCacheKey = () => 'p35:' + id;
  mat.onBeforeCompile = sh => { try { hook(sh); } catch (e) { console.warn('[Phase3.5] shader hook "' + id + '" failed; stock material used.', e); } };
  GUARDS.push({ kind: 'hook', mat, id });
  return mat;
}
// Custom ShaderMaterial meshes: fallback() builds a plain material if GLSL fails to link.
export function guardMeshes(meshes, fallback, id) { GUARDS.push({ kind: 'mesh', meshes, fallback, id }); }
export function windHook(mat, id, amp, speed) {
  return guardHook(mat, id, sh => {
    sh.uniforms.uTime = WIND;
    const v = rpl(sh.vertexShader, '#include <begin_vertex>',
      '#include <begin_vertex>\nfloat wI = 0.0;\n#ifdef USE_INSTANCING\nwI = instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.23;\n#endif\n' +
      'float wH = max(position.y, 0.0); float wP = uTime * ' + speed.toFixed(2) + ' + wI;\n' +
      'transformed.x += (sin(wP) + 0.45 * sin(wP * 2.3 + 1.7)) * ' + amp.toFixed(3) + ' * wH * wH;\n' +
      'transformed.z += cos(wP * 0.8 + 0.6) * ' + (amp * 0.6).toFixed(3) + ' * wH * wH;');
    sh.vertexShader = 'uniform float uTime;\n' + v;
  });
}
// Call once after everything is built: compiles, then swaps any material whose program failed GLSL link.
export function validateShaders(renderer, scene, camera) {
  let failed = 0;
  try { renderer.compile(scene, camera); } catch (e) { console.warn('[Phase3.5] precompile failed', e); }
  for (const g of GUARDS) {
    try {
      const mat = g.kind === 'hook' ? g.mat : g.meshes[0].material, pr = renderer.properties.get(mat), prog = pr && pr.currentProgram;
      if (!prog || !prog.diagnostics || prog.diagnostics.runnable !== false) continue;
      failed++; console.warn('[Phase3.5] GLSL failed for "' + g.id + '" -> fallback material');
      if (g.kind === 'hook') { mat.onBeforeCompile = () => {}; mat.customProgramCacheKey = () => 'p35:plain:' + g.id; mat.needsUpdate = true; }
      else { const fb = g.fallback(); g.meshes.forEach(m => { m.material = fb; }); }
    } catch (e) { console.warn(e); }
  }
  return failed;
}

// ---------- batched soft particles (one draw call each; per-particle size/alpha/color) ----------
const PV = 'attribute float aSize; attribute float aAlpha; attribute vec3 aCol; varying float vA; varying vec3 vC; uniform float uScale;\n' +
  'void main(){ vA = aAlpha; vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0);\n' +
  ' gl_PointSize = clamp(aSize * uScale / max(0.5, -mv.z), 0.0, 96.0); gl_Position = projectionMatrix * mv; }';
const PF = 'uniform sampler2D map; varying float vA; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); }';
export class Pts {
  constructor(scene, n, o = {}) {
    this.n = n; this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.pos[i * 3 + 1] = -999; this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 1; this.size[i] = 0.2; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: A.glow }, uScale: PT_SCALE }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; scene.add(this.points);
  }
  hide(i) { this.alpha[i] = 0; this.pos[i * 3 + 1] = -999; }
  flush() { const a = this.geo.attributes; a.position.needsUpdate = true; a.aCol.needsUpdate = true; a.aSize.needsUpdate = true; a.aAlpha.needsUpdate = true; }
}

// ---------- procedural helpers ----------
export function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.28 * Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 1.7) + 0.18 * Math.sin(y * 5 + seed * 2.3);
    p.setXYZ(i, x * n, y * n, z * n);
  }
  g.computeVertexNormals(); return g;
}
export function stripTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d'); x.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 38; i++) { x.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.5})`; x.fillRect(Math.random() * 128, 0, 2 + Math.random() * 6, 256); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
let _fade = null;
export function fadeTex() {   // white centre -> black edge (alphaMap for soft meadow discs)
  if (_fade) return _fade;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff'); g.addColorStop(0.62, '#fff'); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return (_fade = new THREE.CanvasTexture(c));
}
