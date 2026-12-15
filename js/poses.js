// Phase 3.6b procedural bone-layer animation, applied right AFTER mixer.update(dt). Xbot.glb / Soldier.glb only ship Idle/Walk/Run,
// so jump, bow draw, Raksha cast, hit recoil, telegraphed melee, boss casts, stagger, stun wobble and death collapse are layered on
// the skeleton here. Every pose is expressed in WORLD space (rig.js), damped with exponential weights (silky, never snappy), and the
// posed bones are reset to bind pose before each mixer update so layers can never accumulate.
import * as THREE from 'three';
import { rotWorld, ik2, holdQuat, holdDir, shiftWorld, snapshot, restore, ease, damp } from './rig.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);
const POSED = ['hips', 'spine', 'spine1', 'chest', 'neck', 'head', 'lArm', 'rArm', 'lFore', 'rFore', 'lHand', 'rHand', 'lUpLeg', 'rUpLeg', 'lLeg', 'rLeg'];
const _rq = new THREE.Quaternion(), _m = new THREE.Matrix4(), _w = V(0, 0, 0), _w2 = V(0, 0, 0);
const basis = (z, out) => { const x = V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); return out.setFromRotationMatrix(_m.makeBasis(x, y, z)); };
const dist = (a, b) => a.getWorldPosition(_w).distanceTo(b.getWorldPosition(_w2));

// =====================================================================================================
// RAMA
// =====================================================================================================
export class RamaRig {
  constructor(root, bones, bow, cloth) {
    this.root = root; this.b = bones; this.bow = bow; this.cloth = cloth; this.snap = snapshot(bones, POSED);
    this.s = { t: 0, air: 0, land: 0, landAmp: 0, fall: 0, stance: 0, draw: 0, sprint: 0, shield: 0, hit: 0, fire: 0, hold: 0, wasGround: true };
    this.carryQ = new THREE.Quaternion(); this.aimQ = new THREE.Quaternion(); this.dq = new THREE.Quaternion();
  }
  onFire() { this.s.fire = 0.2; this.s.hold = 0.55; }      // crisp release snap + keep the archer stance briefly
  onHit() { this.s.hit = 0.2; }                             // 0.2 s torso flinch
  onShield() { this.s.shield = 0.4; }                       // 0.4 s dual-arm Raksha sweep
  begin() { restore(this.snap); }

