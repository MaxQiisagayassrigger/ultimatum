// game/data.js — every number and word the rules use. No logic here.
// Both players' browsers run the same simulation from this table, so changing a value changes it for both.

import { ARMS, FAMILIES, FAMILY_ORDER } from './arms.js';
export { ARMS, FAMILIES, FAMILY_ORDER };
export const CELL = 2;            // world units per grid cell
export const GW = 104, GH = 60;   // grid size in cells (west city | river | east city)
export const DT = 0.1, TPS = 10;  // simulation step
export const WORLD_W = GW * CELL, WORLD_H = GH * CELL;

export const TEAMS = [
  { key: 'west', css: '#f2a33a', hex: 0xf2a33a, tint: [1.0, 0.70, 0.30] },
  { key: 'east', css: '#4fb0ff', hex: 0x4fb0ff, tint: [0.36, 0.64, 1.0] },
];

export const RULES = {
  startMoney: 1300,
  roadCost: 8,
  sellRefund: 0.5,
  upgTime: 80,                // ticks an upgrade takes
  queueMax: 5,
  supBase: 8, popPerSup: 6, supMax: 84, upkeep: 0.09,       // each supply point of army costs this per second
  tensionStart: 15, tensionRate: 0.10, tensionRamp: 0.018,   // per second, + ramp per minute elapsed
  firstCrisis: 400, crisisGap: 480, crisisTime: 220,          // ticks
  ultimatumAt: 40, ultimatumDelay: 300, collapseDelay: 100,
  maxPeace: 5400,             // talks cannot outlast nine minutes
  armistice: 12000,           // 22 minutes of war ends on city integrity
  regenAfter: 150, regenRate: 0.004,
};

// Weapons. range/min/aoe in world units, cd in ticks, speed in units per second (0 = instant).
// mult: damage multiplier against infantry, vehicles, buildings.
export const WEAPONS = {
  rifle:   { range: 12, dmg: 10,  cd: 5,  proj: 'bullet', speed: 0,  mult: { inf: 1,    veh: 0.12, bld: 0.15, air: 0.12, ship: 0.03 } },
  bazooka: { range: 13, dmg: 75,  cd: 26, proj: 'rocket', speed: 16, mult: { inf: 0.3,  veh: 1,    bld: 0.7, air: 0, ship: 0.6 } },
  tank:    { range: 17, dmg: 95,  cd: 24, proj: 'shell',  speed: 60, mult: { inf: 0.45, veh: 1,    bld: 0.9, air: 0, ship: 0.7 } },
  arty:    { range: 40, min: 10, dmg: 170, cd: 55, aoe: 4.5, scatter: 1.6, proj: 'arc', speed: 13, mult: { inf: 1, veh: 0.6, bld: 1.25, air: 0, ship: 0.8 } },
  rocket:  { range: 34, min: 8, dmg: 62,  cd: 100, aoe: 3.2, scatter: 2.8, burst: 6, proj: 'salvo', speed: 15, mult: { inf: 1, veh: 0.7, bld: 1.1, air: 0, ship: 0.6 } },
  turret:  { range: 15, dmg: 9,   cd: 2,  proj: 'bullet', speed: 0,  mult: { inf: 1,    veh: 0.2,  bld: 0, air: 0.5, ship: 0.05 } },
  tmg:     { range: 10, dmg: 4,   cd: 3,  proj: 'bullet', speed: 0,  mult: { inf: 1,    veh: 0,    bld: 0, air: 0.4, ship: 0 } },
  // More aircraft and the modern arms that research leads to.
  acannon: { range: 9,  dmg: 76,  cd: 6,  proj: 'bullet', speed: 0,  mult: { inf: 0.7,  veh: 1,    bld: 0.25, air: 0.3, ship: 0.3 } },       // a ground-attack aircraft's cannon, one burst
  hbombs:  { range: 3.4, dmg: 190, cd: 110, aoe: 4.8, proj: 'bomb', speed: 2.2, mult: { inf: 1, veh: 0.9, bld: 1.2, air: 0, ship: 1 } },       // a heavy bomber drops six
  jmis:    { range: 21, dmg: 200, cd: 38, proj: 'bazooka', speed: 60, guided: 1, mult: { inf: 0.3, veh: 0.9,  bld: 0.4, air: 1.25, ship: 0.6 } },         // a jet's guided missile
  hrockets:{ range: 12, dmg: 104,  cd: 11, aoe: 1.8, proj: 'bazooka', speed: 30, mult: { inf: 0.9, veh: 1.1, bld: 0.7, air: 0, ship: 0.6 } },   // a helicopter's rocket pods
  agm:     { range: 17, dmg: 230, cd: 60, proj: 'bazooka', speed: 55, guided: 1, mult: { inf: 0.4, veh: 1.3, bld: 0.75, air: 0, ship: 0.9 } },      // a strike aircraft's or drone's guided missile
  sam:     { range: 24, radar: 66, dmg: 260, cd: 46, proj: 'bazooka', speed: 45, guided: 1, mult: { inf: 0,    veh: 0,    bld: 0, air: 1, ship: 0 } },                // surface-to-air missile
  mbt:     { range: 20, dmg: 240, cd: 26, proj: 'shell',  speed: 80, mult: { inf: 0.5,  veh: 1.25, bld: 1.0, air: 0, ship: 0.8 } },      // the machine gun every tank carries beside its main gun
  cannon:  { range: 19, dmg: 120, cd: 26, proj: 'shell',  speed: 60, mult: { inf: 0.3,  veh: 1,    bld: 0, air: 0, ship: 0.9 } },
  flame:   { range: 3.4, dmg: 26, cd: 3,  aoe: 1.25, proj: 'flame', speed: 0, mult: { inf: 1.2, veh: 0.3, bld: 0.8, air: 0, ship: 0 } },
  mortar:  { range: 24, min: 5, dmg: 70, cd: 34, aoe: 2.4, scatter: 1.3, proj: 'arc', speed: 11, mult: { inf: 1, veh: 0.3, bld: 0.6, air: 0, ship: 0.2 } },
  atgun:   { range: 21, dmg: 170, cd: 24, proj: 'shell',  speed: 70, mult: { inf: 0.2,  veh: 1.25, bld: 0.4, air: 0, ship: 0.9 } },
  heavy:   { range: 19, dmg: 190, cd: 30, proj: 'shell',  speed: 60, mult: { inf: 0.5,  veh: 1.1,  bld: 1.0, air: 0, ship: 0.8 } },
  howitzer:{ range: 52, min: 14, dmg: 340, cd: 95, aoe: 6.5, scatter: 2.2, proj: 'arc', speed: 12, mult: { inf: 1, veh: 0.75, bld: 1.5, air: 0, ship: 1 } },
  // in the air and at sea
  fgun:    { range: 8,  dmg: 20,  cd: 2,  proj: 'bullet', speed: 0,  mult: { inf: 0.6, veh: 0.12, bld: 0.04, air: 1, ship: 0.05 } },
  bombs:   { range: 2.6, dmg: 170, cd: 80, aoe: 4.4, proj: 'bomb', speed: 2.2, mult: { inf: 1, veh: 0.9, bld: 1.15, air: 0, ship: 1 } },
  flak:    { range: 27, dmg: 34,  cd: 5,  proj: 'bullet', speed: 0,  mult: { inf: 0, veh: 0, bld: 0, air: 1, ship: 0 } },
  navgun:  { range: 34, min: 2, dmg: 150, cd: 34, aoe: 3.0, scatter: 1.1, proj: 'arc', speed: 14, mult: { inf: 0.9, veh: 0.8, bld: 1.1, air: 0, ship: 1 } },
  bigguns: { range: 46, min: 4, dmg: 300, cd: 70, aoe: 4.6, scatter: 1.5, proj: 'arc', speed: 14, mult: { inf: 0.9, veh: 0.9, bld: 1.4, air: 0, ship: 1.2 } },
  battery: { range: 34, min: 6, dmg: 230, cd: 50, aoe: 3.6, scatter: 1.2, proj: 'arc', speed: 13, mult: { inf: 1, veh: 0.9, bld: 0, air: 0, ship: 1.2 } },
};

