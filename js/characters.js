// Characters (Phase 3): upgraded Rama, Sages, differentiated Asuras, Subahu boss, Golden Illusion Beast, False Sage, wildlife.
// Skins use TRIPLANAR mapping (no reliance on the Soldier rig's UV layout) and every model uses an explicit, measured world scale.
import * as THREE from 'three';
import { A, TEX_DEFS, MODEL_DEFS, cloneModel } from './assets.js';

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
//  CesiumMan.glb: ~1.5 tall natively            -> 1.2     = 1.8 tall
export const SIZE = { fox: 0.0155, horse: 0.0085, parrot: 0.016, stork: 0.014, cesium: 1.2 };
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
  return bow;
}

// ---------- RAMA ----------
export function createRama() {
  const root = new THREE.Group(), m = cloneModel('xbot');
  let model, anim; const skin = 0x4f6f9f;
  if (m) {
    model = m.obj;
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; const mat = o.material.clone(); mat.color.setHex(skin); mat.roughness = 0.5; mat.metalness = 0.05; mat.emissive && mat.emissive.setHex(0x0a1a30); o.material = mat; } });
    anim = new Anim(model, m.anims, null);
  } else { model = primitive(skin); anim = new Anim(model, null, model); }
  root.add(model);
  const saff = M({ color: 0xff9a2e, map: rp('linen', 3, 3), normalMap: rp('linenN', 3, 3), roughness: 0.9, side: THREE.DoubleSide });
  const gold = M({ color: 0xffd24a, map: A.tex.metal || null, roughnessMap: A.tex.metalR || null, metalness: 0.85, roughness: 0.35 });
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const o = mesh(geo, mat, x, y, z); o.rotation.x = rx; o.rotation.z = rz; root.add(o); return o; };
  add(new THREE.CylinderGeometry(0.34, 0.44, 0.6, 16, 1, true), saff, 0, 0.84, 0);                // dhoti
  add(new THREE.TorusGeometry(0.3, 0.06, 6, 16), saff, 0, 1.06, 0, Math.PI / 2);                    // waistcloth
  add(new THREE.TorusGeometry(0.28, 0.035, 6, 16), saff, 0, 1.45, 0, 1.2, 0.5);                      // uttariya sash
  add(new THREE.CylinderGeometry(0.27, 0.23, 0.42, 14), gold, 0, 1.38, 0);                          // kavacha
  add(new THREE.TorusGeometry(0.09, 0.03, 6, 12), gold, -0.3, 1.4, 0, Math.PI / 2);                  // armbands
  add(new THREE.TorusGeometry(0.09, 0.03, 6, 12), gold, 0.3, 1.4, 0, Math.PI / 2);
  add(new THREE.TorusGeometry(0.13, 0.025, 6, 16), gold, 0, 1.78, 0, Math.PI / 2);                   // crown-band
  [-1, 1].forEach(s => add(new THREE.SphereGeometry(0.03, 6, 6), gold, s * 0.14, 1.68, 0));          // kundala
  add(new THREE.SphereGeometry(0.12, 10, 8), M({ color: 0x15100c, roughness: 0.9 }), 0, 1.95, -0.02);  // jata
  add(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0xd01818 }), 0, 1.74, 0.115); // tilak
  add(new THREE.CylinderGeometry(0.09, 0.08, 0.6, 8), M({ map: A.tex.oak || null, roughness: 1 }), 0.1, 1.3, -0.26, 0, 0.25);
  const fl = M({ color: 0xffd24a, metalness: 0.7, roughness: 0.4 });
  for (let i = 0; i < 4; i++) { add(new THREE.ConeGeometry(0.025, 0.12, 5), fl, 0.1 + 0.07 * Math.sin(0.25) + (i - 1.5) * 0.03, 1.66, -0.26); }
  const bow = makeBow(); bow.position.set(-0.35, 1.25, 0.4); root.add(bow);
  return {
    group: root, model, anim, bow,
    setMotion(speed, dir = 1) { const run = speed > 7.5; if (speed > 0.3) anim.play(run ? 'run' : 'walk', 0.2, dir * Math.max(0.6, speed / (run ? 9 : 5))); else anim.play('idle', 0.25, 1); },
    setDraw(d) { bow.userData.setDraw(d); bow.position.y = 1.25 + d * 0.1; },
    update(dt, speed) { anim.update(dt, speed); }
  };
}

