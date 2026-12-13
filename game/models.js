// game/models.js — every building and vehicle is built here from boxes, cylinders and roofs. No model files.
// A model is: body (lit, vertex-coloured), glow (windows and lamps, brightened at dusk), optional rotating head.
// Models face +x (toward the enemy for the west city); the east city's are turned around by the renderer.

import * as THREE from './three.js';
import { ASSETS } from './assets.js';
import { CELL, B, TEAMS } from './data.js';

const _c = new THREE.Color();
export function lin(c) { if (Array.isArray(c)) return c; _c.set(c); return [_c.r, _c.g, _c.b]; }
const mul = (c, k) => { const a = lin(c); return [a[0] * k, a[1] * k, a[2] * k]; };
function rng(seed) { let r = seed | 0; return () => { r = (r + 0x6D2B79F5) | 0; let x = Math.imul(r ^ (r >>> 15), r | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

const C = {
  stone: 0xb9b3a4, stoneL: 0xd6d0c0, conc: 0x8f8f88, concL: 0xb4b1a7, concD: 0x585b5c, asphalt: 0x3b3d40,
  brick: 0x99583f, brickD: 0x7a4634, plaster: 0xd8cdb4, plasterW: 0xe7e1d2, plasterY: 0xd4bb86, plasterP: 0xc9a08b,
  roofT: 0xa5482d, roofS: 0x47525d, roofB: 0x6a4a3a, copper: 0x5f9480, metal: 0x737a80, metalD: 0x3b4045, steel: 0x7d8389, white: 0xe9e9e4,
  olive: 0x5b6243, oliveD: 0x454b33, khaki: 0x8c8457, sand: 0xb9a779, wood: 0x8a6a3c, dirt: 0x76694f,
  lawn: 0x5e7d3b, hedge: 0x3e6832, leaf: 0x4b7a37, leafD: 0x355e2c, trunk: 0x5a4330,
  warn: 0xdba514, black: 0x18191a, red: 0xb5372c, glass: 0x2a3b47, glassB: 0x5e7488, blueC: 0x8996a2,
};

export class Geo {
  constructor() { this.p = []; this.c = []; this.xf = null; this.col = []; this.part = null; this.pa = []; this.mask = 1; this.ma = []; }
  // remember a solid block so soldiers and bullets can collide with what they see: [x0, y0, z0, x1, y1, z1]
  rec(x0, y0, z0, x1, y1, z1) {
    if (this.xf) {
      const e = this.xf.elements; let a = 1e9, b = 1e9, c = 1e9, d = -1e9, f = -1e9, g = -1e9;
      for (let i = 0; i < 8; i++) { const x = i & 1 ? x1 : x0, y = i & 2 ? y1 : y0, z = i & 4 ? z1 : z0, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; if (X < a) a = X; if (X > d) d = X; if (Y < b) b = Y; if (Y > f) f = Y; if (Z < c) c = Z; if (Z > g) g = Z; }
      x0 = a; y0 = b; z0 = c; x1 = d; y1 = f; z1 = g;
    }
    this.col.push([x0, y0, z0, x1, y1, z1]);
  }
  v(pt, col) {
    let x = pt[0], y = pt[1], z = pt[2];
    if (this.xf) { const e = this.xf.elements, a = x, b = y, c = z; x = e[0] * a + e[4] * b + e[8] * c + e[12]; y = e[1] * a + e[5] * b + e[9] * c + e[13]; z = e[2] * a + e[6] * b + e[10] * c + e[14]; }
    this.p.push(x, y, z); this.c.push(col[0], col[1], col[2]); if (this.part !== null) { this.pa.push(this.part); this.ma.push(this.mask); }
  }
  tri(a, b, c, col) { col = lin(col); this.v(a, col); this.v(b, col); this.v(c, col); return this; }
  quad(a, b, c, d, col, colTop) { col = lin(col); const t = colTop ? lin(colTop) : col; this.v(a, col); this.v(b, col); this.v(c, t); this.v(a, col); this.v(c, t); this.v(d, t); return this; }
  // box centred on x,z standing on y. Walls darken toward the ground, which reads as contact shadow.
  box(x, y, z, w, h, d, col, top, ao = 0.78) {
    const c = lin(col), lo = mul(c, ao), t = top !== undefined ? lin(top) : c, x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    if (h >= 0.3 && w >= 0.1 && d >= 0.1 && w * d >= 0.05) this.rec(x0, y, z0, x1, y1, z1);
    this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], lo, c);
    this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], lo, c);
    this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], lo, c);
    this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], lo, c);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], t);
    return this;
  }
  cyl(x, y, z, r0, r1, h, col, seg = 12, cap = true, ao = 0.8) {
    const c = lin(col), lo = mul(c, ao);
    if (h >= 0.3 && r0 >= 0.1) { const r = Math.max(r0, r1) * 0.86; this.rec(x - r, y, z - r, x + r, y + h, z + r); }
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      this.quad([x + c0 * r0, y, z + s0 * r0], [x + c1 * r0, y, z + s1 * r0], [x + c1 * r1, y + h, z + s1 * r1], [x + c0 * r1, y + h, z + s0 * r1], lo, c);
      if (cap && r1 > 0.001) this.tri([x, y + h, z], [x + c0 * r1, y + h, z + s0 * r1], [x + c1 * r1, y + h, z + s1 * r1], c);
    }
    return this;
  }
  tube(a, b, r, col, seg = 6) {
    const c = lin(col), d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), u = new THREE.Vector3(), w = new THREE.Vector3();
    u.set(0, 1, 0); if (Math.abs(d.clone().normalize().y) > 0.9) u.set(1, 0, 0);
    w.crossVectors(d, u).normalize(); u.crossVectors(w, d).normalize();
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const o0 = [u.x * Math.cos(a0) * r + w.x * Math.sin(a0) * r, u.y * Math.cos(a0) * r + w.y * Math.sin(a0) * r, u.z * Math.cos(a0) * r + w.z * Math.sin(a0) * r];
      const o1 = [u.x * Math.cos(a1) * r + w.x * Math.sin(a1) * r, u.y * Math.cos(a1) * r + w.y * Math.sin(a1) * r, u.z * Math.cos(a1) * r + w.z * Math.sin(a1) * r];
      this.quad([a[0] + o0[0], a[1] + o0[1], a[2] + o0[2]], [a[0] + o1[0], a[1] + o1[1], a[2] + o1[2]], [b[0] + o1[0], b[1] + o1[1], b[2] + o1[2]], [b[0] + o0[0], b[1] + o0[1], b[2] + o0[2]], c);
      this.tri([b[0], b[1], b[2]], [b[0] + o0[0], b[1] + o0[1], b[2] + o0[2]], [b[0] + o1[0], b[1] + o1[1], b[2] + o1[2]], c);
    }
    return this;
  }
  // gable roof: ridge along x (alongX) or along z
  gable(x, y, z, w, h, d, col, alongX = true, endCol) {
    const c = lin(col), e = endCol !== undefined ? lin(endCol) : mul(c, 0.8), x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    if (alongX) {
      this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z], [x0, y1, z], mul(c, 0.85), c); this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z], [x1, y1, z], mul(c, 0.85), c);
      this.tri([x1, y, z1], [x1, y, z0], [x1, y1, z], e); this.tri([x0, y, z0], [x0, y, z1], [x0, y1, z], e);
    } else {
      this.quad([x1, y, z1], [x1, y, z0], [x, y1, z0], [x, y1, z1], mul(c, 0.85), c); this.quad([x0, y, z0], [x0, y, z1], [x, y1, z1], [x, y1, z0], mul(c, 0.85), c);
      this.tri([x0, y, z1], [x1, y, z1], [x, y1, z1], e); this.tri([x1, y, z0], [x0, y, z0], [x, y1, z0], e);
    }
    return this;
  }
  dome(x, y, z, r, col, seg = 10, rings = 4, sy = 1) {
    const c = lin(col);
    for (let j = 0; j < rings; j++) {
      const p0 = j / rings * Math.PI / 2, p1 = (j + 1) / rings * Math.PI / 2, r0 = Math.cos(p0) * r, r1 = Math.cos(p1) * r, y0 = y + Math.sin(p0) * r * sy, y1 = y + Math.sin(p1) * r * sy;
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
        this.quad([x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0], [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0], [x + Math.cos(a1) * r1, y1, z + Math.sin(a1) * r1], [x + Math.cos(a0) * r1, y1, z + Math.sin(a0) * r1], mul(c, 0.86 + 0.14 * j / rings), c);
      }
    }
    return this;
  }
  // half-pipe roof (Quonset hut) with its axis along z
  arch(x, y, z, w, h, len, col, endCol, seg = 8) {
    const c = lin(col), e = lin(endCol !== undefined ? endCol : mul(c, 0.7)), z0 = z - len / 2, z1 = z + len / 2;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI, a1 = (i + 1) / seg * Math.PI, x0 = x + Math.cos(a0) * w / 2, y0 = y + Math.sin(a0) * h, x1 = x + Math.cos(a1) * w / 2, y1 = y + Math.sin(a1) * h;
      this.quad([x0, y0, z1], [x0, y0, z0], [x1, y1, z0], [x1, y1, z1], mul(c, 0.8 + 0.2 * Math.sin((a0 + a1) / 2)));
      this.tri([x, y, z1], [x0, y0, z1], [x1, y1, z1], e); this.tri([x, y, z0], [x1, y1, z0], [x0, y0, z0], e);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.pa.length) { g.setAttribute('part', new THREE.Float32BufferAttribute(this.pa, 1)); g.setAttribute('mask', new THREE.Float32BufferAttribute(this.ma, 1)); }
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}