// What a player carries. dmg is per hit; hero is the damage to another player.
WEAPONS.hrifle = { dmg: 32, hero: 24, mult: { inf: 1, veh: 0.05, bld: 0.012, air: 0.5, ship: 0.02 }, reach: 75 };
WEAPONS.hbaz   = { dmg: 400, aoe: 2.4, cd: 16, mult: { inf: 0.75, veh: 1, bld: 0.85, air: 1, ship: 0.8 } };
WEAPONS.hgren  = { dmg: 190, aoe: 2.2, cd: 8,  mult: { inf: 1, veh: 0.3, bld: 0.25, air: 0, ship: 0.3 } };
WEAPONS.htank  = { dmg: 300, aoe: 2.0, cd: 20, mult: { inf: 0.8, veh: 1, bld: 1, air: 0, ship: 0.8 } };
WEAPONS.strike = { dmg: 210, aoe: 4.8, scatter: 4.2, proj: 'arc', speed: 13, mult: { inf: 1, veh: 0.7, bld: 1.3, air: 0, ship: 0.9 } };
// Every hand-held gun a player can carry. dmg per hit (per pellet for the shotgun); hero is the damage to another player; reach in units.
WEAPONS.hsmg    = { dmg: 21, hero: 15, mult: { inf: 1, veh: 0.03, bld: 0.008, air: 0.4, ship: 0.01 }, reach: 45 };
WEAPONS.hlmg    = { dmg: 30, hero: 20, mult: { inf: 1, veh: 0.07, bld: 0.015, air: 0.7, ship: 0.04 }, reach: 80 };
WEAPONS.hsnipe  = { dmg: 46, hero: 85, mult: { inf: 1, veh: 0.08, bld: 0.01, air: 0.6, ship: 0.02 }, reach: 110 };
WEAPONS.hshot   = { dmg: 12, hero: 11, mult: { inf: 1, veh: 0.03, bld: 0.01, air: 0.2, ship: 0.01 }, reach: 16 };
WEAPONS.hpistol = { dmg: 18, hero: 17, mult: { inf: 1, veh: 0.02, bld: 0.005, air: 0.2, ship: 0.01 }, reach: 35 };
WEAPONS.hmort   = { dmg: 240, aoe: 2.8, cd: 9,  mult: { inf: 1, veh: 0.6, bld: 0.7, air: 0, ship: 0.5 } };
WEAPONS.hsat    = { dmg: 950, aoe: 3.0, cd: 20, mult: { inf: 0.5, veh: 1, bld: 1.4, air: 0, ship: 1 } };
WEAPONS.bomb    = { dmg: 430, aoe: 5.6, proj: 'arc', speed: 13, mult: { inf: 1, veh: 0.9, bld: 1.5, air: 0, ship: 1 } };
// Weapons a player fires from a vehicle or a gun they have taken over. cd in ticks.
WEAPONS.hheavy  = { dmg: 460, aoe: 2.4, cd: 28, mult: { inf: 0.8, veh: 1.1, bld: 1.1, air: 0, ship: 0.9 } };
WEAPONS.hat     = { dmg: 520, aoe: 1.3, cd: 22, mult: { inf: 0.4, veh: 1.3, bld: 0.5, air: 0, ship: 1 } };
WEAPONS.harty   = { dmg: 420, aoe: 4.6, cd: 40, mult: { inf: 1, veh: 0.7, bld: 1.3, air: 0, ship: 0.9 } };
WEAPONS.hhow    = { dmg: 800, aoe: 6.8, cd: 70, mult: { inf: 1, veh: 0.8, bld: 1.6, air: 0, ship: 1 } };
WEAPONS.hrock   = { dmg: 190, aoe: 3.4, cd: 2,  mult: { inf: 1, veh: 0.7, bld: 1.1, air: 0, ship: 0.8 } };
WEAPONS.hfgun   = { dmg: 36, hero: 20, mult: { inf: 1, veh: 0.12, bld: 0.03, air: 1, ship: 0.05 }, reach: 90 };
WEAPONS.hbomb   = { dmg: 640, aoe: 5.2, cd: 14, mult: { inf: 1, veh: 0.9, bld: 1.5, air: 0, ship: 1 } };
WEAPONS.hnav    = { dmg: 460, aoe: 4.2, cd: 30, mult: { inf: 0.9, veh: 0.8, bld: 1.2, air: 0, ship: 1 } };
WEAPONS.hbig    = { dmg: 820, aoe: 5.6, cd: 60, mult: { inf: 0.9, veh: 0.9, bld: 1.5, air: 0, ship: 1.2 } };
WEAPONS.hflame  = { dmg: 34, hero: 16, range: 7, cd: 2, mult: { inf: 1.2, veh: 0.22, bld: 0.5, air: 0, ship: 0.1 } };
// More firearms, and everything that is thrown, launched from the shoulder or buried.
WEAPONS.hbolt   = { dmg: 62, hero: 70, mult: { inf: 1, veh: 0.06, bld: 0.012, air: 0.6, ship: 0.02 }, reach: 95 };
WEAPONS.hsemi   = { dmg: 42, hero: 32, mult: { inf: 1, veh: 0.05, bld: 0.012, air: 0.5, ship: 0.02 }, reach: 80 };
WEAPONS.hatr    = { dmg: 150, hero: 90, mult: { inf: 1, veh: 0.8, bld: 0.05, air: 1, ship: 0.3 }, reach: 100 };
WEAPONS.hrev    = { dmg: 36, hero: 32, mult: { inf: 1, veh: 0.03, bld: 0.006, air: 0.2, ship: 0.01 }, reach: 40 };
WEAPONS.hfaust  = { dmg: 600, aoe: 2.2, cd: 14, mult: { inf: 0.6, veh: 1.2, bld: 0.9, air: 1, ship: 0.8 } };
WEAPONS.hgl     = { dmg: 170, aoe: 2.4, cd: 4,  mult: { inf: 1, veh: 0.35, bld: 0.35, air: 0, ship: 0.3 } };
WEAPONS.hatg    = { dmg: 480, aoe: 1.6, cd: 8,  mult: { inf: 0.5, veh: 1.25, bld: 0.4, air: 0, ship: 0.5 } };
WEAPONS.hfire   = { dmg: 22, aoe: 2.3, mult: { inf: 1, veh: 0.25, bld: 0.5, air: 0, ship: 0.1 } };          // every half second, to everything standing in the fire
WEAPONS.hmine   = { dmg: 300, aoe: 2.2, mult: { inf: 1, veh: 0.25, bld: 0, air: 0, ship: 0 } };
WEAPONS.hatm    = { dmg: 950, aoe: 2.2, mult: { inf: 0.6, veh: 1.3, bld: 0, air: 0, ship: 0 } };
export const HGUNS = ['hrifle', 'hsmg', 'hlmg', 'hsnipe', 'hshot', 'hpistol', 'hbolt', 'hsemi', 'hatr', 'hrev', 'hfgun', 'htmg', 'hacan', 'hjgun', 'hhgun', 'hsgun'], HBLAST = ['hbaz', 'hgren', 'htank', 'hmort', 'hsat', 'hheavy', 'hat', 'hfaust', 'hgl', 'hatg', 'haam', 'hhrock', 'hmbt', 'hagm', 'hlgb'];
WEAPONS.hacan  = { dmg: 64, hero: 30, mult: { inf: 0.9, veh: 0.5, bld: 0.08, air: 0.9, ship: 0.15 }, reach: 95 };       // ground-attack cannon, from the cockpit
WEAPONS.hjgun  = { dmg: 48, hero: 24, mult: { inf: 1, veh: 0.2, bld: 0.05, air: 1.1, ship: 0.08 }, reach: 110 };          // a jet's cannon
WEAPONS.hhgun  = { dmg: 58, hero: 30, mult: { inf: 1, veh: 0.55, bld: 0.1, air: 0.8, ship: 0.15 }, reach: 95 };           // a helicopter's chin gun
WEAPONS.haam   = { dmg: 540, aoe: 3.0, cd: 30, mult: { inf: 0.3, veh: 0.6, bld: 0.3, air: 1.3, ship: 0.4 } };              // a jet's missile, fired by the player
WEAPONS.hsgun  = { dmg: 50, hero: 26, mult: { inf: 1, veh: 0.3, bld: 0.06, air: 1.1, ship: 0.1 }, reach: 110 };           // a strike fighter's cannon
WEAPONS.hagm   = { dmg: 640, aoe: 2.8, cd: 26, mult: { inf: 0.6, veh: 1.4, bld: 0.8, air: 1.0, ship: 1.0 } };              // a guided missile that takes whatever it is locked on
WEAPONS.hlgb   = { dmg: 920, aoe: 5.6, cd: 36, mult: { inf: 1, veh: 1.1, bld: 1.6, air: 0, ship: 1.2 } };                  // a laser-guided bomb
export const AIRCRAFT = ['fighter', 'jet', 'sfighter', 'strike', 'attack', 'heli', 'drone', 'bomber', 'hbomber', 'sbomber'];
// Flares: how many an aircraft carries, ticks between drops, and how long a drop blinds missiles.
export const FLARE = { n: 6, cd: 40, last: 26 };
// Radar: how far (in metres) a player sees aircraft by eye, how close a stealth aircraft must be before anything can find it, and how far missiles lock.
export const RADAR = { eye: 260, stealth: 150, lock: 800 };
WEAPONS.hhrock = { dmg: 310, aoe: 2.4, cd: 4, mult: { inf: 0.9, veh: 1.1, bld: 0.8, air: 0.5, ship: 0.6 } };               // a helicopter's rockets
WEAPONS.hmbt   = { dmg: 640, aoe: 2.2, cd: 20, mult: { inf: 0.8, veh: 1.25, bld: 1.1, air: 0, ship: 0.9 } };               // a modern tank's gun
WEAPONS.botgun = { range: 14, dmg: 13, cd: 4, proj: 'bullet', speed: 0, mult: { inf: 1, veh: 0.1, bld: 0.12, air: 0.3, ship: 0.02 } };      // what a computer soldier carries
WEAPONS.htmg = { dmg: 24, hero: 16, mult: { inf: 1, veh: 0.04, bld: 0.012, air: 0.6, ship: 0.02 }, reach: 70 };          // the machine gun on a tank you are driving
// What you can throw or lay with G. fuse in seconds (0 = bursts when it lands); v = throwing speed; blast = the weapon that goes off; zone = smoke or fire left behind.
export const THROW = {
  frag:  { name: 'Grenade',        short: 'Frag',    fuse: 2.3, v: 17, blast: 'hgren', size: 0.95 },
  smoke: { name: 'Smoke grenade',  short: 'Smoke',   fuse: 1.5, v: 16, zone: 'smoke' },
  fire:  { name: 'Fire bottle',    short: 'Fire',    fuse: 0,   v: 15, zone: 'fire' },
  at:    { name: 'Anti-tank grenade', short: 'AT gren', fuse: 0, v: 13, blast: 'hatg', size: 1.25 },
  sat:   { name: 'Demolition charge', short: 'Charge', fuse: 5, v: 8, blast: 'hsat', size: 2.4, stick: 1 },
  mine:  { name: 'Mine',           short: 'Mine',    lay: 'ap' },
  atmine:{ name: 'Anti-tank mine', short: 'AT mine', lay: 'at' },
};
// Anything with a crew seat. wk: the weapon you fire from it; mode: how the shell flies; sp/rev/turn: driving (0 = dug in, it only turns);
// reload in seconds; mz: muzzle [metres ahead, metres up]; cam: [distance behind, height] of the outside view.
export const CREW = {
  tank:     { name: 'tank',            wk: 'htank',  mode: 'direct', sp: 9.5, rev: 4.5, turn: 1.15, reload: 2.1, mz: [6, 2.7],   cam: [10.5, 4.6], say: 'You have the tank. Fire shoots the gun, Space the machine gun.' },
  heavy:    { name: 'heavy tank',      wk: 'hheavy', mode: 'direct', sp: 6.4, rev: 3.2, turn: 0.85, reload: 2.9, mz: [7.6, 3.3], cam: [12.5, 5.4], say: 'You have the heavy tank. Slow, thick armour, a gun that kills anything. Space fires the machine gun.' },
  arty:     { name: 'artillery gun',   wk: 'harty',  mode: 'lob',    sp: 7.2, rev: 3.6, turn: 1.0,  reload: 4.1, mz: [5.5, 5.4], cam: [11, 5.2],   say: 'You have the gun. Aim at the ground where the shell should land.' },
  rocket:   { name: 'rocket truck',    wk: 'hrock',  mode: 'salvo',  sp: 10.5, rev: 4.5, turn: 1.2, reload: 11,  mz: [1.2, 4.6], cam: [11, 5.2],   say: 'You have the rocket truck. One press of Fire sends all eight rockets.', n: 8 },
  atgun:    { name: 'anti-tank gun',   wk: 'hat',    mode: 'direct', sp: 0,   rev: 0,   turn: 0.9,  reload: 2.3, mz: [4.6, 1.5], cam: [6.5, 2.6],  say: 'You are on the anti-tank gun. It cannot move, but it kills tanks.' },
  fighter:  { name: 'fighter',         wk: 'hfgun',  mode: 'fly',    sp: 44, rev: 24, turn: 1.25, reload: 0.09, mz: [3, 0], cam: [15, 3.4], say: 'You are flying. Look where you want to go and she follows. W and S are the throttle, Fire shoots the guns. C: flares.', bomb: 0 },
  bomber:   { name: 'bomber',          wk: 'hbomb',  mode: 'fly',    sp: 34, rev: 22, turn: 0.75, reload: 1.5, mz: [3, 0], cam: [27, 7], say: 'You are flying a bomber. Look where you want to go and she follows. The ring on the ground is where a bomb would land: Fire to drop. C: flares.', bomb: 1 },
  attack:   { name: 'ground-attack aircraft', wk: 'hacan', wk2: 'hbomb', mode: 'fly', sp: 38, rev: 22, turn: 1.05, reload: 0.14, mz: [3, 0], cam: [17, 4], say: 'You are flying a ground-attack aircraft. Fire: cannon. Space drops a bomb on the ring. C: flares.', bomb: 2 },
  hbomber:  { name: 'heavy bomber',    wk: 'hbomb',  mode: 'fly',    sp: 30, rev: 20, turn: 0.5, reload: 2.6, mz: [3, 0], cam: [36, 9], say: 'You are flying a heavy bomber. Slow to turn. The ring is where the stick of bombs will fall: Fire to drop four. C: flares.', bomb: 1, stick: 4 },
  jet:      { name: 'jet fighter',     wk: 'hjgun',  wk2: 'haam', mode: 'fly', sp: 82, rev: 44, turn: 1.0, reload: 0.07, mz: [5, 0], cam: [22, 5], say: 'You are flying a jet. Fire: cannon. Put the crosshair on an aircraft and press Space to send a missile after it. C: flares.', bomb: 0, lock: 'air' },
  heli:     { name: 'attack helicopter', wk: 'hhgun', wk2: 'hhrock', mode: 'fly', sp: 27, rev: 0, turn: 1.5, reload: 0.11, mz: [4, -1], cam: [19, 5], say: 'You are flying a helicopter. W and S set your speed, down to a hover. Look up to climb, down to descend. Fire: gun. Space: rockets. C: flares.', bomb: 0, heli: 1 },
  strike:   { name: 'strike fighter', wk: 'hsgun', wk2: 'hagm', wk3: 'hlgb', mode: 'fly', sp: 78, rev: 42, turn: 1.05, reload: 0.07, mz: [5, 0], cam: [23, 5.2], say: 'You are flying a strike fighter. Fire: cannon. Space: a guided missile at whatever you have locked, in the air or on the ground. G: a laser-guided bomb onto the spot you are looking at. C: flares.', bomb: 0, lock: 'any' },
  sfighter: { name: 'stealth fighter', wk: 'hjgun', wk2: 'haam', mode: 'fly', sp: 90, rev: 46, turn: 1.2, reload: 0.07, mz: [5, 0], cam: [22, 5], say: 'You are flying a stealth fighter. Radar and missiles cannot find you until you are close. Fire: cannon. Space: a missile at the aircraft you have locked. C: flares.', bomb: 0, lock: 'air' },
  sbomber:  { name: 'stealth bomber', wk: 'hbomb', wk3: 'hlgb', mode: 'fly', sp: 52, rev: 30, turn: 0.6, reload: 2.4, mz: [3, 0], cam: [34, 8.5], say: 'You are flying a stealth bomber. Radar and missiles cannot find you until you are close. Fire: four bombs on the ring. G: a laser-guided bomb onto the spot you are looking at. C: flares.', bomb: 1, stick: 4 },
  drone:    { name: 'attack drone', wk: '', wk2: 'hagm', wk3: 'hlgb', mode: 'fly', sp: 34, rev: 18, turn: 1.0, reload: 0.5, mz: [3, 0], cam: [15, 3.6], say: 'You are flying a drone by remote control from the airfield. If it is shot down you are back at the airfield, unhurt. Fire or Space: a guided missile at the vehicle you have locked. G: a laser-guided bomb.', bomb: 0, lock: 'veh', remote: 1, nogun: 1 },
  mbt:      { name: 'main battle tank', wk: 'hmbt',  mode: 'direct', sp: 12, rev: 6, turn: 1.1, reload: 2.4, mz: [8.4, 2.6], cam: [12, 4.8], say: 'You have the main battle tank. Fire shoots the gun, Space the machine gun.' },
  destroyer:{ name: 'destroyer',       wk: 'hnav',   mode: 'lob',    sp: 9,  rev: 4,  turn: 0.3, reload: 3.1, mz: [5, 6.5], fw: 15, cam: [40, 21], say: 'You have the destroyer. W and S are the engines, A and D the helm. Aim where the shells should fall and fire.', sea: 1 },
  cruiser:  { name: 'cruiser',         wk: 'hbig',   mode: 'lob',    sp: 7,  rev: 3,  turn: 0.22, reload: 6.2, mz: [7, 7.5], fw: 28, cam: [58, 29], say: 'You have the cruiser. W and S are the engines, A and D the helm. Her guns reach across the strait: aim where the shells should fall.', sea: 1 },
  howitzer: { name: 'heavy howitzer',  wk: 'hhow',   mode: 'lob',    sp: 0,   rev: 0,   turn: 0.6,  reload: 7.2, mz: [4.4, 4.2], cam: [10, 5],     say: 'You are on the howitzer. One shell levels a block. Aim at the ground.' },
};