// ---------- SAGES ----------
export function createSage(o = {}) {
  const root = new THREE.Group(), m = cloneModel('xbot');
  const skin = o.skin || 0xb58a62;
  let model, anim;
  if (m) { model = m.obj; model.traverse(x => { if (x.isMesh) { x.castShadow = true; x.frustumCulled = false; const mat = x.material.clone(); mat.color.setHex(skin); mat.roughness = 0.7; x.material = mat; } }); anim = new Anim(model, m.anims, null); }
  else { model = primitive(skin); anim = new Anim(model, null, model); }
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
    update(dt, t) { anim.update(dt, 0); robe.scale.y = 1 + 0.015 * Math.sin(t * 1.6 + root.position.x); root.rotation.z = Math.sin(t * 0.8 + root.position.z) * 0.012; }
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
  g.add(model);

  const slate = M({ map: rp('slate', 2, 2), color: type === 'subahu' ? 0x2a2a34 : 0x6a6a76, roughness: 0.4, metalness: 0.5 });
  const ironMat = M({ color: 0x3a3a40, roughness: 0.4, metalness: 0.7 }), wood = M({ map: A.tex.oak || null, color: 0x6a4a2a, roughness: 1 });
  const add = o => { o.castShadow = true; g.add(o); return o; };

  if (def.armor) {                     // castle_wall_slates armor
    [-1, 1].forEach(s => { const p = mesh(new THREE.SphereGeometry(0.24, 10, 8), slate, s * 0.38, 1.55, 0); p.scale.y = 0.7; add(p); });
    add(mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.45, 10), slate, 0, 1.36, 0)); add(mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 14), slate, 0, 1.08, 0)).rotation.x = Math.PI / 2;
  }
  if (def.horn) {                      // curved horns
    const hc = { ivory: 0xf0e6c8, gold: 0xffb030, ember: 0xff6a20 }[def.horn], em = def.horn === 'ivory' ? 0 : hc;
    const hm = M({ color: hc, emissive: em, emissiveIntensity: 0.7, roughness: 0.5 });
    [-1, 1].forEach(s => { const h = mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 10, Math.PI * 0.8), hm, s * 0.1, 1.86, 0); h.scale.x = s; h.rotation.z = -0.3; add(h); });
  }
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  [-1, 1].forEach(s => { add(mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeM, s * 0.06, 1.72, 0.12)); });
  const eg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff2010, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5, map: A.glow || null })); eg.scale.setScalar(0.25); eg.position.set(0, 1.72, 0.14); g.add(eg);

  const addMace = (len, hr, flame) => {
    const w = new THREE.Group();
    w.add(mesh(new THREE.CylinderGeometry(0.04 * len, 0.05 * len, len, 6), wood, 0, len / 2, 0));
    w.add(mesh(new THREE.SphereGeometry(hr, 10, 8), ironMat, 0, len, 0));
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, sp = mesh(new THREE.ConeGeometry(hr * 0.2, hr * 0.6, 5), ironMat, Math.cos(a) * hr, len, Math.sin(a) * hr); sp.rotation.z = -Math.cos(a) * 1.4; sp.rotation.x = Math.sin(a) * 1.4; w.add(sp); }
    if (flame) for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(hr * (1 - i * 0.25), hr * 2.2, 8), new THREE.MeshBasicMaterial({ color: [0xff3a10, 0xff8a20, 0xffe060][i], transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); f.position.y = len + hr * 1.3; w.add(f); fx.push((dt, t) => { f.scale.set(1 + Math.sin(t * 11 + i) * 0.1, 1 + Math.sin(t * 15 + i * 2) * 0.2, 1); }); }
    w.position.set(0.55, 0.95, 0.4); w.rotation.x = 1.1; g.add(w);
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
    add(mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 16), cr, 0, 1.96, 0)).rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; add(mesh(new THREE.ConeGeometry(0.03, 0.2 + (i % 2) * 0.1, 5), cr, Math.cos(a) * 0.14, 2.06, Math.sin(a) * 0.14)); }
  }
  if (def.rings) {                     // floating dark-energy rings
    [[1.0, 0.5, 0x4a0a3a], [1.3, 1.0, 0xb01830], [1.6, 1.5, 0x2a0a5a]].forEach(([r, y, c], i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 6, 36), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.position.y = y; g.add(ring); fx.push((dt, t) => { ring.rotation.x = Math.PI / 2 + Math.sin(t * 0.8 + i) * 0.4; ring.rotation.y = t * (0.6 + i * 0.3); ring.position.y = y + Math.sin(t * 1.5 + i) * 0.1; });
    });
  }
  g.scale.setScalar(def.scale);

  const base = anim.update.bind(anim); let tt = 0;
  anim.update = (dt, s) => { base(dt, s); tt += dt; for (let i = 0; i < fx.length; i++) fx[i](dt, tt); };

  const bm = c => new THREE.SpriteMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.85 });
  const barBack = new THREE.Sprite(bm(0x220806)), barFront = new THREE.Sprite(bm(def.boss ? 0xffc030 : 0xe03020));
  barBack.renderOrder = barFront.renderOrder = 10;
  const hp = def.hp * (mods.hp || 1);
  return {
    type, def, group: g, anim, mats, baseEm: def.emis || 0, hp, maxHp: hp, shield: def.shield, r: def.r * Math.max(1, def.scale * 0.8),
    h: 1.9 * def.scale, speed: def.spd * (mods.spd || 1), dmg: def.dmg * (mods.dmg || 1),
    status: { burn: 0, slow: 0, poison: 0, stun: 0 }, atk: 0.5, cd: 1 + Math.random() * 2, kb: { x: 0, z: 0 },
    dead: false, deathT: 0, flash: 0, barBack, barFront
  };
}