const DARKWIN = [0.03, 0.045, 0.06];
// A grid of windows on all four walls of a box. Lit ones glow at dusk; in daylight they read as dark glass.
function windows(g, R, x, y, z, w, h, d, nx, nz, rows, o = {}) {
  const lit = o.lit === undefined ? 0.55 : o.lit, ww = o.ww || 0.62, wh = o.wh || 0.5, e = 0.014, tone = o.cool ? [0.72, 0.9, 1.0] : [1.0, 0.78, 0.46];
  for (let r = 0; r < rows; r++) {
    const y0 = y + (r + (1 - wh) / 2) * (h / rows), y1 = y0 + wh * h / rows;
    for (let s = 0; s < 4; s++) {
      if (o.sides && !o.sides.includes(s)) continue;
      const n = s < 2 ? nx : nz, len = s < 2 ? w : d;
      for (let i = 0; i < n; i++) {
        const a0 = -len / 2 + (i + (1 - ww) / 2) * len / n, a1 = a0 + ww * len / n, on = R() < lit, k = 0.7 + R() * 0.55, c = on ? [tone[0] * k, tone[1] * k, tone[2] * k] : DARKWIN;
        if (s === 0) g.quad([x + a0, y0, z + d / 2 + e], [x + a1, y0, z + d / 2 + e], [x + a1, y1, z + d / 2 + e], [x + a0, y1, z + d / 2 + e], c);
        else if (s === 1) g.quad([x + a1, y0, z - d / 2 - e], [x + a0, y0, z - d / 2 - e], [x + a0, y1, z - d / 2 - e], [x + a1, y1, z - d / 2 - e], c);
        else if (s === 2) g.quad([x + w / 2 + e, y0, z + a1], [x + w / 2 + e, y0, z + a0], [x + w / 2 + e, y1, z + a0], [x + w / 2 + e, y1, z + a1], c);
        else g.quad([x - w / 2 - e, y0, z + a0], [x - w / 2 - e, y0, z + a1], [x - w / 2 - e, y1, z + a1], [x - w / 2 - e, y1, z + a0], c);
      }
    }
  }
}
function tree(g, R, x, z, s = 1, y = 0) {
  g.cyl(x, y, z, 0.07 * s, 0.05 * s, 0.4 * s, C.trunk, 5, false);
  if (R() < 0.5) { g.cyl(x, y + 0.3 * s, z, 0.42 * s, 0.12 * s, 0.55 * s, C.leafD, 7, false); g.cyl(x, y + 0.7 * s, z, 0.3 * s, 0, 0.6 * s, C.leaf, 7, false); }
  else g.dome(x, y + 0.35 * s, z, 0.42 * s, R() < 0.5 ? C.leaf : C.hedge, 7, 3, 1.25);
}
function beacon(gl, x, y, z, col = [1.6, 0.18, 0.1], s = 0.09) { gl.box(x, y, z, s, s, s, col, col, 1); }
function lamp(g, gl, x, z, h = 1.1) { g.cyl(x, 0, z, 0.035, 0.03, h, C.metalD, 5, false); gl.box(x, h, z, 0.13, 0.07, 0.13, [1.3, 1.05, 0.6], [1.3, 1.05, 0.6], 1); }
function crates(g, R, x, z, n = 3, col = C.wood) { for (let i = 0; i < n; i++) g.box(x + (R() - 0.5) * 0.5, 0.06 + (i > 1 ? 0.26 : 0), z + (R() - 0.5) * 0.5, 0.28, 0.26, 0.28, i % 2 ? col : C.khaki); }

