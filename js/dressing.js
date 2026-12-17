// Phase 3.5 dressing: diya lanterns (instanced bowls + additive glow points), path milestones, cobblestone aprons/slabs.
// Phase 3.7b: lantern posts, marigold garland arches and weathered shrine ruins along the pilgrimage paths.
import * as THREE from 'three';
import { pbr, Pts, merge, paint } from './gfx.js';

export function makeDiyas(scene, W, list) {
  const n = list.length, D = new THREE.Object3D();
  const bowl = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.11, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0xb5532a, roughness: 0.9 }), n);
  const flame = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 6, 5).scale(1, 1.7, 1), new THREE.MeshBasicMaterial({ color: 0xffd060 }), n);
  const G = new Pts(scene, n, { additive: true });
  list.forEach((p, i) => {
    const gy = W.groundY(p.x, p.z);   // Phase 3.6a: diyas sit on the rolling path edge
    D.position.set(p.x, gy + 0.06, p.z); D.updateMatrix(); bowl.setMatrixAt(i, D.matrix);
    D.position.y = gy + 0.2; D.updateMatrix(); flame.setMatrixAt(i, D.matrix);
    G.pos[i * 3] = p.x; G.pos[i * 3 + 1] = gy + 0.34; G.pos[i * 3 + 2] = p.z; G.col[i * 3] = 1; G.col[i * 3 + 1] = 0.72; G.col[i * 3 + 2] = 0.28; G.size[i] = 0.9;
  });
  scene.add(bowl, flame);
  W.flick.push(t => { for (let i = 0; i < n; i++) G.alpha[i] = 0.42 + 0.18 * Math.sin(t * 11 + i * 1.7) + 0.08 * Math.sin(t * 23 + i * 3.1); G.flush(); });
}

