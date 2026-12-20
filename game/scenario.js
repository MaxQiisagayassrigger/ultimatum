// game/scenario.js — battles that do not start from two cities: a beach landing, trench lines, a tank battle, a hill fortress, a ruined town, a river crossing.
// A scenario replaces the City Hall of a side with field works and troops already in place. Everything is placed in the west's coordinates
// and mirrored for the east, and uses only the simulation's own random numbers, so both players get the same battlefield.

import { CELL, GW, GH, B, U, MAPS, RULES, DUEL } from './data.js';
import { T_GRASS, T_BANK, K_IDLE } from './sim.js';

function fits(sim, t, cx, cz) {
  const d = B[t];
  for (let z = cz; z < cz + d.h; z++) for (let x = cx; x < cx + d.w; x++) { if (x < 2 || z < 2 || x >= GW - 2 || z >= GH - 2) return false; const c = z * GW + x, tt = sim.terr[c]; if ((tt !== T_GRASS && tt !== T_BANK) || sim.occ[c] || sim.roadG[c]) return false; }
  return true;
}
// Obstacles go exactly where asked or not at all; anything that matters shifts a few squares to find open ground (woods are in different places on every seed).
function put(sim, p, t, cx, cz, hpK) {
  const d = B[t]; if (p === 1) { cx = GW - cx - d.w; cz = GH - cz - d.h; }
  let ok = fits(sim, t, cx, cz);
  if (!ok && !d.prop) for (let r = 1; r <= 5 && !ok; r++) for (let dz = -r; dz <= r && !ok; dz++) for (let dx = -r; dx <= r && !ok; dx++) { if ((dx < 0 ? -dx : dx) !== r && (dz < 0 ? -dz : dz) !== r) continue; if (fits(sim, t, cx + dx, cz + dz)) { cx += dx; cz += dz; ok = true; } }
  if (!ok) return null;
  const b = sim.addBuilding(t, p, cx, cz, true); if (hpK) b.hp = Math.floor(b.mhp * hpK); b.spent = 0; return b;
}
const road = (sim, p, cx, cz) => { if (p === 1) { cx = GW - 1 - cx; cz = GH - 1 - cz; } const c = cz * GW + cx; if (cx > 2 && cz > 2 && cx < GW - 2 && cz < GH - 2 && sim.terr[c] === T_GRASS && !sim.occ[c] && !sim.roadG[c]) sim.addRoad(c, p); };