// ------------------------------------------------------------------ buildings
const BUILD = {
  hall(g, gl, T, R) {
    g.box(0, 0, 0, 5.8, 0.14, 5.8, C.stoneL); g.box(-0.2, 0.14, 0, 4.9, 0.12, 4.9, C.stone);
    g.box(-0.4, 0.26, 0, 3.4, 2.0, 4.4, C.plasterW); g.box(-0.4, 2.26, 0, 3.6, 0.14, 4.6, C.stoneL);
    g.gable(-0.4, 2.4, 0, 3.4, 0.75, 4.5, C.roofS, false, C.plasterW);
    windows(gl, R, -0.4, 0.5, 0, 3.4, 1.6, 4.4, 5, 7, 2, { lit: 0.7 });
    for (let i = 0; i < 6; i++) g.box(1.72, 0.26, -1.45 + i * 0.58, 0.17, 1.72, 0.17, C.stoneL);
    g.box(1.72, 1.98, 0, 0.55, 0.24, 3.4, C.stoneL); g.gable(1.6, 2.22, 0, 0.78, 0.6, 3.4, C.stone, true, C.stoneL);
    g.box(2.3, 0.14, 0, 0.5, 0.07, 3.0, C.stoneL); g.box(2.15, 0.21, 0, 0.36, 0.06, 3.0, C.stoneL);
    g.box(-0.9, 2.3, 0, 1.3, 3.0, 1.3, C.plasterW); g.box(-0.9, 5.3, 0, 1.5, 0.12, 1.5, C.stoneL);
    for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2, cx = -0.9 + Math.cos(a) * 0.665, cz = Math.sin(a) * 0.665; gl.box(cx, 4.35, cz, s % 2 ? 0.7 : 0.03, 0.7, s % 2 ? 0.03 : 0.7, [1.25, 1.1, 0.78], [1.25, 1.1, 0.78], 1); }
    g.dome(-0.9, 5.42, 0, 0.62, C.copper, 10, 4, 1.1); g.cyl(-0.9, 6.05, 0, 0.045, 0.02, 1.1, C.metalD, 5, false);
    g.box(-0.6, 6.75, 0, 0.6, 0.34, 0.035, T, T, 1);
    for (const z of [-1.95, 1.95]) g.box(1.32, 0.75, z, 0.05, 1.25, 0.42, T, T, 0.9);
    g.box(-0.4, 2.27, 0, 3.64, 0.06, 4.64, T, T, 1);
    for (const p of [[2.4, 2.4], [2.4, -2.4], [-2.5, 2.4], [-2.5, -2.4]]) tree(g, R, p[0], p[1], 1.15, 0.14);
    lamp(g, gl, 2.55, 1.2); lamp(g, gl, 2.55, -1.2);
    return { h: 7.2 };
  },
  house(g, gl, T, R, lvl) {
    if (lvl === 0) {
      g.box(0, 0, 0, 3.7, 0.05, 3.7, C.lawn, C.lawn, 1);
      const spots = [[-0.9, -0.85, 1], [0.95, -0.75, 0], [-0.15, 0.95, 1]], wall = [C.plaster, C.plasterY, C.plasterP, C.plasterW], roof = [C.roofT, C.roofS, C.roofB];
      for (const s of spots) {
        const w = 1.25 + R() * 0.25, d = 1.0 + R() * 0.15, ax = s[2] === 1, bw = ax ? w : d, bd = ax ? d : w;
        g.box(s[0], 0.05, s[1], bw, 0.72, bd, wall[Math.floor(R() * 4)]);
        g.gable(s[0], 0.77, s[1], bw + 0.16, 0.5, bd + 0.16, roof[Math.floor(R() * 3)], ax, C.plasterW);
        g.box(s[0] + (ax ? 0.3 : 0.2), 0.95, s[1] + 0.2, 0.14, 0.42, 0.14, C.brickD);
        windows(gl, R, s[0], 0.22, s[1], bw, 0.42, bd, ax ? 3 : 2, ax ? 2 : 3, 1, { lit: 0.6, ww: 0.42, wh: 0.7 });
      }
      for (const z of [-1.78, 1.78]) g.box(0, 0.05, z, 3.5, 0.2, 0.1, C.hedge);
      g.box(1.2, 0.05, 0.9, 0.9, 0.012, 0.3, C.concL, C.concL, 1);
      tree(g, R, 1.3, 1.25, 1.0); tree(g, R, -1.45, 0.25, 0.85); tree(g, R, 0.2, -0.05, 0.7);
      return { h: 1.5 };
    }
    if (lvl === 1) {
      g.box(0, 0, 0, 3.7, 0.07, 3.7, C.concL, C.concL, 1);
      g.box(-0.8, 0.07, 0, 1.5, 3.0, 3.3, C.brick); g.box(-0.8, 3.07, 0, 1.6, 0.12, 3.4, C.concL);
      g.box(0.9, 0.07, -0.85, 1.6, 2.4, 1.6, C.plaster); g.box(0.9, 2.47, -0.85, 1.7, 0.12, 1.7, C.concL);
      windows(gl, R, -0.8, 0.25, 0, 1.5, 2.7, 3.3, 3, 6, 5, { lit: 0.6 }); windows(gl, R, 0.9, 0.25, -0.85, 1.6, 2.1, 1.6, 3, 3, 4, { lit: 0.6 });
      for (let f = 1; f < 5; f++) g.box(0.06, 0.07 + f * 0.56, 0.45, 0.22, 0.05, 2.0, C.concL);
      g.box(-0.9, 3.19, 0.8, 0.5, 0.3, 0.6, C.metal); g.cyl(-0.7, 3.19, -0.9, 0.24, 0.24, 0.42, C.wood, 8); g.box(1.0, 2.59, -0.8, 0.45, 0.22, 0.45, C.metal);
      g.quad([0.0, 0.62, 0.9], [0.0, 0.62, 1.6], [0.5, 0.48, 1.6], [0.5, 0.48, 0.9], T);
      tree(g, R, 1.2, 1.0, 1.1, 0.07); tree(g, R, 0.7, 1.45, 0.8, 0.07); g.box(1.3, 0.07, 0.3, 0.5, 0.18, 0.1, C.hedge);
      return { h: 3.5 };
    }
    g.box(0, 0, 0, 3.7, 0.07, 3.7, C.concL, C.concL, 1); g.box(0, 0.07, 0, 3.1, 0.85, 3.1, C.conc);
    windows(gl, R, 0, 0.2, 0, 3.1, 0.6, 3.1, 5, 5, 1, { lit: 0.8, wh: 0.7 });
    g.box(0, 0.92, 0, 2.25, 7.3, 2.25, C.blueC);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * 1.13, 0.92, sz * 1.13, 0.16, 7.5, 0.16, C.concL);
    for (let f = 0; f < 13; f++) windows(gl, R, 0, 1.05 + f * 0.55, 0, 2.25, 0.55, 2.25, 3, 3, 1, { lit: 0.62, ww: 0.86, wh: 0.55 });
    g.box(0, 8.22, 0, 2.4, 0.14, 2.4, C.concL); g.box(0, 8.36, 0, 1.4, 0.5, 1.4, C.concD); g.box(0.4, 8.86, 0.3, 0.4, 0.25, 0.4, C.metal);
    g.cyl(-0.3, 8.86, -0.3, 0.03, 0.02, 1.3, C.metalD, 5, false); beacon(gl, -0.3, 10.16, -0.3);
    g.box(0, 0.93, 0, 3.14, 0.07, 3.14, T, T, 1);
    tree(g, R, 1.6, 1.6, 0.9, 0.07); tree(g, R, -1.6, 1.6, 0.9, 0.07);
    return { h: 9.3 };
  },
  market(g, gl, T, R, lvl) {
    if (lvl === 0) {
      g.box(0, 0, 0, 3.7, 0.05, 3.7, C.asphalt, C.asphalt, 1);
      g.box(-0.7, 0.05, 0, 2.0, 1.05, 3.1, C.plaster); g.box(-0.7, 1.1, 0, 2.1, 0.1, 3.2, C.concL); g.box(-0.9, 1.2, 0.6, 0.5, 0.25, 0.6, C.metal);
      g.quad([0.3, 0.98, -1.5], [0.3, 0.98, 1.5], [0.95, 0.7, 1.5], [0.95, 0.7, -1.5], T);
      for (let i = 0; i < 5; i++) g.quad([0.3, 0.985, -1.5 + i * 0.6 + 0.3], [0.3, 0.985, -1.5 + i * 0.6 + 0.6], [0.95, 0.705, -1.5 + i * 0.6 + 0.6], [0.95, 0.705, -1.5 + i * 0.6 + 0.3], C.white);
      windows(gl, R, -0.7, 0.18, 0, 2.0, 0.55, 3.1, 1, 5, 1, { lit: 0.95, ww: 0.8, wh: 0.9, sides: [2] });
      g.box(-0.7, 1.2, -0.2, 0.1, 0.42, 1.5, T, T, 0.9);
      const tent = [C.red, 0x2f6f9f, C.warn];
      for (let i = 0; i < 3; i++) { const z = -1.1 + i * 1.1; g.box(1.45, 0.05, z, 0.5, 0.32, 0.6, C.wood); g.gable(1.45, 0.66, z, 0.7, 0.24, 0.8, tent[i], false); for (const dz of [-0.33, 0.33]) g.cyl(1.72, 0.05, z + dz, 0.02, 0.02, 0.62, C.metalD, 4, false); }
      crates(g, R, -1.55, 1.5, 3);
      return { h: 1.5 };
    }
    if (lvl === 1) {
      g.box(0, 0, 0, 3.7, 0.07, 3.7, C.concL, C.concL, 1);
      g.box(-0.1, 0.07, 0, 2.9, 3.9, 2.5, C.blueC); g.box(-0.1, 3.97, 0, 3.0, 0.14, 2.6, C.concL);
      for (let f = 0; f < 6; f++) windows(gl, R, -0.1, 0.25 + f * 0.62, 0, 2.9, 0.62, 2.5, 4, 3, 1, { lit: 0.7, ww: 0.9, wh: 0.55, cool: true });
      g.box(1.5, 0.75, 0, 0.6, 0.07, 1.4, T, T, 1); g.box(-0.5, 4.11, 0.3, 0.9, 0.4, 0.8, C.metal); g.box(0.7, 4.11, -0.5, 0.5, 0.25, 0.5, C.metalD);
      g.box(-0.1, 4.11, -1.1, 2.0, 0.55, 0.08, T, T, 1);
      tree(g, R, 1.6, 1.55, 1.0, 0.07); tree(g, R, 1.6, -1.55, 1.0, 0.07); lamp(g, gl, 1.7, 0.9); lamp(g, gl, 1.7, -0.9);
      return { h: 4.6 };
    }
    g.box(0, 0, 0, 3.7, 0.07, 3.7, C.concL, C.concL, 1); g.box(0, 0.07, 0, 3.2, 1.0, 3.2, C.concD);
    windows(gl, R, 0, 0.2, 0, 3.2, 0.75, 3.2, 4, 4, 1, { lit: 0.9, ww: 0.88, wh: 0.8, cool: true });
    g.box(0, 1.07, 0, 2.3, 8.2, 2.3, C.glassB);
    for (let i = -1; i <= 1; i++) { for (const s of [-1, 1]) { g.box(i * 0.76, 1.07, s * 1.17, 0.07, 8.3, 0.07, C.concL); g.box(s * 1.17, 1.07, i * 0.76, 0.07, 8.3, 0.07, C.concL); } }
    for (let f = 0; f < 14; f++) windows(gl, R, 0, 1.2 + f * 0.57, 0, 2.3, 0.57, 2.3, 3, 3, 1, { lit: 0.6, ww: 0.84, wh: 0.6, cool: true });
    g.box(0, 9.27, 0, 1.7, 1.9, 1.7, C.glassB); windows(gl, R, 0, 9.35, 0, 1.7, 1.7, 1.7, 2, 2, 3, { lit: 0.8, ww: 0.85, wh: 0.6, cool: true });
    gl.box(0, 11.17, 0, 1.78, 0.1, 1.78, [0.9, 1.15, 1.35], [0.9, 1.15, 1.35], 1);
    g.box(0, 11.27, 0, 1.0, 0.35, 1.0, C.concD); g.cyl(0, 11.62, 0, 0.05, 0.015, 1.9, C.metalD, 5, false); beacon(gl, 0, 13.5, 0);
    g.box(0, 8.7, 0, 2.36, 0.35, 2.36, T, T, 1);
    return { h: 11.8 };
  },
  plant(g, gl, T, R, lvl) {
    g.box(0, 0, 0, 5.8, 0.1, 5.8, C.concD, C.conc, 1);
    const hl = 3.2 + lvl * 0.5;
    g.box(-1.3, 0.1, -1.0, 2.7, 2.2, hl, C.brick); g.box(-1.3, 2.3, -1.0, 2.8, 0.12, hl + 0.1, C.concL); g.box(-1.3, 2.42, -1.0, 1.1, 0.45, hl - 0.6, C.metal);
    windows(gl, R, -1.3, 0.5, -1.0, 2.7, 1.6, hl, 3, 4, 2, { lit: 0.75, ww: 0.5, wh: 0.75 });
    g.box(0.08, 1.5, -1.0, 0.06, 0.4, hl * 0.8, T, T, 1);
    const smoke = [];
    for (const z of lvl > 1 ? [1.7, 2.4] : [2.0]) { g.cyl(-2.1, 0.1, z, 0.3, 0.2, 5.4, C.concL, 10); for (const y of [3.6, 4.6]) g.cyl(-2.1, y, z, 0.27, 0.25, 0.4, C.red, 10, false); beacon(gl, -2.1, 5.52, z + 0.2); smoke.push([-2.1, 5.6, z, 0]); }
    const towers = [[1.45, -1.3], [1.45, 1.35], [-0.3, 1.75]];
    for (let i = 0; i <= lvl && i < 3; i++) { const t = towers[i], s = i === 2 ? 0.8 : 1; g.cyl(t[0], 0.1, t[1], 1.25 * s, 0.84 * s, 2.3 * s, C.concL, 14, false); g.cyl(t[0], 0.1 + 2.3 * s, t[1], 0.84 * s, 0.98 * s, 1.3 * s, C.concL, 14, false); g.cyl(t[0], 0.1 + 3.5 * s, t[1], 0.9 * s, 0.9 * s, 0.01, C.black, 14, true); smoke.push([t[0], 3.8 * s, t[1], 1]); }
    for (let i = 0; i < 3; i++) { const x = 0.3 + i * 0.5; if (lvl > 1 && i === 0) continue; g.box(x, 0.1, 2.55, 0.3, 0.5, 0.35, C.metal); g.cyl(x, 0.6, 2.55, 0.03, 0.03, 0.45, C.metalD, 4, false); }
    for (const x of [2.5, 1.2]) { g.box(x, 0.1, 2.55, 0.08, 1.8, 0.08, C.metalD); g.box(x, 1.7, 2.55, 0.08, 0.06, 0.9, C.metalD); }
    g.tube([-0.0, 0.9, -1.0], [0.5, 0.9, -1.2], 0.09, C.metal);
    return { h: 5.6, smoke };
  },
  factory(g, gl, T, R) {
    g.box(0, 0, 0, 5.8, 0.08, 3.8, C.concD, C.conc, 1);
    g.box(-0.7, 0.08, -0.1, 3.9, 1.5, 3.1, 0x8d8679);
    for (let i = 0; i < 4; i++) { const x0 = -2.65 + i * 0.975, x1 = x0 + 0.975; gl.quad([x0, 1.58, -1.6], [x0, 1.58, 1.4], [x0, 2.18, 1.4], [x0, 2.18, -1.6], [0.3, 0.42, 0.5]); g.quad([x0, 2.18, 1.4], [x0, 2.18, -1.6], [x1, 1.58, -1.6], [x1, 1.58, 1.4], C.roofS); g.tri([x0, 1.58, 1.45], [x1, 1.58, 1.45], [x0, 2.18, 1.45], 0x8d8679); g.tri([x1, 1.58, -1.65], [x0, 1.58, -1.65], [x0, 2.18, -1.65], 0x8d8679); }
    windows(gl, R, -0.7, 0.3, -0.1, 3.9, 0.9, 3.1, 6, 1, 1, { lit: 0.7, ww: 0.6, wh: 0.6, sides: [0, 1] });
    for (const z of [-0.8, 0.6]) g.box(1.27, 0.08, z, 0.05, 1.05, 0.9, T, T, 0.85);
    g.box(2.15, 0.08, -1.25, 0.6, 0.5, 0.6, C.brickD); g.cyl(2.15, 0.58, -1.25, 0.24, 0.17, 4.2, C.brick, 9); g.cyl(2.15, 4.3, -1.25, 0.2, 0.19, 0.35, C.concD, 9, false);
    g.cyl(2.2, 0.08, 0.9, 0.5, 0.5, 1.25, C.white, 12, false); g.dome(2.2, 1.33, 0.9, 0.5, C.white, 12, 3, 0.5); g.cyl(2.2, 0.08, -0.15, 0.36, 0.36, 0.9, C.concL, 10);
    g.box(1.7, 0.08, 1.6, 1.2, 0.25, 0.5, C.conc); crates(g, R, 1.5, 1.6, 4); g.tube([1.27, 1.0, 0.9], [1.75, 1.0, 0.9], 0.07, C.metal);
    return { h: 4.6, smoke: [[2.15, 4.75, -1.25, 0]] };
  },
  lab(g, gl, T, R) {
    g.box(0, 0, 0, 3.7, 0.07, 3.7, C.stoneL, C.stoneL, 1);
    g.box(-0.35, 0.07, 0.45, 2.6, 1.5, 2.2, C.white); g.box(-0.35, 1.57, 0.45, 2.7, 0.1, 2.3, C.concL);
    windows(gl, R, -0.35, 0.55, 0.45, 2.6, 0.7, 2.2, 1, 1, 1, { lit: 1, ww: 0.92, wh: 0.7, cool: true });
    g.box(-0.35, 1.38, 0.45, 2.64, 0.12, 2.24, T, T, 1);
    g.cyl(0.85, 0.07, -0.95, 0.82, 0.82, 2.2, C.plasterW, 14, false); g.dome(0.85, 2.27, -0.95, 0.82, 0x86b9c9, 12, 4, 0.9);
    gl.box(0.85, 1.6, -0.95, 1.68, 0.1, 1.68, [0.5, 0.95, 1.2], [0.5, 0.95, 1.2], 1);
    g.cyl(-1.1, 1.67, -0.1, 0.05, 0.04, 0.7, C.metalD, 5, false);
    const m = new THREE.Matrix4().makeTranslation(-1.1, 2.4, -0.1).multiply(new THREE.Matrix4().makeRotationZ(0.7)); g.xf = m; g.cyl(0, 0, 0, 0.06, 0.52, 0.3, C.white, 10, false); g.cyl(0, 0, 0, 0.02, 0.02, 0.5, C.metalD, 4, false); g.xf = null;
    g.cyl(-0.9, 1.67, 1.0, 0.02, 0.02, 1.2, C.metalD, 4, false); beacon(gl, -0.9, 2.87, 1.0, [0.3, 1.2, 1.5]);
    g.box(-1.3, 1.67, 0.6, 0.5, 0.2, 0.5, C.metal);
    tree(g, R, 1.5, 1.5, 0.9, 0.07); tree(g, R, -1.55, -1.5, 0.9, 0.07);
    return { h: 3.2 };
  },
  barracks(g, gl, T, R) {
    g.box(0, 0, 0, 3.7, 0.05, 3.7, C.dirt, C.dirt, 1);
    for (const x of [-1.0, 0.45]) { g.arch(x, 0.05, -0.2, 1.3, 0.85, 2.9, C.olive, C.oliveD); gl.box(x, 0.3, 1.26, 0.3, 0.3, 0.02, [1.0, 0.8, 0.45], [1.0, 0.8, 0.45], 1); g.box(x, 0.05, 1.27, 0.3, 0.24, 0.02, C.black); }
    g.cyl(1.5, 0.05, 1.45, 0.03, 0.025, 2.3, C.metalD, 5, false); g.box(1.78, 1.95, 1.45, 0.55, 0.36, 0.03, T, T, 1);
    for (let i = 0; i < 6; i++) g.box(1.72, 0.05, -1.5 + i * 0.36, 0.26, 0.2 + (i % 2) * 0.12, 0.34, C.sand);
    for (const dx of [-0.25, 0.25]) for (const dz of [-0.25, 0.25]) g.cyl(1.35 + dx, 0.05, -0.2 + dz, 0.03, 0.03, 1.5, C.wood, 4, false);
    g.box(1.35, 1.5, -0.2, 0.75, 0.06, 0.75, C.wood); g.box(1.35, 1.56, -0.2, 0.7, 0.3, 0.7, C.oliveD); g.gable(1.35, 2.0, -0.2, 0.9, 0.3, 0.9, C.olive, true);
    crates(g, R, -0.3, 1.55, 3, C.oliveD); g.box(-1.0, 0.86, -0.2, 0.3, 0.02, 2.9, T, T, 1); g.box(0.45, 0.86, -0.2, 0.3, 0.02, 2.9, T, T, 1);
    return { h: 2.3 };
  },
  warfactory(g, gl, T, R) {
    g.box(0, 0, 0, 5.8, 0.1, 5.8, C.conc, C.concL, 1);
    g.box(-0.8, 0.1, 0, 3.8, 2.3, 4.6, C.steel); g.gable(-0.8, 2.4, 0, 4.0, 0.65, 4.7, 0x5c646b, false, C.steel);
    g.box(1.12, 0.1, 0, 0.04, 1.75, 2.6, C.black, C.black, 1);
    for (const z of [-1.4, 1.4]) g.box(1.14, 0.1, z, 0.12, 1.9, 0.2, T, T, 0.9); g.box(1.14, 1.9, 0, 0.12, 0.22, 3.0, T, T, 1);
    for (let i = 0; i < 6; i++) g.box(1.15, 0.1, -1.1 + i * 0.44, 0.02, 0.18, 0.22, i % 2 ? C.black : C.warn, undefined, 1);
    windows(gl, R, -0.8, 1.45, 0, 3.8, 0.5, 4.6, 5, 1, 1, { lit: 0.8, ww: 0.6, wh: 0.7, sides: [0, 1] });
    for (const z of [-0.9, 0.9]) gl.box(1.2, 2.18, z, 0.08, 0.1, 0.3, [1.35, 1.1, 0.6], [1.35, 1.1, 0.6], 1);
    for (const z of [-2.5, 2.5]) g.box(2.1, 0.1, z, 0.2, 2.7, 0.2, C.warn); g.box(2.1, 2.8, 0, 0.26, 0.26, 5.3, C.warn); g.box(2.1, 2.55, 0.7, 0.36, 0.25, 0.4, C.metalD); g.cyl(2.1, 1.9, 0.7, 0.015, 0.015, 0.65, C.black, 4, false);
    for (let i = 0; i < 4; i++) g.box(1.9 + (i % 2) * 0.55, 0.1, -1.6 + i * 1.05, 0.12, 0.012, 0.7, C.warn, C.warn, 1);
    for (const z of [-1.8, 1.8]) { g.cyl(-2.4, 0.1, z, 0.36, 0.36, 1.1, C.concL, 10, false); g.dome(-2.4, 1.2, z, 0.36, C.concL, 10, 2, 0.5); }
    for (const z of [-1.5, 0, 1.5]) g.box(-1.3, 3.02, z, 0.35, 0.22, 0.35, C.metalD);
    return { h: 3.4 };
  },
  silo(g, gl, T, R) {
    g.box(0, 0, 0, 5.8, 0.14, 5.8, C.conc, C.concL, 1);
    for (let i = 0; i < 12; i++) { const a = -2.6 + i * 0.47, c = i % 2 ? C.black : C.warn; g.box(a, 0.14, 2.72, 0.47, 0.012, 0.22, c, c, 1); g.box(a, 0.14, -2.72, 0.47, 0.012, 0.22, c, c, 1); g.box(2.72, 0.14, a, 0.22, 0.012, 0.47, c, c, 1); g.box(-2.72, 0.14, a, 0.22, 0.012, 0.47, c, c, 1); }
    g.cyl(0.3, 0.14, 0, 1.5, 1.5, 0.24, 0x6c7073, 18, true); g.cyl(0.3, 0.38, 0, 1.12, 1.12, 0.02, C.black, 18, true);
    g.box(-2.0, 0.14, -1.75, 1.3, 1.05, 1.5, C.concD); g.box(-2.0, 1.19, -1.75, 1.4, 0.1, 1.6, C.conc);
    gl.box(-1.34, 0.7, -1.75, 0.03, 0.16, 1.0, [1.3, 0.5, 0.2], [1.3, 0.5, 0.2], 1);
    g.cyl(-2.3, 1.29, -2.1, 0.02, 0.02, 1.3, C.metalD, 4, false);
    for (const p of [[2.5, 2.5], [2.5, -2.5], [-2.5, 2.5], [-2.5, -2.5]]) { g.cyl(p[0], 0.14, p[1], 0.05, 0.03, 3.0, C.metalD, 5, false); beacon(gl, p[0], 3.14, p[1]); }
    g.box(2.2, 0.14, 0, 0.22, 0.85, 2.8, C.concD); g.box(-1.9, 0.14, 1.6, 1.4, 0.4, 0.8, C.metal); g.tube([-1.2, 0.5, 1.6], [-0.9, 0.3, 0.9], 0.08, C.metalD);
    g.box(0.3, 0.14, 2.15, 2.6, 0.014, 0.4, T, T, 1); g.box(0.3, 0.14, -2.15, 2.6, 0.014, 0.4, T, T, 1);
    return { h: 1.6 };
  },
  turret(g, gl, T, R) {
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.box(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.78, 0.42, 0.3 + (i % 2) * 0.08, 0.42, i % 2 ? C.sand : C.khaki); }
    g.cyl(0, 0, 0, 0.5, 0.42, 0.6, C.concD, 10);
    return { h: 1.3, headPos: [0, 0.6, 0] };
  },
  cannon(g, gl, T, R) {
    g.cyl(0, 0, 0, 0.94, 0.8, 0.72, C.conc, 8); g.cyl(0, 0.72, 0, 0.62, 0.62, 0.08, C.concD, 10);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.78; g.box(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9, 0.3, 0.45, 0.3, C.concD); }
    return { h: 1.5, headPos: [0, 0.8, 0] };
  },
  // --- field works (1 unit = 4 m, so a man is 0.45 tall)
  camp(g, gl, T, R) {
    g.box(0, 0, 0, 3.8, 0.02, 3.8, C.dirt, C.dirt, 1);
    g.gable(-0.7, 0, -0.6, 1.5, 0.78, 2.0, C.khaki, false, C.oliveD); g.box(-0.7, 0, 0.42, 0.5, 0.5, 0.04, C.black);                    // command tent
    g.gable(0.95, 0, -0.95, 1.1, 0.56, 1.3, C.olive, false, C.oliveD); g.gable(0.95, 0, 0.75, 1.1, 0.56, 1.3, C.olive, false, C.oliveD);
    g.cyl(-1.55, 0, 1.45, 0.03, 0.02, 2.5, C.metalD, 5, false); g.box(-1.55, 2.2, 1.45, 0.5, 0.012, 0.012, C.metalD); g.box(-1.55, 1.9, 1.45, 0.012, 0.012, 0.4, C.metalD); gl.box(-1.55, 2.5, 1.45, 0.05, 0.05, 0.05, [1.6, 0.18, 0.1], [1.6, 0.18, 0.1], 1);
    g.cyl(0.1, 0, 1.5, 0.025, 0.02, 1.7, C.wood, 5, false); g.box(0.36, 1.32, 1.5, 0.5, 0.3, 0.015, T, T, 1);                          // the flag
    g.box(-0.1, 0, 0.9, 0.5, 0.2, 0.3, C.wood); g.box(-0.1, 0.2, 0.9, 0.44, 0.012, 0.26, C.plasterW, C.plasterW, 1);                     // map table
    crates(g, R, 1.5, -0.1, 3); crates(g, R, -1.5, 0.3, 2, C.khaki);
    for (let i = 0; i < 5; i++) g.box(1.75, 0, -1.6 + i * 0.42, 0.2, 0.26, 0.4, i % 2 ? C.sand : C.khaki);
    return { h: 1.4, smoke: [[0.2, 0.4, -0.2, 0]] };
  },
  depot(g, gl, T, R) {
    g.box(0, 0, 0, 3.8, 0.02, 3.8, C.dirt, C.dirt, 1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.box(-1.2 + i * 0.36, j * 0.3, -1.1 + (j % 2) * 0.05, 0.34, 0.29, 0.5, (i + j) % 2 ? C.wood : C.khaki);
    for (let i = 0; i < 9; i++) g.cyl(0.6 + (i % 3) * 0.36, 0, -1.3 + ((i / 3) | 0) * 0.36, 0.16, 0.16, 0.46, i % 4 === 0 ? C.red : C.oliveD, 8);
    g.gable(-0.8, 0, 0.9, 1.7, 0.6, 1.5, C.oliveD, true, C.olive); g.box(0.9, 0, 0.9, 1.3, 0.34, 0.9, C.olive); g.box(0.9, 0.34, 0.9, 1.34, 0.03, 0.94, T, T, 1);
    for (let i = 0; i < 4; i++) g.box(1.7, 0, 0.3 + i * 0.36, 0.2, 0.24, 0.34, i % 2 ? C.sand : C.khaki);
    return { h: 1.0 };
  },
  wall(g, gl, T, R) {
    for (let t = 0; t < 4; t++) for (let i = 0; i < 8 - (t % 2); i++) g.box((t % 2 ? 0.02 : -0.02) + (R() - 0.5) * 0.02, t * 0.082, -0.875 + i * 0.25 + (t % 2) * 0.125, 0.22 - t * 0.015, 0.086, 0.235, [0x9a8f6e, 0x8c8262, 0xa39878][(i + t * 2) % 3], undefined, 0.86);
    return { h: 0.34 };
  },
  wire(g, gl, T, R) {
    for (const z of [-0.9, 0, 0.9]) { g.box(0, 0, z, 0.03, 0.3, 0.03, C.wood); g.box(-0.18, 0, z, 0.03, 0.2, 0.03, C.wood); g.box(0.18, 0, z, 0.03, 0.2, 0.03, C.wood); }
    for (const [x0, y0, x1, y1] of [[0, 0.28, 0, 0.28], [0, 0.18, 0, 0.18], [-0.18, 0.18, 0.18, 0.06], [0.18, 0.18, -0.18, 0.06], [0, 0.28, -0.18, 0.1], [0, 0.28, 0.18, 0.1]]) for (const z of [-0.9, 0]) g.tube([x0, y0, z], [x1, y1, z + 0.9], 0.008, C.metalD, 3);
    g.rec(-0.2, 0, -0.95, 0.2, 0.3, 0.95);
    return { h: 0.3 };
  },
  ruin(g, gl, T, R) {
    const wall = [C.brick, C.plaster, C.brickD, C.plasterY][(R() * 4) | 0], dark = 0x3a3632;
    g.box(0, 0, 0, 3.7, 0.04, 3.7, C.dirt, C.dirt, 1);
    const seg = (x, z, w, d, h) => { g.box(x, 0, z, w, h, d, wall, undefined, 0.8); g.box(x, h, z, w * 0.7, 0.06, d * 0.7, dark, dark, 1); };
    seg(-1.5, 0, 0.16, 3.0, 0.5 + R() * 1.1); seg(1.5, 0.4, 0.16, 2.2, 0.4 + R() * 0.9); seg(-0.2, -1.5, 2.4, 0.16, 0.6 + R() * 1.2); seg(0.6, 1.5, 1.6, 0.16, 0.3 + R() * 0.7); seg(-1.5, -1.5, 0.3, 0.3, 1.5 + R() * 0.6);
    g.box(1.1, 0, -0.9, 0.34, 1.3 + R() * 0.8, 0.34, C.brickD);                                                          // what is left of the chimney
    for (let i = 0; i < 9; i++) { const s = 0.2 + R() * 0.4; g.box(-1 + R() * 2.2, 0, -1 + R() * 2.2, s, s * 0.6, s, i % 3 ? wall : dark, undefined, 0.75); }
    g.box(0.3, 0.02, 0.2, 1.4, 0.05, 0.1, C.wood); g.box(-0.4, 0.02, 0.6, 0.1, 0.05, 1.2, C.wood);
    return { h: 1.6 };
  },
  airfield(g, gl, T, R) {
    g.box(0, 0, 0, 5.8, 0.05, 5.8, C.dirt, 0x66704c, 1); g.box(0, 0.05, 1.75, 5.8, 0.02, 1.5, C.asphalt, C.asphalt, 1);
    for (let i = 0; i < 6; i++) g.box(-2.4 + i * 0.96, 0.07, 1.75, 0.5, 0.006, 0.08, C.white, C.white, 1);
    g.arch(-1.35, 0.05, -1.2, 2.7, 1.35, 2.7, 0x6d7466, 0x1d2022, 8); g.box(-1.35, 0.05, -2.56, 2.5, 1.2, 0.05, 0x4c5248);
    g.box(1.75, 0.05, -1.7, 1.0, 1.7, 1.0, C.concL); g.box(1.75, 1.75, -1.7, 1.26, 0.46, 1.26, C.metalD); gl.box(1.75, 1.82, -1.7, 1.28, 0.3, 1.28, [0.5, 0.75, 0.9], [0.5, 0.75, 0.9], 1); g.box(1.75, 2.21, -1.7, 1.36, 0.06, 1.36, T, T, 1);
    g.cyl(1.75, 2.27, -1.7, 0.015, 0.015, 0.9, C.black, 4, false);
    g.cyl(2.6, 0.05, 0.5, 0.02, 0.02, 1.5, C.metalD, 5, false); g.box(2.82, 1.4, 0.5, 0.42, 0.1, 0.1, C.warn, C.warn, 1);
    for (let i = 0; i < 6; i++) g.cyl(0.4 + (i % 3) * 0.34, 0.05, -2.3 + ((i / 3) | 0) * 0.34, 0.15, 0.15, 0.44, i % 4 === 0 ? C.red : C.oliveD, 8);
    g.box(0.75, 0.05, -0.9, 0.9, 0.34, 0.5, C.olive); g.box(0.75, 0.39, -0.9, 0.94, 0.03, 0.54, T, T, 1);
    for (const z of [1.0, 2.5]) for (let i = 0; i < 4; i++) gl.box(-2.6 + i * 1.73, 0.08, z, 0.07, 0.05, 0.07, [1.2, 1.0, 0.5], [1.2, 1.0, 0.5], 1);
    return { h: 2.4 };
  },
  sam(g, gl, T, R) {
    g.cyl(0, 0, 0, 0.95, 0.9, 0.22, C.conc, 10); g.box(0, 0.22, 0, 1.2, 0.08, 1.2, C.metalD);
    g.box(-0.55, 0.3, 0.5, 0.5, 0.5, 0.5, C.oliveD); g.cyl(-0.55, 0.8, 0.5, 0.012, 0.012, 0.9, C.black, 4, false); g.box(-0.55, 1.62, 0.5, 0.5, 0.3, 0.04, C.metalD);       // radar set and its dish
    for (let k = 0; k < 2; k++) g.box(0.45, 0.3, -0.5 + k * 0.3, 0.4, 0.26, 0.22, C.khaki);
    return { h: 1.9, headPos: [0, 0.3, 0] };
  },
  radar(g, gl, T, R) {
    g.box(0, 0, 0, 2.7, 0.14, 2.7, C.conc);
    g.box(-0.55, 0.14, -0.45, 1.3, 0.95, 1.5, C.oliveD); g.box(-0.55, 1.09, -0.45, 1.4, 0.07, 1.6, C.metalD); g.box(-0.55, 1.16, -0.45, 0.6, 0.03, 0.22, T, T, 1);      // the operators' cabin
    g.box(0.12, 0.3, -0.45, 0.04, 0.5, 0.36, C.black); g.box(0.8, 0.14, -0.85, 0.7, 0.5, 0.55, C.khaki); g.cyl(0.8, 0.64, -0.85, 0.05, 0.05, 0.4, C.black, 5, false);      // door, generator
    g.cyl(0.6, 0.14, 0.55, 0.26, 0.4, 1.7, C.metalD, 8); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; g.tube([0.6 + Math.cos(a) * 0.9, 0.14, 0.55 + Math.sin(a) * 0.9], [0.6, 1.3, 0.55], 0.03, C.black, 4); }
    return { h: 3.6, headPos: [0.6, 1.84, 0.55], spin: 1 };
  },
  flak(g, gl, T, R) {
    g.cyl(0, 0, 0, 0.92, 0.86, 0.3, C.conc, 10);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; if (i === 7) continue; g.box(Math.cos(a) * 0.8, 0.3, Math.sin(a) * 0.8, 0.36, 0.24 + (i % 2) * 0.08, 0.36, i % 2 ? C.sand : C.khaki); }
    for (let k = 0; k < 3; k++) g.box(-0.3 + k * 0.2, 0.3, -0.45, 0.16, 0.2, 0.3, C.oliveD);
    return { h: 1.5, headPos: [0, 0.3, 0] };
  },
  shipyard(g, gl, T, R) {
    g.box(0, 0, 0, 5.8, 0.22, 5.8, C.conc, C.concL, 1); g.box(2.75, 0, 0, 0.3, 0.3, 5.8, C.concD);
    g.box(-1.6, 0.22, -1.1, 2.3, 1.5, 3.2, 0x7c5a48); g.gable(-1.6, 1.72, -1.1, 2.5, 0.62, 3.3, C.roofS, false); g.box(-0.43, 0.22, -1.1, 0.04, 1.2, 1.5, C.black, C.black, 1);
    windows(gl, R, -1.6, 1.0, -1.1, 2.3, 0.5, 3.2, 3, 1, 1, { lit: 0.7, ww: 0.5, wh: 0.6, sides: [0, 1] });
    g.box(1.3, 0.22, -1.5, 3.0, 0.16, 1.3, C.metalD); for (let i = 0; i < 5; i++) g.box(0.1 + i * 0.6, 0.38, -1.5, 0.12, 0.3, 1.4, C.wood);
    g.box(1.2, 0.6, -1.5, 2.6, 0.55, 0.75, 0x4a5258, 0x3a2f28); g.box(2.62, 0.6, -1.5, 0.3, 0.5, 0.45, 0x4a5258); for (let i = 0; i < 7; i++) g.box(0.1 + i * 0.36, 1.15, -1.5, 0.05, 0.3, 0.8, C.warn);
    g.box(1.5, 0.22, 1.6, 0.6, 2.7, 0.6, C.warn); g.box(1.5, 2.92, 1.6, 0.8, 0.45, 0.8, C.metalD); g.box(1.5, 3.37, 1.6, 0.84, 0.05, 0.84, T, T, 1);
    g.tube([1.3, 3.2, 1.6], [3.7, 4.1, 1.6], 0.07, C.warn, 5); g.tube([1.5, 3.9, 1.6], [3.7, 4.1, 1.6], 0.025, C.black, 4); g.tube([1.5, 3.9, 1.6], [0.6, 3.2, 1.6], 0.05, C.warn, 5); g.box(0.6, 2.9, 1.6, 0.4, 0.4, 0.5, C.concD);
    g.cyl(3.3, 2.2, 1.6, 0.012, 0.012, 1.75, C.black, 4, false); g.box(3.3, 1.95, 1.6, 0.36, 0.26, 0.36, C.wood);
    for (const z of [-2.5, -0.4, 0.5, 2.5]) g.cyl(2.5, 0.22, z, 0.1, 0.13, 0.26, C.black, 6);
    for (let i = 0; i < 6; i++) g.box(-2.3 + (i % 3) * 0.42, 0.22, 1.3 + ((i / 3) | 0) * 0.5, 0.38, 0.36, 0.44, i % 2 ? C.wood : C.khaki);
    for (let i = 0; i < 4; i++) g.cyl(-0.4 + i * 0.36, 0.22, 2.4, 0.16, 0.16, 0.46, i === 1 ? C.red : C.oliveD, 8);
    return { h: 3.6 };
  },
  battery(g, gl, T, R) {
    g.cyl(0, 0, 0, 1.75, 1.6, 0.5, C.conc, 12); g.cyl(0, 0.5, 0, 1.2, 1.2, 0.06, C.concD, 12);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; if (i % 7 === 3) continue; g.box(Math.cos(a) * 1.55, 0.5, Math.sin(a) * 1.55, 0.5, 0.3 + (i % 2) * 0.1, 0.5, i % 2 ? C.sand : C.khaki); }
    for (let k = 0; k < 4; k++) g.cyl(-1.1 + (k % 2) * 0.24, 0.5, -0.9 + (k >> 1) * 0.24, 0.1, 0.1, 0.5, 0x8a6a2a, 6);
    return { h: 2.4, headPos: [0, 0.56, 0] };
  },
  shield(g, gl, T, R) {
    g.box(0, 0, 0, 3.7, 0.1, 3.7, C.conc, C.concL, 1);
    g.box(-0.6, 0.1, 0.7, 1.5, 0.5, 1.6, C.olive); g.box(-0.6, 0.6, 0.7, 1.54, 0.05, 1.64, T, T, 1);
    for (let i = 0; i < 4; i++) { const z = 0.16 + i * 0.36; g.tube([-1.15, 0.7, z], [-0.25, 1.95, z], 0.14, C.white, 7); g.tube([-0.25, 1.95, z], [-0.16, 2.08, z], 0.145, C.red, 7); }
    g.box(-0.95, 0.65, 0.7, 0.2, 0.55, 1.5, C.oliveD);
    g.box(1.0, 0.1, 1.05, 1.0, 0.7, 0.9, C.metal); g.box(1.0, 0.8, 1.05, 0.5, 0.15, 0.5, C.metalD);
    g.cyl(0.85, 0.1, -0.9, 0.3, 0.22, 0.5, C.concD, 8); g.cyl(0.85, 0.6, -0.9, 0.09, 0.07, 1.0, C.metalD, 6, false);
    gl.box(-1.4, 0.3, -0.8, 0.5, 0.25, 0.03, [0.4, 1.3, 0.6], [0.4, 1.3, 0.6], 1); g.box(-1.4, 0.1, -0.9, 0.6, 0.55, 0.2, C.metalD);
    return { h: 2.3, headPos: [0.85, 1.6, -0.9], spin: true };
  },
};
const HEAD = {
  turret(g, T) {
    g.box(0, 0, 0, 0.6, 0.34, 0.6, C.olive); g.box(0, 0.34, 0, 0.5, 0.03, 0.2, T, T, 1); g.box(0.3, -0.02, 0, 0.07, 0.46, 0.8, C.oliveD); g.box(-0.2, 0.05, 0.38, 0.3, 0.2, 0.18, C.khaki);
    for (const z of [-0.12, 0.12]) g.tube([0.3, 0.2, z], [1.1, 0.2, z], 0.035, C.black, 5);
  },
  cannon(g, T) {
    g.dome(0, 0, 0, 0.56, 0x566067, 10, 3, 0.75); g.box(0.4, 0.06, 0, 0.3, 0.3, 0.42, C.metalD); g.tube([0.45, 0.22, 0], [1.65, 0.22, 0], 0.075, C.metalD, 7); g.box(1.68, 0.14, 0, 0.2, 0.17, 0.22, C.black);
    g.box(-0.1, 0.4, 0, 0.5, 0.03, 0.16, T, T, 1);
  },
  sam(g, T) {
    g.cyl(0, 0, 0, 0.36, 0.3, 0.3, C.metalD, 8); g.box(0, 0.3, 0, 0.3, 0.5, 0.5, C.olive); g.box(0, 0.82, 0, 0.26, 0.03, 0.2, T, T, 1);
    for (const z of [-0.36, 0.36]) for (const y of [0.55, 0.85]) { g.tube([-0.5, y - 0.18, z], [0.75, y + 0.42, z], 0.085, C.oliveD, 6); g.tube([0.7, y + 0.395, z], [0.95, y + 0.52, z], 0.06, C.white, 6); }
    g.box(-0.1, 0.72, 0, 0.12, 0.2, 0.9, C.metalD);
  },
  radar(g, T) {
    g.cyl(0, 0, 0, 0.16, 0.16, 0.34, C.metalD, 6); g.box(0, 0.3, 0, 0.14, 0.14, 1.0, C.metalD);
    g.box(0.1, 0.34, 0, 0.05, 1.25, 2.5, 0x8d969b); for (let i = 0; i < 6; i++) g.box(0.14, 0.34, -1.2 + i * 0.48, 0.04, 1.25, 0.04, C.metalD); for (let j = 0; j < 4; j++) g.box(0.14, 0.36 + j * 0.4, 0, 0.04, 0.04, 2.5, C.metalD);      // the mesh antenna, turning
    g.tube([0.12, 0.95, 0], [0.75, 1.0, 0], 0.03, C.black, 5); g.box(0.75, 0.93, 0, 0.1, 0.14, 0.3, C.black); g.box(0.02, 1.6, 0, 0.06, 0.03, 0.3, T, T, 1);
  },
  flak(g, T) {
    g.cyl(0, 0, 0, 0.4, 0.34, 0.2, C.metalD, 8); g.box(-0.06, 0.2, 0, 0.5, 0.42, 0.56, C.olive); g.box(-0.06, 0.62, 0, 0.3, 0.03, 0.16, T, T, 1); g.box(0.24, 0.28, 0, 0.05, 0.5, 0.8, C.oliveD);
    for (const z of [-0.13, 0.13]) { g.tube([0.05, 0.45, z], [1.0, 1.5, z], 0.034, C.black, 6); g.tube([0.93, 1.42, z], [1.06, 1.565, z], 0.05, C.metalD, 6); }
    g.box(-0.42, 0.2, 0.2, 0.22, 0.3, 0.2, C.khaki);
  },
  battery(g, T) {
    g.cyl(0, 0, 0, 0.7, 0.62, 0.34, C.metalD, 10); g.box(0.1, 0.34, 0, 0.9, 0.5, 0.8, C.olive); g.box(0.1, 0.84, 0, 0.5, 0.03, 0.2, T, T, 1);
    g.box(0.55, 0.3, 0, 0.1, 0.9, 1.5, C.oliveD); g.tube([0.3, 0.62, 0], [2.5, 1.5, 0], 0.13, C.metalD, 9); g.tube([2.4, 1.46, 0], [2.62, 1.55, 0], 0.17, C.black, 9);
    for (const z of [-0.26, 0.26]) g.tube([0.2, 0.52, z], [1.1, 0.9, z], 0.06, C.metal, 6);
  },
  shield(g, T) {
    const m = new THREE.Matrix4().makeRotationZ(-0.35); g.xf = m;
    g.box(0, -0.35, 0, 0.1, 0.75, 1.3, C.concL); g.box(0.06, -0.3, 0, 0.03, 0.65, 1.2, C.metalD); g.box(-0.1, -0.1, 0, 0.14, 0.2, 0.2, C.metalD); g.xf = null;
    g.box(0, -0.05, 0, 0.2, 0.05, 0.2, T, T, 1);
  },
};
function siloExtra(T) {
  const idle = new Geo(), armed = new Geo();
  for (const s of [-1, 1]) { idle.box(0.3, 0.38, s * 0.58, 2.3, 0.1, 1.14, 0x8d9194); idle.box(0.3, 0.48, s * 0.58, 2.3, 0.012, 0.2, C.warn, C.warn, 1); }
  for (const s of [-1, 1]) { armed.box(0.3, 0.38, s * 1.55, 2.3, 0.1, 0.9, 0x8d9194); armed.box(0.3, 0.48, s * 1.55, 2.3, 0.012, 0.2, C.warn, C.warn, 1); }
  armed.cyl(0.3, 0.2, 0, 0.5, 0.5, 0.75, C.white, 12, false); armed.cyl(0.3, 0.95, 0, 0.5, 0.0, 0.95, C.red, 12, false); armed.cyl(0.3, 0.55, 0, 0.52, 0.52, 0.12, C.black, 12, false);
  return { idle: idle.build(), armed: armed.build() };
}

