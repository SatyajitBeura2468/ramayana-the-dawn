// Phase 3.5 fire: custom animated flame shader (3 crossed planes), rising embers, heat-smoke, soft glow. No PointLights.
import * as THREE from 'three';
import { Pts, guardMeshes } from './gfx.js';

const FV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FF = [
  'uniform float uTime; uniform vec3 uTint; varying vec2 vUv;',
  'float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float ns(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }',
  'void main(){',
  '  float y = vUv.y;',
  '  float n = ns(vec2(vUv.x * 4.0, y * 3.0 - uTime * 3.2)) * 0.6 + ns(vec2(vUv.x * 9.0, y * 6.0 - uTime * 5.0)) * 0.4;',
  '  float width = mix(0.5, 0.06, pow(y, 0.8));',
  '  float d = abs(vUv.x - 0.5 + (n - 0.5) * 0.35 * y);',
  '  float body = 1.0 - smoothstep(width * 0.2, width, d);',
  '  float top = 1.0 - smoothstep(0.55 + n * 0.3, 1.0, y);',
  '  float a = body * top * (1.0 - y * 0.2);',
  '  vec3 c = mix(vec3(1.0, 0.26, 0.04), vec3(1.0, 0.86, 0.35), clamp(pow(1.0 - y, 1.5) * body + n * 0.2, 0.0, 1.0));',
  '  gl_FragColor = vec4(c * uTint * 1.4, a);',
  '}'
].join('\n');

// Curling/rising grey smoke (also used for incense). o: x,y,z,n,life,rise,curl,spread,size,alpha,color[3]
export function makeSmoke(scene, W, o) {
  const n = o.n, P = new Pts(scene, n, { additive: false }), life = new Float32Array(n), max = new Float32Array(n), ph = new Float32Array(n), col = o.color || [0.7, 0.7, 0.72];
  for (let i = 0; i < n; i++) { max[i] = o.life * (0.7 + Math.random() * 0.6); life[i] = Math.random() * max[i]; ph[i] = Math.random() * 6.28; P.col[i * 3] = col[0]; P.col[i * 3 + 1] = col[1]; P.col[i * 3 + 2] = col[2]; }
  W.anim.push(dt => {
    for (let i = 0; i < n; i++) {
      life[i] += dt; if (life[i] > max[i]) { life[i] -= max[i]; ph[i] = Math.random() * 6.28; }
      const k = life[i] / max[i], j = i * 3;
      P.pos[j] = o.x + Math.sin(life[i] * o.curl + ph[i]) * o.spread * k + k * 0.6;
      P.pos[j + 1] = o.y + o.rise * life[i];
      P.pos[j + 2] = o.z + Math.cos(life[i] * o.curl * 0.8 + ph[i]) * o.spread * k;
      P.size[i] = o.size * (0.5 + 1.8 * k); P.alpha[i] = o.alpha * Math.sin(Math.PI * k) * (1 - 0.4 * k);
    }
    P.flush();
  });
  return P;
}

// o: x,y,z,w,h,tint,embers,smoke,smokeCol,glow. Returns { group, boost(v) }.
export function makeFire(scene, W, o) {
  const w = o.w || 1.6, h = o.h || 2.4, x = o.x, y = o.y || 0, z = o.z, tint = o.tint || 0xffffff;
  const U = { uTime: { value: 0 }, uTint: { value: new THREE.Color(tint) } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: FV, fragmentShader: FF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  const planes = [];
  for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), mat); m.rotation.y = k * Math.PI / 3; g.add(m); planes.push(m); }
  guardMeshes(planes, () => new THREE.MeshBasicMaterial({ color: tint === 0xffffff ? 0xff8a20 : tint, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 'flame');
  // glow sprite (replaces a PointLight)
  const G = new Pts(scene, 1, { additive: true });
  G.pos[0] = x; G.pos[1] = y + h * 0.45; G.pos[2] = z; G.col[0] = 1; G.col[1] = 0.55; G.col[2] = 0.2; G.size[0] = w * 3.2; G.alpha[0] = 0.4;
  // embers / sparks
  const n = o.embers || 40, E = new Pts(scene, n, { additive: true }), life = new Float32Array(n), max = new Float32Array(n), vx = new Float32Array(n), vy = new Float32Array(n), vz = new Float32Array(n);
  const spawn = i => {
    const a = Math.random() * 6.283, r = Math.random() * w * 0.35, j = i * 3;
    E.pos[j] = x + Math.cos(a) * r; E.pos[j + 1] = y + h * 0.25 + Math.random() * h * 0.3; E.pos[j + 2] = z + Math.sin(a) * r;
    vx[i] = (Math.random() - 0.5) * 0.7; vy[i] = 1.2 + Math.random() * 2.2; vz[i] = (Math.random() - 0.5) * 0.7; max[i] = life[i] = 1.2 + Math.random() * 1.8;
  };
  for (let i = 0; i < n; i++) { spawn(i); life[i] = Math.random() * max[i]; }
  let boost = 0;
  W.anim.push((dt, t) => {
    U.uTime.value = t; boost = Math.max(0, boost - dt * 1.6);
    g.scale.set(1 + boost * 0.25, 1 + boost * 0.5, 1 + boost * 0.25);
    G.alpha[0] = 0.32 + 0.1 * Math.sin(t * 13 + x) + boost * 0.3; G.flush();
    for (let i = 0; i < n; i++) {
      life[i] -= dt; if (life[i] <= 0) spawn(i);
      const j = i * 3, k = life[i] / max[i];
      vx[i] += Math.sin(t * 2 + i) * 0.5 * dt; vz[i] += Math.cos(t * 1.7 + i) * 0.5 * dt;
      E.pos[j] += vx[i] * dt; E.pos[j + 1] += vy[i] * dt; E.pos[j + 2] += vz[i] * dt;
      E.col[j] = 1; E.col[j + 1] = 0.4 + 0.45 * k; E.col[j + 2] = 0.08 + 0.15 * k;
      E.size[i] = 0.06 + 0.07 * k; E.alpha[i] = Math.min(1, k * 1.8) * (0.6 + 0.4 * Math.sin(t * 20 + i * 3));
    }
    E.flush();
  });
  makeSmoke(scene, W, { x, y: y + h * 0.7, z, n: o.smoke || 8, life: 4.2, rise: 0.8, curl: 1.2, spread: 0.7, size: 0.9, alpha: 0.2, color: o.smokeCol });
  return { group: g, boost(v) { boost = Math.max(boost, v); } };
}
