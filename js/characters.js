// Characters (Phase 3 + 3.5): Rama, Sages (ritual loop), Asuras, Subahu boss, Golden Beast, False Sage, and ABUNDANT WILDLIFE
// (spotted deer herds, peacocks, circling birds, flamingos, horses, butterflies). Explicit measured world scales everywhere.
import * as THREE from 'three';
import { A, TEX_DEFS, MODEL_DEFS, cloneModel } from './assets.js';
import { merge, paint } from './gfx.js';
import { getBones, attachToBone } from './rig.js';   // Phase 3.6b: real skeleton bones
import { RamaRig, AsuraRig } from './poses.js';       // Phase 3.6b: procedural bone-layer animation

// Phase 3 assets (flags are read when main.js calls loadAssets, after all modules evaluate)
['leather', 'slate', 'volcanic', 'lava', 'metalR'].forEach(k => { TEX_DEFS[k].core = 1; });
['fox', 'cesium', 'horse', 'parrot', 'stork'].forEach(k => { MODEL_DEFS[k].core = 1; });

// ---- Explicit world scales, derived from measuring the GLB files (native units -> world units) ----
//  Soldier.glb  : 1.83 tall natively (Character node scale 0.01 on cm mesh)  -> scale 1
//  Xbot.glb     : 1.81 tall natively                                         -> scale 1
//  Fox.glb      : 155 long x 79 tall x 25 wide  -> 0.0155 = 2.4 long x 1.2 tall (stag-sized mystical beast)
//  Horse.glb    : 322 long x 182 tall           -> 0.0085 = 2.7 long x 1.55 tall (real horse)
//  Parrot.glb   : 100 long x 80 span            -> 0.016  = 1.6 long x 1.3 span (macaw, readable at flight height)
//  Stork.glb    : 174 long x 197 span           -> 0.014  = 2.4 long x 2.8 span
//  Flamingo.glb : ~100 long x ~120 span         -> 0.015  = 1.5 long x 1.8 span (explicit, no auto-fit)
//  CesiumMan.glb: ~1.5 tall natively            -> 1.2     = 1.8 tall
export const SIZE = { fox: 0.0155, horse: 0.0085, parrot: 0.016, stork: 0.014, flamingo: 0.015, cesium: 1.2 };
// Triplanar tiles in Soldier bind-space units (centimetres): texture repeats every 1/tile cm.
const TILE = { leather: 1 / 34, volcanic: 1 / 64, slate: 1 / 70 }, LAVA_TILE = 1 / 90;

// Damage index order: [normal, agni, varuna, vayu, naga, brahma]. README values where stated; others tuned guesses.
export const RES = {
  rakshasa:    [1, 1, 1, 1, 1, 1],
  danava:      [0.4, 1, 1, 1, 1, 1],
  mayavi:      [1, 1, 1, 1.4, 1, 1],
  agnidaitya:  [1, 0, 2, 1, 1, 1],
  maricha:     [1, 1, 1, 1.5, 1.2, 1],
  tataka:      [1, 1, 1, 1, 0, 1],
  kumbhakarna: [0.5, 0.4, 0.5, 0.2, 0.8, 0.7],
  meghnad:     [0.5, 0.4, 0.5, 0.3, 0.6, 0.8],
  subahu:      [0.5, 0.5, 0.6, 0.5, 0.6, 1]
};

export const ENEMY_TYPES = {
  rakshasa:    { name: 'Rakshasa',    hp: 45,   shield: 0,  spd: 4.2, dmg: 8,  r: 0.6,  scale: 1.0,  tint: 0xc08a78, skin: 'leather', horn: 'ivory', mace: 0.9 },
  danava:      { name: 'Danava',      hp: 130,  shield: 60, spd: 3.0, dmg: 14, r: 0.8,  scale: 1.25, tint: 0x8a7468, skin: 'leather', horn: 'ivory', armor: true, mace: 1.3 },
  mayavi:      { name: 'Mayavi',      hp: 80,   shield: 0,  spd: 3.2, dmg: 10, r: 0.6,  scale: 1.0,  tint: 0x7a4ab0, emis: 0x5a2a90, alpha: 0.7, ranged: true, model: 'xbot', cloak: true },
  agnidaitya:  { name: 'Agnidaitya',  hp: 130,  shield: 0,  spd: 3.6, dmg: 12, r: 0.7,  scale: 1.1,  tint: 0x8a6a5c, skin: 'volcanic', lava: true, emis: 0xffffff, horn: 'ember' },
  maricha:     { name: 'Maricha',     hp: 55,   shield: 0,  spd: 6.5, dmg: 7,  r: 0.55, scale: 0.9,  tint: 0xe0b860, skin: 'leather', horn: 'ivory' },
  tataka:      { name: 'Tataka',      hp: 110,  shield: 0,  spd: 3.4, dmg: 13, r: 0.7,  scale: 1.15, tint: 0x70a878, skin: 'leather', horn: 'ivory', regen: 6 },
  kumbhakarna: { name: 'Kumbhakarna', hp: 650,  shield: 0,  spd: 1.6, dmg: 35, r: 1.6,  scale: 2.4,  tint: 0xa09088, skin: 'slate', horn: 'ivory', armor: true, mace: 1.6 },
  meghnad:     { name: 'Meghnad',     hp: 1000, shield: 0,  spd: 3.0, dmg: 22, r: 1.1,  scale: 1.7,  tint: 0x5a5090, skin: 'slate', horn: 'gold', armor: true, aura: 0x6040ff, emis: 0x201060, ranged: true, boss: true },
  subahu:      { name: 'Subahu',      hp: 1200, shield: 0,  spd: 2.6, dmg: 28, r: 1.4,  scale: 1.9,  tint: 0x44444f, skin: 'slate', metal: 0.6, rough: 0.3, emis: 0x2a0608, emisI: 0.6, horn: 'gold', armor: true, crown: true, rings: true, club: true, ranged: true, boss: true }
};

// ---------- helpers ----------
const _rc = {};
const rp = (k, x = 2, y = 2) => {
  const t = A.tex[k]; if (!t) return null;
  const id = k + x + y;
  if (!_rc[id]) { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); _rc[id] = c; }
  return _rc[id];
};
const M = o => new THREE.MeshStandardMaterial(o);
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
// Explicit-scale wrapper (no auto-fit)
const scaled = (obj, k) => { const w = new THREE.Group(); obj.scale.setScalar(k); w.add(obj); return w; };

// Triplanar projection in bind-pose space: texture sticks to the body (no stretching, no UV dependence).
function triplanar(mat, tile, eTile, eOff) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTile = { value: tile }; sh.uniforms.uETile = { value: eTile || tile }; sh.uniforms.uEOff = eOff || { value: new THREE.Vector2() };
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'varying vec3 vTP;\nvarying vec3 vTN;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = position; vTN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'varying vec3 vTP;\nvarying vec3 vTN;\nuniform float uTile;\nuniform float uETile;\nuniform vec2 uEOff;\n' +
        'vec4 triS(sampler2D t, float k, vec2 o){ vec3 b = pow(abs(normalize(vTN)), vec3(4.0)); b /= (b.x + b.y + b.z); vec3 p = vTP * k + vec3(o.x, o.y, o.x * 0.5);' +
        ' return texture2D(t, p.zy) * b.x + texture2D(t, p.xz) * b.y + texture2D(t, p.xy) * b.z; }\nvoid main() {')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\nvec4 texelColor = triS(map, uTile, vec2(0.0)); texelColor = mapTexelToLinear(texelColor); diffuseColor *= texelColor;\n#endif')
      .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\nvec4 emissiveColor = triS(emissiveMap, uETile, uEOff); emissiveColor.rgb = emissiveMapTexelToLinear(emissiveColor).rgb; totalEmissiveRadiance *= emissiveColor.rgb;\n#endif');
  };
}