const cache = new Map();
export function buildingModel(type, lvl, team) {
  const key = type + ':' + lvl + ':' + team; let m = cache.get(key); if (m) return m;
  const g = new Geo(), gl = new Geo(), T = lin(TEAMS[team].hex), R = rng(type.length * 977 + lvl * 131 + 7);
  const info = BUILD[type](g, gl, T, R, lvl);
  m = { body: g.build(), col: g.col, glow: gl.p.length ? gl.build() : null, h: info.h, smoke: info.smoke || null, headPos: info.headPos || null, spin: !!info.spin, head: null, extra: null };
  if (HEAD[type]) { const hg = new Geo(); HEAD[type](hg, T); m.head = hg.build(); }
  if (type === 'silo') m.extra = siloExtra(T);
  cache.set(key, m); return m;
}

// ------------------------------------------------------------------ models made in Blender (build/blender_models.py → assets.js)
const unb64 = (t) => { const b = atob(t), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
export function hasAsset(name) { return !!ASSETS[name]; }
export function assetInfo(name) { return ASSETS[name]; }
export function assetGeo(name, scale = 1) {
  const A = ASSETS[name]; if (!A) throw new Error('no model ' + name);
  const n = A.n, P = new Int16Array(unb64(A.p).buffer), N = new Int8Array(unb64(A.m).buffer), Cb = unb64(A.c), T = unb64(A.a), k = A.s * scale;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), part = new Float32Array(n), mask = new Float32Array(n);
  for (let i = 0; i < n * 3; i++) { pos[i] = P[i] * k; nor[i] = N[i] / 127; const c = Cb[i] / 255; col[i] = c * c; }
  for (let i = 0; i < n; i++) { part[i] = (T[i] >> 4) / 4; mask[i] = T[i] & 15; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('part', new THREE.BufferAttribute(part, 1)); g.setAttribute('mask', new THREE.BufferAttribute(mask, 1));
  const ib = unb64(A.i); g.setIndex(new THREE.BufferAttribute(A.big ? new Uint32Array(ib.buffer) : new Uint16Array(ib.buffer), 1));
  g.computeBoundingSphere(); return g;
}

// ------------------------------------------------------------------ vehicles: a hull and a turret (or gun, or rocket rack) that turns on it
export function unitModels() {
  return {
    tank: { body: assetGeo('tank_b'), head: assetGeo('tank_h'), headY: 0.7 },
    arty: { body: assetGeo('arty_b'), head: assetGeo('arty_h'), headY: 0.6, headX: 0.25 },
    rocket: { body: assetGeo('rocket_b'), head: assetGeo('rocket_h'), headY: 0.66, headX: -0.5 },
    heavy: { body: assetGeo('heavy_b'), head: assetGeo('heavy_h'), headY: 0.8, headX: -0.1, hr: 3.3 },
    atgun: { body: assetGeo('atgun_b'), head: assetGeo('atgun_h'), headY: 0.34, sc: 0.56, hr: 1.5 },
    howitzer: { body: assetGeo('howitzer_b'), head: assetGeo('howitzer_h'), headY: 0.5, sc: 0.7, hr: 2 },
    // aircraft and ships are modelled in metres; `heads` are propellers or gun turrets, [forward, up, right] from the model's origin
    fighter: { body: assetGeo('fighter'), head: assetGeo('prop'), heads: [[4.02, 0, 0]], sc: 0.3125 * 1.3, hr: 5.5, air: 1 },
    bomber: { body: assetGeo('bomber'), head: assetGeo('prop'), heads: [[4.36, -0.45, 4.2], [4.36, -0.45, -4.2]], hs: 1.2, sc: 0.3125 * 1.15, hr: 9.5, air: 1 },
    attack: { body: assetGeo('attack'), head: assetGeo('prop'), heads: [[4.38, 0, 0]], hs: 1.12, sc: 0.3125 * 1.25, hr: 6.5, air: 1 },
    hbomber: { body: assetGeo('hbomber'), head: assetGeo('prop'), heads: [[7.0, -0.5, 3.7], [7.0, -0.5, -3.7], [6.3, -0.5, 7.6], [6.3, -0.5, -7.6]], hs: 1.2, sc: 0.3125, hr: 12, air: 1 },
    jet: { body: assetGeo('jet'), head: assetGeo('prop'), heads: [], sc: 0.3125 * 1.15, hr: 7, air: 1, jet: 1 },
    heli: { body: assetGeo('heli'), head: assetGeo('rotor'), heads: [[0.2, 1.82, 0]], sc: 0.3125 * 1.1, hr: 6.5, air: 1, rotor: 1 },
    strike: { body: assetGeo('strike'), head: assetGeo('prop'), heads: [], sc: 0.3125 * 1.1, hr: 8, air: 1, jet: 1 },
    sfighter: { body: assetGeo('sfighter'), head: assetGeo('prop'), heads: [], sc: 0.3125 * 1.1, hr: 8, air: 1, jet: 1 },
    sbomber: { body: assetGeo('sbomber'), head: assetGeo('prop'), heads: [], sc: 0.3125, hr: 13, air: 1, jet: 1 },
    drone: { body: assetGeo('drone'), head: assetGeo('prop'), heads: [[-5.5, 0, 0]], hs: 0.62, sc: 0.3125 * 1.25, hr: 6, air: 1 },
    mbt: { body: assetGeo('mbt_b'), head: assetGeo('mbt_h'), headY: 0.64, headX: -0.02, hr: 3.2, sc: 1.04 },
    destroyer: { body: assetGeo('ship_d'), head: assetGeo('ship_h'), heads: [[15, 3.3, 0], [-18, 2.0, 0]], sc: 0.3125, hr: 7.5, ship: 15 },
    cruiser: { body: assetGeo('ship_c'), head: assetGeo('ship_hc'), heads: [[28.5, 3.8, 0], [19.6, 3.8, 0], [-26.6, 2.3, 0]], sc: 0.3125, hr: 9.5, ship: 24 },
  };
}

// ------------------------------------------------------------------ scenery
export function treeGeo(kind) {
  const g = new Geo();
  g.cyl(0, 0, 0, 0.12, 0.08, 0.7, [0.35, 0.26, 0.18], 5, false);
  if (kind === 0) { g.cyl(0, 0.5, 0, 0.8, 0.3, 0.9, [0.62, 0.72, 0.62], 7, false); g.cyl(0, 1.2, 0, 0.6, 0.15, 0.9, [0.8, 0.9, 0.8], 7, false); g.cyl(0, 1.95, 0, 0.36, 0, 0.8, [1, 1, 1], 7, false); }
  else { g.dome(0, 0.6, 0, 0.85, [0.85, 0.9, 0.85], 7, 3, 1.25); g.cyl(0, 0.6, 0, 0.85, 0.5, -0.25, [0.6, 0.66, 0.6], 7, false); }
  return g.build();
}
export function bridgeGeo(len, wid) {
  const g = new Geo();
  g.box(0, 0.1, 0, len, 0.3, wid, C.concL, C.asphalt, 0.9);
  for (const s of [-1, 1]) { g.box(0, 0.4, s * (wid / 2 - 0.12), len, 0.42, 0.14, C.concL); for (let i = -3; i <= 3; i++) g.box(i * len / 7, 0.4, s * (wid / 2 - 0.12), 0.22, 0.7, 0.22, C.stone); }
  for (const x of [-len / 4, len / 4]) g.box(x, -2.2, 0, 0.9, 2.4, wid * 0.8, C.conc);
  for (let i = -5; i <= 5; i++) g.box(i * len / 12, 0.4, 0, len / 30, 0.012, 0.12, C.stoneL, C.stoneL, 1);
  return g.build();
}
export function gateGeo(wid) {
  const g = new Geo();
  for (const s of [-1, 1]) g.box(0, 0.4, s * (wid / 2 - 0.5), 0.3, 1.1, 0.3, C.concD);
  for (let i = 0; i < 8; i++) g.box(0, 1.05, -wid / 2 + 0.8 + i * (wid - 1.6) / 8 + (wid - 1.6) / 16, 0.12, 0.2, (wid - 1.6) / 8, i % 2 ? C.white : C.red, undefined, 1);
  return g.build();
}
export function rubbleGeo() {
  const g = new Geo(), R = rng(99);
  for (let i = 0; i < 16; i++) { const a = R() * 6.28, r = R() * 0.85, s = 0.15 + R() * 0.3; g.xf = new THREE.Matrix4().makeTranslation(Math.cos(a) * r, 0, Math.sin(a) * r).multiply(new THREE.Matrix4().makeRotationY(R() * 3)).multiply(new THREE.Matrix4().makeRotationZ((R() - 0.5) * 0.8)); g.box(0, -0.05, 0, s * 1.6, s, s * 1.2, i % 3 ? [0.42, 0.4, 0.38] : [0.24, 0.23, 0.22]); }
  g.xf = null; g.cyl(0, 0, 0, 1.0, 0.75, 0.12, [0.3, 0.29, 0.27], 9, true);
  return g.build();
}

// ------------------------------------------------------------------ first-person game: soldiers and the weapons in your hands (metres)
// A soldier faces +x and stands on y = 0. `part` tells the vertex shader what swings: 0 body, 1/2 legs, 3 arms and weapon.
// `mask` 1 = cloth that takes the army's colour, 0 = keeps its own colour (skin, boots, steel).
export function soldierGeo(kind) { return assetGeo(kind === 'bazooka' ? 's_heavy' : kind === 'flamer' ? 's_flamer' : kind === 'smg' ? 's_smg' : 's_rifle'); }
// The same soldier in a few dozen triangles, for the far distance.
export function soldierGeoFar(heavy) {
  const g = new Geo(); g.part = 0;
  const cloth = [1, 1, 1], cloth2 = [0.84, 0.84, 0.84], helm = [0.62, 0.62, 0.62], web = [0.17, 0.18, 0.13], boot = [0.05, 0.047, 0.043], skin = [0.55, 0.4, 0.31], steel = [0.05, 0.055, 0.06], wood = [0.26, 0.17, 0.1];
  const C1 = (c, m) => { g.mask = m; return c; };
  // legs: thigh swings at the hip (y 0.93), shin bends at the knee (y 0.5). part x.25 marks the shin.
  for (const [pt, z] of [[1, -0.105], [2, 0.105]]) {
    g.part = pt; g.box(0, 0.48, z, 0.175, 0.47, 0.165, C1(cloth2, 1), undefined, 0.9);
    g.part = pt + 0.25; g.box(0.005, 0.1, z, 0.145, 0.42, 0.145, C1(cloth2, 1), undefined, 0.85); g.box(0.045, 0, z, 0.27, 0.12, 0.125, C1(boot, 0), undefined, 1);
  }
  g.part = 0;
  g.box(0, 0.9, 0, 0.2, 0.15, 0.35, C1(cloth2, 1), undefined, 1);                        // hips
  g.box(0, 1.03, 0, 0.23, 0.46, 0.4, C1(cloth, 1), undefined, 0.85);                     // chest
  g.box(0.045, 1.09, 0, 0.19, 0.3, 0.36, C1(web, 0), undefined, 0.9);                    // vest
  g.box(-0.16, 1.06, 0, 0.15, 0.36, 0.3, C1(web, 0), undefined, 0.85);                   // pack
  for (const z of [-0.13, 0.13]) g.box(0.135, 0.93, z, 0.085, 0.13, 0.1, C1(web, 0), undefined, 1);
  g.box(0.01, 1.49, 0, 0.11, 0.07, 0.13, C1(skin, 0), undefined, 1);                     // neck
  g.box(0.02, 1.55, 0, 0.18, 0.19, 0.17, C1(skin, 0), undefined, 0.9);                   // head
  g.dome(0.01, 1.67, 0, 0.14, C1(helm, 1), 7, 3, 0.85); g.box(0.01, 1.655, 0, 0.29, 0.03, 0.29, C1(helm, 1), undefined, 1);   // helmet
  // arms + weapon swing together about the shoulders (y 1.42)
  g.part = 3;
  g.box(0.02, 1.2, -0.25, 0.13, 0.28, 0.12, C1(cloth, 1), undefined, 0.9); g.box(0.02, 1.2, 0.25, 0.13, 0.28, 0.12, C1(cloth, 1), undefined, 0.9);
  if (heavy) {
    g.mask = 0; g.tube([-0.55, 1.5, 0.2], [0.62, 1.5, 0.2], 0.06, [0.16, 0.19, 0.13], 7); g.tube([0.62, 1.5, 0.2], [0.72, 1.5, 0.2], 0.085, [0.1, 0.12, 0.09], 7); g.tube([-0.55, 1.5, 0.2], [-0.7, 1.5, 0.2], 0.08, [0.1, 0.12, 0.09], 7);
    g.box(0.2, 1.3, 0.2, 0.05, 0.16, 0.05, C1(steel, 0), undefined, 1);
    g.box(0.2, 1.22, 0.12, 0.3, 0.1, 0.1, C1(cloth, 1), undefined, 1); g.box(0.26, 1.24, -0.12, 0.1, 0.1, 0.34, C1(cloth, 1), undefined, 1);
  } else {
    g.box(0.3, 1.17, 0.1, 0.36, 0.1, 0.1, C1(cloth, 1), undefined, 1); g.box(0.18, 1.19, -0.12, 0.1, 0.1, 0.32, C1(cloth, 1), undefined, 1);     // forearms
    g.mask = 0; g.box(0.42, 1.27, 0.06, 0.46, 0.085, 0.055, steel, undefined, 1); g.tube([0.62, 1.31, 0.06], [1.02, 1.31, 0.06], 0.016, steel, 5);
    g.box(0.1, 1.25, 0.06, 0.24, 0.1, 0.05, wood, undefined, 1); g.box(0.44, 1.12, 0.06, 0.07, 0.17, 0.045, steel, undefined, 1);
  }
  g.mask = 1; g.part = 0;
  return g.build();
}

// The gun in your hands, with your hands on it. Camera space: -z is forward. Returns the geometry and where the muzzle is.
export function gunView(kind) { const A = ASSETS['g_' + kind]; return { geo: assetGeo('g_' + kind), mz: A.mz[1], my: A.mz[0], rig: A.rig || '' }; }
// The pair of hands that holds a family of guns (the guns are modelled round fixed grips so that five pairs serve them all).
export function handsGeo(rig) { return assetGeo('h_' + rig); }

// A twin-engined bomber, nose toward +x, about 21 m across.
export function planeGeo() { return assetGeo('bomber'); }

// Lets a standard material read the per-vertex `mask`: 2 marks bare metal, which is shinier than cloth, wood and paint.
export function gloss(sh, rough = 0.34, metal = 0.55) {
  sh.vertexShader = 'varying float vGloss;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGloss = step(1.5, mask);');
  sh.fragmentShader = 'varying float vGloss;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, ' + rough.toFixed(2) + ', vGloss);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, ' + metal.toFixed(2) + ', vGloss);');
}