// What you hold. kind gun = bullets; spread [hip, aimed] in radians; fov = view angle when aiming.
// Every hand weapon comes from arms.js, by its real name. GUNS is what the player holds; each also gets a WEAPONS entry the simulation checks shots against.
export const GUNS = {};
for (const a of ARMS) {
  const F = FAMILIES[a.fam], g = GUNS[a.id] = { id: a.id, name: a.name, short: a.short || a.name, fam: a.fam, year: a.year, from: a.from, cal: a.cal, dmg: a.dmg, rpm: a.rpm, mag: a.mag, reload: a.reload, fov: a.fov, pose: a.pose || F.pose, mdl: a.mdl || a.id };
  if (F.kind) {
    g.kind = F.kind; g.gap = a.rpm ? 60 / a.rpm : 0.6;
    if (F.kind === 'flame') { g.gap = 0.2; g.heavy = 1; }
    else { g.blast = 'b_' + a.id; g.speed = a.speed || 64; g.drop = a.drop || 0; g.size = a.size || (F.kind === 'rocket' ? 1.3 : 1.15); g.homing = a.homing || ''; WEAPONS[g.blast] = { dmg: a.dmg, aoe: a.aoe, cd: F.kind === 'rocket' ? Math.round(a.reload * 6) : a.mag > 1 ? 3 : Math.round(a.reload * 4), mult: a.mult }; HBLAST.push(g.blast); }
  } else {
    g.wk = 'g_' + a.id; g.auto = a.auto !== undefined ? a.auto : F.auto; g.gap = 60 / a.rpm; g.spread = [a.hip, a.ads]; g.kick = a.kick; g.snd = F.snd; g.reach = a.reach;
    if (a.scope || F.scope) g.scope = 1; if (F.pellets) g.pellets = F.pellets; if (a.heavy !== undefined ? a.heavy : F.heavy) g.heavy = 1;
    WEAPONS[g.wk] = { dmg: a.dmg, hero: Math.round(a.dmg * (a.hero || F.hero)), mult: a.mult || F.mult, reach: a.reach }; HGUNS.push(g.wk);
  }
}
// The six soldiers you can be. fa/fb: the families of weapon each may carry first and second; a/b: what they start with;
// extra: rounds carried for a second weapon that is loaded one at a time; kit: what the G key throws or lays.
export const CLASSES = [
  { key: 'rifleman', name: 'Rifleman', fa: ['ar', 'semi', 'bolt'], fb: ['rocket', 'aa', 'gl'], a: 'garand', b: 'bazooka', extra: 4, kit: { frag: 3, smoke: 2 }, desc: 'A rifle and something that kills tanks or aircraft. Good at everything.' },
  { key: 'assault', name: 'Assault', fa: ['smg', 'shotgun', 'ar'], fb: ['shotgun', 'pistol', 'revolver'], a: 'thompson', b: 'm1897', extra: 0, kit: { frag: 4, fire: 2 }, desc: 'Deadly up close: automatic fire, buckshot and fire bottles.' },
  { key: 'gunner', name: 'Gunner', fa: ['mg'], fb: ['mortar', 'gl', 'pistol'], a: 'mg42', b: 'm2mortar', extra: 6, kit: { frag: 2, smoke: 2 }, desc: 'A machine gun, and a mortar that lobs shells where you point.' },
  { key: 'marksman', name: 'Marksman', fa: ['sniper', 'atr', 'bolt'], fb: ['pistol', 'revolver', 'smg'], a: 'm1903a4', b: 'm1911', extra: 0, kit: { frag: 2, smoke: 2 }, desc: 'A scoped rifle that drops a man at any range, or a rifle that holes armour.' },
  { key: 'engineer', name: 'Engineer', fa: ['shotgun', 'smg', 'semi'], fb: ['rocket', 'aa'], a: 'm1carbine', b: 'pzschreck', extra: 5, kit: { sat: 3, mine: 4, atmine: 3 }, desc: 'Demolition charges that level buildings, and mines for men and for tanks.' },
  { key: 'flamer', name: 'Flame trooper', fa: ['flame'], fb: ['pistol', 'revolver', 'shotgun'], a: 'm2flame', b: 'm1911', extra: 0, kit: { fire: 3, at: 2 }, desc: 'A flamethrower that burns out squads and buildings at close range.' },
];
for (const c of CLASSES) { c.g = Object.keys(c.kit)[0]; c.gn = c.kit[c.g]; }
// What a class may carry in a slot, newest last. maxYear limits a campaign battle to what existed.
export function armsFor(c, slot, maxYear) { const fams = slot ? c.fb : c.fa, out = []; for (const f of fams) for (const a of ARMS) if (a.fam === f && (!maxYear || a.year <= maxYear)) out.push(a.id); return out; }
export function pickArms(c, load, maxYear) { const L = load || [], r = []; for (let s = 0; s < 2; s++) { const ok = armsFor(c, s, maxYear), want = L[s] || (s ? c.b : c.a); r.push(ok.indexOf(want) >= 0 ? want : ok.indexOf(s ? c.b : c.a) >= 0 ? (s ? c.b : c.a) : ok[0]); } return r; }