class Anim {
  constructor(model, clips, prim) {
    this.mixer = null; this.act = {}; this.cur = null; this.prim = prim;
    if (clips && clips.length) { this.mixer = new THREE.AnimationMixer(model); clips.forEach(c => { this.act[c.name.toLowerCase()] = this.mixer.clipAction(c); }); }
  }
  play(n, fade = 0.2, ts = 1) {
    const a = this.act[n]; if (!a) return;
    if (this.cur !== a) { if (this.cur) this.cur.fadeOut(fade); a.reset().setEffectiveWeight(1).fadeIn(fade).play(); this.cur = a; }
    a.setEffectiveTimeScale(ts);
  }
  playAny(ts = 1) { const k = Object.keys(this.act)[0]; if (k) this.play(k, 0.1, ts); }
  update(dt, speed = 0) {
    if (this.mixer) this.mixer.update(dt);
    else if (this.prim) { const l = this.prim.userData.limbs, s = Math.sin(performance.now() * 0.012) * Math.min(speed, 8) * 0.12; l[0].rotation.x = s; l[1].rotation.x = -s; }
  }
}

function primitive(col) {
  const g = new THREE.Group(), m = M({ color: col, roughness: 0.7 });
  const l1 = mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.85, 6), m, -0.15, 0.42, 0), l2 = mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.85, 6), m, 0.15, 0.42, 0);
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.8, 8), m, 0, 1.2, 0), mesh(new THREE.SphereGeometry(0.2, 12, 10), m, 0, 1.75, 0), l1, l2);
  g.userData.limbs = [l1, l2]; return g;
}

function makeBow() {
  const bow = new THREE.Group();
  const wood = M({ map: A.tex.oak || null, color: 0xb08050, roughness: 0.8 });
  const gold = M({ color: 0xffd24a, map: A.tex.metal || null, roughnessMap: A.tex.metalR || null, metalness: 0.85, roughness: 0.35 });
  const pivot = new THREE.Group(); pivot.rotation.y = Math.PI / 2;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.03, 8, 20, Math.PI), wood); arc.rotation.z = Math.PI / 2; pivot.add(arc); bow.add(pivot);
  for (let i = -2; i <= 2; i++) { const inl = mesh(new THREE.SphereGeometry(0.022, 6, 5), gold, 0, i * 0.2, 0); const a = Math.acos(Math.min(1, Math.abs(i * 0.2) / 0.6)); inl.position.z = Math.sin(a) * 0.6; bow.add(inl); }
  bow.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), gold, 0, 0, 0.6));
  [-0.6, 0.6].forEach(y => bow.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), gold, 0, y, 0)));
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.6, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.6, 0)]);
  bow.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xf0e0c0 })));
  bow.userData.setDraw = d => { const p = geo.attributes.position; p.setZ(1, -d * 0.4); p.needsUpdate = true; };
  bow.userData.setString = (x, y, z) => { const p = geo.attributes.position; p.setXYZ(1, x, y, z); p.needsUpdate = true; };   // Phase 3.6b: string follows the right hand
  return bow;
}

// ---------- RAMA (Phase 3.6b: every piece of gear is parented to a real skeleton bone) ----------
export function createRama() {
  const root = new THREE.Group(), m = cloneModel('xbot');
  let model, anim; const skin = 0x6e86b0;
  if (m) {
    model = m.obj;
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.frustumCulled = false; const mat = o.material.clone();
      if (/joint/i.test(o.name)) { mat.color.setHex(0xd09a3c); mat.roughness = 0.75; mat.metalness = 0.12; mat.emissive && mat.emissive.setHex(0x1c0e00); }       // matte saffron-gold joints
      else { mat.color.setHex(skin); mat.roughness = 0.55; mat.metalness = 0.04; if (mat.emissive) { mat.emissive.setHex(0x1a1228); mat.emissiveIntensity = 0.55; } }   // warm royal neel-megha body
      o.material = mat;
    });
    anim = new Anim(model, m.anims, null);
  } else { model = primitive(skin); anim = new Anim(model, null, model); }
  root.add(model); root.updateMatrixWorld(true);
  let bones = m ? getBones(model, 'Rama / Xbot') : null; if (bones && !bones.ok) bones = null;
  // put(boneKey, object, [x,y,z] metres in bind-pose character space, rotation): bone-parented with world scale compensation, or on root as a static fallback
  const put = (k, obj, pos, rot) => { if (bones) return attachToBone(bones[k], obj, root, pos, rot); obj.position.set(pos[0], pos[1], pos[2]); if (rot) obj.rotation.set(rot[0], rot[1], rot[2]); root.add(obj); return obj; };
  const saff = M({ color: 0xff9a2e, map: rp('linen', 3, 3), normalMap: rp('linenN', 3, 3), roughness: 0.9, side: THREE.DoubleSide });
  const gold = M({ color: 0xffd24a, map: A.tex.metal || null, roughnessMap: A.tex.metalR || null, metalness: 0.85, roughness: 0.35 });
  const HP = Math.PI / 2;
  // HEAD bone: crown-band, kundala earrings, jata topknot, red tilak
  put('head', mesh(new THREE.TorusGeometry(0.105, 0.022, 6, 16), gold), [0, 1.775, 0], [HP, 0, 0]);
  [-1, 1].forEach(s => put('head', mesh(new THREE.SphereGeometry(0.03, 6, 6), gold), [s * 0.1, 1.68, 0]));
  put('head', mesh(new THREE.SphereGeometry(0.11, 10, 8), M({ color: 0x15100c, roughness: 0.9 })), [0, 1.9, -0.02]);
  put('head', new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0xd01818 })), [0, 1.74, 0.1]);
  // SPINE2 (upper torso): golden kavacha chestplate + uttariya sash, and the quiver with arrows
  const chestG = new THREE.Group();
  const kav = mesh(new THREE.CylinderGeometry(0.25, 0.22, 0.42, 14), gold); kav.scale.set(0.85, 1, 0.7); chestG.add(kav);
  const sashRing = mesh(new THREE.TorusGeometry(0.22, 0.032, 6, 18), saff); sashRing.rotation.x = HP; sashRing.scale.set(0.9, 0.62, 1);   // ellipse hugging the torso (about +-0.2 m wide, +-0.14 m deep)
  const sash = new THREE.Group(); sash.add(sashRing); sash.rotation.z = 0.5; sash.position.y = 0.04; chestG.add(sash);                   // rolled about z: diagonal shoulder-to-hip band
  put('chest', chestG, [0, 1.38, 0]);
  const quiv = new THREE.Group(); quiv.add(mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.6, 8), M({ map: A.tex.oak || null, roughness: 1 })));
  const fl = M({ color: 0xffd24a, metalness: 0.7, roughness: 0.4 });
  for (let i = 0; i < 4; i++) quiv.add(mesh(new THREE.ConeGeometry(0.025, 0.12, 5), fl, 0.07 * Math.sin(0.25) + (i - 1.5) * 0.03, 0.36, 0));
  quiv.rotation.z = 0.25; put('chest', quiv, [0.1, 1.3, -0.22], [0, 0, 0.25]);
  // HIPS: saffron waistcloth + a short dhoti wrap, with front and back cloth panels that swing with the thighs (RamaRig) so legs never clip a rigid cylinder
  const wrap = mesh(new THREE.CylinderGeometry(0.235, 0.26, 0.3, 16, 1, true), saff); wrap.scale.z = 0.78; put('hips', wrap, [0, 0.93, 0]);
  const belt = mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 16), saff); belt.scale.z = 0.8; put('hips', belt, [0, 1.06, 0], [HP, 0, 0]);
  const panel = (z) => { const pv = new THREE.Group(), pm = mesh(new THREE.PlaneGeometry(0.34, 0.46, 1, 3), saff, 0, -0.23, 0); pv.add(pm); put('hips', pv, [0, 1.0, z]); return pv; };
  const cloth = bones ? { front: panel(0.17), back: panel(-0.17) } : null; if (cloth) { cloth.q0f = cloth.front.quaternion.clone(); cloth.q0b = cloth.back.quaternion.clone(); }
  if (!bones) { const o = mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.6, 16, 1, true), saff, 0, 0.84, 0); root.add(o); }
  // golden armbands on the upper arms (the left side of Xbot is +x)
  put('lArm', mesh(new THREE.TorusGeometry(0.075, 0.025, 6, 12), gold), [0.25, 1.325, 0], [0, HP, 0]);
  put('rArm', mesh(new THREE.TorusGeometry(0.075, 0.025, 6, 12), gold), [-0.25, 1.325, 0], [0, HP, 0]);
  // Kodanda bow rides the LEFT HAND. In bind (T) pose the bow's +z (belly) points along the arm (+x) and its grip sits at the wrist.
  const bow = makeBow();
  if (bones) { const hp = bones.lHand.getWorldPosition(new THREE.Vector3()); put('lHand', bow, [hp.x + 0.03 - 0.6, hp.y, hp.z], [0, HP, 0]); }
  else { bow.position.set(-0.35, 1.25, 0.4); root.add(bow); }
  const rig = bones ? new RamaRig(root, bones, bow, cloth) : null;
  const R = {
    group: root, model, anim, bow, bones, rig,
    pose: { grounded: true, vy: 0, aim: false, draw: 0, rapid: false, sprint: false, pitch: 0 },   // main.js / combat.js feed this every frame
    setMotion(speed, dir = 1, sprint = false) { const run = sprint || speed > 7.5; R.pose.sprint = sprint; if (speed > 0.3) anim.play(run ? 'run' : 'walk', 0.2, dir * Math.max(0.6, speed / (run ? 9 : 5))); else anim.play('idle', 0.25, 1); },
    setDraw(d) { R.pose.draw = d; if (!rig) { bow.userData.setDraw(d); bow.position.y = 1.25 + d * 0.1; } },
    onFire() { if (rig) rig.onFire(); }, onHit() { if (rig) rig.onHit(); }, onShield() { if (rig) rig.onShield(); },
    update(dt, speed) { if (rig) { rig.begin(); anim.update(dt, speed); rig.apply(dt, R.pose); } else anim.update(dt, speed); }
  };
  return R;
}