const BASES = {
  // a forward base: headquarters, supply, workshops, a ring of guns
  camp(sim, p) {
    put(sim, p, 'camp', 12, 29); put(sim, p, 'depot', 9, 24); put(sim, p, 'depot', 9, 34); put(sim, p, 'barracks', 16, 23); put(sim, p, 'warfactory', 15, 33); put(sim, p, 'warfactory', 6, 28); put(sim, p, 'airfield', 8, 16); put(sim, p, 'radar', 5, 21); put(sim, p, 'flak', 14, 27); put(sim, p, 'flak', 20, 34);
    for (const [x, z] of [[23, 21], [23, 38], [25, 29]]) put(sim, p, 'turret', x, z); for (const [x, z] of [[23, 26], [23, 33]]) put(sim, p, 'cannon', x, z); put(sim, p, 'battery', 18, 29);
    for (let z = 19; z <= 40; z++) if (z % 5 !== 0) put(sim, p, 'wall', 27, z);
    return [20, 29.5];
  },
  // the besiegers of a fortress: a camp well back, with the heavy guns
  siege(sim, p) {
    put(sim, p, 'camp', 10, 29); put(sim, p, 'depot', 7, 23); put(sim, p, 'depot', 7, 35); put(sim, p, 'depot', 13, 20); put(sim, p, 'barracks', 15, 24); put(sim, p, 'barracks', 15, 35); put(sim, p, 'warfactory', 5, 28); put(sim, p, 'airfield', 8, 14); put(sim, p, 'radar', 5, 19); put(sim, p, 'flak', 13, 27);
    for (const [x, z] of [[21, 22], [21, 37], [23, 29]]) put(sim, p, 'turret', x, z); put(sim, p, 'battery', 17, 29); put(sim, p, 'battery', 19, 14); put(sim, p, 'battery', 19, 45);
    return [22, 29.5];
  },
  // an army that has just come ashore: two command posts and supply on the sand, nothing else. The rest arrives by sea.
  landing(sim, p) {
    put(sim, p, 'camp', 16, 27); put(sim, p, 'camp', 16, 33); put(sim, p, 'depot', 15, 21); put(sim, p, 'depot', 15, 38); put(sim, p, 'depot', 19, 30);
    for (let z = 18; z <= 42; z++) if (z % 6 > 1) put(sim, p, 'wall', 22, z);
    return [19, 29.5];
  },
  // a fortified line: bunkers, batteries, wire and sandbags from one edge of the map to the other, with the command post behind
  fortline(sim, p) {
    for (let z = 5; z <= 53; z += 6) { put(sim, p, (z / 6 | 0) % 2 ? 'cannon' : 'turret', 37, z); put(sim, p, (z / 6 | 0) % 2 ? 'turret' : 'cannon', 34, z + 3); }
    for (const z of [11, 29, 47]) put(sim, p, 'battery', 28, z);
    for (let z = 4; z <= 55; z++) { if (z % 7 !== 3) put(sim, p, 'wire', 42, z); if (z % 9 !== 4) put(sim, p, 'wire', 44, z); if (z % 6 > 2) put(sim, p, 'wall', 39, z); }
    put(sim, p, 'camp', 20, 29); put(sim, p, 'depot', 16, 23); put(sim, p, 'depot', 16, 35); put(sim, p, 'barracks', 23, 21); put(sim, p, 'barracks', 23, 37); put(sim, p, 'warfactory', 12, 28);
    return [26, 29.5];
  },
  // a trench system: a zigzag of sandbags with machine guns in it, wire in front, mortars and the command post behind
  trench(sim, p) {
    for (let z = 4; z <= 55; z++) { const x = 40 + ((z >> 2) & 1); if (z % 10 !== 5) put(sim, p, 'wall', x, z); if (z % 8 !== 2) put(sim, p, 'wire', 44, z); if (z % 11 !== 6) put(sim, p, 'wire', 43, z); }
    for (let z = 7; z <= 52; z += 7) put(sim, p, z % 14 ? 'turret' : 'cannon', 38, z);
    for (let z = 4; z <= 55; z++) if (z % 12 > 2) put(sim, p, 'wall', 33, z);
    put(sim, p, 'camp', 20, 29); put(sim, p, 'depot', 16, 22); put(sim, p, 'depot', 16, 36); put(sim, p, 'barracks', 24, 19); put(sim, p, 'barracks', 24, 39); put(sim, p, 'battery', 27, 11); put(sim, p, 'battery', 27, 47); put(sim, p, 'warfactory', 11, 28);
    return [30, 29.5];
  },
  // a fortress on a hill: rings of guns and walls round the command post
  hillfort(sim, p) {
    const cx = 22, cz = 30; put(sim, p, 'camp', cx - 1, cz - 1); put(sim, p, 'depot', cx - 5, cz - 4); put(sim, p, 'depot', cx - 5, cz + 3); put(sim, p, 'barracks', cx - 8, cz - 1); put(sim, p, 'barracks', cx - 8, cz + 3); put(sim, p, 'warfactory', cx - 13, cz - 1);
    for (const [dx, dz] of [[4, -3], [4, 3], [-2, 5]]) put(sim, p, 'battery', cx + dx, cz + dz); for (const [dx, dz] of [[2, -6], [2, 6], [-4, 0]]) put(sim, p, 'flak', cx + dx, cz + dz);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, x = Math.round(cx + Math.cos(a) * 9), z = Math.round(cz + Math.sin(a) * 9); put(sim, p, k % 2 ? 'cannon' : 'turret', x, z); }   // fixed angles: the same rounding in every browser
    for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2, x = Math.round(cx + Math.cos(a) * 13), z = Math.round(cz + Math.sin(a) * 13); if (k % 5 !== 0) put(sim, p, 'wall', x, z); }
    for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, x = Math.round(cx + Math.cos(a) * 16), z = Math.round(cz + Math.sin(a) * 16); if (x > cx + 2 && k % 4 !== 1) put(sim, p, 'wire', x, z); }
    return [cx + 2, cz + 0.5];
  },
  // a naval base on one shore of the strait: shipyards on the water, coast guns, an airfield, flak
  port(sim, p) {
    put(sim, p, 'shipyard', 32, 16); put(sim, p, 'shipyard', 32, 40); put(sim, p, 'camp', 16, 29); put(sim, p, 'depot', 12, 23); put(sim, p, 'depot', 12, 36); put(sim, p, 'airfield', 20, 20); put(sim, p, 'radar', 17, 25); put(sim, p, 'barracks', 22, 34); put(sim, p, 'warfactory', 8, 28);
    for (const z of [8, 28, 50]) put(sim, p, 'battery', 30, z); for (const z of [14, 22, 36, 44]) put(sim, p, 'cannon', 33, z); for (const [x, z] of [[24, 26], [26, 12], [26, 46], [14, 18], [14, 42]]) put(sim, p, 'flak', x, z);
    for (const [x, z] of [[29, 24], [29, 34]]) put(sim, p, 'turret', x, z);
    return [24, 29.5];
  },
  // an assault camp on the near bank: artillery and engineers massed west of the river, the road to the bridge kept open
  assault(sim, p) {
    put(sim, p, 'camp', 10, 28); put(sim, p, 'depot', 7, 22); put(sim, p, 'depot', 7, 35); put(sim, p, 'depot', 13, 20); put(sim, p, 'barracks', 15, 23); put(sim, p, 'barracks', 15, 35); put(sim, p, 'warfactory', 6, 28); put(sim, p, 'airfield', 8, 15); put(sim, p, 'radar', 5, 20); put(sim, p, 'flak', 13, 26); put(sim, p, 'flak', 18, 33);
    put(sim, p, 'battery', 34, 24); put(sim, p, 'battery', 34, 33); put(sim, p, 'cannon', 38, 20); put(sim, p, 'cannon', 38, 38); put(sim, p, 'turret', 28, 25); put(sim, p, 'turret', 28, 34);
    for (let x = 14; x <= 48; x++) road(sim, p, x, 29); for (let z = 23; z <= 36; z++) road(sim, p, 34, z);
    return [24, 29.5];
  },
  // a bridgehead on the far bank: bunkers, wire and sandbags along the river, batteries covering the one bridge, the camp behind
  bridgehead(sim, p) {
    put(sim, p, 'camp', 18, 29); put(sim, p, 'depot', 14, 23); put(sim, p, 'depot', 14, 35); put(sim, p, 'depot', 21, 20); put(sim, p, 'barracks', 22, 24); put(sim, p, 'barracks', 22, 35); put(sim, p, 'barracks', 24, 29); put(sim, p, 'warfactory', 12, 28); put(sim, p, 'warfactory', 19, 36); put(sim, p, 'airfield', 9, 14); put(sim, p, 'radar', 6, 19); put(sim, p, 'flak', 15, 26);
    for (const [z, t] of [[9, 'turret'], [16, 'cannon'], [23, 'turret'], [36, 'turret'], [43, 'cannon'], [50, 'turret']]) put(sim, p, t, 45, z);
    put(sim, p, 'cannon', 44, 26); put(sim, p, 'turret', 44, 33);
    put(sim, p, 'battery', 41, 21); put(sim, p, 'battery', 41, 36); put(sim, p, 'battery', 38, 29); put(sim, p, 'flak', 40, 23); put(sim, p, 'flak', 40, 36); put(sim, p, 'flak', 36, 29);
    for (let z = 4; z <= 55; z++) { if ((z < 26 || z > 33) && z % 9 !== 4) put(sim, p, 'wire', 47, z); if (z % 6 > 2) put(sim, p, 'wall', 46, z); }
    for (let x = 16; x <= 47; x++) road(sim, p, x, 29); for (let z = 10; z <= 48; z++) road(sim, p, 42, z);
    return [30, 29.5];
  },
  // half of a shelled town: streets, shells of houses, a few buildings still standing, strongpoints at the corners
  ruins(sim, p) {
    for (let x = 6; x <= 43; x++) { road(sim, p, x, 29); road(sim, p, x, 16); road(sim, p, x, 43); } for (let z = 6; z <= 53; z++) { road(sim, p, 20, z); road(sim, p, 32, z); road(sim, p, 42, z); }
    put(sim, p, 'camp', 12, 26); put(sim, p, 'depot', 9, 31); put(sim, p, 'depot', 12, 20); put(sim, p, 'barracks', 17, 31); put(sim, p, 'barracks', 17, 39); put(sim, p, 'warfactory', 8, 36);
    const R = [];
    for (let i = 0; i < 70; i++) { const x = 21 + Math.floor(sim.rnd() * 21), z = 6 + Math.floor(sim.rnd() * 46); R.push([x, z, sim.rnd()]); }
    for (const [x, z, r] of R) { if (r < 0.2) put(sim, p, 'house', x, z, 0.35 + r); else if (r < 0.26) put(sim, p, 'factory', x, z, 0.4); else if (r < 0.34) put(sim, p, 'market', x, z, 0.45); else put(sim, p, 'ruin', x, z); }
    for (const [x, z] of [[41, 27], [41, 32], [36, 14], [36, 45], [30, 30]]) put(sim, p, 'turret', x, z); put(sim, p, 'cannon', 39, 30);
    for (let z = 22; z <= 37; z++) if (z !== 29 && z !== 30) put(sim, p, 'wall', 44, z);
    return [30, 29.5];
  },
};