// Battlefields. curve bends the river; bridges are rows of cells; water 0 = dry ground all the way across.
const TECH_ALL = ['at', 'armor', 'fort', 'econ', 'ballistics', 'ammo', 'plating', 'rocketry', 'air', 'modern', 'jets', 'radar', 'precision', 'stealth'];
export const MAPS = {
  valley: { name: 'The Valley', note: 'A winding river, three bridges', curve: 6.2, bridges: [[9, 11], [28, 31], [48, 50]], water: 1, groves: 9, mid: 0 },
  twin:   { name: 'Twin Bridges', note: 'A straight river, two crossings far apart', curve: 0, bridges: [[13, 15], [44, 46]], water: 1, groves: 12, mid: 0 },
  bridge: { name: 'One Bridge', note: 'A single crossing everyone must fight over', curve: -4.5, bridges: [[28, 31]], water: 1, groves: 8, mid: 0 },
  plain:  { name: 'Open Plain', note: 'No river. Nothing between the armies but ground', curve: 0, bridges: [], water: 0, groves: 5, mid: 3 },
  forest: { name: 'Deep Forest', note: 'No river. Woods fill the land between the cities', curve: 0, bridges: [], water: 0, groves: 16, mid: 22 },
  // Battles without cities. sc.sides[0] is the west (you, in a skirmish), sides[1] the east. base: what stands there when the fight starts (see scenario.js);
  // units: who is there; waves: reinforcements [every ticks, how many times, who]; stip: money a second; cap: the most supply they can field.
  coast:  { name: 'The Beach', note: 'You land from the sea against a fortified coast', curve: 0, bridges: [], water: 0, sea: 13, groves: 5, mid: 3,
    sc: { cause: 'the landing at dawn', hold: [1, 10800], sides: [
      { base: 'landing', tech: TECH_ALL, units: { rifle: 9, bazooka: 3, flame: 2, mortar: 2, tank: 2 }, waves: [290, 40, ['rifle', 'tank', 'bazooka', 'rifle', 'flame', 'mortar', 'rifle', 'tank', 'rifle', 'arty']], stip: 4, cap: 80 },
      { base: 'fortline', tech: TECH_ALL, units: { rifle: 6, mortar: 2, atgun: 2, arty: 1 }, stip: 13, cap: 44, stance: 1 }] } },
  trench: { name: 'The Trenches', note: 'Two lines of sandbags, wire and guns across torn ground', curve: 0, bridges: [], water: 0, groves: 2, mid: 0, mud: 1,
    sc: { cause: 'the order to go over the top', sides: [
      { base: 'trench', tech: TECH_ALL, units: { rifle: 10, mortar: 3, flame: 2, bazooka: 2, howitzer: 1, arty: 1 }, stip: 15, cap: 60, mix: 1 },
      { base: 'trench', tech: TECH_ALL, units: { rifle: 10, mortar: 3, flame: 2, bazooka: 2, howitzer: 1, arty: 1 }, stip: 15, cap: 60, mix: 1 }] } },
  steppe: { name: 'Tank Country', note: 'Open steppe. Two armoured columns and nowhere to hide', curve: 0, bridges: [], water: 0, groves: 3, mid: 1,
    sc: { cause: 'the armoured thrust', sides: [
      { base: 'camp', tech: TECH_ALL, units: { tank: 7, heavy: 2, atgun: 3, rifle: 4, arty: 2, rocket: 1, fighter: 2, bomber: 1, attack: 2 }, stip: 22, cap: 82, mix: 2 },
      { base: 'camp', tech: TECH_ALL, units: { tank: 7, heavy: 2, atgun: 3, rifle: 4, arty: 2, rocket: 1, fighter: 2, bomber: 1, attack: 2 }, stip: 22, cap: 82, mix: 2 }] } },
  heights:{ name: 'The Heights', note: 'A fortress on a hill. You have the guns to break it', curve: 0, bridges: [], water: 0, groves: 6, mid: 4, hill: [82, 30, 17, 5.5],
    sc: { cause: 'the order to take the heights', hold: [1, 10800], sides: [
      { base: 'siege', tech: TECH_ALL, units: { rifle: 8, bazooka: 3, mortar: 2, howitzer: 1, arty: 2, tank: 3, heavy: 1, bomber: 2, fighter: 1 }, stip: 14, cap: 70, mix: 0 },
      { base: 'hillfort', tech: TECH_ALL, units: { rifle: 12, atgun: 4, mortar: 4, arty: 2, flame: 2, tank: 2 }, stip: 24, cap: 60, tough: 3, stance: 1 }] } },
  ruins:  { name: 'The Ruined Town', note: 'Street by street through what the shelling left', curve: 0, bridges: [], water: 0, groves: 2, mid: 0, town: 1,
    sc: { cause: 'the fight for the last streets', sides: [
      { base: 'ruins', tech: TECH_ALL, units: { rifle: 12, flame: 3, bazooka: 3, mortar: 2, tank: 2, atgun: 1 }, stip: 16, cap: 62, mix: 1 },
      { base: 'ruins', tech: TECH_ALL, units: { rifle: 12, flame: 3, bazooka: 3, mortar: 2, tank: 2, atgun: 1 }, stip: 16, cap: 62, mix: 1 }] } },
  crossing:{ name: 'The Crossing', note: 'One bridge over the river. West forces it; East holds the far bank', curve: -4.5, bridges: [[28, 31]], water: 1, groves: 7, mid: 2,
    sc: { cause: 'the fight for the bridge', hold: [1, 9000], sides: [
      { base: 'assault', tech: TECH_ALL, units: { rifle: 8, bazooka: 3, flame: 3, mortar: 3, tank: 3, atgun: 2, arty: 1, howitzer: 1, fighter: 1, bomber: 1 }, waves: [320, 26, ['rifle', 'tank', 'rifle', 'bazooka', 'flame', 'rifle', 'mortar', 'arty', 'rifle', 'tank']], stip: 11, cap: 66, mix: 3 },
      { base: 'bridgehead', tech: TECH_ALL, units: { rifle: 13, bazooka: 3, flame: 2, mortar: 3, atgun: 5, arty: 3, howitzer: 1, tank: 3, fighter: 2, attack: 1 }, stip: 24, cap: 66, tough: 1.8, stance: 1, mix: 1 }] } },
  strait: { name: 'The Strait', note: 'Two coasts and the sea between them. Ships, coast guns and aircraft decide it', curve: 0, bridges: [], water: 0, sea2: [35, 68], groves: 4, mid: 0,
    sc: { cause: 'the closing of the strait', sides: [
      { base: 'port', tech: TECH_ALL, units: { rifle: 5, atgun: 1, arty: 1, howitzer: 1, destroyer: 3, cruiser: 1, fighter: 2, bomber: 1, attack: 1, hbomber: 1 }, stip: 24, cap: 66, mix: 4 },
      { base: 'port', tech: TECH_ALL, units: { rifle: 5, atgun: 1, arty: 1, howitzer: 1, destroyer: 3, cruiser: 1, fighter: 2, bomber: 1, attack: 1, hbomber: 1 }, stip: 24, cap: 66, mix: 4 }] } },
};
export const MAP_KEYS = ['coast', 'strait', 'trench', 'steppe', 'heights', 'ruins', 'crossing', 'valley', 'twin', 'bridge', 'plain', 'forest'];
export const LOOK_KEYS = ['dusk', 'summer', 'desert', 'overcast', 'winter', 'night'];
export const LOOK_NAMES = { dusk: 'Dusk', summer: 'Summer noon', desert: 'Desert evening', overcast: 'Grey autumn', winter: 'Winter', night: 'Night' };