// ---------- SAGES (Phase 3.5: arm-offering ritual sway via setOffer(0..1); optionally seated by the caller lowering group.y) ----------
const AX = new THREE.Vector3(1, 0, 0), _qa = new THREE.Quaternion();
export function createSage(o = {}) {
  const root = new THREE.Group(), m = cloneModel('xbot');
  const skin = o.skin || 0xb58a62;
  let model, anim, armR = null, armL = null, off = 0;
  if (m) {
    model = m.obj; model.traverse(x => { if (x.isMesh) { x.castShadow = true; x.frustumCulled = false; const mat = x.material.clone(); mat.color.setHex(skin); mat.roughness = 0.7; x.material = mat; } else if (x.isBone) { if (/RightArm$/.test(x.name)) armR = x; else if (/LeftArm$/.test(x.name)) armL = x; } });
    anim = new Anim(model, m.anims, null);
  } else { model = primitive(skin); anim = new Anim(model, null, model); }
  root.add(model); root.scale.setScalar(o.tall ? 1.06 : 0.98);
  const robeMat = M({ color: o.robe || 0xf2e8d0, map: rp('linen', 3, 3), normalMap: rp('linenN', 3, 3), roughness: 0.95, side: THREE.DoubleSide });
  const robe = mesh(new THREE.CylinderGeometry(0.34, 0.62, 1.55, 18, 1, true), robeMat, 0, 0.88, 0); root.add(robe);
  root.add(mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.5, 14, 1, true), robeMat, 0, 1.45, 0));
  const white = M({ color: 0xf4f4f0, roughness: 1 });
  const beard = mesh(new THREE.ConeGeometry(0.1, 0.42, 8), white, 0, 1.52, 0.12); beard.rotation.x = Math.PI; root.add(beard);
  root.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), o.jata ? M({ color: 0x2a2018 }) : white, 0, 1.8, -0.04));
  const wood = M({ map: A.tex.oak || null, roughness: 0.9 });
  root.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.2, 6), wood, 0.5, 1.1, 0.2));
  root.add(mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 12), M({ color: 0xffd24a, metalness: 0.8, roughness: 0.4 }), 0.5, 2.15, 0.2));
  const kam = mesh(new THREE.SphereGeometry(0.12, 10, 8), M({ color: 0x8a5a2a, roughness: 0.7 }), -0.45, 0.9, 0.25); kam.scale.y = 0.8; root.add(kam);
  anim.play('idle', 0.1, 0.7);
  return {
    group: root, anim, name: o.name || 'Sage',
    setOffer(k) { off = k; },
    update(dt, t) {
      anim.update(dt, 0); robe.scale.y = 1 + 0.015 * Math.sin(t * 1.6 + root.position.x); root.rotation.z = Math.sin(t * 0.8 + root.position.z) * 0.012; root.rotation.x = off * 0.1;
      if (armR) armR.quaternion.multiply(_qa.setFromAxisAngle(AX, -0.25 * Math.sin(t * 0.9 + root.position.x) - 0.9 * off));
      if (armL) armL.quaternion.multiply(_qa.setFromAxisAngle(AX, -0.25 * Math.sin(t * 0.9 + 2 + root.position.z) - 0.9 * off));
    }
  };
}

