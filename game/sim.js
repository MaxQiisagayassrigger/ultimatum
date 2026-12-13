// game/sim.js — the whole game as a deterministic simulation. No DOM, no rendering, no clocks, no Math.random.
// Online play is lockstep: both browsers run this file on the same commands and must reach the same state,
// so only exactly-specified arithmetic is used here (+ - * / sqrt floor): never sin, cos, atan2, pow or hypot.
// The state (this.s) is plain JSON so it can be hashed, sent and reloaded.

import { CELL, GW, GH, DT, B, U, TECH, WEAPONS, CRISES, ICBM, RULES, HERO, MAPS, HGUNS, HBLAST, CREW, BOT, DUEL, FLARE } from './data.js';

export const T_GRASS = 0, T_WATER = 1, T_BRIDGE = 2, T_TREE = 3, T_RIM = 4, T_BANK = 5;
const N = GW * GH;
export const K_IDLE = 0, K_MOVE = 1, K_AMOVE = 2, K_ATTACK = 3;
const VEHW = ['htank', 'hheavy', 'hat', 'hmbt', 'haam', 'hhrock', 'hagm', 'hlgb'], VEHG = ['hfgun', 'htmg', 'hacan', 'hjgun', 'hhgun'];

// Which battlefield the functions below describe. One war runs at a time, so this is set when a war is created or loaded.
let CUR = MAPS.valley;
export function setMap(k) { CUR = MAPS[k] || MAPS.valley; return CUR; }
export function curMap() { return CUR; }
export function riverCenter(z) {           // in cell units; an S-curve that is point-symmetric about the map centre
  let t = (z + 0.5 - GH / 2) / (GH / 2);
  if (t < -1) t = -1; else if (t > 1) t = 1;
  return GW / 2 + CUR.curve * t * (1 - t * t);
}
export function isBridgeRow(z) { for (const b of CUR.bridges) if (z >= b[0] && z <= b[1]) return true; return false; }
// the three routes an army can be told to take, as a row of the map: north, centre, south (snapped to a bridge where there are bridges)
export function laneRow(i) { const want = [10, 29.5, 49][i] || 29.5; let best = want, bd = 1e9; for (const b of CUR.bridges) { const c = (b[0] + b[1]) / 2, d = c > want ? c - want : want - c; if (d < bd) { bd = d; best = c; } } return best; }
export function territory(x) { return x <= 44 ? 0 : x >= 59 ? 1 : -1; }

