// Phase 4.2 lush layer: wind-swayed grass tiles that follow the camera, flowers, butterflies, golden motes, vivid grade.
import * as THREE from 'three';
import { Juice } from './juice.js';

const S = 14, R = 2, BLADES = 1300, BLOOMS = 45;
const time = { value: 0 }, o = new THREE.Object3D(), col = new THREE.Color(), dir = new THREE.Vector3();
const FLOWER = [0xff3d7f, 0xffc61a, 0xff6a1a, 0xb45cff, 0xffffff, 0xff2a2a];
let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function wind(mat) {
  mat.onBeforeCompile = s => {
    s.uniforms.uT = time;
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = uT * 1.8 + instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
      transformed.x += (sin(ph) * 0.2 + sin(ph * 2.7) * 0.06) * position.y * position.y;
      transformed.z += cos(ph * 0.8) * 0.1 * position.y * position.y;`);
  };
  return mat;
}

function bladeGeo() {
  const g = new THREE.BufferGeometry(), p = [-0.045, 0, 0, 0.045, 0, 0, -0.03, 0.4, 0.03, 0.03, 0.4, 0.03, 0, 0.8, 0.12];
  const c = [], n = [], tone = [0.35, 0.35, 0.8, 0.8, 1.3], idx = [0, 1, 2, 1, 3, 2, 2, 3, 4];
  for (let i = 0; i < 5; i++) { c.push(tone[i], tone[i], tone[i] * 0.8); n.push(0, 1, 0); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setIndex(idx.concat(idx.slice().reverse()));
  return g;
}

function build(j) {
  const { scene, camera, world } = j;
  const style = document.createElement('style'); style.textContent = '#game canvas{filter:saturate(1.22) contrast(1.06)}'; document.head.appendChild(style);
  const blade = bladeGeo(), grassMat = wind(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const head = new THREE.CircleGeometry(0.075, 6).rotateX(-Math.PI / 2).translate(0, 0.45, 0);
  const bloomMat = wind(new THREE.MeshLambertMaterial({ emissive: 0x221108 }));
  const make = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; scene.add(m); return m; };
  const tiles = [];
  for (let i = 0; i < (2 * R + 1) ** 2; i++) tiles.push({ key: '', g: make(blade, grassMat, BLADES), f: make(head, bloomMat, BLOOMS) });

  function fill(t, tx, tz) {
    seed = (Math.abs(tx * 73856093 ^ tz * 19349663) % 2147483646) + 1;
    for (const [mesh, n, flower] of [[t.g, BLADES, false], [t.f, BLOOMS, true]]) {
      for (let i = 0; i < n; i++) {
        const x = (tx + rnd()) * S, z = (tz + rnd()) * S, wet = world.inWater && world.inWater(x, z);
        const s = wet ? 0 : flower ? 0.6 + rnd() * 0.8 : 0.45 + rnd() * 0.75;
        o.position.set(x, world.groundY(x, z), z); o.rotation.y = rnd() * 6.283; o.scale.setScalar(s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
        if (flower) col.setHex(FLOWER[(rnd() * FLOWER.length) | 0]);
        else col.setHSL(0.21 + 0.1 * (0.5 + 0.5 * Math.sin(x * 0.11) * Math.cos(z * 0.13)), 0.65, 0.3 + rnd() * 0.12);
        mesh.setColorAt(i, col);
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    }
  }

  const wing = new THREE.BufferGeometry().setFromPoints([[0, 0, 0.06], [0.2, 0, 0.14], [0.14, 0, -0.1], [0, 0, 0.06], [-0.14, 0, -0.1], [-0.2, 0, 0.14]].map(v => new THREE.Vector3(...v)));
  const flies = make(wing, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 36);
  for (let i = 0; i < 36; i++) flies.setColorAt(i, col.setHex(FLOWER[i % FLOWER.length]));

  const N = 450, mp = new Float32Array(N * 3), mg = new THREE.BufferGeometry();
  for (let i = 0; i < N * 3; i++) mp[i] = Math.random() * 40;
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xffd36a, size: 0.09, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  motes.frustumCulled = false; scene.add(motes);
  const wrap = (v, c) => c + ((((v - c + 20) % 40) + 40) % 40) - 20;
  let first = true;

  return dt => {
    time.value += dt; const T = time.value;
    camera.getWorldDirection(dir);
    const cx = camera.position.x + dir.x * 14, cz = camera.position.z + dir.z * 14, ix = Math.floor(cx / S), iz = Math.floor(cz / S);
    let budget = first ? 99 : 2; first = false;
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
      const tx = ix + a, tz = iz + b, w = 2 * R + 1, t = tiles[(((tx % w) + w) % w) * w + (((tz % w) + w) % w)], key = tx + ',' + tz;
      if (t.key !== key && budget > 0) { budget--; t.key = key; fill(t, tx, tz); }
    }
    for (let i = 0; i < 36; i++) {
      const x = wrap(i * 17.3 + Math.sin(T * 0.4 + i) * 3, cx), z = wrap(i * 29.7 + Math.cos(T * 0.33 + i * 2) * 3, cz);
      o.position.set(x, world.groundY(x, z) + 0.9 + Math.sin(T * 1.7 + i) * 0.4, z); o.rotation.y = Math.sin(T * 0.4 + i) * 3; o.scale.set(0.25 + Math.abs(Math.sin(T * 11 + i)), 1, 1); o.updateMatrix(); flies.setMatrixAt(i, o.matrix);
    }
    flies.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < N; i++) {
      const k = i * 3; mp[k] = wrap(mp[k] + Math.sin(T * 0.5 + i) * dt * 0.4, cx); mp[k + 2] = wrap(mp[k + 2] + dt * 0.35, cz);
      mp[k + 1] = camera.position.y - 3 + ((i * 0.37 + T * 0.25) % 6);
    }
    mg.attributes.position.needsUpdate = true;
  };
}

const base = Juice.prototype.update;
Juice.prototype.update = function (dt) {
  base.call(this, dt);
  (this.vis || (this.vis = build(this)))(dt);
};
