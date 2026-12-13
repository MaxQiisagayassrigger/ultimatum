// game/net.js — online matches of two to six people (1v1, 2v2, 3v3) over the page's live room.
// Lockstep: each player publishes only their own commands, stamped with the tick they take effect, in their presence
// object (absolute state, so a dropped update costs nothing). Every browser runs the same simulation on the same
// commands. A player may simulate tick T only once every other player has promised "no more commands at or before T"
// (f >= T). Hashes are compared every two seconds; on a mismatch the host streams its whole state to everyone in
// acknowledged chunks. Seats nobody sits in belong to computer soldiers, which the simulation itself drives.

const D = 4;                    // commands take effect this many ticks after they are issued (0.4 s)
const CHUNK = 2600;
const V = 3;                    // lobby protocol; pages on an older one do not see each other (raised whenever the simulation changes, so an old open tab cannot join a newer game and fall out of step)
const clean = (s, d) => (String(s || '').replace(/[^A-Za-z0-9 .'-]/g, '').trim().slice(0, 14) || d);
export const BOT_NAMES = [['Sgt Miller', 'Cpl Hale', 'Pvt Carter'], ['Sgt Volkov', 'Cpl Novak', 'Pvt Brandt']];

// A stand-in room for local testing (several tabs of the same browser), with the same presence semantics.
class MockRoom {
  constructor(name, lag = 60) {
    this.id = Math.random().toString(36).slice(2, 10); this.bc = new BroadcastChannel('ult-mock-' + name); this.mine = {}; this.others = new Map(); this.fns = []; this.lag = lag;
    this.bc.onmessage = (e) => setTimeout(() => { const m = e.data; if (m.t === 'p') this.others.set(m.id, { p: m.p, at: Date.now() }); else if (m.t === 'bye') this.others.delete(m.id); this.fire(); }, this.lag);
    this.iv = setInterval(() => { this.send(); for (const [id, o] of this.others) if (Date.now() - o.at > 4000) { this.others.delete(id); this.fire(); } }, 500);
  }
  send() { try { this.bc.postMessage({ t: 'p', id: this.id, p: JSON.parse(JSON.stringify(this.mine)) }); } catch (e) { /* closed */ } }
  fire() { for (const f of this.fns) f({ peers: this.peers() }); }
  presence(patch) { for (const k in patch) { if (patch[k] === null) delete this.mine[k]; else this.mine[k] = patch[k]; } if (JSON.stringify(this.mine).length > 4096) return Promise.reject(new Error('presence over 4 KiB')); this.send(); return Promise.resolve(); }
  peers() { const out = [{ peer: this.id, isMe: true, sameTab: true, presence: this.mine }]; for (const [id, o] of this.others) out.push({ peer: id, isMe: false, sameTab: false, presence: o.p }); return out; }
  onPeers(fn) { this.fns.push(fn); queueMicrotask(() => fn({ peers: this.peers() })); return () => { this.fns = this.fns.filter(f => f !== fn); }; }
  leave() { try { this.bc.postMessage({ t: 'bye', id: this.id }); } catch (e) { /* closed */ } clearInterval(this.iv); this.bc.close(); return Promise.resolve(); }
}

export class Net {
  constructor() {
    this.lobby = null; this.r = null; this.mock = false; this.state = 'off';      // off | lobby | play
    this.role = ''; this.code = ''; this.profile = { name: 'Soldier' };
    this.cfg = { n: 1, map: '', duel: 'ga' }; this.pref = -1; this.order = [];      // duel: which heavy weapons a 1v1 has (g ground, a air, s sea)
    this.onLobby = null; this.onStart = null; this.onDrop = null; this.onResync = null; this.onStatus = null;
    this.reset();
  }
  reset() { this.ep = 0; this.seq = 0; this.mine = []; this.sched = new Map(); this.rem = new Map(); this.hashes = new Map(); this.rs = null; this.rin = null; this.resyncs = 0; this.stall = 0; this.out = []; this.cut = false; this.hostGone = 0; }

  async init() {
    try { if (new URLSearchParams(location.search).has('mock')) { this.mock = true; return true; } } catch (e) { /* no location */ }
    // the host page provides window.claude a moment after load; give it time before deciding there is no room
    const t0 = Date.now(); while (!(window.claude && window.claude.use) && Date.now() - t0 < 8000) await new Promise(r => setTimeout(r, 250));
    try { if (window.claude && window.claude.use) { this.lobby = await window.claude.use('room'); } } catch (e) { this.lobby = null; }
    return !!this.lobby;
  }
  get available() { return this.mock || !!this.lobby; }

  async open(code, role, profile) {
    await this.leave();
    this.code = code; this.role = role; this.profile = { name: clean(profile.name, 'Soldier') };
    const name = 'ult-' + code.toLowerCase();
    this.r = this.mock ? new MockRoom(name, +(new URLSearchParams(location.search).get('lag') || 60)) : await this.lobby.join(name);
    this.state = 'lobby'; this.reset(); this.started = false; this.info = null; this.pref = -1; this.order = []; this.tbSent = '';
    await this.r.presence({ v: V, role, name: this.profile.name, side: null, st: 0, cfg: role === 'h' ? this.cfg : null, tb: null, seed: null, out: null, ls: null, rs: null, ra: null });
    this.unsub = this.r.onPeers(() => this.peersChanged(), () => { if (this.state !== 'off' && this.onDrop) this.onDrop('The connection to the room was lost.'); });
    return code;
  }
  host(profile) { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 4; i++) c += A[(Math.random() * A.length) | 0]; return this.open(c, 'h', profile); }
  join(code, profile) { return this.open(String(code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4), 'g', profile); }
  async leave() { if (this.unsub) { this.unsub(); this.unsub = null; } if (this.r) { try { await this.r.leave(); } catch (e) { /* already gone */ } this.r = null; } this.state = 'off'; }

  me() { return this.r.peers().find(p => p.sameTab) || null; }
  others() { return this.r.peers().filter(p => !p.sameTab && p.presence && p.presence.v === V).sort((a, b) => a.peer < b.peer ? -1 : 1); }

  // ---- the lobby: the host chooses the size and the ground and seats whoever joins; guests may ask for a side
  setMode(n) { if (this.role !== 'h' || this.state !== 'lobby') return; this.cfg = { n: n === 2 || n === 3 ? n : 1, map: this.cfg.map, duel: this.cfg.duel }; this.peersChanged(); }
  setMap(k) { if (this.role !== 'h' || this.state !== 'lobby') return; this.cfg = { n: this.cfg.n, map: String(k || ''), duel: this.cfg.duel }; this.peersChanged(); }
  setDuel(k) { if (this.role !== 'h' || this.state !== 'lobby') return; this.cfg = { n: this.cfg.n, map: this.cfg.map, duel: String(k || 'ga').replace(/[^gas]/g, '').slice(0, 3) || 'ga' }; this.peersChanged(); }
  switchSide(cur) { if (this.state !== 'lobby') return; this.pref = cur ? 0 : 1; if (this.role === 'g') this.r.presence({ side: this.pref }).catch(() => {}); this.peersChanged(); }
  // Who sits where. Seat i fights for side i & 1, so seats 0, 2, 4 are the west and 1, 3, 5 the east.
  table(me, others) {
    const n = this.cfg.n, guests = others.filter(p => p.presence.role === 'g');
    this.order = this.order.filter(id => guests.some(g => g.peer === id)); for (const g of guests) if (this.order.indexOf(g.peer) < 0) this.order.push(g.peer);
    const people = [{ peer: me.peer, name: this.profile.name, pref: this.pref }];
    for (const id of this.order) { const g = guests.find(x => x.peer === id), sd = g.presence.side; people.push({ peer: id, name: clean(g.presence.name, 'Soldier'), pref: sd === 0 || sd === 1 ? sd : -1 }); }
    const sides = [[], []]; let waiting = 0;
    for (const h of people) { let sd = h.pref >= 0 ? h.pref : (sides[0].length <= sides[1].length ? 0 : 1); if (sides[sd].length >= n) sd = 1 - sd; if (sides[sd].length >= n) { waiting++; continue; } sides[sd].push(h); }
    const tb = []; for (let k = 0; k < n; k++) for (let sd = 0; sd < 2; sd++) { const h = sides[sd][k]; tb.push(h ? [h.peer, h.name] : ['', BOT_NAMES[sd][k]]); }
    return { tb, waiting };
  }
  lobbyInfo(tb, myPeer, extra) {
    const seats = tb ? tb.map((t, i) => ({ side: i & 1, name: clean(t[1], 'Soldier'), human: !!t[0], me: !!t[0] && t[0] === myPeer })) : [];
    return Object.assign({ code: this.code, role: this.role, n: this.cfg.n, map: this.cfg.map, duel: this.cfg.duel, seats, people: seats.filter(s => s.human).length, seated: seats.some(s => s.me), canStart: false, note: '' }, extra);
  }

  peersChanged() {
    if (!this.r) return;
    const me = this.me(), others = this.others(); if (!me) return;
    if (this.state === 'lobby') {
      if (this.role === 'h') {
        const { tb, waiting } = this.table(me, others), key = JSON.stringify([this.cfg, tb]);
        if (key !== this.tbSent) { this.tbSent = key; this.tb = tb; this.r.presence({ cfg: this.cfg, tb }).catch(() => {}); }
        if (this.onLobby) this.onLobby(this.lobbyInfo(tb, me.peer, { canStart: true, note: waiting ? 'More people have joined than this size of match has places. Choose a bigger one to seat them.' : '' }));
      } else {
        const host = others.find(p => p.presence.role === 'h'), hp = host ? host.presence : null, tb = hp && Array.isArray(hp.tb) ? hp.tb : null;
        if (hp && hp.cfg) this.cfg = { n: hp.cfg.n | 0 || 1, map: String(hp.cfg.map || ''), duel: String(hp.cfg.duel || 'ga').replace(/[^gas]/g, '').slice(0, 3) || 'ga' };
        const seat = tb ? tb.findIndex(t => t[0] === me.peer) : -1;
        const note = !host ? 'No match with this code yet. Check the code, or wait for the host.' : tb && seat < 0 ? (hp.st === 1 ? 'This match has already started.' : 'This match is full. The host can choose a bigger one.') : '';
        if (this.onLobby) this.onLobby(this.lobbyInfo(tb, me.peer, { note, hostName: hp ? clean(hp.name, 'Soldier') : '' }));
        if (host && seat >= 0 && hp.st === 1 && hp.seed && !this.started) this.begin(this.makeInfo(hp.seed | 0, tb, host.peer), seat);
      }
      return;
    }
    if (this.state !== 'play') return;
    const now = Date.now();
    if (this.role === 'g') {
      const host = others.find(p => p.peer === this.info.host);
      if (!host) { if (!this.hostGone) this.hostGone = now; } else {
        this.hostGone = 0; const hp = host.presence;
        if (Array.isArray(hp.out)) for (const q of hp.out) { if (q === this.seat) this.cut = true; for (const R of this.rem.values()) if (R.q === q) R.out = true; }
        if (hp.rs && hp.rs.id > this.ep) this.receiveChunk(hp.rs);
      }
    }
    for (const [peer, R] of this.rem) {
      if (R.out) continue;
      const o = others.find(p => p.peer === peer);
      if (!o) { if (!R.gone) R.gone = now; continue; }
      R.gone = 0; const pr = o.presence; R.ra = pr.ra || null;
      const ls = pr.ls; if (!ls || ls.e !== this.ep || this.rs || this.rin) continue;
      R.last = now;
      if (ls.f > R.f) R.f = ls.f; if (ls.a > R.a) R.a = ls.a;
      if (Array.isArray(ls.c)) for (const it of ls.c) { if (!Array.isArray(it) || it[0] <= R.seq) continue; R.seq = it[0]; this.put(it[1] | 0, R.q, it[2]); }
      if (Array.isArray(ls.h)) { const mine = this.hashes.get(ls.h[0]); if (mine !== undefined && mine !== ls.h[1]) this.desync(); else R.hash = ls.h; }
    }
    if (this.role === 'h' && this.rs) this.chunkAcked();
  }

  // ---- lobby -> game
  makeInfo(seed, tb, hostPeer) { return { seed, n: tb.length >> 1, map: this.cfg.map, duel: this.cfg.duel, host: hostPeer, seats: tb.map((t, i) => ({ side: i & 1, name: clean(t[1], 'Soldier'), human: !!t[0], bot: !t[0], peer: t[0] || '' })) }; }
  start() {
    if (this.role !== 'h' || this.state !== 'lobby') return;
    const me = this.me(); if (!me) return; const { tb } = this.table(me, this.others());
    const seed = (Math.random() * 0x7fffffff) | 1;
    this.r.presence({ st: 1, seed, cfg: this.cfg, tb, out: [] }).catch(() => {});
    this.begin(this.makeInfo(seed, tb, me.peer), tb.findIndex(t => t[0] === me.peer));
  }
  begin(info, seat) {
    this.started = true; this.state = 'play'; this.reset(); this.info = info; this.seat = seat;
    const my = this.me(), mine = my ? my.peer : '';
    for (let q = 0; q < info.seats.length; q++) { const p = info.seats[q].peer; if (p && p !== mine) this.rem.set(p, { q, name: info.seats[q].name, seq: 0, f: -1, a: 0, hash: null, ra: null, last: Date.now(), gone: 0, out: false, told: false }); }
    if (this.onStart) this.onStart(info, seat);
  }
  attach(sim) { this.sim = sim; this.publish(); }

  // ---- lockstep
  active() { const a = []; for (const R of this.rem.values()) if (!R.out) a.push(R); return a; }
  put(tick, q, cmd) { let e = this.sched.get(tick); if (!e) { e = []; this.sched.set(tick, e); } (e[q] || (e[q] = [])).push(cmd); }
  issue(cmd) {
    if (this.rs || this.rin) return false;
    if (JSON.stringify(this.mine).length > 2600) return false;       // presence must stay under 4 KiB
    const t = this.sim.s.tick + D; this.mine.push([++this.seq, t, cmd]); this.put(t, this.seat, cmd); this.dirty = true; return true;
  }
  ready(tick) { if (this.rs || this.rin) return false; for (const R of this.rem.values()) if (!R.out && R.f < tick) return false; return true; }
  // how far the furthest of the others has got, so a player who has fallen behind can catch up
  ahead() { let a = 0; for (const R of this.rem.values()) if (!R.out && R.a > a) a = R.a; return a; }
  take(tick) { const e = this.sched.get(tick); if (!e) return []; this.sched.delete(tick); const out = []; for (let q = 0; q < e.length; q++) if (e[q]) for (const c of e[q]) out.push([q, c]); return out; }
  afterStep() {
    const t = this.sim.s.tick;
    if (t % 20 === 0) { const h = this.sim.hash(); this.hashes.set(t, h); if (this.hashes.size > 24) this.hashes.delete(this.hashes.keys().next().value); for (const R of this.rem.values()) if (!R.out && R.hash && R.hash[0] === t && R.hash[1] !== h) this.desync(); }
    let low = 1e18; for (const R of this.rem.values()) if (!R.out && R.a < low) low = R.a;
    this.mine = this.mine.filter(c => c[1] >= low);
    this.dirty = false; this.publish();
  }
  // commands issued while the war is waiting on someone still have to go out
  flush() { if (this.dirty) { this.dirty = false; this.publish(); } }
  publish() {
    if (!this.r || this.state !== 'play' || !this.sim || this.rs) return;
    const t = this.sim.s.tick; let h = null; const ht = t - (t % 20); if (this.hashes.has(ht)) h = [ht, this.hashes.get(ht)];
    this.r.presence({ ls: { e: this.ep, f: t + D - 1, a: t, c: this.mine, h } }).catch(() => {});
  }
  // Somebody's tab may be hidden or their line slow; say so, and notice when they are gone for good.
  // The host decides who has dropped: that player's seat goes to a computer soldier and the war carries on.
  // A guest who loses the host, or whom the host has given up on, carries on alone.
  status() {
    if (this.state !== 'play') return 'off';
    const now = Date.now(), tick = this.sim.s.tick;
    if (this.role === 'g') { if (this.cut || (this.hostGone && now - this.hostGone > 8000)) return 'gone'; }
    else {
      for (const R of this.rem.values()) { if (R.out) continue; if ((R.gone && now - R.gone > 8000) || (this.stall && now - this.stall > 20000 && R.f < tick && !this.rs) || (this.rs && now - this.rs.at > 30000 && !(R.ra && R.ra.id === this.rs.id && R.ra.i > this.rs.i))) { R.out = true; this.out.push(R.q); this.r.presence({ out: this.out }).catch(() => {}); } }
      if (!this.rs) for (const R of this.rem.values()) if (R.out && !R.told && this.issue(['drop', R.q])) R.told = true;
      if (!this.active().length && !this.rs) return 'gone';
    }
    if (this.rs || this.rin) return 'resync';
    if (!this.ready(tick)) { if (!this.stall) this.stall = now; const w = now - this.stall; return w > 32000 ? 'lost' : w > 900 ? 'waiting' : 'ok'; }
    this.stall = 0; return 'ok';
  }
  // The simulation has just handed this seat to a computer soldier, on every machine at the same tick: stop waiting for its player.
  seatLeft(q) { for (const R of this.rem.values()) if (R.q === q && !R.out) { R.out = true; R.told = true; if (this.role === 'h') { this.out.push(q); this.r.presence({ out: this.out }).catch(() => {}); } } }
  // who the war is waiting on, for the notice on screen
  waitingOn() { const t = this.sim.s.tick, n = []; for (const R of this.rem.values()) if (!R.out && R.f < t) n.push(R.name); return n; }

  // ---- recovery: the host's state replaces everyone's
  desync() {
    if (this.rs || this.rin || this.role !== 'h') return;
    this.resyncs++;
    const json = this.sim.snapshot(); this.sim.load(JSON.parse(json));
    const body = json.replace(/"/g, '~'), n = Math.ceil(body.length / CHUNK), id = this.ep + 1;
    this.rs = { id, n, i: 0, body, tick: this.sim.s.tick, at: Date.now() };
    this.sendChunk(); if (this.onResync) this.onResync(true);
  }
  sendChunk() { const s = this.rs; this.r.presence({ ls: null, rs: { id: s.id, n: s.n, i: s.i, d: s.body.substr(s.i * CHUNK, CHUNK) } }).catch(() => {}); }
  // every guest still in the match must have the chunk before the next goes out
  chunkAcked() {
    const s = this.rs; if (!s) return; let i = s.n;
    for (const R of this.rem.values()) { if (R.out) continue; const a = R.ra && R.ra.id === s.id ? R.ra.i | 0 : 0; if (a < i) i = a; }
    if (i >= s.n) { this.finishResync(s.id); this.r.presence({ rs: null }).catch(() => {}); return; }
    if (i > s.i) { s.i = i; s.at = Date.now(); this.sendChunk(); }
  }
  receiveChunk(c) {
    if (!this.rin || this.rin.id !== c.id) { this.rin = { id: c.id, n: c.n, parts: [] }; if (this.onResync) this.onResync(true); }
    const r = this.rin; if (c.i === r.parts.length && typeof c.d === 'string') r.parts.push(c.d);
    if (r.parts.length >= r.n) {
      try { this.sim.load(JSON.parse(r.parts.join('').replace(/~/g, '"'))); } catch (e) { this.rin = null; return; }
      this.r.presence({ ra: { id: r.id, i: r.n } }).catch(() => {}); this.finishResync(r.id);
    } else this.r.presence({ ls: null, ra: { id: r.id, i: r.parts.length } }).catch(() => {});
  }
  finishResync(id) {
    this.ep = id; this.seq = 0; this.mine = []; this.sched.clear(); this.hashes.clear(); this.rs = null; this.rin = null; this.stall = 0;
    for (const R of this.rem.values()) { R.seq = 0; R.f = -1; R.a = 0; R.hash = null; R.last = Date.now(); }
    this.publish(); if (this.onResync) this.onResync(false);
  }
}
