// game/ai.js — the computer opponent. It plays through the same commands a person does and sees the same state.
// level: 0 cautious, 1 standard, 2 ruthless.

import { CELL, GW, GH, B, U, TECH, ICBM, RULES, HERO } from './data.js';
import { K_IDLE, laneRow } from './sim.js';

const TECH_PLAN = ['at', 'armor', 'econ', 'fort', 'ballistics', 'ammo', 'plating', 'air', 'radar', 'modern', 'jets', 'precision', 'stealth', 'rocketry', 'nuclear'];
// what the staff trains more of: balanced, infantry, armour, guns
const MIXES = [
  { rifle: 4, bazooka: 3, tank: 4, arty: 1.5, rocket: 1.2, flame: 1, mortar: 1, atgun: 1, heavy: 1, howitzer: 0.6, fighter: 1, bomber: 0.9, destroyer: 1.5, cruiser: 0.6, attack: 0.8, hbomber: 0.35, jet: 0.9, heli: 0.7, mbt: 2.2, strike: 0.6, sfighter: 0.4, sbomber: 0.2, drone: 0.5 },
  { rifle: 8, bazooka: 5, tank: 2, arty: 1, rocket: 0.6, flame: 2.5, mortar: 2.5, atgun: 1, heavy: 0.4, howitzer: 0.4, fighter: 0.8, bomber: 0.5, destroyer: 1, cruiser: 0.4, attack: 0.6, hbomber: 0.2, jet: 0.6, heli: 1, mbt: 1, strike: 0.4, sfighter: 0.3, sbomber: 0.15, drone: 0.6 },
  { rifle: 2.5, bazooka: 2, tank: 8, arty: 1.5, rocket: 1.5, flame: 0.5, mortar: 0.5, atgun: 1, heavy: 3.5, howitzer: 0.5, fighter: 1.2, bomber: 0.8, destroyer: 1, cruiser: 0.4, attack: 1.2, hbomber: 0.2, jet: 0.9, heli: 0.8, mbt: 5, strike: 0.7, sfighter: 0.4, sbomber: 0.15, drone: 0.4 },
  { rifle: 3, bazooka: 2, tank: 3, arty: 5, rocket: 4, flame: 0.6, mortar: 2.5, atgun: 2.5, heavy: 0.8, howitzer: 3, fighter: 0.8, bomber: 1.5, destroyer: 1.2, cruiser: 1, attack: 0.8, hbomber: 0.8, jet: 0.6, heli: 0.6, mbt: 1.2, strike: 0.6, sfighter: 0.3, sbomber: 0.5, drone: 0.5 },
  { rifle: 2, bazooka: 0.5, tank: 0.5, arty: 1, rocket: 0.5, flame: 0.2, mortar: 0.5, atgun: 0.6, heavy: 0.2, howitzer: 1.2, fighter: 3, bomber: 3, destroyer: 5, cruiser: 2.5, attack: 1.5, hbomber: 1, jet: 2.2, heli: 1.5, mbt: 0.4, strike: 1.6, sfighter: 1.2, sbomber: 0.7, drone: 1 },      // a fleet and an air force
];

