// Phase 3.6a terrain: ONE deterministic, smooth heightfield shared by the ground mesh, flora, dressing, paths, enemies, wildlife and the player.
// heightAt(x, z)  = analytic rolling hills (about -2 m .. +7.5 m), forced to y = 0 inside the story zones and the Thunder Falls basin.
// surfY(x, z)     = the height of the RENDERED ground triangles (same grid as the ground mesh), so feet / trees / decals sit exactly on it.
import './visuals.js';   // Phase 4.2: lush layer (hooks itself onto Juice)
const S = Math.sin, C = Math.cos;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// story zones (kept in sync with ZONES in world.js): [x, z, flatRadius, blendRadius]
const FLAT = [[0, -10, 32, 52], [110, -20, 36, 56], [-125, -45, 36, 56]];
const RAW = 5.2;   // measured max |raw| of the field over the arena (see headless check), so s = raw / RAW spans about -1..1

export const GROUND_SIZE = 660, GROUND_SEG = 140;

// 0 = fully flat (y = 0), 1 = full hills
export function hillFactor(x, z) {
  let k = 1;
  for (const [cx, cz, r0, r1] of FLAT) k *= sm(r0, r1, Math.hypot(x - cx, z - cz));
  // Thunder Falls pool + bridge basin: z < -190 and |x + 10| < 55, blends outward over 22 m
  const dz = Math.max(0, z + 190), dx = Math.max(0, Math.abs(x + 10) - 55);
  return k * sm(0, 22, Math.hypot(dx, dz));
}

export function heightAt(x, z) {
  const k = hillFactor(x, z); if (k <= 0) return 0;
  const raw = 2.2 * S(x * 0.0331 + 0.7) * C(z * 0.0297 - 0.4) + 1.6 * S(x * 0.0527 + z * 0.0391 + 1.9) + 1.0 * C(x * 0.0349 - z * 0.0683 + 0.3) + 0.55 * S(x * 0.0821 + 2.2) * S(z * 0.0773 + 0.6);
  const s = Math.max(-1, Math.min(1, raw / RAW));
  return k * (4.6 * s + 2.9 * s * s);   // asymmetric remap: valleys to about -1.8 m, crests to +7.5 m
}

// Exact height of the rendered ground mesh (PlaneGeometry(660, 660, 140, 140) rotated flat, vertex y = heightAt).
// Phase 4.1: the 141 x 141 vertex heights are cached once, so surfY is a cheap bilinear-triangle lookup (same triangles as the mesh).
// Trees, particles, enemies, arrows and the player all call it every frame, so this removes thousands of sin/cos calls per frame.
const HALF = GROUND_SIZE / 2, CELL = GROUND_SIZE / GROUND_SEG, NV = GROUND_SEG + 1;
let GRID = null;
function buildGrid() {
  GRID = new Float32Array(NV * NV);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) GRID[j * NV + i] = heightAt(i * CELL - HALF, j * CELL - HALF);
}
export function surfY(x, z) {
  if (x <= -HALF || x >= HALF || z <= -HALF || z >= HALF) return heightAt(x, z);
  if (!GRID) buildGrid();
  const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL, ix = Math.min(GROUND_SEG - 1, Math.floor(fx)), iz = Math.min(GROUND_SEG - 1, Math.floor(fz)), u = fx - ix, v = fz - iz;
  const ya = GRID[iz * NV + ix], yb = GRID[(iz + 1) * NV + ix], yc = GRID[(iz + 1) * NV + ix + 1], yd = GRID[iz * NV + ix + 1];
  return u + v <= 1 ? ya + (yd - ya) * u + (yb - ya) * v : yc + (yb - yc) * (1 - u) + (yd - yc) * (1 - v);
}

// Phase 4.1: surface gradient (rise per metre along x and z). Used for slope-aware running speed.
export function slopeGrad(x, z, out) {
  const e = 0.8;
  out.x = (surfY(x + e, z) - surfY(x - e, z)) / (2 * e); out.z = (surfY(x, z + e) - surfY(x, z - e)) / (2 * e);
  return out;
}

// Unit surface normal (finite differences of the analytic field)
export function normalAt(x, z, out) {
  const e = 1.2, dx = heightAt(x + e, z) - heightAt(x - e, z), dz = heightAt(x, z + e) - heightAt(x, z - e);
  const l = Math.hypot(dx, 2 * e, dz); out.set(-dx / l, 2 * e / l, -dz / l); return out;
}
