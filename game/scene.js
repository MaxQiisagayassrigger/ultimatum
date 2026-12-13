// game/scene.js — the battlefield as a soldier sees it: valley, river, two cities, armies, sky, light and lens.
// The simulation works in its own units; one of them is S metres here. This file reads the simulation and never writes to it.

import * as THREE from './three.js';
import { EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass } from './three.js';
import { CELL, GW, GH, WORLD_W, WORLD_H, B, U, TEAMS, ICBM, FACTIONS } from './data.js';
import { riverCenter, curMap, T_WATER, T_TREE, T_RIM, T_BANK } from './sim.js';
import { buildingModel, unitModels, treeGeo, bridgeGeo, gateGeo, rubbleGeo, soldierGeo, soldierGeoFar, planeGeo, gloss, Geo } from './models.js';
import { FX } from './fx.js';

export const S = 4;                      // metres per simulation unit
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
function h2(x, y) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vn(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(h2(xi, yi), h2(xi + 1, yi), u), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v); }
function fbm(x, y) { return vn(x, y) * 0.5 + vn(x * 2.1, y * 2.1) * 0.25 + vn(x * 4.3, y * 4.3) * 0.125 + vn(x * 8.7, y * 8.7) * 0.0625; }
function angLerp(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

// One look: the last hour of daylight, low red sun through the haze of a city at war.
// How a battlefield is lit and coloured. ground = grass, grass, dry patches, bank; tree tints the foliage; treeK thins the scenery trees.
const LOOKS = {
  dusk:     { sun: 0xffb27c, sunI: 3.9, dir: [-0.76, 0.25, 0.36], sky: 0x9db6ff, gnd: 0x4a3f3c, hemI: 1.25, fog: 0x9a8590, fogD: 0.00115, top: [0.05, 0.12, 0.4], hor: [1.0, 0.42, 0.14], anti: [0.2, 0.25, 0.46], cl: [1.25, 0.58, 0.27], ca: [0.4, 0.3, 0.4], cd: [0.11, 0.11, 0.2], cov: 0.47, glow: 1.25, exp: 1.08, lamps: 1, ground: [0x4f7434, 0x6e8f42, 0x8c8a4c, 0xa59873], tree: [1, 1, 1], treeK: 1 },
  summer:   { sun: 0xfff2dc, sunI: 4.3, dir: [-0.38, 0.84, 0.38], sky: 0xa8c8ff, gnd: 0x6a6048, hemI: 1.3, fog: 0xb4cde6, fogD: 0.0007, top: [0.09, 0.26, 0.74], hor: [0.5, 0.68, 0.95], anti: [0.46, 0.64, 0.92], cl: [1.5, 1.48, 1.42], ca: [1.3, 1.32, 1.38], cd: [0.5, 0.56, 0.68], cov: 0.56, glow: 0.3, exp: 0.92, lamps: 0, ground: [0x5a8a38, 0x86a048, 0xa8a455, 0xb5a87a], tree: [1.05, 1.1, 1], treeK: 1 },
  desert:   { sun: 0xffcf9a, sunI: 4.3, dir: [-0.66, 0.4, 0.5], sky: 0xc8d4f0, gnd: 0x8a6f4a, hemI: 1.15, fog: 0xd6b48a, fogD: 0.0011, top: [0.14, 0.3, 0.62], hor: [0.98, 0.64, 0.33], anti: [0.56, 0.52, 0.56], cl: [1.4, 0.9, 0.55], ca: [0.85, 0.72, 0.68], cd: [0.42, 0.36, 0.38], cov: 0.62, glow: 0.6, exp: 0.98, lamps: 0, ground: [0xb8965c, 0xc9aa70, 0xa98850, 0xd0b888], tree: [1.5, 1.05, 0.6], treeK: 0.25 },
  overcast: { sun: 0xd8dce4, sunI: 1.5, dir: [-0.4, 0.72, 0.42], sky: 0xc4ccd8, gnd: 0x4c4a46, hemI: 1.9, fog: 0xa3aab0, fogD: 0.0019, top: [0.38, 0.41, 0.46], hor: [0.6, 0.62, 0.64], anti: [0.58, 0.6, 0.63], cl: [0.78, 0.8, 0.83], ca: [0.74, 0.76, 0.8], cd: [0.27, 0.29, 0.33], cov: 0.22, glow: 0.85, exp: 1.04, lamps: 0, ground: [0x4a6234, 0x5e7240, 0x6f6a44, 0x8a8468], tree: [1.5, 0.95, 0.55], treeK: 1 },
  winter:   { sun: 0xeaf0ff, sunI: 2.0, dir: [-0.5, 0.52, 0.42], sky: 0xcfdcf0, gnd: 0x8a93a0, hemI: 1.9, fog: 0xc2ccd8, fogD: 0.0023, top: [0.46, 0.52, 0.62], hor: [0.76, 0.8, 0.86], anti: [0.72, 0.77, 0.84], cl: [0.96, 0.98, 1.0], ca: [0.9, 0.93, 0.97], cd: [0.48, 0.52, 0.58], cov: 0.25, glow: 1.0, exp: 0.96, lamps: 0, ground: [0xdfe6ee, 0xcfd8e2, 0xc3ccd6, 0xd8dde4], tree: [0.42, 0.58, 0.56], treeK: 1, snow: 1 },
  night:    { sun: 0x9db4ff, sunI: 1.0, dir: [0.42, 0.66, -0.32], sky: 0x34467a, gnd: 0x12151e, hemI: 1.25, fog: 0x0a0f1e, fogD: 0.0011, top: [0.004, 0.008, 0.03], hor: [0.02, 0.035, 0.08], anti: [0.015, 0.025, 0.06], cl: [0.09, 0.11, 0.18], ca: [0.05, 0.06, 0.11], cd: [0.008, 0.01, 0.025], cov: 0.5, glow: 2.3, exp: 1.3, lamps: 1, ground: [0x4f7434, 0x6e8f42, 0x8c8a4c, 0xa59873], tree: [0.85, 0.9, 1], treeK: 1, stars: 1 },
};
let LOOK = LOOKS.dusk;
export const TRACER = [[8, 4.6, 1.5], [2.2, 6.5, 8]];
const FORM = { rifle: [[1.5, 1.4], [-1.4, 1.2], [1.3, -1.6], [-1.2, -1.4]], bazooka: [[0.7, 1.3], [-0.6, -1.2]], flame: [[0.8, 1.2], [-0.7, -1.1]], mortar: [[0.9, 1.0], [-0.8, -0.9]], hero: [[0, 0]] };
const KIND = { bazooka: 'bazooka', flame: 'flamer' };      // which soldier model a squad wears; everyone else carries a rifle
const MUZZLE = { tmg: [0.5, 1.26], sam: [0.7, 1.5], mbt: [3.3, 0.84], tank: [1.8, 0.86], arty: [2.2, 2.0], rocket: [0.3, 1.5], turret: [1.1, 0.82], cannon: [1.7, 1.02], heavy: [2.5, 0.98], atgun: [1.2, 0.3], howitzer: [1.2, 1.0], battery: [2.4, 2.0] };
const VS = 0.8, VS0 = VS;                // vehicles are drawn a little smaller than the old top-down game drew them

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.9 }, uFlash: { value: 0 }, uHurt: { value: 0 }, uTime: { value: 0 }, uGrain: { value: 0.03 }, uWater: { value: 0 }, uScope: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uFlash, uHurt, uTime, uGrain, uWater, uScope; varying vec2 vUv;
    void main(){ vec2 q = vUv - 0.5; float r2 = dot(q, q); float ca = 0.0012 + uHurt * 0.005;
      vec3 c = vec3(texture2D(tDiffuse, vUv + q * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - q * ca).b);
      c *= 1.0 - r2 * (uVig + uScope * 1.6);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, vec3(l), 0.1); c *= vec3(1.05, 0.99, 0.93);
      c = mix(c, vec3(l * 1.3, l * 0.22, l * 0.16), uHurt * smoothstep(0.03, 0.4, r2));
      c = mix(c, c * vec3(0.3, 0.62, 0.8) + vec3(0.0, 0.02, 0.04), uWater);
      float g = fract(sin(dot(vUv * vec2(1731.0, 977.0) + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; c += g * uGrain * (0.35 + l);
      c += uFlash * vec3(9.0, 8.4, 7.2); gl_FragColor = vec4(max(c, 0.0), 1.0); }`,
};

// Adds world-space grain, weathering and ground grime to a lit material, so flat-coloured walls and fields hold up at arm's length.
function weather(mat, noise, kind) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noise };
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wpD = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpD = instanceMatrix * wpD;
        #endif
        vWp = (modelMatrix * wpD).xyz; }`);
    const body = kind === 'ground' ? `
      { float n1 = texture2D(uNoise, vWp.xz * 0.013).r, n2 = texture2D(uNoise, vWp.xz * 0.09 + 0.3).r, n3 = texture2D(uNoise, vWp.xz * 0.61).r, n4 = texture2D(uNoise, vWp.xz * 2.7).r;
        float dist = length(vWp - cameraPosition), nearK = smoothstep(90.0, 8.0, dist);
        float gk = smoothstep(30.0, 2.5, dist);
        diffuseColor.rgb *= 0.86 + 0.16 * n1 + 0.1 * n2 + nearK * (0.3 * n3 + 0.3 * n4 - 0.3) + gk * ((hsh(floor(vWp.xz * vec2(47.0, 35.0))) - 0.5) * 0.34 + (hsh(floor(vWp.xz * 11.0 + 3.7)) - 0.5) * 0.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.14, 1.04, 0.78), smoothstep(0.55, 0.8, n2) * 0.4); }` : kind === 'road' ? `
      { float n3 = texture2D(uNoise, vWp.xz * 0.37).r, n4 = texture2D(uNoise, vWp.xz * 2.1).r, n1 = texture2D(uNoise, vWp.xz * 0.045).r;
        float gk = smoothstep(26.0, 2.0, length(vWp - cameraPosition));
        diffuseColor.rgb *= 0.62 + 0.3 * n1 + 0.3 * n3 + 0.22 * n4 + gk * (hsh(floor(vWp.xz * 53.0)) - 0.5) * 0.3; }` : `
      { float n2 = texture2D(uNoise, vWp.xz * 0.07 + vWp.y * 0.05).r, n3 = texture2D(uNoise, vec2(vWp.x + vWp.z, vWp.y) * 0.42).r, n4 = texture2D(uNoise, vec2(vWp.x - vWp.z, vWp.y * 1.3) * 1.9).r;
        float streak = texture2D(uNoise, vec2((vWp.x + vWp.z) * 0.55, vWp.y * 0.035)).r;
        float gk = smoothstep(22.0, 2.0, length(vWp - cameraPosition));
        diffuseColor.rgb *= (0.7 + 0.28 * n2 + 0.2 * n3 + 0.16 * n4 + gk * (hsh(floor(vec2(vWp.x + vWp.z, vWp.y) * 57.0)) - 0.5) * 0.12) * (0.84 + 0.2 * streak);
        diffuseColor.rgb *= mix(0.66, 1.0, smoothstep(0.0, 2.6, vWp.y)); }`;
    sh.fragmentShader = 'uniform sampler2D uNoise; varying vec3 vWp;\nfloat hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + body);
    if (kind === 'ground') sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float e = 0.35; float a = texture2D(uNoise, vWp.xz * 0.31).r, bx = texture2D(uNoise, (vWp.xz + vec2(e, 0.0)) * 0.31).r, bz = texture2D(uNoise, (vWp.xz + vec2(0.0, e)) * 0.31).r;
        float k = smoothstep(140.0, 10.0, length(vWp - cameraPosition)) * 0.4; normal = normalize(normal + (viewMatrix * vec4((a - bx) * k, 0.0, (a - bz) * k, 0.0)).xyz); }`);
  };
  return mat;
}

export class Battlefield {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas; this.quality = quality; this.time = 0; this.me = 0; this.seat = 0; this.sim = null; this.myHero = 0; this.hurtFrom = null;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'low', powerPreference: 'high-performance', alpha: false });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMappingExposure = LOOK.exp;
    r.shadowMap.enabled = quality !== 'low'; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(LOOK.fog, LOOK.fogD);
    this.camera = new THREE.PerspectiveCamera(74, 1, 0.12, 7600); this.camera.rotation.order = 'YXZ';
    this.W = new THREE.Group(); this.W.scale.setScalar(S); this.scene.add(this.W);
    this.sunDir = new THREE.Vector3().fromArray(LOOK.dir).normalize();
    this.sun = new THREE.DirectionalLight(LOOK.sun, LOOK.sunI); this.sun.castShadow = quality !== 'low';
    const sh = this.sun.shadow; sh.mapSize.set(quality === 'high' ? 4096 : 2048, quality === 'high' ? 4096 : 2048); sh.bias = -0.0004; sh.normalBias = 0.12; sh.camera.near = 1; sh.camera.far = 1400;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(LOOK.sky, LOOK.gnd, LOOK.hemI); this.scene.add(this.hemi);
    this.fx = new FX(this.scene, (x, z) => this.groundY(x, z));
    const noise = this.noise = this.fx.env.uNoise.value;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uAnti: { value: new THREE.Color() }, uCL: { value: new THREE.Color() }, uCA: { value: new THREE.Color() }, uCD: { value: new THREE.Color() }, uCov: { value: 0.47 }, uStars: { value: 0 }, uTop: { value: new THREE.Color(0.05, 0.12, 0.4) }, uHor: { value: new THREE.Color(1.0, 0.42, 0.14) }, uSunCol: { value: new THREE.Color(LOOK.sun) }, uSun: { value: this.sunDir.clone() }, uNoise: { value: noise }, uTime: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 uTop, uHor, uSunCol, uSun, uAnti, uCL, uCA, uCD; uniform sampler2D uNoise; uniform float uTime, uCov, uStars;
        float hs3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.0); float s = max(dot(d, uSun), 0.0);
          float az = dot(normalize(d.xz + vec2(1e-5)), normalize(uSun.xz)) * 0.5 + 0.5;
          vec3 hor = mix(uAnti, uHor, pow(az, 1.7));
          vec3 c = mix(hor, uTop, pow(h, 0.5));
          c += uSunCol * (pow(s, 5.0) * 0.35 + pow(s, 36.0) * 0.8) * exp(-h * 2.0);
          c += uSunCol * (smoothstep(0.9992, 0.9997, s) * 30.0 + pow(s, 900.0) * 6.0);
          if (uStars > 0.0) { vec3 g = floor(d * 190.0); c += uStars * step(0.9975, hs3(g)) * (0.4 + 2.2 * hs3(g + 7.0)) * smoothstep(0.02, 0.3, h); }
          vec2 p = d.xz / (h + 0.11); float t = uTime * 0.004;
          float cl = texture2D(uNoise, p * 0.07 + vec2(t, t * 0.4)).r * 0.6 + texture2D(uNoise, p * 0.23 - vec2(t * 1.7, 0.0)).r * 0.3 + texture2D(uNoise, p * 0.71 + t).r * 0.16;
          float cov = smoothstep(uCov, uCov + 0.25, cl) * smoothstep(0.0, 0.1, h);
          float core = smoothstep(0.55, 0.9, cl);
          vec3 lit = mix(uCA, uCL, pow(az, 1.4)) * (0.55 + 0.9 * exp(-h * 2.6)) + uSunCol * pow(s, 4.0) * 0.6 * dot(uCL, vec3(0.5));
          vec3 cc = mix(lit, uCD + hor * 0.12, core * (0.5 + 0.5 * smoothstep(0.0, 0.6, h)));
          c = mix(c, cc, cov * 0.94); c = mix(c, hor * 0.95, exp(-h * 22.0) * 0.75);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
    this.matBody = weather(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }), noise, 'wall');
    this.matGround = weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), noise, 'ground');
    this.matUnit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05, envMapIntensity: 0.28 });
    this.matUnit.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float mask;\n' + sh.vertexShader.replace('#include <color_vertex>', `vColor = color;
        #ifdef USE_INSTANCING_COLOR
        { float lk = min(1.0, dot(instanceColor.xyz, vec3(2.4))); vColor *= mix(vec3(lk * lk), instanceColor.xyz, step(0.5, mask) * step(mask, 1.5)); }
        #endif`);
      gloss(sh, 0.4, 0.5);
    };
    this.matGlow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); this.matGlow.color.setScalar(LOOK.glow);
    this.matGlow.onBeforeCompile = (sh) => {
      sh.uniforms.uNoise = { value: noise };
      sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform sampler2D uNoise; varying vec3 vWp;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { float u = vWp.x + vWp.z; vec2 pane = abs(fract(vec2(u * 0.95, vWp.y * 0.95)) - 0.5);
          float frame = smoothstep(0.5, 0.455, max(pane.x, pane.y));
          float room = texture2D(uNoise, vec2(u * 0.13, vWp.y * 0.21)).r;
          diffuseColor.rgb *= (0.12 + 0.88 * frame) * (0.45 + 1.1 * room) * mix(1.15, 0.75, fract(vWp.y * 0.95)); }`);
    };
    this.bv = new Map(); this.uv = new Map(); this.mv = new Map(); this.rubble = []; this.wrecks = []; this.crashes = []; this.sinking = []; this.fallen = []; this.bridges = []; this.treeGrid = new Map(); this.rm = [null, null];
    this.map = new THREE.Group(); this.W.add(this.map); this.cityG = new THREE.Group(); this.W.add(this.cityG);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color(); this._Y = new THREE.Vector3(0, 1, 0); this._Z = new THREE.Vector3(0, 0, 1);
    this.buildPools();
    // the weapon in your hands is drawn over the world by its own little camera so it never pokes through a wall
    this.vmScene = new THREE.Scene(); this.vmCam = new THREE.PerspectiveCamera(52, 1, 0.02, 10);
    this.vmSun = new THREE.DirectionalLight(LOOK.sun, LOOK.sunI * 0.8); this.vmScene.add(this.vmSun, new THREE.HemisphereLight(LOOK.sky, LOOK.gnd, LOOK.hemI * 1.1));
    this.vmFlash = new THREE.PointLight(0xffb060, 0, 3, 2); this.vmFlash.position.set(0.1, -0.05, -0.9); this.vmScene.add(this.vmFlash);
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 2 });
    this.composer = new EffectComposer(r, rt); this.composer.addPass(new RenderPass(this.scene, this.camera));
    const vp = this.vmPass = new RenderPass(this.vmScene, this.vmCam); vp.clear = false; vp.clearDepth = true; this.composer.addPass(vp);
    // a white-hot pixel can overflow the half-float frame; tame it before the bloom spreads it
    this.composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: GRADE.vertexShader,
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; c.r = c.r >= 0.0 ? min(c.r, 48.0) : 0.0; c.g = c.g >= 0.0 ? min(c.g, 48.0) : 0.0; c.b = c.b >= 0.0 ? min(c.b, 48.0) : 0.0; gl_FragColor = vec4(c, 1.0); }' }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.55, 1.0); this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GRADE); this.composer.addPass(this.grade); this.composer.addPass(new OutputPass());
    this.post = quality !== 'low';
    this.hemiCol = new THREE.Color(); this.vmHemi = this.vmScene.children[1]; this.cloth = [FACTIONS.west.cloth, FACTIONS.east.cloth]; this.paint = [FACTIONS.west.paint, FACTIONS.east.paint];
    this.envMats = [this.matUnit]; this.lod2 = quality === 'low' ? 30 * 30 : quality === 'high' ? 85 * 85 : 60 * 60;
    this.planes = []; this.later = []; this.planeGeo = planeGeo(); this.planeMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x7b8463, roughness: 0.7, metalness: 0.1, envMapIntensity: 0.5 }); this.envMats.push(this.planeMat);
    this.setLook('dusk');
  }
  // Light, sky, haze and colour for one of the looks above. The ground and trees take theirs when the map is next built.
  setLook(key) {
    LOOK = LOOKS[key] || LOOKS.dusk; this.lookKey = LOOKS[key] ? key : 'dusk'; const L = LOOK, u = this.sky.material.uniforms;
    this.sun.color.set(L.sun); this.sun.intensity = L.sunI; this.sunDir.fromArray(L.dir).normalize(); this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.gnd); this.hemi.intensity = L.hemI;
    this.scene.fog.color.set(L.fog); this.scene.fog.density = L.fogD; this.renderer.toneMappingExposure = L.exp; this.matGlow.color.setScalar(L.glow);
    u.uTop.value.fromArray(L.top); u.uHor.value.fromArray(L.hor); u.uAnti.value.fromArray(L.anti); u.uCL.value.fromArray(L.cl); u.uCA.value.fromArray(L.ca); u.uCD.value.fromArray(L.cd); u.uCov.value = L.cov; u.uStars.value = L.stars ? 1 : 0; u.uSunCol.value.set(L.sun); u.uSun.value.copy(this.sunDir);
    this.vmSun.color.set(L.sun); this.vmSun.intensity = Math.max(1.2, L.sunI * 0.8); this.vmHemi.color.set(L.sky); this.vmHemi.groundColor.set(L.gnd); this.vmHemi.intensity = L.hemI * 1.1;
    this.hemiCol.set(L.sky).multiplyScalar(0.42 * L.hemI / 1.25).add(this._c.set(L.gnd).multiplyScalar(0.2));
    if (this.lampBulbs) { const k = L.lamps ? 1 : 0.12; this.lampBulbs.material.color.setRGB(1.9 * k, 1.25 * k, 0.55 * k); this.lampPools.visible = !!L.lamps; }
    if (this.water) { const w = this.water.material.uniforms; w.uSun.value.copy(this.sunDir); w.uSunCol.value.set(L.sun); w.uSky.value.fromArray(L.hor).lerp(this._c.fromArray(L.top), 0.5); }
    this.buildEnv();
  }
  // A small picture of the sky and ground that steel, glass and paint reflect.
  buildEnv() {
    const L = LOOK, R = 40, g = new THREE.SphereGeometry(R, 24, 12), pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3), gd = this._c.set(L.gnd);
    for (let i = 0; i < n; i++) {
      const y = pos.getY(i) / R, k = y >= 0 ? Math.pow(y, 0.55) : Math.min(1, -y * 5);
      for (let c = 0; c < 3; c++) { const hor = Math.min(3, L.hor[c]), to = y >= 0 ? Math.min(3, L.top[c]) : (c === 0 ? gd.r : c === 1 ? gd.g : gd.b) * 0.55; col[i * 3 + c] = hor + (to - hor) * k; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sc = new THREE.Scene(); sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
    if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const old = this.envRT; this.envRT = this.pmrem.fromScene(sc, 0.03); if (old) old.dispose(); g.dispose(); sc.children[0].material.dispose();
    this.env = this.envRT.texture; for (const m of this.envMats) { m.envMap = this.env; m.needsUpdate = true; }
  }

  setQuality(q) {
    this.quality = q; this.post = q !== 'low'; const on = q !== 'low'; this.lod2 = q === 'low' ? 30 * 30 : q === 'high' ? 85 * 85 : 60 * 60;
    this.renderer.shadowMap.enabled = on; this.sun.castShadow = on; const n = q === 'high' ? 4096 : 2048;
    if (this.sun.shadow.mapSize.x !== n) { this.sun.shadow.mapSize.set(n, n); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.scene.traverse(o => { if (o.material && o.material.isMeshStandardMaterial) o.material.needsUpdate = true; });
    if (this.w) this.resize(this.w, this.h);
  }
  resize(w, h) {
    const pr = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : this.quality === 'medium' ? 1.25 : 1);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.camera.aspect = this.vmCam.aspect = w / h; this.camera.updateProjectionMatrix(); this.vmCam.updateProjectionMatrix(); this.w = w; this.h = h;
  }

  // ------------------------------------------------------------------ ground truth for anything that walks or flies (metres)
  groundY(x, z) {
    for (const b of this.bridges) if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) return b[4];
    return this.height(x / S, z / S) * S;
  }
  get waterY() { return curMap().water || curMap().sea || curMap().sea2 ? -0.32 * S : -999; }
  // how high an aircraft is, in metres: its cruising height, or wherever the player flying it has taken it
  airY(v) { return v.drv && v.fy > 0 ? v.fy : U[v.t].alt * S; }

  // ------------------------------------------------------------------ pools
  soldierMaterial(depth, far) {
    const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }) : new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: !!far, roughness: 0.84, metalness: 0.0 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = `attribute float part; attribute float mask; attribute vec4 anim; attribute vec3 tint;
        vec2 rot2(vec2 p, vec2 pv, float a) { float c = cos(a), s = sin(a); vec2 d = p - pv; return pv + vec2(d.x * c - d.y * s, d.x * s + d.y * c); }
        void pose(inout vec3 p, float k) {      // k 1 moves a point; k 0 only turns a direction (for normals)
          float run = anim.y, ph = anim.x, sw = sin(ph) * 0.62 * run; vec2 hip = vec2(0.0, 0.93) * k;
          if (part > 0.5 && part < 2.5) {
            float leg = part < 1.5 ? 1.0 : -1.0, a = sw * leg + anim.w * (leg > 0.0 ? 1.25 : -0.12);
            if (fract(part) > 0.1) p.xy = rot2(p.xy, vec2(0.0, 0.5) * k, -(max(0.0, leg * cos(ph)) * 1.15 * run + anim.w * 1.3));
            p.xy = rot2(p.xy, hip, a);
          } else {
            if (part > 2.5) p.xy = rot2(p.xy, vec2(0.02, 1.42) * k, mix(-0.5 + sw * 0.16, 0.1, anim.z));
            p.xy = rot2(p.xy, hip, -0.2 * run * (1.0 - anim.z * 0.5));
            p.y += abs(cos(ph)) * 0.05 * run * k;
          }
          p.y -= 0.36 * anim.w * k;
        }
        ` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n pose(transformed, 1.0);').replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb *= mix(vec3(1.0), tint, step(0.5, mask) * step(mask, 1.5));');
      if (!depth) { if (!far) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n pose(objectNormal, 0.0);'); gloss(sh, 0.42, 0.3); }
    };
    return m;
  }
  buildPools() {
    const um = this.um = unitModels(); this.pool = {};
    for (const k of Object.keys(um)) {
      const cap = um[k].air || um[k].ship ? 36 : 110, p = this.pool[k] = { n: 0, hn: 0, cap };
      p.body = new THREE.InstancedMesh(um[k].body, this.matUnit, cap); p.body.count = 0; p.body.castShadow = true; p.body.receiveShadow = true; p.body.frustumCulled = false; this.W.add(p.body);
      p.head = new THREE.InstancedMesh(um[k].head, this.matUnit, cap * Math.max(1, um[k].heads ? um[k].heads.length : 1)); p.head.count = 0; p.head.castShadow = true; p.head.frustumCulled = false; this.W.add(p.head);
    }
    const sm = this.soldierMaterial(false, false), sf = this.soldierMaterial(false, true), sd = this.soldierMaterial(true); this.sold = {};
    // each kind of soldier twice: the Blender model up close, and a few dozen triangles for the far distance
    for (const [k, kind, far, cap] of [['rifle', 'rifle', 0, 200], ['bazooka', 'bazooka', 0, 90], ['flamer', 'flamer', 0, 60], ['rifleFar', 'rifle', 1, 560], ['bazookaFar', 'bazooka', 1, 240], ['flamerFar', 'flamer', 1, 120]]) {
      const g = far ? soldierGeoFar(kind === 'bazooka') : soldierGeo(kind), anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      g.setAttribute('anim', anim); g.setAttribute('tint', tint);
      const mesh = new THREE.InstancedMesh(g, far ? sf : sm, cap); mesh.customDepthMaterial = sd; mesh.count = 0; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; this.scene.add(mesh);
      this.sold[k] = { mesh, n: 0, anim, tint, cap };
    }
    this.hit = new Float32Array(900 * 6); this.hitN = 0; this.vhit = []; this.zoneFx = [];
    { const mg = new THREE.CylinderGeometry(0.17, 0.19, 0.07, 12); this.mineMesh = new THREE.InstancedMesh(mg, new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.3 }), 40); this.mineMesh.count = 0; this.mineMesh.frustumCulled = false; this.mineMesh.receiveShadow = true; this.scene.add(this.mineMesh); }
    this.rubbleMesh = new THREE.InstancedMesh(rubbleGeo(), this.matBody, 220); this.rubbleMesh.count = 0; this.rubbleMesh.frustumCulled = false; this.rubbleMesh.castShadow = this.rubbleMesh.receiveShadow = true; this.W.add(this.rubbleMesh);
    const T = 64, cv = document.createElement('canvas'); cv.width = cv.height = T * 12; const c = cv.getContext('2d'); c.scale(3, 3);
    for (let m = 0; m < 16; m++) {
      const ox = (m % 4) * T, oy = (m >> 2) * T; c.fillStyle = '#3a3c3f'; c.fillRect(ox, oy, T, T);
      for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${rnd(0.03, 0.09)})`; c.fillRect(ox + rnd(T - 1), oy + rnd(T - 1), rnd(0.3, 1.1), rnd(0.3, 1.1)); }
      c.fillStyle = '#9b988d'; const k = 8;
      if (!(m & 1)) c.fillRect(ox, oy, T, k); if (!(m & 4)) c.fillRect(ox, oy + T - k, T, k); if (!(m & 8)) c.fillRect(ox, oy, k, T); if (!(m & 2)) c.fillRect(ox + T - k, oy, k, T);
      c.fillRect(ox, oy, k, k); c.fillRect(ox + T - k, oy, k, k); c.fillRect(ox, oy + T - k, k, k); c.fillRect(ox + T - k, oy + T - k, k, k);
      c.fillStyle = '#d9d1a8'; const bits = (m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0) + (m & 8 ? 1 : 0);
      if (bits <= 2) { for (let d = 4; d < T / 2; d += 16) { if (m & 1) c.fillRect(ox + T / 2 - 1.5, oy + T / 2 - d - 8, 3, 8); if (m & 4) c.fillRect(ox + T / 2 - 1.5, oy + T / 2 + d, 3, 8); if (m & 8) c.fillRect(ox + T / 2 - d - 8, oy + T / 2 - 1.5, 8, 3); if (m & 2) c.fillRect(ox + T / 2 + d, oy + T / 2 - 1.5, 8, 3); } }
      else { c.fillStyle = 'rgba(230,225,200,0.75)'; if (m & 1) for (let i = 0; i < 4; i++) c.fillRect(ox + 12 + i * 11, oy + 2, 6, 5); if (m & 4) for (let i = 0; i < 4; i++) c.fillRect(ox + 12 + i * 11, oy + T - 7, 6, 5); if (m & 8) for (let i = 0; i < 4; i++) c.fillRect(ox + 2, oy + 12 + i * 11, 5, 6); if (m & 2) for (let i = 0; i < 4; i++) c.fillRect(ox + T - 7, oy + 12 + i * 11, 5, 6); }
    }
    const rt = new THREE.CanvasTexture(cv); rt.colorSpace = THREE.SRGBColorSpace; rt.anisotropy = 8;
    this.roadMesh = new THREE.Mesh(new THREE.BufferGeometry(), weather(new THREE.MeshStandardMaterial({ map: rt, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), this.noise, 'road'));
    this.roadMesh.receiveShadow = true; this.roadMesh.frustumCulled = false; this.W.add(this.roadMesh); this.roadVer = -1;
    const lp = new THREE.CylinderGeometry(0.035, 0.045, 1.5, 5); lp.translate(0, 0.75, 0);
    this.lampPosts = new THREE.InstancedMesh(lp, new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.7 }), 420); this.lampPosts.count = 0; this.lampPosts.frustumCulled = false; this.W.add(this.lampPosts);
    const lb = new THREE.BoxGeometry(0.2, 0.09, 0.2); lb.translate(0, 1.53, 0);
    this.lampBulbs = new THREE.InstancedMesh(lb, new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), 420); this.lampBulbs.count = 0; this.lampBulbs.frustumCulled = false; this.W.add(this.lampBulbs);
    const gl = new THREE.PlaneGeometry(2, 2); gl.rotateX(-Math.PI / 2);
    const cv2 = document.createElement('canvas'); cv2.width = cv2.height = 64; const c2 = cv2.getContext('2d'), gr = c2.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c2.fillStyle = gr; c2.fillRect(0, 0, 64, 64);
    this.lampPools = new THREE.InstancedMesh(gl, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv2), color: new THREE.Color(1.5, 0.95, 0.42), transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), 420);
    this.lampPools.count = 0; this.lampPools.frustumCulled = false; this.lampPools.renderOrder = 3; this.W.add(this.lampPools);
    this.lampBulbs.material.color.setRGB(1.9, 1.25, 0.55);
    const mg = new THREE.Group(); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.2, 10), new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.5 })); const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.3, 10), new THREE.MeshStandardMaterial({ color: 0xb5372c, roughness: 0.5 })); nose.position.y = 2.75;
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.7), body.material); f.position.set(Math.cos(i * Math.PI / 2) * 0.55, -1.7, Math.sin(i * Math.PI / 2) * 0.55); f.rotation.y = -i * Math.PI / 2; mg.add(f); }
    mg.add(body, nose); this.missileProto = mg;
  }

  // ------------------------------------------------------------------ the valley
  height(x, z) {
    const M = curMap(), rc = riverCenter(z / CELL - 0.5) * CELL, d = Math.abs(x - rc) / CELL;
    let h = M.water ? -1.6 * sstep(2.75, 1.25, d) : 0;
    let sea = M.sea ? sstep((M.sea + 1.4) * CELL, (M.sea - 2.4) * CELL, x) : 0;      // 1 out at sea, 0 up the beach
    if (M.sea2) sea = Math.max(sea, sstep((M.sea2[0] - 1.4) * CELL, (M.sea2[0] + 2.4) * CELL, x) * sstep((M.sea2[1] + 2.4) * CELL, (M.sea2[1] - 1.4) * CELL, x));      // a strait across the middle
    const land = 1 - sea;
    const ex = Math.max(0, -x, x - WORLD_W), ez = Math.max(0, -z, z - WORLD_H), e = Math.hypot(ex, ez);
    if (e > 0) h += (0.9 + Math.pow(Math.min(1, e / 80), 1.15) * (7 + 26 * fbm(x * 0.021 + 3, z * 0.021 + 9))) * sstep(2.6, 9, d) * land;
    else { const di = Math.min(x, WORLD_W - x, z, WORLD_H - z); if (di < 4) h += (1 - di / 4) * (1 - di / 4) * 0.9 * sstep(2.6, 6, d) * land; }
    if (sea > 0) h -= 1.7 * sea;
    if (M.hill) { const dx = x - M.hill[0] * CELL, dz = z - M.hill[1] * CELL, q = (dx * dx + dz * dz) / (M.hill[2] * CELL * M.hill[2] * CELL); if (q < 1) h += M.hill[3] * (1 - q) * (1 - q); }
    if (M.mud) h -= 0.07 * sstep(0.55, 0.75, fbm(x * 0.35 + 7, z * 0.35 + 3)) * sstep(38, 16, Math.abs(x - WORLD_W / 2));       // shell holes across no man's land
    return h;
  }
  buildMap(sim) {
    const old = this.map; this.W.remove(old); old.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    const M = this.map = new THREE.Group(); this.W.add(M);
    const terr = sim.terr, PAD = 110, W = WORLD_W + PAD * 2, H = WORLD_H + PAD * 2, nx = Math.round(W / 1.3), nz = Math.round(H / 1.3);
    const g = new THREE.PlaneGeometry(W, H, nx, nz); g.rotateX(-Math.PI / 2); g.translate(WORLD_W / 2, 0, WORLD_H / 2);
    const P = g.attributes.position, col = new Float32Array(P.count * 3), uv = g.attributes.uv;
    const GP = LOOK.ground, wet = curMap().water, MP = curMap(), cMud = new THREE.Color(0x4a3f31), cG1 = new THREE.Color(GP[0]), cG2 = new THREE.Color(GP[1]), cDry = new THREE.Color(GP[2]), cSand = new THREE.Color(GP[3]), cBed = new THREE.Color(0x4d5843), cFor = new THREE.Color(0x3b5a2c), cRock = new THREE.Color(0x7f7a6e), c = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), h = this.height(x, z); P.setY(i, h);
      const rc = riverCenter(z / CELL - 0.5) * CELL, d = Math.abs(x - rc) / CELL, inside = x >= 0 && x < WORLD_W && z >= 0 && z < WORLD_H;
      c.copy(cG1).lerp(cG2, fbm(x * 0.06 + 10, z * 0.06));
      c.lerp(cDry, sstep(0.5, 0.72, fbm(x * 0.014 + 50, z * 0.014 + 50)) * 0.7);
      if (inside) { const t = terr[Math.floor(z / CELL) * GW + Math.floor(x / CELL)]; if (t === T_TREE || t === T_RIM) c.multiplyScalar(0.72); else if (t === T_BANK) c.lerp(cDry, 0.3); }
      if (wet) { c.lerp(cSand, sstep(4.6, 2.5, d) * 0.85); if (h < -0.35) c.lerp(cBed, sstep(-0.35, -1.0, h)); }
      if (MP.sea) { c.lerp(cSand, sstep((MP.sea + 15) * CELL, (MP.sea + 7) * CELL, x) * 0.92); if (h < -0.35) c.lerp(cBed, sstep(-0.35, -1.2, h)); }
      if (MP.sea2) { const ds = Math.min(Math.abs(x - MP.sea2[0] * CELL), Math.abs(x - (MP.sea2[1] + 1) * CELL)); c.lerp(cSand, sstep(15, 5, ds) * 0.92); if (h < -0.35) c.lerp(cBed, sstep(-0.35, -1.2, h)); }
      if (MP.mud && inside) c.lerp(cMud, sstep(44, 14, Math.abs(x - WORLD_W / 2)) * (0.55 + 0.4 * fbm(x * 0.2, z * 0.2)));
      if (MP.town && inside) c.lerp(cMud, 0.35 * fbm(x * 0.12 + 4, z * 0.12)).lerp(cRock, 0.3);
      if (h > 1.5 && !LOOK.snow) { c.lerp(cFor, sstep(1.5, 6, h) * (LOOK.treeK < 1 ? 0.15 : 0.8)); c.lerp(cRock, sstep(13, 24, h) * 0.85); }
      c.multiplyScalar(0.9 + 0.2 * h2(i, 7));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; uv.setXY(i, x / 7, z / 7);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const ground = new THREE.Mesh(g, this.matGround); ground.receiveShadow = true; M.add(ground);
    // river
    const wg = new THREE.PlaneGeometry(70, H, 1, 1); wg.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, new THREE.ShaderMaterial({
      transparent: true, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uDeep: { value: new THREE.Color(0x16566c) }, uSky: { value: new THREE.Color() } }]),
      vertexShader: `varying vec3 vW;
        #include <fog_pars_vertex>
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uTime; uniform vec3 uSun, uSunCol, uDeep, uSky; varying vec3 vW;
        #include <fog_pars_fragment>
        void main(){ vec2 p = vW.xz; float t = uTime;
          float a = sin(p.x * 1.3 + t * 1.1) * cos(p.y * 0.9 - t * 0.7) * 0.5 + sin(p.x * 2.9 - t * 1.6 + p.y * 2.3) * 0.3 + sin(p.y * 5.1 + t * 2.2 + p.x * 3.7) * 0.2;
          float b = cos(p.x * 1.1 + t) * 0.5 + cos(p.y * 3.3 - t * 1.3) * 0.3 + cos(p.x * 6.1 - p.y * 4.0 + t * 2.0) * 0.2;
          vec3 n = normalize(vec3(a * 0.2, 1.0, b * 0.2)); vec3 v = normalize(cameraPosition - vW);
          float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          vec3 c = mix(uDeep, uSky, clamp(fr * 0.7 + 0.05, 0.0, 1.0)) * (0.9 + 0.25 * a);
          c += uSunCol * pow(max(dot(reflect(-uSun, n), v), 0.0), 110.0) * 1.8;
          gl_FragColor = vec4(c, 0.94);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    this.water.position.set(WORLD_W / 2, -0.32, WORLD_H / 2); this.water.renderOrder = 1; M.add(this.water);
    // bridges and the peacetime barriers on them
    this.gates = []; this.bridges = [];
    this.water.visible = !!wet;
    if (this.sea) { M.remove(this.sea); this.sea.geometry.dispose(); this.sea = null; }
    if (curMap().sea) { const sg = new THREE.PlaneGeometry(900, H + 900, 1, 1); sg.rotateX(-Math.PI / 2); this.sea = new THREE.Mesh(sg, this.water.material); this.sea.position.set(curMap().sea * CELL - 450 + 3, -0.32, WORLD_H / 2); this.sea.renderOrder = 1; M.add(this.sea);
      // landing craft drawn up on the sand
      const lg = new Geo(), hull = 0x59615f, deck = 0x3c4242; for (let i = 0; i < 6; i++) { const z = 10 + i * 20 + (i % 2) * 4, x = (curMap().sea - 1.2) * CELL - (i % 3) * 0.8; lg.box(x, -0.1, z, 3.6, 0.5, 1.5, hull, deck, 0.8); lg.box(x - 1.5, 0.4, z, 0.6, 0.5, 1.3, hull, hull, 0.9); lg.box(x + 2.15, -0.02, z, 0.9, 0.06, 1.3, deck, deck, 1); lg.box(x - 1.1, 0.9, z, 0.3, 0.3, 0.5, deck); }
      const lm = new THREE.Mesh(lg.build(), this.matBody); lm.castShadow = lm.receiveShadow = true; this.sea.add(lm); lm.position.set(-this.sea.position.x, 0.32, -this.sea.position.z); }
    if (curMap().sea2) { const s2 = curMap().sea2, sg = new THREE.PlaneGeometry((s2[1] + 1 - s2[0]) * CELL + 10, H + 900, 1, 1); sg.rotateX(-Math.PI / 2); this.sea = new THREE.Mesh(sg, this.water.material); this.sea.position.set((s2[0] + s2[1] + 1) / 2 * CELL, -0.32, WORLD_H / 2); this.sea.renderOrder = 1; M.add(this.sea); }
    for (const rows of curMap().bridges) {
      const zc = (rows[0] + rows[1] + 1) / 2 * CELL, wid = (rows[1] - rows[0] + 1) * CELL, rc = riverCenter((rows[0] + rows[1]) / 2) * CELL, len = 6.9 * CELL;
      const br = new THREE.Mesh(bridgeGeo(len, wid), this.matBody); br.position.set(rc, -0.38, zc); br.castShadow = br.receiveShadow = true; M.add(br); this.bridges.push([(rc - len / 2) * S, (rc + len / 2) * S, (zc - wid / 2) * S, (zc + wid / 2) * S, 0.02 * S]);
      for (const s of [-1, 1]) { const gt = new THREE.Mesh(gateGeo(wid), this.matBody); gt.position.set(rc + s * (len / 2 - 0.6), -0.38, zc); gt.castShadow = true; this.gates.push(gt); }
    }
    // trees: groves, the rim, and the hills beyond
    const pts = [];
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
      const t = terr[z * GW + x]; if (t !== T_TREE && t !== T_RIM) continue;
      if (t === T_RIM && Math.abs(x + 0.5 - riverCenter(z)) < 4) continue;
      const n = t === T_TREE ? 3 : 2; for (let k = 0; k < n; k++) pts.push([(x + rnd(0.1, 0.9)) * CELL, (z + rnd(0.1, 0.9)) * CELL, rnd(0.8, 1.35)]);
    }
    for (let i = 0; i < 2600 * LOOK.treeK; i++) { const x = rnd(-PAD + 10, WORLD_W + PAD - 10), z = rnd(-PAD + 10, WORLD_H + PAD - 10); if (x > -1 && x < WORLD_W + 1 && z > -1 && z < WORLD_H + 1) continue; const h = this.height(x, z); if (h < 0.4 || h > 15 || fbm(x * 0.04, z * 0.04) < 0.42) continue; pts.push([x, z, rnd(1.0, 1.9)]); }
    for (let i = 0; i < (wet ? 46 * LOOK.treeK : 0); i++) { const z = rnd(4, WORLD_H - 4), s = Math.random() < 0.5 ? -1 : 1, x = riverCenter(z / CELL - 0.5) * CELL + s * rnd(7, 13), cz = Math.floor(z / CELL); if ((cz >= 7 && cz <= 13) || (cz >= 26 && cz <= 33) || (cz >= 46 && cz <= 52)) continue; pts.push([x, z, rnd(0.7, 1.1), 1]); }
    this.treePts = pts;
    for (let k = 0; k < 2; k++) {
      const list = pts.filter((p, i) => (p[3] ? 1 : (i * 7 + 3) % 5 < 3 ? 0 : 1) === k), im = new THREE.InstancedMesh(treeGeo(k), this.matBody, list.length);
      list.forEach((p, i) => { this._m.compose(this._v.set(p[0], this.height(p[0], p[1]) - 0.05, p[1]), this._q.setFromAxisAngle(this._Y, rnd(6.28)), this._s.set(p[2], p[2] * rnd(0.85, 1.25), p[2])); im.setMatrixAt(i, this._m); const v = rnd(0.75, 1.1); im.setColorAt(i, this._c.setRGB((0.2 * v + rnd(0.06)) * LOOK.tree[0], (0.36 * v + rnd(0.05)) * LOOK.tree[1], 0.13 * v * LOOK.tree[2])); });
      this._s.set(1, 1, 1); im.castShadow = true; im.receiveShadow = true; M.add(im);
    }
  }

  indexTrees() {
    this.treeGrid.clear();
    for (const p of this.treePts || []) {
      if (p[0] < 0 || p[1] < 0 || p[0] >= WORLD_W || p[1] >= WORLD_H) continue;
      const c = Math.floor(p[1] / CELL) * GW + Math.floor(p[0] / CELL); let l = this.treeGrid.get(c); if (!l) { l = []; this.treeGrid.set(c, l); }
      l.push([p[0] * S, p[1] * S, 0.11 * p[2] * S, 0.62 * p[2] * S]);
    }
  }

  // ------------------------------------------------------------------ attach to a war
  attach(sim, me, seat) {
    this.sim = sim; this.me = me; this.seat = seat === undefined ? me : seat; this.myHero = 0; this.drive = null; this.hurtFrom = null; this.zoneFx.length = 0; this.mineSync = true;
    for (const v of this.bv.values()) this.cityG.remove(v.g);
    this.bv.clear(); this.uv.clear(); for (const v of this.mv.values()) this.W.remove(v.mesh); this.mv.clear();
    this.rubble.length = 0; this.rubbleMesh.count = 0; this.wrecks.length = 0; this.fallen.length = 0; this.fx.clear(); this.roadVer = -1;
    const mk = sim.s.map + ':' + sim.s.mapSeed + ':' + this.lookKey; if (this.mapKey !== mk) { this.buildMap(sim); this.mapKey = mk; this.indexTrees(); this.setLook(this.lookKey); }
    for (let i = 0; i < 2; i++) { const f = FACTIONS[sim.s.players[i].fac] || FACTIONS[i ? 'east' : 'west']; this.cloth[i] = f.cloth; this.paint[i] = f.paint; }
    for (const pl of this.planes) this.scene.remove(pl.g); this.planes.length = 0; this.later.length = 0;
    this.sync([]);
  }

  buildRoads() {
    const sim = this.sim, rg = sim.roadG, pos = [], uvs = [], nor = [], e = 0.006; let lamps = 0;
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
      const c = z * GW + x; if (!rg[c]) continue;
      const near = (cc) => rg[cc] || (sim.occ[cc] > 0 && sim.bm.get(sim.occ[cc]) && sim.bm.get(sim.occ[cc]).t === 'hall');
      const m = (z > 0 && near(c - GW) ? 1 : 0) | (x < GW - 1 && near(c + 1) ? 2 : 0) | (z < GH - 1 && near(c + GW) ? 4 : 0) | (x > 0 && near(c - 1) ? 8 : 0);
      const u0 = (m % 4) / 4 + e, u1 = (m % 4 + 1) / 4 - e, v1 = 1 - (m >> 2) / 4 - e, v0 = 1 - ((m >> 2) + 1) / 4 + e, x0 = x * CELL, x1 = x0 + CELL, z0 = z * CELL, z1 = z0 + CELL, y = 0.035;
      pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0); uvs.push(u0, v1, u0, v0, u1, v0, u0, v1, u1, v0, u1, v1); for (let i = 0; i < 6; i++) nor.push(0, 1, 0);
      if ((x * 3 + z * 5) % 7 === 0 && (m === 5 || m === 10) && lamps < 420) { const lx = m === 5 ? x0 + 0.12 : x0 + CELL / 2, lz = m === 5 ? z0 + CELL / 2 : z0 + 0.12; this._m.makeTranslation(lx, 0, lz); this.lampPosts.setMatrixAt(lamps, this._m); this.lampBulbs.setMatrixAt(lamps, this._m); this._m.makeScale(1.7, 1, 1.7).setPosition(lx, 0.05, lz); this.lampPools.setMatrixAt(lamps, this._m); lamps++; }
    }
    const g = this.roadMesh.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    this.lampPosts.count = this.lampBulbs.count = this.lampPools.count = lamps; this.lampPools.instanceMatrix.needsUpdate = true; this.lampPosts.instanceMatrix.needsUpdate = this.lampBulbs.instanceMatrix.needsUpdate = true;
  }

  makeBuilding(b) {
    const d = B[b.t], m = buildingModel(b.t, b.lvl, b.o), g = new THREE.Group();
    g.position.set((b.cx + d.w / 2) * CELL, 0, (b.cz + d.h / 2) * CELL); g.rotation.y = b.o ? Math.PI : 0;
    const body = new THREE.Mesh(m.body, this.matBody); body.castShadow = body.receiveShadow = true; g.add(body);
    const v = { id: b.id, b, t: b.t, o: b.o, lvl: b.lvl, g, body, m, glow: null, head: null, acc: 0, acc2: Math.random(), hang: 0, x: g.position.x, z: g.position.z, w: d.w * CELL, d: d.h * CELL };
    if (m.glow) { v.glow = new THREE.Mesh(m.glow, this.matGlow); g.add(v.glow); }
    if (m.head) { v.head = new THREE.Mesh(m.head, this.matBody); v.head.position.fromArray(m.headPos); v.head.castShadow = true; g.add(v.head); }
    if (m.extra) { v.idle = new THREE.Mesh(m.extra.idle, this.matBody); v.armed = new THREE.Mesh(m.extra.armed, this.matBody); v.idle.castShadow = v.armed.castShadow = true; v.armed.visible = false; g.add(v.idle, v.armed); }
    v.scaf = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(d.w * CELL - 0.3, Math.max(1.2, m.h), d.h * CELL - 0.3, 2, 2, 2)), new THREE.LineBasicMaterial({ color: 0xe8b030, transparent: true, opacity: 0.75 }));
    v.scaf.position.y = Math.max(1.2, m.h) / 2; v.scaf.visible = false; g.add(v.scaf);
    const sg = b.o ? -1 : 1; v.cols = m.col.map(c => { const x0 = (v.x + sg * c[0]) * S, x1 = (v.x + sg * c[3]) * S, z0 = (v.z + sg * c[2]) * S, z1 = (v.z + sg * c[5]) * S; return [Math.min(x0, x1), c[1] * S, Math.min(z0, z1), Math.max(x0, x1), c[4] * S, Math.max(z0, z1)]; });
    this.cityG.add(g); return v;
  }


  soldierPos(v) { return v && v.sp && v.sp.length ? v.sp[(Math.random() * v.sp.length) | 0] : null; }
  // After every simulation tick: mirror the state and stage the effects for what just happened.
  sync(events) {
    const sim = this.sim, s = sim.s, fx = this.fx, seen = this._seen = (this._seen | 0) + 1, gy = (x, z) => this.groundY(x, z);
    if (s.roadVer !== this.roadVer) { this.roadVer = s.roadVer; this.buildRoads(); }
    for (const b of s.buildings) {
      let v = this.bv.get(b.id);
      if (v && v.lvl !== b.lvl) { this.cityG.remove(v.g); v = null; fx.dust((b.cx + 1) * CELL * S, (b.cz + 1) * CELL * S, 8, 4); }
      if (!v) { v = this.makeBuilding(b); this.bv.set(b.id, v); }
      v.b = b; v.seen = seen;
    }
    for (const [id, v] of this.bv) if (v.seen !== seen) { this.cityG.remove(v.g); this.bv.delete(id); }
    for (const u of s.units) {
      let v = this.uv.get(u.id);
      if (!v) { const a = Math.atan2(-u.dz, u.dx); v = { id: u.id, t: u.t, o: u.o, x: u.x, z: u.z, px: u.x, pz: u.z, ang: a, hang: a, fa: a, kick: 0, ph: Math.random() * 6.28, dust: 0, n: 0, sp: [], run: 0, aim: 0, fire: -9 }; this.uv.set(u.id, v); }
      v.px = v.x; v.pz = v.z; v.x = u.x; v.z = u.z; v.dx = u.dx; v.dz = u.dz; v.hp = u.hp; v.mhp = u.mhp; v.cur = u.cur; v.curb = u.curb; v.seen = seen; v.mvg = Math.abs(v.px - v.x) + Math.abs(v.pz - v.z) > 0.004; v.in = u.in; v.drv = u.drv; v.ax = u.ax; v.az = u.az; v.st = u.st | 0; v.fy = u.fy;
    }
    for (const e of events) {
      switch (e.e) {
        case 'shot': {
          let dx = e.x1 - e.x0, dz = e.z1 - e.z0; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
          const sv = e.sb ? null : this.uv.get(e.sid), sp = this.soldierPos(sv); let ax, ay, az;
          if (sp) { ax = sp[0] + dx * 0.9; az = sp[2] + dz * 0.9; ay = sp[1] + (e.wk === 'bazooka' ? 1.5 : 1.36); sv.fire = this.time; sv.fa = Math.atan2(-dz, dx); }
          else if (sv && this.um[sv.t] && this.um[sv.t].air) { ax = (e.x0 + dx * 1.2) * S; az = (e.z0 + dz * 1.2) * S; ay = this.airY(sv) - (e.k === 'bomb' ? 1.6 : 0.4); }
          else if (sv && this.um[sv.t] && this.um[sv.t].ship) { const fw = this.um[sv.t].heads[0][0] * 0.25 / S; ax = (e.x0 + Math.cos(sv.ang) * fw + dx * 1.4) * S; az = (e.z0 - Math.sin(sv.ang) * fw + dz * 1.4) * S; ay = this.waterY + 6; }
          else { const mz = MUZZLE[e.wk] || [0.5, 0.7], k = e.sb ? 1 : VS; ax = (e.x0 + dx * mz[0] * k) * S; az = (e.z0 + dz * mz[0] * k) * S; ay = gy(ax, az) + mz[1] * k * S; if (sv && e.wk !== 'tmg') sv.kick = 0.3; if (e.wk === 'strike') ay += 20; }
          if (e.wk === 'bomb') { const X = e.x1 * S, Z = e.z1 * S; this.later.push([this.time + e.lag / 10, () => fx.projectile('shell', e.x0 * S, 105, e.z0 * S, X, gy(X, Z), Z, e.T / 10)]); break; }
          let bx = e.x1 * S, bz = e.z1 * S, by; const lob = e.k === 'arc' || e.k === 'salvo';
          if (e.tb) { const tv = this.bv.get(e.tid); by = gy(bx, bz) + (tv ? Math.min(tv.m.h * 0.45, 2.2) * S : 3); }
          else if (e.tid && e.tid === this.myHero && this.eye && !lob) { bx = this.eye.x; by = this.eye.y - 0.35; bz = this.eye.z; this.hurtFrom = [ax, az, e.miss ? 0 : 1]; }
          else { const tu = e.tid ? this.uv.get(e.tid) : null, tp = tu && !lob ? this.soldierPos(tu) : null; if (tp) { bx = tp[0]; bz = tp[2]; by = tp[1] + 1.15; } else if (tu && this.um[tu.t] && this.um[tu.t].air) by = this.airY(tu); else by = Math.max(gy(bx, bz), this.waterY) + (lob ? 0.3 : tu && this.um[tu.t] && this.um[tu.t].ship ? 3 : 1.4); }
          const near = fx.dist(ax, ay, az) < 60;
          if (e.k === 'flame') { const ex = bx - ax, ey = by - ay - 0.3, ez = bz - az, el = Math.hypot(ex, ey, ez) || 1; fx.flame(ax, ay - 0.2, az, ex / el, ey / el, ez / el, Math.max(8, el), 6); if (Math.random() < 0.25) fx.scorch(bx, bz, rnd(1.5, 2.6), 0.5); break; }
          if (e.k === 'bomb') { fx.projectile('bomb', ax, ay, az, bx, by, bz, e.T / 10); break; }
          if (e.wk === 'flak' && !e.miss && Math.random() < 0.6) fx.puff(bx + rnd(-4, 4), by + rnd(-3, 3), bz + rnd(-4, 4));
          if (e.k === 'bullet') {
            let ex = bx + rnd(-0.3, 0.3), ey = by + rnd(-0.3, 0.3), ez = bz + rnd(-0.3, 0.3);
            if (e.miss) { const o = rnd(0.5, 1.6) * (Math.random() < 0.5 ? -1 : 1); ex = bx - dz * o + dx * 30; ey = by + rnd(-0.4, 0.9); ez = bz + dx * o + dz * 30; }
            fx.tracer(ax, ay, az, ex, ey, ez, TRACER[e.o]); fx.muzzle(ax, ay, az, dx, 0, dz, e.wk === 'turret' ? 1.0 : 0.6, near && Math.random() < 0.4);
            if (!e.miss && Math.random() < 0.3) fx.impact(ex, ey, ez, e.tb ? 1 : 0);
          } else {
            fx.projectile(e.k, ax, ay, az, bx, by, bz, e.T / 10); fx.muzzle(ax, ay, az, dx, 0, dz, e.k === 'arc' ? 3.4 : e.k === 'shell' ? 2.8 : 1.7, near);
            if ((e.k === 'arc' || e.k === 'shell') && e.wk !== 'strike') fx.dust(e.x0 * S, e.z0 * S, 4, 2.4);
          }
          break;
        }
        case 'hit': { const x = e.x * S, z = e.z * S; fx.explode(x, gy(x, z) + (e.tb ? 4 : 1.1), z, e.k === 'bazooka' ? 0.62 : 0.95, { noScorch: !!e.tb }); break; }
        case 'boom': { const x = e.x * S, z = e.z * S, g0 = gy(x, z), wet = g0 < this.waterY - 0.4; (wet ? (sz) => fx.splash(x, this.waterY, z, sz) : (sz) => fx.explode(x, g0 + 0.3, z, sz))(e.k === 'arty' ? 1.9 : e.k === 'strike' ? 2.2 : e.k === 'bomb' ? 2.7 : e.k === 'bombs' ? 2.3 : e.k === 'hbombs' ? 2.5 : e.k === 'hrockets' ? 1.15 : e.k === 'hmbt' ? 1.6 : e.k === 'hbomb' ? 2.9 : e.k === 'navgun' || e.k === 'hnav' ? 2.2 : e.k === 'bigguns' || e.k === 'hbig' ? 3.2 : e.k === 'howitzer' || e.k === 'hhow' ? 3.1 : e.k === 'battery' || e.k === 'harty' ? 2.1 : e.k === 'hrock' ? 1.5 : e.k === 'mortar' ? 1.0 : e.k === 'hatm' ? 1.7 : e.k === 'hmine' ? 0.9 : 1.35); break; }
        case 'udead': {
          const x = e.x * S, z = e.z * S, v = this.uv.get(e.id);
          if (U[e.t].cls === 'air') { const y = v ? this.airY(v) : U[e.t].alt * S; fx.explode(x, y, z, 1.5, { noScorch: true }); if (v) this.crashes.push({ t: e.t, o: v.o, x: e.x, y: y / S, z: e.z, ang: v.ang, vy: 0, roll: v.bank || 0, rs: rnd(0.8, 2.2) * (Math.random() < 0.5 ? -1 : 1), pitch: 0, sp: U[e.t].speed, acc: 0 }); }
          else if (U[e.t].cls === 'ship') { const wy = this.waterY; fx.explode(x, wy + 5, z, 2.6, { noScorch: true }); fx.splash(x, wy, z, 2.2); fx.wreck(x, wy + 4, z, 13, 5); if (v) this.sinking.push({ t: e.t, o: v.o, x: e.x, z: e.z, ang: v.ang, hang: v.hang, age: 0, side: Math.random() < 0.5 ? -1 : 1 }); }
          else if (U[e.t].cls === 'veh') { fx.explode(x, gy(x, z) + 1.2, z, 1.7); fx.wreck(x, gy(x, z) + 1.3, z, rnd(14, 24), 2.4); if (v) { this.wrecks.push({ t: e.t, x: e.x, z: e.z, ang: v.ang, hang: v.hang + rnd(-0.6, 0.6), age: 0, tilt: rnd(-0.08, 0.08) }); if (this.wrecks.length > 40) this.wrecks.shift(); } }
          else if (v && e.id !== this.myHero) for (const p of v.sp) this.fall(p, v);
          break;
        }
        case 'bdead': {
          const x = (e.cx + e.w / 2) * CELL, z = (e.cz + e.h / 2) * CELL, m = buildingModel(e.t, e.lvl, e.o), X = x * S, Z = z * S;
          if (e.sold) { fx.dust(X, Z, 10, 5); break; }
          fx.explode(X, gy(X, Z) + m.h * 0.3 * S, Z, 2.3 + e.w * 0.5); fx.collapse(X, Z, e.w * CELL * S, e.h * CELL * S, m.h * S); fx.scorch(X, Z, e.w * CELL * S * 0.75, 0.85); fx.wreck(X, gy(X, Z) + 0.6, Z, rnd(20, 40), e.w * CELL * S * 0.3);
          this.rubble.push({ x, z, s: e.w * CELL * 0.48, r: rnd(6.28) }); if (this.rubble.length > 220) this.rubble.shift(); this.rubbleDirty = true;
          break;
        }
        case 'launch': {
          const mesh = this.missileProto.clone(); mesh.position.set(e.sx, 1, e.sz); this.W.add(mesh);
          this.mv.set(e.id, { id: e.id, sx: e.sx, sz: e.sz, tx: e.tx, tz: e.tz, t: 0, phase: 0, mesh, o: e.p });
          const X = e.sx * S, Z = e.sz * S;
          for (let i = 0; i < 40; i++) { const a = rnd(6.28); fx.smoke.add(X, 2, Z, Math.cos(a) * rnd(8, 30), rnd(1, 6), Math.sin(a) * rnd(8, 30), { life: rnd(4, 9), s0: 5, s1: rnd(14, 22), c0: [0.85, 0.82, 0.78], a: 0.6, drag: 1.1, heat: 1.2 }); }
          fx.light(X, 12, Z, 30000, 400, 2.2); fx.shake += 1.2 / (1 + fx.dist(X, 0, Z) / 120);
          break;
        }
        case 'reentry': { const v = this.mv.get(e.id); if (v) { v.phase = 2; v.t = 0; } break; }
        case 'intercept': {
          const v = this.mv.get(e.id); if (!v) break;
          v.phase = 2; v.t = 0; const p = this.warhead(v, 1.7);
          if (e.ok) { v.kill = 1.7; fx.projectile('rocket', e.bx * S, 8, e.bz * S, p[0] * S, p[1] * S, p[2] * S, 1.7); }
          else fx.projectile('rocket', e.bx * S, 8, e.bz * S, (p[0] + rnd(-14, 14)) * S, (p[1] + 16) * S, (p[2] + rnd(-14, 14)) * S, 1.9);
          fx.muzzle(e.bx * S, 8, e.bz * S, 0, 1, 0, 4, true);
          break;
        }
        case 'nuke': { const v = this.mv.get(e.id); if (v) { this.W.remove(v.mesh); this.mv.delete(e.id); } fx.nuke(e.x * S, e.z * S); break; }
        case 'hshot': {
          if (e.q === this.seat && !this.demo) break;
          const sp = this.soldierPos(this.uv.get(e.id)); if (!sp) break;
          const tx = e.tx * S, tz = e.tz * S, dx = tx - sp[0], dz = tz - sp[2], d = Math.hypot(dx, dz) || 1;
          fx.tracer(sp[0] + dx / d * 0.9, sp[1] + 1.45, sp[2] + dz / d * 0.9, tx, e.ty, tz, TRACER[e.p]); fx.muzzle(sp[0] + dx / d * 0.9, sp[1] + 1.45, sp[2] + dz / d * 0.9, dx / d, 0, dz / d, 0.7, true);
          const v = this.uv.get(e.id); v.fire = this.time; v.fa = Math.atan2(-dz, dx);
          break;
        }
        case 'air': {                       // three bombers cross the target a few seconds before their bombs land
          const tp = e.T / 10 - 2.7, yaw = Math.atan2(-e.dz, e.dx);
          for (let i = 0; i < 3; i++) { const g = new THREE.Mesh(this.planeGeo, this.planeMat); g.castShadow = true; g.rotation.y = yaw; this.scene.add(g); this.planes.push({ g, x: e.x * S, z: e.z * S, dx: e.dx, dz: e.dz, t: -tp - (i ? 0.25 : 0), side: (i - 1) * 34, T: 9 }); }
          break;
        }
        case 'flare': { if (e.q === this.seat) break; const fv = this.uv.get(e.id); if (fv) fx.flares(fv.x * S, this.airY(fv) - 1, fv.z * S); break; }
        case 'hfx': { if (e.q === this.seat || e.k === 'lk') break; const a = e.a; if (e.k === 'm') { fx.projectile('arc', a[0] * S, a[1], a[2] * S, a[3] * S, a[4], a[5] * S, a[6]); break; } if (this.rm[e.q]) this.rm[e.q].dead = true; this.rm[e.q] = fx.missile(a[0] * S, a[1], a[2] * S, a[3], a[4], a[5], e.k === 'g' ? 3 : 5, e.k === 'g' ? 9.8 : 0); break; }
        case 'hlob': { if (e.q === this.seat) break; const x0 = e.x0 * S, z0 = e.z0 * S, x1 = e.x * S, z1 = e.z * S; if (e.wk === 'hbomb') { const pv = this.uv.get(e.id), n = e.n || 1; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 2.3 * S, bx = x1 + (e.dx || 0) * o, bz = z1 + (e.dz || 0) * o; fx.projectile('bomb', x0, (pv ? this.airY(pv) : 80) - 1.6, z0, bx, Math.max(gy(bx, bz), this.waterY), bz, (e.T + i) / 10); } break; } fx.projectile(e.wk === 'hrock' ? 'salvo' : 'arc', x0, gy(x0, z0) + 4.5, z0, x1, gy(x1, z1), z1, e.T / 10); fx.muzzle(x0, gy(x0, z0) + 4.5, z0, 0, 1, 0, 3, true); break; }
        case 'zone': { const X = e.x * S, Z = e.z * S; this.zoneFx.push({ k: e.k, x: X, y: gy(X, Z), z: Z, t: e.T / 10, a: 0 }); if (e.k === 'fire') { fx.explode(X, gy(X, Z) + 0.3, Z, 0.5, { noScorch: false }); fx.scorch(X, Z, 5, 0.6); } break; }
        case 'mine': this.mineSync = true; break;
        case 'mineoff': this.mineSync = true; break;
        case 'hflame': { if (e.q === this.seat) break; const v = this.uv.get(e.id), sp = v && v.sp && v.sp[0]; if (sp) fx.flame(sp[0] + e.ax * 0.8, sp[1] + 1.25, sp[2] + e.az * 0.8, e.ax, -0.04, e.az, 24, 9); break; }
        case 'hboom': {
          if (this.rm[e.q]) { this.rm[e.q].dead = true; this.rm[e.q] = null; }
          if (e.q !== this.seat) fx.explode(e.x * S, e.y, e.z * S, e.wk === 'hgren' ? 0.95 : e.wk === 'hsat' ? 2.3 : e.wk === 'hheavy' ? 1.6 : 1.3);
          break;
        }
      }
    }
    for (const [id, v] of this.uv) if (v.seen !== seen) this.uv.delete(id);
  }
  fall(p, v) { this.fallen.push({ x: p[0], y: p[1], z: p[2], ang: p[3], k: KIND[v.t] || 'rifle', o: v.o, t: 0, ph: Math.random() * 6 }); if (this.fallen.length > 90) this.fallen.shift(); }
  warhead(v, t) {             // where the descending warhead is t seconds into its last five (simulation units)
    let dx = v.tx - v.sx, dz = v.tz - v.sz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; const u = clamp(t / (ICBM.reentry / 10), 0, 1);
    return [v.tx - dx * 110 * (1 - u), 300 * (1 - u), v.tz - dz * 110 * (1 - u)];
  }
  putSoldier(kind, x, y, z, yaw, ph, run, aim, kneel, tint, fall) {
    const cp = this.camera.position, dx = x - cp.x, dz = z - cp.z; let P = this.sold[kind]; if (dx * dx + dz * dz > this.lod2 || P.n >= P.cap) P = this.sold[kind + 'Far'];
    if (P.n >= P.cap) return; const i = P.n++, q = this._q;
    q.setFromAxisAngle(this._Y, yaw); if (fall) q.multiply(this._q2.setFromAxisAngle(this._Z, fall * 1.5));
    this._m.compose(this._v.set(x, y, z), q, this._s.set(1, 1, 1)); P.mesh.setMatrixAt(i, this._m);
    const a = P.anim.array, t = P.tint.array; a[i * 4] = ph; a[i * 4 + 1] = run; a[i * 4 + 2] = aim; a[i * 4 + 3] = kneel; t[i * 3] = tint[0]; t[i * 3 + 1] = tint[1]; t[i * 3 + 2] = tint[2];
  }

  // ------------------------------------------------------------------ per frame. The caller has already placed this.camera.
  frame(dt, alpha) {
    const fx = this.fx, sim = this.sim, cam = this.camera; this.time += dt; const time = this.time;
    this.water.material.uniforms.uTime.value = time; this.sky.material.uniforms.uTime.value = time; this.sky.position.copy(cam.position);
    cam.updateMatrixWorld(); const cp = cam.position; fx.cam.copy(cp);
    if (this.sun.castShadow) {
      const E = this.quality === 'high' ? 105 : 80, sc = this.sun.shadow.camera, tex = E * 2 / this.sun.shadow.mapSize.x * 4;
      cam.getWorldDirection(this._v); const fxp = Math.round((cp.x + this._v.x * E * 0.55) / tex) * tex, fzp = Math.round((cp.z + this._v.z * E * 0.55) / tex) * tex;
      if (sc.right !== E) { sc.left = -E; sc.right = E; sc.top = E; sc.bottom = -E; sc.updateProjectionMatrix(); }
      this.sun.target.position.set(fxp, 0, fzp); this.sun.position.set(fxp + this.sunDir.x * 600, this.sunDir.y * 600, fzp + this.sunDir.z * 600);
    } else this.sun.position.copy(this.sunDir).multiplyScalar(600);
    // buildings
    for (const v of this.bv.values()) {
      const b = v.b, done = b.prog >= 1, X = v.x * S, Z = v.z * S;
      v.body.scale.y = done ? 1 : 0.05 + 0.95 * b.prog; if (v.glow) v.glow.visible = done; if (v.head) v.head.visible = done; v.scaf.visible = !done || b.upg > 0;
      if (v.idle) { v.idle.visible = done && !b.armed; v.armed.visible = done && !!b.armed; }
      if (!done) { v.acc += dt * 2; if (v.acc > 1) { v.acc = 0; fx.dust(X + rnd(-v.w, v.w) * S / 2, Z + rnd(-v.d, v.d) * S / 2, 1, 3); } continue; }
      if (v.head) {
        if (v.m.spin) v.head.rotation.y += dt * 1.6;
        else { const t = b.cur ? sim.um.get(b.cur) : null; if (t) v.hang = angLerp(v.hang, Math.atan2(-(t.z - v.z), t.x - v.x), 1 - Math.exp(-dt * 10)); else if (!v.aimed) { v.hang = b.o ? Math.PI : 0; v.aimed = 1; } v.head.rotation.y = v.hang - v.g.rotation.y; }
      }
      const sgn = b.o ? -1 : 1;
      if (v.m.smoke) { v.acc += dt * 1.6; if (v.acc > 1) { v.acc = 0; const sm = v.m.smoke[(Math.random() * v.m.smoke.length) | 0]; fx.stack(X + sm[0] * sgn * S, sm[1] * S, Z + sm[2] * sgn * S, sm[3] === 1); } }
      const hr = b.hp / b.mhp;
      if (hr < 0.7) { v.acc2 += dt * (2 + (0.7 - hr) * 16); if (v.acc2 > 1) { v.acc2 = 0; fx.burn(X + rnd(-v.w, v.w) * 0.32 * S, rnd(0.4, Math.max(0.8, v.m.h * 0.55)) * S, Z + rnd(-v.d, v.d) * 0.32 * S, 1.3 + (1 - hr) * 1.4, hr < 0.4); } }
    }
    if (this.rubbleDirty) { this.rubbleDirty = false; this.rubble.forEach((r, i) => { this._m.compose(this._v.set(r.x, 0, r.z), this._q.setFromAxisAngle(this._Y, r.r), this._s.set(r.s, Math.min(1.6, r.s * 0.6), r.s)); this.rubbleMesh.setMatrixAt(i, this._m); }); this._s.set(1, 1, 1); this.rubbleMesh.count = this.rubble.length; this.rubbleMesh.instanceMatrix.needsUpdate = true; }
    // armies
    for (const k2 in this.pool) { this.pool[k2].n = 0; this.pool[k2].hn = 0; } for (const k2 in this.sold) this.sold[k2].n = 0;
    const m = this._m, q = this._q, vv = this._v, one = this._s, kt = 1 - Math.exp(-dt * 9), H = this.hit; let hn = 0; this.vhit.length = 0;
    const veh = (t, x, z, ang, hang, kick, col, tilt) => {
      const P = this.pool[t], um = this.um[t]; if (P.n >= P.cap) return; const ca = Math.cos(ang), sa = Math.sin(ang), kx = -ca * kick, kz = sa * kick, y = this.groundY(x * S, z * S) / S, VS = VS0 * (um.sc || 1);
      q.setFromAxisAngle(this._Y, ang); if (tilt) q.multiply(this._q2.setFromAxisAngle(this._Z, tilt));
      m.compose(vv.set(x + kx, y, z + kz), q, one.set(VS, VS, VS)); P.body.setMatrixAt(P.n, m); P.body.setColorAt(P.n, col); P.n++;
      const hx = (um.headX || 0) * VS; vv.set(x + kx + hx * ca, y + um.headY * VS, z + kz - hx * sa); q.setFromAxisAngle(this._Y, hang); if (tilt) q.multiply(this._q2.setFromAxisAngle(this._Z, tilt * 2)); m.compose(vv, q, one); P.head.setMatrixAt(P.hn, m); P.head.setColorAt(P.hn, col); P.hn++;
    };
    // aircraft and ships: a body at any height and attitude, with propellers that spin or turrets that train
    const X1 = this._X || (this._X = new THREE.Vector3(1, 0, 0)), v2 = this._v2 || (this._v2 = new THREE.Vector3()), q3 = this._q3 || (this._q3 = new THREE.Quaternion());
    const craft = (t, x, y, z, ang, pitch, roll, hang, col, spin) => {
      const P = this.pool[t], um = this.um[t]; if (P.n >= P.cap) return; const VSc = VS0 * um.sc, hs = VSc * (um.hs || 1);
      q.setFromAxisAngle(this._Y, ang); if (pitch) q.multiply(this._q2.setFromAxisAngle(this._Z, pitch)); if (roll) q.multiply(this._q2.setFromAxisAngle(X1, roll));
      m.compose(vv.set(x, y, z), q, one.set(VSc, VSc, VSc)); P.body.setMatrixAt(P.n, m); P.body.setColorAt(P.n, col); P.n++;
      for (const h of um.heads) {
        v2.set(h[0] * VSc, h[1] * VSc, h[2] * VSc).applyQuaternion(q); v2.x += x; v2.y += y; v2.z += z;
        if (um.rotor) q3.copy(q).multiply(this._q2.setFromAxisAngle(this._Y, spin * 0.9)); else if (um.air) q3.copy(q).multiply(this._q2.setFromAxisAngle(X1, spin + h[2])); else { q3.setFromAxisAngle(this._Y, hang); if (roll) q3.multiply(this._q2.setFromAxisAngle(X1, roll)); }
        m.compose(v2, q3, one.set(hs, hs, hs)); P.head.setMatrixAt(P.hn, m); P.head.setColorAt(P.hn, col); P.hn++;
      }
      one.set(1, 1, 1);
    };
    for (const v of this.uv.values()) {
      const x = v.px + (v.x - v.px) * alpha, z = v.pz + (v.z - v.pz) * alpha, inf = U[v.t].cls === 'inf';
      v.ang = angLerp(v.ang, Math.atan2(-v.dz, v.dx), U[v.t].cls === 'ship' ? 1 - Math.exp(-dt * 0.8) : kt); if (v.kick > 0) v.kick = Math.max(0, v.kick - dt * 1.6);
      if (inf) {
        if (v.in || (v.id === this.myHero && !this.showMe)) { v.sp.length = 0; continue; }
        const hero = v.t === 'hero', F = FORM[v.t], n = hero ? 1 : Math.max(1, Math.ceil(F.length * v.hp / v.mhp)), ca = Math.cos(v.ang), sa = Math.sin(v.ang), firing = time - v.fire < 1.4 || (!hero && !!v.cur);
        if (firing && v.cur && !hero) { const t = v.curb ? sim.bm.get(v.cur) : sim.um.get(v.cur); if (t) { const tx = v.curb ? (t.cx + B[t.t].w / 2) * CELL : t.x, tz = v.curb ? (t.cz + B[t.t].h / 2) * CELL : t.z; v.fa = Math.atan2(-(tz - z), tx - x); } }
        v.run += ((v.mvg ? 1 : 0) - v.run) * Math.min(1, dt * 8); v.aim += ((firing ? 1 : 0) - v.aim) * Math.min(1, dt * 7); v.ph += dt * 10.5 * v.run * (hero ? 1.2 : 1);
        while (v.n > n && v.sp.length >= v.n) { this.fall(v.sp[v.n - 1], v); v.n--; } v.n = n; v.sp.length = n;
        const tint = this._tint || (this._tint = [0, 0, 0]), A = this.cloth[v.o], kind = KIND[v.t] || 'rifle';
        for (let i = 0; i < n; i++) {
          const o = F[i], px = x * S + o[0] * ca + o[1] * sa, pz = z * S - o[0] * sa + o[1] * ca, py = Math.max(this.groundY(px, pz), this.waterY - 1.25);
          const yaw = v.aim > 0.5 ? v.fa + (i - 1.5) * 0.05 : v.ang + (i - 1.5) * 0.06, kn = hero ? ((v.st & 1) ? 1 : 0) : (v.aim > 0.5 && v.run < 0.2 && (i + v.id) % 2 === 0 ? v.aim : 0), sh = 0.86 + ((v.id * 7 + i * 13) % 10) * 0.028 + (hero ? 0.25 : 0);
          tint[0] = A[0] * sh; tint[1] = A[1] * sh; tint[2] = A[2] * sh;
          this.putSoldier(kind, px, py, pz, yaw, v.ph + i * 1.9, v.run, kind === 'bazooka' ? 1 : v.aim, kn, tint, 0);
          let p = v.sp[i]; if (!p) p = v.sp[i] = [0, 0, 0, 0]; p[0] = px; p[1] = py; p[2] = pz; p[3] = yaw;
          if (hn < 900) { const k = hn++ * 6; H[k] = px; H[k + 1] = py; H[k + 2] = pz; H[k + 3] = v.id; H[k + 4] = v.o; H[k + 5] = kn > 0.5 ? 1 : 0; }
        }
      } else {
        let X = x, Z = z, ang = v.ang, ha = v.ang; const PA = this.paint[v.o], col = this._c.setRGB(PA[0], PA[1], PA[2]), d = this.drive;
        if (d && d.id === v.id) { X = d.x / S; Z = d.z / S; ang = v.ang = d.ang; v.hang = d.tang; }
        else if (v.drv) v.hang = angLerp(v.hang, Math.atan2(-(v.az || 0), v.ax || 1), 1 - Math.exp(-dt * 10));
        else { if (v.cur) { const t = v.curb ? sim.bm.get(v.cur) : sim.um.get(v.cur); if (t) { const tx = v.curb ? (t.cx + B[t.t].w / 2) * CELL : t.x, tz = v.curb ? (t.cz + B[t.t].h / 2) * CELL : t.z; ha = Math.atan2(-(tz - z), tx - x); } } v.hang = angLerp(v.hang, ha, 1 - Math.exp(-dt * 6)); }
        const um = this.um[v.t], mine = !!d && d.id === v.id;
        if (um.air) {
          let Y, pitch = 0, roll;
          if (mine) { Y = d.y / S; pitch = d.pitch; roll = d.roll; v.pa = ang; }
          else { let da = v.ang - (v.pa === undefined ? v.ang : v.pa); da -= Math.round(da / 6.28319) * 6.28319; v.pa = v.ang; v.bank = (v.bank || 0) + (Math.max(-0.95, Math.min(0.95, -da / Math.max(dt, 0.004) * 0.85)) - (v.bank || 0)) * Math.min(1, dt * 2.5); roll = v.bank; Y = this.airY(v) / S + Math.sin(time * 0.7 + v.id) * 0.1; }
          craft(v.t, X, Y, Z, ang, pitch, roll, 0, col, time * 27 + v.id);
          this.vhit.push([X * S, Y * S, Z * S, v.id, v.o, um.hr, ang]);
          if (um.jet) { v.acc = (v.acc || 0) + dt * 26; if (v.acc > 1) { v.acc = 0; fx.smoke.add(X * S - Math.cos(ang) * 15, Y * S + 0.2, Z * S + Math.sin(ang) * 15, 0, 0, 0, { life: rnd(0.5, 0.9), s0: 0.35, s1: 1.0, c0: [0.7, 0.72, 0.75], a: 0.1, drag: 0.5, e0: 0.1, e1: 0.9 }); } }      // the faint trail a jet leaves
          if (v.hp < v.mhp * 0.45) { v.dust += dt; if (v.dust > 0.07) { v.dust = 0; fx.smoke.add(X * S - Math.cos(ang) * 3, Y * S, Z * S + Math.sin(ang) * 3, rnd(-0.5, 0.5), rnd(-0.3, 0.6), rnd(-0.5, 0.5), { life: rnd(1.8, 3.2), s0: 0.7, s1: rnd(2.6, 4), c0: [0.07, 0.07, 0.07], a: 0.7, drag: 0.5, e0: 0.05, e1: 0.85 }); } }
          continue;
        }
        if (um.ship) {
          const wy = this.waterY, Y = wy / S + Math.sin(time * 0.8 + v.id) * 0.02, roll = Math.sin(time * 0.62 + v.id * 1.7) * 0.022, ca = Math.cos(ang), sa = Math.sin(ang), L = um.ship;
          craft(v.t, X, Y, Z, ang, Math.sin(time * 0.5 + v.id) * 0.009, roll, v.hang, col, 0);
          for (let k = -1; k <= 1; k++) this.vhit.push([X * S + ca * L * k, wy + 3, Z * S - sa * L * k, v.id, v.o, um.hr, ang]);
          if (v.mvg || (mine && d.moving)) { v.dust += dt; if (v.dust > 0.16) { v.dust = 0; if (fx.dist(X * S, 0, Z * S) < 420) { fx.wake(X * S + ca * L * 1.45 + rnd(-0.6, 0.6), wy, Z * S - sa * L * 1.45 + rnd(-0.6, 0.6), 0.9); fx.wake(X * S - ca * L * 1.6 + rnd(-1.5, 1.5), wy, Z * S + sa * L * 1.6 + rnd(-1.5, 1.5), 1.5); } } }
          if (v.hp < v.mhp * 0.4) { v.acc = (v.acc || 0) + dt * 5; if (v.acc > 1) { v.acc = 0; fx.burn(X * S + rnd(-L, L) * ca * 0.6, wy + rnd(3, 6), Z * S - rnd(-L, L) * sa * 0.6, 1.6, true); } }
          continue;
        }
        veh(v.t, X, Z, ang, v.hang, v.kick, col, 0);
        this.vhit.push([X * S, this.groundY(X * S, Z * S) + 1.5, Z * S, v.id, v.o, this.um[v.t].hr || 2.7, ang]);
        if (v.mvg || (d && d.id === v.id && d.moving)) { v.dust += dt; if (v.dust > 0.22) { v.dust = 0; if (fx.dist(X * S, 0, Z * S) < 220) fx.dust(X * S - Math.cos(ang) * 3.2, Z * S + Math.sin(ang) * 3.2, 1, 1.8); } }
      }
    }
    // smoke screens and burning ground
    if (this.zoneFx.length) { let n = 0; for (const zf of this.zoneFx) { zf.t -= dt; if (zf.t <= 0) continue; this.zoneFx[n++] = zf; zf.a += dt * (zf.k === 'fire' ? 14 : 7);
        while (zf.a > 1) { zf.a -= 1; const a = rnd(6.28), r = Math.sqrt(Math.random()) * (zf.k === 'fire' ? 7.5 : 9), x = zf.x + Math.cos(a) * r, z = zf.z + Math.sin(a) * r;
          if (zf.k === 'fire') fx.burn(x, zf.y + 0.2, z, rnd(0.9, 1.5), false);
          else fx.smoke.add(x, zf.y + rnd(0.5, 2.5), z, rnd(-0.5, 0.5), rnd(0.2, 0.9), rnd(-0.5, 0.5), { life: rnd(5, 8), s0: rnd(3, 4.5), s1: rnd(7, 10), c0: [0.82, 0.83, 0.84], c1: [0.7, 0.71, 0.72], a: 0.85, drag: 0.6, g: 0.05, e0: 0.05, e1: 0.85 }); } }
      this.zoneFx.length = n; }
    // mines: yours always show, theirs only when you are almost on top of them
    if (this.mineSync || this.mineMesh.count) { this.mineSync = false; const M = sim.s.mines || [], cp = this.camera.position; let n = 0;
      for (const mn of M) { if (n >= 40) break; const X = mn.x * S, Z = mn.z * S; if (mn.o !== this.me && (X - cp.x) * (X - cp.x) + (Z - cp.z) * (Z - cp.z) > 81) continue; const r = mn.k === 'at' ? 1.9 : 1; this._m.compose(this._v.set(X, this.groundY(X, Z) + 0.03, Z), this._q.identity(), this._s.set(r, 1, r)); this.mineMesh.setMatrixAt(n, this._m); this.mineMesh.setColorAt(n, this._c.setRGB(mn.o === this.me ? 0.16 : 0.3, mn.o === this.me ? 0.2 : 0.08, 0.1)); n++; }
      this._s.set(1, 1, 1); this.mineMesh.count = n; this.mineMesh.instanceMatrix.needsUpdate = true; if (this.mineMesh.instanceColor) this.mineMesh.instanceColor.needsUpdate = true; }
    const dark = this._c.setRGB(0.05, 0.047, 0.045);
    for (const w of this.wrecks) { w.age += dt; veh(w.t, w.x, w.z, w.ang, w.hang, 0, dark, w.tilt); }
    // aircraft shot down fall burning; ships settle, roll over and go under
    if (this.crashes.length) { let n = 0; const burnt = this._c2 || (this._c2 = new THREE.Color());
      for (const c of this.crashes) {
        c.vy -= 2.2 * dt; c.y += c.vy * dt; c.x += Math.cos(c.ang) * c.sp * dt; c.z -= Math.sin(c.ang) * c.sp * dt; c.roll += c.rs * dt; c.pitch = Math.max(-1.1, c.pitch - 0.35 * dt);
        const X = c.x * S, Y = c.y * S, Z = c.z * S, g0 = Math.max(this.groundY(X, Z), this.waterY);
        if (Y <= g0 + 1) { if (g0 <= this.waterY + 0.01) fx.splash(X, g0, Z, 2.4); else { fx.explode(X, g0 + 0.8, Z, 2.2); fx.wreck(X, g0 + 1, Z, rnd(12, 20), 3); } continue; }
        const P = this.paint[c.o]; craft(c.t, c.x, c.y, c.z, c.ang, c.pitch, c.roll, 0, burnt.setRGB(P[0] * 0.3, P[1] * 0.3, P[2] * 0.3), time * 9);
        c.acc += dt * 30; while (c.acc > 1) { c.acc -= 1; fx.burn(X + rnd(-1, 1), Y + rnd(-0.5, 0.5), Z + rnd(-1, 1), 1.5, true); }
        this.crashes[n++] = c; }
      this.crashes.length = n; }
    if (this.sinking.length) { let n = 0; const grey = this._c2 || (this._c2 = new THREE.Color());
      for (const w of this.sinking) { w.age += dt; if (w.age > 16) { fx.splash(w.x * S, this.waterY, w.z * S, 1.6); continue; } const k = w.age / 16, P = this.paint[w.o];
        craft(w.t, w.x, this.waterY / S - k * k * 2.6, w.z, w.ang, -0.02 - k * 0.2, w.side * Math.min(0.75, w.age * 0.06), w.hang, grey.setRGB(P[0] * 0.35, P[1] * 0.35, P[2] * 0.35), 0);
        if (w.age < 9 && Math.random() < dt * 0.7) fx.explode(w.x * S + rnd(-12, 12) * Math.cos(w.ang), this.waterY + rnd(2, 5), w.z * S - rnd(-12, 12) * Math.sin(w.ang), rnd(0.8, 1.5), { noScorch: true });
        this.sinking[n++] = w; }
      this.sinking.length = n; }
    let fl = 0;
    for (const f of this.fallen) {
      f.t += dt; if (f.t > 9) continue; this.fallen[fl++] = f; const u = Math.min(1, f.t / 0.5), e = u * u * (3 - 2 * u), A = this.cloth[f.o];
      this.putSoldier(f.k, f.x, f.y + 0.1 * e - Math.max(0, f.t - 7.5) * 0.5, f.z, f.ang, f.ph, 0, 0, 0, A, e);
    }
    this.fallen.length = fl; this.hitN = hn;
    for (const k2 in this.pool) { const P = this.pool[k2]; P.body.count = P.n; P.body.instanceMatrix.needsUpdate = true; if (P.body.instanceColor) P.body.instanceColor.needsUpdate = true; P.head.count = P.hn; P.head.instanceMatrix.needsUpdate = true; if (P.head.instanceColor) P.head.instanceColor.needsUpdate = true; }
    for (const k2 in this.sold) { const P = this.sold[k2]; P.mesh.count = P.n; P.mesh.instanceMatrix.needsUpdate = true; P.anim.needsUpdate = true; P.tint.needsUpdate = true; }
    // strategic missiles
    for (const v of this.mv.values()) {
      v.t += dt;
      if (v.phase === 0) {
        const y = 1 + 4.2 * v.t * v.t; v.mesh.position.set(v.sx, y, v.sz); v.mesh.visible = y < 900; const X = v.sx * S, Z = v.sz * S, Y = (y - 2.6) * S;
        if (v.mesh.visible) { for (let i = 0; i < 3; i++) fx.smoke.add(X + rnd(-1, 1), Y - i * 3, Z + rnd(-1, 1), rnd(-2, 2), -rnd(4, 14), rnd(-2, 2), { life: rnd(5, 10), s0: 4, s1: rnd(14, 22), c0: [0.92, 0.9, 0.86], a: 0.6, drag: 0.7, heat: 2.2, e1: 0.7 }); fx.fire.add(X, Y, Z, 0, -22, 0, { life: 0.16, s0: 8, s1: 2.5, c0: [12, 8, 3.4], c1: [6, 2, 0.5], e0: -0.3, e1: 0.3 }); }
      } else {
        const p = this.warhead(v, v.t), p0 = this.warhead(v, v.t - 0.05); v.mesh.visible = true; v.mesh.position.set(p[0], p[1], p[2]);
        this._v.set(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]).normalize(); v.mesh.quaternion.setFromUnitVectors(this._Y, this._v);
        fx.fire.add(p[0] * S, p[1] * S, p[2] * S, 0, 0, 0, { life: 0.14, s0: 11, s1: 4, c0: [12, 7.5, 3], c1: [6, 2, 0.5], e0: -0.3, e1: 0.2 }); fx.smoke.add(p[0] * S, p[1] * S, p[2] * S, 0, 0, 0, { life: 3, s0: 3, s1: 9, c0: [0.9, 0.86, 0.8], a: 0.4, heat: 1.5 });
        if (v.kill && v.t >= v.kill) { fx.airburst(p[0] * S, p[1] * S, p[2] * S); this.W.remove(v.mesh); this.mv.delete(v.id); }
      }
    }
    if (this.later.length) { let n = 0; for (const l of this.later) { if (time >= l[0]) l[1](); else this.later[n++] = l; } this.later.length = n; }
    if (this.planes.length) { let n = 0; for (const p of this.planes) { p.t += dt; if (p.t > p.T) { this.scene.remove(p.g); continue; } const k = p.t * 125; p.g.position.set(p.x + p.dx * k - p.dz * p.side, 110 + Math.abs(p.side) * 0.1, p.z + p.dz * k + p.dx * p.side); p.g.rotation.z = Math.sin(p.t * 0.8 + p.side) * 0.06; this.planes[n++] = p; } this.planes.length = n; }
    if (LOOK.snow && dt > 0) for (let i = 0; i < 3; i++) fx.smoke.add(cp.x + rnd(-26, 26), cp.y + rnd(2, 14), cp.z + rnd(-26, 26), rnd(-0.6, 0.6), -rnd(1.6, 2.6), rnd(-0.6, 0.6), { life: rnd(2.5, 4.5), s0: 0.035, s1: 0.035, c0: [2.2, 2.3, 2.5], a: 0.9, e0: -1, e1: -1, wind: 0.7, spin: 0 });
    fx.setEnv(this._v.copy(this.sunDir).transformDirection(cam.matrixWorldInverse), this._c.set(LOOK.sun).multiplyScalar(LOOK.sunI * 0.33), this.hemiCol, this.scene.fog.color, this.scene.fog.density);
    fx.update(dt);
    this.vmSun.position.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    const gu = this.grade.uniforms; gu.uFlash.value = fx.flash > 0.01 ? fx.flash * fx.flash : 0; gu.uTime.value = time % 100;
    const r = this.renderer; if (this.dry) return;
    if (this.post) { this.vmPass.enabled = !!this.vmOn; this.composer.render(dt); }
    else { r.render(this.scene, cam); if (this.vmOn) { r.autoClear = false; r.clearDepth(); r.render(this.vmScene, this.vmCam); r.autoClear = true; } }
  }

  // ------------------------------------------------------------------ services for the soldier
  project(x, y, z) { this._v.set(x, y, z).project(this.camera); return [(this._v.x + 1) / 2 * this.w, (1 - this._v.y) / 2 * this.h, this._v.z < 1 && this._v.z > -1]; }
  // First thing a ray from (o) along unit (d) meets within max metres. team: whose shot it is (their own side is ignored).
  raycast(ox, oy, oz, dx, dy, dz, max, team) {
    let best = max; const hit = { t: max, kind: '', id: 0, tb: 0, head: 0, x: 0, y: 0, z: 0 }, sim = this.sim;
    { let t = 0, step = 1.2;
      while (t < best) {
        const nt = Math.min(best, t + step);
        if (oy + dy * nt < this.groundY(ox + dx * nt, oz + dz * nt)) { let a = t, b = nt; for (let i = 0; i < 7; i++) { const mid = (a + b) / 2; if (oy + dy * mid < this.groundY(ox + dx * mid, oz + dz * mid)) b = mid; else a = mid; } best = b; hit.kind = 'ground'; break; }
        t = nt; step = Math.min(5, step * 1.12);
      }
      if (dy < 0 && oy > this.waterY) { const tw = (this.waterY - oy) / dy; if (tw < best) { best = tw; hit.kind = 'water'; } } }
    const cs = CELL * S; let cx = Math.floor(ox / cs), cz = Math.floor(oz / cs), t = 0, last = 0;
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, tdx = dx !== 0 ? cs / Math.abs(dx) : 1e9, tdz = dz !== 0 ? cs / Math.abs(dz) : 1e9;
    let tmx = dx !== 0 ? ((dx > 0 ? (cx + 1) * cs : cx * cs) - ox) / dx : 1e9, tmz = dz !== 0 ? ((dz > 0 ? (cz + 1) * cs : cz * cs) - oz) / dz : 1e9;
    while (t < best) {
      if (cx >= 0 && cz >= 0 && cx < GW && cz < GH) {
        const c = cz * GW + cx, id = sim.occ[c];
        if (id > 0 && id !== last) { last = id; const v = this.bv.get(id); if (v) for (const b of v.cols) { const th = rayBox(ox, oy, oz, dx, dy, dz, b); if (th >= 0 && th < best) { best = th; hit.kind = 'wall'; hit.id = id; hit.tb = 1; hit.o = v.o; } } }
        const tl = this.treeGrid.get(c);
        if (tl) for (const tr of tl) { const th = rayCyl(ox, oz, dx, dz, tr[0], tr[1], tr[2]); if (th >= 0 && th < best) { const y = oy + dy * th, g = this.groundY(tr[0], tr[1]); if (y > g && y < g + tr[3]) { best = th; hit.kind = 'tree'; hit.id = 0; hit.tb = 0; } } }
      }
      if (tmx < tmz) { t = tmx; tmx += tdx; cx += sx; } else { t = tmz; tmz += tdz; cz += sz; }
    }
    const H = this.hit;
    for (let i = 0; i < this.hitN; i++) {
      const k = i * 6; if (H[k + 4] === team) continue; const kn = H[k + 5] ? 0.36 : 0;
      let th = raySphere(ox, oy, oz, dx, dy, dz, H[k], H[k + 1] + 1.62 - kn, H[k + 2], 0.2);
      if (th >= 0 && th < best) { best = th; hit.kind = 'unit'; hit.id = H[k + 3]; hit.tb = 0; hit.head = 1; continue; }
      th = raySphere(ox, oy, oz, dx, dy, dz, H[k], H[k + 1] + 1.12 - kn, H[k + 2], 0.38); const t2 = raySphere(ox, oy, oz, dx, dy, dz, H[k], H[k + 1] + 0.48, H[k + 2], 0.36); if (t2 >= 0 && (th < 0 || t2 < th)) th = t2;
      if (th >= 0 && th < best) { best = th; hit.kind = 'unit'; hit.id = H[k + 3]; hit.tb = 0; hit.head = 0; }
    }
    for (const v of this.vhit) { if (v[4] === team) continue; const th = raySphere(ox, oy, oz, dx, dy, dz, v[0], v[1], v[2], v[5]); if (th >= 0 && th < best) { best = th; hit.kind = 'veh'; hit.id = v[3]; hit.tb = 0; hit.head = 0; } }
    hit.t = best; hit.x = ox + dx * best; hit.y = oy + dy * best; hit.z = oz + dz * best; return hit;
  }
  // Push a standing body of radius r at (x, z), feet at y, out of walls and tree trunks. Returns [x, z].
  collide(x, z, y, r) {
    const sim = this.sim, cs = CELL * S, cx0 = Math.floor(x / cs), cz0 = Math.floor(z / cs), q = this._cq = (this._cq | 0) + 1;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = cx0 + i, cz = cz0 + j; if (cx < 0 || cz < 0 || cx >= GW || cz >= GH) continue; const c = cz * GW + cx, id = sim.occ[c];
      if (id > 0) {
        const v = this.bv.get(id);
        if (v && v.cq !== q) { v.cq = q; for (const b of v.cols) {
          if (b[1] > y + 1.5 || b[4] < y + 0.55) continue;
          const px = x < b[0] ? b[0] : x > b[3] ? b[3] : x, pz = z < b[2] ? b[2] : z > b[5] ? b[5] : z, ex = x - px, ez = z - pz, d2 = ex * ex + ez * ez;
          if (d2 >= r * r) continue;
          if (d2 > 1e-8) { const d = Math.sqrt(d2); x = px + ex / d * r; z = pz + ez / d * r; }
          else { const l = x - b[0], rr = b[3] - x, n = z - b[2], f = b[5] - z, mn = Math.min(l, rr, n, f); if (mn === l) x = b[0] - r; else if (mn === rr) x = b[3] + r; else if (mn === n) z = b[2] - r; else z = b[5] + r; }
        } }
      }
      const tl = this.treeGrid.get(c);
      if (tl) for (const tr of tl) { const ex = x - tr[0], ez = z - tr[1], rr = r + tr[2], d2 = ex * ex + ez * ez; if (d2 < rr * rr && d2 > 1e-8) { const d = Math.sqrt(d2); x = tr[0] + ex / d * rr; z = tr[1] + ez / d * rr; } }
    }
    const W = WORLD_W * S - 6, Hh = WORLD_H * S - 6; this._col = this._col || [0, 0]; this._col[0] = clamp(x, 6, W); this._col[1] = clamp(z, 6, Hh); return this._col;
  }
}

function rayBox(ox, oy, oz, dx, dy, dz, b) {
  let t0 = 0, t1 = 1e9;
  if (Math.abs(dx) < 1e-9) { if (ox < b[0] || ox > b[3]) return -1; } else { let a = (b[0] - ox) / dx, c = (b[3] - ox) / dx; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(dy) < 1e-9) { if (oy < b[1] || oy > b[4]) return -1; } else { let a = (b[1] - oy) / dy, c = (b[4] - oy) / dy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(dz) < 1e-9) { if (oz < b[2] || oz > b[5]) return -1; } else { let a = (b[2] - oz) / dz, c = (b[5] - oz) / dz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  return t0;
}
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const mx = ox - cx, my = oy - cy, mz = oz - cz, b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - r * r; if (c > 0 && b > 0) return -1;
  const disc = b * b - c; if (disc < 0) return -1; const t = -b - Math.sqrt(disc); return t < 0 ? 0 : t;
}
function rayCyl(ox, oz, dx, dz, cx, cz, r) {
  const a = dx * dx + dz * dz; if (a < 1e-9) return -1; const mx = ox - cx, mz = oz - cz, b = mx * dx + mz * dz, c = mx * mx + mz * mz - r * r, disc = b * b - a * c; if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a; return t < 0 ? -1 : t;
}