// A duel: each side gets a headquarters, an airfield or shipyard if those were chosen, and its machines parked and waiting.
export function applyDuel(sim) {
  const s = sim.s, D = s.duel, strait = s.map === 'strait', has = (k) => D.k.indexOf(k) >= 0;
  for (let p = 0; p < 2; p++) {
    const pl = s.players[p];
    for (let i = s.buildings.length - 1; i >= 0; i--) { const b = s.buildings[i]; if (b.o === p) { sim.bm.delete(b.id); sim.mark(b, 0); s.buildings.splice(i, 1); pl.nb--; } }
    { const keep = []; for (const r of s.roads) { if ((r & 1) === p) sim.roadG[r >> 1] = 0; else keep.push(r); } s.roads = keep; s.roadVer++; }
    pl.field = 1; pl.hall = 1; pl.money = 0; pl.stip = 0; pl.capMin = 60;
    const hq = put(sim, p, 'camp', strait ? 26 : 12, 29); if (hq) { hq.mhp = DUEL.hq; hq.hp = DUEL.hq; }      // on the strait it stands near the shore, where a destroyer's guns can find it
    if (has('a')) { put(sim, p, 'airfield', strait ? 20 : 8, strait ? 20 : 17); put(sim, p, 'radar', strait ? 17 : 5, strait ? 25 : 22); }      // the radar is a target: lose it and you fly half blind
    if (has('s')) put(sim, p, 'shipyard', 32, 16);
    let rx = strait ? 20 : 21, rz = 29.5; if (p === 1) { rx = GW - rx; rz = GH - rz; } pl.rally = [rx * CELL, rz * CELL];
    if (has('g')) {                          // the park: two ranks facing the enemy
      const list = []; for (const [t, n] of DUEL.g) for (let j = 0; j < n; j++) list.push(t);
      for (let i = 0; i < list.length; i++) { const col = i % 4, rank = (i / 4) | 0, x = pl.rally[0] + (p ? 1 : -1) * rank * 5.5, z = pl.rally[1] + (col - 1.5) * 4.4, c = sim.nearestWalkable(sim.cellOf(x, z)); const u = sim.addUnit(list[i], p, (c % GW + 0.5) * CELL, (((c / GW) | 0) + 0.5) * CELL); u.hx = u.x; u.hz = u.z; }
    }
    if (has('s')) {                          // at anchor off the yard
      let j = 0; for (const [t, n] of DUEL.s) for (let k = 0; k < n; k++, j++) { const sx = p === 0 ? 39 + (j % 2) * 3 : GW - 40 - (j % 2) * 3, sz0 = 11 + j * 7, sz = p === 0 ? sz0 : GH - 1 - sz0; if (sim.terr[sz * GW + sx] !== 1) continue; const u = sim.addUnit(t, p, (sx + 0.5) * CELL, (sz + 0.5) * CELL); u.hx = u.x; u.hz = u.z; }
    }
    D.hang[p] = {}; if (has('a')) for (const [t, n] of DUEL.a) D.hang[p][t] = n;      // aircraft stay in the hangar until someone takes one up
  }
  s.phase = 'war'; s.warTick = s.tick; s.tension = 100; s.crisis = null; s.warCause = 'a duel'; sim.econ();
  return true;
}