// Armies. cloth and paint are the colours of uniforms and vehicles.
export const FACTIONS = {
  west: { cloth: [0.2, 0.235, 0.105], paint: [0.56, 0.47, 0.31] },
  east: { cloth: [0.1, 0.15, 0.27], paint: [0.3, 0.37, 0.48] },
  uk:   { cloth: [0.31, 0.26, 0.13], paint: [0.52, 0.44, 0.27] },
  ussr: { cloth: [0.26, 0.24, 0.12], paint: [0.2, 0.27, 0.15] },
  us:   { cloth: [0.19, 0.21, 0.1], paint: [0.24, 0.28, 0.16] },
  ger:  { cloth: [0.2, 0.22, 0.21], paint: [0.33, 0.34, 0.32] },
  fr:   { cloth: [0.17, 0.21, 0.3], paint: [0.3, 0.36, 0.3] },
  it:   { cloth: [0.22, 0.25, 0.2], paint: [0.42, 0.4, 0.3] },
  pol:  { cloth: [0.27, 0.25, 0.17], paint: [0.3, 0.32, 0.22] },
};

// What each army calls its machines. The kind of unit is the same for every side; the name on it is that army's own.
// The two invented powers of a skirmish field American (west) and Soviet (east) equipment.
const KIT_US = { tank: 'M4 Sherman', heavy: 'M26 Pershing', mbt: 'M1 Abrams', atgun: 'M1 57 mm gun', arty: 'M2A1 105 mm howitzer', howitzer: 'M1 155 mm Long Tom', rocket: 'T27 Xylophone', fighter: 'P-51 Mustang', attack: 'P-47 Thunderbolt', bomber: 'B-25 Mitchell', hbomber: 'B-17 Flying Fortress', jet: 'F-16 Fighting Falcon', heli: 'AH-64 Apache', strike: 'F-15E Strike Eagle', sfighter: 'F-22 Raptor', sbomber: 'B-2 Spirit', drone: 'MQ-9 Reaper', destroyer: 'Fletcher-class destroyer', cruiser: 'Cleveland-class cruiser' };
const KIT_SU = { tank: 'T-34', heavy: 'IS-2', mbt: 'T-72', atgun: 'ZiS-3', arty: 'M-30 howitzer', howitzer: 'ML-20 gun-howitzer', rocket: 'BM-13 Katyusha', fighter: 'Yak-9', attack: 'Il-2 Sturmovik', bomber: 'Pe-2', hbomber: 'Pe-8', jet: 'MiG-29', heli: 'Mi-24', strike: 'Su-34', sfighter: 'Su-57', sbomber: 'PAK DA', drone: 'Orion', destroyer: 'Gnevny-class destroyer', cruiser: 'Kirov-class cruiser' };
export const KIT = {
  west: KIT_US, us: KIT_US, east: KIT_SU, ussr: KIT_SU,
  ger: { strike: 'Tornado IDS', sfighter: 'F-35A Lightning II', drone: 'Heron TP', tank: 'Panzer IV', heavy: 'Tiger I', mbt: 'Leopard 2', atgun: 'Pak 40', arty: 'leFH 18', howitzer: 'sFH 18', rocket: 'Panzerwerfer 42', fighter: 'Messerschmitt Bf 109', attack: 'Junkers Ju 87 Stuka', bomber: 'Junkers Ju 88', hbomber: 'Heinkel He 177', jet: 'Eurofighter Typhoon', heli: 'Eurocopter Tiger', destroyer: 'Zerstörer 1936', cruiser: 'Admiral Hipper-class cruiser' },
  uk:  { strike: 'Tornado GR4', sfighter: 'F-35B Lightning', drone: 'Protector RG1', tank: 'Cromwell', heavy: 'Churchill', mbt: 'Challenger 2', atgun: 'QF 6-pounder', arty: 'QF 25-pounder', howitzer: 'BL 5.5-inch gun', rocket: 'Land Mattress', fighter: 'Supermarine Spitfire', attack: 'Hawker Typhoon', bomber: 'de Havilland Mosquito', hbomber: 'Avro Lancaster', jet: 'Harrier', heli: 'Apache AH1', destroyer: 'Tribal-class destroyer', cruiser: 'Town-class cruiser' },
  fr:  { strike: 'Mirage 2000D', drone: 'MQ-9 Reaper', tank: 'SOMUA S35', heavy: 'Char B1', mbt: 'Leclerc', atgun: '47 mm APX', arty: 'Canon de 75', howitzer: 'Canon de 155 GPF', fighter: 'Dewoitine D.520', attack: 'Breguet 693', bomber: 'LeO 451', hbomber: 'Farman F.222', jet: 'Dassault Rafale', heli: 'Eurocopter Tigre', destroyer: 'Le Fantasque-class destroyer', cruiser: 'La Galissonnière-class cruiser' },
  it:  { strike: 'Tornado IDS', sfighter: 'F-35A Lightning II', drone: 'MQ-9 Reaper', tank: 'M13/40', heavy: 'P26/40', mbt: 'Ariete', atgun: 'Cannone da 47/32', arty: 'Obice da 75/18', howitzer: 'Cannone da 149/40', fighter: 'Macchi C.202', attack: 'Breda Ba.65', bomber: 'SM.79 Sparviero', hbomber: 'Piaggio P.108', jet: 'Eurofighter Typhoon', heli: 'A129 Mangusta', destroyer: 'Soldati-class destroyer', cruiser: 'Zara-class cruiser' },
  pol: { strike: 'Su-22', sfighter: 'F-35A Lightning II', drone: 'Bayraktar TB2', tank: '7TP', mbt: 'PT-91 Twardy', atgun: 'Bofors wz. 36', arty: 'Armata wz. 97', howitzer: 'Haubica wz. 17', fighter: 'PZL P.11', attack: 'PZL.23 Karaś', bomber: 'PZL.37 Łoś', jet: 'MiG-29', heli: 'Mi-24', destroyer: 'Wicher-class destroyer' },
};
// The name an army gives one of its units, or the plain name of the kind when it has none of its own.
export function unitName(t, fac) { const k = KIT[fac]; return (k && k[t]) || (U[t] ? U[t].name : t); }

