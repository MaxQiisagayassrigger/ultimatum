// game/main.js — starts everything and runs the clock: the war advances ten ticks a second, you move and see at full frame rate.

import { DT, HERO, WORLD_W, WORLD_H, MAP_KEYS, LOOK_KEYS, MISSIONS, MAPS, DUEL, duelKinds, duelMap } from './data.js';
import { War } from './war.js';
import { Battlefield, S } from './scene.js';
import { Net, BOT_NAMES } from './net.js';
import { Sound } from './audio.js';
import { HUD } from './hud.js';
import { Soldier } from './fps.js';
import { Europe } from './europe.js';

const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage may be unavailable */ } } };

class Game {
  constructor() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.settings = Object.assign({ name: '', q: coarse ? 'low' : 'high', vol: 0.7, mus: 0.55, sens: 1, map: 'valley', look: 'dusk', team: 1, duel: 'ga', cls: 0, camp: {} }, store.get('ultimatum.fps', {}));
    this.speed = 1; this.noRender = false; this.bot = false; this.fpsT = 0; this.fpsN = 0;
    try { const u = new URLSearchParams(location.search), q = u.get('q'); if (q) { this.settings.q = q; this.settings.picked = true; } if (u.get('speed')) this.speed = +u.get('speed'); this.noRender = u.has('nr'); this.bot = u.has('bot'); this.autoStart = u.has('auto'); } catch (e) { /* no query */ }
    this.mode = 'boot'; this.online = false; this.over = false; this.acc = 0; this.q = []; this.me = 0; this.seat = 0; this.war = null; this.cineT = 0; this.cf = [WORLD_W * S / 2, WORLD_H * S / 2]; this.endT = 0;
    this.audio = new Sound(); this.audio.vol = this.settings.vol; this.audio.mus = this.settings.mus; this.net = new Net(); this.mission = null; this.last = null; this.demos = 0;
  }
  save() { store.set('ultimatum.fps', this.settings); }

  boot() {
    this.scene = new Battlefield(document.getElementById('view'), this.settings.q);
    this.soldier = new Soldier(this); this.soldier.cls = this.settings.cls | 0; this.hud = new HUD(this); this.europe = new Europe(this);
    this.resize(); addEventListener('resize', () => this.resize());
    this.startDemo();
    const net = this.net;
    net.onLobby = (st) => this.hud.lobby(st);
    let fmap = ''; try { fmap = new URLSearchParams(location.search).get('fmap') || ''; } catch (e) { /* no query */ }      // tests only: both sides pin the battlefield
    // An online match begins: everyone builds the same war from the host's seed. Seat i fights for side i & 1.
    net.onStart = (info, seat) => { const people = info.seats.filter(o => o.human).length, first = (sd) => info.seats.find(o => o.side === sd && o.human) || info.seats.find(o => o.side === sd), here = (sd) => info.seats.some(o => o.side === sd && o.human);
      const duel = info.n === 1 ? { k: duelKinds(info.duel), auto: [here(0) ? 0 : 1, here(1) ? 0 : 1] } : null, map = MAPS[fmap] ? fmap : MAPS[info.map] ? info.map : MAP_KEYS[(info.seed >>> 3) % MAP_KEYS.length];      // a 1v1 is a duel: no computer soldiers, and the computer plays a side only if nobody sits there
      this.begin({ seed: info.seed, team: info.n, duel, map: duel ? duelMap(map, duel.k) : map, look: LOOK_KEYS[(info.seed >>> 7) % LOOK_KEYS.length], players: [0, 1].map(sd => ({ name: first(sd).name, human: here(sd) })), seats: info.seats.map((o, i) => ({ side: o.side, name: o.name, human: o.human, bot: duel ? 0 : o.bot, cl: (i * 2 + 1) % 5 })) }, seat, people > 1);
      if (people < 2) net.leave(); };
    net.onDrop = (why) => { if (!this.online) { this.hud.show('lobby', false); this.hud.netline('off', why); } };
    net.onResync = (on) => { if (!on && this.mode === 'play') { this.scene.attach(this.war.sim, this.me, this.seat); const h = this.war.sim.hero(this.seat); if (h) { this.soldier.id = h.id; this.scene.myHero = h.id; if (!h.in) { this.soldier.tank = null; this.scene.drive = null; } } else this.soldier.reset(); } };
    let invite = ''; try { const m = /^#m-([a-z0-9]{4})$/i.exec(location.hash); if (m) { invite = m[1].toUpperCase(); document.getElementById('in-code').value = invite; } } catch (e) { /* no hash */ }
    net.init().then((ok) => this.hud.netline(ok ? 'ready' : 'off', ok ? (invite ? 'You are invited to match ' + invite + '. Press Join.' : 'Online play is ready. Host a match and share the code, or join one.') : 'Online play needs this page open from its shared link, signed in. You can still fight the computer.'));
    // keep an online war ticking while this tab is in the background
    try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},50)'], { type: 'text/javascript' }))); w.onmessage = () => { if (document.hidden && this.online) this.pump(0.05); }; } catch (e) { setInterval(() => { if (document.hidden && this.online) this.pump(0.05); }, 50); }
    let last = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now;
      // a slow machine gets lighter graphics by itself, unless the player chose a level in Settings
      this.fpsT += raw; this.fpsN++;
      if (this.fpsT >= 3) { const fps = this.fpsN / this.fpsT; this.fpsT = 0; this.fpsN = 0; this.fps = fps; this.slow = (fps < 30 && fps > 0.5 && now > 5000) ? (this.slow | 0) + 1 : 0; if (this.slow >= 2 && !this.settings.picked && this.settings.q !== 'low' && !this.noRender) { this.slow = 0; this.setQuality(this.settings.q === 'high' ? 'medium' : 'low', true); } }
      this.frame(dt);
    };
    requestAnimationFrame(loop);
    window.__running = true; document.getElementById('boot').classList.add('done');
    if (this.autoStart) { let u = null; try { u = new URLSearchParams(location.search); } catch (e) { /* no query */ } if (u && u.get('mission')) this.startMission(+u.get('mission') | 0); else this.startSkirmish((u && u.get('map')) || this.settings.map, (u && u.get('look')) || this.settings.look, +(u && u.get('team')) || 0, (u && u.get('duel')) || undefined); }
  }
  resize() { this.scene.resize(innerWidth, innerHeight); }
  setQuality(q, auto) { this.settings.q = q; if (!auto) { this.settings.picked = true; this.save(); } this.scene.setQuality(q); this.hud.syncSettings(); }

  // ------------------------------------------------------------------ the kinds of game
  startDemo() {                  // a war nobody is in, filmed from the air behind the menu
    const first = this.demos++ === 0, look = first ? 'dusk' : LOOK_KEYS[(Math.random() * LOOK_KEYS.length) | 0];
    const war = this.war = new War({ seed: (Math.random() * 1e9) | 1, map: first ? 'valley' : MAP_KEYS[(Math.random() * MAP_KEYS.length) | 0], players: [{}, {}] }); while (!war.prewar(1000)) { /* build the cities */ }
    this.scene.setLook(look); this.mission = null; this.audio.music('menu');
    for (let i = 0; i < 420; i++) war.step(null);
    this.mode = 'demo'; this.online = false; this.over = false; this.me = 0; this.seat = 0; this.q = []; this.acc = 0; this.soldier.reset(); this.scene.demo = true; this.scene.vmOn = false; this.scene.attach(war.sim, 0);
    const gu = this.scene.grade.uniforms; gu.uHurt.value = 0; gu.uWater.value = 0; gu.uScope.value = 0; this.focus(true);
    this.hud.view('home');
  }
  // A war against the computer. team: soldiers on each side (1, 2 or 3); you are one and computer soldiers are the rest. 0: nobody but you.
  // A 1v1 is a duel (see DUEL in data.js): you, the heavy weapons of the kinds chosen, and the computer in one enemy machine at a time.
  startSkirmish(map, look, team, kinds) {
    const n = team === undefined ? this.settings.team | 0 : team | 0, name = this.settings.name || 'Soldier', seats = [];
    const duel = n === 1 ? { k: duelKinds(kinds === undefined ? this.settings.duel : kinds), auto: [0, 1] } : null;
    for (let i = 0; i < n * 2; i++) seats.push(i ? { side: i & 1, name: duel ? 'The enemy' : BOT_NAMES[i & 1][i >> 1], bot: duel ? 0 : 1, cl: (i * 2 + 1) % 5 } : { side: 0, name, human: 1 });
    this.begin({ seed: (Math.random() * 1e9) | 1, map: duel ? duelMap(map, duel.k) : map, look, team: n, duel, players: [{ name, human: true }, {}], seats: n ? seats : null }, 0, false);
  }
  // One battle of the campaign: its ground, its weather, its two armies and what counts as winning.
  startMission(i) {
    const m = MISSIONS[i], me = m.me, ps = [{}, {}], t = m.tough || [1, 1], ban = (k) => (m.ban || []).concat(m['ban' + k] || []);
    ps[me] = { name: this.settings.name || 'Commander', city: m.youName, fac: m.you, human: true, hc: m.hc[0], mix: m.mix[0], tough: t[0], ban: ban(me) };
    ps[1 - me] = { name: m.foeName, city: m.foeName, fac: m.foe, hc: m.hc[1], mix: m.mix[1], tough: t[1], ban: ban(1 - me) };
    this.begin({ seed: (Math.random() * 1e9) | 1, map: m.map, look: m.look, players: ps, hold: m.hold ? { p: me, t: m.hold * 600 } : null, damage: m.damage, cause: m.name, mission: m }, me, false);
  }
  // A battle from the map of Europe. opts comes from europe.js; side 0 attacks, side 1 defends.
  startConquest(opts, me) { this.europe.close(); this.hud.show('camp', false); this.begin(opts, me, false); }
  // Build the war for real. The peace in which both cities grew is replayed in slices so the bar can move.
  // seat: which soldier you are. Without a seat list there is one seat a side, so the seat number is the side number.
  begin(info, seat, online) {
    const me = info.seats ? info.seats[seat].side : seat;
    this.mode = 'loading'; this.online = online; this.over = false; this.me = me; this.seat = seat; this.q = []; this.acc = 0; this.endT = 0; this.soldier.reset(); this.mission = info.mission || null; this.maxYear = this.mission ? 1945 : 0; this.last = online ? null : info;
    const war = this.war = new War(info), M = this.mission; this.hud.view('loading'); document.getElementById('ld-h').textContent = M ? M.name : 'Mobilising'; this.hud.loading(0, M ? M.date + ' · ' + M.place : 'Two cities arm for war'); this.audio.music('');
    const slice = () => {
      if (this.war !== war) return;
      if (!war.prewar(22)) { this.hud.loading(war.done * 0.96, M ? M.date + ' · ' + M.place : war.done > 0.6 ? 'The last talks are failing' : 'Two cities arm for war'); setTimeout(slice, 0); return; }
      this.hud.loading(1); this.scene.demo = false; this.scene.setLook(info.look || 'dusk'); this.scene.attach(war.sim, me, seat); if (online) this.net.attach(war.sim);
      this.mode = 'play'; this.hud.view('play'); const s = war.sim.s;
      this.soldier.pos.set((me ? WORLD_W - 30 : 30) * S, 0, WORLD_H * S / 2); this.soldier.yaw = me ? Math.PI / 2 : -Math.PI / 2; this.soldier.pitch = -0.05; this.soldier.eye = 30;
      const D = s.duel, dk = D ? D.k.split('').map(k => DUEL.names[k]).join(', ') : '';
      if (M) this.hud.banner(M.name, M.date, 4.5); else if (D) this.hud.banner('Duel', dk, 4.5); else this.hud.banner('War', 'Over ' + war.cause, 4.5);
      this.audio.play('war'); this.audio.play('siren'); this.audio.music('battle');
      if (D) { this.hud.feed('Destroy their headquarters before they destroy yours', 'big'); this.hud.feed('Your machines wait at your base. Walk up to one and press F', 'me'); if (D.k.indexOf('a') >= 0) this.hud.feed('Aircraft: stand at your airfield and press the number', 'me'); if (D.auto[1 - me]) this.hud.feed('Nobody else is here: the computer takes one enemy machine at a time', ''); }
      else { this.hud.feed(M ? 'You command the ' + s.players[me].city : 'You fight for ' + s.players[me].city, 'me'); if (M) this.hud.feed(M.goal, 'big'); this.hud.feed('M opens the map: give the army its orders', ''); }
      if (!D && (s.seats.length > 2 || s.seats.some(o => o.bot))) { const nm = (sd) => s.seats.filter(o => o.side === sd && o.id !== seat && (o.human || o.bot)).map(o => o.name).join(', '); const a = nm(me), b = nm(1 - me); if (a) this.hud.feed('With you: ' + a, 'me'); if (b) this.hud.feed('Against you: ' + b, 'foe'); }
    };
    setTimeout(slice, 30);
  }
  async hostOnline() {
    if (!this.net.available) return this.hud.netline('off', 'Online play is not available in this view. Open the page from its shared link while signed in.');
    try { await this.net.host({ name: this.settings.name || 'Soldier' }); } catch (e) { this.hud.netline('off', 'Could not open a match: ' + (e && e.message || 'the room refused')); }
  }
  async joinOnline(code) {
    if (!this.net.available) return this.hud.netline('off', 'Online play is not available in this view. Open the page from its shared link while signed in.');
    if (!/^[a-z0-9]{4}$/i.test(String(code).trim())) return this.hud.netline('off', 'Type the four-character code the host gave you.');
    try { await this.net.join(code, { name: this.settings.name || 'Soldier' }); } catch (e) { this.hud.netline('off', 'Could not join: ' + (e && e.message || 'the room refused')); }
  }
  leaveLobby() { this.net.leave(); this.hud.show('lobby', false); }
  quit() { if (this.last && this.last.conquest && !this.over) { const info = this.last; this.last = null; this.startDemo(); this.europe.battleDone(info, false); return; }      // leaving a battle for a province loses it
    if (this.online && !this.over) { this.issue(['surrender']); setTimeout(() => this.home(), 700); } else this.home(); }
  home() { if (this.last && this.last.conquest && this.over) return this.again(); if (this.online || this.net.state !== 'off') this.net.leave(); this.startDemo(); }
  again() { if (this.last && this.last.conquest) { const info = this.last, won = this.war.sim.s.winner === this.me; this.last = null; this.startDemo(); this.europe.battleDone(info, won); return; }
    if (this.online || !this.last) return this.home(); if (this.last.mission) this.startMission(MISSIONS.indexOf(this.last.mission)); else this.startSkirmish(this.last.map, this.last.look, this.last.team | 0, this.last.duel ? this.last.duel.k : undefined); }
  // everyone else is gone, or the host is: the war carries on here, with computer soldiers in their places
  alone() { if (!this.online) return; const host = this.net.role === 'g', duel = !!this.war.sim.s.duel; this.net.leave(); this.online = false; this.q = []; for (const se of this.war.sim.s.seats) if (se.human && se.id !== this.seat) this.q.push([this.seat, ['drop', se.id]]); this.hud.feed((host ? 'The link to the host is gone' : duel ? 'The other player has left' : 'The others have left') + (duel ? '. The computer takes over their machines.' : '. The war goes on against computer soldiers.'), 'big'); }

  // ------------------------------------------------------------------ commands and time
  issue(cmd) { if (this.mode !== 'play' || this.over) return false; if (this.online) return this.net.issue(cmd); this.q.push([this.seat, cmd]); return true; }
  step() {
    const war = this.war, sim = war.sim, play = this.mode === 'play';
    const cmds = this.online ? this.net.take(sim.s.tick) : this.q; if (!this.online) this.q = [];
    const ev = war.step(cmds);
    if (this.online) { for (const e of ev) if (e.e === 'left') this.net.seatLeft(e.q); this.net.afterStep(); }
    if (this.noRender && !play) return;
    this.scene.sync(ev);
    if (play) {
      this.soldier.onEvents(ev); this.hud.onEvents(ev); this.soldier.tick();
      if (!document.hidden) this.audio.events(ev, this.me, this.soldier.id);
      if (sim.s.phase === 'over' && !this.over) { this.over = true; this.endT = 3.2; this.hud.banner(sim.s.winner === this.me ? 'Victory' : sim.s.winner < 0 ? 'Ceasefire' : 'Defeat', '', 3); }
    } else if (!document.hidden) this.audio.events(ev, -1, 0);
  }
  pump(dt) {
    if (!this.war || this.mode === 'loading' || this.mode === 'boot') return;
    if (this.mode === 'play' && this.hud.paused && !this.online) return;
    this.acc += dt; let n = 0; const online = this.online, sim = this.war.sim;
    if (online && this.net.ahead() - sim.s.tick > 2) this.acc += dt * 0.5;        // behind the others: catch up
    while (this.acc >= DT && n < 6 * this.speed) {
      if (online && !this.net.ready(sim.s.tick)) { this.acc = DT; break; }
      if (sim.s.phase === 'over') { this.acc = 0; if (this.mode === 'demo') this.startDemo(); break; }
      this.step(); this.acc -= DT; n++;
    }
    if (this.acc > DT * 3 * this.speed) this.acc = DT * 3 * this.speed;
    if (online) { this.net.flush(); this.net.peersChanged(); const st = this.net.status(); if (st === 'gone' || st === 'lost') this.alone(); }
  }
  finish() {
    const s = this.war.sim.s, me = this.me, a = s.players[me], b = s.players[1 - me], w = s.winner, won = w === me ? 1 : w < 0 ? -1 : 0;
    const M = this.mission; if (M && won === 1) { this.settings.camp = Object.assign({}, this.settings.camp, { [M.id]: 1 }); this.save(); }
    const why = s.endReason === 'held' ? (won === 1 ? 'You held. ' + a.city + ' is still standing when relief arrives.' : b.city + ' held out.') : s.endReason === 'destroyed' ? (won === 1 ? b.city + ' is rubble. Nothing of it is left standing.' : a.city + ' has fallen. Nothing of it is left standing.') : s.endReason === 'hq' ? (won === 1 ? 'Their headquarters is destroyed.' : won === 0 ? 'Your headquarters is destroyed.' : 'Both headquarters fell together.') : s.endReason === 'score' ? 'Twelve minutes are up. ' + (won === 1 ? 'You scored more.' : won === 0 ? 'They scored more.' : 'The scores are level.') : s.endReason === 'surrender' ? (won === 1 ? 'The soldiers of ' + b.city + ' laid down their arms.' : 'Your side left the field.') : 'After twenty minutes the guns fell silent. ' + (won === 1 ? a.city : won === 0 ? b.city : 'Neither city') + ' held more of its streets.';
    const mine = s.seats.filter(o => o.side === me), theirs = s.seats.filter(o => o.side !== me), my = s.seats[this.seat], solo = s.seats.length === 2, foe = theirs[0], live = (o) => !!o && (o.human || o.bot || o.hd > 0 || o.hk > 0);
    const rows = [['', a.city, b.city]];
    const hqLeft = (p) => { const h = s.buildings.find(o => o.o === p && o.t === 'camp'); return (h ? Math.round(h.hp / h.mhp * 100) : 0) + '%'; };
    if (s.duel) rows.push(['Score', s.duel.sc[me], s.duel.sc[1 - me]], ['Times you fell', my.hd, live(foe) ? foe.hd : ''], ['Headquarters still standing', hqLeft(me), hqLeft(1 - me)]);
    else if (solo) rows.push(['Enemy units you destroyed', my.hk, live(foe) ? foe.hk : ''], ['Buildings you destroyed', my.hb, live(foe) ? foe.hb : ''], ['Times you fell', my.hd, live(foe) ? foe.hd : '']);
    else for (let i = 0; i < Math.max(mine.length, theirs.length); i++) { const f = (o) => o ? o.name + (o.id === this.seat ? ' (you)' : '') + ': ' + o.hk + ' destroyed, fell ' + o.hd : ''; rows.push([i ? '' : 'Soldiers', f(mine[i]), f(theirs[i]), 1]); }
    if (!s.duel) rows.push(['Units the army destroyed', a.st.kills, b.st.kills], ['Buildings the army razed', a.st.razed, b.st.razed], ['Missiles launched', a.st.nukes, b.st.nukes], ['City still standing', Math.round(a.hpNow / (a.hpPeak || 1) * 100) + '%', Math.round(b.hpNow / (b.hpPeak || 1) * 100) + '%']);
    const CQ = this.last && this.last.conquest; this.hud.end(won, s.endReason === 'time' ? (won === 1 ? 'When the firing died down the field was yours.' : 'The attack ran out of time and strength.') : why, rows, M ? 'What happened: ' + M.after : CQ ? 'This decides the province. Go back to the map to see what it cost.' : '', !!CQ); this.audio.music('menu'); if (this.online) this.net.leave();
  }
  // where the fighting is, for the menu camera
  focus(snap) {
    const s = this.war.sim.s; let n = 0, x = 0, z = 0; for (const u of s.units) if (u.cur) { n++; x += u.x; z += u.z; }
    const tx = n > 2 ? x / n * S : WORLD_W * S / 2, tz = n > 2 ? z / n * S : WORLD_H * S / 2; if (snap) this.cf = [tx, tz]; this.ct = [tx, tz];
  }
  frame(dt) {
    this.pump(dt * this.speed);
    const sc = this.scene, cam = sc.camera;
    if (this.mode === 'play') {
      if (this.bot) this.botThink();
      if (!(this.hud.paused && !this.online)) this.soldier.update(dt);
      this.audio.listen(cam.position.x, cam.position.y, cam.position.z, this.soldier.yaw);
      if (this.over && this.endT > 0) { this.endT -= dt; if (this.endT <= 0) this.finish(); }
    } else if (this.war) {
      this.cineT += dt; if (((this.cineT * 2) | 0) !== (((this.cineT - dt) * 2) | 0)) this.focus(false);
      const k = Math.min(1, dt * 0.35); this.cf[0] += (this.ct[0] - this.cf[0]) * k; this.cf[1] += (this.ct[1] - this.cf[1]) * k;
      const a = this.cineT * 0.04 + 0.9, R = 118, x = this.cf[0] + Math.cos(a) * R, z = this.cf[1] + Math.sin(a) * R;
      cam.position.set(x, Math.max(sc.groundY(x, z), 0) + 24 + Math.sin(this.cineT * 0.13) * 7, z); cam.lookAt(this.cf[0], 9, this.cf[1]); if (cam.fov !== 58) { cam.fov = 58; cam.updateProjectionMatrix(); }
      sc.eye = null; this.audio.listen(cam.position.x, cam.position.y, cam.position.z, a + Math.PI / 2);
    }
    this.hud.update(dt);
    sc.dry = this.noRender; sc.frame(this.mode === 'play' && this.hud.paused && !this.online ? 0 : dt, Math.min(1, this.acc / DT));
  }
  // a stand-in player for automated tests: deploys, walks at the nearest enemy and shoots it
  botThink() {
    const sol = this.soldier, sim = this.war.sim, s = sim.s; if (this.over) return;
    if (!sol.alive) { if (s.tick >= s.seats[this.seat].hdead + HERO.respawn) this.issue(['spawn', 1]); return; }
    let best = null, bd = 1e9; for (const u of s.units) { if (u.o === this.me || u.hp <= 0 || u.in) continue; const d = Math.hypot(u.x * S - sol.pos.x, u.z * S - sol.pos.z); if (d < bd) { bd = d; best = u; } }
    sol.keys.KeyW = !best || bd > 40; sol.fire = false;
    if (best) { const dx = best.x * S - sol.pos.x, dz = best.z * S - sol.pos.z; sol.yaw = Math.atan2(-dx, -dz); const ty = this.scene.groundY(best.x * S, best.z * S) + 1.1; sol.pitch = Math.atan2(ty - (sol.pos.y + sol.eye), bd); if (bd < 150) { sol.fire = true; sol.fireEdge = true; } if (bd < 90 && s.tick % 40 === 0) sol.press('Digit2'); else if (s.tick % 40 === 20) sol.press('Digit1'); if (s.tick % 150 === 75) sol.press('KeyQ'); }
  }
}

const game = new Game(); window.game = game;
try { game.boot(); window.ready = true; } catch (e) { window.err = String(e && e.stack || e); const f = document.getElementById('fatal'); f.hidden = false; f.textContent += 'Could not start: ' + (e && e.message || e) + '\n'; throw e; }
