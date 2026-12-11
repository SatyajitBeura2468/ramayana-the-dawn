// Characters: Rama (rigged Xbot + accessories), asura types (Soldier rig, tinted), resist matrix.
import * as THREE from 'three';
import { A, cloneModel } from './assets.js';

// Index order of damage: [normal, agni, varuna, vayu, naga, brahma]
// README-stated values used where given; unstated cells are tuned guesses.
export const RES = {
  rakshasa:    [1, 1, 1, 1, 1, 1],
  danava:      [0.4, 1, 1, 1, 1, 1],
  mayavi:      [1, 1, 1, 1.4, 1, 1],
  agnidaitya:  [1, 0, 2, 1, 1, 1],
  maricha:     [1, 1, 1, 1.5, 1.2, 1],
  tataka:      [1, 1, 1, 1, 0, 1],
  kumbhakarna: [0.5, 0.4, 0.5, 0.2, 0.8, 0.7],
  meghnad:     [0.5, 0.4, 0.5, 0.3, 0.6, 0.8]
};

export const ENEMY_TYPES = {
  rakshasa:    { name: 'Rakshasa',    hp: 45,   shield: 0,  spd: 4.2, dmg: 8,  r: 0.6, scale: 1.0,  tint: 0x8a3a2a },
  danava:      { name: 'Danava',      hp: 130,  shield: 60, spd: 3.0, dmg: 14, r: 0.8, scale: 1.25, tint: 0x55555f },
  mayavi:      { name: 'Mayavi',      hp: 80,   shield: 0,  spd: 3.2, dmg: 10, r: 0.6, scale: 1.0,  tint: 0x7a4ab0, emis: 0x5a2a90, alpha: 0.78, ranged: true },
  agnidaitya:  { name: 'Agnidaitya',  hp: 130,  shield: 0,  spd: 3.6, dmg: 12, r: 0.7, scale: 1.1,  tint: 0xd2531a, emis: 0x9a3000 },
  maricha:     { name: 'Maricha',     hp: 55,   shield: 0,  spd: 6.5, dmg: 7,  r: 0.55, scale: 0.9, tint: 0xc9a227 },
  tataka:      { name: 'Tataka',      hp: 110,  shield: 0,  spd: 3.4, dmg: 13, r: 0.7, scale: 1.15, tint: 0x3a7a4a, regen: 6 },
  kumbhakarna: { name: 'Kumbhakarna', hp: 650,  shield: 0,  spd: 1.6, dmg: 35, r: 1.6, scale: 2.4,  tint: 0x6a5240 },
  meghnad:     { name: 'Meghnad',     hp: 1000, shield: 0,  spd: 3.0, dmg: 22, r: 1.1, scale: 1.7,  tint: 0x2a2060, emis: 0x201060, ranged: true, boss: true }
};

// Animation wrapper (mixer for rigged models, procedural limb swing for primitives)
class Anim {
  constructor(model, clips, prim) {
    this.mixer = null; this.act = {}; this.cur = null; this.prim = prim;
    if (clips && clips.length) {
      this.mixer = new THREE.AnimationMixer(model);
      clips.forEach(c => { this.act[c.name.toLowerCase()] = this.mixer.clipAction(c); });
    }
  }
  play(n, fade = 0.2, ts = 1) {
    const a = this.act[n];
    if (!a) return;
    if (this.cur !== a) {
      if (this.cur) this.cur.fadeOut(fade);
      a.reset().setEffectiveWeight(1).fadeIn(fade).play();
      this.cur = a;
    }
    a.setEffectiveTimeScale(ts);
  }
  update(dt, speed = 0) {
    if (this.mixer) this.mixer.update(dt);
    else if (this.prim) {
      const l = this.prim.userData.limbs, s = Math.sin(performance.now() * 0.012) * Math.min(speed, 8) * 0.12;
      l[0].rotation.x = s; l[1].rotation.x = -s;
    }
  }
}

function primitive(col) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.8, 8), m); torso.position.y = 1.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), m); head.position.y = 1.75;
  const lg = new THREE.CylinderGeometry(0.12, 0.1, 0.85, 6);
  const l1 = new THREE.Mesh(lg, m); l1.position.set(-0.15, 0.42, 0);
  const l2 = new THREE.Mesh(lg, m); l2.position.set(0.15, 0.42, 0);
  [torso, head, l1, l2].forEach(o => { o.castShadow = true; g.add(o); });
  g.userData.limbs = [l1, l2];
  return g;
}