// The campaign: eight battles of the Second World War in the order they were fought. me = which bank you hold (0 west, 1 east).
// hold = minutes you must survive; ban = research neither side has (ban0/ban1 for one side); hc = economy [yours, theirs]; mix = what each staff favours.
export const MISSIONS = [
  { id: 'alamein', name: 'El Alamein', date: '23 October 1942', place: 'Egypt', map: 'plain', look: 'desert', me: 1, you: 'uk', foe: 'ger', youName: 'Eighth Army', foeName: 'Panzer Army', hc: [1.05, 1.05], mix: [3, 2], tough: [1, 3], ban: ['nuclear'],
    goal: 'Break the Axis line: destroy every position.', brief: 'For months the Panzer Army Africa has stood sixty miles from Alexandria. Tonight General Montgomery\'s Eighth Army opens its offensive with nearly nine hundred guns. Break the line.',
    after: 'After twelve days of fighting the Axis army began its retreat on 4 November 1942. It was the turning point of the war in North Africa.' },
  { id: 'stalingrad', name: 'Stalingrad', date: 'October 1942', place: 'Soviet Union', map: 'plain', look: 'winter', me: 1, you: 'ussr', foe: 'ger', youName: '62nd Army', foeName: 'Sixth Army', hc: [1, 1.25], mix: [1, 0], tough: [1.3, 1], ban: ['nuclear', 'rocketry', 'air'], hold: 8, damage: 0.5,
    goal: 'Hold the city for eight minutes.', brief: 'The German Sixth Army has driven the Soviet 62nd Army back to a strip of ruined factories along the Volga. General Chuikov\'s orders are to hold whatever the cost while a counter-offensive is prepared. The city is already burning. Hold it.',
    after: 'On 19 November 1942 Operation Uranus encircled the Sixth Army. Its last troops surrendered on 2 February 1943.' },
  { id: 'kursk', name: 'Prokhorovka', date: '12 July 1943', place: 'Kursk, Soviet Union', map: 'plain', look: 'summer', me: 1, you: 'ussr', foe: 'ger', youName: '5th Guards Tank', foeName: 'Panzer Corps', hc: [1.1, 1.1], mix: [2, 2], ban: ['nuclear'],
    goal: 'Win the tank battle: destroy every enemy position.', brief: 'A week into the German offensive at Kursk, a panzer corps is pushing for the town of Prokhorovka. The 5th Guards Tank Army is sent straight at it across open fields. Hundreds of tanks will meet at close range. Both staffs build armour first.',
    after: 'Both sides lost heavily and the German advance stopped. Within days the offensive was called off, and the Red Army kept the initiative for the rest of the war.' },
  { id: 'cassino', name: 'Monte Cassino', date: '11 May 1944', place: 'Italy', map: 'heights', look: 'summer', me: 0, you: 'uk', foe: 'ger', youName: 'Eighth Army', foeName: 'Gustav Line', hc: [1, 1], mix: [3, 0], ban: ['nuclear'],
    goal: 'Take the heights before the garrison is relieved.', brief: 'For four months the Gustav Line has stopped the Allied advance on Rome at the hill of Monte Cassino. Three assaults have failed. Tonight sixteen hundred guns open the fourth. You have the artillery; the paratroopers on the hill have the walls. Break them before help reaches them.',
    after: 'Polish troops raised their flag over the ruins of the abbey on 18 May 1944. Rome fell on 4 June.' },
  { id: 'normandy', name: 'Omaha Beach', date: '6 June 1944', place: 'Normandy, France', map: 'coast', look: 'overcast', me: 0, you: 'us', foe: 'ger', youName: 'V Corps', foeName: 'Atlantic Wall', hc: [1, 1], mix: [1, 0], ban: ['nuclear'],
    goal: 'Get off the beach and break the coastal defences before the counter-attack.', brief: 'At half past six the ramps go down on a five-mile beach under the bluffs. The bombers missed. The bunkers are intact, the wire is uncut, and the tide is coming in behind you. More men land every half minute. Get them off the sand and through the wall.',
    after: 'By nightfall 34,000 men were ashore at Omaha, at a cost of some 2,400 casualties. Within a week the five beaches were one front.' },
  { id: 'arnhem', name: 'Arnhem', date: '17 September 1944', place: 'The Netherlands', map: 'bridge', look: 'overcast', me: 0, you: 'uk', foe: 'ger', youName: '1st Airborne', foeName: 'Panzer Corps', hc: [0.95, 1.3], mix: [1, 2], tough: [1, 1], ban: ['nuclear', 'rocketry', 'air'], ban0: ['armor'], hold: 7,
    goal: 'Hold your end of the bridge for seven minutes.', brief: 'Operation Market Garden has dropped the British 1st Airborne Division behind German lines to seize the Rhine bridge at Arnhem. Only one battalion group under Lieutenant-Colonel John Frost reaches it. You have rifles and anti-tank weapons, no tanks and no heavy guns, and armour is coming. Hold until relieved.',
    after: 'Frost\'s men held their end of the bridge for nearly four days before they were overrun on 21 September 1944. The relief column never reached them.' },
  { id: 'bastogne', name: 'Bastogne', date: '20 December 1944', place: 'Belgium', map: 'forest', look: 'winter', me: 0, you: 'us', foe: 'ger', youName: '101st Airborne', foeName: 'Panzer Corps', hc: [1, 1.5], mix: [3, 2], tough: [1.3, 1], ban: ['nuclear', 'rocketry', 'air'], hold: 8,
    goal: 'Hold the town for eight minutes.', brief: 'The German offensive in the Ardennes has surrounded the crossroads town of Bastogne, held by the US 101st Airborne Division and part of the 10th Armored. Asked to surrender on 22 December, General McAuliffe answers with one word: "Nuts!" Hold the town.',
    after: 'On 26 December 1944 tanks of General Patton\'s Third Army broke through to the town. The siege was over and the offensive failed.' },
  { id: 'remagen', name: 'Remagen', date: '7 March 1945', place: 'Germany', map: 'bridge', look: 'overcast', me: 0, you: 'us', foe: 'ger', youName: '9th Armored', foeName: 'Rhine defences', hc: [1.05, 1], mix: [2, 1], tough: [1, 2.8], ban: ['nuclear'],
    goal: 'Cross the bridge and destroy every position beyond it.', brief: 'Troops of the US 9th Armored Division reach the Rhine and find the Ludendorff railway bridge still standing. The German demolition charges have failed to bring it down. Get across before they try again.',
    after: 'The first Americans crossed that afternoon, the first Allied troops over the Rhine. The damaged bridge collapsed ten days later, but the bridgehead held.' },
];
for (const m of MISSIONS) m.ban = (m.ban || []).concat(['modern', 'jets', 'radar', 'precision', 'stealth']);          // the campaign is 1942 to 1945

export const HERO = {
  hp: 100, regenAfter: 55, regen: 1.1, respawn: 50,      // ticks; regen is per tick
  dodge: 0.3,                // chance an aimed shot at a player actually lands
  strikeCd: 500, strikeShells: 9, strikeLead: 34,
  airCd: 900, airBombs: 8, airLead: 62, airFirst: 450,   // bombers: reload, bombs in the stick, ticks until the first lands, earliest use after war starts
  moveCd: 300,               // how often you may jump to another squad while alive
  holdNuke: 400,             // the staff keeps an armed missile this long for the player to aim
  enterDist: 3.2,
  mineMax: 10, mineArm: 20, throwReach: 16,   // mines one player may have buried; ticks before a mine is live; how far (units) a thrown thing may land
  followDist: 11, followMax: 6, orderHold: 900,   // squads within this many units answer 'follow me' (up to followMax); an order to hold a point lasts orderHold ticks
};

export const ICBM = {
  cost: 1200, time: 600, flight: 220, reentry: 50,     // ticks
  bFull: 3200, bEdge: 500, bInner: 7, bOuter: 24,      // damage to buildings by distance
  uFull: 1500, uInner: 6, uOuter: 20,                  // damage to units by distance
  shieldRange: 30, shieldReload: 400, shieldChance: 0.72,
};

// Buildings. w/h in cells, time in seconds, power >0 makes / <0 uses, income per second.
// levels[] override fields for upgrade tiers 2 and 3 (index 1 and 2).
export const B = {
  hall: { name: 'City Hall', cat: 'city', w: 3, h: 3, cost: 0, hp: 4500, time: 1, power: 12, pop: 12, tax: 5, fixed: true,
    desc: 'Your seat of government. If it falls you can no longer build.' },
  house: { name: 'Housing', cat: 'city', w: 2, h: 2, cost: 120, hp: 500, time: 7, power: -2, pop: 12, tax: 0.7, road: true,
    levels: [null, { name: 'Apartments', cost: 200, hp: 850, pop: 26, tax: 1.3, power: -4 }, { name: 'Residential Tower', cost: 380, hp: 1300, pop: 46, tax: 2.1, power: -7 }],
    desc: 'Homes for workers and recruits. More people means a bigger army.' },
  market: { name: 'Market', cat: 'city', w: 2, h: 2, cost: 220, hp: 600, time: 9, power: -3, jobs: 8, income: 2.6, road: true,
    levels: [null, { name: 'Office Block', cost: 340, hp: 950, jobs: 14, income: 4.6, power: -6 }, { name: 'Trade Tower', cost: 600, hp: 1400, jobs: 22, income: 7.0, power: -10 }],
    desc: 'Earns money. Needs workers and power.' },
  plant: { name: 'Power Plant', cat: 'city', w: 3, h: 3, cost: 300, hp: 1000, time: 11, power: 40, jobs: 4, road: true,
    levels: [null, { name: 'Power Station', cost: 380, hp: 1400, power: 75, jobs: 6 }, { name: 'Grid Station', cost: 520, hp: 1900, power: 120, jobs: 8 }],
    desc: 'Powers the city. Short on power, everything slows.' },
  factory: { name: 'Factory', cat: 'city', w: 3, h: 2, cost: 380, hp: 1100, time: 12, power: -8, jobs: 12, income: 4.8, road: true,
    desc: 'Heavy industry. Strong income, hungry for workers.' },
  lab: { name: 'Research Lab', cat: 'city', w: 2, h: 2, cost: 400, hp: 650, time: 14, power: -6, jobs: 6, road: true,
    desc: 'Develops new weapons. A second lab speeds research by half.' },
  barracks: { name: 'Barracks', cat: 'mil', w: 2, h: 2, cost: 260, hp: 950, time: 10, power: -2, jobs: 2, road: true,
    desc: 'Trains rifle squads and bazooka teams.' },
  warfactory: { name: 'War Factory', cat: 'mil', w: 3, h: 3, cost: 650, hp: 1700, time: 18, power: -10, jobs: 8, road: true, req: 'armor',
    desc: 'Builds tanks, artillery and rocket launchers.' },
  silo: { name: 'Missile Silo', cat: 'mil', w: 3, h: 3, cost: 1500, hp: 2000, time: 30, power: -15, jobs: 6, road: true, req: 'nuclear',
    desc: 'Builds and launches ICBMs. One missile can erase a district.' },
  turret: { name: 'Gun Turret', cat: 'def', w: 1, h: 1, cost: 160, hp: 650, time: 7, power: -1, weapon: 'turret',
    desc: 'Machine-gun nest. Shreds infantry, useless against armour.' },
  cannon: { name: 'Cannon Bunker', cat: 'def', w: 1, h: 1, cost: 300, hp: 900, time: 10, power: -2, weapon: 'cannon', req: 'at',
    desc: 'Anti-tank gun in concrete. Stops vehicles.' },
  battery: { name: 'Gun Battery', cat: 'def', w: 2, h: 2, cost: 560, hp: 1500, time: 16, power: -4, weapon: 'battery', req: 'ballistics',
    desc: 'A heavy cannon in a concrete pit. Shells anything that comes within reach of the city.' },
  // field works. hq: a command post (lose them all and you can build nothing more); prop: an obstacle that does not count as a position
  camp:  { name: 'Field Headquarters', cat: 'field', w: 2, h: 2, cost: 700, hp: 2600, time: 14, power: 8, pop: 10, hq: 1, field: 1,
    desc: 'Tents, radio and maps. The heart of an army in the field.' },
  depot: { name: 'Supply Dump', cat: 'field', w: 2, h: 2, cost: 320, hp: 1000, time: 9, power: 0, income: 6, field: 1,
    desc: 'Fuel, shells and rations. Keeps the money and the reinforcements coming.' },
  wall:  { name: 'Sandbag Wall', cat: 'def', w: 1, h: 1, cost: 30, hp: 600, time: 2, power: 0, prop: 1,
    desc: 'Stops bullets and blocks the way. Cheap.' },
  wire:  { name: 'Barbed Wire', cat: 'def', w: 1, h: 1, cost: 15, hp: 160, time: 1, power: 0, prop: 1,
    desc: 'Nobody walks through it. Tanks and shells clear it.' },
  ruin:  { name: 'Ruin', cat: 'field', w: 2, h: 2, cost: 0, hp: 700, time: 1, power: 0, prop: 1, fixed: true,
    desc: 'What is left of a house. Good cover.' },
  airfield: { name: 'Airfield', cat: 'mil', w: 3, h: 3, cost: 700, hp: 1500, time: 18, power: -8, jobs: 6, req: 'air', field: 1,
    desc: 'Builds and services fighters and bombers. Walk up to it to fly one yourself.' },
  flak: { name: 'Flak Gun', cat: 'def', w: 1, h: 1, cost: 240, hp: 700, time: 8, power: -1, weapon: 'flak', req: 'air',
    desc: 'Anti-aircraft gun. The only thing on the ground that reliably brings a plane down.' },
  sam: { name: 'SAM Launcher', cat: 'def', w: 1, h: 1, cost: 520, hp: 600, time: 12, power: -2, weapon: 'sam', req: 'jets',
    desc: 'Guided anti-aircraft missiles. Short-sighted on its own; with a Radar Station it reaches most of the field. Cannot lock a stealth aircraft until it is close.' },
  radar: { name: 'Radar Station', cat: 'def', w: 2, h: 2, cost: 460, hp: 800, time: 14, power: -4, jobs: 2, req: 'radar', radar: 1,
    desc: 'Puts every enemy aircraft on your scope and map, lets your missiles lock from far off and triples the reach of SAM Launchers. Stealth aircraft stay hidden.' },
  shipyard: { name: 'Shipyard', cat: 'mil', w: 3, h: 3, cost: 800, hp: 1800, time: 20, power: -8, jobs: 8, field: 1, fixed: true,
    desc: 'Builds warships. Walk up to it to take command of one.' },
  shield: { name: 'Interceptor Battery', cat: 'def', w: 2, h: 2, cost: 520, hp: 750, time: 14, power: -8, req: 'rocketry',
    desc: 'Shoots down incoming ICBMs aimed near it. One shot, then a long reload.' },
};
export const BUILD_ORDER = ['house', 'market', 'plant', 'factory', 'lab', 'barracks', 'warfactory', 'silo', 'airfield', 'turret', 'cannon', 'battery', 'flak', 'sam', 'radar', 'shield', 'wall', 'wire', 'depot', 'camp'];