// ---------- ASURAS ----------
export function createEnemy(type, mods = {}) {
  const def = ENEMY_TYPES[type], g = new THREE.Group(), fx = [], mats = [];
  const m = cloneModel(def.model || 'soldier');
  let model, anim;
  const eOff = { value: new THREE.Vector2() };            // scrolling lava offset (shared by this enemy's materials)
  if (def.lava && m) fx.push(dt => { eOff.value.y += dt * 0.15; eOff.value.x += dt * 0.05; });
  const prep = mat => {
    const x = mat.clone(); x.color.setHex(def.tint);
    if (def.skin && A.tex[def.skin]) {
      x.map = A.tex[def.skin];
      if (m) triplanar(x, TILE[def.skin], LAVA_TILE, eOff); else x.map = rp(def.skin, 2, 2);
    }
    if (def.metal !== undefined) { x.metalness = def.metal; x.roughness = def.rough !== undefined ? def.rough : 0.5; }
    if (x.emissive) { x.emissive.setHex(def.emis || 0); x.emissiveIntensity = def.emisI || 1; }
    if (def.lava && A.tex.lava) { x.emissiveMap = A.tex.lava; x.emissive.setHex(0xffffff); x.emissiveIntensity = 0.9; }
    if (def.alpha) { x.transparent = true; x.opacity = def.alpha; }
    x.needsUpdate = true; mats.push(x); return x;
  };
  if (m) { model = m.obj; model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = prep(o.material); } }); anim = new Anim(model, m.anims, null); }
  else { model = primitive(def.tint); model.traverse(o => { if (o.isMesh) o.material = prep(o.material); }); anim = new Anim(model, null, model); }
  if (m && (def.model || 'soldier') === 'soldier') model.rotation.y = Math.PI;   // Soldier.glb natively faces -Z (Xbot faces +Z); combat.js aims group +Z at Rama
  g.add(model); g.rotation.order = 'YXZ'; g.updateMatrixWorld(true);   // YXZ: death tilt is about the asura's OWN x axis (falls backward relative to where it faces)
  // Phase 3.6b: horns, eyes, crown, armour and weapons are parented to real skeleton bones (placed in bind-pose metres, world-scale compensated by attachToBone)
  let bones = m ? getBones(model, 'Asura ' + type) : null; if (bones && !bones.ok) bones = null;
  const put = (k, obj, pos, rot) => { if (bones) return attachToBone(bones[k], obj, g, pos, rot); obj.position.set(pos[0], pos[1], pos[2]); if (rot && !rot.isQuaternion) obj.rotation.set(rot[0], rot[1], rot[2]); g.add(obj); return obj; };
  const wpos = k => bones ? bones[k].getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.3, 0);
  let weapon = null;

  const slate = M({ map: rp('slate', 2, 2), color: type === 'subahu' ? 0x2a2a34 : 0x6a6a76, roughness: 0.4, metalness: 0.5 });
  const ironMat = M({ color: 0x3a3a40, roughness: 0.4, metalness: 0.7 }), wood = M({ map: A.tex.oak || null, color: 0x6a4a2a, roughness: 1 });
  const add = o => { o.castShadow = true; g.add(o); return o; };

  if (def.armor) {                     // castle_wall_slates armor
    if (bones) {                       // shoulder plates on the arm bones, chest plate on Spine2, belt on the Hips
      [['lArm', 1], ['rArm', -1]].forEach(([k, sd]) => { const q = wpos(k), o = mesh(new THREE.SphereGeometry(0.24, 10, 8), slate); o.scale.y = 0.7; put(k, o, [q.x + sd * 0.05, q.y + 0.06, q.z]); });
      const c = wpos('chest'), h = wpos('hips');
      put('chest', mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.45, 10), slate), [0, c.y, c.z]);
      put('hips', mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 14), slate), [0, h.y + 0.02, h.z], [Math.PI / 2, 0, 0]);
    } else {
      [-1, 1].forEach(s => { const p = mesh(new THREE.SphereGeometry(0.24, 10, 8), slate, s * 0.38, 1.55, 0); p.scale.y = 0.7; add(p); });
      add(mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.45, 10), slate, 0, 1.36, 0)); add(mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 14), slate, 0, 1.08, 0)).rotation.x = Math.PI / 2;
    }
  }
  if (def.horn) {                      // curved horns
    const hc = { ivory: 0xf0e6c8, gold: 0xffb030, ember: 0xff6a20 }[def.horn], em = def.horn === 'ivory' ? 0 : hc;
    const hm = M({ color: hc, emissive: em, emissiveIntensity: 0.7, roughness: 0.5 });
    [-1, 1].forEach(s => { const h = mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 10, Math.PI * 0.8), hm); h.scale.x = s; put('head', h, [s * 0.1, 1.86, 0], [0, 0, -0.3]); });
  }
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  [-1, 1].forEach(s => { put('head', mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeM), [s * 0.06, 1.72, 0.12]); });
  const eg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff2010, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5, map: A.glow || null })); eg.scale.setScalar(0.25); put('head', eg, [0, 1.72, 0.14]);

  const addMace = (len, hr, flame) => {
    const w = new THREE.Group(), inner = new THREE.Group(), headMat = ironMat.clone(); inner.position.y = -0.25; w.add(inner);   // origin of w = the grip point
    inner.add(mesh(new THREE.CylinderGeometry(0.04 * len, 0.05 * len, len, 6), wood, 0, len / 2, 0));
    inner.add(mesh(new THREE.SphereGeometry(hr, 10, 8), headMat, 0, len, 0));
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, sp = mesh(new THREE.ConeGeometry(hr * 0.2, hr * 0.6, 5), headMat, Math.cos(a) * hr, len, Math.sin(a) * hr); sp.rotation.z = -Math.cos(a) * 1.4; sp.rotation.x = Math.sin(a) * 1.4; inner.add(sp); }
    if (flame) for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(hr * (1 - i * 0.25), hr * 2.2, 8), new THREE.MeshBasicMaterial({ color: [0xff3a10, 0xff8a20, 0xffe060][i], transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); f.position.y = len + hr * 1.3; inner.add(f); fx.push((dt, t) => { f.scale.set(1 + Math.sin(t * 11 + i) * 0.1, 1 + Math.sin(t * 15 + i * 2) * 0.2, 1); }); }
    w.userData.heat = k => { headMat.emissive.setHex(0xff3010); headMat.emissiveIntensity = k * 0.9; };   // weapon glows during the wind-up
    if (bones) {                       // gripped in the RIGHT HAND so it swings WITH the arm; bind-pose handle points inward/forward (becomes up/forward in the relaxed pose)
      const hp = wpos('rHand'), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.7, 0, 0.7).normalize());
      put('rHand', w, [hp.x, hp.y, hp.z], q);
    } else { w.position.set(0.55, 0.95, 0.4); w.rotation.x = 1.1; g.add(w); }
    weapon = w;
  };
  if (def.mace) addMace(def.mace, 0.16 * def.mace);
  if (def.club) addMace(1.5, 0.3, true);

  if (def.cloak) {                     // Mayavi: violet emissive cloak, shadow aura, teleport particles
    const cm = new THREE.MeshBasicMaterial({ color: 0x8a40ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    g.add(mesh(new THREE.CylinderGeometry(0.28, 0.75, 1.7, 16, 1, true), cm, 0, 0.95, 0));
    const au = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x1a0830, transparent: true, opacity: 0.5, depthWrite: false, map: A.glow || null })); au.scale.set(2.6, 3.2, 1); au.position.y = 1; g.add(au);
    fx.push((dt, t) => { cm.opacity = 0.3 + Math.sin(t * 9) * 0.1 + (Math.random() < 0.05 ? 0.2 : 0); au.material.opacity = 0.35 + Math.sin(t * 5) * 0.15; });
    const N = 22, pa = new Float32Array(N * 3), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.12, color: 0xc080ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); pts.frustumCulled = false; g.add(pts);
    fx.push((dt, t) => { for (let i = 0; i < N; i++) { const a = t * 1.5 + i * 0.9, r = 0.5 + 0.25 * Math.sin(t + i); pa[i * 3] = Math.cos(a) * r; pa[i * 3 + 1] = ((t * 0.6 + i * 0.37) % 2) * 1.0 + 0.2; pa[i * 3 + 2] = Math.sin(a) * r; } pg.attributes.position.needsUpdate = true; });
  }
  if (def.aura) { const au = new THREE.Sprite(new THREE.SpriteMaterial({ color: def.aura, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, map: A.glow || null })); au.scale.set(3, 3.4, 1); au.position.y = 1; g.add(au); fx.push((dt, t) => { au.material.opacity = 0.28 + Math.sin(t * 4) * 0.1; }); }
  if (def.crown) {                     // Subahu: golden-crimson crown
    const cr = M({ color: 0xffb030, emissive: 0xff3a10, emissiveIntensity: 0.9, metalness: 0.8, roughness: 0.3 });
    put('head', mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 16), cr), [0, 1.96, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; put('head', mesh(new THREE.ConeGeometry(0.03, 0.2 + (i % 2) * 0.1, 5), cr), [Math.cos(a) * 0.14, 2.06, Math.sin(a) * 0.14]); }
  }
  if (def.rings) {                     // floating dark-energy rings
    [[1.0, 0.5, 0x4a0a3a], [1.3, 1.0, 0xb01830], [1.6, 1.5, 0x2a0a5a]].forEach(([r, y, c], i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 6, 36), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.position.y = y; g.add(ring); fx.push((dt, t) => { ring.rotation.x = Math.PI / 2 + Math.sin(t * 0.8 + i) * 0.4; ring.rotation.y = t * (0.6 + i * 0.3); ring.position.y = y + Math.sin(t * 1.5 + i) * 0.1; });
    });
  }
  g.scale.setScalar(def.scale);

  const rig = bones ? new AsuraRig(g, bones, weapon) : null, pose = { atkT: -1, castT: -1, stag: 0, stagAmp: 1, stun: false, dead: false, deathT: 0 };
  const base = anim.update.bind(anim); let tt = 0;
  anim.update = (dt, s) => { if (rig) rig.begin(); base(dt, s); tt += dt; for (let i = 0; i < fx.length; i++) fx[i](dt, tt); if (rig) rig.apply(dt, pose, def.scale); };   // layer procedural bones AFTER the mixer

  const bm = c => new THREE.SpriteMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.85 });
  const barBack = new THREE.Sprite(bm(0x220806)), barFront = new THREE.Sprite(bm(def.boss ? 0xffc030 : 0xe03020));
  barBack.renderOrder = barFront.renderOrder = 10;
  const hp = def.hp * (mods.hp || 1);
  return {
    type, def, group: g, anim, mats, baseEm: def.emis || 0, hp, maxHp: hp, shield: def.shield, r: def.r * Math.max(1, def.scale * 0.8),
    h: 1.9 * def.scale, speed: def.spd * (mods.spd || 1), dmg: def.dmg * (mods.dmg || 1),
    status: { burn: 0, slow: 0, poison: 0, stun: 0 }, atk: 0.5, cd: 1 + Math.random() * 2, kb: { x: 0, z: 0 },
    dead: false, deathT: 0, flash: 0, barBack, barFront,
    rig, pose, weapon, bones, atkT: -1, castT: -1, stag: 0, hitDone: false   // Phase 3.6b telegraph state (driven from combat.js)
  };
}

