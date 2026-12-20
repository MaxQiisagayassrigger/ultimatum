// game/europe.js — the conquest of Europe. A board of hexes on the borders of September 1939: pick any country, raise divisions,
// build factories and fortresses, and take your neighbours' provinces. Every battle you start, or that is forced on you, can be
// fought in person or left to the staff, who fight it out in the same simulation without you. Saved in this browser.

import { War } from './war.js';

const ROWS = [
  '................nnn...LLL..RR...........',
  '...............nnnSS..LLLL.RRRR.........',
  '..............nnnSSS..LLLL.RRRRR........',
  '.............nnn.SSS...LLL.RRRRRMM......',
  '....ss.......nn..SSS....bbb.RRRRMMMMM...',
  '....sss........D.SS.....bbb.WWWMMMMMM...',
  '..i.sse.......DD......QQbb.WWWWMMMMMM...',
  '.ii..eee....NNGPPPPPPpQQpooWWWWMMMMKK...',
  '.ii..eee....NGGGPPPPPpppppooooUUUUKKKK..',
  '.....eee...BBGGGPPPCCppppooooUUUUUKKKK..',
  '...........BFGGggCCCCCHHoooUUUUUUKKKKK..',
  '........FFFFFGgggAAAHHHHrrrUUUUU.KKKK...',
  '.......FFFFFFzzgAAAHHHrrrrrr.UU..KKK....',
  '........FFffffzIIIYYYYrrrrrr............',
  '........ffffffIIIIYYYYYuuuu.............',
  '...OEEEEfffff.IIIt.YYYYuuuu.TTTTTTT.....',
  '...OEEEEE.ff...ttt..YYcc.TTTTTTTTTT.....',
  '...OEEEEE.......ttt...ccc.TTTTTTTTT.....',
  '...OEEEE.........tt...cc...TTTTTT.......',
  '....EEE..........t....c.................',
];
const COLS = 40;
// name, country, the kind of ground a battle there is fought on, weather, starting divisions, factories, fortress
const PROV = {
  e: ['England', 'uk', 'ruins', 'overcast', 4, 2, 1], s: ['Scotland', 'uk', 'heights', 'overcast', 2, 1, 0], i: ['Ireland', 'ie', 'trench', 'overcast', 1, 0, 0],
  F: ['Northern France', 'fr', 'trench', 'overcast', 5, 2, 2], f: ['Southern France', 'fr', 'steppe', 'summer', 3, 1, 0], B: ['Belgium', 'be', 'trench', 'overcast', 2, 1, 1], N: ['Netherlands', 'nl', 'crossing', 'overcast', 2, 1, 0],
  G: ['Rhineland', 'de', 'ruins', 'overcast', 5, 3, 2], g: ['Bavaria', 'de', 'heights', 'summer', 3, 1, 0], P: ['Prussia', 'de', 'ruins', 'dusk', 6, 2, 1], A: ['Austria', 'de', 'heights', 'summer', 3, 1, 0], C: ['Bohemia', 'de', 'trench', 'dusk', 3, 2, 0], Q: ['East Prussia', 'de', 'trench', 'winter', 3, 0, 1],
  D: ['Denmark', 'dk', 'trench', 'overcast', 1, 0, 0], n: ['Norway', 'no', 'heights', 'winter', 2, 0, 0], S: ['Sweden', 'se', 'trench', 'winter', 3, 1, 0], L: ['Finland', 'fi', 'trench', 'winter', 3, 0, 1],
  p: ['Western Poland', 'pl', 'steppe', 'dusk', 4, 1, 0], o: ['Eastern Poland', 'pl', 'steppe', 'overcast', 2, 0, 0], b: ['Baltic States', 'bs', 'trench', 'winter', 2, 0, 0],
  R: ['Leningrad', 'su', 'ruins', 'winter', 4, 2, 1], M: ['Moscow', 'su', 'ruins', 'winter', 6, 3, 1], W: ['Belarus', 'su', 'steppe', 'overcast', 3, 0, 0], U: ['Ukraine', 'su', 'steppe', 'summer', 4, 2, 0], K: ['Volga and Caucasus', 'su', 'steppe', 'desert', 3, 1, 0],
  z: ['Switzerland', 'ch', 'heights', 'winter', 3, 1, 2], I: ['Northern Italy', 'it', 'ruins', 'summer', 4, 2, 0], t: ['Southern Italy', 'it', 'heights', 'desert', 3, 1, 0],
  Y: ['Yugoslavia', 'yu', 'heights', 'summer', 3, 0, 0], H: ['Hungary', 'hu', 'steppe', 'summer', 2, 1, 0], r: ['Romania', 'ro', 'steppe', 'summer', 3, 1, 0], u: ['Bulgaria', 'bg', 'heights', 'summer', 2, 0, 0], c: ['Greece', 'gr', 'heights', 'desert', 2, 0, 0], T: ['Turkey', 'tr', 'heights', 'desert', 4, 1, 0],
  E: ['Spain', 'es', 'steppe', 'desert', 4, 1, 0], O: ['Portugal', 'pt', 'trench', 'summer', 1, 0, 0],
};
// provinces that can be reached from each other by sea; an attack along one of these is a landing on a defended beach
const SEA = ['eF', 'eB', 'eN', 'ei', 'si', 'sn', 'Dn', 'DS', 'SL', 'Lb', 'SQ', 'tc', 'cT', 'uT', 'TK', 'eD'];
// name, colour on the map, uniforms and paint in battle, how readily it goes to war
const LAND = {
  de: ['Germany', '#6a7078', 'ger', 0.85], fr: ['France', '#3f6fb4', 'fr', 0.3], uk: ['United Kingdom', '#b24a42', 'uk', 0.3], su: ['Soviet Union', '#a02c2c', 'ussr', 0.55], it: ['Italy', '#4c8f52', 'it', 0.55],
  pl: ['Poland', '#c9809a', 'pol', 0.2], es: ['Spain', '#c9a43a', 'west', 0.15], tr: ['Turkey', '#6fae9c', 'east', 0.15], se: ['Sweden', '#4f9ac9', 'east', 0.08], no: ['Norway', '#8a6fb0', 'east', 0.08],
  fi: ['Finland', '#cfd6e0', 'east', 0.12], dk: ['Denmark', '#c46a4a', 'west', 0.06], nl: ['Netherlands', '#e08a2e', 'west', 0.06], be: ['Belgium', '#b89a3a', 'west', 0.06], ch: ['Switzerland', '#d9d0c0', 'west', 0.03],
  pt: ['Portugal', '#3f9a6a', 'west', 0.06], ie: ['Ireland', '#5fae5f', 'west', 0.04], hu: ['Hungary', '#a86f4a', 'east', 0.25], ro: ['Romania', '#d0b84a', 'east', 0.2], yu: ['Yugoslavia', '#6f7fb8', 'east', 0.15],
  bg: ['Bulgaria', '#7f9a4a', 'east', 0.2], gr: ['Greece', '#5fa8d8', 'west', 0.1], bs: ['Baltic States', '#b8a8d0', 'east', 0.05],
};
const COST = { div: 100, fac: 220, fort: 150 }, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const KEY = 'ultimatum.europe', $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Europe {
  constructor(game) {
    this.g = game; this.st = null; this.sel = ''; this.tgt = ''; this.busy = false; this.pendingAttacks = [];
    // geometry of the board
    this.cells = {}; this.cen = {}; this.adj = {}; const at = (c, r) => (r >= 0 && r < ROWS.length && c >= 0 && c < COLS ? (ROWS[r][c] || '.') : '.');
    for (let r = 0; r < ROWS.length; r++) for (let c = 0; c < COLS; c++) { const k = at(c, r); if (k === '.') continue; (this.cells[k] || (this.cells[k] = [])).push([c, r]); }
    for (const k in this.cells) { let sx = 0, sy = 0; for (const [c, r] of this.cells[k]) { sx += c + (r & 1) * 0.5; sy += r; } const n = this.cells[k].length; let best = null, bd = 1e9; for (const [c, r] of this.cells[k]) { const d = Math.hypot(c + (r & 1) * 0.5 - sx / n, r - sy / n); if (d < bd) { bd = d; best = [c, r]; } } this.cen[k] = best; this.adj[k] = {}; }
    const NB = [[[-1, 0], [1, 0], [0, -1], [-1, -1], [0, 1], [-1, 1]], [[-1, 0], [1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]];
    this.nb = (c, r) => NB[r & 1].map(d => [c + d[0], r + d[1]]); this.at = at;
    for (let r = 0; r < ROWS.length; r++) for (let c = 0; c < COLS; c++) { const k = at(c, r); if (k === '.') continue; for (const [x, y] of this.nb(c, r)) { const o = at(x, y); if (o !== '.' && o !== k) { this.adj[k][o] = 'land'; this.adj[o][k] = 'land'; } } }
    for (const l of SEA) { const a = l[0], b = l[1]; if (!this.adj[a][b]) { this.adj[a][b] = 'sea'; this.adj[b][a] = 'sea'; } }
    this.bind();
  }
  // ---------------------------------------------------------------- state
  load() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1 && s.own && s.own.e) return s; } catch (e) { /* no save */ } return null; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.st)); } catch (e) { /* private mode */ } }
  fresh(me) {
    const st = { v: 1, me, turn: 0, rng: (Math.random() * 1e9) | 1, own: {}, army: {}, fac: {}, fort: {}, acted: {}, gold: {}, log: [], won: 0 };
    for (const k in PROV) { const p = PROV[k]; st.own[k] = p[1]; st.army[k] = p[4]; st.fac[k] = p[5]; st.fort[k] = p[6]; }
    for (const c in LAND) st.gold[c] = 150;
    st.log.push('September 1939. ' + LAND[me][0] + ' is yours to lead.'); this.st = st; this.sel = ''; this.tgt = ''; this.save();
  }
  rnd() { const st = this.st; st.rng = (st.rng + 0x6D2B79F5) | 0; let t = Math.imul(st.rng ^ (st.rng >>> 15), st.rng | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  date() { const m = 8 + this.st.turn; return MONTHS[m % 12] + ' ' + (1939 + Math.floor(m / 12)); }
  provs(c) { return Object.keys(PROV).filter(k => this.st.own[k] === c); }
  income(c) { let v = 0; for (const k of this.provs(c)) v += 22 + this.st.fac[k] * 26; return v; }
  say(t) { const L = this.st.log; L.push(t); if (L.length > 60) L.shift(); }
  // ---------------------------------------------------------------- battles
  // Chance-free strength: what the two sides bring to the table.
  odds(a, d, fort) { const x = Math.pow(a, 1.5), y = Math.pow(d * (1 + 0.3 * fort) + 0.4, 1.5); return x / (x + y); }
  battleOpts(from, to, n, meSide) {
    const st = this.st, sea = this.adj[from][to] === 'sea', P = PROV[to], d = st.army[to], fort = st.fort[to], atk = st.own[from], def = st.own[to];
    const f = (v) => Math.max(0.55, Math.min(1.9, 0.5 + 0.2 * v)), map = sea ? ((from.charCodeAt(0) + to.charCodeAt(0)) % 2 ? 'strait' : 'coast') : P[2];      // across water: a landing, or a fight for the strait
    const ps = [{ name: LAND[atk][0], city: PROV[from][0], fac: LAND[atk][2], force: f(n) }, { name: LAND[def][0], city: P[0], fac: LAND[def][2], force: f(d + fort * 0.6), tough: 1 + fort * 0.3 }];
    if (meSide >= 0) { ps[meSide].human = true; ps[meSide].name = this.g.settings.name || 'Commander'; }
    return { seed: (this.rnd() * 1e9) | 1, map, look: P[3], players: ps, limit: { p: 0, t: 5400 }, cause: 'the battle for ' + P[0], conquest: { from, to, n } };
  }
  // The staff fights it without you: the same war, run to its end in slices so the page stays alive.
  simulate(opts, done) {
    const war = new War(opts), s = war.sim.s, box = $('eu-sim'), bar = $('eu-sim-bar'); box.hidden = false; this.busy = true; $('eu-sim-t').textContent = 'The staffs are fighting for ' + PROV[opts.conquest.to][0];
    const slice = () => { const t0 = Date.now(); if (!war.prewar(30)) return setTimeout(slice, 0); while (s.phase !== 'over' && Date.now() - t0 < 30) war.step(null);
      bar.style.width = Math.min(100, (s.tick - s.warTick) / 54) + '%'; if (s.phase !== 'over') return setTimeout(slice, 0); box.hidden = true; this.busy = false; done(s.winner === 0); };
    setTimeout(slice, 30);
  }
  // Apply the outcome of an attack by `n` divisions from `from` on `to`.
  resolve(from, to, n, won) {
    const st = this.st, atk = st.own[from], def = st.own[to], d = st.army[to], an = LAND[atk][0], dn = LAND[def][0], T = PROV[to][0];
    if (won) {
      const lost = Math.min(n - 1, Math.round(n * 0.2 + d * 0.15)), left = Math.floor(d * 0.4); let back = '';
      for (const k in this.adj[to]) if (st.own[k] === def && k !== to) { back = k; break; }
      if (back) st.army[back] += left;
      st.army[from] -= n; st.own[to] = atk; st.army[to] = Math.max(1, n - lost); st.fort[to] = Math.max(0, st.fort[to] - 1); st.acted[to] = st.turn;
      this.say(an + ' takes ' + T + ' from ' + dn + '.' + (this.provs(def).length ? '' : ' ' + dn + ' is no more.'));
    } else {
      const lost = Math.max(1, Math.round(n * 0.5)); st.army[from] -= lost; st.army[to] = Math.max(1, d - Math.round(d * 0.25));
      this.say(an + ' is thrown back from ' + T + ' by ' + dn + '.');
    }
    st.acted[from] = st.turn;
  }
  // ---------------------------------------------------------------- the other countries' turns
  endTurn() {
    if (this.busy) return; const st = this.st; this.sel = ''; this.tgt = ''; this.pendingAttacks = [];
    for (const c in LAND) {
      if (c === st.me) continue; const mine = this.provs(c); if (!mine.length) continue; st.gold[c] += this.income(c);
      const border = mine.filter(k => Object.keys(this.adj[k]).some(o => st.own[o] !== c));
      // spend: mostly divisions on the frontier, now and then a factory or a fortress
      for (let n = 0; n < 6 && st.gold[c] >= COST.div; n++) {
        const r = this.rnd(), k = (border.length ? border : mine)[Math.floor(this.rnd() * (border.length || mine.length))];
        if (r < 0.14 && st.fac[k] < 3 && st.gold[c] >= COST.fac) { st.fac[k]++; st.gold[c] -= COST.fac; } else if (r < 0.26 && st.fort[k] < 3 && st.gold[c] >= COST.fort) { st.fort[k]++; st.gold[c] -= COST.fort; } else { st.army[k]++; st.gold[c] -= COST.div; }
      }
      // attack where the odds are good
      for (const k of border) {
        if (st.army[k] < 3 || this.rnd() > LAND[c][3]) continue; let best = '', bo = 0.62;
        for (const o in this.adj[k]) { if (st.own[o] === c) continue; const n = st.army[k] - 1, od = this.odds(n, st.army[o], st.fort[o]) * (this.adj[k][o] === 'sea' ? 0.8 : 1); if (od > bo) { bo = od; best = o; } }
        if (!best) continue; const n = st.army[k] - 1;
        if (st.own[best] === st.me) { this.pendingAttacks.push([k, best, n]); continue; }      // the player decides how to meet it
        this.resolve(k, best, n, this.rnd() < bo);
      }
    }
    st.gold[st.me] += this.income(st.me); st.turn++; this.say(this.date() + '. Income ' + this.income(st.me) + '.');
    this.save(); this.nextAttack();
  }
  // Attacks on the player are met one at a time.
  nextAttack() {
    const st = this.st, a = this.pendingAttacks.shift();
    if (!a) { this.checkEnd(); this.draw(); return; }
    const [from, to, n] = a; if (st.own[to] !== st.me || st.own[from] === st.me || st.army[from] <= n) return this.nextAttack();
    this.sel = to; this.tgt = from; this.draw();
    const box = $('eu-ask'); box.hidden = false; $('eu-ask-h').textContent = LAND[st.own[from]][0] + ' attacks ' + PROV[to][0];
    $('eu-ask-p').textContent = n + (n === 1 ? ' division comes' : ' divisions come') + ' from ' + PROV[from][0] + (this.adj[from][to] === 'sea' ? ' by sea' : '') + '. You have ' + st.army[to] + ' there' + (st.fort[to] ? ' behind a level ' + st.fort[to] + ' fortress' : '') + '.';
    this.ask = { from, to, n };
  }
  answer(fight) {
    const a = this.ask; if (!a) return; $('eu-ask').hidden = true; this.ask = null;
    const opts = this.battleOpts(a.from, a.to, a.n, fight ? 1 : -1);
    if (fight) { this.save(); return this.g.startConquest(opts, 1); }
    this.simulate(opts, (atkWon) => { this.resolve(a.from, a.to, a.n, atkWon); this.save(); this.nextAttack(); });
  }
  // Called by the game when a battle fought in person is over. won: did the player's side win.
  battleDone(info, won) {
    const c = info.conquest, playerAttacked = this.st.own[c.from] === this.st.me; this.resolve(c.from, c.to, c.n, playerAttacked ? won : !won); this.save(); this.open(true);
    if (!playerAttacked) this.nextAttack(); else { this.checkEnd(); this.draw(); }
  }
  checkEnd() {
    const st = this.st, mine = this.provs(st.me).length, all = Object.keys(PROV).length;
    if (!mine && st.won !== -1) { st.won = -1; this.say(LAND[st.me][0] + ' has been wiped from the map. Start again with any country.'); this.save(); }
    else if (mine === all && st.won !== 1) { st.won = 1; this.say('All of Europe flies your flag.'); this.save(); }
  }
  // ---------------------------------------------------------------- the player's orders
  attack(fight) {
    const st = this.st, from = this.sel, to = this.tgt; if (this.busy || !from || !to || st.own[from] !== st.me || st.own[to] === st.me || !this.adj[from][to]) return;
    const n = Math.min(st.army[from] - 1, +$('eu-n').value | 0); if (n < 1 || st.acted[from] === st.turn) return;
    const opts = this.battleOpts(from, to, n, fight ? 0 : -1);
    if (fight) { this.save(); return this.g.startConquest(opts, 0); }
    this.simulate(opts, (won) => { this.resolve(from, to, n, won); this.tgt = ''; this.save(); this.checkEnd(); this.draw(); });
  }
  move() {
    const st = this.st, from = this.sel, to = this.tgt; if (this.busy || !from || !to || st.own[from] !== st.me || st.own[to] !== st.me || !this.adj[from][to] || st.acted[from] === st.turn) return;
    const n = Math.min(st.army[from] - 1, +$('eu-n').value | 0); if (n < 1) return; st.army[from] -= n; st.army[to] += n; st.acted[from] = st.turn; this.say(n + (n === 1 ? ' division marches' : ' divisions march') + ' from ' + PROV[from][0] + ' to ' + PROV[to][0] + '.'); this.save(); this.draw();
  }
  buy(what) {
    const st = this.st, k = this.sel; if (this.busy || !k || st.own[k] !== st.me || st.gold[st.me] < COST[what]) return;
    if (what === 'div') st.army[k]++; else if (what === 'fac') { if (st.fac[k] >= 3) return; st.fac[k]++; } else { if (st.fort[k] >= 3) return; st.fort[k]++; }
    st.gold[st.me] -= COST[what]; this.g.audio.play('click'); this.save(); this.draw();
  }
  // ---------------------------------------------------------------- the screen
  bind() {
    const on = (id, f) => { const el = $(id); if (el) el.addEventListener('click', () => { this.g.audio.unlock(); f(); }); };
    on('eu-x', () => this.close()); on('eu-end', () => { this.g.audio.play('click'); this.endTurn(); }); on('eu-new', () => { this.pick(); });
    on('eu-fight', () => this.attack(true)); on('eu-auto', () => this.attack(false)); on('eu-move', () => this.move());
    on('eu-div', () => this.buy('div')); on('eu-fac', () => this.buy('fac')); on('eu-fort', () => this.buy('fort'));
    on('eu-ask-f', () => this.answer(true)); on('eu-ask-s', () => this.answer(false));
    const c = $('eu-c'); if (c) c.addEventListener('click', (e) => this.click(e)); $('eu-n') && $('eu-n').addEventListener('input', () => this.panel());
    window.addEventListener('resize', () => { if (this.shown) this.draw(); });
  }
  open(back) {
    this.shown = true; $('europe').hidden = false; if (!this.st) this.st = this.load(); if (!this.st) return this.pick();
    $('eu-pick').hidden = true; $('eu-main').hidden = false; if (!back) { this.sel = ''; this.tgt = ''; } this.draw();
  }
  close() { this.shown = false; $('europe').hidden = true; }
  pick() {
    $('eu-pick').hidden = false; $('eu-main').hidden = true; const box = $('eu-lands'); box.textContent = '';
    for (const c of Object.keys(LAND)) { const n = Object.keys(PROV).filter(k => PROV[k][1] === c).length, b = document.createElement('button'); b.innerHTML = '<i style="background:' + LAND[c][1] + '"></i><span>' + esc(LAND[c][0]) + '</span><em>' + n + (n === 1 ? ' province' : ' provinces') + '</em>'; b.addEventListener('click', () => { this.g.audio.play('click'); this.fresh(c); this.open(); }); box.appendChild(b); }
  }
  hex(c, r) { const w = this.hw, x = (c + 0.5 + (r & 1) * 0.5) * w + this.ox, y = (r * 0.75 + 0.5) * this.hh + this.oy; return [x, y]; }
  click(e) {
    if (this.busy || this.ask) return; const cv = $('eu-c'), rc = cv.getBoundingClientRect(), mx = (e.clientX - rc.left) * cv.width / rc.width, my = (e.clientY - rc.top) * cv.height / rc.height; let best = '', bd = 1e9;
    for (let r = 0; r < ROWS.length; r++) for (let c = 0; c < COLS; c++) { const k = this.at(c, r); if (k === '.') continue; const [x, y] = this.hex(c, r), d = (x - mx) * (x - mx) + (y - my) * (y - my); if (d < bd) { bd = d; best = k; } }
    if (bd > this.hw * this.hw) best = ''; const st = this.st; this.g.audio.play('click');
    if (!best) { this.sel = ''; this.tgt = ''; } else if (this.sel && st.own[this.sel] === st.me && best !== this.sel && this.adj[this.sel][best]) this.tgt = best; else { this.sel = best; this.tgt = ''; }
    this.draw();
  }
  draw() {
    const st = this.st, cv = $('eu-c'); if (!st || !cv) return; const box = cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(320, Math.floor(box.width)), H = Math.max(240, Math.floor(Math.min(box.height || 9999, W * 0.56))); cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
    const x = cv.getContext('2d'); this.hw = Math.min(cv.width / (COLS + 0.5), cv.height / ((ROWS.length - 1) * 0.75 + 1) / 1.1547); this.hh = this.hw * 1.1547; this.ox = (cv.width - (COLS + 0.5) * this.hw) / 2; this.oy = (cv.height - ((ROWS.length - 1) * 0.75 + 1) * this.hh) / 2;
    x.fillStyle = '#12222e'; x.fillRect(0, 0, cv.width, cv.height); const R = this.hh / 2, path = (cx, cy, k = 1) => { x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); x.lineTo(cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k); } x.closePath(); };
    const reach = this.sel && st.own[this.sel] === st.me ? this.adj[this.sel] : null;
    for (let r = 0; r < ROWS.length; r++) for (let c = 0; c < COLS; c++) {
      const k = this.at(c, r); if (k === '.') continue; const [cx, cy] = this.hex(c, r), own = st.own[k]; path(cx, cy, 1.02); x.fillStyle = LAND[own][1]; x.globalAlpha = k === this.sel ? 1 : reach && reach[k] ? 0.95 : 0.78 + ((c * 7 + r * 13) % 5) * 0.02; x.fill(); x.globalAlpha = 1;
      if (k === this.tgt) { x.fillStyle = 'rgba(255,75,54,.45)'; x.fill(); } else if (k === this.sel) { x.fillStyle = 'rgba(255,255,255,.22)'; x.fill(); }
      // borders: thin between provinces, heavy between countries and at the coast
      const nb = this.nb(c, r);
      for (let i = 0; i < 6; i++) { const o = this.at(nb[i][0], nb[i][1]); if (o === k) continue; const e = (r & 1 ? [[3, 4], [0, 1], [4, 5], [5, 0], [2, 3], [1, 2]] : [[3, 4], [0, 1], [5, 0], [4, 5], [1, 2], [2, 3]])[i], p0 = Math.PI / 180 * (60 * e[0] - 30), p1 = Math.PI / 180 * (60 * e[1] - 30);
        x.beginPath(); x.moveTo(cx + Math.cos(p0) * R, cy + Math.sin(p0) * R); x.lineTo(cx + Math.cos(p1) * R, cy + Math.sin(p1) * R); const land = o !== '.' && st.own[o] === own; x.strokeStyle = o === '.' ? '#0a141b' : land ? 'rgba(0,0,0,.28)' : '#0b0d10'; x.lineWidth = (o === '.' ? 2 : land ? 1 : 2.6) * dpr; x.stroke(); }
    }
    // sea lanes from the chosen province
    if (reach) for (const o in reach) if (reach[o] === 'sea') { const a = this.hex(...this.cen[this.sel]), b = this.hex(...this.cen[o]); x.setLineDash([6 * dpr, 6 * dpr]); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5 * dpr; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); x.setLineDash([]); }
    // armies and names
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const k in PROV) { const [cx, cy] = this.hex(...this.cen[k]), n = st.army[k], mine = st.own[k] === st.me, rr = this.hw * 0.56;
      x.beginPath(); x.arc(cx, cy, rr, 0, 6.3); x.fillStyle = mine ? '#f1e9d2' : '#11161b'; x.fill(); x.lineWidth = 1.5 * dpr; x.strokeStyle = mine ? '#11161b' : 'rgba(255,255,255,.7)'; x.stroke();
      x.fillStyle = mine ? '#11161b' : '#f1e9d2'; x.font = '700 ' + Math.round(rr * 1.25) + 'px system-ui, sans-serif'; x.fillText(String(n), cx, cy + 1);
      if (this.cells[k].length > 3 || k === this.sel || k === this.tgt) { x.font = '600 ' + Math.max(9 * dpr, Math.round(this.hw * 0.5)) + 'px system-ui, sans-serif'; x.fillStyle = 'rgba(0,0,0,.6)'; x.fillText(PROV[k][0], cx + 1, cy + rr * 2 + 1); x.fillStyle = '#fff'; x.fillText(PROV[k][0], cx, cy + rr * 2); }
      if (st.fort[k]) { x.fillStyle = '#ffd98a'; for (let i = 0; i < st.fort[k]; i++) x.fillRect(cx - rr + i * rr * 0.5, cy - rr * 1.75, rr * 0.36, rr * 0.36); }
      if (st.fac[k]) { x.fillStyle = '#9fd0ff'; for (let i = 0; i < st.fac[k]; i++) { x.beginPath(); x.arc(cx + rr - i * rr * 0.5, cy - rr * 1.57, rr * 0.2, 0, 6.3); x.fill(); } }
    }
    this.panel();
  }
  panel() {
    const st = this.st, me = st.me, k = this.sel, t = this.tgt, mine = this.provs(me), all = Object.keys(PROV).length;
    $('eu-h').textContent = LAND[me][0]; $('eu-d').textContent = this.date() + ' · Treasury ' + st.gold[me] + ' · Income ' + this.income(me) + ' a month · ' + mine.length + ' of ' + all + ' provinces';
    const info = $('eu-info'), acts = $('eu-acts'), war = $('eu-war'); acts.hidden = true; war.hidden = true;
    if (!k) info.innerHTML = st.won === 1 ? '<b>Europe is yours.</b> Start again with another country whenever you like.' : st.won === -1 ? '<b>Your country is gone.</b> Start again with any country.' : 'Click one of your provinces (the pale counters), then a neighbour to attack it or to move divisions there. Dotted lines are sea crossings. Squares are fortress levels, blue dots are factories.';
    else {
      const P = PROV[k], own = st.own[k]; info.innerHTML = '<b>' + esc(P[0]) + '</b> · ' + esc(LAND[own][0]) + '<br>' + st.army[k] + (st.army[k] === 1 ? ' division' : ' divisions') + ' · fortress ' + st.fort[k] + ' · factories ' + st.fac[k] + ' · earns ' + (22 + st.fac[k] * 26);
      if (own === me) { acts.hidden = false; const g = st.gold[me]; $('eu-div').disabled = g < COST.div; $('eu-fac').disabled = g < COST.fac || st.fac[k] >= 3; $('eu-fort').disabled = g < COST.fort || st.fort[k] >= 3; }
      if (own === me && t) {
        war.hidden = false; const max = st.army[k] - 1, sl = $('eu-n'), used = st.acted[k] === st.turn, foe = st.own[t] !== me; sl.max = Math.max(1, max); if (+sl.value > max || !sl.dataset.k || sl.dataset.k !== k + t) { sl.value = Math.max(1, max); sl.dataset.k = k + t; } const n = Math.min(max, +sl.value | 0);
        $('eu-war-h').textContent = (foe ? 'Attack ' : 'Move to ') + PROV[t][0]; $('eu-fight').hidden = $('eu-auto').hidden = !foe; $('eu-move').hidden = foe;
        $('eu-war-p').textContent = max < 1 ? 'One division must stay behind. Raise more first.' : used ? 'The divisions here have already marched this month.' : foe ? n + ' of your divisions against ' + st.army[t] + (st.fort[t] ? ' in a level ' + st.fort[t] + ' fortress' : '') + (this.adj[k][t] === 'sea' ? ', landing from the sea' : '') + '. The staff rates your chances at ' + Math.round(this.odds(n, st.army[t], st.fort[t]) * (this.adj[k][t] === 'sea' ? 80 : 100)) + ' in 100.' : 'Send ' + n + (n === 1 ? ' division.' : ' divisions.');
        $('eu-fight').disabled = $('eu-auto').disabled = $('eu-move').disabled = max < 1 || used || this.busy; sl.disabled = max < 2;
      }
    }
    $('eu-log').innerHTML = st.log.slice(-9).reverse().map(l => '<li>' + esc(l) + '</li>').join(''); $('eu-end').disabled = this.busy || !!this.ask;
  }
}
