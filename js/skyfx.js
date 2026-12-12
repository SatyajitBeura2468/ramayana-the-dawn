// Phase 3.5 sky: Mie-halo sun disc, FBM clouds, twinkling stars, god-ray shafts, ambient pollen/firefly/ember motes.
import * as THREE from 'three';
import { Pts, guardMeshes, makeRng } from './gfx.js';

// Shared uniform-value objects (world.js atmosphere writes them; water/sky shaders read them).
export const SKY = {
  top: new THREE.Color(0xe8833a), hor: new THREE.Color(0xffd08a), sunCol: new THREE.Color(0xffb060),
  sunDir: new THREE.Vector3(0.7, 0.3, -0.5).normalize(), light: { value: 0.7 }, stars: { value: 0 }, time: { value: 0 }
};

const SV = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SF = [
  'uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uTime; uniform float uStars; uniform float uLight; uniform float uCloud;',
  'varying vec3 vP;',
  'float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float n2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }',
  'float fbm(vec2 p){ float a = 0.5; float s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + vec2(17.0, 5.0); a *= 0.5; } return s; }',
  'void main(){',
  '  vec3 d = normalize(vP); float h = d.y;',
  '  float t = pow(clamp(h, 0.0, 1.0), 0.55);',
  '  vec3 col = mix(uHor, uTop, t);',
  '  float sd = max(dot(d, normalize(uSunDir)), 0.0);',
  '  col += uSunCol * (pow(sd, 6.0) * 0.28 + pow(sd, 48.0) * 0.55);',
  '  float disc = smoothstep(0.9993, 0.9998, sd);',
  '  if (h > 0.01) {',
  '    vec2 cuv = d.xz / (h + 0.28) * 1.5 + vec2(uTime * 0.006, uTime * 0.0025);',
  '    float c = fbm(cuv * 1.8);',
  '    c = smoothstep(0.48, 0.82, c) * smoothstep(0.01, 0.2, h) * uCloud;',
  '    vec3 cc = mix(uHor, vec3(1.0), 0.45 * uLight) + uSunCol * pow(sd, 4.0) * 0.6 * uLight;',
  '    col = mix(col, cc, c * 0.8); disc *= 1.0 - c * 0.7;',
  '  }',
  '  col += uSunCol * 2.2 * disc;',
  '  if (uStars > 0.01 && h > 0.02) {',
  '    vec2 sc = d.xz / (h + 0.35) * 70.0; vec2 id = floor(sc); vec2 f = fract(sc) - 0.5;',
  '    float r = h21(id); vec2 off = (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.5;',
  '    float st = step(0.982, r) * (1.0 - smoothstep(0.0, 0.16, length(f - off)));',
  '    st *= 0.6 + 0.4 * sin(uTime * (2.0 + r * 5.0) + r * 40.0);',
  '    col += vec3(st) * uStars * smoothstep(0.02, 0.3, h);',
  '  }',
  '  gl_FragColor = vec4(col, 1.0);',
  '}'
].join('\n');

export function buildSky(scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: SV, fragmentShader: SF,
    uniforms: { uTop: { value: SKY.top }, uHor: { value: SKY.hor }, uSunDir: { value: SKY.sunDir }, uSunCol: { value: SKY.sunCol }, uTime: SKY.time, uStars: SKY.stars, uLight: SKY.light, uCloud: { value: 1 } }
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), mat); mesh.renderOrder = -1; mesh.frustumCulled = false; scene.add(mesh);
  guardMeshes([mesh], () => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: SKY.top }, hor: { value: SKY.hor } },
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 hor;varying vec3 vP;void main(){float h=normalize(vP).y;float t=pow(clamp(h,0.,1.),.55);gl_FragColor=vec4(mix(hor,top,t),1.);}'
  }), 'sky');
  return {
    mesh,
    update(dt, t, an) { SKY.time.value = t; const tg = (an === 'eclipse' || an === 'storm') ? 1 : 0; SKY.stars.value += (tg - SKY.stars.value) * Math.min(1, dt * 0.6); }
  };
}