  // P = { grounded, vy, aim, draw (0..1), rapid, sprint, pitch (arm elevation, rad), turn (yaw rate, rad/s) }
  apply(dt, P) {
    const s = this.s, b = this.b, R = this.root; s.t += dt;
    R.updateMatrixWorld(true); R.getWorldQuaternion(_rq);
    const rx = AX.clone().applyQuaternion(_rq), rz = AZ.clone().applyQuaternion(_rq), left = rx, right = rx.clone().multiplyScalar(-1);
    // ---- state machine (damped) ----
    if (s.wasGround && !P.grounded) s.fall = 0;
    if (!P.grounded) s.fall = Math.min(1, Math.max(s.fall, -P.vy / 14));
    if (!s.wasGround && P.grounded) { s.land = 0.18; s.landAmp = Math.min(1, 0.45 + s.fall); s.fall = 0; }   // landing: 0.18 s knee-dip recovery
    s.wasGround = P.grounded;
    s.air = damp(s.air, P.grounded ? 0 : 1, P.grounded ? 18 : 10, dt);
    s.land = Math.max(0, s.land - dt); s.hit = Math.max(0, s.hit - dt); s.shield = Math.max(0, s.shield - dt); s.fire = Math.max(0, s.fire - dt); s.hold = Math.max(0, s.hold - dt);
    s.sprint = damp(s.sprint, P.sprint && P.grounded ? 1 : 0, 8, dt);
    const wantStance = (P.aim || P.draw > 0.02 || P.rapid || s.hold > 0) ? 1 : 0;
    s.stance = damp(s.stance, wantStance, wantStance ? 14 : 6, dt);
    s.draw = damp(s.draw, P.draw, P.draw < s.draw ? 45 : 10, dt);    // fast snap back on release, smooth draw
    const landEnv = s.land > 0 ? Math.sin(Math.PI * (1 - s.land / 0.18)) * s.landAmp : 0;
    const hitEnv = s.hit > 0 ? Math.sin(Math.PI * (1 - s.hit / 0.2)) : 0, shEnv = s.shield > 0 ? Math.sin(Math.PI * (1 - s.shield / 0.4)) : 0, kick = s.fire / 0.2;

    // ---- locomotion layers ----
    rotWorld(b.spine, rx, 0.26 * s.sprint); rotWorld(b.chest, rx, 0.1 * s.sprint); rotWorld(b.head, rx, -0.16 * s.sprint);          // forward sprint lean
    const lean = Math.max(-0.2, Math.min(0.2, -(P.turn || 0) * 0.03));                                                                // Phase 3.7a: torso leans into turns (pl.turnRate)
    if (Math.abs(lean) > 0.002) { rotWorld(b.chest, rz, lean); rotWorld(b.spine, rz, lean * 0.6); rotWorld(b.head, rz, -lean * 0.5); }
    if (s.air > 0.01) {                                                                                                              // jump / mid-air: tuck legs, arms up for balance
      rotWorld(b.lUpLeg, rx, -0.6 * s.air); rotWorld(b.rUpLeg, rx, -0.35 * s.air); rotWorld(b.lLeg, rx, 1.0 * s.air); rotWorld(b.rLeg, rx, 0.65 * s.air);
      rotWorld(b.lArm, rz, 0.95 * s.air); rotWorld(b.rArm, rz, -0.95 * s.air); rotWorld(b.chest, rx, 0.05 * s.air);
    }
    if (landEnv > 0.001) {                                                                                                           // landing knee-dip
      rotWorld(b.lUpLeg, rx, -0.5 * landEnv); rotWorld(b.rUpLeg, rx, -0.5 * landEnv); rotWorld(b.lLeg, rx, 0.95 * landEnv); rotWorld(b.rLeg, rx, 0.95 * landEnv);
      rotWorld(b.spine, rx, 0.16 * landEnv); shiftWorld(b.hips, 0, -0.1 * landEnv, 0);
    }
    if (hitEnv > 0.001) { rotWorld(b.spine, rx, -0.34 * hitEnv); rotWorld(b.chest, rx, -0.2 * hitEnv); rotWorld(b.head, rx, -0.3 * hitEnv); rotWorld(b.chest, AY, 0.12 * hitEnv); }   // damage flinch
    if (shEnv > 0.001) {                                                                                                             // Raksha: both arms sweep outward
      rotWorld(b.lArm, rz, 1.25 * shEnv); rotWorld(b.rArm, rz, -1.25 * shEnv); rotWorld(b.lFore, rz, 0.15 * shEnv); rotWorld(b.rFore, rz, -0.15 * shEnv); rotWorld(b.chest, rx, -0.14 * shEnv);
    }

    // ---- archer stance: Spine2 twist ~35 deg, left arm straight at the target holding Kodanda, right hand pulls the string to the cheek ----
    const w = s.stance, bow = this.bow;
    const pitch = Math.max(-0.45, Math.min(0.55, (P.pitch || 0) + 0.12 * kick));
    const aim = V(rz.x * Math.cos(pitch), Math.sin(pitch), rz.z * Math.cos(pitch)).normalize();
    basis(aim, this.aimQ);
    basis(V(rz.x * Math.cos(0.35), -Math.sin(0.35), rz.z * Math.cos(0.35)).normalize(), this.carryQ);   // carried bow: string vertical, belly forward, slightly down
    if (w > 0.01) {
      rotWorld(b.chest, AY, -0.61 * w); rotWorld(b.head, AY, 0.55 * w); rotWorld(b.chest, rx, -0.04 * kick * w);
      const sh = b.lArm.getWorldPosition(V(0, 0, 0)), reach = (dist(b.lArm, b.lFore) + dist(b.lFore, b.lHand)) * 0.985;
      ik2(b.lArm, b.lFore, b.lHand, sh.clone().addScaledVector(aim, reach), left.clone().multiplyScalar(0.5).addScaledVector(AY, -0.5), w);
    }
    this.dq.copy(this.carryQ).slerp(this.aimQ, w); holdQuat(b.lHand, bow, this.dq, 1);                                          // Kodanda rides the left hand (always)
    bow.updateWorldMatrix(true, true);
    let sx = 0, sy = 0, sz = 0;
    if (w > 0.01) {
      const rest = bow.getWorldPosition(V(0, 0, 0)), head = b.head.getWorldPosition(V(0, 0, 0)), flat = V(aim.x, 0, aim.z).normalize();
      const cheek = head.clone().addScaledVector(right, 0.1).add(V(0, -0.07, 0)).addScaledVector(flat, 0.03);
      const tgt = rest.clone().lerp(cheek, ease(s.draw));
      ik2(b.rArm, b.rFore, b.rHand, tgt, right.clone().multiplyScalar(0.8).addScaledVector(flat, -0.5).add(V(0, 0.1, 0)), w);
      const hl = bow.worldToLocal(b.rHand.getWorldPosition(V(0, 0, 0)));
      sx = Math.max(-0.12, Math.min(0.12, hl.x)) * w; sy = Math.max(-0.12, Math.min(0.12, hl.y)) * w; sz = Math.max(-0.7, Math.min(0.05, hl.z)) * w;
    }
    if (s.fire > 0) sz += -0.06 * Math.sin(s.t * 70) * kick;                                                                      // string twang on release
    if (bow.userData.setString) bow.userData.setString(sx, sy, sz);

    // ---- cloth panels follow the thighs so legs never clip a rigid skirt ----
    if (this.cloth) {
      const fw = (up, lo) => { up.getWorldPosition(_w); lo.getWorldPosition(_w2); return _w2.sub(_w).normalize().dot(rz); };
      const fl = fw(b.lUpLeg, b.lLeg), fr = fw(b.rUpLeg, b.rLeg), c = this.cloth;
      c.front.quaternion.copy(c.q0f).multiply(_rq.setFromAxisAngle(AX, -1.25 * Math.max(0, Math.max(fl, fr))));
      c.back.quaternion.copy(c.q0b).multiply(_rq.setFromAxisAngle(AX, 1.25 * Math.max(0, Math.max(-fl, -fr))));
    }
  }
}

