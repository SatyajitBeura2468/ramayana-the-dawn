// Phase 3.6b rig helpers: map canonical bones on Xbot/Soldier skeletons, parent gear to real bones (world-scale safe),
// and pose bones in WORLD space (so it never matters that the two GLBs use different local bone axes).
//   * Xbot.glb / Soldier.glb live in CENTIMETRE bind space: the armature node has scale 0.01, so every bone's world scale is 0.01.
//     attachToBone() therefore never writes bone-local numbers by hand: gear is first placed in character space (metres, bind pose),
//     then Object3D.attach() re-parents it while keeping its world transform. That divides positions by the bone's world scale
//     and multiplies the child's scale by 100, so a 0.2 m horn is still 0.2 m tall on the head bone.
import * as THREE from 'three';

const RX = {
  hips: /Hips$/i, spine: /Spine$/i, spine1: /Spine1$/i, chest: /Spine2$|Chest$/i, neck: /Neck$/i, head: /Head$/i,
  lArm: /LeftArm$/i, rArm: /RightArm$/i, lFore: /LeftForeArm$/i, rFore: /RightForeArm$/i, lHand: /LeftHand$/i, rHand: /RightHand$/i,
  lUpLeg: /LeftUpLeg$/i, rUpLeg: /RightUpLeg$/i, lLeg: /LeftLeg$/i, rLeg: /RightLeg$/i
};
const CORE = ['hips', 'spine', 'chest', 'head', 'lArm', 'rArm', 'lFore', 'rFore', 'lHand', 'rHand', 'lUpLeg', 'rUpLeg', 'lLeg', 'rLeg'];

// Returns { hips, spine, spine1, chest, neck, head, lArm, ... , ok, missing } (ok = all core bones found).
export function getBones(model, label = 'model') {
  const b = {};
  model.traverse(o => { if (!o.isBone) return; for (const k in RX) if (!b[k] && RX[k].test(o.name)) b[k] = o; });
  b.missing = CORE.filter(k => !b[k]); b.ok = b.missing.length === 0;
  if (!b.ok) console.warn('[rig] ' + label + ': skeleton offline or unexpected, missing bones: ' + b.missing.join(', ') + ' (using static fallback)');
  return b;
}

const _wp = new THREE.Vector3(), _ws = new THREE.Vector3();
export function boneWorldScale(bone) { bone.updateWorldMatrix(true, false); bone.matrixWorld.decompose(_wp, new THREE.Quaternion(), _ws); return _ws.x; }

// Place `child` in character space (root = the character group at identity, bind pose, metres), then parent it to `bone`
// keeping its world transform. rot = [x, y, z] Euler or a THREE.Quaternion.
export function attachToBone(bone, child, root, pos = [0, 0, 0], rot = null) {
  child.position.set(pos[0], pos[1], pos[2]);
  if (rot && rot.isQuaternion) child.quaternion.copy(rot); else if (rot) child.rotation.set(rot[0], rot[1], rot[2]);
  root.add(child); root.updateMatrixWorld(true);
  bone.attach(child);
  return child;
}

// ---- snapshot / restore: bones we pose procedurally are reset to bind pose before the mixer runs each frame, so poses never accumulate ----
export function snapshot(bones, keys) {
  const out = []; for (const k of keys) { const b = bones[k]; if (b) out.push({ b, p: b.position.clone(), q: b.quaternion.clone() }); } return out;
}
export function restore(snap) { for (const s of snap) { s.b.position.copy(s.p); s.b.quaternion.copy(s.q); } }

// ---- world-space posing ----
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qd = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function setWorldQuat(bone, wq) {
  bone.parent.getWorldQuaternion(_qd).invert(); bone.quaternion.copy(_qd).multiply(wq); bone.updateMatrixWorld(true);
}
// Rotate a bone about a WORLD axis by angle * w
export function rotWorld(bone, axis, angle, w = 1) {
  if (!bone || !w || !angle) return;
  bone.getWorldQuaternion(_qa); _qb.setFromAxisAngle(axis, angle * w); _qc.copy(_qb).multiply(_qa); setWorldQuat(bone, _qc);
}
// Rotate `bone` so the line bone->child points at world `target` (blended by w)
export function aimBone(bone, child, target, w = 1) {
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  _c.subVectors(_b, _a); _d.subVectors(target, _a); if (_c.lengthSq() < 1e-10 || _d.lengthSq() < 1e-10) return;
  _qb.setFromUnitVectors(_c.normalize(), _d.normalize()); if (w < 1) _qa.identity().slerp(_qb, w), _qb.copy(_qa);
  bone.getWorldQuaternion(_qa); _qc.copy(_qb).multiply(_qa); setWorldQuat(bone, _qc);
}
// Two-bone IK (shoulder -> elbow -> wrist) toward a world target; `pole` is the world direction the elbow bends toward.
export function ik2(upper, lower, end, target, pole, w = 1) {
  if (!w) return;
  upper.getWorldPosition(_a); lower.getWorldPosition(_b); end.getWorldPosition(_c);
  const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c); if (l1 < 1e-5 || l2 < 1e-5) return;
  _d.subVectors(target, _a); let dist = _d.length(); if (dist < 1e-5) return; _d.divideScalar(dist);
  dist = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min(dist, (l1 + l2) * 0.998));
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))), sinA = Math.sqrt(1 - cosA * cosA);
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-8) _p.set(0, 1, 0).addScaledVector(_d, -_d.y); _p.normalize();
  const elbow = _e.copy(_a).addScaledVector(_d, l1 * cosA).addScaledVector(_p, l1 * sinA), wrist = new THREE.Vector3().copy(_a).addScaledVector(_d, dist);
  aimBone(upper, lower, elbow.clone(), w); aimBone(lower, end, wrist, w);
}
// Orient an attached item so its local +Y points along `dir` (world): sets the hand bone's world rotation (item.quaternion is the item's rotation relative to the hand).
export function holdDir(hand, item, dir, w = 1) { _qa.setFromUnitVectors(UP, _d.copy(dir).normalize()); holdQuat(hand, item, _qa, w); }
export function holdQuat(hand, item, desired, w = 1) {
  if (!w) return;
  _qb.copy(item.quaternion).invert(); _qc.copy(desired).multiply(_qb);   // handWorld = desiredItemWorld * itemLocal^-1
  if (w < 1) { hand.getWorldQuaternion(_qd); _qa.copy(_qd).slerp(_qc, w); setWorldQuat(hand, _qa); } else setWorldQuat(hand, _qc);
}
// Move a bone by a WORLD offset
export function shiftWorld(bone, x, y, z) {
  if (!bone) return; bone.getWorldPosition(_a); _a.x += x; _a.y += y; _a.z += z; bone.position.copy(bone.parent.worldToLocal(_a)); bone.updateMatrixWorld(true);
}
export const ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