// Units. speed in world units per second, time in seconds, sup = army supply used.
export const U = {
  rifle:   { name: 'Rifle Squad',     cls: 'inf', from: 'barracks',   cost: 60,  sup: 1, hp: 120, speed: 1.25, r: 0.75, time: 6,  weapon: 'rifle',
    desc: 'Cheap infantry. Good against other infantry.' },
  bazooka: { name: 'Bazooka Team',    cls: 'inf', from: 'barracks',   cost: 110, sup: 1, hp: 100, speed: 1.15, r: 0.75, time: 8,  weapon: 'bazooka', req: 'at',
    desc: 'Tank hunters. Rockets hurt vehicles and buildings.' },
  tank:    { name: 'Battle Tank', mg: 'tmg',     cls: 'veh', from: 'warfactory', cost: 300, sup: 3, hp: 700, speed: 1.55, r: 1.15, time: 14, weapon: 'tank', req: 'armor',
    desc: 'Armoured all-rounder. The backbone of an assault.' },
  arty:    { name: 'Artillery',       cls: 'veh', from: 'warfactory', cost: 380, sup: 3, hp: 300, speed: 1.2, r: 1.15, time: 18, weapon: 'arty', req: 'ballistics',
    desc: 'Shells a city from far outside turret range. Fragile up close.' },
  rocket:  { name: 'Rocket Launcher', cls: 'veh', from: 'warfactory', cost: 520, sup: 4, hp: 320, speed: 1.45, r: 1.15, time: 22, weapon: 'rocket', req: 'rocketry',
    desc: 'Fires a six-rocket salvo that flattens an area.' },
};
Object.assign(U, {
  flame:    { name: 'Flamethrower Team', cls: 'inf', from: 'barracks',   cost: 130, sup: 1, hp: 110, speed: 1.15, r: 0.75, time: 8,  weapon: 'flame', req: 'at',
    desc: 'Burns infantry and buildings at very close range.' },
  mortar:   { name: 'Mortar Team',       cls: 'inf', from: 'barracks',   cost: 120, sup: 1, hp: 90,  speed: 1.1,  r: 0.75, time: 8,  weapon: 'mortar', req: 'at',
    desc: 'Lobs small shells over walls and across the river.' },
  atgun:    { name: 'Anti-tank Gun',     cls: 'veh', from: 'warfactory', cost: 220, sup: 2, hp: 300, speed: 0.95, r: 1.0,  time: 11, weapon: 'atgun', req: 'armor',
    desc: 'A long cannon on wheels. Outranges tanks and punches through them.' },
  heavy:    { name: 'Heavy Tank', mg: 'tmg',        cls: 'veh', from: 'warfactory', cost: 560, sup: 5, hp: 1500, speed: 1.05, r: 1.3, time: 22, weapon: 'heavy', req: 'plating',
    desc: 'Twice the armour of a battle tank and a bigger gun. Slow.' },
  howitzer: { name: 'Heavy Howitzer',    cls: 'veh', from: 'warfactory', cost: 540, sup: 4, hp: 280, speed: 0.85, r: 1.15, time: 22, weapon: 'howitzer', req: 'ballistics',
    desc: 'The biggest gun in the valley. Each shell flattens a block.' },
});
Object.assign(U, {
  fighter:  { name: 'Fighter',   cls: 'air',  from: 'airfield', cost: 260, sup: 2, hp: 300, speed: 5.4, r: 1.2, time: 12, weapon: 'fgun',  req: 'air', alt: 16,
    desc: 'Hunts aircraft and strafes troops in the open.' },
  bomber:   { name: 'Bomber',    cls: 'air',  from: 'airfield', cost: 440, sup: 3, hp: 560, speed: 3.9, r: 1.6, time: 18, weapon: 'bombs', req: 'air', alt: 21, role: 'bomber', wide: 1,
    desc: 'Flies over a building and drops a stick of bombs on it.' },
  attack:   { name: 'Ground-attack Aircraft', cls: 'air', from: 'airfield', cost: 340, sup: 2, hp: 420, speed: 4.6, r: 1.4, time: 14, weapon: 'acannon', req: 'air', alt: 13, role: 'attack',
              desc: 'Hunts tanks and guns with its cannon.' },
  hbomber:  { name: 'Heavy Bomber', cls: 'air', from: 'airfield', cost: 760, sup: 5, hp: 1020, speed: 3.3, r: 2.4, time: 26, weapon: 'hbombs', req: 'air', alt: 26, role: 'bomber', nb: 6, slow: 1,
              desc: 'Four engines and six bombs a pass. Hard to bring down.' },
  jet:      { name: 'Jet Fighter', cls: 'air', from: 'airfield', cost: 620, sup: 3, hp: 460, speed: 8.5, r: 1.4, time: 18, weapon: 'jmis', req: 'jets', alt: 22, role: 'fighter', wide: 1,
              desc: 'Twice as fast as anything with a propeller. Guided missiles for aircraft and armour.' },
  heli:     { name: 'Attack Helicopter', cls: 'air', from: 'airfield', cost: 560, sup: 3, hp: 620, speed: 2.6, r: 1.6, time: 18, weapon: 'hrockets', req: 'jets', alt: 7, role: 'attack',
              desc: 'Flies low and slow over the battle, firing rockets.' },
  strike:   { name: 'Strike Fighter', cls: 'air', from: 'airfield', cost: 780, sup: 3, hp: 540, speed: 7.8, r: 1.5, time: 20, weapon: 'agm', req: 'precision', alt: 20, role: 'attack', wide: 1,
              desc: 'A fast two-seat jet with guided missiles for tanks, ships and buildings.' },
  sfighter: { name: 'Stealth Fighter', cls: 'air', from: 'airfield', cost: 920, sup: 3, hp: 440, speed: 9, r: 1.4, time: 22, weapon: 'jmis', req: 'stealth', alt: 24, role: 'fighter', wide: 1, stealth: 1,
              desc: 'Radar and missiles cannot find it until it is close. Hunts aircraft.' },
  sbomber:  { name: 'Stealth Bomber', cls: 'air', from: 'airfield', cost: 1250, sup: 5, hp: 820, speed: 5.2, r: 2.6, time: 30, weapon: 'hbombs', req: 'stealth', alt: 30, role: 'bomber', nb: 6, slow: 1, stealth: 1,
              desc: 'A flying wing that radar cannot see. Six bombs a pass.' },
  drone:    { name: 'Attack Drone', cls: 'air', from: 'airfield', cost: 380, sup: 1, hp: 190, speed: 3.3, r: 1.1, time: 12, weapon: 'agm', req: 'precision', alt: 18, role: 'attack',
              desc: 'Slow, cheap and unmanned. Circles the battle with guided missiles.' },
  mbt:      { name: 'Main Battle Tank', mg: 'tmg', cls: 'veh', from: 'warfactory', cost: 800, sup: 5, hp: 2000, speed: 1.75, r: 1.25, time: 22, weapon: 'mbt', req: 'modern',
              desc: 'Composite armour and a smooth-bore gun that outranges every older tank.' },
  destroyer:{ name: 'Destroyer', cls: 'ship', from: 'shipyard', cost: 420, sup: 3, hp: 900, speed: 1.9, r: 2.2, time: 18, weapon: 'navgun',
    desc: 'A fast warship. Shells the coast and anything afloat.' },
  cruiser:  { name: 'Cruiser',   cls: 'ship', from: 'shipyard', cost: 820, sup: 5, hp: 2200, speed: 1.4, r: 3, time: 30, weapon: 'bigguns', req: 'ballistics',
    desc: 'Heavy guns that reach far inland, and the armour to stay in the fight.' },
});
// A 1v1 is a duel: two players, a headquarters each, the heavy weapons of the kinds they chose and nothing else.
// g ground, a air, s sea. Machines wait for a player; a destroyed one is replaced at its base after `restock` ticks.
export const DUEL = {
  g: [['tank', 2], ['heavy', 1], ['mbt', 1], ['atgun', 1], ['arty', 1], ['howitzer', 1], ['rocket', 1]],
  a: [['fighter', 2], ['attack', 1], ['bomber', 1], ['hbomber', 1], ['jet', 1], ['heli', 1], ['strike', 1], ['sfighter', 1], ['sbomber', 1], ['drone', 1]],
  s: [['destroyer', 2], ['cruiser', 1]],
  cpu: { g: ['tank', 'heavy', 'mbt', 'rocket', 'tank', 'arty'], a: ['fighter', 'attack', 'bomber', 'jet', 'strike', 'heli', 'sfighter', 'hbomber', 'drone', 'sbomber'], s: ['destroyer', 'cruiser'] },      // what the computer takes, in turn, when it stands in for a player
  hq: 6000, time: 7200, restock: 200, cpuWait: 60, cpuIdle: 450,
  maps: ['steppe', 'valley', 'twin', 'bridge', 'plain', 'forest', 'trench'],
  names: { g: 'Ground', a: 'Air', s: 'Sea' },
};
export function duelKinds(v) { const k = String(v || ''); let out = ''; for (const c of 'gas') if (k.indexOf(c) >= 0) out += c; return out || 'ga'; }
export function duelMap(map, kinds) { return kinds.indexOf('s') >= 0 ? 'strait' : DUEL.maps.indexOf(map) >= 0 ? map : 'steppe'; }      // ships need the strait; the other prepared battlefields are built for armies
export const BOT = { cls: 'inf', speed: 1.45, r: 0.3, weapon: 'botgun' };      // how a computer soldier moves and fights
U.hero = { name: 'Soldier', cls: 'inf', cost: 0, sup: 0, hp: 100, speed: 0, r: 0.3, time: 0, weapon: 'rifle', desc: 'A player.' };
export const UNIT_ORDER = ['rifle', 'bazooka', 'tank', 'arty', 'rocket'];