// =====================================================================================================
// ASURAS (Soldier.glb / Xbot.glb skeletons)
// =====================================================================================================
export class AsuraRig {
  constructor(root, bones, weapon) { this.root = root; this.b = bones; this.weapon = weapon; this.snap = snapshot(bones, POSED); this.t = Math.random() * 10; this.stunW = 0; }
  begin() { restore(this.snap); }

  // P = { atkT (-1 = none), castT (-1 = none), stag (s remaining), stagAmp, stun, dead, deathT }; sc = world scale of the asura
  apply(dt, P, sc) {
    const b = this.b, R = this.root, wp = this.weapon; this.t += dt;
    R.updateMatrixWorld(true); R.getWorldQuaternion(_rq);
    const rx = AX.clone().applyQuaternion(_rq), rz = AZ.clone().applyQuaternion(_rq), up = AY, right = rx.clone().multiplyScalar(-1), left = rx;
    let heat = 0;
    if (P.dead) {                                                                          // proper collapse: knees buckle, hips drop, torso slumps (toppling is done by the group in combat.js)
      const k = ease(P.deathT / 0.55);
      shiftWorld(b.hips, 0, -0.42 * sc * k, 0);
      rotWorld(b.lUpLeg, rx, -1.05 * k); rotWorld(b.rUpLeg, rx, -0.9 * k); rotWorld(b.lLeg, rx, 1.9 * k); rotWorld(b.rLeg, rx, 1.8 * k);
      rotWorld(b.spine, rx, 0.35 * k); rotWorld(b.chest, rx, 0.25 * k); rotWorld(b.head, rx, 0.3 * k);
      rotWorld(b.lArm, rz, -0.35 * k); rotWorld(b.rArm, rz, 0.35 * k);
      if (wp && wp.userData.heat) wp.userData.heat(0);
      return;
    }
    // hit stagger: torso + head snap backward for 0.25 s
    if (P.stag > 0) {
      const u = 1 - P.stag / 0.25, e = Math.sin(Math.PI * Math.min(1, u)) * (P.stagAmp || 1);
      rotWorld(b.spine, rx, -0.22 * e); rotWorld(b.chest, rx, -0.5 * e); rotWorld(b.head, rx, -0.55 * e); rotWorld(b.hips, rx, -0.1 * e);
    }
    // stun wobble: swaying torso, lowered head
    this.stunW = damp(this.stunW, P.stun ? 1 : 0, 8, dt);
    if (this.stunW > 0.01) {
      const w = this.stunW; rotWorld(b.chest, rz, 0.2 * Math.sin(this.t * 5.2) * w); rotWorld(b.chest, rx, 0.25 * w); rotWorld(b.spine, rz, 0.1 * Math.sin(this.t * 5.2 + 1) * w);
      rotWorld(b.head, rx, 0.5 * w); rotWorld(b.head, rz, 0.18 * Math.sin(this.t * 3.1) * w);
    }
    // telegraphed melee: wind-up 0-0.35 (arm overhead, torso twisted back, weapon glows) -> smash 0.35-0.5 -> recovery 0.5-0.75
    if (P.atkT >= 0) {
      const t = P.atkT; let k, m;
      if (t < 0.35) { k = ease(t / 0.35); m = 0; } else if (t < 0.5) { k = 1; m = ease((t - 0.35) / 0.15); } else { k = 1 - ease((t - 0.5) / 0.25); m = k; }
      heat = t < 0.5 ? k : k * 0.6;
      rotWorld(b.chest, AY, (-0.5 * (1 - m) + 0.28 * m) * k); rotWorld(b.chest, rx, (-0.22 * (1 - m) + 0.5 * m) * k); rotWorld(b.spine, rx, 0.12 * m * k);
      rotWorld(b.lArm, rz, 0.55 * k);
      const ch = b.chest.getWorldPosition(V(0, 0, 0));
      const over = ch.clone().addScaledVector(up, 0.85 * sc).addScaledVector(right, 0.08 * sc).addScaledVector(rz, -0.1 * sc);
      const front = ch.clone().addScaledVector(rz, 0.75 * sc).addScaledVector(up, -0.15 * sc).addScaledVector(right, 0.05 * sc);
      ik2(b.rArm, b.rFore, b.rHand, over.lerp(front, m), right.clone().multiplyScalar(0.6).addScaledVector(up, -0.3), k);
      if (wp) holdDir(b.rHand, wp, up.clone().addScaledVector(rz, -0.35).lerp(rz.clone().addScaledVector(up, -0.25), m), k);
    }
    // ranged / boss cast: both arms overhead + torso arch for 0.45 s before the bolt
    if (P.castT >= 0) {
      const k = ease(P.castT / 0.45); heat = Math.max(heat, k);
      rotWorld(b.chest, rx, -0.4 * k); rotWorld(b.head, rx, -0.28 * k); rotWorld(b.spine, rx, -0.12 * k);
      const ch = b.chest.getWorldPosition(V(0, 0, 0));
      ik2(b.lArm, b.lFore, b.lHand, ch.clone().addScaledVector(up, 0.92 * sc).addScaledVector(left, 0.2 * sc), left.clone().multiplyScalar(0.7).addScaledVector(rz, -0.4), k);
      ik2(b.rArm, b.rFore, b.rHand, ch.clone().addScaledVector(up, 0.92 * sc).addScaledVector(right, 0.2 * sc), right.clone().multiplyScalar(0.7).addScaledVector(rz, -0.4), k);
      if (wp) holdDir(b.rHand, wp, up.clone().addScaledVector(rz, -0.2), k);
    }
    if (wp && wp.userData.heat) wp.userData.heat(heat);
  }
}
