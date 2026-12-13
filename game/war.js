// game/war.js — sets up a war for the first-person game and drives the two city staffs.
// The cities are built and commanded by the computer on both sides; a player is one soldier inside that war.
// Everything here is deterministic, so two browsers given the same seed reach the same battlefield.

import { Sim } from './sim.js';
import { AI } from './ai.js';
import { CITY_NAMES, MAPS, duelKinds, duelMap } from './data.js';
import { applyScenario, applyDuel } from './scenario.js';

const CAUSES = [
  'the Border Dam dispute', 'the seizure of the river ferries', 'the embassy bombing', 'the grain blockade',
  'the downed survey plane', 'the bridge toll massacre', 'the broken water treaty', 'the missile tests at dawn',
];

export class War {
  // opts: { seed, players:[{name, city, human, fac, ban, hc, mix}], seats:[{side, name, human, bot, cl}], map, hold:{p, t}, damage, peace }
  constructor(opts) {
    const seed = (opts.seed | 0) || 1;
    const names = CITY_NAMES || ['Harlow', 'Vantar'];
    const ps = [0, 1].map(i => {
      const o = (opts.players && opts.players[i]) || {};
      return { name: o.name || (i ? 'East Command' : 'West Command'), city: o.city || names[(seed + i * 3) % names.length] || (i ? 'Vantar' : 'Harlow'), human: !!o.human, ai: 2, fac: o.fac, ban: o.ban, handicap: o.hc || 1, mix: o.mix | 0, tough: o.tough || 1, force: o.force || 1 };
    });
    if (ps[0].city === ps[1].city) ps[1].city = ps[1].city === 'Vantar' ? 'Harlow' : 'Vantar';
    // opts.duel: { k: 'gas' letters for ground, air, sea, auto: [0|1, 0|1] sides the computer plays }
    const duel = opts.duel ? { k: duelKinds(opts.duel.k), auto: [opts.duel.auto && opts.duel.auto[0] ? 1 : 0, opts.duel.auto && opts.duel.auto[1] ? 1 : 0] } : null;
    this.sim = Sim.create({ seed, mapSeed: 11 + (seed % 5), players: ps, seats: opts.seats, map: duel ? duelMap(opts.map, duel.k) : opts.map, hold: opts.hold, limit: opts.limit, duel });
    this.level = opts.level === undefined ? 2 : opts.level; this.damage = opts.damage || 0; this.peace = opts.peace || 5200;
    this.duel = !!duel;
    this.field = duel ? applyDuel(this.sim) : applyScenario(this.sim);       // some maps start with armies already in the field instead of two cities
    this.ais = duel ? [] : [new AI(this.sim, 0, this.level), new AI(this.sim, 1, this.level)];      // a duel has no staffs
    if (!duel) { const sc = MAPS[this.sim.s.map] && MAPS[this.sim.s.map].sc; if (sc) for (const p of this.sim.s.players) { const sd = sc.sides[p.id], m = this.sim.s.aim[p.id]; if (sd && m) { m.mix = p.mix | 0; if (sd.stance !== undefined) m.stance = sd.stance; } } }      // a garrison holds its walls instead of charging out
    this.cause = opts.cause || (duel && 'a duel') || (this.field && MAPS[this.sim.s.map].sc.cause) || CAUSES[Math.abs(seed) % CAUSES.length]; if (this.field) this.sim.s.warCause = this.cause;
    this.done = 0;
  }

  // Run the years of peace in which both cities grow, in slices so a loading bar can move. Returns true when war has begun.
  prewar(budgetMs = 12) {
    const sim = this.sim, s = sim.s, t0 = Date.now(), peaceTicks = this.peace;
    while (s.phase === 'peace') {
      if (s.tick >= peaceTicks && s.warAt < 0) { s.warAt = s.tick + 1; s.warCause = this.cause; s.crisis = null; }
      else if (s.warAt < 0) { s.tension = 30; s.crisis = null; s.crisisAt = s.tick + 99999; }     // diplomacy is over before you arrive; no crises, no early war
      this.step(null);
      if ((s.tick & 31) === 0 && Date.now() - t0 > budgetMs) break;
    }
    this.done = Math.min(1, s.tick / peaceTicks);
    if (s.phase === 'peace') return false;
    if (this.damage && !this.hurtDone) { this.hurtDone = 1; for (const b of s.buildings) { b.hp = b.mhp * (1 - this.damage * (0.3 + 0.7 * sim.rnd())); b.hit = s.tick; } }   // a city already under siege
    return true;
  }

  // One tick: both staffs think, then the soldiers' commands apply. cmds: [[seat, command], ...]
  step(cmds) {
    const all = [];
    for (const ai of this.ais) for (const c of ai.think()) all.push([ai.p, c]);
    return this.sim.step(all, cmds);
  }
}