export class AI {
  constructor(sim, p, level = 1) {
    this.sim = sim; this.p = p; this.level = level; this.out = [];
    if (!sim.s.aim) sim.s.aim = [];
    if (!sim.s.aim[p]) sim.s.aim[p] = { r: (0x9e3779b9 ^ (p * 7919) ^ sim.s.rng) | 0, stage: 0, squad: {}, wave: 0, lastWave: 0, crisisAt: -1, reserve: 0, lane: -1, stance: 0, mix: sim.s.players[p].mix | 0 };
    this.mx = (x) => p === 0 ? x : GW - 1 - x; this.mz = (z) => p === 0 ? z : GH - 1 - z;   // plan in west coordinates, mirror for east
    const road = [];
    const cross = (x) => { const a = []; for (let z = 28; z >= 20; z--) a.push([x, z]); for (let z = 30; z <= 38; z++) a.push([x, z]); return a; };
    const row = (z, x0, x1) => { const a = []; for (let x = x0; x <= x1; x++) a.push([x, z]); return a; };
    road.push(cross(17));
    road.push(row(29, 23, 30).concat(cross(25)));
    road.push(row(29, 31, 38).concat(cross(33)));
    road.push(row(21, 18, 24).concat(row(21, 26, 32), row(37, 18, 24), row(37, 26, 32)));
    const back = (z) => { const a = []; for (let x = 16; x >= 5; x--) a.push([x, z]); return a; };
    road.push(back(21).concat(back(37)));
    road.push(row(29, 39, 40).concat([[40, 28], [40, 27], [40, 26], [40, 25], [40, 24], [40, 23], [40, 30], [40, 31], [40, 32], [40, 33], [40, 34], [40, 35]]));
    const ext = (x, z0, z1) => { const a = []; const st = z1 > z0 ? 1 : -1; for (let z = z0; z !== z1 + st; z += st) a.push([x, z]); return a; };
    road.push(ext(17, 19, 15).concat(row(15, 18, 32), ext(17, 39, 43), row(43, 18, 32)));
    this.roadPlan = road.map(st => st.map(c => this.mz(c[1]) * GW + this.mx(c[0])));
    this.reserved = new Set(); for (const st of this.roadPlan) for (const c of st) this.reserved.add(c);
    this.stageAt = [0, 6, 13, 21, 28, 38, 50];
    // strategic sites kept clear for late-game buildings (west coordinates, top-left cell)
    this.sites = { silo: [[6, 38], [6, 18]], shield: [[13, 25], [20, 33]] };
    this.keep = new Set();
    for (const k in this.sites) for (const st of this.sites[k]) { const d = B[k]; for (let z = 0; z < d.h; z++) for (let x = 0; x < d.w; x++) this.keep.add(this.cellW(st[0] + x, st[1] + z, d)); }
  }
  cellW(x, z) { return this.mz(z) * GW + this.mx(x); }
  // top-left cell of a w*h footprint whose west-side top-left is (x, z)
  site(k, i) { const st = this.sites[k][i], d = B[k]; return this.p === 0 ? [st[0], st[1]] : [GW - 1 - st[0] - (d.w - 1), GH - 1 - st[1] - (d.h - 1)]; }
  get m() { return this.sim.s.aim[this.p]; }
  rnd() { const m = this.m; let t = (m.r = (m.r + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  cmd(c) { this.out.push(c); }

  think() {
    const sim = this.sim, s = sim.s, p = this.p, me = s.players[p]; this.out = [];
    if (s.phase === 'over' || me.nb <= 0) return this.out;
    const t = s.tick;
    if (s.crisis && s.crisis.ch[p] < 0) {
      if (this.m.crisisAt < 0) this.m.crisisAt = t + 30 + Math.floor(this.rnd() * 60);
      if (t >= this.m.crisisAt) { this.cmd(['crisis', this.pickCrisis()]); this.m.crisisAt = -1; }
    } else this.m.crisisAt = -1;
    if (t % 10 === (p * 5) % 10 && !(me.human && this.m.eco === 0)) { this.city(); this.army(); }      // a player may run the city and the factories themselves
    if (t % 20 === (p * 10 + 3) % 20) this.command();
    return this.out;
  }

  pickCrisis() {
    const s = this.sim.s, mine = this.strength(this.p), theirs = this.strength(1 - this.p), r = this.rnd();
    if (this.level === 0) return r < 0.6 ? 0 : r < 0.92 ? 1 : 2;
    if (this.level === 1) return (mine > theirs * 1.2 && s.tick > 1800) ? (r < 0.5 ? 2 : 1) : (r < 0.35 ? 0 : r < 0.85 ? 1 : 2);
    return mine >= theirs && s.tick > 900 ? (r < 0.75 ? 2 : 1) : (r < 0.25 ? 0 : r < 0.6 ? 1 : 2);
  }
  strength(p) { let v = 0; for (const u of this.sim.s.units) if (u.o === p) v += U[u.t].cost * (u.hp / u.mhp); return v; }
  count(t, done) { let n = 0; for (const b of this.sim.s.buildings) if (b.o === this.p && b.t === t && (!done || b.prog >= 1)) n++; return n; }

  // Find a legal site near an anchor (west coordinates), spiralling outward, never on the planned street grid.
  spot(type, ax, az, maxR = 24) {
    const sim = this.sim, d = B[type], cx0 = this.mx(ax), cz0 = this.mz(az);
    for (let r = 0; r <= maxR; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
      const cx = cx0 + dx, cz = cz0 + dz; let bad = false;
      for (let z = cz; z < cz + d.h && !bad; z++) for (let x = cx; x < cx + d.w; x++) if (this.reserved.has(z * GW + x) || this.keep.has(z * GW + x)) { bad = true; break; }
      if (!bad && sim.canPlace(this.p, type, cx, cz) === '') return [cx, cz];
    }
    return null;
  }
  build(type, ax, az, vital) {
    const me = this.sim.s.players[this.p], d = B[type];
    if (me.money < d.cost + (vital ? 0 : this.m.reserve) || (d.req && !me.tech[d.req])) return false;
    let at = null;
    if (this.sites[type]) for (let i = 0; i < this.sites[type].length && !at; i++) { const c = this.site(type, i); if (this.sim.canPlace(this.p, type, c[0], c[1]) === '') at = c; }
    if (!at) at = this.spot(type, ax, az); if (!at) return false;
    this.cmd(['build', type, at[0], at[1]]); return true;
  }

  city() {
    const sim = this.sim, s = sim.s, p = this.p, me = s.players[p], t = s.tick, L = this.level, war = s.phase === 'war';
    if (!me.hall || me.field) return;      // an army in the field builds no city
    // streets
    if (this.m.stage < this.roadPlan.length && me.nb >= this.stageAt[this.m.stage]) {
      const cells = this.roadPlan[this.m.stage].filter(c => !sim.roadG[c]);
      if (me.money >= cells.length * RULES.roadCost + 60) { if (cells.length) this.cmd(['road', cells]); this.m.stage++; return; }
      if (this.m.stage === 0) return;
    }
    // research comes first: when the next project is not affordable yet, hold money back for it
    this.m.reserve = 0;
    if (me.labs > 0 && !me.res) for (const id of TECH_PLAN) {
      if (me.tech[id] || me.ban[id]) continue; const d = TECH[id];
      if (d.req && !me.tech[d.req]) continue;
      if (id === 'nuclear' && L === 0) break;
      if (me.money >= d.cost) this.cmd(['research', id]); else if (me.inc > 6) this.m.reserve = d.cost;
      break;
    }
    for (const b of s.buildings) if (b.o === p && b.t === 'silo' && b.prog >= 1 && !b.armed && b.ml <= 0) { if (me.money >= ICBM.cost) this.cmd(['missile', b.id]); else if (me.inc > 20) this.m.reserve = Math.max(this.m.reserve, ICBM.cost); break; }
    const n = (ty) => this.count(ty), pending = s.buildings.filter(b => b.o === p && b.prog < 1);
    const pend = (ty) => pending.some(b => b.t === ty);
    const mins = t / 600;
    // needs, most urgent first; one construction order per second
    if (me.pu + 5 > me.pw && !pend('plant')) {
      const up = s.buildings.find(b => b.o === p && b.t === 'plant' && b.prog >= 1 && b.upg === 0 && b.lvl < 2);
      if (up && n('plant') >= 2 && me.money >= B.plant.levels[up.lvl + 1].cost) { this.cmd(['upg', up.id]); return; }
      if (this.build('plant', 8, 20, true)) return; else if (me.money < B.plant.cost) return;
    }
    if ((me.jobs + 2 > me.pop || (me.sup >= me.cap - 3 && me.cap < RULES.supMax && n('barracks') > 0)) && pending.filter(b => b.t === 'house').length < 2) { if (this.build('house', 17, 25, true)) return; if (me.money < B.house.cost) return; }
    if (n('barracks') < 1 && (me.nb >= 5 || t > 500)) { if (this.build('barracks', 30, 29, true)) return; if (t > 700) return; }
    if (n('lab') < 1 && me.nb >= 8) { if (this.build('lab', 14, 33, true)) return; if (t > 1100) return; }
    if (me.tech.air && !me.ban.air && n('airfield') < 1 && n('warfactory') > 0 && mins > 6) { if (this.build('airfield', 28, 42)) return; }
    if (me.tech.radar && !me.ban.radar && n('radar') < 1 && n('airfield') > 0) { if (this.build('radar', 24, 36)) return; }      // one radar station, once there is an air force to feed
    if (me.tech.armor && n('warfactory') < 1) { if (this.build('warfactory', 33, 25, true)) return; return; }
    if (me.tech.nuclear && L > 0 && n('silo') < (L > 1 ? 2 : 1)) { if (this.build('silo', 7, 37, true)) return; if (me.money < B.silo.cost && me.inc > 25) return; }
    const foe = s.players[1 - p], foeSilo = s.buildings.some(b => b.o !== p && b.t === 'silo');
    if (me.tech.rocketry && n('shield') < ((foeSilo || foe.st.nukes > 0) ? 2 : (L > 0 && mins > 9 ? 1 : 0))) { if (this.build('shield', n('shield') ? 22 : 12, n('shield') ? 30 : 25)) return; }
    const wantT = Math.min(L === 0 ? 2 : L === 1 ? 6 : 9, Math.floor(mins / 1.4)), haveT = n('turret') + n('cannon') + n('battery') + n('flak') + n('sam');
    if (haveT < wantT) {
      const lanes = [29, 10, 49, 29, 20, 39, 10, 49, 29], z = lanes[haveT % lanes.length], ty = (me.tech.jets && haveT % 6 === 4) ? 'sam' : (me.tech.air && haveT % 5 === 2) ? 'flak' : (me.tech.ballistics && !me.ban.battery && haveT % 4 === 3) ? 'battery' : (me.tech.at && haveT % 2 === 1) ? 'cannon' : 'turret';
      if (this.build(ty, 41 - (haveT % 3), z)) return;
    }
    if (n('market') < Math.min(10, 2 + Math.floor(mins * 1.2))) { if (this.build('market', 20, 31, me.inc < 70)) return; }
    if (n('factory') < Math.min(4, Math.floor(mins / 2))) { if (this.build('factory', 26, 36, me.inc < 70)) return; }
    if (n('barracks') < 2 && mins > 4.5 && me.inc > 30) { if (this.build('barracks', 31, 33)) return; }
    if (n('lab') < 2 && mins > 5 && me.inc > 35 && L > 0) { if (this.build('lab', 13, 24)) return; }
    if (n('warfactory') < 2 && me.tech.armor && mins > 8 && me.inc > 45) { if (this.build('warfactory', 34, 33)) return; }
    if (me.money > 700 && mins > 3) {
      const c = s.buildings.filter(b => b.o === p && b.prog >= 1 && b.upg === 0 && B[b.t].levels && b.lvl < 2 && b.t !== 'plant');
      if (c.length) { const b = c[Math.floor(this.rnd() * c.length)]; if (me.money >= B[b.t].levels[b.lvl + 1].cost + 200 + this.m.reserve) this.cmd(['upg', b.id]); }
    }
  }

  army() {
    const s = this.sim.s, p = this.p, me = s.players[p], war = s.phase === 'war', L = this.level;
    const peaceCap = [8, 16, 44][L] + Math.floor(s.tension / 12);
    if (!war && me.sup >= peaceCap) return;
    const behind = war && this.strength(p) < this.strength(1 - p) * 1.15 + 400;     // never save for science while outgunned
    if (me.money < (war ? 60 : 320) + (behind ? 0 : this.m.reserve * (war ? 0.6 : 1))) return;
    const have = {}; let total = 0; for (const k in U) have[k] = 0;
    for (const u of s.units) if (u.o === p) { have[u.t]++; total++; }
    for (const b of s.buildings) if (b.o === p) for (const it of b.q) { have[it.u]++; total++; }
    const room = {}; for (const b of s.buildings) if (b.o === p && b.prog >= 1 && b.q.length < 2) room[b.t] = true;
    let best = null, bs = 1e9;
    for (const k in U) {
      const d = U[k]; if ((d.req && !me.tech[d.req]) || !room[d.from] || me.money < d.cost || me.sup + d.sup > me.cap) continue;
      const wt = (MIXES[this.m.mix] || MIXES[0])[k]; if (!wt) continue; const sc = (have[k] + 0.5) / wt; if (sc < bs) { bs = sc; best = k; }
    }
    if (best) this.cmd(['train', best]);
  }

  command() {
    const sim = this.sim, s = sim.s, p = this.p, me = s.players[p], L = this.level, t = s.tick;
    if (s.phase === 'peace') {
      if (s.warAt < 0 && s.tension >= RULES.ultimatumAt && L > 0) {
        const mine = this.strength(p), theirs = this.strength(1 - p);
        if (mine > 900 && mine > theirs * (L > 1 ? 1.25 : 1.6) && s.tension >= (L > 1 ? 45 : 65)) this.cmd(['ultimatum']);
      }
      return;
    }
    if (s.phase !== 'war') return;
    const mid = GW * CELL / 2, mine = [], home = [], sq = this.m.squad;
    for (const u of s.units) if (u.o === p && u.t !== 'hero' && !u.drv && !(u.pc > t) && U[u.t].cls !== 'air') mine.push(u);      // squads a player is commanding are left alone
    // threats on my side of the river
    let threat = null, td = 1e9; const hall = s.buildings.find(b => b.o === p && b.t === 'hall') || s.buildings.find(b => b.o === p);
    const hc = hall ? sim.bcenter(hall) : [mid, 60];
    for (const e of s.units) { if (e.o === p) continue; if (p === 0 ? e.x > mid - 6 : e.x < mid + 6) continue; const d = (e.x - hc[0]) * (e.x - hc[0]) + (e.z - hc[1]) * (e.z - hc[1]); if (d < td) { td = d; threat = e; } }
    for (const u of mine) if (p === 0 ? u.x < mid : u.x > mid) home.push(u);
    if (threat && home.length) {
      const ids = home.filter(u => !sq[u.id] && !u.cur).map(u => u.id);
      if (ids.length) this.cmd(['order', 'a', ids, threat.x, threat.z]);
    }
    // waves: troops gather at home until there are enough, then go together; reinforcements wait for the next wave
    const waiting = []; let sup = 0;
    for (const u of mine) if (!sq[u.id]) { waiting.push(u); sup += U[u.t].sup; }
    const need = Math.min(60, [9, 12, 14][L] + this.m.wave * [4, 6, 8][L]);
    const st = this.m.stance;
    if (st !== 1 && (st === 2 || !threat) && (st === 2 || sup >= need || me.sup >= me.cap - 6 || (sup >= 6 && t - this.m.lastWave > 1500))) { for (const u of waiting) sq[u.id] = 1; this.m.wave++; this.m.lastWave = t; }
    let idle = mine.filter(u => sq[u.id] && u.k === K_IDLE && !u.cur);
    if (idle.length && this.m.lane >= 0) {          // ordered route: first to the far end of that crossing, then on to the enemy
      const sx = (p === 0 ? GW / 2 + 5.5 : GW / 2 - 5.5) * CELL, sz = (laneRow(this.m.lane) + 0.5) * CELL, far = idle.filter(u => p === 0 ? u.x < sx - 6 : u.x > sx + 6);
      if (far.length) { this.cmd(['order', 'a', far.map(u => u.id), sx, sz]); idle = idle.filter(u => far.indexOf(u) < 0); }
    }
    if (idle.length) {
      let ax = 0, az = 0; for (const u of idle) { ax += u.x; az += u.z; } ax /= idle.length; az /= idle.length;
      let tb = null, bd = 1e18;
      for (const b of s.buildings) { if (b.o === p || B[b.t].prop) continue; const d = sim.bdist2(b, ax, az); if (d < bd) { bd = d; tb = b; } }
      if (tb) { const c = sim.bcenter(tb); this.cmd(['order', 'a', idle.map(u => u.id), c[0], c[1]]); }
    }
    if (t % 600 < 20) { const live = {}; for (const u of mine) if (sq[u.id]) live[u.id] = 1; this.m.squad = live; }
    // strategic missiles: hit the densest, least defended district
    for (const b of s.buildings) {
      if (b.o !== p || b.t !== 'silo' || !b.armed) continue;
      if (me.human && t - (b.at || 0) < HERO.holdNuke) continue;        // the player gets first call on where it lands
      let best = null, bv = 0;
      for (const c of s.buildings) {
        if (c.o === p) continue; const cc = sim.bcenter(c); let v = 0;
        for (const o of s.buildings) { const d2 = sim.bdist2(o, cc[0], cc[1]); if (d2 > 16 * 16) continue; v += (o.o === p ? -3 : 1) * (o.spent + 300 + (o.t === 'hall' ? 1500 : 0) + (o.t === 'silo' ? 1200 : 0)); }
        for (const o of s.buildings) if (o.o !== p && o.t === 'shield' && o.prog >= 1 && o.rl <= 0) { const sc = sim.bcenter(o), dx = sc[0] - cc[0], dz = sc[1] - cc[1]; if (dx * dx + dz * dz < ICBM.shieldRange * ICBM.shieldRange) v *= 0.45; }
        if (v > bv) { bv = v; best = cc; }
      }
      if (best) this.cmd(['launch', b.id, best[0], best[1]]);
    }
  }
}