export function genTerrain(seed) {
  const t = new Uint8Array(N);
  let r = seed | 0;
  const rnd = () => { r = (r + 0x6D2B79F5) | 0; let x = Math.imul(r ^ (r >>> 15), r | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  for (let z = 0; z < GH; z++) {
    const c = riverCenter(z), bridge = isBridgeRow(z);
    for (let x = 0; x < GW; x++) {
      const xc = x + 0.5, d = Math.abs(xc - c);
      let v = T_GRASS;
      if (x < 2 || x >= GW - 2 || z < 2 || z >= GH - 2) v = T_RIM;
      else if (bridge && d < 3.4) v = T_BRIDGE;
      else if (CUR.water && d < 2.05) v = T_WATER;
      else if (CUR.sea && x < CUR.sea) v = T_WATER;
      else if (CUR.sea2 && x >= CUR.sea2[0] && x <= CUR.sea2[1]) v = T_WATER;
      else if (Math.abs(xc - GW / 2) <= 7.5) v = T_BANK;
      t[z * GW + x] = v;
    }
  }
  for (let k = 0; k < CUR.mid; k++) {      // woods in the land between the cities, leaving the middle road open
    const gx = 45.5 + rnd() * 6, gz = 3 + rnd() * 54, rad = 1.2 + rnd() * 1.5; if (gz > 26 && gz < 33) continue;
    for (let z = 2; z < GH - 2; z++) for (let x = 45; x <= 51; x++) {
      const dx = x + 0.5 - gx, dz = z + 0.5 - gz;
      if (dx * dx + dz * dz < rad * rad) { t[z * GW + x] = T_TREE; t[(GH - 1 - z) * GW + (GW - 1 - x)] = T_TREE; }
    }
  }
  for (let k = 0; k < CUR.groves; k++) {   // groves in the north and south of each territory, mirrored
    const gx = 5 + rnd() * 37, gz = rnd() < 0.5 ? 3.5 + rnd() * 9 : 47 + rnd() * 9, rad = 1.4 + rnd() * 1.9;
    for (let z = 2; z < GH - 2; z++) for (let x = 2; x <= 43; x++) {
      const dx = x + 0.5 - gx, dz = z + 0.5 - gz;
      if (dx * dx + dz * dz < rad * rad) { t[z * GW + x] = T_TREE; t[(GH - 1 - z) * GW + (GW - 1 - x)] = T_TREE; }
    }
  }
  return t;
}

export function bstat(b, key) {            // a building's stat at its current level
  const d = B[b.t], l = d.levels && d.levels[b.lvl];
  return (l && l[key] !== undefined) ? l[key] : (d[key] || 0);
}
export function bname(b) { const d = B[b.t], l = d.levels && d.levels[b.lvl]; return (l && l.name) || d.name; }

const DUEL_OFF = { road: 1, build: 1, upg: 1, sell: 1, train: 1, research: 1, order: 1, rally: 1, missile: 1, launch: 1, crisis: 1, ultimatum: 1, dir: 1 };
const DUEL_HERO_OFF = { air: 1, strike: 1, nuke: 1, squad: 1, follow: 1, send: 1, release: 1 };

export class Sim {
  constructor(state) {
    this.occ = new Int32Array(N); this.roadG = new Uint8Array(N);
    this.g = new Int32Array(N); this.par = new Int32Array(N); this.opn = new Int32Array(N); this.cls = new Int32Array(N); this.stampN = 0;
    this.um = new Map(); this.bm = new Map(); this.ev = []; this.cur = -1;
    this.load(state);
  }

  static create(opts) {
    setMap(opts.map);
    const s = {
      v: 2, map: MAPS[opts.map] ? opts.map : 'valley', hold: opts.hold ? { p: opts.hold.p | 0, t: opts.hold.t | 0 } : null, limit: opts.limit ? { p: opts.limit.p | 0, t: opts.limit.t | 0 } : null, mapSeed: opts.mapSeed || 11, rng: (opts.seed | 0) || 1, tick: 0, phase: 'peace', tension: RULES.tensionStart,
      warAt: -1, warTick: -1, warCause: '', ultBy: -1, winner: -1, endReason: '',
      crisis: null, crisisAt: RULES.firstCrisis, crisisN: 0, crisisOrder: [], nextId: 1, roadVer: 0,
      players: [], buildings: [], units: [], shots: [], missiles: [], roads: [], aim: [], mines: [], zones: [],
      duel: opts.duel ? { k: opts.duel.k, auto: opts.duel.auto.slice(0, 2), hang: [{}, {}], re: [], cur: [0, 0], next: [0, 0], n: [0, 0], sc: [0, 0] } : null,      // a 1v1: see DUEL in data.js
    };
    for (let i = 0; i < 2; i++) {
      const o = opts.players[i] || {};
      const rx = i === 0 ? 25 : GW - 1 - 25, rz = i === 0 ? 29 : GH - 1 - 29;
      s.players.push({
        id: i, name: String(o.name || ('Player ' + (i + 1))).slice(0, 16), city: String(o.city || (i ? 'Vantar' : 'Harlow')).slice(0, 18), fac: String(o.fac || (i ? 'east' : 'west')), ban: {}, mix: o.mix | 0, tf: o.tough || 1, force: o.force || 1, airAt: 0,
        ai: o.ai | 0, human: o.human ? 1 : 0, strikeAt: 0, hc: o.handicap || 1, money: RULES.startMoney, tech: {}, res: null, rally: [(rx + 0.5) * CELL, (rz + 0.5) * CELL],
        eco: 0, la: -999, hall: 1, pw: 0, pu: 0, pf: 1, pop: 0, jobs: 0, inc: 0, gross: 0, upk: 0, eff: 1, labs: 0, sup: 0, cap: RULES.supBase, hpNow: 0, hpPeak: 0, nb: 0,
        st: { built: 0, trained: 0, lost: 0, kills: 0, razed: 0, blost: 0, nukes: 0 },
      });
    }
    for (let i = 0; i < 2; i++) for (const k of ((opts.players[i] || {}).ban || [])) s.players[i].ban[k] = 1;
    // Seats: the soldiers in the war. Each belongs to a side; a seat is a person, a computer soldier, or empty.
    const seats = Array.isArray(opts.seats) && opts.seats.length ? opts.seats.slice(0, 6) : [0, 1].map(i => ({ side: i, name: s.players[i].name, human: s.players[i].human }));
    s.seats = seats.map((o, i) => ({ id: i, side: o.side ? 1 : 0, name: String(o.name || ('Soldier ' + (i + 1))).slice(0, 16), human: o.human ? 1 : 0, bot: o.bot && !o.human ? 1 : 0, cl: o.cl | 0, hero: 0, hdead: -999, hk: 0, hd: 0, hb: 0, hcd: {}, moveAt: 0 }));
    for (const se of s.seats) if (se.human) s.players[se.side].human = 1;
    const sim = new Sim(s);
    for (let i = 0; i < CRISES.length; i++) s.crisisOrder.push(i);
    for (let i = CRISES.length - 1; i > 0; i--) { const j = Math.floor(sim.rnd() * (i + 1)); const t = s.crisisOrder[i]; s.crisisOrder[i] = s.crisisOrder[j]; s.crisisOrder[j] = t; }
    sim.addBuilding('hall', 0, 10, 28, true);
    sim.addBuilding('hall', 1, GW - 1 - 12, GH - 1 - 30, true);
    for (let x = 13; x <= 22; x++) { sim.addRoad(29 * GW + x, 0); sim.addRoad((GH - 1 - 29) * GW + (GW - 1 - x), 1); }
    sim.econ();
    return sim;
  }

  load(state) {
    this.s = state; setMap(state.map);
    this.terr = genTerrain(state.mapSeed);
    this.occ.fill(0); this.roadG.fill(0); this.um.clear(); this.bm.clear();
    for (const b of state.buildings) { this.bm.set(b.id, b); this.mark(b, b.id); }
    for (const u of state.units) this.um.set(u.id, u);
    for (const r of state.roads) this.roadG[r >> 1] = (r & 1) + 1;
  }
  // A JSON copy both sides can load after a desync. Paths are dropped and recomputed identically on both.
  snapshot() {
    for (const u of this.s.units) if (u.k !== K_IDLE) { u.path = null; u.need = 1; u.pi = 0; }
    return JSON.stringify(this.s);
  }

  rnd() { const s = this.s; let t = (s.rng = (s.rng + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

  hash() {
    const s = this.s; let h = 0x811c9dc5 | 0;
    const mix = (v) => { h ^= (v | 0); h = Math.imul(h, 16777619); };
    mix(s.tick); mix(Math.floor(s.tension * 1000)); mix(s.rng);
    for (const p of s.players) mix(Math.floor(p.money * 100));
    for (const se of s.seats) { mix(se.hero); mix(se.hdead); mix(se.human * 2 + se.bot); }
    for (const u of s.units) { mix(u.id); mix(Math.floor(u.x * 1000)); mix(Math.floor(u.z * 1000)); mix(Math.floor(u.hp * 10)); }
    for (const b of s.buildings) { mix(b.id); mix(Math.floor(b.hp * 10)); mix(Math.floor(b.prog * 1000)); mix(b.lvl); }
    return h >>> 0;
  }

  // ---------------------------------------------------------------- grid helpers
  cellOf(x, z) { let cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); if (cx < 0) cx = 0; else if (cx >= GW) cx = GW - 1; if (cz < 0) cz = 0; else if (cz >= GH) cz = GH - 1; return cz * GW + cx; }
  walk(c) { const t = this.terr[c]; if (t === T_WATER || t === T_TREE || t === T_RIM) return false; if (t === T_BRIDGE && this.s.phase === 'peace') return false; return this.occ[c] === 0; }
  mark(b, v) { const d = B[b.t]; for (let z = 0; z < d.h; z++) for (let x = 0; x < d.w; x++) this.occ[(b.cz + z) * GW + b.cx + x] = v; }
  buildingAt(cx, cz) { if (cx < 0 || cz < 0 || cx >= GW || cz >= GH) return null; const id = this.occ[cz * GW + cx]; return id > 0 ? this.bm.get(id) : null; }
  bdist2(b, x, z) {
    const d = B[b.t], x0 = b.cx * CELL, x1 = x0 + d.w * CELL, z0 = b.cz * CELL, z1 = z0 + d.h * CELL;
    const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
    return dx * dx + dz * dz;
  }
  bcenter(b) { const d = B[b.t]; return [(b.cx + d.w / 2) * CELL, (b.cz + d.h / 2) * CELL]; }
  nearestWalkable(c) {
    if (this.walk(c)) return c;
    const cx = c % GW, cz = (c / GW) | 0;
    for (let r = 1; r < 14; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if ((dx < 0 ? -dx : dx) !== r && (dz < 0 ? -dz : dz) !== r) continue;
        const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= GW || z >= GH) continue;
        if (this.walk(z * GW + x)) return z * GW + x;
      }
    }
    return c;
  }

  // ---------------------------------------------------------------- pathfinding (A*, integer costs)
  findPath(sc, gc) {
    gc = this.nearestWalkable(gc);
    if (sc === gc) return [];
    const { g, par, opn, cls, roadG } = this, st = ++this.stampN, heap = [], gx = gc % GW, gz = (gc / GW) | 0;
    const H = (c) => { let dx = c % GW - gx, dz = ((c / GW) | 0) - gz; if (dx < 0) dx = -dx; if (dz < 0) dz = -dz; return dx > dz ? 75 * dx + 31 * dz : 75 * dz + 31 * dx; };
    const push = (c, f) => { let i = heap.length; heap.push(f * 8192 + c); while (i > 0) { const p = (i - 1) >> 1; if (heap[p] <= heap[i]) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l] < heap[m]) m = l; if (r < heap.length && heap[r] < heap[m]) m = r; if (m === i) break; const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } } return top % 8192; };
    g[sc] = 0; par[sc] = -1; opn[sc] = st; push(sc, H(sc));
    let best = sc, bestH = H(sc), found = false, guard = 0;
    while (heap.length && guard++ < 9000) {
      const c = pop(); if (cls[c] === st) continue; cls[c] = st;
      if (c === gc) { found = true; break; }
      const h = H(c); if (h < bestH) { bestH = h; best = c; }
      const cx = c % GW, cz = (c / GW) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= GW || z >= GH) continue;
        const n = z * GW + x; if (cls[n] === st || !this.walk(n)) continue;
        if (dx && dz && (!this.walk(cz * GW + x) || !this.walk(z * GW + cx))) continue;
        let cost = (dx && dz) ? 141 : 100; if (roadG[n]) cost = (cost * 3) >> 2;
        const ng = g[c] + cost;
        if (opn[n] !== st || ng < g[n]) { g[n] = ng; par[n] = c; opn[n] = st; push(n, ng + H(n)); }
      }
    }
    const out = []; let c = found ? gc : best;
    while (c !== sc && c >= 0) { out.push(c); c = par[c]; }
    out.reverse(); return out;
  }

  // ---------------------------------------------------------------- creating things
  addBuilding(t, o, cx, cz, instant) {
    const s = this.s, d = B[t], p = s.players[o], mhp = Math.floor(d.hp * (p.tech.fort ? 1.3 : 1) * (p.tf || 1));
    const b = { id: s.nextId++, t, o, cx, cz, hp: instant ? mhp : mhp * 0.1, mhp, lvl: 0, prog: instant ? 1 : 0, upg: 0, q: [], cd: 0, cur: 0, ml: 0, armed: 0, rl: 0, hit: -9999, spent: d.cost, sold: 0, kb: -1, f: -99 };
    s.buildings.push(b); this.bm.set(b.id, b); this.mark(b, b.id); if (!d.prop) p.nb++;
    return b;
  }
  addRoad(c, o) { this.roadG[c] = o + 1; this.s.roads.push(c * 2 + o); this.s.roadVer++; }
  addUnit(t, o, x, z) {
    const s = this.s, d = U[t], p = s.players[o], mhp = Math.floor(d.hp * (d.cls === 'veh' && p.tech.plating ? 1.25 : 1));
    const u = { id: s.nextId++, t, o, x, z, dx: o ? -1 : 1, dz: 0, hp: mhp, mhp, k: K_IDLE, ox: x, oz: z, tid: 0, tb: 0, path: null, pi: 0, need: 0, cd: 0, cur: 0, curb: 0, sal: 0, salt: 0, sx: 0, sz: 0, rp: 0, kb: -1, f: -99, pc: 0, fl: 0 };
    s.units.push(u); this.um.set(u.id, u);
    return u;
  }
  spawnFrom(b, t) {
    const d = B[b.t], s = this.s, p = s.players[b.o]; let cell = -1, anyCell = -1;
    for (let i = -1; i <= d.w && cell < 0; i++) for (const z of [b.cz + d.h, b.cz - 1]) { const x = b.cx + i; if (x < 0 || z < 0 || x >= GW || z >= GH) continue; const c = z * GW + x; if (!this.walk(c)) continue; if (this.roadG[c]) { cell = c; break; } if (anyCell < 0) anyCell = c; }
    for (let i = 0; i < d.h && cell < 0; i++) for (const x of [b.cx + d.w, b.cx - 1]) { const z = b.cz + i; if (x < 0 || x >= GW) continue; const c = z * GW + x; if (!this.walk(c)) continue; if (this.roadG[c]) { cell = c; break; } if (anyCell < 0) anyCell = c; }
    if (cell < 0) cell = anyCell >= 0 ? anyCell : this.nearestWalkable(b.cz * GW + b.cx);
    const cls = U[t].cls; if (cls === 'air') { const bc = this.bcenter(b), u = this.addUnit(t, b.o, bc[0], bc[1]); u.ox = p.rally[0]; u.oz = p.rally[1]; p.st.trained++; return u; }
    if (cls === 'ship') { const wc = this.nearestWater(b.cz * GW + b.cx + 1), u = this.addUnit(t, b.o, (wc % GW + 0.5) * CELL, (((wc / GW) | 0) + 0.5) * CELL); p.st.trained++; return u; }
    const u = this.addUnit(t, b.o, (cell % GW + 0.5) * CELL, (((cell / GW) | 0) + 0.5) * CELL);
    const k = p.st.trained % 16, off = this.slot(k, 16, 2.4);
    this.setMove(u, K_MOVE, p.rally[0] + off[0], p.rally[1] + off[1]);
    p.st.trained++;
    this.ev.push({ e: 'spawn', id: u.id, p: b.o, t });
    return u;
  }
  slot(i, n, sp) { const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols); return [(i % cols - (cols - 1) / 2) * sp, (((i / cols) | 0) - (rows - 1) / 2) * sp]; }
  setMove(u, k, x, z) {
    if (U[u.t].cls === 'air' || U[u.t].cls === 'ship') { u.k = k; u.ox = x; u.oz = z; u.path = null; u.need = 0; return; }      // nothing to find a way round up there or out there
    if (x < 3) x = 3; else if (x > GW * CELL - 3) x = GW * CELL - 3; if (z < 3) z = 3; else if (z > GH * CELL - 3) z = GH * CELL - 3;
    let c = this.cellOf(x, z);
    if (!this.walk(c)) { c = this.nearestWalkable(c); x = (c % GW + 0.5) * CELL; z = (((c / GW) | 0) + 0.5) * CELL; }
    u.k = k; u.ox = x; u.oz = z; u.tid = 0; u.tb = 0; u.path = null; u.pi = 0; u.need = 1; u.cur = 0; u.sal = 0; u.rp = 0;
  }

  // ---------------------------------------------------------------- placement rules (also used by the UI and the AI)
  canPlace(p, t, cx, cz) {
    const s = this.s, d = B[t], pl = s.players[p];
    if (!d || d.fixed) return 'Not buildable';
    if (s.phase === 'over') return 'The war is over';
    if (!pl.hall) return 'City Hall destroyed';
    if (d.req && !pl.tech[d.req]) return 'Research ' + TECH[d.req].name + ' first';
    if (pl.money < d.cost) return 'Not enough funds';
    for (let z = cz; z < cz + d.h; z++) for (let x = cx; x < cx + d.w; x++) {
      if (x < 0 || z < 0 || x >= GW || z >= GH) return 'Out of bounds';
      const c = z * GW + x;
      if (this.terr[c] !== T_GRASS) return 'Cannot build on this ground';
      if (territory(x) !== p) return 'Outside your territory';
      if (this.occ[c] || this.roadG[c]) return 'Space is taken';
    }
    if (d.road) {
      let ok = false; const own = p + 1, rg = this.roadG;
      for (let x = cx; x < cx + d.w && !ok; x++) { if (cz > 0 && rg[(cz - 1) * GW + x] === own) ok = true; if (cz + d.h < GH && rg[(cz + d.h) * GW + x] === own) ok = true; }
      for (let z = cz; z < cz + d.h && !ok; z++) { if (cx > 0 && rg[z * GW + cx - 1] === own) ok = true; if (cx + d.w < GW && rg[z * GW + cx + d.w] === own) ok = true; }
      if (!ok) return 'Must touch one of your roads';
    }
    return '';
  }
  canRoad(p, c) {
    if (!(c >= 0 && c < N) || this.terr[c] !== T_GRASS || territory(c % GW) !== p || this.occ[c] || this.roadG[c]) return false;
    const x = c % GW, z = (c / GW) | 0, own = p + 1;
    const nb = [x > 0 ? c - 1 : -1, x < GW - 1 ? c + 1 : -1, z > 0 ? c - GW : -1, z < GH - 1 ? c + GW : -1];
    for (const n of nb) { if (n < 0) continue; if (this.roadG[n] === own) return true; const id = this.occ[n]; if (id > 0) { const b = this.bm.get(id); if (b && b.o === p && b.t === 'hall') return true; } }
    return false;
  }

  // ---------------------------------------------------------------- commands (every field is validated: they come from the other player too)
  // Can a shooter at (x0,z0) see a soldier at (x1,z1)? Tall buildings block; the two end cells never do.
  los(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, dist = Math.sqrt(dx * dx + dz * dz), n = Math.ceil(dist / (CELL * 0.45)), c0 = this.cellOf(x0, z0), c1 = this.cellOf(x1, z1);
    for (let i = 1; i < n; i++) {
      const t = i / n, c = this.cellOf(x0 + dx * t, z0 + dz * t); if (c === c0 || c === c1) continue;
      const id = this.occ[c]; if (id > 0) { const b = this.bm.get(id); if (b && b.t !== 'turret' && b.t !== 'cannon') return false; }
    }
    return true;
  }
  splash(o, x, z, w, dmg, hero) {
    const s = this.s, r2 = w.aoe * w.aoe;
    for (const u of s.units) {
      if (u.hp <= 0 || u.in) continue; const own = u.o === o; if (own && !(hero && u.t === 'hero' && u.q === hero - 1)) continue;
      const mu = w.mult[U[u.t].cls]; if (!(mu > 0)) continue;                      // bombs and shells do not reach aircraft
      const dx = u.x - x, dz = u.z - z, d2 = dx * dx + dz * dz; if (d2 < r2) this.hurt(u, 0, dmg * mu * (1 - 0.5 * Math.sqrt(d2) / w.aoe) * (own ? 0.4 : 1), o, hero);
    }
    for (const b of s.buildings) { if (b.o === o || b.hp <= 0) continue; const d2 = this.bdist2(b, x, z); if (d2 < r2) this.hurt(b, 1, dmg * w.mult.bld * (1 - 0.5 * Math.sqrt(d2) / w.aoe), o, hero); }
  }
  // The living soldier in seat q (in a 1v1 the seat number is the side number).
  hero(q) { const se = this.s.seats[q], h = se && se.hero ? this.um.get(se.hero) : null; return h && h.hp > 0 ? h : null; }
  heroSpawn(p, where, q) {
    const s = this.s, hall = s.buildings.find(b => b.o === p && b.t === 'hall') || s.buildings.find(b => b.o === p); if (!hall) return null;
    const hc = this.bcenter(hall); let x, z;
    if (where === 1) {
      const eh = s.buildings.find(b => b.o !== p && b.t === 'hall') || s.buildings.find(b => b.o !== p);
      if (eh) {
        const ec = this.bcenter(eh); let best = null, bd = 1e18;
        for (const u of s.units) { if (u.o !== p || u.t === 'hero' || u.hp <= 0 || U[u.t].cls === 'air' || U[u.t].cls === 'ship') continue; const dx = u.x - ec[0], dz = u.z - ec[1], d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = u; } }      // the front is where the ground troops are, not under an aircraft over their city
        if (best) { const dx = hc[0] - best.x, dz = hc[1] - best.z, d = Math.sqrt(dx * dx + dz * dz); if (d > 9) { x = best.x + dx / d * 7; z = best.z + dz / d * 7; } }
      }
    }
    if (x === undefined) { x = hc[0] + (p ? -1 : 1) * (B[hall.t].w / 2 + 1.5) * CELL; z = hc[1] + CELL; }
    z += ((q | 0) >> 1) * 1.6 - ((q | 0) > 1 ? 0.8 : 0);          // team-mates do not land on the same spot
    const c = this.nearestWalkable(this.cellOf(x, z));
    return [(c % GW + 0.5) * CELL, (((c / GW) | 0) + 0.5) * CELL];
  }
  // A command from one soldier. this.cur is the seat it came from; p is that seat's side.
  execHero(p, c, pl) {
    const s = this.s, k = c[0], q = this.cur, se = s.seats[q], hq = q + 1; if (!se || !se.human) return;
    if (s.duel && DUEL_HERO_OFF[k]) return;      // and no squads, no off-map guns or bombers
    if (k === 'spawn') {
      if (s.tick < se.hdead + HERO.respawn || s.phase !== 'war') return;
      const where = c[1] | 0, sq = where === 2 ? this.um.get(c[2] | 0) : null, old = this.hero(q);
      if (where === 2 && !(sq && sq.o === p && sq.t !== 'hero' && sq.hp > 0)) return;
      if (old) {                             // already in the field: you may jump to another squad now and then
        if (where !== 2 || s.tick < se.moveAt) return;
        if (old.in) { const t = this.um.get(old.in); if (t) t.drv = 0; }
        this.um.delete(old.id); s.units.splice(s.units.indexOf(old), 1); se.hero = 0; se.moveAt = s.tick + HERO.moveCd;
      } else if (se.hero) return;
      let at; if (sq) { const cc = this.nearestWalkable(this.cellOf(sq.x - sq.dx * 1.5, sq.z - sq.dz * 1.5)); at = [(cc % GW + 0.5) * CELL, (((cc / GW) | 0) + 0.5) * CELL]; } else at = this.heroSpawn(p, where, q);
      if (!at) return;
      const u = this.addUnit('hero', p, at[0], at[1]); se.hero = u.id; u.q = q; u.st = 0; u.in = 0; u.ht = -999; u.cl = se.cl = c[3] | 0; u.bt = s.tick; u.bw = where;
      this.ev.push({ e: 'hspawn', p, q, id: u.id, x: u.x, z: u.z });
      return;
    }
    if (k === 'air') {                       // a stick of bombs along the line from your city through the target
      const x = +c[1], z = +c[2], w = WEAPONS.bomb;
      if (s.phase !== 'war' || s.tick < pl.airAt || s.tick - s.warTick < HERO.airFirst || !(x >= 0 && x <= GW * CELL && z >= 0 && z <= GH * CELL)) return;
      pl.airAt = s.tick + HERO.airCd;
      const hall = s.buildings.find(b => b.o === p && b.t === 'hall') || s.buildings.find(b => b.o === p), o0 = hall ? this.bcenter(hall) : [p ? GW * CELL : 0, z];
      let dx = x - o0[0], dz = z - o0[1]; const d = Math.sqrt(dx * dx + dz * dz); if (d < 1) { dx = p ? -1 : 1; dz = 0; } else { dx /= d; dz /= d; }
      const n = HERO.airBombs;
      for (let i = 0; i < n; i++) {
        const k2 = (i - (n - 1) / 2) * 2.4, tx = x + dx * k2 + (this.rnd() - 0.5) * 2.2, tz = z + dz * k2 + (this.rnd() - 0.5) * 2.2, T = HERO.airLead + i * 2;
        s.shots.push({ wk: 'bomb', o: p, tx, tz, tid: 0, tb: 0, dmg: w.dmg, left: T, h: hq });
        this.ev.push({ e: 'shot', k: 'arc', wk: 'bomb', sid: 0, sb: 1, o: p, x0: tx - dx * 9, z0: tz - dz * 9, x1: tx, z1: tz, T: 28, tid: 0, tb: 0, lag: T - 28 });
      }
      this.ev.push({ e: 'air', p, q, x, z, dx, dz, T: HERO.airLead });
      return;
    }
    if (k === 'nuke') { const b = s.buildings.find(b => b.o === p && b.t === 'silo' && b.armed); if (b) this.exec(p, ['launch', b.id, +c[1], +c[2]]); return; }
    if (k === 'strike') {
      const x = +c[1], z = +c[2], w = WEAPONS.strike;
      if (!pl.tech.ballistics || s.tick < pl.strikeAt || s.phase !== 'war' || !(x >= 0 && x <= GW * CELL && z >= 0 && z <= GH * CELL)) return;
      pl.strikeAt = s.tick + HERO.strikeCd;
      const hall = s.buildings.find(b => b.o === p && b.t === 'hall') || s.buildings.find(b => b.o === p), o0 = hall ? this.bcenter(hall) : [p ? GW * CELL : 0, z];
      for (let i = 0; i < HERO.strikeShells; i++) {
        const tx = x + (this.rnd() - 0.5) * 2 * w.scatter, tz = z + (this.rnd() - 0.5) * 2 * w.scatter, T = HERO.strikeLead + i * 4 + Math.floor(this.rnd() * 3);
        s.shots.push({ wk: 'strike', o: p, tx, tz, tid: 0, tb: 0, dmg: w.dmg, left: T, h: hq });
        this.ev.push({ e: 'shot', k: 'arc', wk: 'strike', sid: 0, sb: 1, o: p, x0: o0[0], z0: o0[1], x1: tx, z1: tz, T, tid: 0, tb: 0 });
      }
      this.ev.push({ e: 'strike', p, q, x, z });
      return;
    }
    if (k === 'squad') {                       // the tactical map: these squads go to that point and hold it for a while
      const ids = c[1], x = +c[2], z = +c[3]; if (!Array.isArray(ids) || !(x === x && z === z)) return; const list = [];
      for (const id of ids) { const u = this.um.get(id | 0); if (u && u.o === p && u.t !== 'hero' && !u.drv && u.hp > 0 && list.length < 60 && list.indexOf(u) < 0) list.push(u); }
      list.sort((a, b) => a.id - b.id);
      for (let i = 0; i < list.length; i++) { const o = this.slot(i, list.length, 2.5), u = list[i]; u.fl = 0; u.pc = s.tick + HERO.orderHold; u.cur = 0; this.setMove(u, s.phase === 'war' ? K_AMOVE : K_MOVE, x + o[0], z + o[1]); }
      this.ev.push({ e: 'squad', p, q, k: 'send', n: list.length, x, z });
      return;
    }
    const h = this.hero(q); if (!h) return;
    if (k === 'pos') {
      let x = +c[1], z = +c[2]; const dx = +c[3], dz = +c[4]; if (!(x === x && z === z && dx === dx && dz === dz)) return;
      const W = GW * CELL - 1, H = GH * CELL - 1; if (x < 1) x = 1; else if (x > W) x = W; if (z < 1) z = 1; else if (z > H) z = H;
      if (h.in && c.length < 8) return;                     // still the report from before he climbed in
      h.st = c[5] | 0; h.x = x; h.z = z;
      if (h.in) { const t = this.um.get(h.in); if (t) { t.x = x; t.z = z; t.dx = dx; t.dz = dz; t.ax = +c[6] || 0; t.az = +c[7] || 0; const fy = +c[8] || 0; t.fy = fy > 0 && fy < 400 ? fy : 0; } }
      else { h.dx = dx; h.dz = dz; h.py = +c[6] || 0; }
    } else if (k === 'shot') {
      { const v = h.in ? this.um.get(h.in) : null, C = v ? CREW[v.t] : null, own = !!C && C.mode === 'fly' && C.wk === c[7], mg = !!v && !!U[v.t].mg && c[7] === 'htmg', vg = VEHG.indexOf(c[7]) >= 0; if (h.in ? !(own || mg) : vg) return; }      // an aircraft's guns and a tank's machine gun fire from the vehicle; nothing else does
      const tid = c[1] | 0, tb = c[2] ? 1 : 0, head = c[3] ? 1 : 0, wk = HGUNS.indexOf(c[7]) >= 0 ? c[7] : 'hrifle', w = WEAPONS[wk]; let n = c[8] | 0; if (n < 1) n = 1; else if (n > 8) n = 8;
      this.ev.push({ e: 'hshot', p, q, id: h.id, x: h.x, z: h.z, tx: +c[4] || 0, ty: +c[5] || 0, tz: +c[6] || 0, wk });
      h.f = s.tick; if (!tid) return;
      const tg = tb ? this.bm.get(tid) : this.um.get(tid); if (!tg || tg.o === p || tg.hp <= 0 || (!tb && tg.in)) return;
      let d2; if (tb) d2 = this.bdist2(tg, h.x, h.z); else { const ex = tg.x - h.x, ez = tg.z - h.z; d2 = ex * ex + ez * ez; }
      if (d2 > w.reach * w.reach) return;
      const amp = pl.tech.ammo ? 1.15 : 1;
      this.hurt(tg, tb, n * (tb ? w.dmg * w.mult.bld * amp : tg.t === 'hero' ? w.hero * (head ? 2.2 : 1) : w.dmg * w.mult[U[tg.t].cls] * amp), p, hq);
    } else if (k === 'blast') {
      const wk = c[1]; if (HBLAST.indexOf(wk) < 0) return;
      const w = WEAPONS[wk], x = +c[2], z = +c[3], y = +c[4] || 0, veh = h.in ? this.um.get(h.in) : null, vw = veh && CREW[veh.t] ? CREW[veh.t].wk : '', vw2 = veh && CREW[veh.t] ? CREW[veh.t].wk2 || '' : '', vw3 = veh && CREW[veh.t] ? CREW[veh.t].wk3 || '' : '';
      if (!(x === x && z === z) || (h.in ? vw !== wk && vw2 !== wk && vw3 !== wk : VEHW.indexOf(wk) >= 0) || s.tick < (se.hcd[wk] || 0)) return;
      se.hcd[wk] = s.tick + w.cd;
      this.splash(p, x, z, w, w.dmg * (pl.tech.ammo ? 1.15 : 1), hq);
      this.ev.push({ e: 'hboom', p, q, wk, x, y, z });
    } else if (k === 'fx') {
      if (Array.isArray(c[2]) && c[2].length <= 8) this.ev.push({ e: 'hfx', p, q, k: String(c[1]), a: c[2].map(Number) });
    } else if (k === 'enter') {
      if (h.in) return; const t = this.um.get(c[1] | 0); if (!t || t.o !== p || !CREW[t.t] || t.drv || t.cpu || t.hp <= 0 || U[t.t].cls === 'air') return;
      const dx = t.x - h.x, dz = t.z - h.z; if (dx * dx + dz * dz > HERO.enterDist * HERO.enterDist) return;
      t.drv = 1; h.in = t.id; t.k = K_IDLE; t.path = null; t.need = 0; t.cur = 0; t.sal = 0; t.fl = 0; t.pc = 0; t.ax = t.dx; t.az = t.dz; h.x = t.x; h.z = t.z;
      this.ev.push({ e: 'enter', p, q, id: t.id, t: t.t });
    } else if (k === 'board') {                // take over one of your aircraft or ships from the airfield or shipyard you are standing at
      if (h.in) return; const want = String(c[1]), d = U[want]; if (!d || (d.cls !== 'air' && d.cls !== 'ship')) return;
      let base = null; for (const b of s.buildings) if (b.o === p && b.t === d.from && b.prog >= 1 && this.bdist2(b, h.x, h.z) < 16) { base = b; break; } if (!base) return;
      let t = null, bd = 1e18;
      if (s.duel && d.cls === 'air') { const H = s.duel.hang[p]; if (!(H[want] > 0)) return; H[want]--; const bc = this.bcenter(base); t = this.addUnit(want, p, bc[0], bc[1]); }      // out of the hangar
      else for (const u of s.units) { if (u.o !== p || u.t !== want || u.drv || u.cpu || u.hp <= 0) continue; const dx = u.x - h.x, dz = u.z - h.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; t = u; } }
      if (!t) return;
      if (d.cls === 'air') { const bc = this.bcenter(base); t.x = bc[0]; t.z = bc[1]; t.dx = p ? -1 : 1; t.dz = 0; }      // it comes over the field and you take it from there
      t.drv = 1; h.in = t.id; t.k = K_IDLE; t.cur = 0; t.sal = 0; t.fy = 0; t.ax = t.dx; t.az = t.dz; h.x = t.x; h.z = t.z; this.ev.push({ e: 'enter', p, q, id: t.id, t: t.t });
    } else if (k === 'exit') {
      if (!h.in) return; const t = this.um.get(h.in); h.in = 0;
      const remote = !!t && !!CREW[t.t] && !!CREW[t.t].remote;
      if (t) { t.drv = 0; t.fy = 0; if (remote) { const at = this.ground(p); h.x = at[0]; h.z = at[1]; t.cur = 0; } else if (U[t.t].cls === 'air') { h.x = t.x; h.z = t.z; t.cur = 0; } else { h.x = t.x - t.dz * 1.4; h.z = t.z + t.dx * 1.4; } }
      this.ev.push({ e: 'exit', p, q, x: h.x, z: h.z, remote: remote ? 1 : 0 });
    } else if (k === 'flare') {                // flares from the aircraft you are flying: for a few seconds missiles cannot hold you
      const t = h.in ? this.um.get(h.in) : null; if (!t || U[t.t].cls !== 'air' || (t.fln | 0) >= FLARE.n || s.tick < (t.flc | 0)) return;
      t.flr = s.tick + FLARE.last; t.flc = s.tick + FLARE.cd; t.fln = (t.fln | 0) + 1; this.ev.push({ e: 'flare', id: t.id, q, left: FLARE.n - t.fln });
    } else if (k === 'take') {                 // just deployed at headquarters: start in a machine of your choice instead of on foot
      if (h.in || h.bw !== 0 || s.tick - (h.bt | 0) > 60) return; const want = String(c[1]), d = U[want]; if (!d || !CREW[want] || (d.req && pl.ban[d.req])) return;
      let t = null, bd = 1e18;
      if (d.cls === 'air') {
        const base = s.buildings.find(b => b.o === p && b.t === 'airfield' && b.prog >= 1 && b.hp > 0); if (!base) return; const bc = this.bcenter(base);
        if (s.duel) { const H = s.duel.hang[p]; if (!(H[want] > 0)) return; H[want]--; t = this.addUnit(want, p, bc[0], bc[1]); }
        else for (const u of s.units) { if (u.o !== p || u.t !== want || u.drv || u.cpu || u.hp <= 0) continue; const dx = u.x - bc[0], dz = u.z - bc[1], d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; t = u; } }
        if (!t) return; t.x = bc[0]; t.z = bc[1]; t.dx = p ? -1 : 1; t.dz = 0;
      } else { for (const u of s.units) { if (u.o !== p || u.t !== want || u.drv || u.cpu || u.hp <= 0) continue; const dx = u.x - h.x, dz = u.z - h.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; t = u; } } if (!t) return; }
      t.drv = 1; t.fl = 0; h.in = t.id; t.k = K_IDLE; t.path = null; t.cur = 0; t.sal = 0; t.fy = 0; t.ax = t.dx; t.az = t.dz; h.x = t.x; h.z = t.z; this.ev.push({ e: 'enter', p, q, id: t.id, t: t.t });
    } else if (k === 'lob') {                  // a shell or rocket from the gun you are crewing is in the air: it lands T ticks from now
      const veh = h.in ? this.um.get(h.in) : null, C = veh ? CREW[veh.t] : null; if (!C || C.mode === 'direct' || (C.mode === 'fly' && !C.bomb)) return; const lobWk = C.bomb === 2 ? C.wk2 : C.wk;
      const wk = lobWk, w = WEAPONS[wk], x = +c[1], z = +c[2]; let T = c[3] | 0; if (!(x === x && z === z) || s.tick < (se.hcd[wk] || 0)) return; if (T < 5) T = 5; else if (T > 200) T = 200;
      if (C.mode === 'salvo') { const n = (se.hcd.salvo | 0) + 1; if (n >= (C.n || 6)) { se.hcd.salvo = 0; se.hcd[wk] = s.tick + 90; } else { se.hcd.salvo = n; se.hcd[wk] = s.tick + w.cd; } } else se.hcd[wk] = s.tick + w.cd;
      const nb = C.stick || 1; for (let i = 0; i < nb; i++) { const o = (i - (nb - 1) / 2) * 2.3; s.shots.push({ wk, o: p, tx: x + veh.dx * o, tz: z + veh.dz * o, tid: 0, tb: 0, dmg: w.dmg * (pl.tech.ammo ? 1.15 : 1), left: T + i, h: hq }); }      // a heavy bomber lays a stick along its course
      this.ev.push({ e: 'hlob', p, q, wk, id: veh.id, x0: veh.x, z0: veh.z, x, z, T, n: nb, dx: veh.dx, dz: veh.dz });
    } else if (k === 'zone') {                 // a smoke grenade or a fire bottle has burst here
      const fire = c[1] === 'fire', x = +c[2], z = +c[3]; if (!(x === x && z === z) || s.tick < (se.hcd.hzone || 0)) return;
      const dx = x - h.x, dz = z - h.z; if (dx * dx + dz * dz > HERO.throwReach * HERO.throwReach) return; se.hcd.hzone = s.tick + 6;
      const Z = s.zones || (s.zones = []); if (Z.length >= 14) Z.shift();
      Z.push({ k: fire ? 'fire' : 'smoke', x, z, r: fire ? WEAPONS.hfire.aoe : 3.6, o: p, q, until: s.tick + (fire ? 90 : 170) });
      this.ev.push({ e: 'zone', p, q, k: fire ? 'fire' : 'smoke', x, z, T: fire ? 90 : 170 });
    } else if (k === 'mine') {                 // bury a mine at your feet
      const at = c[1] === 'at', x = +c[2], z = +c[3]; if (h.in || !(x === x && z === z) || s.tick < (se.hcd.hmine || 0)) return;
      const dx = x - h.x, dz = z - h.z; if (dx * dx + dz * dz > 4) return; se.hcd.hmine = s.tick + 8;
      const M = s.mines || (s.mines = []); let n = 0, first = -1; for (let i = 0; i < M.length; i++) if (M[i].o === p && (M[i].q | 0) === q) { if (first < 0) first = i; n++; }
      if (n >= HERO.mineMax) { this.ev.push({ e: 'mineoff', id: M[first].id }); M.splice(first, 1); }
      const m = { id: s.nextId++, k: at ? 'at' : 'ap', x, z, o: p, q, t: s.tick + HERO.mineArm }; M.push(m);
      this.ev.push({ e: 'mine', p, q, id: m.id, k: m.k, x, z });
    } else if (k === 'flame') {                // a burst from the flamethrower: everything in a short cone ahead burns
      if (h.in || s.tick < (se.hcd.hflame || 0)) return;
      const w = WEAPONS.hflame, R2 = w.range * w.range, amp = pl.tech.ammo ? 1.15 : 1; let ax = +c[1], az = +c[2]; const al = Math.sqrt(ax * ax + az * az); if (!(al > 0.01)) return; ax /= al; az /= al;
      se.hcd.hflame = s.tick + w.cd; h.f = s.tick;
      for (const u of s.units) {
        if (u.o === p || u.hp <= 0 || u.in || U[u.t].cls === 'air') continue; const dx = u.x - h.x, dz = u.z - h.z, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
        const d = Math.sqrt(d2); if (d > 0.7 && dx * ax + dz * az < d * 0.9) continue; if (!this.los(h.x, h.z, u.x, u.z)) continue;
        this.hurt(u, 0, u.t === 'hero' ? w.hero : w.dmg * w.mult[U[u.t].cls] * amp, p, hq);
      }
      for (const b of s.buildings) {
        if (b.o === p || b.hp <= 0 || this.bdist2(b, h.x, h.z) > R2) continue; const bc = this.bcenter(b), dx = bc[0] - h.x, dz = bc[1] - h.z, d = Math.sqrt(dx * dx + dz * dz);
        if (d > 0.01 && dx * ax + dz * az < d * 0.7) continue; this.hurt(b, 1, w.dmg * w.mult.bld * amp, p, hq);
      }
      this.ev.push({ e: 'hflame', p, q, id: h.id, x: h.x, z: h.z, ax, az });
    } else if (k === 'follow') {               // the nearest squads fall in behind you
      const R2 = HERO.followDist * HERO.followDist, near = []; let n = 0;
      for (const u of s.units) { if (u.o !== p || u.t === 'hero' || u.drv || u.hp <= 0 || U[u.t].cls === 'air' || U[u.t].cls === 'ship') continue; if (u.fl) { if (u.fl === hq) n++; continue; } const dx = u.x - h.x, dz = u.z - h.z, d2 = dx * dx + dz * dz; if (d2 <= R2) near.push([d2, u]); }
      near.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
      for (const e of near) { if (n >= HERO.followMax) break; e[1].fl = hq; e[1].pc = 1e9; n++; }
      this.ev.push({ e: 'squad', p, q, k: 'follow', n });
    } else if (k === 'send') {                 // your followers go where you point and hold there for a while
      const x = +c[1], z = +c[2]; if (!(x === x && z === z)) return; const list = [];
      for (const u of s.units) if (u.o === p && u.fl === hq && u.hp > 0 && !u.drv) list.push(u);
      for (let i = 0; i < list.length; i++) { const o = this.slot(i, list.length, 2.5), u = list[i]; u.fl = 0; u.pc = s.tick + HERO.orderHold; u.cur = 0; this.setMove(u, s.phase === 'war' ? K_AMOVE : K_MOVE, x + o[0], z + o[1]); }
      this.ev.push({ e: 'squad', p, q, k: 'send', n: list.length, x, z });
    } else if (k === 'release') {              // everyone goes back to the staff's plan
      let n = 0; for (const u of s.units) if (u.o === p && (u.fl === hq || (!u.fl && u.pc > s.tick))) { u.fl = 0; u.pc = 0; n++; }
      this.ev.push({ e: 'squad', p, q, k: 'release', n });
    }
  }
  nearestWater(c) { const cx = c % GW, cz = (c / GW) | 0; for (let r = 0; r < 40; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if ((dx < 0 ? -dx : dx) !== r && (dz < 0 ? -dz : dz) !== r) continue; const x = cx + dx, z = cz + dz; if (x < 2 || z < 2 || x >= GW - 2 || z >= GH - 2) continue; if (this.terr[z * GW + x] === T_WATER) return z * GW + x; } return c; }
  // Aircraft never stop: they turn toward what they are after at a fixed rate, pass over it, and come round again.
  stepAir(u, d, w, war) {
    const s = this.s, bomber = d.role === 'bomber', pl = s.players[u.o]; let tg = null, tx = pl.rally[0], tz = pl.rally[1];
    if (war) {
      if ((s.tick + u.id) % 6 === 0 || !u.cur) {
        let bd = 1e18, pick = 0;
        if (bomber) { for (const b of s.buildings) { if (b.o === u.o || b.hp <= 0 || B[b.t].prop) continue; const d2 = this.bdist2(b, u.x, u.z) * (b.t === 'flak' ? 0.5 : B[b.t].weapon ? 0.7 : 1); if (d2 < bd) { bd = d2; pick = b.id; } } u.curb = 1; }
        else { for (const e of s.units) { if (e.o === u.o || e.hp <= 0 || e.in || (s.duel && e.t !== 'hero' && !e.drv && !e.cpu)) continue; const m = w.mult[U[e.t].cls]; if (!(m > 0.1)) continue; const ex = e.x - u.x, ez = e.z - u.z, e2 = ex * ex + ez * ez, d2 = e2 / (m * m); if (U[e.t].stealth && e2 > 196) continue; if (d2 < bd) { bd = d2; pick = e.id; } } u.curb = 0; }
        u.cur = pick;
      }
      tg = u.cur ? (u.curb ? this.bm.get(u.cur) : this.um.get(u.cur)) : null; if (tg && tg.hp <= 0) { tg = null; u.cur = 0; }
      if (tg) { if (u.curb) { const c = this.bcenter(tg); tx = c[0]; tz = c[1]; } else { tx = tg.x; tz = tg.z; } }
    }
    const dx = tx - u.x, dz = tz - u.z, dist = Math.sqrt(dx * dx + dz * dz), dot = u.dx * dx + u.dz * dz;
    if (u.sal > 0) u.sal--;                                       // just dropped: fly on before turning back
    else if (dist > 0.6 && dot < dist * 0.995) { const sg = u.dx * dz - u.dz * dx > 0 ? 1 : -1, c = d.slow ? 0.9982 : d.wide ? 0.99647 : 0.99281, sn = (d.slow ? 0.05996 : d.wide ? 0.0839 : 0.11971) * sg; const nx = u.dx * c - u.dz * sn, nz = u.dz * c + u.dx * sn, l = Math.sqrt(nx * nx + nz * nz); u.dx = nx / l; u.dz = nz / l; u.bk = sg; } else u.bk = 0;
    u.x += u.dx * d.speed * DT; u.z += u.dz * d.speed * DT;
    const W = GW * CELL, H = GH * CELL; if (u.x < 2) u.x = 2; else if (u.x > W - 2) u.x = W - 2; if (u.z < 2) u.z = 2; else if (u.z > H - 2) u.z = H - 2;
    if (!tg || u.cd > 0) return;
    if (bomber) {
      if (dist >= w.range) return; u.cd = w.cd; u.sal = 24; u.f = s.tick; const dmg = w.dmg * (pl.tech.ammo ? 1.2 : 1), nb = d.nb || 3;
      for (let i = 0; i < nb; i++) { const bx = tx + u.dx * (i - (nb - 1) / 2) * 2.4 + (this.rnd() - 0.5) * 1.6, bz = tz + u.dz * (i - (nb - 1) / 2) * 2.4 + (this.rnd() - 0.5) * 1.6, T = 14 + i * 2; s.shots.push({ wk: d.weapon, o: u.o, tx: bx, tz: bz, tid: 0, tb: 0, dmg, left: T }); this.ev.push({ e: 'shot', k: 'bomb', wk: d.weapon, sid: u.id, sb: 0, o: u.o, x0: u.x, z0: u.z, x1: bx, z1: bz, T, tid: 0, tb: 0 }); }
    } else if (dist < w.range && dot > dist * 0.86) { const hx = u.dx, hz = u.dz; u.cd = w.cd; this.fire(u, 0, d.weapon, u.x, u.z, tg, 0); u.dx = hx; u.dz = hz; }
  }
  // Ships keep to the water and go in straight lines; their guns reach well inland.
  stepShip(u, d, w, war) {
    const s = this.s;
    if (war) {
      if (u.cur) { const tg = u.curb ? this.bm.get(u.cur) : this.um.get(u.cur); if (!tg || tg.hp <= 0 || !this.inReach(u, w, tg, u.curb) || (!u.curb && tg.in)) u.cur = 0; else if (u.cd <= 0) { const hx = u.dx, hz = u.dz; u.cd = w.cd; this.fire(u, 0, d.weapon, u.x, u.z, tg, u.curb); u.dx = hx; u.dz = hz; } }
      if (!u.cur && (s.tick + u.id) % 3 === 0) { const id = this.acquire(u.o, u.x, u.z, w, true); if (id) { u.cur = id; u.curb = this.acqB; } }
    }
    if (u.k === K_IDLE || (u.cur && u.k !== K_MOVE)) return;
    const dx = u.ox - u.x, dz = u.oz - u.z, dist = Math.sqrt(dx * dx + dz * dz), sp = d.speed * DT; if (dist <= sp + 0.4) { u.k = K_IDLE; return; }
    const nx = u.x + dx / dist * sp, nz = u.z + dz / dist * sp, ahead = this.cellOf(u.x + dx / dist * 2.2, u.z + dz / dist * 2.2);
    if (this.terr[this.cellOf(nx, nz)] !== T_WATER || this.terr[ahead] !== T_WATER) { u.k = K_IDLE; return; }      // as close to that shore as she can go
    u.x = nx; u.z = nz; u.dx = dx / dist; u.dz = dz / dist;
  }
  // Fires burn whoever stands in them; smoke just hangs there (see acquire); mines wait for the other side to come close.
  stepZones() {
    const s = this.s, Z = s.zones, M = s.mines;
    if (Z && Z.length) { let live = 0; for (const zn of Z) { if (s.tick >= zn.until) continue; Z[live++] = zn; if (zn.k === 'fire' && s.tick % 5 === 0) this.splash(zn.o, zn.x, zn.z, WEAPONS.hfire, WEAPONS.hfire.dmg, (zn.q | 0) + 1); } Z.length = live; }
    if (M && M.length) {
      let live = 0;
      for (const m of M) {
        let hit = false;
        if (s.tick >= m.t) { const R2 = m.k === 'at' ? 2.4 : 1.5; for (const u of s.units) { const cl = U[u.t].cls; if (u.o === m.o || u.hp <= 0 || u.in || cl === 'air' || cl === 'ship' || (m.k === 'at' && cl !== 'veh')) continue; const dx = u.x - m.x, dz = u.z - m.z; if (dx * dx + dz * dz < R2) { hit = true; break; } } }
        if (!hit) { M[live++] = m; continue; }
        const wk = m.k === 'at' ? 'hatm' : 'hmine', w = WEAPONS[wk]; this.splash(m.o, m.x, m.z, w, w.dmg, (m.q | 0) + 1); this.ev.push({ e: 'boom', x: m.x, z: m.z, r: w.aoe, k: wk, o: m.o }); this.ev.push({ e: 'mineoff', id: m.id });
      }
      M.length = live;
    }
  }
  smoked(x, z) { const Z = this.s.zones; if (Z) for (const zn of Z) if (zn.k === 'smoke') { const dx = x - zn.x, dz = z - zn.z; if (dx * dx + dz * dz < zn.r * zn.r) return true; } return false; }
  // Where a side's drone pilots sit: beside the airfield, or failing that the headquarters.
  ground(p) { const s = this.s, b = s.buildings.find(o => o.o === p && o.t === 'airfield' && o.hp > 0) || s.buildings.find(o => o.o === p && B[o.t].hq) || s.buildings.find(o => o.o === p); if (!b) return [s.players[p].rally[0], s.players[p].rally[1]]; const c = this.bcenter(b), cl = this.nearestWalkable(this.cellOf(c[0] + (p ? 4.6 : -4.6), c[1])); return [(cl % GW + 0.5) * CELL, (((cl / GW) | 0) + 0.5) * CELL]; }
  // The duel's clockwork, once a second: replacements arrive, and the computer plays any side that has no person.
  stepDuel() {
    const s = this.s, D = s.duel; if (s.phase !== 'war') return;
    if (D.re.length) {
      const keep = [];
      for (const r of D.re) {
        if (s.tick < r[2]) { keep.push(r); continue; }
        if (U[r[0]].cls === 'air') D.hang[r[1]][r[0]] = (D.hang[r[1]][r[0]] | 0) + 1;
        else { const cl = U[r[0]].cls === 'ship' ? this.nearestWater(this.cellOf(r[3], r[4])) : this.nearestWalkable(this.cellOf(r[3], r[4])), u = this.addUnit(r[0], r[1], (cl % GW + 0.5) * CELL, (((cl / GW) | 0) + 0.5) * CELL); u.hx = r[3]; u.hz = r[4]; }
        this.ev.push({ e: 'restock', p: r[1], t: r[0] });
      }
      D.re = keep;
    }
    for (let p = 0; p < 2; p++) {
      if (!D.auto[p]) continue;
      let u = D.cur[p] ? this.um.get(D.cur[p]) : null; if (u && u.hp <= 0) u = null;
      if (!u) { D.cur[p] = 0; if (s.tick < D.next[p] || s.tick - s.warTick < 80) continue; u = this.cpuTake(p); if (!u) continue; D.cur[p] = u.id; u.cpu = 1; u.ct = s.tick; this.ev.push({ e: 'cputake', p, t: u.t, id: u.id }); }
      if (U[u.t].cls !== 'air') { const mx = u.x - (u.px0 || 0), mz = u.z - (u.pz0 || 0); if (mx * mx + mz * mz > 0.6) { u.px0 = u.x; u.pz0 = u.z; u.ct = s.tick; } }      // still on its way
      if (s.tick - (u.f > u.ct ? u.f : u.ct) > DUEL.cpuIdle) {      // nothing to shoot at for a long while: it goes back and something else comes out
        if (U[u.t].cls === 'air') { D.hang[p][u.t] = (D.hang[p][u.t] | 0) + 1; this.um.delete(u.id); s.units.splice(s.units.indexOf(u), 1); this.ev.push({ e: 'landed', id: u.id }); } else { u.cpu = 0; u.k = K_IDLE; u.path = null; u.cur = 0; }
        D.cur[p] = 0; D.next[p] = s.tick + 20; continue;
      }
      if (U[u.t].cls === 'air' || u.k !== K_IDLE || u.cur) continue;
      const eh = s.buildings.find(b => b.o !== p && B[b.t].hq) || s.buildings.find(b => b.o !== p && !B[b.t].prop); if (!eh) continue;
      const c = this.bcenter(eh), dx = c[0] - u.x, dz = c[1] - u.z, w = WEAPONS[U[u.t].weapon]; if (dx * dx + dz * dz > (w.range - 2) * (w.range - 2)) this.setMove(u, K_AMOVE, c[0], c[1]);
    }
  }
  // Like a player, the computer has one machine at a time: the next kind in its list that is standing ready.
  cpuTake(p) {
    const s = this.s, D = s.duel, lists = []; for (const k of D.k) if (!(k === 'g' && s.map === 'strait')) lists.push(DUEL.cpu[k]);      // nothing on tracks can cross the strait
    if (!lists.length) return null;
    let len = 0; for (const L of lists) if (L.length > len) len = L.length; const total = len * lists.length;
    for (let i = 0; i < total; i++) {
      const n = D.n[p]++, L = lists[n % lists.length], t = L[((n / lists.length) | 0) % L.length], d = U[t];
      if (d.cls === 'air') {
        const H = D.hang[p], af = s.buildings.find(b => b.o === p && b.t === 'airfield' && b.hp > 0); if (!af || !(H[t] > 0)) continue;
        H[t]--; const bc = this.bcenter(af), u = this.addUnit(t, p, bc[0], bc[1]); u.dx = p ? -1 : 1; u.dz = 0; return u;
      }
      for (const u of s.units) if (u.o === p && u.t === t && !u.drv && !u.cpu && u.hp > 0) return u;
    }
    return null;
  }
  // A person's seat is taken over by the computer: their soldier fights on by himself.
  toBot(se, drop) {
    const s = this.s; se.human = 0; se.bot = 1;
    const h = se.hero ? this.um.get(se.hero) : null;
    if (s.duel) {                            // in a duel there are no computer soldiers: the computer drives that side's machines instead
      se.bot = 0; s.duel.auto[se.side] = 1; if (h) { if (h.in) { const t = this.um.get(h.in); if (t) { t.drv = 0; t.fy = 0; } h.in = 0; } h.hp = 0; h.kb = se.side; h.kh = 0; }
      this.ev.push({ e: 'left', q: se.id, p: se.side, drop: drop ? 1 : 0 }); return;
    }
    if (h) { if (h.in) { const t = this.um.get(h.in); if (t) { t.drv = 0; t.fy = 0; } h.in = 0; this.ev.push({ e: 'exit', p: se.side, q: se.id, x: h.x, z: h.z }); } h.bot = 1; h.st = 0; h.k = K_IDLE; h.path = null; h.cur = 0; }
    for (const u of s.units) if (u.fl === se.id + 1) { u.fl = 0; u.pc = 0; }
    this.ev.push({ e: 'left', q: se.id, p: se.side, drop: drop ? 1 : 0 });
  }
  // Computer soldiers: they deploy by themselves, stay with the front of their army and go for whatever enemy is near.
  stepBots() {
    const s = this.s; if (s.phase !== 'war') return;
    for (const se of s.seats) {
      if (!se.bot) continue;
      const h = se.hero ? this.um.get(se.hero) : null;
      if (!h) {
        if (s.tick < se.hdead + HERO.respawn + 40 || s.tick - s.warTick < 30 + se.id * 12) continue;
        const at = this.heroSpawn(se.side, 1, se.id); if (!at) continue;
        const u = this.addUnit('hero', se.side, at[0], at[1]); se.hero = u.id; u.q = se.id; u.bot = 1; u.st = 0; u.in = 0; u.ht = -999; u.cl = se.cl | 0;
        this.ev.push({ e: 'hspawn', p: se.side, q: se.id, id: u.id, x: u.x, z: u.z });
        continue;
      }
      if (h.hp <= 0) continue;
      if (h.hp < 36 && !(h.rt > s.tick) && s.tick - h.ht < 30) {      // badly hit: fall back toward home and get his breath
        const hall = s.buildings.find(b => b.o === se.side && b.t === 'hall') || s.buildings.find(b => b.o === se.side), hc = hall ? this.bcenter(hall) : [h.x + (se.side ? 14 : -14), h.z];
        const dx = hc[0] - h.x, dz = hc[1] - h.z, d = Math.sqrt(dx * dx + dz * dz) || 1, back = d < 13 ? d : 13;
        h.rt = s.tick + 75; h.cur = 0; this.setMove(h, K_MOVE, h.x + dx / d * back, h.z + dz / d * back); continue;
      }
      if (h.rt > s.tick || h.cur || (s.tick + se.id * 10) % 30 >= 10) continue;
      let tx = 0, tz = 0, bd = 24 * 24, found = 0;
      for (const u of s.units) { if (u.o === se.side || u.hp <= 0 || u.in) continue; const c = U[u.t].cls; if (c === 'air' || c === 'ship') continue; const dx = u.x - h.x, dz = u.z - h.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; tx = u.x; tz = u.z; found = 1; } }
      if (!found) {                          // nobody near: go to where his own army's front is, or failing that at their nearest building
        const eh = s.buildings.find(b => b.o !== se.side && b.t === 'hall') || s.buildings.find(b => b.o !== se.side && !B[b.t].prop);
        if (eh) { const ec = this.bcenter(eh); let best = null, b2 = 1e18; for (const u of s.units) { if (u.o !== se.side || u.t === 'hero' || u.hp <= 0 || u.drv) continue; const c = U[u.t].cls; if (c === 'air' || c === 'ship') continue; const dx = u.x - ec[0], dz = u.z - ec[1], d2 = dx * dx + dz * dz; if (d2 < b2) { b2 = d2; best = u; } }
          if (best) { tx = best.x + (se.side ? 1.5 : -1.5); tz = best.z + ((se.id >> 1) - 1) * 1.8; found = 1; } else { tx = ec[0]; tz = ec[1]; found = 1; } }
      }
      if (!found) continue;
      const dx = tx - h.ox, dz = tz - h.oz; if (h.k === K_IDLE ? (tx - h.x) * (tx - h.x) + (tz - h.z) * (tz - h.z) > 6 : dx * dx + dz * dz > 9) this.setMove(h, K_AMOVE, tx, tz);
    }
  }
  // Squads told to follow a player re-form on them every half second.
  stepFollow() {
    const s = this.s;
    for (const se of s.seats) {
      const h = this.hero(se.id), tag = se.id + 1, list = []; for (const u of s.units) if (u.fl === tag) { if (!h || u.hp <= 0 || u.drv) { u.fl = 0; u.pc = 0; } else list.push(u); }
      if (!h || !list.length) continue;
      const hx = h.x, hz = h.z, fx = h.in ? 0 : (h.dx || 0), fz = h.in ? 0 : (h.dz || 0);
      for (let i = 0; i < list.length; i++) {
        const u = list[i], o = this.slot(i, list.length, 2.2), tx = hx - fx * 2.6 + o[0], tz = hz - fz * 2.6 + o[1], dx = tx - u.ox, dz = tz - u.oz;
        if (dx * dx + dz * dz > 2.6 || (u.k === K_IDLE && (u.x - tx) * (u.x - tx) + (u.z - tz) * (u.z - tz) > 9)) this.setMove(u, s.phase === 'war' ? K_AMOVE : K_MOVE, tx, tz);
      }
    }
  }

  exec(p, c) {
    const s = this.s, pl = s.players[p];
    if (!pl || !Array.isArray(c) || s.phase === 'over') return;
    if (s.duel && DUEL_OFF[c[0]]) return;      // a duel has no city, no staff and no army to order about
    switch (c[0]) {
      case 'road': {
        if (!pl.hall || !Array.isArray(c[1])) break;
        let n = 0;
        for (const cell of c[1]) { if (n++ > 80 || pl.money < RULES.roadCost) break; if ((cell | 0) !== cell || !this.canRoad(p, cell)) continue; this.addRoad(cell, p); pl.money -= RULES.roadCost; }
        break;
      }
      case 'build': {
        const t = c[1], cx = c[2] | 0, cz = c[3] | 0;
        if (typeof t !== 'string' || !B[t] || this.canPlace(p, t, cx, cz)) break;
        const b = this.addBuilding(t, p, cx, cz, false); pl.money -= B[t].cost; pl.st.built++;
        this.ev.push({ e: 'placed', id: b.id, p });
        break;
      }
      case 'upg': {
        const b = this.bm.get(c[1] | 0); if (!b || b.o !== p || b.prog < 1 || b.upg > 0) break;
        const d = B[b.t], l = d.levels && d.levels[b.lvl + 1]; if (!l || pl.money < l.cost) break;
        pl.money -= l.cost; b.spent += l.cost; b.upg = RULES.upgTime;
        break;
      }
      case 'sell': {
        const b = this.bm.get(c[1] | 0); if (!b || b.o !== p || b.t === 'hall') break;
        pl.money += Math.floor(b.spent * RULES.sellRefund * (b.hp / b.mhp));
        for (const it of b.q) pl.money += U[it.u].cost;
        b.hp = 0; b.sold = 1;
        break;
      }
      case 'train': {
        const t = c[1], d = U[t]; if (typeof t !== 'string' || !d) break;
        if ((d.req && !pl.tech[d.req]) || pl.money < d.cost || pl.sup + d.sup > pl.cap) break;
        let best = null;
        for (const b of s.buildings) if (b.o === p && b.t === d.from && b.prog >= 1 && b.q.length < RULES.queueMax && (!best || b.q.length < best.q.length)) best = b;
        if (!best) break;
        best.q.push({ u: t, left: d.time * 10 }); pl.money -= d.cost; pl.sup += d.sup;
        break;
      }
      case 'research': {
        const id = c[1], d = TECH[id]; if (typeof id !== 'string' || !d || pl.tech[id] || pl.res || pl.labs < 1 || pl.ban[id]) break;
        if ((d.req && !pl.tech[d.req]) || pl.money < d.cost) break;
        pl.money -= d.cost; pl.res = { id, left: d.time * 10 };
        break;
      }
      case 'order': {
        const kind = c[1], ids = c[2]; if (!Array.isArray(ids)) break;
        const list = [];
        for (const id of ids) { const u = this.um.get(id | 0); if (u && u.o === p && u.hp > 0 && list.length < 160 && list.indexOf(u) < 0) list.push(u); }
        if (!list.length) break;
        list.sort((a, b) => a.id - b.id);
        if (kind === 's') { for (const u of list) { u.k = K_IDLE; u.path = null; u.need = 0; u.cur = 0; u.sal = 0; } break; }
        const x = +c[3], z = +c[4]; if (!(x === x) || !(z === z)) break;
        if (kind === 't') {
          if (s.phase !== 'war') break;
          const tid = c[5] | 0, tb = c[6] ? 1 : 0, tg = tb ? this.bm.get(tid) : this.um.get(tid);
          if (!tg || tg.o === p) break;
          for (const u of list) { u.k = K_ATTACK; u.tid = tid; u.tb = tb; u.path = null; u.pi = 0; u.need = 1; u.cur = 0; u.sal = 0; u.rp = 0; if (tb) { const bc = this.bcenter(tg); u.ox = bc[0]; u.oz = bc[1]; } else { u.ox = tg.x; u.oz = tg.z; } }
          break;
        }
        const k = (kind === 'a' && s.phase === 'war') ? K_AMOVE : K_MOVE, n = list.length;
        for (let i = 0; i < n; i++) { const o = this.slot(i, n, 2.5); this.setMove(list[i], k, x + o[0], z + o[1]); }
        break;
      }
      case 'rally': { const x = +c[1], z = +c[2]; if (x === x && z === z && x > 2 && z > 2 && x < GW * CELL - 2 && z < GH * CELL - 2) pl.rally = [x, z]; break; }
      case 'missile': {
        const b = this.bm.get(c[1] | 0); if (!b || b.o !== p || b.t !== 'silo' || b.prog < 1 || b.armed || b.ml > 0 || pl.money < ICBM.cost) break;
        pl.money -= ICBM.cost; b.ml = ICBM.time;
        break;
      }
      case 'launch': {
        const b = this.bm.get(c[1] | 0), x = +c[2], z = +c[3];
        if (!b || b.o !== p || b.t !== 'silo' || !b.armed || s.phase !== 'war' || !(x >= 0 && x <= GW * CELL && z >= 0 && z <= GH * CELL)) break;
        b.armed = 0; const bc = this.bcenter(b);
        const m = { id: s.nextId++, o: p, sx: bc[0], sz: bc[1], tx: x, tz: z, left: ICBM.flight, by: 0 };
        s.missiles.push(m); pl.st.nukes++;
        this.ev.push({ e: 'launch', id: m.id, p, sx: m.sx, sz: m.sz, tx: x, tz: z });
        break;
      }
      case 'crisis': { const cr = s.crisis, o = c[1] | 0; if (cr && cr.ch[p] < 0 && o >= 0 && o < 3) cr.ch[p] = o; break; }
      case 'ultimatum': {
        if (s.phase !== 'peace' || s.warAt >= 0 || s.tension < RULES.ultimatumAt) break;
        s.warAt = s.tick + RULES.ultimatumDelay; s.ultBy = p; s.crisis = null; s.warCause = 'The ' + pl.city + ' Ultimatum';
        this.ev.push({ e: 'ultimatum', p });
        break;
      }
      case 'dir': {                          // a commander's standing orders to the staff
        const m = s.aim[p], k = c[1], v = c[2] | 0; if (!pl.human || !m) break;
        if (k === 'lane' && v >= -1 && v <= 2) m.lane = v; else if (k === 'mix' && v >= 0 && v <= 3) m.mix = v;
        else if (k === 'eco') m.eco = v ? 1 : 0;      // 0: the player builds, trains and researches; the staff only commands the troops
        else if (k === 'stance' && v >= 0 && v <= 2) {
          m.stance = v;
          if (v === 1) { m.squad = {}; let i = 0; for (const u of s.units) if (u.o === p && u.t !== 'hero' && !u.drv) { const o = this.slot(i++ % 25, 25, 2.4); this.setMove(u, K_AMOVE, pl.rally[0] + o[0], pl.rally[1] + o[1]); } }
        }
        this.ev.push({ e: 'dir', p, k, v });
        break;
      }
      case 'surrender': {                    // one soldier leaves; the war ends only when a side has nobody left to leave
        const se = s.seats[this.cur]; if (se && se.human) this.toBot(se, 0);
        if (!se || !s.seats.some(o => o.side === p && o.human)) this.finish(1 - p, 'surrender');
        break;
      }
      case 'drop': { const o = s.seats[c[1] | 0]; if (this.cur >= 0 && o && o.human) this.toBot(o, 1); break; }      // the host says this player's line is dead
      default: this.execHero(p, c, pl);
    }
  }

  // ---------------------------------------------------------------- one tick
  // cmds: [[side, command]] from the two staffs; seatCmds: [[seat, command]] from the soldiers.
  step(cmds, seatCmds) {
    const s = this.s; this.ev = [];
    if (s.phase === 'over') return this.ev;
    this.cur = -1; if (cmds) for (const pc of cmds) this.exec(pc[0], pc[1]);
    if (seatCmds) for (const pc of seatCmds) { const se = s.seats[pc[0]]; if (!se || !se.human) continue; this.cur = se.id; this.exec(se.side, pc[1]); }      // nothing counts from a seat its player has left
    this.cur = -1;
    if (s.phase === 'over') return this.ev;
    if (s.tick % 5 === 0) this.econ();
    this.politics();
    this.stepBuildings();
    if (s.tick % 5 === 0) this.stepFollow();
    if (s.tick % 10 === 3) this.stepBots();
    if (s.duel && s.tick % 10 === 7) this.stepDuel();
    if (s.phase === 'war') for (const pl of s.players) { const w = pl.wv; if (!w || w.left <= 0 || s.tick - s.warTick < w.at) continue; w.at += w.every; w.left--;      // reinforcements arrive
      const n = 3 + (pl.sup < pl.cap - 8 ? 2 : 0); let k = 0; for (let j = 0; j < n; j++) { const t = w.list[w.i++ % w.list.length]; if (pl.sup + U[t].sup > pl.cap) continue; const o = this.slot(j, n, 2.4), c = this.nearestWalkable(this.cellOf(pl.rally[0] + o[0], pl.rally[1] + o[1])); const u = this.addUnit(t, pl.id, (c % GW + 0.5) * CELL, (((c / GW) | 0) + 0.5) * CELL); pl.sup += U[t].sup; k++; this.ev.push({ e: 'spawn', id: u.id, p: pl.id, t }); }
      if (k) this.ev.push({ e: 'wave', p: pl.id, n: k, left: w.left }); }
    this.stepZones();
    this.stepUnits();
    this.stepShots();
    this.stepMissiles();
    this.cleanup();
    for (const p of s.players) { p.money += p.inc * DT; if (p.money < 0) p.money = 0; }
    for (const se of s.seats) {
      const h = se.hero ? this.um.get(se.hero) : null; if (!h) continue;
      if (h.in) { const t = this.um.get(h.in); if (t) { h.x = t.x; h.z = t.z; } else h.in = 0; }
      if (h.hp < h.mhp && s.tick - h.ht > HERO.regenAfter) { h.hp += HERO.regen; if (h.hp > h.mhp) h.hp = h.mhp; }
    }
    s.tick++;
    return this.ev;
  }

  econ() {
    const s = this.s, tax = [0, 0], biz = [0, 0], mh = [0, 0];
    for (const p of s.players) { p.pw = 0; p.pu = 0; p.pop = 0; p.jobs = 0; p.labs = 0; p.sup = 0; p.hpNow = 0; p.radar = 0; }
    for (const b of s.buildings) {
      if (B[b.t].prop) continue; const p = s.players[b.o]; p.hpNow += b.hp; mh[b.o] += b.mhp;
      if (b.prog < 1) continue;
      if (B[b.t].radar) p.radar++;                  // a working radar station: long sight for missiles, aircraft on the scope
      const pw = bstat(b, 'power'); if (pw > 0) p.pw += pw; else p.pu -= pw;
      p.pop += bstat(b, 'pop'); p.jobs += bstat(b, 'jobs'); tax[b.o] += bstat(b, 'tax'); biz[b.o] += bstat(b, 'income');
      if (b.t === 'lab') p.labs++;
      for (const it of b.q) p.sup += U[it.u].sup;
    }
    for (const u of s.units) s.players[u.o].sup += U[u.t].sup;
    for (const p of s.players) {
      p.pf = p.pu > p.pw ? p.pw / p.pu : 1;
      const sf = p.jobs > p.pop ? p.pop / p.jobs : 1;
      p.eff = p.pf * sf; if (p.eff < 0.3) p.eff = 0.3;
      let inc = tax[p.id] * (p.pf < 0.3 ? 0.3 : p.pf) + biz[p.id] * p.eff;
      inc *= p.hc; if (p.eco > s.tick) inc *= 1.15; if (p.tech.econ) inc *= 1.2;
      if (p.stip && s.phase === 'war') inc += p.stip * p.hc;            // an army in the field is supplied from home
      p.gross = inc; p.upk = p.field ? 0 : p.sup * RULES.upkeep;
      p.inc = inc - p.upk;
      p.cap = RULES.supBase + Math.floor(p.pop / RULES.popPerSup); if (p.capMin && p.cap < p.capMin) p.cap = p.capMin; if (p.cap > RULES.supMax) p.cap = RULES.supMax;
      if (mh[p.id] > p.hpPeak) p.hpPeak = mh[p.id];
    }
  }

  politics() {
    const s = this.s;
    if (s.phase === 'war') {
      if (s.hold && s.tick - s.warTick >= s.hold.t) { this.finish(s.hold.p, 'held'); return; }
      if (s.limit && s.tick - s.warTick >= s.limit.t) {          // a battle for a province: the attacker must have done clearly more harm than he took
        const a = s.players[s.limit.p], d = s.players[1 - s.limit.p]; this.finish(d.hpNow / (d.hpPeak || 1) < a.hpNow / (a.hpPeak || 1) * 0.8 ? s.limit.p : 1 - s.limit.p, 'time'); return; }
      if (s.duel && s.tick - s.warTick >= DUEL.time) { const a = s.duel.sc[0], b = s.duel.sc[1]; this.finish(a === b ? -2 : a > b ? 0 : 1, 'score'); return; }      // a duel that runs out of time goes to whoever scored more
      if (s.tick - s.warTick > RULES.armistice) {
        const a = s.players[0].hpNow / (s.players[0].hpPeak || 1), b = s.players[1].hpNow / (s.players[1].hpPeak || 1);
        this.finish(a === b ? -2 : a > b ? 0 : 1, 'armistice');
      }
      return;
    }
    if (s.warAt >= 0) {
      if (s.tick >= s.warAt) {
        s.phase = 'war'; s.warTick = s.tick; s.tension = 100; s.crisis = null;
        if (!s.warCause) s.warCause = 'The Collapse of the Talks';
        this.ev.push({ e: 'war', cause: s.warCause, by: s.ultBy });
      }
      return;
    }
    s.tension += (RULES.tensionRate + RULES.tensionRamp * (s.tick / 600)) * DT;
    if (s.tick >= RULES.maxPeace) s.tension = 100;
    const cr = s.crisis;
    if (cr) {
      if ((cr.ch[0] >= 0 && cr.ch[1] >= 0) || s.tick >= cr.end) {
        const def = CRISES[cr.i]; let dt = 0, hawk = false;
        for (let p = 0; p < 2; p++) {
          if (cr.ch[p] < 0) cr.ch[p] = 1;
          const o = def.opts[cr.ch[p]], pl = s.players[p];
          dt += o.t; if (cr.ch[p] === 2) hawk = true;
          if (o.m) { pl.money += o.m; if (pl.money < 0) pl.money = 0; }
          if (o.eco) pl.eco = s.tick + 900;
          if (o.rs && pl.res) pl.res.left -= o.rs * 10;
          if (o.troops) for (let i = 0; i < o.troops; i++) { const off = this.slot(i, 4, 2.4), c = this.nearestWalkable(this.cellOf(pl.rally[0] + off[0], pl.rally[1] + off[1])); const u = this.addUnit('rifle', p, (c % GW + 0.5) * CELL, (((c / GW) | 0) + 0.5) * CELL); this.ev.push({ e: 'spawn', id: u.id, p, t: 'rifle' }); }
        }
        s.tension += dt; if (s.tension < 0) s.tension = 0;
        if (hawk) s.warCause = def.title;
        this.ev.push({ e: 'crisisEnd', i: cr.i, ch: [cr.ch[0], cr.ch[1]], dt });
        s.crisis = null; s.crisisAt = s.tick + RULES.crisisGap;
      }
    } else if (s.tick >= s.crisisAt) {
      const i = s.crisisOrder[s.crisisN % s.crisisOrder.length]; s.crisisN++;
      s.crisis = { i, n: s.crisisN, end: s.tick + RULES.crisisTime, ch: [-1, -1] };
      this.ev.push({ e: 'crisis', i, n: s.crisisN });
    }
    if (s.tension >= 100) {
      s.tension = 100; s.warAt = s.tick + RULES.collapseDelay; s.crisis = null;
      this.ev.push({ e: 'collapse' });
    }
  }

  stepBuildings() {
    const s = this.s, war = s.phase === 'war';
    for (const p of s.players) {
      if (!p.res) continue;
      if (p.labs > 0) p.res.left -= p.eff * (p.labs > 1 ? 1.5 : 1);
      if (p.res.left <= 0) { const id = p.res.id; p.res = null; this.grant(p, id); }
    }
    for (const b of s.buildings) {
      const d = B[b.t], p = s.players[b.o];
      if (b.prog < 1) {
        const st = DT / d.time; b.prog += st; b.hp += b.mhp * 0.9 * st; if (b.hp > b.mhp) b.hp = b.mhp;
        if (b.prog >= 1) { b.prog = 1; this.ev.push({ e: 'built', id: b.id, p: b.o, t: b.t }); }
        continue;
      }
      if (b.upg > 0 && --b.upg === 0) {
        b.lvl++; const nm = Math.floor(bstat(b, 'hp') * (p.tech.fort ? 1.3 : 1) * (p.tf || 1)); b.hp += nm - b.mhp; b.mhp = nm;
        this.ev.push({ e: 'upgraded', id: b.id, p: b.o });
      }
      if (b.q.length) { const it = b.q[0]; it.left -= p.eff; if (it.left <= 0) { b.q.shift(); this.spawnFrom(b, it.u); } }
      if (b.ml > 0) { b.ml -= p.eff; if (b.ml <= 0) { b.ml = 0; b.armed = 1; b.at = s.tick; this.ev.push({ e: 'armed', id: b.id, p: b.o }); } }
      if (b.rl > 0) b.rl--;
      if (b.cd > 0) b.cd--;
      if (d.weapon && war) {
        const w = WEAPONS[d.weapon], bc = this.bcenter(b);
        if (b.cur) { const t = this.um.get(b.cur); if (!t || t.hp <= 0 || t.in || (t.x - bc[0]) * (t.x - bc[0]) + (t.z - bc[1]) * (t.z - bc[1]) > w.range * w.range || (t.t === 'hero' && !this.los(bc[0], bc[1], t.x, t.z))) b.cur = 0; }
        if (!b.cur && (s.tick + b.id) % 3 === 0) b.cur = this.acquire(b.o, bc[0], bc[1], w, false);
        if (b.cur && b.cd <= 0) { this.fire(b, 1, d.weapon, bc[0], bc[1], this.um.get(b.cur), 0); b.cd = p.pf < 0.99 ? w.cd * 2 : w.cd; }
      }
      if (b.hp < b.mhp && s.tick - b.hit > RULES.regenAfter && !s.duel) { b.hp += b.mhp * RULES.regenRate * DT; if (b.hp > b.mhp) b.hp = b.mhp; }
    }
  }
  grant(p, id) {
    p.tech[id] = 1;
    if (id === 'fort') for (const b of this.s.buildings) if (b.o === p.id) { b.hp *= 1.3; b.mhp = Math.floor(b.mhp * 1.3); if (b.hp > b.mhp) b.hp = b.mhp; }
    if (id === 'plating') for (const u of this.s.units) if (u.o === p.id && U[u.t].cls === 'veh') { u.hp *= 1.25; u.mhp = Math.floor(u.mhp * 1.25); if (u.hp > u.mhp) u.hp = u.mhp; }
    this.ev.push({ e: 'tech', p: p.id, id });
  }

  // Nearest worthwhile enemy within the weapon's reach. Returns an id; this.acqB says whether it is a building.
  acquire(o, x, z, w, bldOk) {
    const s = this.s, rr = w.radar && s.players[o].radar > 0 ? w.radar : w.range, r2 = rr * rr, m2 = w.min ? w.min * w.min : 0, smoke = !!(s.zones && s.zones.length) && !w.aoe; let best = 0, bs = 1e18; this.acqB = 0;
    const duel = !!s.duel;
    for (const u of s.units) {
      if (u.o === o || u.hp <= 0 || u.in) continue;
      if (duel && u.t !== 'hero' && !u.drv && !u.cpu) continue;            // an empty machine is no threat
      const dx = u.x - x, dz = u.z - z, d2 = dx * dx + dz * dz; if (d2 > r2 || d2 < m2) continue;
      if (U[u.t].stealth && d2 > (w.guided ? 81 : w.range * w.range * 0.2)) continue;      // stealth: a gunner must see it, a missile must be almost on top of it
      if (u.t === 'hero' && !this.los(x, z, u.x, u.z)) continue;
      if (smoke && d2 > 12 && this.smoked(u.x, u.z)) continue;          // nobody can pick out a target inside smoke except at arm's length
      const m = w.mult[U[u.t].cls]; if (!(m > 0)) continue;
      const sc = d2 / (m * m); if (sc < bs) { bs = sc; best = u.id; }
    }
    if (!bldOk || w.mult.bld <= 0) return best;
    let bb = 0, bbs = 1e18, armed = false;
    for (const b of s.buildings) {
      if (b.o === o || b.hp <= 0 || B[b.t].prop) continue;
      const d2 = this.bdist2(b, x, z); if (d2 > r2 || d2 < m2) continue;
      const a = !!B[b.t].weapon;
      if (a && !armed) { armed = true; bbs = 1e18; } else if (!a && armed) continue;
      if (d2 < bbs) { bbs = d2; bb = b.id; }
    }
    if (bb && (armed || !best)) { this.acqB = 1; return bb; }
    return best;
  }
  inReach(u, w, tg, tb) {
    let d2; if (tb) d2 = this.bdist2(tg, u.x, u.z); else { const dx = tg.x - u.x, dz = tg.z - u.z; d2 = dx * dx + dz * dz; }
    return d2 <= w.range * w.range && (!w.min || d2 >= w.min * w.min);
  }

  // A shooter (unit or building) fires weapon wk at a target. Bullets land now; everything else is a shot in flight.
  fire(src, sb, wk, x0, z0, tg, tb, px, pz) {
    const s = this.s, w = WEAPONS[wk], o = src.o;
    let tx, tz;
    if (px !== undefined) { tx = px; tz = pz; } else if (tb) { const c = this.bcenter(tg); tx = c[0]; tz = c[1]; } else { tx = tg.x; tz = tg.z; }
    if (w.scatter) { tx += (this.rnd() - 0.5) * 2 * w.scatter; tz += (this.rnd() - 0.5) * 2 * w.scatter; }
    const dx = tx - x0, dz = tz - z0, dist = Math.sqrt(dx * dx + dz * dz);
    let dmg = w.dmg; if (!sb && s.players[o].tech.ammo) dmg *= 1.2;
    let T = 0, miss = 0;
    if (w.speed > 0) { T = Math.ceil(dist / w.speed * 10); if (T < 1) T = 1; s.shots.push({ wk, o, tx, tz, tid: tg ? tg.id : 0, tb: tb ? 1 : 0, dmg, left: T });
      if (w.guided && tg && !tb && U[tg.t].cls === 'air' && !tg.drv && (tg.fln | 0) < FLARE.n && this.rnd() < 0.4) { tg.flr = s.tick + T + 3; tg.fln = (tg.fln | 0) + 1; this.ev.push({ e: 'flare', id: tg.id }); } }
    else if (w.aoe) this.splash(o, tx, tz, w, dmg, 0);
    else if (tg) { if (!tb && tg.t === 'hero' && this.rnd() >= HERO.dodge) miss = 1; else this.hurt(tg, tb, dmg * w.mult[tb ? 'bld' : U[tg.t].cls], o, src.bot ? src.q + 1 : 0); }
    if (!sb && dist > 0.01) { src.dx = dx / dist; src.dz = dz / dist; }
    src.f = s.tick;
    this.ev.push({ e: 'shot', k: w.proj, wk, sid: src.id, sb, o, x0, z0, x1: tx, z1: tz, T, tid: tg ? tg.id : 0, tb: tb ? 1 : 0, miss });
  }
  hurt(tg, tb, dmg, by, hero) {
    if (tg.hp <= 0) return;
    tg.hp -= dmg; if (!tb) { tg.ht = this.s.tick; tg.lb = by; tg.lh = hero | 0; }
    if (tb) { tg.hit = this.s.tick; const p = this.s.players[tg.o]; if (by !== tg.o && this.s.tick - p.la > 150) { p.la = this.s.tick; const c = this.bcenter(tg); this.ev.push({ e: 'attacked', p: tg.o, x: c[0], z: c[1] }); } }
    if (tg.hp <= 0) { tg.hp = 0; tg.kb = by; tg.kh = hero | 0; }
  }

  stepUnits() {
    const s = this.s, war = s.phase === 'war', units = s.units, duel = !!s.duel;
    let budget = 24;
    for (const u of units) {
      if (u.hp <= 0) continue;
      if (u.cd > 0) u.cd--;
      if ((u.t === 'hero' && !u.bot) || u.drv) continue;
      if (duel && !u.cpu) { if (U[u.t].cls === 'air') { const rec = s.tick - u.ht < 60 && u.lb >= 0 && u.lb !== u.o; if (rec) u.bail = 1; this.hurt(u, 0, 1e9, rec ? u.lb : u.o, rec ? u.lh : 0); } continue; }      // it waits for a player; an aircraft nobody is flying comes down
      const d = u.bot ? BOT : U[u.t], w = WEAPONS[d.weapon];
      if (d.mg && war) {                     // a tank's machine gun works on its own, on infantry and low aircraft, whatever the main gun is doing
        if (u.cd2 > 0) u.cd2--; else if ((s.tick + u.id) % 3 === 0) { const w2 = WEAPONS[d.mg], id = this.acquire(u.o, u.x, u.z, w2, false); if (id) { const hx = u.dx, hz = u.dz; u.cd2 = w2.cd; this.fire(u, 0, d.mg, u.x, u.z, this.um.get(id), 0); u.dx = hx; u.dz = hz; } }
      }
      if (d.cls === 'air') { this.stepAir(u, d, w, war); continue; } if (d.cls === 'ship') { this.stepShip(u, d, w, war); continue; }
      const here = this.cellOf(u.x, u.z);
      if (!this.walk(here)) { this.unstick(u, d); continue; }
      if (u.need && budget > 0 && u.k !== K_IDLE) {
        budget--; u.need = 0; u.path = this.findPath(here, this.cellOf(u.ox, u.oz)); u.pi = 0;
      }
      if (u.sal > 0) {                       // a rocket salvo in progress: one rocket every third tick
        if (--u.salt <= 0) { u.salt = 3; u.sal--; this.fire(u, 0, d.weapon, u.x, u.z, null, 0, u.sx, u.sz); }
        continue;
      }
      if (u.k === K_MOVE) { if (this.follow(u, d, here)) u.k = K_IDLE; continue; }
      if (!war) { if (u.k !== K_IDLE && this.follow(u, d, here)) u.k = K_IDLE; continue; }
      const scan = (s.tick + u.id) % 3 === 0;
      if (u.k === K_ATTACK) {
        const tg = u.tb ? this.bm.get(u.tid) : this.um.get(u.tid);
        if (!tg || tg.hp <= 0) { u.k = K_IDLE; u.cur = 0; u.path = null; continue; }
        if (this.inReach(u, w, tg, u.tb)) { u.cur = u.tid; u.curb = u.tb; if (u.cd <= 0) this.shoot(u, d, w, tg, u.tb); continue; }
        u.cur = 0;
        if (!u.tb && ++u.rp >= 15) { u.rp = 0; const dx = tg.x - u.ox, dz = tg.z - u.oz; if (dx * dx + dz * dz > 9) { u.ox = tg.x; u.oz = tg.z; u.need = 1; } }
        this.follow(u, d, here);
        continue;
      }
      // idle and attack-move both fight whatever comes into reach
      if (u.cur) {
        const tg = u.curb ? this.bm.get(u.cur) : this.um.get(u.cur);
        if (!tg || tg.hp <= 0 || !this.inReach(u, w, tg, u.curb) || (!u.curb && (tg.in || (tg.t === 'hero' && !this.los(u.x, u.z, tg.x, tg.z))))) u.cur = 0;
        else { if (u.cd <= 0) this.shoot(u, d, w, tg, u.curb); continue; }
      }
      if (scan) {
        const id = this.acquire(u.o, u.x, u.z, w, true);
        if (id) { u.cur = id; u.curb = this.acqB; continue; }
        if (u.k === K_IDLE) {                // guard: step toward a threat that is close but out of reach
          const g = this.threatNear(u, w.range + 7);
          if (g) this.setMove(u, K_AMOVE, g.x, g.z);
        }
      }
      if (u.k === K_AMOVE && this.follow(u, d, here)) u.k = K_IDLE;
    }
    // soft separation so units do not stack; slide past each other on the right
    const n = units.length;
    for (let i = 0; i < n; i++) {
      const a = units[i]; if (a.hp <= 0 || a.in || U[a.t].cls === 'air' || U[a.t].cls === 'ship') continue; const ra = U[a.t].r;
      for (let j = i + 1; j < n; j++) {
        const b = units[j]; if (b.hp <= 0 || b.in || U[b.t].cls === 'air' || U[b.t].cls === 'ship') continue;
        let dx = b.x - a.x, dz = b.z - a.z; const rr = ra + U[b.t].r;
        if (dx > rr || dx < -rr || dz > rr || dz < -rr) continue;
        let d2 = dx * dx + dz * dz; if (d2 >= rr * rr) continue;
        let d = Math.sqrt(d2); if (d < 0.001) { dx = ((a.id + b.id) & 1) ? 1 : -1; dz = 0.37; d = 1.066; }
        let push = (rr - d) * 0.5; if (push > 0.07) push = 0.07; const nx = dx / d, nz = dz / d, px = nx * push - nz * push * 0.6, pz = nz * push + nx * push * 0.6;
        this.nudge(b, px, pz); this.nudge(a, -px, -pz);
      }
    }
  }
  nudge(u, px, pz) { const nx = u.x + px, nz = u.z + pz; if (this.walk(this.cellOf(nx, nz))) { u.x = nx; u.z = nz; } }
  unstick(u, d) {
    const c = this.nearestWalkable(this.cellOf(u.x, u.z)), tx = (c % GW + 0.5) * CELL, tz = (((c / GW) | 0) + 0.5) * CELL;
    const dx = tx - u.x, dz = tz - u.z, dist = Math.sqrt(dx * dx + dz * dz), sp = 4 * DT;
    if (dist <= sp) { u.x = tx; u.z = tz; } else { u.x += dx / dist * sp; u.z += dz / dist * sp; }
    if (u.k !== K_IDLE) u.need = 1;
  }
  threatNear(u, r) {
    const r2 = r * r; let best = null, bd = r2;
    for (const e of this.s.units) { if (e.o === u.o || e.hp <= 0 || e.in) continue; const dx = e.x - u.x, dz = e.z - u.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = e; } }
    return best;
  }
  shoot(u, d, w, tg, tb) {
    u.cd = w.cd;
    if (w.burst) { const c = tb ? this.bcenter(tg) : [tg.x, tg.z]; u.sal = w.burst; u.salt = 1; u.sx = c[0]; u.sz = c[1]; const dx = c[0] - u.x, dz = c[1] - u.z, dist = Math.sqrt(dx * dx + dz * dz); if (dist > 0.01) { u.dx = dx / dist; u.dz = dz / dist; } u.f = this.s.tick; return; }
    this.fire(u, 0, d.weapon, u.x, u.z, tg, tb);
  }
  // Walk along the path. Returns true on arrival.
  follow(u, d, here) {
    if (u.need) return false;
    const path = u.path; let tx, tz, fin;
    if (path && u.pi < path.length) {
      const c = path[u.pi];
      if (!this.walk(c)) { u.need = 1; u.path = null; return false; }
      fin = u.pi === path.length - 1 && this.cellOf(u.ox, u.oz) === c;
      if (fin) { tx = u.ox; tz = u.oz; } else { tx = (c % GW + 0.5) * CELL; tz = (((c / GW) | 0) + 0.5) * CELL; }
    } else {
      if (this.cellOf(u.ox, u.oz) !== here) return true;      // as close as the ground allows
      tx = u.ox; tz = u.oz; fin = true;
    }
    const dx = tx - u.x, dz = tz - u.z, dist = Math.sqrt(dx * dx + dz * dz);
    const sp = d.speed * DT * (this.roadG[here] ? 1.25 : 1);
    if (dist <= sp) { u.x = tx; u.z = tz; if (fin) { u.rp = 0; return true; } u.pi++; return false; }
    if (fin) { if (dist < 0.4 + u.rp * 0.03) { u.rp = 0; return true; } u.rp++; }          // a crowded spot counts as reached after a moment of trying
    else if (dist < CELL * 0.45 && u.pi < path.length - 1) u.pi++;                         // cut corners instead of queueing for the exact centre
    u.x += dx / dist * sp; u.z += dz / dist * sp; u.dx = dx / dist; u.dz = dz / dist;
    return false;
  }

  stepShots() {
    const s = this.s; let live = 0;
    for (const sh of s.shots) {
      if (--sh.left > 0) { s.shots[live++] = sh; continue; }
      const w = WEAPONS[sh.wk];
      if (w.aoe) {
        this.splash(sh.o, sh.tx, sh.tz, w, sh.dmg, sh.h | 0);
        this.ev.push({ e: 'boom', x: sh.tx, z: sh.tz, r: w.aoe, k: sh.wk, o: sh.o });
      } else {
        const tg = sh.tb ? this.bm.get(sh.tid) : this.um.get(sh.tid), fooled = !!w.guided && !sh.tb && !!tg && tg.flr > s.tick && this.rnd() < 0.8;      // flares pull four missiles in five away
        if (tg && tg.hp > 0 && !fooled && !(!sh.tb && (tg.in || (tg.t === 'hero' && this.rnd() >= 0.5)))) { this.hurt(tg, sh.tb, sh.dmg * w.mult[sh.tb ? 'bld' : U[tg.t].cls], sh.o); const c = sh.tb ? null : tg; this.ev.push({ e: 'hit', x: c ? c.x : sh.tx, z: c ? c.z : sh.tz, k: sh.wk, tb: sh.tb }); }
        else this.ev.push({ e: 'hit', x: sh.tx, z: sh.tz, k: sh.wk, tb: 0 });
      }
    }
    s.shots.length = live;
  }

  stepMissiles() {
    const s = this.s; let live = 0;
    for (const m of s.missiles) {
      m.left--;
      if (m.left === ICBM.reentry) {
        let shot = false;
        for (const b of s.buildings) {
          if (b.o === m.o || b.t !== 'shield' || b.prog < 1 || b.rl > 0 || b.hp <= 0) continue;
          const c = this.bcenter(b), dx = c[0] - m.tx, dz = c[1] - m.tz; if (dx * dx + dz * dz > ICBM.shieldRange * ICBM.shieldRange) continue;
          b.rl = ICBM.shieldReload; const ok = this.rnd() < ICBM.shieldChance;
          this.ev.push({ e: 'intercept', id: m.id, bid: b.id, bx: c[0], bz: c[1], tx: m.tx, tz: m.tz, ok });
          if (ok) { shot = true; break; }
        }
        if (shot) continue;
        this.ev.push({ e: 'reentry', id: m.id, tx: m.tx, tz: m.tz });
      }
      if (m.left > 0) { s.missiles[live++] = m; continue; }
      const span = ICBM.bOuter - ICBM.bInner;
      for (const b of s.buildings) {
        if (b.hp <= 0) continue; const d = Math.sqrt(this.bdist2(b, m.tx, m.tz)); if (d >= ICBM.bOuter) continue;
        this.hurt(b, 1, d <= ICBM.bInner ? ICBM.bFull : ICBM.bFull + (ICBM.bEdge - ICBM.bFull) * (d - ICBM.bInner) / span, m.o);
      }
      for (const u of s.units) {
        if (u.hp <= 0 || u.in) continue; const dx = u.x - m.tx, dz = u.z - m.tz, d = Math.sqrt(dx * dx + dz * dz); if (d >= ICBM.uOuter) continue;
        this.hurt(u, 0, d <= ICBM.uInner ? ICBM.uFull : ICBM.uFull * (1 - (d - ICBM.uInner) / (ICBM.uOuter - ICBM.uInner)), m.o);
      }
      this.ev.push({ e: 'nuke', id: m.id, x: m.tx, z: m.tz, p: m.o });
    }
    s.missiles.length = live;
  }

  cleanup() {
    const s = this.s; let live = 0;
    for (const se of s.seats) {             // a tank that dies throws its driver out, hurt
      const h = se.hero ? this.um.get(se.hero) : null; if (!h || !h.in) continue;
      const t = this.um.get(h.in); if (t && t.hp > 0) continue;
      const remote = !!t && !!CREW[t.t] && !!CREW[t.t].remote;
      h.in = 0; if (remote) { const at = this.ground(se.side); h.x = at[0]; h.z = at[1]; } else if (t) { h.x = t.x - t.dz * 1.2; h.z = t.z + t.dx * 1.2; this.hurt(h, 0, 55, t.kb, t.kh); }
      this.ev.push({ e: 'exit', p: se.side, q: se.id, x: h.x, z: h.z, boom: 1, remote: remote ? 1 : 0 });
    }
    for (const u of s.units) {
      if (u.hp > 0) { s.units[live++] = u; continue; }
      this.um.delete(u.id); const pl = s.players[u.o], foe = u.kb >= 0 && u.kb !== u.o;
      if (u.t === 'hero') { const se = s.seats[u.q]; if (se && se.hero === u.id) { se.hero = 0; se.hdead = s.tick; se.hd++; } } else pl.st.lost++;
      if (foe) { s.players[u.kb].st.kills++; const k = s.seats[(u.kh | 0) - 1]; if (k) k.hk++; }
      if (s.duel) {                          // a point for the other player or the machine he was in; an empty one is only denied for a while
        const D = s.duel; if (foe && (u.t === 'hero' || u.drv || u.cpu || u.bail)) D.sc[u.kb]++;      // jumping out of an aircraft that was just hit does not save the point
        if (u.t !== 'hero') D.re.push([u.t, u.o, s.tick + DUEL.restock, u.hx || 0, u.hz || 0]);
        if (u.cpu && D.cur[u.o] === u.id) { D.cur[u.o] = 0; D.next[u.o] = s.tick + DUEL.cpuWait; }
      }
      this.ev.push({ e: 'udead', id: u.id, t: u.t, o: u.o, q: u.t === 'hero' ? u.q | 0 : -1, x: u.x, z: u.z, kb: u.kb, kh: u.kh | 0 });
    }
    s.units.length = live; live = 0;
    let removed = false;
    for (const b of s.buildings) {
      if (b.hp > 0) { s.buildings[live++] = b; continue; }
      removed = true; this.bm.delete(b.id); this.mark(b, 0); const p = s.players[b.o]; if (!B[b.t].prop) p.nb--;
      if (!b.sold) { p.st.blost++; if (b.kb >= 0 && b.kb !== b.o) { s.players[b.kb].st.razed++; const k = s.seats[(b.kh | 0) - 1]; if (k) k.hb++; } }
      for (const it of b.q) p.sup -= U[it.u].sup;
      if (b.t === 'hall' || B[b.t].hq) { p.hall = 0; for (const o of s.buildings) if (o !== b && o.o === b.o && o.hp > 0 && (o.t === 'hall' || B[o.t].hq)) p.hall = 1; }
      const d = B[b.t];
      this.ev.push({ e: 'bdead', id: b.id, t: b.t, o: b.o, cx: b.cx, cz: b.cz, w: d.w, h: d.h, lvl: b.lvl, sold: b.sold ? 1 : 0, kb: b.kb, kh: b.kh | 0 });
    }
    s.buildings.length = live;
    if (removed) {
      this.econ();
      if (s.duel) { const a = !s.players[0].hall, b = !s.players[1].hall; if (a || b) this.finish(a && b ? -2 : a ? 1 : 0, 'hq'); return; }      // a duel is over when a headquarters is
      const a = s.players[0].nb <= 0, b = s.players[1].nb <= 0;
      if (a || b) this.finish(a && b ? -2 : a ? 1 : 0, 'destroyed');
    }
  }
  finish(winner, reason) {
    const s = this.s; if (s.phase === 'over') return;
    s.phase = 'over'; s.winner = winner; s.endReason = reason;
    this.ev.push({ e: 'over', winner, reason });
  }
}