// ---------- GOLDEN ILLUSION BEAST (Fox.glb, explicit scale 0.0155 => 2.4 long x 1.2 tall) ----------
export function createGoldenBeast(scene, world) {   // world (optional, Phase 3.6a): keeps the beast, trail and golden hoofprints on the terrain
  const g = new THREE.Group(), m = cloneModel('fox'); let anim = null, model;
  const gold = [];
  if (m) {
    model = scaled(m.obj, SIZE.fox);
    m.obj.traverse(o => { if (o.isMesh) { o.frustumCulled = false; const mat = o.material.clone(); mat.color.setHex(0xffd24a); mat.metalness = 0.9; mat.roughness = 0.25; mat.emissive.setHex(0xff9a20); mat.emissiveIntensity = 0.6; mat.map = null; o.material = mat; gold.push(mat); } });
    anim = new Anim(m.obj, m.anims, null);
  } else {
    model = new THREE.Group(); const mat = M({ color: 0xffd24a, metalness: 0.9, roughness: 0.25, emissive: 0xff9a20, emissiveIntensity: 0.6 }); gold.push(mat);
    const b = mesh(new THREE.SphereGeometry(0.5, 12, 8), mat, 0, 0.7, 0); b.scale.z = 1.8; model.add(b, mesh(new THREE.ConeGeometry(0.2, 0.5, 6), mat, 0, 0.9, 1.0));
  }
  g.add(model);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffc040, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, map: A.glow || null })); glow.scale.set(4, 3, 1); glow.position.y = 0.7; g.add(glow);
  const ptl = new THREE.PointLight(0xffb030, 1.2, 16); ptl.position.y = 1.2; g.add(ptl);
  scene.add(g);
  const N = 90, pa = new Float32Array(N * 3), pl = new Float32Array(N), pv = new Float32Array(N * 3), geo = new THREE.BufferGeometry(); let cur = 0;
  geo.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  const trail = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.28, color: 0xffd060, map: A.glow || null, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); trail.frustumCulled = false; scene.add(trail);
  const prints = [], pg = new THREE.CircleGeometry(0.35, 12).rotateX(-Math.PI / 2);
  for (let i = 0; i < 28; i++) { const p = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); p.position.y = 0.08; p.userData.life = 0; scene.add(p); prints.push(p); }
  let pi = 0, run = false, last = new THREE.Vector3(1e9, 0, 1e9), crimson = false, side = 1;
  const beast = {
    group: g, anim,
    setRun(v) { run = v; if (anim) { if (v) anim.play('run', 0.2, 1.2); else anim.play('survey', 0.3, 1); } },
    setCrimson() { crimson = true; gold.forEach(x => { x.color.setHex(0x801010); x.emissive.setHex(0xff1010); x.emissiveIntensity = 1.2; }); glow.material.color.setHex(0xff2010); ptl.color.setHex(0xff2010); },
    update(dt) {
      if (anim) anim.update(dt, run ? 8 : 0);
      const p = g.position, gyb = world ? world.groundY(p.x, p.z) : 0; if (world) p.y = gyb;
      if (run && Math.hypot(p.x - last.x, p.z - last.z) > 1.8) { last.copy(p); const f = prints[pi++ % prints.length]; f.position.set(p.x + side * 0.4, gyb + 0.08, p.z); side = -side; f.userData.life = 8; }
      prints.forEach(f => { if (f.userData.life > 0) { f.userData.life -= dt; f.material.opacity = Math.min(0.7, f.userData.life / 3); if (crimson) f.material.color.setHex(0xff3020); } else f.material.opacity = 0; });
      if (run) for (let k = 0; k < 2; k++) { const i = cur++ % N; pa[i * 3] = p.x + (Math.random() - 0.5) * 0.6; pa[i * 3 + 1] = gyb + 0.4 + Math.random() * 1.2; pa[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.6; pv[i * 3 + 1] = 0.5 + Math.random(); pl[i] = 1; }
      for (let i = 0; i < N; i++) { if (pl[i] > 0) { pl[i] -= dt * 1.4; pa[i * 3 + 1] += pv[i * 3 + 1] * dt; } else pa[i * 3 + 1] = -50; }
      geo.attributes.position.needsUpdate = true;
    },
    dispose() { scene.remove(g, trail); prints.forEach(f => scene.remove(f)); }
  };
  beast.setRun(false);
  return beast;
}

// ---------- FALSE SAGE (Act III disguise; CesiumMan rig, explicit scale 1.2 => 1.8 tall) ----------
export function createFalseSage() {
  const root = new THREE.Group(), m = cloneModel('cesium'); let anim = null, model; const mats = [];
  if (m) { model = scaled(m.obj, SIZE.cesium); m.obj.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.material = o.material.clone(); mats.push(o.material); } }); anim = new Anim(m.obj, m.anims, null); anim.playAny(1); }
  else { model = primitive(0xb58a62); }
  root.add(model);
  const disguise = new THREE.Group();
  const robeMat = M({ color: 0xff9a2e, map: rp('linen', 3, 3), roughness: 0.95, side: THREE.DoubleSide });
  disguise.add(mesh(new THREE.CylinderGeometry(0.34, 0.6, 1.5, 16, 1, true), robeMat, 0, 0.85, 0));
  const bd = mesh(new THREE.ConeGeometry(0.1, 0.4, 8), M({ color: 0xf4f4f0 }), 0, 1.5, 0.12); bd.rotation.x = Math.PI; disguise.add(bd);
  root.add(disguise);
  return {
    group: root, anim, revealed: false,
    reveal() { this.revealed = true; disguise.visible = false; mats.forEach(x => { x.color && x.color.setHex(0x2a1020); if (x.emissive) { x.emissive.setHex(0xff2010); x.emissiveIntensity = 0.5; } }); },
    update(dt) { if (anim) anim.update(dt, 1); }
  };
}

// =====================================================================================================
// WILDLIFE (Phase 3.5)
// =====================================================================================================
const rr = (a, b) => a + Math.random() * (b - a);
const hexRGB = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const angD = (a, b) => ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const ell = (x, y, z, sx, sy, sz) => new THREE.SphereGeometry(1, 10, 7).scale(sx, sy, sz).translate(x, y, z);

function spotTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#b8742f'); g.addColorStop(1, '#d09a58'); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(255,250,235,0.9)'; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 128, 1.5 + Math.random() * 3.5, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
}
function deerGeo(k) {   // k = antler scale
  const body = merge([ell(0, 0.98, 0, 0.25, 0.27, 0.62), ell(0, 1.0, 0.3, 0.22, 0.26, 0.3), ell(0, 1.0, -0.3, 0.24, 0.27, 0.32), new THREE.ConeGeometry(0.06, 0.22, 5).rotateX(-Math.PI / 2 - 0.4).translate(0, 1.12, -0.74)]);
  const nh = [new THREE.CylinderGeometry(0.075, 0.11, 0.55, 6).rotateX(0.9).translate(0, 0.17, 0.21), ell(0, 0.4, 0.55, 0.075, 0.08, 0.14), new THREE.ConeGeometry(0.05, 0.14, 6).rotateX(Math.PI / 2).translate(0, 0.37, 0.72)];
  for (const s of [-1, 1]) {
    nh.push(new THREE.ConeGeometry(0.03, 0.12, 4).rotateZ(-s * 0.6).translate(s * 0.09, 0.5, 0.48));
    nh.push(new THREE.CylinderGeometry(0.012 * k, 0.018 * k, 0.42 * k, 4).translate(0, 0.21 * k, 0).rotateZ(-s * 0.35).rotateX(-0.25).translate(s * 0.06, 0.48, 0.45));
    nh.push(new THREE.CylinderGeometry(0.01 * k, 0.014 * k, 0.26 * k, 4).translate(0, 0.13 * k, 0).rotateZ(-s * 1.0).rotateX(-0.1).translate(s * 0.075, 0.6, 0.46));
  }
  return { body, head: merge(nh) };
}
function makeDeer(G, mats, home, stag) {
  const g = new THREE.Group(), bob = new THREE.Group(); g.add(bob);
  const mk = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };
  mk(G.body, mats.coat, bob); const neck = new THREE.Group(); neck.position.set(0, 1.08, 0.5); bob.add(neck); mk(stag ? G.headStag : G.headDoe, mats.coat, neck);
  const hips = [], knees = [];
  for (const p of [[-0.13, 0.9, -0.38], [0.13, 0.9, -0.38], [-0.12, 0.92, 0.34], [0.12, 0.92, 0.34]]) {
    const hip = new THREE.Group(); hip.position.set(p[0], p[1], p[2]); bob.add(hip); mk(G.upper, mats.leg, hip);
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee); mk(G.lower, mats.leg, knee); hips.push(hip); knees.push(knee);
  }
  g.position.set(home.x + rr(-3, 3), 0, home.z + rr(-3, 3));   // y is set from world.groundY every update (Phase 3.6a)
  const d = { group: g, home, st: 'graze', timer: rr(2, 8), tx: home.x, tz: home.z, yaw: rr(0, 6.28), tyaw: 0, phase: Math.random() * 6, fled: false, fx: 0, fz: 0 };
  d.tyaw = d.yaw;
  d.scare = (ax, az) => { d.st = 'flee'; d.timer = rr(3.5, 5); d.tyaw = Math.atan2(ax, az) + rr(-0.5, 0.5); d.fx = ax; d.fz = az; };
  d.update = (dt, t, pp, run, fired, world) => {
    d.fled = false;
    const p = g.position, dx = pp.x - p.x, dz = pp.z - p.z, dist = Math.hypot(dx, dz);
    if (d.st !== 'flee' && ((fired && dist < 34) || (run && dist < 14) || dist < 3.5)) { d.scare(-dx, -dz); d.fled = true; }
    else if (d.st !== 'flee' && dist < 10) { d.st = 'alert'; d.timer = 2; }
    d.timer -= dt;
    let sp = 0, tp = 1.25;
    if (d.st === 'flee') { sp = 9.5; tp = -0.1; if (d.timer <= 0) { d.st = 'alert'; d.timer = 2; } }
    else if (d.st === 'alert') { tp = -0.35; d.tyaw = Math.atan2(dx, dz); if (dist < 5.5) { sp = 1.6; d.tyaw = Math.atan2(-dx, -dz); } if (d.timer <= 0 && dist >= 10) { d.st = 'graze'; d.timer = rr(4, 10); } }
    else if (d.st === 'graze') { tp = 1.25 + 0.12 * Math.sin(t * 1.6 + d.phase); if (d.timer <= 0) { const a = rr(0, 6.28), r = rr(2, 9); d.tx = d.home.x + Math.cos(a) * r; d.tz = d.home.z + Math.sin(a) * r; d.st = 'wander'; d.timer = 14; } }
    else { sp = 1.1; tp = 0.15; d.tyaw = Math.atan2(d.tx - p.x, d.tz - p.z); if (Math.hypot(d.tx - p.x, d.tz - p.z) < 0.8 || d.timer <= 0) { d.st = 'graze'; d.timer = rr(5, 12); } }
    d.yaw += angD(d.tyaw, d.yaw) * Math.min(1, dt * (d.st === 'flee' ? 8 : 3));
    p.x += Math.sin(d.yaw) * sp * dt; p.z += Math.cos(d.yaw) * sp * dt; world.resolve(p, 0.45); p.y = world.groundY(p.x, p.z);
    d.phase += dt * sp * 2.4;
    const fl = d.st === 'flee', amp = Math.min(0.95, sp * 0.1 + (fl ? 0.25 : 0));
    hips.forEach((h, i) => { const ph = fl ? d.phase * 0.9 + (i > 1 ? 0.4 : 0) : d.phase + (i === 1 || i === 2 ? Math.PI : 0); h.rotation.x = Math.sin(ph) * amp; knees[i].rotation.x = Math.max(0, Math.sin(ph + 1.6)) * amp * 1.1 + 0.05; });
    bob.position.y = fl ? Math.abs(Math.sin(d.phase * 0.9)) * 0.3 : 0; bob.rotation.x = fl ? Math.sin(d.phase * 0.9) * 0.08 : 0;
    neck.rotation.x += (tp - neck.rotation.x) * Math.min(1, dt * 4); g.rotation.y = d.yaw;
  };
  return d;
}

function featherTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  x.strokeStyle = '#5a7a3a'; x.lineWidth = 2; x.beginPath(); x.moveTo(32, 40); x.lineTo(32, 256); x.stroke();
  const bg = x.createLinearGradient(0, 60, 0, 256); bg.addColorStop(0, '#2f8a4a'); bg.addColorStop(1, '#9a7a30'); x.fillStyle = bg; x.beginPath(); x.ellipse(32, 160, 14, 100, 0, 0, 7); x.fill();
  for (const [rx, ry, col] of [[22, 34, '#d8a830'], [17, 27, '#1a8f8a'], [11, 17, '#16409a'], [5, 8, '#0a1a40']]) { x.fillStyle = col; x.beginPath(); x.ellipse(32, 52, rx, ry, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function peacockGeo() {
  const P = (geo, hex) => { const c = hexRGB(hex); return paint(geo, () => c); };
  const list = [P(ell(0, 0.5, 0, 0.17, 0.19, 0.34), 0x0b5c9a), P(ell(0, 0.5, -0.12, 0.15, 0.17, 0.26), 0x0a8a7a), P(new THREE.CylinderGeometry(0.04, 0.07, 0.5, 6).rotateX(0.27).translate(0, 0.8, 0.24), 0x0a7fc4),
    P(ell(0, 1.05, 0.31, 0.05, 0.055, 0.07), 0x0a5fb0), P(new THREE.ConeGeometry(0.02, 0.07, 4).rotateX(Math.PI / 2).translate(0, 1.04, 0.39), 0xd8b050),
    P(ell(-0.17, 0.52, -0.05, 0.04, 0.13, 0.28), 0x1a8a5a), P(ell(0.17, 0.52, -0.05, 0.04, 0.13, 0.28), 0x1a8a5a),
    P(new THREE.CylinderGeometry(0.012, 0.015, 0.34, 5).translate(-0.06, 0.17, 0.02), 0x8a8a7a), P(new THREE.CylinderGeometry(0.012, 0.015, 0.34, 5).translate(0.06, 0.17, 0.02), 0x8a8a7a)];
  for (const i of [-1, 0, 1]) list.push(P(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 3).rotateZ(i * 0.4).translate(i * 0.02, 1.15, 0.3), 0x1a5aa0));
  return merge(list);
}
function makePeacock(bodyMat, bodyG, fMat, fGeo, home) {
  const g = new THREE.Group(), nF = 25, body = new THREE.Mesh(bodyG, bodyMat); body.castShadow = true; g.add(body);
  const fe = new THREE.InstancedMesh(fGeo, fMat, nF); fe.frustumCulled = false; g.add(fe);
  const yv = new THREE.Vector3(), xv = new THREE.Vector3(), zv = new THREE.Vector3(), rf = new THREE.Vector3(), dv = new THREE.Vector3(), mx = new THREE.Matrix4();
  const pose = (f, t) => {
    for (let i = 0; i < nF; i++) {
      const u = i / (nF - 1) - 0.5, phi = u * 2.7, q = f > 0.9 ? Math.sin(t * 9 + i) * 0.015 : 0;
      dv.set(u * 0.35 + (Math.sin(phi) - u * 0.35) * f + q, -0.34 + (Math.cos(phi) * 0.95 + 0.34) * f, -1 + 0.5 * f).normalize();
      yv.copy(dv); const k = Math.min(1, Math.max(0, (Math.abs(yv.z) - 0.4) / 0.5)); rf.set(0, k, 1 - k).normalize();
      xv.crossVectors(yv, rf).normalize(); zv.crossVectors(xv, yv); mx.makeBasis(xv, yv, zv); mx.setPosition(dv.x * 0.72, 0.58 + dv.y * 0.72, -0.3 + dv.z * 0.72); fe.setMatrixAt(i, mx);
    }
    fe.instanceMatrix.needsUpdate = true;
  };
  pose(0, 0);
  g.position.set(home.x + rr(-3, 3), 0, home.z + rr(-3, 3));
  const o = { group: g, f: 0, lastF: 0, fan: false, cyc: rr(6, 20), yaw: rr(0, 6.28), tyaw: 0, tx: g.position.x, tz: g.position.z, wait: rr(1, 4) };
  o.tyaw = o.yaw;
  o.update = (dt, t, pp, world) => {
    const p = g.position, dx = pp.x - p.x, dz = pp.z - p.z, dist = Math.hypot(dx, dz); let sp = 0;
    o.cyc -= dt; if (o.cyc <= 0) { o.fan = !o.fan; o.cyc = o.fan ? rr(7, 10) : rr(12, 25); }
    if (dist < 5) { o.fan = false; o.cyc = 8; o.tyaw = Math.atan2(-dx, -dz); sp = 1.3; }
    else if (o.fan) sp = 0;
    else { o.wait -= dt; if (o.wait > 0) sp = 0; else { sp = 0.55; o.tyaw = Math.atan2(o.tx - p.x, o.tz - p.z); if (Math.hypot(o.tx - p.x, o.tz - p.z) < 0.5) { const a = rr(0, 6.28), r = rr(1, 7); o.tx = home.x + Math.cos(a) * r; o.tz = home.z + Math.sin(a) * r; o.wait = rr(2, 6); } } }
    o.yaw += angD(o.tyaw, o.yaw) * Math.min(1, dt * 3); p.x += Math.sin(o.yaw) * sp * dt; p.z += Math.cos(o.yaw) * sp * dt; world.resolve(p, 0.4); g.rotation.y = o.yaw;
    o.f += ((o.fan ? 1 : 0) - o.f) * Math.min(1, dt * 1.5); g.position.y = world.groundY(p.x, p.z) + Math.abs(Math.sin(t * 5 + home.x)) * 0.02 * (sp > 0 ? 1 : 0);
    if (Math.abs(o.f - o.lastF) > 0.002 || o.f > 0.9) { o.lastF = o.f; pose(o.f, t); }
  };
  return o;
}

function procBird(col) {   // clean fallback if a bird GLB fails offline
  const g = new THREE.Group(), m = M({ color: col, roughness: 0.7 }), dark = M({ color: 0x222222 }), wL = new THREE.Group(), wR = new THREE.Group();
  g.add(mesh(ell(0, 0.9, 0, 0.22, 0.2, 0.42), m), mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.7, 6).rotateX(0.5), m, 0, 1.25, 0.4), mesh(ell(0, 1.55, 0.58, 0.07, 0.07, 0.11), m), mesh(new THREE.ConeGeometry(0.03, 0.14, 5).rotateX(Math.PI / 2), dark, 0, 1.52, 0.72));
  for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 4), m, s * 0.07, 0.45, 0));
  const wg = new THREE.PlaneGeometry(0.9, 0.5, 1, 1).rotateX(-Math.PI / 2);
  const wm = M({ color: col, side: THREE.DoubleSide, roughness: 0.8 });
  const a = mesh(wg.clone().translate(0.45, 0, 0), wm), b = mesh(wg.clone().translate(-0.45, 0, 0), wm); wL.add(a); wR.add(b); wL.position.set(0.15, 0.98, 0); wR.position.set(-0.15, 0.98, 0); g.add(wL, wR);
  let tt = 0, ts = 1;
  return { obj: g, ts(v) { ts = v; }, upd(dt) { tt += dt * ts; const f = Math.sin(tt * 7) * 0.6; wL.rotation.z = f; wR.rotation.z = -f; } };
}
function modelItem(key, size) {
  const m = cloneModel(key); if (!m) return null;
  const w = scaled(m.obj, size), a = new Anim(m.obj, m.anims, null); a.playAny(1);
  m.obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return { obj: w, ts(v) { a.playAny(v); }, upd(dt) { a.update(dt, 0); } };
}
function wingTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.strokeStyle = '#333'; x.lineWidth = 3;
  x.beginPath(); x.ellipse(28, 22, 26, 18, -0.3, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.ellipse(24, 46, 17, 12, 0.3, 0, 7); x.fill(); x.stroke();
  x.fillStyle = '#555'; for (const [px, py] of [[34, 20], [24, 24], [26, 46]]) { x.beginPath(); x.arc(px, py, 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}

export function createWildlife(scene, world) {
  const birds = [], flam = [], horses = [], deer = [], herds = [], peas = [];

  // ---- 10 circling Parrot / Stork ----
  const cs = [[0, -10], [110, -20], [-20, -60], [60, -90], [-100, -40], [-125, -45], [20, 60], [150, -30], [-10, -150], [80, 20]];
  for (let i = 0; i < 10; i++) {
    const key = i % 2 ? 'parrot' : 'stork', it = modelItem(key, SIZE[key]); if (!it) continue;
    scene.add(it.obj); birds.push({ it, cx: cs[i][0], cz: cs[i][1], r: 14 + (i % 5) * 7 + i, h: 12 + (i % 4) * 4 + i * 0.8, sp: (0.14 + (i % 4) * 0.04) * (i % 2 ? 1 : -1), ang: i * 1.3 });
  }
  // ---- 5 Flamingos (explicit scale 0.015). Flamingo.glb only has a wing-flap clip, so ALL of them glide in flight:
  //      3 low over the Lotus Pond (h 3.2 / 4.2 / 5.5) + 2 at the Thunder Falls pool ----
  [['glide', 106, -16, 12, 3.2, 0.24], ['glide', 106, -16, 16, 4.2, -0.2], ['glide', 106, -16, 19, 5.5, 0.22], ['glide', -12, -232, 15, 6, 0.2], ['glide', -12, -232, 22, 8.5, -0.17]].forEach((f, i) => {
    const it = modelItem('flamingo', SIZE.flamingo) || procBird(0xff8fa8); scene.add(it.obj);
    flam.push({ it, mode: f[0], cx: f[1], cz: f[2], r: f[3], h: f[4], sp: f[5], ang: i * 1.9 });
  });
  // ---- 4 Horses in the eastern meadow: graze -> walk -> trot (animation never frozen) ----
  for (let i = 0; i < 4; i++) {
    const it = modelItem('horse', SIZE.horse); if (!it) continue; const hx = 160 + rr(-14, 14), hz = -14 + rr(-14, 14);
    it.obj.position.set(hx, world.groundY(hx, hz), hz); scene.add(it.obj); horses.push({ it, home: { x: 160, z: -14 }, st: 'graze', timer: rr(2, 8), tx: hx, tz: hz, yaw: rr(0, 6.28), tyaw: 0, sp: 0 });
  }
  // ---- 12 spotted deer in 3 herds ----
  const coat = M({ map: spotTex(), roughness: 0.85 }), leg = M({ color: 0xa8602e, roughness: 0.9 });
  const gs = deerGeo(1), gd = deerGeo(0.55);
  const G = { body: gs.body, headStag: gs.head, headDoe: gd.head, upper: new THREE.CylinderGeometry(0.05, 0.035, 0.46, 6).translate(0, -0.23, 0), lower: new THREE.CylinderGeometry(0.03, 0.022, 0.46, 6).translate(0, -0.23, 0) };
  [[88, -52], [-70, -100], [55, 45]].forEach((h, hi) => {
    const herd = []; for (let k = 0; k < 4; k++) { const d = makeDeer(G, { coat, leg }, { x: h[0], z: h[1] }, k < 2); d.group.position.y = world.groundY(d.group.position.x, d.group.position.z); scene.add(d.group); herd.push(d); deer.push(d); } herds.push(herd);
  });
  // ---- 6 peacocks (3 at the Ashram, 3 at the Glade) ----
  const pBody = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.35, emissive: 0x041a24 }), pG = peacockGeo();
  const fMat = new THREE.MeshStandardMaterial({ map: featherTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x0a3a2a });
  const fGeo = new THREE.PlaneGeometry(0.3, 1.3);
  [[-12, -18], [12, -20], [22, 4], [98, -4], [124, -36], [88, -34]].forEach(h => { const p = makePeacock(pBody, pG, fMat, fGeo, { x: h[0], z: h[1] }); p.group.position.y = world.groundY(p.group.position.x, p.group.position.z); scene.add(p.group); peas.push(p); });

  // ---- 44 butterflies (instanced wing pairs) over wildflowers and lotus pads ----
  const NB = 44, wtx = wingTex(), wg = new THREE.PlaneGeometry(0.2, 0.17).rotateX(-Math.PI / 2);
  const wmat = new THREE.MeshBasicMaterial({ map: wtx, side: THREE.DoubleSide, transparent: true, alphaTest: 0.3 });
  const wl = new THREE.InstancedMesh(wg.clone().translate(0.1, 0, 0), wmat, NB), wr = new THREE.InstancedMesh(wg.clone().translate(0.1, 0, 0).scale(-1, 1, 1), wmat, NB);
  const bodyI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x222222 }), NB);
  wl.frustumCulled = wr.frustumCulled = bodyI.frustumCulled = false;
  const spots = (world.flowerSpots && world.flowerSpots.length ? world.flowerSpots : [[0, 10]]).slice(), bc = [0xff8a1a, 0xffe14a, 0x4aa8ff, 0xfafafa, 0xff7aa8], bf = [];
  for (let i = 0; i < NB; i++) { const s = spots[(Math.random() * spots.length) | 0]; bf.push({ cx: s[0] + rr(-2, 2), cz: s[1] + rr(-2, 2), h: rr(0.7, 2), ph: Math.random() * 6.28, sp: rr(0.25, 0.55), r: rr(1.5, 4.5), fl: rr(12, 20) }); const c = new THREE.Color(bc[i % 5]); wl.setColorAt(i, c); wr.setColorAt(i, c); }
  scene.add(wl, wr, bodyI);
  const BD = new THREE.Object3D(), bpos = (f, a) => [f.cx + Math.cos(a) * f.r + Math.sin(a * 2.3) * 0.8, f.h + Math.sin(a * 3.1) * 0.4, f.cz + Math.sin(a * 1.3) * f.r * 0.8];

  return {
    silent: false,
    setSilent(v) { this.silent = v; birds.forEach(b => { b.it.obj.visible = !v; }); flam.forEach(b => { b.it.obj.visible = !v; }); },
    update(dt, t, pp, speed, fired) {
      const run = speed > 7.5;
      birds.forEach(b => { b.ang += b.sp * dt; const s = Math.sign(b.sp), w = b.it.obj; w.position.set(b.cx + Math.cos(b.ang) * b.r, b.h + Math.sin(b.ang * 3) * 1.5, b.cz + Math.sin(b.ang) * b.r); w.rotation.y = Math.atan2(-Math.sin(b.ang) * s, Math.cos(b.ang) * s); b.it.upd(dt); });
      flam.forEach(f => {
        f.ang += f.sp * dt; const s = Math.sign(f.sp), w = f.it.obj;
        w.position.set(f.cx + Math.cos(f.ang) * f.r, f.h + (f.mode === 'glide' ? Math.sin(f.ang * 3) * 0.8 : Math.sin(t * 1.3 + f.r) * 0.03), f.cz + Math.sin(f.ang) * f.r);
        w.rotation.y = Math.atan2(-Math.sin(f.ang) * s, Math.cos(f.ang) * s); f.it.ts(f.mode === 'glide' ? 0.8 : 0.22); f.it.upd(dt);
      });
      horses.forEach(h => {
        const p = h.it.obj.position; h.timer -= dt; let sp = 0, ts = 0.2;
        if (h.st === 'graze') { if (h.timer <= 0) { const a = rr(0, 6.28), r = rr(5, 20); h.tx = h.home.x + Math.cos(a) * r; h.tz = h.home.z + Math.sin(a) * r; h.st = Math.random() < 0.35 ? 'trot' : 'walk'; h.timer = 20; } }
        else { sp = h.st === 'trot' ? 3.4 : 1.4; ts = h.st === 'trot' ? 0.85 : 0.45; h.tyaw = Math.atan2(h.tx - p.x, h.tz - p.z); if (Math.hypot(h.tx - p.x, h.tz - p.z) < 1.2 || h.timer <= 0) { h.st = 'graze'; h.timer = rr(4, 9); } }
        h.yaw += angD(h.tyaw, h.yaw) * Math.min(1, dt * 2); if (sp > 0) { p.x += Math.sin(h.yaw) * sp * dt; p.z += Math.cos(h.yaw) * sp * dt; world.resolve(p, 0.8); } p.y = world.groundY(p.x, p.z);
        h.it.obj.rotation.y = h.yaw; h.it.ts(ts); h.it.upd(dt);
      });
      deer.forEach(d => d.update(dt, t, pp, run, fired, world));
      herds.forEach(h => h.forEach(d => { if (d.fled) h.forEach(o => { if (o !== d && o.st !== 'flee') o.scare(d.fx, d.fz); }); }));
      peas.forEach(p => p.update(dt, t, pp, world)); fMat.emissiveIntensity = 0.35 + 0.25 * Math.sin(t * 1.7);
      for (let i = 0; i < NB; i++) {
        const f = bf[i], a = t * f.sp + f.ph, p = bpos(f, a), q = bpos(f, a + 0.05), ang = 0.25 + 0.95 * Math.abs(Math.sin(t * f.fl + f.ph));
        BD.position.set(p[0], p[1] + world.groundY(p[0], p[2]), p[2]); BD.rotation.order = 'YXZ'; BD.rotation.set(0, Math.atan2(q[0] - p[0], q[2] - p[2]), 0); BD.updateMatrix(); bodyI.setMatrixAt(i, BD.matrix);
        BD.rotation.z = ang; BD.updateMatrix(); wl.setMatrixAt(i, BD.matrix); BD.rotation.z = -ang; BD.updateMatrix(); wr.setMatrixAt(i, BD.matrix);
      }
      wl.instanceMatrix.needsUpdate = wr.instanceMatrix.needsUpdate = bodyI.instanceMatrix.needsUpdate = true;
    }
  };
}