const WHITE = new THREE.Color(0xffffff);
export function buildRays(scene) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  const gv = x.createLinearGradient(0, 0, 0, 256);
  gv.addColorStop(0, 'rgba(255,255,255,0)'); gv.addColorStop(0.25, 'rgba(255,255,255,1)'); gv.addColorStop(0.75, 'rgba(255,255,255,0.7)'); gv.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gv;
  for (let i = 0; i < 64; i++) { const k = Math.sin((i + 0.5) / 64 * Math.PI); x.globalAlpha = k * k; x.fillRect(i, 0, 1, 256); }
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const g = new THREE.PlaneGeometry(3, 30), rnd = makeRng(2468), rays = [];
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; scene.add(m); rays.push({ m, a: rnd() * 6.28, r: 6 + rnd() * 26, s: rnd() * 6.28, w: 0.6 + rnd() * 1.1 }); }
  const up = new THREE.Vector3(), right = new THREE.Vector3(), nrm = new THREE.Vector3(), to = new THREE.Vector3(), ps = new THREE.Vector3(), mx = new THREE.Matrix4();
  return {
    update(dt, t, pp, cam, vis) {
      mat.opacity = 0.2 * vis; mat.color.copy(SKY.sunCol).lerp(WHITE, 0.35);
      for (const r of rays) {
        r.m.visible = vis > 0.01; if (!r.m.visible) continue;
        const a = r.a + t * 0.012;
        ps.set(pp.x + Math.cos(a) * r.r, 9 + Math.sin(t * 0.17 + r.s) * 1.5, pp.z + Math.sin(a) * r.r);
        up.copy(SKY.sunDir); to.subVectors(cam, ps); right.crossVectors(up, to);
        if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
        right.normalize(); nrm.crossVectors(right, up).normalize();
        mx.makeBasis(right, up, nrm); r.m.quaternion.setFromRotationMatrix(mx); r.m.position.copy(ps);
        r.m.scale.set(r.w * (1 + 0.25 * Math.sin(t * 0.4 + r.s)), 1, 1);
      }
    }
  };
}

// 140 ambient motes: golden pollen (dawn/mist/newdawn) -> warm fireflies (storm) -> crimson ash embers (eclipse)
export function buildMotes(scene) {
  const N = 140, P = new Pts(scene, N, { additive: true }), rnd = makeRng(99), ph = new Float32Array(N);
  for (let i = 0; i < N; i++) ph[i] = rnd() * 6.28;
  let wp = 1, wf = 0, we = 0;
  return {
    P,
    update(dt, t, pp, an) {
      const tp = (an === 'dawn' || an === 'mist' || an === 'newdawn') ? 1 : 0, tf = an === 'storm' ? 1 : 0, te = an === 'eclipse' ? 1 : 0, k = Math.min(1, dt * 0.7);
      wp += (tp - wp) * k; wf += (tf - wf) * k; we += (te - we) * k;
      const sum = wp + wf + we + 1e-3;
      const cr = (wp + wf * 0.72 + we) / sum, cg = (wp * 0.82 + wf + we * 0.34) / sum, cb = (wp * 0.34 + wf * 0.3 + we * 0.12) / sum;
      const size = (wp * 0.11 + wf * 0.17 + we * 0.13) / sum, rise = wp * 0.12 + we * 0.9;
      for (let i = 0; i < N; i++) {
        const j = i * 3, f = ph[i];
        if (Math.abs(P.pos[j] - pp.x) > 30 || Math.abs(P.pos[j + 2] - pp.z) > 30 || P.pos[j + 1] > 14 || P.pos[j + 1] < 0.1) {
          P.pos[j] = pp.x + (rnd() - 0.5) * 56; P.pos[j + 1] = 0.4 + rnd() * 7; P.pos[j + 2] = pp.z + (rnd() - 0.5) * 56;
        }
        P.pos[j] += (Math.sin(t * 0.35 + f) * 0.35 + 0.15) * dt;
        P.pos[j + 2] += Math.cos(t * 0.29 + f * 1.7) * 0.3 * dt;
        P.pos[j + 1] += (rise * (0.6 + 0.4 * Math.sin(f * 3)) + Math.sin(t * 0.8 + f * 5) * 0.12) * dt;
        P.col[j] = cr; P.col[j + 1] = cg; P.col[j + 2] = cb;
        P.size[i] = size * (0.8 + 0.5 * Math.sin(f * 7 + 1));
        const tw = 0.5 + 0.5 * Math.sin(t * (1.2 + f * 0.3) + f * 9);
        P.alpha[i] = 0.6 * (1 - (wf / sum) * (1 - tw));
      }
      P.flush();
    }
  };
}