// Called once, right after the simulation is created. Returns true if the war starts at once (no years of peace to play through).
export function applyScenario(sim) {
  const s = sim.s, def = MAPS[s.map] && MAPS[s.map].sc; if (!def) return false;
  for (let p = 0; p < 2; p++) {
    const side = def.sides[p], pl = s.players[p]; if (!side || side.base === 'city') continue;
    for (let i = s.buildings.length - 1; i >= 0; i--) { const b = s.buildings[i]; if (b.o === p) { sim.bm.delete(b.id); sim.mark(b, 0); s.buildings.splice(i, 1); pl.nb--; } }     // no City Hall here
    { const keep = []; for (const r of s.roads) { if ((r & 1) === p) sim.roadG[r >> 1] = 0; else keep.push(r); } s.roads = keep; s.roadVer++; }      // and no street leading to it
    pl.field = 1; pl.hall = 1; pl.money = side.money === undefined ? 500 : side.money; pl.stip = side.stip || 0; pl.capMin = side.cap || 30; if (side.tough) pl.tf = side.tough;
    for (const k of side.tech || []) if (!pl.ban[k]) pl.tech[k] = 1;
    const at = BASES[side.base](sim, p); let rx = at[0], rz = at[1]; if (p === 1) { rx = GW - rx; rz = GH - rz; } pl.rally = [rx * CELL, rz * CELL];
    const F = pl.force || 1, cnt = {}; let i = 0, n = 0; for (const k in side.units) { cnt[k] = Math.max(side.units[k] > 1 ? 1 : 0, Math.round(side.units[k] * F)); n += cnt[k]; } pl.stip *= F; pl.capMin = Math.round(pl.capMin * (0.6 + 0.4 * F));
    for (const k in side.units) for (let j = 0; j < cnt[k]; j++) {
      const o = sim.slot(i++, n, 2.6), cls = U[k].cls;
      if (cls === 'ship') { const sx = (p === 0 ? 39 + (j % 2) * 3 : GW - 40 - (j % 2) * 3), sz = 12 + ((j * 13 + (k === 'cruiser' ? 5 : 0)) % 36); if (sim.terr[sz * GW + sx] === 1) sim.addUnit(k, p, (sx + 0.5) * CELL, (sz + 0.5) * CELL); continue; }
      if (cls === 'air') { const u = sim.addUnit(k, p, pl.rally[0] + o[0] - (p ? -12 : 12), pl.rally[1] + o[1] * 3); u.ox = pl.rally[0]; u.oz = pl.rally[1]; continue; }
      const c = sim.nearestWalkable(sim.cellOf(pl.rally[0] + (p ? -o[0] : o[0]), pl.rally[1] + o[1])); sim.addUnit(k, p, (c % GW + 0.5) * CELL, (((c / GW) | 0) + 0.5) * CELL);      // the east side forms up as the mirror image of the west
    }
    if (side.waves) pl.wv = { every: side.waves[0], left: side.waves[1], list: side.waves[2], at: side.waves[0], i: 0 };
    if (side.mix !== undefined) pl.mix = side.mix;
  }
  if (def.hold && !s.limit) s.hold = { p: def.hold[0], t: def.hold[1] };
  if (def.sides.every(sd => sd.base !== 'city')) { s.phase = 'war'; s.warTick = s.tick; s.tension = 100; s.crisis = null; s.warCause = def.cause || 'the order to attack'; sim.econ(); return true; }
  return false;
}
