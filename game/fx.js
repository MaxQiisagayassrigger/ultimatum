// game/fx.js — fire, smoke, tracers, shrapnel and light. Everything here is in metres and purely for show.
// Smoke is drawn as lit, noise-eroded puffs so a cloud has a sunny side and a ragged edge; fire is the same puff, emissive and additive.

import * as THREE from './three.js';

const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const TAU = Math.PI * 2;

function noiseTex() {
  const N = 128, d = new Uint8Array(N * N * 4), h = (x, y, p) => { x = ((x % p) + p) % p; y = ((y % p) + p) % p; let v = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + p * 1013) | 0; v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967295; };
  const vn = (x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return (h(xi, yi, p) * (1 - u) + h(xi + 1, yi, p) * u) * (1 - v) + (h(xi, yi + 1, p) * (1 - u) + h(xi + 1, yi + 1, p) * u) * v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, a = 0.5, f = 4; for (let o = 0; o < 5; o++) { v += vn(x / N * f, y / N * f, f) * a; a *= 0.5; f *= 2; }
    const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (v - 0.12) * 1.32 * 255)); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const ST = 26;
class Sprites {
  constructor(scene, cap, env, fire) {
    this.cap = cap; this.n = 0; this.d = new Float32Array(cap * ST);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.aC = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.aM = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [this.aP, this.aC, this.aM]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aP); g.setAttribute('iCol', this.aC); g.setAttribute('iMisc', this.aM); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.NormalBlending, defines: fire ? { FIRE: 1 } : {}, uniforms: env,
      vertexShader: `attribute vec4 iPos, iCol, iMisc; varying vec2 vQ, vR; varying vec4 vCol; varying vec3 vMisc; varying float vFog; uniform float uFogD;
        void main(){ vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0); float c = cos(iMisc.x), s = sin(iMisc.x); vec2 q = position.xy; vR = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          mv.xy += vR * iPos.w; gl_Position = projectionMatrix * mv; vQ = q; vCol = iCol; vMisc = iMisc.yzw; vFog = 1.0 - exp(-uFogD * uFogD * mv.z * mv.z); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSunV, uSunCol, uAmb, uFogCol; varying vec2 vQ, vR; varying vec4 vCol; varying vec3 vMisc; varying float vFog;
        void main(){ float r2 = dot(vQ, vQ); if (r2 > 1.0) discard;
          vec2 o = vMisc.y * vec2(7.13, 3.71);
          float n = texture2D(uNoise, vQ * 0.31 + o).r * 0.62 + texture2D(uNoise, vQ * 0.83 + o.yx * 1.7).r * 0.38;
          float body = (1.0 - r2) * (0.5 + n * 1.1);
          float a = smoothstep(vMisc.x, vMisc.x + 0.38, body) * vCol.a; if (a < 0.004) discard;
          #ifdef FIRE
            float hot = n * n * 1.7 + 0.55 * (1.0 - r2) * (1.0 - r2);
            vec3 c = vCol.rgb * (0.22 + hot) * (1.0 - vFog * 0.85); c.gb *= 0.55 + 0.45 * smoothstep(0.2, 1.3, hot);
            gl_FragColor = vec4(c * a, a * 0.3);
          #else
            vec3 N = normalize(vec3(vR + (n - 0.5) * 0.9, sqrt(max(0.02, 1.0 - r2)) * 0.9));
            float d = dot(N, uSunV) * 0.5 + 0.5; float rim = pow(1.0 - N.z, 2.0);
            vec3 c = vCol.rgb * (uAmb + uSunCol * (d * d * 1.25 + rim * 0.12)) * (0.78 + 0.44 * n);
            c += vMisc.z * vec3(4.2, 1.35, 0.28) * (n * n * 1.6 + 0.15) * (1.0 - r2);
            c = mix(c, uFogCol, vFog * 0.9);
            gl_FragColor = vec4(c * a, a);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = fire ? 12 : 10; scene.add(this.mesh);
  }
  // o: life, s0, s1, c0, c1, a, drag, g (upward pull), rot, spin, e0, e1 (erosion start/end), heat, wind
  add(x, y, z, vx, vy, vz, o) {
    let i = this.n; if (i >= this.cap) i = (Math.random() * this.cap) | 0; else this.n++;
    const d = this.d, k = i * ST, c0 = o.c0 || [1, 1, 1], c1 = o.c1 || c0;
    d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = vx; d[k + 4] = vy; d[k + 5] = vz; d[k + 6] = 0; d[k + 7] = o.life || 1; d[k + 8] = o.s0 || 1; d[k + 9] = o.s1 === undefined ? d[k + 8] : o.s1;
    d[k + 10] = c0[0]; d[k + 11] = c0[1]; d[k + 12] = c0[2]; d[k + 13] = c1[0]; d[k + 14] = c1[1]; d[k + 15] = c1[2]; d[k + 16] = o.a === undefined ? 1 : o.a; d[k + 17] = o.drag || 0; d[k + 18] = o.g || 0;
    d[k + 19] = o.rot === undefined ? Math.random() * TAU : o.rot; d[k + 20] = o.spin === undefined ? rnd(-0.5, 0.5) : o.spin; d[k + 21] = Math.random(); d[k + 22] = o.e0 === undefined ? 0.05 : o.e0; d[k + 23] = o.e1 === undefined ? 0.75 : o.e1; d[k + 24] = o.heat || 0; d[k + 25] = o.wind === undefined ? 1 : o.wind;
  }
  update(dt, wx, wz) {
    const d = this.d, P = this.aP.array, C = this.aC.array, M = this.aM.array; let n = this.n;
    for (let i = 0; i < n; i++) {
      let k = i * ST; d[k + 6] += dt;
      if (d[k + 6] >= d[k + 7]) { n--; if (i < n) d.copyWithin(k, n * ST, n * ST + ST); i--; continue; }
      const t = d[k + 6] / d[k + 7], dr = Math.exp(-d[k + 17] * dt);
      d[k + 3] *= dr; d[k + 5] *= dr; d[k + 4] = d[k + 4] * dr + d[k + 18] * dt;
      d[k] += (d[k + 3] + wx * d[k + 25] * t) * dt; d[k + 1] += d[k + 4] * dt; d[k + 2] += (d[k + 5] + wz * d[k + 25] * t) * dt; d[k + 19] += d[k + 20] * dt;
      const e = 1 - (1 - t) * (1 - t), j = i * 4;
      P[j] = d[k]; P[j + 1] = d[k + 1]; P[j + 2] = d[k + 2]; P[j + 3] = d[k + 8] + (d[k + 9] - d[k + 8]) * e;
      C[j] = d[k + 10] + (d[k + 13] - d[k + 10]) * e; C[j + 1] = d[k + 11] + (d[k + 14] - d[k + 11]) * e; C[j + 2] = d[k + 12] + (d[k + 15] - d[k + 12]) * e;
      C[j + 3] = d[k + 16] * Math.min(1, t * 14) * Math.min(1, (1 - t) * 2.2);
      M[j] = d[k + 19]; M[j + 1] = d[k + 22] + (d[k + 23] - d[k + 22]) * t; M[j + 2] = d[k + 21]; M[j + 3] = d[k + 24] * Math.max(0, 1 - t * 2.6) * Math.max(0, 1 - t * 2.6);
    }
    this.n = n; this.mesh.geometry.instanceCount = n;
    for (const a of [this.aP, this.aC, this.aM]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}

export class FX {
  constructor(scene, ground) {
    this.scene = scene; this.ground = ground || (() => 0); this.cam = new THREE.Vector3(); this.shake = 0; this.flash = 0; this.wind = [2.2, 0.9]; this.t = 0; this.load = 1;
    this.env = { uNoise: { value: noiseTex() }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.4, 0.4, 0.5) }, uFogCol: { value: new THREE.Color(0.5, 0.5, 0.5) }, uFogD: { value: 0.001 } };
    this.smoke = new Sprites(scene, 5200, this.env, false); this.fire = new Sprites(scene, 3000, this.env, true);
    // streaks: tracers, sparks, shells
    this.sCap = 900; this.sN = 0; this.sd = new Float32Array(this.sCap * 16);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.sA = new THREE.InstancedBufferAttribute(new Float32Array(this.sCap * 4), 4); this.sB = new THREE.InstancedBufferAttribute(new Float32Array(this.sCap * 4), 4); this.sC = new THREE.InstancedBufferAttribute(new Float32Array(this.sCap * 3), 3);
    g.setAttribute('iA', this.sA); g.setAttribute('iB', this.sB); g.setAttribute('iC', this.sC); g.instanceCount = 0;
    this.streaks = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 iA, iB; attribute vec3 iC; varying vec3 vC; varying vec2 vQ;
        void main(){ vec4 a = viewMatrix * vec4(iA.xyz, 1.0), b = viewMatrix * vec4(iB.xyz, 1.0); vec2 dir = normalize(a.xy / -a.z - b.xy / -b.z + vec2(1e-5, 0.0)); vec2 nrm = vec2(-dir.y, dir.x);
          vec4 p = mix(b, a, position.y); float w = iA.w * max(1.0, -p.z * 0.0022 / iA.w); p.xy += nrm * position.x * w; gl_Position = projectionMatrix * p; vC = iC * iB.w; vQ = position.xy; }`,
      fragmentShader: `varying vec3 vC; varying vec2 vQ; void main(){ float a = (1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.35, vQ.y); gl_FragColor = vec4(vC * a * a, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.streaks.frustumCulled = false; this.streaks.renderOrder = 13; scene.add(this.streaks);
    // debris chunks
    this.kCap = 220; this.kN = 0; this.kd = new Float32Array(this.kCap * 12);
    this.chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.7, 0.8), new THREE.MeshStandardMaterial({ color: 0x3b3833, roughness: 0.95, flatShading: true }), this.kCap);
    this.chunks.count = 0; this.chunks.frustumCulled = false; this.chunks.castShadow = true; scene.add(this.chunks);
    // scorch marks
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d'), gr = cx.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.55, 'rgba(8,6,4,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) { const a = rnd(TAU), r = rnd(8, 60); cx.fillStyle = `rgba(0,0,0,${rnd(0.05, 0.3)})`; cx.beginPath(); cx.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, rnd(1, 5), 0, TAU); cx.fill(); }
    const dg = new THREE.PlaneGeometry(2, 2); dg.rotateX(-Math.PI / 2);
    this.dCap = 240; this.dN = 0; this.decals = new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, color: 0x000000 }), this.dCap);
    this.decals.count = 0; this.decals.frustumCulled = false; this.decals.renderOrder = 2; scene.add(this.decals);
    // shock rings
    const rg = new THREE.RingGeometry(0.86, 1, 48); rg.rotateX(-Math.PI / 2);
    this.rings = []; for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 9; scene.add(m); this.rings.push({ m, t: 0, T: 0 }); }
    this.lights = []; for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffa860, 0, 60, 1.6); scene.add(l); this.lights.push({ l, t: 0, T: 0, I: 0 }); }
    // fireballs for the big ones
    this.ballMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uNoise: this.env.uNoise, uT: { value: 0 }, uHeat: { value: 1 }, uA: { value: 1 } },
      vertexShader: 'varying vec3 vN, vP; void main(){ vN = normalize(normalMatrix * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uT, uHeat, uA; varying vec3 vN, vP;
        void main(){ float f = max(vN.z, 0.0); float n = texture2D(uNoise, vP.xy * 0.35 + vec2(uT * 0.05, -uT * 0.09)).r * 0.6 + texture2D(uNoise, vP.zy * 0.8 - uT * 0.07).r * 0.4;
          float h = uHeat * (0.35 + 0.9 * f) * (0.55 + 0.9 * n); vec3 c = mix(vec3(0.7, 0.07, 0.01), vec3(3.0, 0.9, 0.12), smoothstep(0.1, 0.6, h)); c = mix(c, vec3(9.0, 6.4, 3.2), smoothstep(0.55, 1.25, h));
          float a = uA * smoothstep(0.0, 0.5, f) * smoothstep(0.05, 0.45, h + 0.2); gl_FragColor = vec4(c * a, a * 0.85);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`, premultipliedAlpha: true });
    this.balls = []; this.emitters = []; this.ballGeo = new THREE.SphereGeometry(1, 28, 18);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._e = new THREE.Euler();
  }
  setEnv(sunV, sunCol, amb, fogCol, fogD) { const e = this.env; e.uSunV.value.copy(sunV); e.uSunCol.value.copy(sunCol); e.uAmb.value.copy(amb); e.uFogCol.value.copy(fogCol); e.uFogD.value = fogD; }
  clear() { this.smoke.n = 0; this.fire.n = 0; this.sN = 0; this.kN = 0; this.dN = 0; this.decals.count = 0; this.emitters.length = 0; for (const b of this.balls) this.scene.remove(b.m); this.balls.length = 0; this.shake = 0; this.flash = 0; }
  dist(x, y, z) { const c = this.cam; return Math.hypot(x - c.x, y - c.y, z - c.z); }
  // how much detail an effect this far away deserves (1 near, fewer and bigger puffs far away)
  lod(x, y, z) { const d = this.dist(x, y, z); return (d < 90 ? 1 : d < 260 ? 0.6 : 0.34) * this.load; }

  // ---- primitives
  streak(x, y, z, vx, vy, vz, life, len, w, c, g = 0, drag = 0) {
    let i = this.sN; if (i >= this.sCap) i = (Math.random() * this.sCap) | 0; else this.sN++;
    const d = this.sd, k = i * 16; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = vx; d[k + 4] = vy; d[k + 5] = vz; d[k + 6] = 0; d[k + 7] = life; d[k + 8] = len; d[k + 9] = w; d[k + 10] = c[0]; d[k + 11] = c[1]; d[k + 12] = c[2]; d[k + 13] = g; d[k + 14] = drag; d[k + 15] = 0;
  }
  light(x, y, z, I, dist, life, color = 0xffa860) { let b = this.lights[0]; for (const l of this.lights) if (l.T - l.t < b.T - b.t) b = l; b.l.position.set(x, y, z); b.l.color.set(color); b.l.distance = dist; b.I = I; b.t = 0; b.T = life; b.l.intensity = I; }
  ring(x, y, z, r, life, color = 0xffe0b0, op = 0.5) { let b = this.rings[0]; for (const r2 of this.rings) if (r2.T - r2.t < b.T - b.t) b = r2; b.m.position.set(x, y, z); b.m.material.color.set(color); b.R = r; b.op = op; b.t = 0; b.T = life; b.m.visible = true; }
  scorch(x, z, r, a = 0.85) {
    const i = this.dN % this.dCap; this.dN++; this._m.compose(this._v.set(x, this.ground(x, z) + 0.06, z), this._q.setFromAxisAngle(this._s.set(0, 1, 0), rnd(TAU)), this._s.set(r, 1, r));
    this.decals.setMatrixAt(i, this._m); this.decals.count = Math.min(this.dN, this.dCap); this.decals.instanceMatrix.needsUpdate = true; this.decals.material.opacity = a;
  }
  chunk(x, y, z, vx, vy, vz, s) { let i = this.kN; if (i >= this.kCap) i = (Math.random() * this.kCap) | 0; else this.kN++; const d = this.kd, k = i * 12; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = vx; d[k + 4] = vy; d[k + 5] = vz; d[k + 6] = s; d[k + 7] = rnd(TAU); d[k + 8] = rnd(TAU); d[k + 9] = rnd(-9, 9); d[k + 10] = 0; d[k + 11] = rnd(5, 9); }

  // ---- small arms
  muzzle(x, y, z, dx, dy, dz, s = 1, light = true) {
    this.fire.add(x + dx * 0.25 * s, y + dy * 0.25 * s, z + dz * 0.25 * s, dx * 4, dy * 4, dz * 4, { life: 0.05, s0: 0.14 * s, s1: 0.34 * s, c0: [7, 4.4, 1.6], c1: [3.5, 1.3, 0.3], e0: 0, e1: 0.5 });
    if (s > 1.2) { for (let i = 0; i < 4; i++) this.smoke.add(x + dx * s * 0.4, y, z + dz * s * 0.4, dx * rnd(2, 7) + rnd(-1, 1), rnd(0.2, 1.4), dz * rnd(2, 7) + rnd(-1, 1), { life: rnd(1, 2.2), s0: 0.5 * s, s1: 1.9 * s, c0: [0.7, 0.68, 0.64], a: 0.35, drag: 2.2, heat: 0.3 }); this.fire.add(x + dx * 0.8 * s, y + dy * 0.8 * s, z + dz * 0.8 * s, dx * 9, dy * 9, dz * 9, { life: 0.1, s0: 0.5 * s, s1: 1.3 * s, c0: [9, 5.5, 2], c1: [3, 0.8, 0.1] }); }
    if (light) this.light(x + dx, y + 0.4, z + dz, 26 * s * s, 16 + 10 * s, 0.06);
  }
  tracer(x0, y0, z0, x1, y1, z1, c = [7, 4.4, 1.6], sp = 420) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, d = Math.hypot(dx, dy, dz) || 1; this.streak(x0, y0, z0, dx / d * sp, dy / d * sp, dz / d * sp, d / sp, Math.min(d, 16), 0.035, c);
  }
  spark(x, y, z, n = 4, sp = 9) { for (let i = 0; i < n; i++) { const a = rnd(TAU), u = rnd(0.2, 1); this.streak(x, y, z, Math.cos(a) * sp * u, rnd(1, sp), Math.sin(a) * sp * u, rnd(0.18, 0.5), 0.5, 0.02, [8, 4.6, 1.4], -14, 1.5); } }
  // a bullet striking ground, wall or steel
  impact(x, y, z, kind = 0) {
    const c = kind === 1 ? [0.62, 0.6, 0.56] : [0.5, 0.42, 0.3];
    for (let i = 0; i < 3; i++) this.smoke.add(x, y + 0.05, z, rnd(-0.8, 0.8), rnd(0.6, 2.4), rnd(-0.8, 0.8), { life: rnd(0.5, 1.1), s0: 0.12, s1: rnd(0.45, 0.9), c0: c, a: 0.5, drag: 3, e1: 0.9 });
    if (kind) this.spark(x, y, z, kind === 2 ? 5 : 2, 6);
  }
  dust(x, z, n = 4, s = 1, y) {
    y = y === undefined ? this.ground(x, z) : y;
    for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(0.5, 2.5) * s; this.smoke.add(x + Math.cos(a) * s * 0.4, y + 0.2 * s, z + Math.sin(a) * s * 0.4, Math.cos(a) * v, rnd(0.2, 1.2) * s, Math.sin(a) * v, { life: rnd(1.4, 3), s0: 0.5 * s, s1: rnd(1.6, 2.8) * s, c0: [0.58, 0.5, 0.38], a: 0.3, drag: 1.6, e0: 0.1, e1: 0.9 }); }
  }
  blood() { /* none: this game shows no gore */ }

  // ---- explosions. s = 1 is a tank shell or rocket (a fireball about 5 m across)
  explode(x, y, z, s = 1, o = {}) {
    const L = this.lod(x, y, z), d = this.dist(x, y, z), gy = this.ground(x, z), near = y - gy < 1.2 * s;
    this.shake += Math.min(1.6, 6.5 * s * s / (1 + d * 0.09)); if (d < 14 * s) this.flash = Math.max(this.flash, 0.22);
    this.light(x, y + 1.6 * s, z, 420 * s * s, 60 + 50 * s, 0.38 + 0.1 * s);
    this.fire.add(x, y + 0.5 * s, z, 0, 0, 0, { life: 0.085, s0: 1.6 * s, s1: 4.4 * s, c0: [9, 6.5, 3.4], c1: [5, 2, 0.5], e0: -0.3, e1: 0.2, spin: 0 });
    const nf = Math.ceil((9 + 7 * s) * L), ns = Math.ceil((10 + 9 * s) * L);
    for (let i = 0; i < nf; i++) {
      const a = rnd(TAU), u = rnd(0.15, 1), up = rnd(0.2, 1), v = (5 + 7 * s) * u;
      this.fire.add(x + Math.cos(a) * 0.4 * s, y + 0.3 * s, z + Math.sin(a) * 0.4 * s, Math.cos(a) * v * (1 - up * 0.6), up * (6 + 6 * s), Math.sin(a) * v * (1 - up * 0.6), { life: rnd(0.45, 1.15) * (0.8 + 0.25 * s), s0: rnd(0.7, 1.2) * s, s1: rnd(2.0, 3.2) * s, c0: [6.2, 2.6, 0.55], c1: [2.2, 0.36, 0.03], drag: 2.4, g: 3.4, e0: -0.12, e1: 0.9 });
    }
    for (let i = 0; i < ns; i++) {
      const a = rnd(TAU), u = rnd(0.2, 1), up = rnd(0.25, 1), v = (3 + 5 * s) * u, k = rnd(0.05, 0.15);
      this.smoke.add(x + Math.cos(a) * 0.6 * s, y + rnd(0.3, 1.4) * s, z + Math.sin(a) * 0.6 * s, Math.cos(a) * v, up * (4 + 5 * s), Math.sin(a) * v, { life: rnd(2.6, 5.5) * (0.7 + 0.3 * s), s0: rnd(0.9, 1.5) * s, s1: rnd(3.6, 6.2) * s, c0: [k * 1.4, k * 1.15, k], c1: [k * 1.5, k * 1.5, k * 1.6], a: rnd(0.65, 0.92), drag: 1.5, g: 0.9, e0: 0.0, e1: 0.8, heat: rnd(1.0, 2.2) });
    }
    if (near) {
      const nd = Math.ceil(10 * L * Math.min(2, s));
      for (let i = 0; i < nd; i++) { const a = i / nd * TAU + rnd(0.4), v = rnd(5, 11) * s; this.smoke.add(x + Math.cos(a) * s, gy + 0.3, z + Math.sin(a) * s, Math.cos(a) * v, rnd(0.2, 1.6), Math.sin(a) * v, { life: rnd(1.8, 3.6), s0: 0.8 * s, s1: rnd(2.6, 4.4) * s, c0: [0.4, 0.34, 0.26], a: 0.4, drag: 2.3, e0: 0.05, e1: 0.9 }); }
      for (let i = 0; i < Math.ceil(7 * L * s); i++) { const a = rnd(TAU), v = rnd(4, 13) * Math.sqrt(s); this.chunk(x, gy + 0.3, z, Math.cos(a) * v, rnd(6, 15) * Math.sqrt(s), Math.sin(a) * v, rnd(0.12, 0.32) * Math.min(2, s)); }
      this.ring(x, gy + 0.15, z, 9 * s, 0.32, 0xffe2b8, 0.35); if (!o.noScorch) this.scorch(x, z, 2.6 * s);
    }
    const nk = Math.ceil((8 + 8 * s) * L);
    for (let i = 0; i < nk; i++) { const a = rnd(TAU), u = rnd(0.3, 1), v = (10 + 12 * s) * u; this.streak(x, y + 0.4, z, Math.cos(a) * v, rnd(4, 20) * Math.sqrt(s), Math.sin(a) * v, rnd(0.7, 1.9), 1.5, 0.05, [14, 6.5, 1.6], -11, 1.0); }
    for (let i = 0; i < Math.ceil(5 * L * s); i++) { const a = rnd(TAU); this.fire.add(x, y + 0.5, z, Math.cos(a) * rnd(2, 9) * s, rnd(4, 12), Math.sin(a) * rnd(2, 9) * s, { life: rnd(0.9, 1.9), s0: 0.09, s1: 0.04, c0: [9, 4, 0.9], c1: [3, 0.5, 0.05], g: -8, drag: 0.8, e0: -0.4, e1: -0.2 }); }
  }
  // a shell or a bomb in the water: a white column that stands and falls back
  splash(x, y, z, s = 1) {
    const L = this.lod(x, y, z), n = Math.ceil((10 + 9 * s) * L);
    for (let i = 0; i < n; i++) { const a = rnd(TAU), u = rnd(0, 1), v = rnd(0.4, 2.6) * s * u; this.smoke.add(x + Math.cos(a) * 0.7 * s * u, y + 0.3, z + Math.sin(a) * 0.7 * s * u, Math.cos(a) * v, rnd(9, 20) * Math.sqrt(s) * (1 - u * 0.5), Math.sin(a) * v, { life: rnd(1.5, 2.7), s0: rnd(0.7, 1.2) * s, s1: rnd(2.4, 3.8) * s, c0: [0.92, 0.95, 0.97], c1: [0.8, 0.86, 0.9], a: rnd(0.6, 0.85), drag: 0.9, g: -9, e0: 0.03, e1: 0.75 }); }
    for (let i = 0; i < Math.ceil(9 * L * s); i++) { const a = i / 9 * TAU + rnd(0.5), v = rnd(4, 9) * s; this.smoke.add(x + Math.cos(a) * s, y + 0.15, z + Math.sin(a) * s, Math.cos(a) * v, rnd(0.3, 1.2), Math.sin(a) * v, { life: rnd(1.6, 2.8), s0: 0.9 * s, s1: rnd(2.8, 4.2) * s, c0: [0.9, 0.94, 0.96], a: 0.5, drag: 2.2, e0: 0.05, e1: 0.9 }); }
    this.ring(x, y + 0.1, z, 10 * s, 0.5, 0xe8f2f6, 0.3); this.shake += Math.min(0.8, 3 * s * s / (1 + this.dist(x, y, z) * 0.09));
  }
  // foam at a ship's bow and astern
  wake(x, y, z, s = 1) { this.smoke.add(x, y + 0.05, z, rnd(-0.4, 0.4), rnd(0.0, 0.2), rnd(-0.4, 0.4), { life: rnd(1.3, 2.2), s0: 0.35 * s, s1: rnd(0.9, 1.3) * s, c0: [0.8, 0.87, 0.9], a: 0.22, drag: 1.4, g: -0.5, e0: 0.1, e1: 0.9 }); }
  // an anti-aircraft shell bursting near its target
  puff(x, y, z) { this.fire.add(x, y, z, 0, 0, 0, { life: 0.09, s0: 0.8, s1: 2.0, c0: [8, 5.5, 2.6], c1: [3, 1, 0.2], e0: -0.3, e1: 0.2 }); for (let i = 0; i < 3; i++) this.smoke.add(x + rnd(-0.6, 0.6), y + rnd(-0.6, 0.6), z + rnd(-0.6, 0.6), rnd(-1, 1), rnd(-0.4, 1), rnd(-1, 1), { life: rnd(2.5, 4.5), s0: 1.1, s1: rnd(2.6, 3.8), c0: [0.06, 0.06, 0.065], a: 0.75, drag: 1.2, e0: 0.03, e1: 0.8 }); }
  // flares: a fan of burning white lights falling away behind an aircraft, each trailing a little smoke
  flares(x, y, z, vx = 0, vy = 0, vz = 0) {
    for (let i = 0; i < 8; i++) { const a = (i - 3.5) * 0.42, sx = vx + Math.cos(a) * rnd(8, 16) * (i % 2 ? 1 : -1), sz = vz + Math.sin(a) * rnd(8, 16);
      this.fire.add(x, y, z, sx, vy - rnd(4, 10), sz, { life: rnd(1.6, 2.4), s0: 2.6, s1: 1.2, c0: [14, 12, 8], c1: [6, 2.5, 0.6], g: 6, drag: 0.5, e0: -0.2, e1: 0.5 });
      this.smoke.add(x, y, z, sx * 0.7, vy - rnd(2, 6), sz * 0.7, { life: rnd(2.5, 4), s0: 0.8, s1: rnd(3, 5), c0: [0.75, 0.75, 0.75], a: 0.35, drag: 0.8, g: 1.5, e0: 0.05, e1: 0.8 }); }
  }
  // thin grey smoke from a chimney, or the black column from something burning
  stack(x, y, z, dark) { const k = dark ? 0.13 : 0.6; this.smoke.add(x, y, z, rnd(-0.3, 0.3), rnd(1.6, 2.8), rnd(-0.3, 0.3), { life: rnd(5, 8), s0: 0.9, s1: rnd(3.5, 5.5), c0: [k, k, k * 1.05], a: dark ? 0.5 : 0.22, drag: 0.15, g: 0.25, e0: 0.05, e1: 0.8 }); }
  burn(x, y, z, s = 1, heavy = false) {
    const L = this.lod(x, y, z);
    if (Math.random() < L) this.fire.add(x + rnd(-0.6, 0.6) * s, y, z + rnd(-0.6, 0.6) * s, rnd(-0.5, 0.5), rnd(2, 4.5) * s, rnd(-0.5, 0.5), { life: rnd(0.45, 0.9), s0: rnd(0.7, 1.2) * s, s1: rnd(0.3, 0.6) * s, c0: [7.5, 3.6, 0.9], c1: [3, 0.6, 0.05], g: 2.5, e0: 0.05, e1: 0.7, wind: 0.4 });
    if (Math.random() < 0.55 * L) { const k = rnd(0.07, 0.16); this.smoke.add(x + rnd(-0.5, 0.5) * s, y + 1.2 * s, z + rnd(-0.5, 0.5) * s, rnd(-0.4, 0.4), rnd(2.8, 4.6), rnd(-0.4, 0.4), { life: rnd(6, 10) * (heavy ? 1.3 : 1), s0: 1.1 * s, s1: rnd(5, 9) * s, c0: [k * 1.6, k * 1.2, k], c1: [k, k, k * 1.1], a: heavy ? 0.7 : 0.5, drag: 0.12, g: 0.3, e0: 0.02, e1: 0.78, heat: 0.9 }); }
    if (Math.random() < 0.08 * L) this.fire.add(x, y + 1, z, rnd(-1.5, 1.5), rnd(3, 7), rnd(-1.5, 1.5), { life: rnd(1.2, 2.4), s0: 0.07, s1: 0.03, c0: [9, 4, 0.9], c1: [3, 0.5, 0.05], g: 1.5, drag: 0.4, e0: -0.4, e1: -0.2 });
  }
  // A jet of burning fuel from (x,y,z) along a direction; len in metres. Called a few times a second it reads as one stream.
  flame(x, y, z, dx, dy, dz, len = 26, n = 7, back = 0.05) {
    const L = this.lod(x, y, z), sp = len * 1.55; n = Math.max(2, Math.ceil(n * L));
    for (let i = 0; i < n; i++) {
      const j = 0.07, vx = (dx + rnd(-j, j)) * sp * rnd(0.75, 1.05), vy = (dy + rnd(-j, j) + 0.03) * sp * rnd(0.75, 1.05), vz = (dz + rnd(-j, j)) * sp * rnd(0.75, 1.05), k = 0.4 + rnd(0, back) * sp * 0.8;      // already a little way down the stream, so slow frames do not pile it up at the nozzle
      this.fire.add(x + dx * k, y + dy * k, z + dz * k, vx, vy, vz, { life: rnd(0.45, 0.72), s0: 0.1 + k * 0.05, s1: rnd(1.1, 2.0), c0: [3.6, 1.9, 0.5], c1: [2.0, 0.42, 0.04], drag: 1.3, g: 2.2, e0: 0, e1: 0.75, rot: rnd(TAU), spin: rnd(-2, 2) });
    }
    if (Math.random() < 0.6 * L) { const k = rnd(0.05, 0.11), t = rnd(0.6, 1); this.smoke.add(x + dx * len * t, y + dy * len * t + 0.6, z + dz * len * t, dx * 3 + rnd(-1, 1), rnd(2, 4), dz * 3 + rnd(-1, 1), { life: rnd(2.5, 4.5), s0: 1.2, s1: rnd(4, 6.5), c0: [k * 1.5, k * 1.2, k], c1: [k, k, k], a: 0.55, drag: 0.5, g: 0.4, e0: 0.02, e1: 0.8, heat: 0.8 }); }
    this.light(x + dx * len * 0.35, y + dy * len * 0.35 + 0.5, z + dz * len * 0.35, 120, 28, 0.14);
  }
  collapse(x, z, w, d, h) {
    const gy = this.ground(x, z), L = this.lod(x, gy, z), n = Math.ceil((14 + w * d * 0.05) * L);
    for (let i = 0; i < n; i++) { const px = x + rnd(-w, w) * 0.5, pz = z + rnd(-d, d) * 0.5, a = Math.atan2(pz - z, px - x), v = rnd(2, 8); this.smoke.add(px, gy + rnd(0.5, h * 0.5), pz, Math.cos(a) * v, rnd(0.5, 3.5), Math.sin(a) * v, { life: rnd(4, 8), s0: rnd(2, 3.5), s1: rnd(7, 12), c0: [0.56, 0.52, 0.46], c1: [0.42, 0.4, 0.38], a: 0.62, drag: 0.9, g: 0.12, e0: 0, e1: 0.8 }); }
    for (let i = 0; i < Math.ceil(16 * L); i++) { const a = rnd(TAU), v = rnd(3, 12); this.chunk(x + rnd(-w, w) * 0.4, gy + rnd(1, h), z + rnd(-d, d) * 0.4, Math.cos(a) * v, rnd(2, 12), Math.sin(a) * v, rnd(0.25, 0.7)); }
    this.shake += Math.min(1.2, 30 / (1 + this.dist(x, gy, z) * 0.12));
  }
  airburst(x, y, z) {
    this.light(x, y, z, 60000, 900, 0.9, 0xfff0d0); this.flash = Math.max(this.flash, 0.3);
    this.fire.add(x, y, z, 0, 0, 0, { life: 0.22, s0: 12, s1: 60, c0: [16, 13, 9], c1: [6, 3, 1], e0: -0.3, e1: 0.4, spin: 0 });
    for (let i = 0; i < 26; i++) { const a = rnd(TAU), b = rnd(-1, 1), c = Math.sqrt(1 - b * b), v = rnd(12, 44); this.fire.add(x, y, z, Math.cos(a) * c * v, b * v, Math.sin(a) * c * v, { life: rnd(0.6, 1.5), s0: 4, s1: 13, c0: [10, 6, 2.2], c1: [2.2, 0.4, 0.05], drag: 1.8, e0: -0.1, e1: 0.85 }); this.smoke.add(x, y, z, Math.cos(a) * c * v * 0.7, b * v * 0.7, Math.sin(a) * c * v * 0.7, { life: rnd(6, 12), s0: 6, s1: 26, c0: [0.5, 0.42, 0.34], c1: [0.3, 0.3, 0.32], a: 0.6, drag: 1.2, g: -0.3, e1: 0.8, heat: 1.2 }); }
    for (let i = 0; i < 60; i++) { const a = rnd(TAU), b = rnd(-1, 0.6), c = Math.sqrt(1 - b * b), v = rnd(30, 80); this.streak(x, y, z, Math.cos(a) * c * v, b * v, Math.sin(a) * c * v, rnd(1.5, 3.5), 5, 0.12, [9, 4.6, 1.2], -9, 0.5); }
  }
  // The strategic warhead. A long event: flash, fireball, rising cap, stem, ground surge, burning aftermath.
  nuke(x, z) {
    const gy = this.ground(x, z), d = this.dist(x, gy, z);
    this.flash = Math.max(this.flash, d < 500 ? 1 : 0.75); this.shake += 2.4 / (1 + d * 0.004);
    this.light(x, gy + 60, z, 5e5, 2600, 3.2, 0xffe2c0);
    const m = new THREE.Mesh(this.ballGeo, this.ballMat()); m.position.set(x, gy + 8, z); m.frustumCulled = false; m.renderOrder = 11; this.scene.add(m); this.balls.push({ m, x, z, gy, t: 0 });
    this.emitters.push({ kind: 'nuke', x, z, gy, t: 0, T: 26, acc: 0, acc2: 0 });
    this.ring(x, gy + 0.6, z, 330, 2.6, 0xfff0d8, 0.5); this.ring(x, gy + 1.5, z, 150, 1.1, 0xffffff, 0.8); this.scorch(x, z, 62, 0.9);
    for (let i = 0; i < 70; i++) { const a = rnd(TAU), v = rnd(18, 70); this.smoke.add(x + Math.cos(a) * 12, gy + 2, z + Math.sin(a) * 12, Math.cos(a) * v, rnd(0, 4), Math.sin(a) * v, { life: rnd(9, 18), s0: 9, s1: rnd(22, 38), c0: [0.6, 0.5, 0.38], c1: [0.36, 0.33, 0.3], a: 0.6, drag: 0.5, g: 0.1, e0: 0, e1: 0.75, heat: 0.8, wind: 0.3 }); }
    for (let i = 0; i < 90; i++) { const a = rnd(TAU), v = rnd(20, 90); this.streak(x, gy + 6, z, Math.cos(a) * v, rnd(20, 110), Math.sin(a) * v, rnd(2, 5), 6, 0.16, [9, 4.6, 1.2], -10, 0.35); }
    for (let i = 0; i < 26; i++) { const a = rnd(TAU), v = rnd(10, 45); this.chunk(x, gy + 3, z, Math.cos(a) * v, rnd(15, 45), Math.sin(a) * v, rnd(0.5, 1.4)); }
  }

  // ---- shells and rockets in flight (the simulation says where and when they land)
  projectile(kind, x0, y0, z0, x1, y1, z1, T, c) {
    this.emitters.push({ kind: 'proj', pk: kind, x0, y0, z0, x1, y1, z1, t: 0, T: Math.max(0.05, T), h: kind === 'arc' ? Math.min(150, Math.hypot(x1 - x0, z1 - z0) * 0.3) : kind === 'salvo' ? Math.min(90, Math.hypot(x1 - x0, z1 - z0) * 0.22) : 0, acc: 0, c: c || [8, 4.5, 1.5], px: x0, py: y0, pz: z0 });
  }
  // a rocket or grenade a player fired: moves by itself until told to stop
  missile(x, y, z, vx, vy, vz, life, g = 0) { const e = { kind: 'free', x, y, z, vx, vy, vz, t: 0, T: life, g, acc: 0, dead: false, trail: g === 0 }; this.emitters.push(e); return e; }
  wreck(x, y, z, T = 14, r = 1.4) { this.emitters.push({ kind: 'burn', x, y, z, r, t: 0, T, acc: 0 }); }

  update(dt) {
    this.t += dt; const wx = this.wind[0], wz = this.wind[1];
    this.load = this.smoke.n > 4300 ? 0.45 : this.smoke.n > 3200 ? 0.7 : 1;
    // emitters
    let live = 0;
    for (const e of this.emitters) {
      e.t += dt;
      if (e.kind === 'proj') {
        const u = Math.min(1, e.t / e.T), x = e.x0 + (e.x1 - e.x0) * u, z = e.z0 + (e.z1 - e.z0) * u, y = e.pk === 'bomb' ? e.y0 + (e.y1 - e.y0) * u * u : e.y0 + (e.y1 - e.y0) * u + e.h * 4 * u * (1 - u);
        const vx = (x - e.px) / dt, vy = (y - e.py) / dt, vz = (z - e.pz) / dt, sp = Math.hypot(vx, vy, vz) || 1; e.px = x; e.py = y; e.pz = z;
        if (e.pk === 'shell') this.streak(x, y, z, vx, vy, vz, dt * 1.5, 7, 0.09, [9, 6, 2.5]);
        else if (e.pk === 'bomb') this.streak(x, y, z, vx, vy, vz, dt * 1.5, 2.4, 0.22, [0.9, 0.9, 0.86]);
        else {
          this.streak(x, y, z, vx, vy, vz, dt * 1.5, e.pk === 'arc' ? 5 : 3, e.pk === 'arc' ? 0.1 : 0.12, e.c);
          e.acc += dt * (e.pk === 'arc' ? 14 : 40) * this.lod(x, y, z);
          while (e.acc > 1) { e.acc -= 1; const k = rnd(1); this.smoke.add(x - vx * dt * k, y - vy * dt * k, z - vz * dt * k, rnd(-0.4, 0.4), rnd(-0.2, 0.5), rnd(-0.4, 0.4), { life: e.pk === 'arc' ? rnd(0.8, 1.4) : rnd(1.6, 3.2), s0: 0.25, s1: e.pk === 'arc' ? 0.8 : rnd(1.1, 2.2), c0: [0.78, 0.76, 0.72], a: e.pk === 'arc' ? 0.16 : 0.42, drag: 0.6, e0: 0.05, e1: 0.9, heat: e.pk === 'arc' ? 0 : 1 }); }
          if (e.pk !== 'arc') this.fire.add(x - vx / sp * 0.5, y - vy / sp * 0.5, z - vz / sp * 0.5, 0, 0, 0, { life: 0.06, s0: 0.55, s1: 0.25, c0: [10, 6, 2.2], e0: -0.3, e1: 0.2 });
        }
        if (e.t < e.T) this.emitters[live++] = e;
        continue;
      }
      if (e.kind === 'free') {
        if (e.dead || e.t >= e.T) continue;
        e.vy -= e.g * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
        if (e.trail) {
          const sp = Math.hypot(e.vx, e.vy, e.vz) || 1; this.streak(e.x, e.y, e.z, e.vx, e.vy, e.vz, dt * 1.6, 2.5, 0.13, [9, 5, 1.8]); this.fire.add(e.x - e.vx / sp * 0.4, e.y - e.vy / sp * 0.4, e.z - e.vz / sp * 0.4, 0, 0, 0, { life: 0.07, s0: 0.5, s1: 0.2, c0: [10, 6, 2.2], e0: -0.3, e1: 0.2 });
          e.acc += dt * 70; while (e.acc > 1) { e.acc -= 1; const k = rnd(1); this.smoke.add(e.x - e.vx * dt * k, e.y - e.vy * dt * k, e.z - e.vz * dt * k, rnd(-0.5, 0.5), rnd(-0.2, 0.6), rnd(-0.5, 0.5), { life: rnd(1.4, 2.8), s0: 0.22, s1: rnd(0.9, 1.7), c0: [0.8, 0.78, 0.74], a: 0.45, drag: 0.8, e0: 0.05, e1: 0.9, heat: 1.2 }); }
        }
        this.emitters[live++] = e; continue;
      }
      if (e.kind === 'burn') {
        e.acc += dt * 9 * (1 - e.t / e.T * 0.6); while (e.acc > 1) { e.acc -= 1; this.burn(e.x + rnd(-e.r, e.r) * 0.5, e.y, e.z + rnd(-e.r, e.r) * 0.5, e.r * 0.8, true); }
      } else if (e.kind === 'nuke') {
        const t = e.t, top = e.gy + Math.min(150, 14 + t * 13), L = this.load;
        e.acc += dt * (t < 9 ? 26 : 9) * L;
        while (e.acc > 1) {           // the stem: dirty smoke drawn up the middle
          e.acc -= 1; const a = rnd(TAU), r = rnd(4, 15), y = e.gy + rnd(0, Math.max(6, top - e.gy - 20)), k = rnd(0.2, 0.36);
          this.smoke.add(e.x + Math.cos(a) * r, y, e.z + Math.sin(a) * r, -Math.cos(a) * 2, rnd(9, 16), -Math.sin(a) * 2, { life: rnd(7, 13), s0: rnd(9, 13), s1: rnd(17, 26), c0: [k * 1.5, k * 1.2, k], c1: [k * 0.9, k * 0.85, k * 0.85], a: 0.75, drag: 0.1, g: 0.2, e0: 0, e1: 0.7, heat: t < 7 ? 1.3 : 0.2, wind: 0.25 });
        }
        if (t < 14) {
          e.acc2 += dt * 22 * L;
          while (e.acc2 > 1) {        // the cap: a rolling ring around the fireball
            e.acc2 -= 1; const a = rnd(TAU), R = Math.min(62, 22 + t * 5), k = rnd(0.24, 0.42);
            this.smoke.add(e.x + Math.cos(a) * R * rnd(0.3, 1), top + rnd(-9, 12), e.z + Math.sin(a) * R * rnd(0.3, 1), Math.cos(a) * rnd(4, 11), rnd(-1, 5), Math.sin(a) * rnd(4, 11), { life: rnd(10, 18), s0: rnd(14, 20), s1: rnd(30, 46), c0: [k * 1.7, k * 1.2, k * 0.9], c1: [k, k * 0.95, k * 0.95], a: 0.82, drag: 0.35, g: 0.6, e0: 0, e1: 0.68, heat: t < 8 ? 1.8 : 0.4, wind: 0.25 });
          }
        }
        if (t < 16 && Math.random() < dt * 5) { const a = rnd(TAU), r = rnd(15, 80); this.wreck(e.x + Math.cos(a) * r, this.ground(e.x + Math.cos(a) * r, e.z + Math.sin(a) * r) + 0.4, e.z + Math.sin(a) * r, rnd(8, 16), rnd(1.5, 3)); }
      }
      if (e.t < e.T) this.emitters[live++] = e;
    }
    this.emitters.length = live;
    // fireballs
    live = 0;
    for (const b of this.balls) {
      b.t += dt; const t = b.t, r = 58 * (1 - Math.exp(-t * 2.4)) * (1 - Math.max(0, t - 9) * 0.03), u = b.m.material.uniforms;
      b.m.position.y = b.gy + 8 + Math.min(142, t * 13); b.m.scale.setScalar(Math.max(1, r)); u.uT.value = t; u.uHeat.value = 1.5 * Math.exp(-t * 0.2); u.uA.value = Math.min(1, Math.max(0, 1 - (t - 4.5) / 7));
      if (t < 15) this.balls[live++] = b; else this.scene.remove(b.m);
    }
    this.balls.length = live;
    this.smoke.update(dt, wx, wz); this.fire.update(dt, wx * 0.4, wz * 0.4);
    // streaks
    { const d = this.sd, A = this.sA.array, B = this.sB.array, C = this.sC.array; let n = this.sN;
      for (let i = 0; i < n; i++) {
        const k = i * 16; d[k + 6] += dt;
        if (d[k + 6] >= d[k + 7]) { n--; if (i < n) d.copyWithin(k, n * 16, n * 16 + 16); i--; continue; }
        const dr = Math.exp(-d[k + 14] * dt); d[k + 3] *= dr; d[k + 5] *= dr; d[k + 4] = d[k + 4] * dr + d[k + 13] * dt;
        d[k] += d[k + 3] * dt; d[k + 1] += d[k + 4] * dt; d[k + 2] += d[k + 5] * dt; d[k + 15] += Math.hypot(d[k + 3], d[k + 4], d[k + 5]) * dt;
        const sp = Math.hypot(d[k + 3], d[k + 4], d[k + 5]) || 1, len = Math.min(d[k + 8], d[k + 15] + 0.3), j = i * 4, f = 1 - d[k + 6] / d[k + 7];
        A[j] = d[k]; A[j + 1] = d[k + 1]; A[j + 2] = d[k + 2]; A[j + 3] = d[k + 9];
        B[j] = d[k] - d[k + 3] / sp * len; B[j + 1] = d[k + 1] - d[k + 4] / sp * len; B[j + 2] = d[k + 2] - d[k + 5] / sp * len; B[j + 3] = d[k + 13] !== 0 ? Math.min(1, f * 2.5) : 1;
        C[i * 3] = d[k + 10]; C[i * 3 + 1] = d[k + 11]; C[i * 3 + 2] = d[k + 12];
      }
      this.sN = n; this.streaks.geometry.instanceCount = n; this.sA.needsUpdate = this.sB.needsUpdate = this.sC.needsUpdate = true; }
    // chunks
    { const d = this.kd; let n = this.kN;
      for (let i = 0; i < n; i++) {
        const k = i * 12; d[k + 10] += dt;
        if (d[k + 10] >= d[k + 11]) { n--; if (i < n) d.copyWithin(k, n * 12, n * 12 + 12); i--; continue; }
        d[k + 4] -= 22 * dt; d[k] += d[k + 3] * dt; d[k + 1] += d[k + 4] * dt; d[k + 2] += d[k + 5] * dt;
        const gy = this.ground(d[k], d[k + 2]) + d[k + 6] * 0.3;
        if (d[k + 1] < gy) { d[k + 1] = gy; if (d[k + 4] < -3) { d[k + 4] *= -0.32; d[k + 3] *= 0.55; d[k + 5] *= 0.55; d[k + 9] *= 0.5; } else { d[k + 4] = 0; d[k + 3] *= 0.8; d[k + 5] *= 0.8; d[k + 9] = 0; } }
        d[k + 7] += d[k + 9] * dt; const s = d[k + 6] * Math.min(1, (d[k + 11] - d[k + 10]) * 1.5);
        this._m.compose(this._v.set(d[k], d[k + 1], d[k + 2]), this._q.setFromEuler(this._e.set(d[k + 7], d[k + 8], d[k + 7] * 0.7)), this._s.set(s, s, s)); this.chunks.setMatrixAt(i, this._m);
      }
      this.kN = n; this.chunks.count = n; this.chunks.instanceMatrix.needsUpdate = true; }
    for (const r of this.rings) { if (!r.m.visible) continue; r.t += dt; const u = r.t / r.T; if (u >= 1) { r.m.visible = false; continue; } const e = 1 - (1 - u) * (1 - u); r.m.scale.setScalar(Math.max(0.01, r.R * e)); r.m.material.opacity = r.op * (1 - u); }
    for (const l of this.lights) { if (l.T <= 0) continue; l.t += dt; const u = l.t / l.T; l.l.intensity = u >= 1 ? 0 : l.I * (1 - u) * (1 - u); if (u >= 1) l.T = 0; }
    this.shake = Math.max(0, this.shake - dt * (1.2 + this.shake * 2.2)); this.flash = Math.max(0, this.flash - dt * (0.5 + this.flash * 0.6));
  }
}