function makeBow() {
  const bow = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: A.tex.oak || null, color: 0xb08050, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd24a, metalness: 0.85, roughness: 0.35 });
  const pivot = new THREE.Group(); pivot.rotation.y = Math.PI / 2;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.03, 8, 20, Math.PI), wood); arc.rotation.z = Math.PI / 2;
  pivot.add(arc); bow.add(pivot);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), gold); grip.position.z = 0.6; bow.add(grip);
  [-0.6, 0.6].forEach(y => { const t = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), gold); t.position.set(0, y, 0); bow.add(t); });
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.6, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.6, 0)]);
  const string = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xf0e0c0 }));
  bow.add(string);
  bow.userData.setDraw = d => { const p = geo.attributes.position; p.setZ(1, -d * 0.4); p.needsUpdate = true; };
  return bow;
}

export function createRama() {
  const root = new THREE.Group();
  const m = cloneModel('xbot');
  let model, anim;
  const skin = 0x4f6f9f;
  if (m) {
    model = m.obj;
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; const mat = o.material.clone(); mat.color.setHex(skin); mat.roughness = 0.55; mat.metalness = 0.05; o.material = mat; } });
    anim = new Anim(model, m.anims, null);
  } else { model = primitive(skin); anim = new Anim(model, null, model); }
  root.add(model);

  const saff = new THREE.MeshStandardMaterial({ color: 0xff9a2e, map: A.tex.linen || null, normalMap: A.tex.linenN || null, roughness: 0.9, side: THREE.DoubleSide });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd24a, map: A.tex.metal || null, metalness: 0.85, roughness: 0.35 });
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.x = rx; o.rotation.z = rz; o.castShadow = true; root.add(o); return o; };
  add(new THREE.CylinderGeometry(0.34, 0.42, 0.55, 14, 1, true), saff, 0, 0.85, 0);                    // dhoti
  add(new THREE.TorusGeometry(0.3, 0.05, 6, 16), saff, 0, 1.05, 0, Math.PI / 2);                        // waistcloth
  add(new THREE.CylinderGeometry(0.27, 0.23, 0.42, 14), gold, 0, 1.38, 0);                             // kavacha
  add(new THREE.TorusGeometry(0.09, 0.03, 6, 12), gold, -0.3, 1.4, 0, Math.PI / 2);                      // armbands
  add(new THREE.TorusGeometry(0.09, 0.03, 6, 12), gold, 0.3, 1.4, 0, Math.PI / 2);
  add(new THREE.TorusGeometry(0.13, 0.025, 6, 16), gold, 0, 1.78, 0, Math.PI / 2);                       // crown-band
  add(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: 0x15100c }), 0, 1.95, -0.02); // jata
  add(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0xd01818 }), 0, 1.74, 0.115);  // tilak
  const quiver = add(new THREE.CylinderGeometry(0.09, 0.08, 0.6, 8), new THREE.MeshStandardMaterial({ map: A.tex.oak || null, roughness: 1 }), 0.1, 1.3, -0.26, 0, 0.25);
  for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.025, 0.1, 5), gold, 0.1 + 0.07 * Math.sin(0.25) + (i - 1.5) * 0.03, 1.66, -0.26);
  const bow = makeBow(); bow.position.set(-0.35, 1.25, 0.4); root.add(bow);

  return {
    group: root, model, anim, bow,
    setMotion(speed, dir = 1) {
      const run = speed > 7.5;
      if (speed > 0.3) anim.play(run ? 'run' : 'walk', 0.2, dir * Math.max(0.6, speed / (run ? 9 : 5)));
      else anim.play('idle', 0.25, 1);
    },
    setDraw(d) { bow.userData.setDraw(d); bow.position.y = 1.25 + d * 0.1; },
    update(dt, speed) { anim.update(dt, speed); }
  };
}

export function createEnemy(type, mods = {}) {
  const def = ENEMY_TYPES[type], g = new THREE.Group();
  const m = cloneModel('soldier');
  let model, anim; const mats = [];
  const prep = mat => {
    const x = mat.clone(); x.color.setHex(def.tint);
    if (x.emissive) { x.emissive.setHex(def.emis || 0x000000); }
    if (def.alpha) { x.transparent = true; x.opacity = def.alpha; }
    mats.push(x); return x;
  };
  if (m) {
    model = m.obj;
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = prep(o.material); } });
    anim = new Anim(model, m.anims, null);
  } else {
    model = primitive(def.tint);
    model.traverse(o => { if (o.isMesh) o.material = prep(o.material); });
    anim = new Anim(model, null, model);
  }
  g.add(model);
  const ivory = new THREE.MeshStandardMaterial({ color: 0xf0e6c8, roughness: 0.6 });
  const eye = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  [-1, 1].forEach(s => {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 6), ivory); h.position.set(s * 0.12, 1.92, 0.02); h.rotation.z = -s * 0.5; g.add(h);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eye); e.position.set(s * 0.06, 1.72, 0.12); g.add(e);
  });
  g.scale.setScalar(def.scale);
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