// ---------- GOLDEN ILLUSION BEAST (Fox.glb, explicit scale 0.0155 => 2.4 long x 1.2 tall) ----------
export function createGoldenBeast(scene) {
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
      const p = g.position;
      if (run && Math.hypot(p.x - last.x, p.z - last.z) > 1.8) { last.copy(p); const f = prints[pi++ % prints.length]; f.position.set(p.x + side * 0.4, 0.08, p.z); side = -side; f.userData.life = 8; }
      prints.forEach(f => { if (f.userData.life > 0) { f.userData.life -= dt; f.material.opacity = Math.min(0.7, f.userData.life / 3); if (crimson) f.material.color.setHex(0xff3020); } else f.material.opacity = 0; });
      if (run) for (let k = 0; k < 2; k++) { const i = cur++ % N; pa[i * 3] = p.x + (Math.random() - 0.5) * 0.6; pa[i * 3 + 1] = 0.4 + Math.random() * 1.2; pa[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.6; pv[i * 3 + 1] = 0.5 + Math.random(); pl[i] = 1; }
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

// ---------- WILDLIFE (explicit scales: parrot 0.016, stork 0.014, horse 0.0085) ----------
export function createWildlife(scene) {
  const birds = [], horses = [];
  for (let i = 0; i < 5; i++) {
    const key = i % 2 ? 'parrot' : 'stork', m = cloneModel(key); if (!m) continue;
    const w = scaled(m.obj, SIZE[key]), a = new Anim(m.obj, m.anims, null); a.playAny(1);
    const c = [[0, -10], [110, -20], [-20, -60], [60, -90], [-100, -40]][i];
    const b = { w, a, cx: c[0], cz: c[1], r: 14 + i * 7, h: 14 + i * 3, sp: (0.18 + i * 0.03) * (i % 2 ? 1 : -1), ang: i * 1.3 };
    scene.add(w); birds.push(b);
  }
  for (const [x, z] of [[130, -32], [124, -37]]) {
    const m = cloneModel('horse'); if (!m) continue;
    const w = scaled(m.obj, SIZE.horse), a = new Anim(m.obj, m.anims, null); a.playAny(0.05);
    w.position.set(x, 0, z); w.rotation.y = Math.random() * 6; w.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(w); horses.push({ w, a });
  }
  return {
    silent: false,
    setSilent(v) { this.silent = v; birds.forEach(b => { b.w.visible = !v; }); },
    update(dt) {
      birds.forEach(b => { b.ang += b.sp * dt; const s = Math.sign(b.sp); b.w.position.set(b.cx + Math.cos(b.ang) * b.r, b.h + Math.sin(b.ang * 3) * 1.5, b.cz + Math.sin(b.ang) * b.r); b.w.rotation.y = Math.atan2(-Math.sin(b.ang) * s, Math.cos(b.ang) * s); b.a.update(dt, 0); });
      horses.forEach(h => h.a.update(dt, 0));
    }
  };
}