// X: { rng, paths (array of point arrays), ZONES, water }
export function buildDressing(scene, W, X) {
  const { rng, paths, ZONES, water } = X, D = new THREE.Object3D(), dl = [], ms = [];
  paths.forEach(pts => {
    let acc = 0, nd = 16, nm = 44, side = 1;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      while (acc + L >= nd) { const t = (nd - acc) / L; dl.push({ x: a.x + dx * t + nx * 2.9 * side, z: a.z + dz * t + nz * 2.9 * side }); side = -side; nd += 22; }
      while (acc + L >= nm) { const t = (nm - acc) / L; ms.push({ x: a.x + dx * t - nx * 3.4, z: a.z + dz * t - nz * 3.4, ry: Math.atan2(dx, dz) }); nm += 55; }
      acc += L;
    }
  });
  if (dl.length) makeDiyas(scene, W, dl);
  const stone = pbr('sandstone', 1, 1, { color: 0xcfc0a0 });
  ms.forEach(m => {
    const g = new THREE.Group(); g.position.set(m.x, W.groundY(m.x, m.z) - 0.05, m.z); g.rotation.y = m.ry;
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.0, 0.38), stone), b = new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.3, 0.28, 4).rotateY(Math.PI / 4), stone);
    a.position.y = 0.5; b.position.y = 1.14; a.castShadow = b.castShadow = true; g.add(a, b); scene.add(g); W.obstacles.push({ x: m.x, z: m.z, r: 0.4 });
  });
  // cobblestone apron at the Ashram entrance + scattered flagstones around entrance and Glade ruins
  const cob = pbr('cobble', 4, 5, { color: 0xd0c8b8, polygonOffset: true, polygonOffsetFactor: -2 });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 12).rotateX(-Math.PI / 2), cob); apron.position.set(0, W.groundY(0, 11) + 0.055, 11); apron.receiveShadow = true; scene.add(apron);
  const NSL = 110, slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.08, 0.95), pbr('cobble', 1, 1, { color: 0xc8c0b0 }), NSL); slabs.receiveShadow = true;
  let n = 0; const [gx, gz] = ZONES.glade;
  const put = (x, z) => { D.position.set(x, W.groundY(x, z) + 0.07, z); D.rotation.set((rng() - 0.5) * 0.04, rng() * 3.14, (rng() - 0.5) * 0.04); D.scale.setScalar(0.8 + rng() * 0.4); D.updateMatrix(); slabs.setMatrixAt(n++, D.matrix); };
  for (let i = 0; i < 12; i++) put((rng() - 0.5) * 1.6, 3.5 - i * 0.9);                                         // stepping stones into the Ashram
  for (let i = 0; i < 34; i++) put((rng() < 0.5 ? -1 : 1) * (5.4 + rng() * 4.5), 3 + rng() * 18);               // around the apron
  let tries = 0;
  while (n < NSL && tries++ < 3000) {
    const a = rng() * 6.28, r = 16 + rng() * 17, x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r; let wet = false;
    for (const b of water) if (Math.hypot(x - b.x, z - b.z) < b.r * 1.45 + 1) wet = true;
    if (!wet) put(x, z);
  }
  slabs.count = n; scene.add(slabs);

  // ---- Phase 3.7b: pilgrimage landmarks along the golden paths: lantern posts, marigold garland arches, weathered shrine ruins ----
  const lanterns = [], arches = [], ruins = [];
  paths.forEach(pts => {
    let acc = 0, nl = 18, na = 40, nrr = 50, sd = 1;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, ry = Math.atan2(dx, dz);
      while (acc + L >= nl) { const t = (nl - acc) / L; lanterns.push({ x: a.x + dx * t + nx * 3.9 * sd, z: a.z + dz * t + nz * 3.9 * sd, ry: sd > 0 ? ry : ry + Math.PI }); sd = -sd; nl += 26; }
      while (acc + L >= na) { const t = (na - acc) / L; arches.push({ x: a.x + dx * t, z: a.z + dz * t, ry }); na += 46; }
      while (acc + L >= nrr) { const t = (nrr - acc) / L; ruins.push({ x: a.x + dx * t + nx * 8.5 * sd, z: a.z + dz * t + nz * 8.5 * sd, ry: rng() * 6.28 }); nrr += 56; }
      acc += L;
    }
  });
  const wood = [0.32, 0.2, 0.1], orange = [1, 0.56, 0.08], yellow = [1, 0.8, 0.12];
  if (lanterns.length) {
    const post = merge([paint(new THREE.CylinderGeometry(0.05, 0.07, 2.5, 6).translate(0, 1.25, 0), () => wood), paint(new THREE.BoxGeometry(0.5, 0.05, 0.05).translate(0.22, 2.46, 0), () => wood), paint(new THREE.ConeGeometry(0.2, 0.18, 4).rotateY(Math.PI / 4).translate(0.45, 2.52, 0), () => wood)]);
    const pm = new THREE.InstancedMesh(post, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), lanterns.length), lm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.28, 0.2).translate(0.45, 2.26, 0), new THREE.MeshBasicMaterial({ color: 0xffc860 }), lanterns.length);
    pm.castShadow = true; lanterns.forEach((l, i) => { D.position.set(l.x, W.groundY(l.x, l.z), l.z); D.rotation.set(0, l.ry, 0); D.scale.setScalar(1); D.updateMatrix(); pm.setMatrixAt(i, D.matrix); lm.setMatrixAt(i, D.matrix); W.obstacles.push({ x: l.x, z: l.z, r: 0.25 }); });
    scene.add(pm, lm);
  }
  if (arches.length) {
    const parts = [paint(new THREE.CylinderGeometry(0.07, 0.09, 3.3, 6).translate(-2.6, 1.65, 0), () => wood), paint(new THREE.CylinderGeometry(0.07, 0.09, 3.3, 6).translate(2.6, 1.65, 0), () => wood), paint(new THREE.TorusGeometry(2.6, 0.05, 5, 22, Math.PI).translate(0, 3.2, 0), () => wood)];
    for (let i = 0; i <= 22; i++) { const a = i / 22 * Math.PI, c = i % 2 ? orange : yellow; parts.push(paint(new THREE.SphereGeometry(0.1, 6, 4).translate(Math.cos(a) * 2.6, 3.2 + Math.sin(a) * 2.6, 0.02), () => c)); if (i % 4 === 2) parts.push(paint(new THREE.ConeGeometry(0.06, 0.5, 4).rotateX(Math.PI).translate(Math.cos(a) * 2.6, 3.2 + Math.sin(a) * 2.6 - 0.32, 0.02), () => orange)); }
    const am = new THREE.InstancedMesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0x2a1400 }), arches.length); am.castShadow = true;
    arches.forEach((a, i) => { D.position.set(a.x, W.groundY(a.x, a.z), a.z); D.rotation.set(0, a.ry, 0); D.updateMatrix(); am.setMatrixAt(i, D.matrix); const c = Math.cos(a.ry) * 2.6, s = Math.sin(a.ry) * 2.6; W.obstacles.push({ x: a.x + c, z: a.z - s, r: 0.3 }, { x: a.x - c, z: a.z + s, r: 0.3 }); });
    scene.add(am);
  }
  if (ruins.length) {
    const ruin = merge([new THREE.BoxGeometry(3.2, 0.3, 3.2).translate(0, 0.15, 0), new THREE.CylinderGeometry(0.45, 0.55, 2.6, 8).translate(-1.0, 1.6, -1.0), new THREE.CylinderGeometry(0.45, 0.55, 1.3, 8).translate(1.1, 0.95, -0.9), new THREE.CylinderGeometry(0.4, 0.45, 2.2, 8).rotateZ(Math.PI / 2).translate(0.2, 0.55, 1.1), new THREE.BoxGeometry(1.6, 0.4, 0.6).translate(-0.4, 0.5, 0.2), new THREE.CylinderGeometry(0.28, 0.34, 0.9, 8).translate(0.3, 0.75, -0.1)]);
    const rm = new THREE.InstancedMesh(ruin, pbr('sandstone', 1, 1, { color: 0xcfc0a0 }), ruins.length); rm.castShadow = rm.receiveShadow = true;
    ruins.forEach((r, i) => { D.position.set(r.x, W.groundY(r.x, r.z) - 0.05, r.z); D.rotation.set(0, r.ry, 0); D.scale.setScalar(1); D.updateMatrix(); rm.setMatrixAt(i, D.matrix); W.obstacles.push({ x: r.x, z: r.z, r: 1.7 }); });
    scene.add(rm);
  }
  W.landmarks = { lanterns: lanterns.length, arches: arches.length, ruins: ruins.length };
}