// Research. time in seconds.
export const TECH = {
  at:         { name: 'Anti-Tank Weapons',  cost: 200,  time: 20, desc: 'Unlocks Bazooka, Flamethrower and Mortar Teams and Cannon Bunkers.' },
  armor:      { name: 'Mechanised Warfare', cost: 350,  time: 28, desc: 'Unlocks the War Factory, Battle Tanks and Anti-tank Guns.' },
  fort:       { name: 'Fortification',      cost: 300,  time: 26, desc: 'All your buildings gain 30% strength.' },
  econ:       { name: 'Automation',         cost: 350,  time: 28, desc: 'All income rises by 20%.' },
  ballistics: { name: 'Heavy Ordnance',     cost: 400,  time: 32, req: 'armor', desc: 'Unlocks Artillery, Heavy Howitzers and Gun Batteries.' },
  ammo:       { name: 'Advanced Munitions', cost: 400,  time: 32, req: 'at', desc: 'Your troops and vehicles deal 20% more damage.' },
  plating:    { name: 'Composite Plating',  cost: 350,  time: 30, req: 'armor', desc: 'Vehicles gain 25% strength. Unlocks Heavy Tanks.' },
  rocketry:   { name: 'Rocketry',           cost: 500,  time: 38, req: 'ballistics', desc: 'Unlocks Rocket Launchers and Interceptor Batteries.' },
  air:        { name: 'Aviation',           cost: 380,  time: 30, req: 'armor', desc: 'Unlocks the Airfield, Fighters, Ground-attack Aircraft, Bombers, Heavy Bombers and Flak Guns.' },
  modern:     { name: 'Modern Armour',      cost: 520,  time: 36, req: 'plating', desc: 'Unlocks the Main Battle Tank.' },
  jets:       { name: 'Jet Age',            cost: 560,  time: 38, req: 'air', desc: 'Unlocks Jet Fighters, Attack Helicopters and SAM Launchers.' },
  radar:      { name: 'Radar',              cost: 420,  time: 30, req: 'air', desc: 'Unlocks the Radar Station: enemy aircraft on your scope and map, and long reach for SAM Launchers.' },
  precision:  { name: 'Precision Weapons',  cost: 620,  time: 40, req: 'jets', desc: 'Unlocks the Strike Fighter and the Attack Drone, with guided missiles and laser-guided bombs.' },
  stealth:    { name: 'Stealth',            cost: 760,  time: 46, req: 'jets', desc: 'Unlocks the Stealth Fighter and the Stealth Bomber, which radar and missiles cannot find until they are close.' },
  nuclear:    { name: 'Strategic Missiles', cost: 1000, time: 65, req: 'rocketry', desc: 'Unlocks the Missile Silo and the ICBM.' },
};
export const TECH_ORDER = ['at', 'armor', 'fort', 'econ', 'ballistics', 'ammo', 'plating', 'air', 'radar', 'modern', 'jets', 'precision', 'stealth', 'rocketry', 'nuclear'];

// The political phase. {them} is the other city. Each option: label, t = tension change,
// m = money, eco = 90 s of +15% income, troops = free rifle squads, rs = seconds of research done for you.
export const CRISES = [
  { title: 'The River Dam', text: '{them} accuses your engineers of holding back the river that splits the valley. Their mills have stopped.',
    opts: [{ label: 'Open the sluices', t: -8, m: -100 }, { label: 'Ask for arbitration', t: 3 }, { label: 'Seize the dam', t: 12, m: 260 }] },
  { title: 'Shots on the North Bridge', text: 'A night patrol exchanged fire with {them} border guards. One of theirs is wounded. Both sides say the other fired first.',
    opts: [{ label: 'Apologise and pay', t: -9, m: -140 }, { label: 'Deny everything', t: 4 }, { label: 'Call up the reserves', t: 11, troops: 2 }] },
  { title: 'The Tariff War', text: '{them} merchants are selling below cost in your markets, and your shopkeepers are in the street.',
    opts: [{ label: 'Sign a trade pact', t: -7, eco: 1 }, { label: 'Raise tariffs', t: 4, m: 150 }, { label: 'Close the bridges to trade', t: 12, m: 340 }] },
  { title: 'A Spy in City Hall', text: 'Counter-intelligence caught a clerk photographing defence plans for {them}.',
    opts: [{ label: 'Quiet prisoner swap', t: -6 }, { label: 'Public trial', t: 5, m: 90 }, { label: 'Steal their research', t: 11, rs: 14 }] },
  { title: 'The Refugee Column', text: 'Hundreds of families from {them} are wading the river to reach your side.',
    opts: [{ label: 'Send them home with aid', t: -7, m: -120 }, { label: 'Open the gates', t: 4, eco: 1 }, { label: 'Arm the willing', t: 11, troops: 2 }] },
  { title: 'The Rocket Test', text: '{them} fired a test rocket that came down in the river, a stone\'s throw from your waterfront.',
    opts: [{ label: 'Invite inspectors', t: -6 }, { label: 'Lodge a protest', t: 3 }, { label: 'Fire one back', t: 12, rs: 10 }] },
  { title: 'The Border Vote', text: 'A riverside district has voted to join {them}. Or so {them} says. Your ballot boxes tell another story.',
    opts: [{ label: 'Offer a joint recount', t: -8, m: -90 }, { label: 'Annul the vote', t: 4 }, { label: 'Send in the garrison', t: 12, m: 200 }] },
  { title: 'The Bomb on Market Street', text: 'A car bomb outside City Hall. Nobody was killed. The detonator was made in {them}.',
    opts: [{ label: 'Blame extremists', t: -5 }, { label: 'Expel their ambassador', t: 5 }, { label: 'Promise retaliation', t: 14, troops: 1 }] },
];

// Where this page lives, for invite links. Update it if the game is ever published somewhere else.
export const PAGE_URL = 'https://claude.ai/artifact/VgZfRpKrnwp1pgpVgVrGmp';

export const CITY_NAMES = ['Harlow', 'Vantar', 'Kessel', 'Ostrava', 'Meridia', 'Calder', 'Novik', 'Brannoch', 'Sable Point', 'Arden', 'Tessaly', 'Corvane'];
