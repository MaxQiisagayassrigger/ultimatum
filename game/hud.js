// game/hud.js — everything on the page that is not the 3D view: menus, the soldier's HUD, radar, tactical map, and all input.

import { CELL, GW, GH, B, U, TEAMS, HERO, PAGE_URL, GUNS, CLASSES, FAMILIES, armsFor, pickArms, unitName, MAPS, MAP_KEYS, LOOK_KEYS, LOOK_NAMES, MISSIONS, CREW, TECH, TECH_ORDER, BUILD_ORDER, ICBM, RULES, THROW, DUEL, duelKinds, duelMap, WEAPONS, RADAR, AIRCRAFT } from './data.js';
import { T_WATER, T_BRIDGE, T_TREE } from './sim.js';
import { S } from './scene.js';

const $ = (id) => document.getElementById(id);
const clock = (t) => { const s = Math.max(0, Math.floor(t / 10)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const UNIT_WORD = { rifle: 'rifle squad', bazooka: 'rocket team', tank: 'tank', arty: 'artillery gun', rocket: 'rocket truck', flame: 'flamethrower team', mortar: 'mortar team', atgun: 'anti-tank gun', heavy: 'heavy tank', howitzer: 'heavy howitzer', fighter: 'fighter', bomber: 'bomber', attack: 'ground-attack aircraft', hbomber: 'heavy bomber', jet: 'jet fighter', heli: 'attack helicopter', mbt: 'main battle tank', destroyer: 'destroyer', cruiser: 'cruiser', hero: 'soldier' };

const an = n => (/^(?:[AEIOaeio]|F-|M[0-9]|MQ|Sd|8)/.test(n) ? 'an ' : 'a ') + n;
export class HUD {
  constructor(game) {
    this.g = game; this.el = {}; this.locked = false; this.free = false; this.paused = false; this.tac = false; this.tacTarget = null; this.touch = false; this.sayT = 0; this.bannerT = 0; this.miniT = 0; this.dmgT = 0; this.xhT = 0; this.foe = false; this.first = true; this.promptText = '';
    for (const id of ['hud', 'home', 'lobby', 'how', 'settings', 'pause', 'end', 'loading', 'boot', 'view', 'xh', 'hitm', 'dmg', 'feed', 'say', 'banner', 'prompt', 'mini', 'vit', 'mwarn', 'pickm', 'hp-v', 'hp-bar', 'hp-k', 'ammo', 'am-mag', 'am-res', 'am-name', 'dead', 'dead-h', 'dead-p', 'dead-t', 'dp-front', 'dp-city', 'tac', 'tac-c', 'tac-h', 'tac-p', 'tac-fire', 'tac-x', 'netwait', 'nw-text', 'touch', 'names', 'w-me', 'w-foe', 'w-me-n', 'w-foe-n', 'w-clock', 'w-k', 'sl-1', 'sl-2', 'sl-g', 'sl-q', 'sl-m', 'sl-2n', 'sl-gn', 'ld-bar', 'ld-t', 'ld-h', 'netline', 'in-name', 'in-code', 'camp', 'skirm', 'obj', 'scope', 'cls', 'cls-d', 'tac-go', 'sl-1t', 'sl-2t', 'sl-gt', 'sl-b', 'end-note']) this.el[id] = $(id);
    this.mi = 0; this.pick = 0; this.objText = '';
    try { if (new URLSearchParams(location.search).has('nolock')) this.free = true; } catch (e) { /* no location */ }
    this.bindMenus(); this.bindInput();
  }

  // ------------------------------------------------------------------ menus
  bindMenus() {
    const g = this.g, on = (id, fn) => $(id).addEventListener('click', (e) => { g.audio.unlock(); g.audio.play('click'); fn(e); });
    const nm = this.el['in-name']; nm.value = g.settings.name || ''; nm.addEventListener('change', () => { g.settings.name = nm.value.trim().slice(0, 14); g.save(); });
    on('go-solo', () => this.openSkirm()); on('go-camp', () => this.openCamp()); on('go-eu', () => g.europe.open()); on('cp-x', () => this.show('camp', false)); on('sk-x', () => this.show('skirm', false));
    on('cp-start', () => g.startMission(this.mi)); on('sk-start', () => g.startSkirmish(g.settings.map, g.settings.look));
    on('dp-map', () => this.openTac()); on('tac-go', () => { if (this.pick) this.deploy(2, this.pick); });
    for (const [id, key] of [['cm-stance', 'stance'], ['cm-lane', 'lane'], ['cm-mix', 'mix']]) for (const b of $(id).children) b.addEventListener('click', () => { g.audio.play('click'); g.issue(['dir', key, +b.dataset.v]); this.say('Order sent to the staff.'); });
    CLASSES.forEach((c, i) => { const b = document.createElement('button'); b.textContent = c.name; b.addEventListener('click', () => { g.audio.play('click'); g.soldier.cls = i; g.settings.cls = i; g.save(); this.syncClass(); }); this.el.cls.appendChild(b); });
    $('set-mus').addEventListener('input', (e) => { g.settings.mus = e.target.value / 100; g.audio.setMusic(g.settings.mus); g.save(); });
    on('go-host', () => g.hostOnline()); on('go-join', () => g.joinOnline(this.el['in-code'].value));
    this.el['in-code'].addEventListener('keydown', (e) => { if (e.key === 'Enter') g.joinOnline(this.el['in-code'].value); });
    on('go-how', () => this.show('how', true)); on('how-x', () => this.show('how', false)); on('go-set', () => this.show('settings', true)); on('set-x', () => this.show('settings', false));
    on('pz-how', () => this.show('how', true)); on('pz-set', () => this.show('settings', true)); on('pz-resume', () => this.resume()); on('pz-quit', () => g.quit());
    on('lb-start', () => g.net.start()); on('lb-leave', () => g.leaveLobby()); on('lb-side', () => g.net.switchSide(this.lbSide));
    on('lb-link', () => { const url = PAGE_URL + '#m-' + g.net.code.toLowerCase(), w = $('lb-url-w'); $('lb-url').value = url; w.hidden = false; try { navigator.clipboard.writeText(url).then(() => { $('lb-link').textContent = 'Link copied'; }, () => { $('lb-url').select(); }); } catch (e) { $('lb-url').select(); } });
    on('end-again', () => g.again()); on('end-home', () => g.home());
    on('dp-front', () => this.deploy(1)); on('dp-city', () => this.deployHQ());
    $('set-assist').addEventListener('change', (e) => { g.settings.assist = !!e.target.checked; g.save(); });
    $('set-kb').addEventListener('change', (e) => { g.settings.kbOnly = !!e.target.checked; g.save(); });
    on('tac-x', () => this.closeTac()); on('tac-fire', () => { if (this.tacTarget) { g.issue(['nuke', this.tacTarget[0], this.tacTarget[1]]); this.say('Launch order sent.', true); this.closeTac(); } });
    for (const b of $('seg-q').children) b.addEventListener('click', () => { g.setQuality(b.dataset.v, false); this.syncSettings(); });
    $('set-vol').addEventListener('input', (e) => { g.settings.vol = e.target.value / 100; g.audio.setVolume(g.settings.vol); g.save(); });
    $('set-sens').addEventListener('input', (e) => { g.settings.sens = e.target.value / 100; g.save(); });
    this.syncSettings();
  }
  syncClass() {
    const g = this.g, sol = g.soldier, i = sol.cls, c = CLASSES[i]; [...this.el.cls.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); this.el['cls-d'].textContent = c.desc;
    // which weapons this soldier carries: a first and a second, each picked by name from the families the class may draw
    sol.load = g.settings.load || (g.settings.load = {}); const box = $('ld'), my = g.maxYear || 0; box.textContent = '';
    let L = sol.load[c.key]; if (!Array.isArray(L) || typeof L[0] !== 'string') L = sol.load[c.key] = [c.a, c.b]; const cur = pickArms(c, L, my);
    const line = (a) => a.from + ', ' + a.year + ' · ' + a.cal + (a.kind && a.kind !== 'flame' ? '' : a.kind ? '' : ' · ' + a.mag + (a.mag === 1 ? ' round' : ' rounds') + ' · ' + a.rpm + ' a minute');
    [['First weapon', 0], ['Second weapon', 1]].forEach(([label, slot]) => {
      const A = GUNS[cur[slot]], row = document.createElement('div'); row.className = 'ld-row'; const k = document.createElement('span'); k.className = 'k'; k.textContent = label; row.appendChild(k);
      const b = document.createElement('button'); b.className = 'arm-cur'; b.setAttribute('aria-expanded', String(this.armOpen === slot)); b.innerHTML = `<b>${esc(A.name)}</b><span>${esc(line(A))}</span>`;
      b.addEventListener('click', () => { g.audio.play('click'); this.armOpen = this.armOpen === slot ? -1 : slot; this.syncClass(); }); row.appendChild(b); box.appendChild(row);
      if (this.armOpen !== slot) return;
      const list = document.createElement('div'); list.className = 'arm-list';
      for (const f of (slot ? c.fb : c.fa)) {
        const ids = armsFor(c, slot, my).filter(id => GUNS[id].fam === f); if (!ids.length) continue;
        const h = document.createElement('h4'); h.textContent = FAMILIES[f].name; list.appendChild(h); const grid = document.createElement('div'); grid.className = 'arm-grid';
        for (const id of ids) { const a = GUNS[id], o = document.createElement('button'); o.innerHTML = `${esc(a.name)}<span>${a.year} · ${esc(a.from)}</span>`; o.setAttribute('aria-pressed', String(id === cur[slot])); o.addEventListener('click', () => { g.audio.play('click'); L[slot] = id; this.armOpen = -1; g.save(); this.syncClass(); }); grid.appendChild(o); }
        list.appendChild(grid);
      }
      box.appendChild(list);
    });
    if (my) { const p = document.createElement('p'); p.className = 'cls-d'; p.textContent = 'This battle was fought in ' + (g.mission ? g.mission.date.replace(/^.*?(\d{4})$/, '$1') : my) + ': only weapons that existed by ' + my + ' are issued.'; box.appendChild(p); }
    const kit = document.createElement('p'); kit.className = 'cls-d'; kit.textContent = 'Carries: ' + Object.keys(c.kit).map(k => c.kit[k] + ' × ' + THROW[k].name.toLowerCase()).join(', ') + '.'; box.appendChild(kit);
  }
  openCamp() {
    const g = this.g, done = g.settings.camp || {}, list = $('cp-list'); list.textContent = '';
    MISSIONS.forEach((m, i) => { const b = document.createElement('button'); b.innerHTML = `${esc(m.name)}<span>${esc(m.date)} &middot; ${esc(m.place)}</span>${done[m.id] ? '<i>Won</i>' : ''}`; b.setAttribute('aria-pressed', String(i === this.mi)); b.addEventListener('click', () => { g.audio.play('click'); this.mi = i; this.openCamp(); }); list.appendChild(b); });
    const m = MISSIONS[this.mi]; $('cp-brief').innerHTML = `<h3>${esc(m.name)}, ${esc(m.date)}</h3><p>${esc(m.brief)}</p><p class="goal">You command the ${esc(m.youName)}. ${esc(m.goal)}</p>`;
    this.show('camp', true);
  }
  openSkirm() {
    const g = this.g, st = g.settings, fill = (id, keys, cur, label, set) => { const el = $(id); el.textContent = ''; for (const k of keys) { const b = document.createElement('button'); b.textContent = label(k); b.setAttribute('aria-pressed', String(k === cur)); b.addEventListener('click', () => { g.audio.play('click'); set(k); g.save(); this.openSkirm(); }); el.appendChild(b); } };
    if (!MAPS[st.map]) st.map = 'valley'; if (!LOOK_NAMES[st.look]) st.look = 'dusk';
    if (!(st.team >= 1 && st.team <= 3)) st.team = 1;
    const duel = st.team === 1; st.duel = duelKinds(st.duel);
    fill('sk-team', [1, 2, 3], st.team, (k) => k + ' v ' + k, (k) => { st.team = k; });
    $('sk-duel-w').hidden = !duel; if (duel) this.kindButtons('sk-duel', st.duel, (k) => { st.duel = k; g.save(); this.openSkirm(); });
    $('sk-team-note').textContent = duel ? 'A duel. Two headquarters, the heavy weapons you choose here, and nobody else: no computer soldiers. Machines wait until someone gets in. Alone, the computer takes one enemy machine at a time. Destroy their headquarters to win.' : 'You and ' + (st.team === 2 ? 'one computer soldier' : 'two computer soldiers') + ' against ' + (st.team === 2 ? 'two' : 'three') + '. Each side shares one army.';
    fill('sk-map', MAP_KEYS, st.map, (k) => MAPS[k].name, (k) => { st.map = k; }); fill('sk-look', LOOK_KEYS, st.look, (k) => LOOK_NAMES[k], (k) => { st.look = k; });
    { const real = duel ? duelMap(st.map, st.duel) : st.map; $('sk-note').textContent = real !== st.map ? (real === 'strait' ? 'Ships need the sea, so this duel is fought on The Strait.' : 'That battlefield is laid out for armies, so this duel is fought on Tank Country.') : MAPS[st.map].note + '.'; }
    this.show('skirm', true);
  }
  syncSettings() { const s = this.g.settings; $('set-mus').value = Math.round((s.mus === undefined ? 0.55 : s.mus) * 100); for (const b of $('seg-q').children) b.setAttribute('aria-pressed', String(b.dataset.v === s.q)); $('set-vol').value = Math.round(s.vol * 100); $('set-sens').value = Math.round((s.sens || 1) * 100); $('set-assist').checked = s.assist !== false; $('set-kb').checked = !!s.kbOnly; }
  show(id, on) { this.el[id].hidden = !on; }
  // which screen: 'home' | 'loading' | 'play'
  view(v) {
    this.el.home.hidden = v !== 'home'; this.el.hud.hidden = v !== 'play'; this.el.loading.hidden = v !== 'loading';
    for (const id of ['lobby', 'pause', 'end', 'how', 'settings', 'camp', 'skirm']) this.el[id].hidden = true;
    if (v !== 'play') { this.unlock(); this.paused = false; this.tac = false; this.el.tac.hidden = true; this.el.dead.hidden = true; }
    if (v === 'play') { this.el.feed.textContent = ''; this.first = true; this.el.banner.classList.remove('on'); this.el.say.classList.remove('on'); this.el.touch.hidden = !this.touch; }
  }
  loading(p, text) { this.el['ld-bar'].style.width = Math.round(p * 100) + '%'; if (text) this.el['ld-t'].textContent = text; }
  netline(state, text) { this.el.netline.dataset.s = state; this.el.netline.textContent = text; }
  // Ground, Air and Sea as three switches; at least one stays on.
  kindButtons(id, cur, set) {
    const el = $(id); el.textContent = '';
    for (const k of 'gas') { const b = document.createElement('button'), on = cur.indexOf(k) >= 0; b.textContent = DUEL.names[k]; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', () => { this.g.audio.play('click'); const next = 'gas'.split('').filter(c => c === k ? !on : cur.indexOf(c) >= 0).join(''); if (next) set(next); }); el.appendChild(b); }
  }
  // The room before an online match: its code, its size and ground (the host's choice), and who sits where.
  lobby(info) {
    const g = this.g, host = info.role === 'h', key = JSON.stringify(info); this.show('lobby', true); if (key === this._lb) return; this._lb = key;
    $('lb-code').textContent = info.code; $('lb-k').textContent = host ? 'You are hosting' : 'Joining a match';
    const duel = info.n === 1, dk = duelKinds(info.duel), dmap = duel && MAPS[info.map] ? duelMap(info.map, dk) : duel && dk.indexOf('s') >= 0 ? 'strait' : info.map;
    const ground = MAPS[dmap] ? MAPS[dmap].name : 'a battlefield drawn by lot', mode = info.n + ' v ' + info.n + (duel ? ' duel (' + dk.split('').map(k => DUEL.names[k].toLowerCase()).join(', ') + ')' : '');
    $('lb-text').textContent = info.note || (host ? (info.people > 1 ? (duel ? 'Both players are here. Start when ready.' : info.people + ' soldiers are here. Start when ready. Computer soldiers take the empty places.') : (duel ? 'A duel: two players, a headquarters each and the heavy weapons chosen below. Give this code to the other player. Start alone and the computer plays the other side.' : 'Give this code to the others. They open this page, type the code and press Join. Computer soldiers take any place left empty.')) : info.seats.length ? 'Waiting for the host to start the war: ' + mode + ' on ' + ground + '.' : 'Looking for the match.');
    $('lb-cfg').hidden = !host;
    if (host) {
      const seg = (id, keys, cur, label, set) => { const el = $(id); el.textContent = ''; for (const k of keys) { const b = document.createElement('button'); b.textContent = label(k); b.setAttribute('aria-pressed', String(k === cur)); b.addEventListener('click', () => { g.audio.play('click'); set(k); }); el.appendChild(b); } };
      seg('lb-mode', [1, 2, 3], info.n, (k) => k + ' v ' + k, (k) => g.net.setMode(k)); $('lb-duel-w').hidden = !duel; if (duel) this.kindButtons('lb-duel', dk, (k) => g.net.setDuel(k)); seg('lb-map', [''].concat(MAP_KEYS), MAPS[info.map] ? info.map : '', (k) => k ? MAPS[k].name : 'Any', (k) => g.net.setMap(k));
    }
    $('lb-seats').innerHTML = info.seats.map((p) => `<div class="seat${p.side ? ' east' : ''}${p.human ? '' : ' empty'}"><span>${p.side ? 'East' : 'West'}</span><b>${p.human ? esc(p.name) + (p.me ? ' (you)' : '') : duel ? 'Nobody yet' : 'Computer'}</b></div>`).join('');
    const mine = info.seats.find((p) => p.me); this.lbSide = mine ? mine.side : 0;
    $('lb-start').hidden = !host; $('lb-start').disabled = !info.canStart; $('lb-link').hidden = !host; $('lb-side').hidden = !mine;
  }
  end(won, reason, rows, note, toMap) {
    this.el['end-note'].hidden = !note; this.el['end-note'].textContent = note || ''; $('end-again').textContent = toMap ? 'Back to the map' : 'Fight again'; $('end-home').hidden = !!toMap;
    this.unlock(); this.el.dead.hidden = true; this.el.tac.hidden = true; this.tac = false; this.show('pause', false);
    $('end-card').classList.toggle('end-win', won === 1); $('end-h').textContent = won === 1 ? 'Victory' : won === 0 ? 'Defeat' : 'Stalemate'; $('end-p').textContent = reason;
    $('end-stats').innerHTML = rows.map((r, i) => i === 0 ? `<tr><th>${r[0]}</th><th>${esc(r[1])}</th><th>${esc(r[2])}</th></tr>` : r[3] ? `<tr class="who"><td>${r[0]}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>` : `<tr><td>${r[0]}</td><td class="${parseFloat(r[1]) > parseFloat(r[2]) ? 'w' : ''}">${r[1]}</td><td class="${parseFloat(r[2]) > parseFloat(r[1]) ? 'w' : ''}">${r[2]}</td></tr>`).join('');
    this.show('end', true);
  }

  // ------------------------------------------------------------------ pointer and keys
  lock() {
    if (this.free || this.touch || this.g.settings.kbOnly) { this.locked = true; return; }      // keyboard only: the pointer is left alone
    const c = this.el.view, fail = () => { if (document.pointerLockElement !== c) { this.free = true; this.locked = true; } };
    if (document.pointerLockElement === c) { this.locked = true; return; }
    try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(fail); } catch (e) { fail(); }
  }
  unlock() { this.locked = false; try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* nothing to release */ } }
  get playing() { return this.g.mode === 'play' && !this.paused && !this.tac && !this.g.over; }
  pause() {
    if (this.g.mode !== 'play' || this.paused || this.g.over) return;
    this.paused = true; this.unlock(); this.g.soldier.fire = false; this.g.soldier.ads = false; this.g.soldier.keys = {}; $('pz-k').textContent = this.g.online ? 'The war goes on while you wait' : 'Paused'; this.show('pause', true);
  }
  resume() { this.paused = false; this.show('pause', false); this.show('how', false); this.show('settings', false); if (this.g.soldier.alive) this.lock(); }
  deploy(where, uid) {
    const g = this.g, s = g.war.sim.s, pl = s.seats[g.seat], sol = g.soldier; if (s.tick < pl.hdead + HERO.respawn || (sol.alive && (where !== 2 || s.tick < pl.moveAt))) return;
    sol.wantKind = ''; g.issue(['spawn', where, uid | 0, sol.cls]); this.el.dead.hidden = true; if (this.tac) this.closeTac(true); this.lock();
  }
  // ---- deploying at headquarters: on foot, or straight into any machine that is standing free
  machines() {
    const g = this.g, s = g.war.sim.s, me = g.me, pl = s.players[me], out = [], hang = s.duel ? s.duel.hang[me] : null, field = s.buildings.some(b => b.o === me && b.t === 'airfield' && b.prog >= 1 && b.hp > 0);
    const count = (k) => { let n = 0; for (const u of s.units) if (u.o === me && u.t === k && !u.drv && !u.cpu && u.hp > 0) n++; return n; };
    if (field) for (const k of AIRCRAFT) { const n = hang ? hang[k] | 0 : count(k); if (n > 0) out.push({ k, n, g: 'Aircraft' }); }
    for (const k of ['tank', 'heavy', 'mbt', 'atgun', 'arty', 'howitzer', 'rocket']) { const n = count(k); if (n > 0) out.push({ k, n, g: 'Ground' }); }
    for (const k of ['destroyer', 'cruiser']) { const n = count(k); if (n > 0) out.push({ k, n, g: 'Sea' }); }
    for (const o of out) { o.name = unitName(o.k, pl.fac); o.kind = U[o.k].name; }
    return out;
  }
  deployHQ() {
    const g = this.g, s = g.war.sim.s, se = s.seats[g.seat]; if (g.soldier.alive || s.tick < se.hdead + HERO.respawn) return;
    const list = this.machines(); if (!list.length) return this.deploy(0);
    this.picking = true; this.pkList = [{ k: '', n: 0, g: '', name: 'On foot', kind: 'With the weapons you chose' }].concat(list); this.pkSel = 0; this.el.dead.hidden = true; this.drawPick(); this.el.pickm.hidden = false; this.unlock();
  }
  drawPick() {
    let html = '', grp = '';
    this.pkList.forEach((o, i) => { if (o.g !== grp) { grp = o.g; if (grp) html += `<span class="pk-g">${grp}</span>`; } html += `<button class="pk-row" data-i="${i}" aria-selected="${i === this.pkSel}"><kbd>${i < 10 ? (i + 1) % 10 : ''}</kbd><b>${esc(o.name)}</b><span>${esc(o.kind)}${o.n > 1 ? ' · ' + o.n + ' ready' : ''}</span></button>`; });
    const el = $('pk-list'); el.innerHTML = html; for (const b of el.querySelectorAll('.pk-row')) b.addEventListener('click', () => this.choosePick(+b.dataset.i));
    const cur = el.querySelector('[aria-selected="true"]'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  pickKey(code) {
    const n = this.pkList.length;
    if (code === 'Escape' || code === 'Backspace') return this.closePick(false);
    if (code === 'ArrowDown' || code === 'KeyS' || code === 'ArrowRight' || code === 'KeyD') { this.pkSel = (this.pkSel + 1) % n; this.g.audio.play('click'); return this.drawPick(); }
    if (code === 'ArrowUp' || code === 'KeyW' || code === 'ArrowLeft' || code === 'KeyA') { this.pkSel = (this.pkSel + n - 1) % n; this.g.audio.play('click'); return this.drawPick(); }
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'KeyF' || code === 'Space') return this.choosePick(this.pkSel);
    const m = /^(?:Digit|Numpad)([0-9])$/.exec(code); if (m) { const i = (+m[1] + 9) % 10; if (i < n) this.choosePick(i); }
  }
  choosePick(i) { const it = this.pkList[i]; if (!it) return; this.closePick(true); this.deploy(0); this.g.soldier.wantKind = it.k; }
  closePick(done) { this.picking = false; this.el.pickm.hidden = true; if (!done && !this.g.soldier.alive && !this.g.over) this.el.dead.hidden = false; }
  bindInput() {
    const g = this.g, c = this.el.view;
    document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === c; if (this.free || this.touch || g.settings.kbOnly) return; this.locked = l; if (!l && this.playing && g.soldier.alive) this.pause(); });
    document.addEventListener('pointerlockerror', () => { if (document.pointerLockElement !== c && this.playing) { this.free = true; this.locked = true; } });
    window.addEventListener('blur', () => { g.soldier.keys = {}; g.soldier.fire = false; });
    document.addEventListener('keydown', (e) => {
      if (g.mode !== 'play' || e.target.tagName === 'INPUT') return;
      if (this.picking) { e.preventDefault(); if (!e.repeat || /^Arrow|^Key[WASD]$/.test(e.code)) this.pickKey(e.code); return; }
      if (e.code === 'Escape') { if (this.tac) this.closeTac(); else if (this.paused) this.resume(); else this.pause(); return; }
      if (e.code === 'KeyM' || e.code === 'Tab') { e.preventDefault(); if (!e.repeat && !this.paused && !g.over) { if (this.tac) this.closeTac(); else this.openTac(); } return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.playing) return;
      if (g.soldier.alive && ['Slash', 'Enter', 'NumpadEnter', 'Period', 'Quote'].includes(e.code)) e.preventDefault();      // fire and aim keys must not find in page or press a button
      if (!g.soldier.alive && (e.code === 'Digit1' || e.code === 'Digit2') && !e.repeat) return e.code === 'Digit1' ? this.deploy(1) : this.deployHQ();
      if (!e.repeat) g.soldier.key(e.code, true);
    });
    document.addEventListener('keyup', (e) => { g.soldier.key(e.code, false); });
    c.addEventListener('mousedown', (e) => {
      g.audio.unlock(); if (!this.playing || this.touch || g.settings.kbOnly) return;
      if (!this.locked) { if (g.soldier.alive) this.lock(); return; }
      if (e.button === 0) { g.soldier.fire = true; g.soldier.fireEdge = true; } else if (e.button === 2) g.soldier.ads = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) g.soldier.fire = false; else if (e.button === 2) g.soldier.ads = false; });
    window.addEventListener('mousemove', (e) => { if (this.locked && this.playing && !this.touch && !g.settings.kbOnly) { g.soldier.mdx += e.movementX || 0; g.soldier.mdy += e.movementY || 0; } });
    c.addEventListener('wheel', (e) => { e.preventDefault(); if (this.playing && this.locked && !g.settings.kbOnly) g.soldier.wheel(); }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    { // the map: a click picks or places; a drag on the Squads tab draws a selection box
      const c = this.el['tac-c'], at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * GW * CELL, (e.clientY - r.top) / r.height * GH * CELL, e.clientX, e.clientY]; };
      c.addEventListener('pointerdown', (e) => { if (e.button) return; this.tacDown = at(e); this.tacBox = null; try { c.setPointerCapture(e.pointerId); } catch (er) {} });
      c.addEventListener('pointermove', (e) => { const p = at(e); this.tacHover = p; const d = this.tacDown; if (d && this.tab === 'squads' && Math.hypot(p[2] - d[2], p[3] - d[3]) > 7) this.tacBox = [Math.min(d[0], p[0]), Math.min(d[1], p[1]), Math.max(d[0], p[0]), Math.max(d[1], p[1])]; });
      c.addEventListener('pointerup', (e) => { const d = this.tacDown; this.tacDown = null; if (!d) return; if (this.tacBox) { this.boxSelect(this.tacBox); this.tacBox = null; } else this.tacClick(e); this.drawTac(); });
      c.addEventListener('pointerleave', () => { this.tacHover = null; });
    }
    this.tab = 'orders'; this.sel = new Set(); this.placing = ''; this.bsel = 0; this.marks = [];
    const on = (id, f) => $(id).addEventListener('click', f);
    for (const b of $('tac-tabs').children) b.addEventListener('click', () => { g.audio.play('click'); this.setTab(b.dataset.t); });
    on('sq-near', () => { const sol = g.soldier, s = g.war.sim.s, x = sol.pos.x / S, z = sol.pos.z / S; this.sel.clear(); for (const u of s.units) if (u.o === g.me && u.t !== 'hero' && !u.drv && u.hp > 0 && (u.x - x) * (u.x - x) + (u.z - z) * (u.z - z) < 15 * 15) this.sel.add(u.id); this.drawTac(); });
    on('sq-none', () => { this.sel.clear(); this.drawTac(); }); on('sq-free', () => { g.issue(['release']); this.sel.clear(); this.say('All squads handed back to the staff.'); this.drawTac(); });
    for (const b of $('cm-eco').children) b.addEventListener('click', () => { g.audio.play('click'); g.issue(['dir', 'eco', +b.dataset.v]); this.say(+b.dataset.v ? 'The staff is running the city again.' : 'You are running the city. Nothing is built or trained unless you order it.', true); });
    on('bl-up', () => { if (this.bsel) g.issue(['upg', this.bsel]); }); on('bl-sell', () => { if (this.bsel) { g.issue(['sell', this.bsel]); this.bsel = 0; } });
    on('bl-road', () => { this.placing = this.placing === 'road' ? '' : 'road'; this.bsel = 0; this.drawTac(); });
    on('rs-icbm', () => { const b = g.war.sim.s.buildings.find(b => b.o === g.me && b.t === 'silo' && b.prog >= 1 && !b.armed && b.ml <= 0); if (b) { g.issue(['missile', b.id]); this.say('Missile ordered.', true); } });
    window.addEventListener('resize', () => { if (this.tac) this.sizeTac(); });
    // touch: left thumb moves, right thumb looks, buttons do the rest
    const sol = () => g.soldier, st = $('t-stick'), lk = $('t-look'); let sid = -1, sx = 0, sy = 0, lid = -1, lx = 0, ly = 0;
    window.addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; document.documentElement.classList.add('is-touch'); this.el.touch.hidden = g.mode !== 'play'; this.locked = true; } }, { passive: true, once: true });
    st.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sid = t.identifier; const r = st.getBoundingClientRect(); sx = t.clientX; sy = t.clientY; st.classList.add('on'); for (const n of st.children) { n.style.left = (sx - r.left) + 'px'; n.style.top = (sy - r.top) + 'px'; } e.preventDefault(); }, { passive: false });
    st.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === sid) { let dx = (t.clientX - sx) / 52, dy = (t.clientY - sy) / 52; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } sol().stick = [dx, -dy]; sol().touchSprint = l > 1.5 && dy < -0.7; const r = st.getBoundingClientRect(), k = st.children[1]; k.style.left = (sx - r.left + dx * 52) + 'px'; k.style.top = (sy - r.top + dy * 52) + 'px'; } e.preventDefault(); }, { passive: false });
    const sEnd = (e) => { for (const t of e.changedTouches) if (t.identifier === sid) { sid = -1; sol().stick = [0, 0]; sol().touchSprint = false; st.classList.remove('on'); } };
    st.addEventListener('touchend', sEnd); st.addEventListener('touchcancel', sEnd);
    lk.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; g.audio.unlock(); e.preventDefault(); }, { passive: false });
    lk.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === lid) { sol().mdx += (t.clientX - lx) * 2.6; sol().mdy += (t.clientY - ly) * 2.6; lx = t.clientX; ly = t.clientY; } e.preventDefault(); }, { passive: false });
    lk.addEventListener('touchend', (e) => { for (const t of e.changedTouches) if (t.identifier === lid) lid = -1; });
    const hold = (id, dn, up) => { const b = $(id); b.addEventListener('touchstart', (e) => { e.preventDefault(); g.audio.unlock(); b.classList.add('on'); dn(); }, { passive: false }); const end = (e) => { e.preventDefault(); b.classList.remove('on'); if (up) up(); }; b.addEventListener('touchend', end); b.addEventListener('touchcancel', end); };
    hold('t-fire', () => { sol().fire = true; sol().fireEdge = true; }, () => { sol().fire = false; });
    hold('t-ads', () => { sol().ads = !sol().ads; $('t-ads').classList.toggle('on', sol().ads); }, () => { $('t-ads').classList.toggle('on', sol().ads); });
    hold('t-jump', () => { sol().press('Space'); sol().keys.Space = true; }, () => { sol().keys.Space = false; }); hold('t-reload', () => sol().press('KeyR')); hold('t-swap', () => sol().wheel()); hold('t-gren', () => sol().press('KeyG'));
    hold('t-use', () => sol().press('KeyF')); hold('t-strike', () => sol().press('KeyQ')); hold('t-air', () => sol().press('KeyB')); hold('t-map', () => { if (this.tac) this.closeTac(); else this.openTac(); }); hold('t-pause', () => this.pause());
  }

  // ------------------------------------------------------------------ messages
  say(text, hot) { const e = this.el.say; e.textContent = text; e.classList.toggle('hot', !!hot); e.classList.add('on'); this.sayT = 4.2; }
  feed(text, cls) { const f = this.el.feed, d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls; f.appendChild(d); while (f.children.length > 6) f.removeChild(f.firstChild); setTimeout(() => { if (d.parentNode === f) f.removeChild(d); }, 7000); }
  banner(title, sub, secs = 3.5) { const b = this.el.banner; b.firstElementChild.textContent = title; b.lastElementChild.textContent = sub || ''; b.classList.add('on'); this.bannerT = secs; }
  hitMark(head) { const h = this.el.hitm; h.classList.remove('on'); h.classList.toggle('head', !!head); void h.offsetWidth; h.classList.add('on'); this.g.audio.play(head ? 'head' : 'hitm'); }
  onHurt(dmg, from, yaw, pos) {
    const d = this.el.dmg; let ang = 0;
    if (from) { const dx = from[0] - pos.x, dz = from[1] - pos.z; ang = Math.atan2(dx, -dz) + yaw; }
    d.style.transform = 'rotate(' + ang.toFixed(3) + 'rad)'; d.classList.add('on'); this.dmgT = 0.25; void d.offsetWidth;
  }
  onSpawn() { this.el.dead.hidden = true; this.first = false; }
  onDeath(e) {
    const g = this.g, s = g.war.sim.s; this.unlock(); if (this.tac) this.closeTac(true);
    this.el.dead.classList.remove('first'); this.el['dead-h'].textContent = 'You are down';
    { const k = s.seats[(e.kh | 0) - 1]; this.el['dead-p'].textContent = e.kb === g.me ? 'Caught in your own blast.' : k ? 'Killed by ' + k.name + '.' : 'Killed by the army of ' + s.players[1 - g.me].city + '.'; }
    this.syncClass(); this.el.dead.hidden = false;
  }
  askDeploy() { const d = this.el.dead, s = this.g.war.sim.s; this.syncClass(); d.classList.add('first'); this.el['dead-h'].textContent = 'Deploy'; this.el['dead-p'].textContent = s.duel ? 'A duel. Your machines are waiting at your base, and so is your headquarters: lose it and you lose.' : 'The army of ' + s.players[this.g.me].city + ' is moving on ' + s.players[1 - this.g.me].city + '. Choose where to join it.'; d.hidden = false; }
  onEvents(ev) {
    const g = this.g, s = g.war.sim.s, me = g.me, mySeat = g.seat, mine = s.players[me], foe = s.players[1 - me];
    for (const e of ev) {
      switch (e.e) {
        case 'udead':
          if (e.t === 'hero') {
            const who = s.seats[e.q], k = s.seats[(e.kh | 0) - 1], nm = who ? who.name : 'A soldier';
            if (e.q === mySeat) { if (k && k.side !== me) this.feed(k.name + ' is hunting you', 'foe'); }
            else if (e.kb === e.o) this.feed(nm + ' was caught in a blast from their own side', e.o === me ? 'foe' : 'me');
            else if (e.o !== me) this.feed((e.kh === mySeat + 1 ? 'You killed ' : k ? k.name + ' killed ' : 'Your army killed ') + nm, 'me');
            else this.feed(nm + ' is down', 'foe');
          }
          else if (e.kh === mySeat + 1 && e.kb === me) { this.feed('Enemy ' + UNIT_WORD[e.t] + ' destroyed', 'me'); g.audio.play('kill'); }
          break;
        case 'bdead':
          if (e.sold) break;
          if (e.kh === mySeat + 1 && e.kb === me) { this.feed('You destroyed their ' + B[e.t].name.toLowerCase(), 'me'); g.audio.play('kill'); }
          else if (e.t === 'hall') this.feed((e.o === me ? mine.city : foe.city) + ' has lost its City Hall', 'big');
          break;
        case 'armed': if (e.p === me) { this.say('Missile armed. Press M and choose the target.', true); g.audio.play('alarm'); } break;
        case 'launch':
          if (e.p === me) { this.banner('Missile away', mine.city + ' has launched', 3); this.feed('Your missile is in the air', 'me'); }
          else { this.banner('Incoming missile', 'Launched from ' + foe.city + '. Impact in ' + Math.round((s.missiles.find(m => m.id === e.id) || { left: 220 }).left / 10) + ' seconds', 4.5); this.feed(foe.city + ' has launched a missile', 'big'); }
          break;
        case 'air': if (e.p === me) this.feed('Your bombers are inbound', 'me'); else { this.banner('Air raid', 'Enemy bombers are coming in', 3); this.feed(foe.city + ' has called its bombers', 'big'); } break;
        case 'intercept': if (e.ok) this.feed('Missile shot down by an interceptor', 'big'); break;
        case 'nuke': this.feed((e.p === me ? foe.city : mine.city) + ' has been hit', 'big'); break;
        case 'strike': if (e.q !== mySeat && s.seats[e.q]) this.feed(s.seats[e.q].name + ' called artillery', e.p === me ? '' : 'foe'); break;
        case 'enter': if (e.q !== mySeat && s.seats[e.q]) this.feed(s.seats[e.q].name + ' took ' + an((CREW[e.t] || CREW.tank).name), e.p === me ? '' : 'foe'); break;
        case 'left': if (e.q !== mySeat && s.seats[e.q]) this.feed(s.seats[e.q].name + (e.drop ? ' lost the connection' : ' has left') + (s.duel ? '. The computer takes over their machines.' : '. A computer soldier takes the place.'), 'big'); break;
        case 'hfx': if (e.k === 'lk' && e.q !== mySeat) { const sol = g.soldier; if (e.a[0] === (sol.tank ? sol.tank.id : sol.id)) this.lkUntil = performance.now() + 4500; } break;
        case 'restock': if (e.p === me) this.feed('A new ' + unitName(e.t, mine.fac) + ' is ready at your base', ''); break;
        case 'cputake': if (e.p !== me) this.feed('The enemy has taken ' + an(unitName(e.t, foe.fac)), 'foe'); break;
        case 'wave': if (e.p === me) this.feed(e.n + ' fresh squads have reached your lines', 'me'); else if (e.left % 4 === 0) this.feed('Enemy reinforcements have arrived', 'foe'); break;
        case 'squad': if (e.q === mySeat) { const n = e.n, w = n === 1 ? '1 squad' : n + ' squads'; this.say(e.k === 'follow' ? (n ? w + ' with you. V sends them where you look, X lets them go.' : 'No squads close enough to follow you.') : e.k === 'send' ? (n ? w + ' moving out.' : 'No squads are following you. Press T near some first.') : (n ? w + ' back under staff orders.' : 'No squads were under your orders.'), n > 0); } break;
      }
    }
  }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    const g = this.g, el = this.el;
    if (this.sayT > 0) { this.sayT -= dt; if (this.sayT <= 0) el.say.classList.remove('on'); }
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) el.banner.classList.remove('on'); }
    if (this.dmgT > 0) { this.dmgT -= dt; if (this.dmgT <= 0) el.dmg.classList.remove('on'); }
    if (g.mode !== 'play') return;
    const sol = g.soldier, sim = g.war.sim, s = sim.s, me = g.me, pl = s.players[me], se = s.seats[g.seat], foe = s.players[1 - me], T = TEAMS;
    if (this._side !== me) { this._side = me; const r = document.documentElement.style; r.setProperty('--me', T[me].css); r.setProperty('--foe', T[1 - me].css); }
    const left = s.duel ? (p) => { const h = s.buildings.find(o => o.o === p && o.t === 'camp'); return h ? h.hp / h.mhp : 0; } : (p) => s.players[p].hpNow / (s.players[p].hpPeak || 1);      // in a duel the bars are the two headquarters
    el['w-me-n'].textContent = pl.city; el['w-foe-n'].textContent = foe.city; el['w-me'].style.width = Math.max(0, Math.min(100, left(me) * 100)).toFixed(1) + '%'; el['w-foe'].style.width = Math.max(0, Math.min(100, left(1 - me) * 100)).toFixed(1) + '%';
    el['w-clock'].textContent = clock(s.duel ? Math.max(0, DUEL.time - (s.tick - s.warTick)) : s.tick - s.warTick);
    const tk = sol.tank ? sim.um.get(sol.tank.id) : null, alive = sol.alive;
    // crosshair
    const hide = !alive || this.tac || (sol.adsT > 0.7 && !sol.gun.kind && !sol.tank);
    el.scope.hidden = !(alive && sol.scoped && !sol.tank && !this.tac);
    { const lim = s.limit, h = s.hold || (lim ? { p: 1 - lim.p, t: lim.t } : null), left = h ? h.t - (s.tick - s.warTick) : 0, txt = h ? (h.p === me ? 'Hold for <b>' + clock(left) + '</b>' : (lim ? 'Break them within <b>' : 'Break through within <b>') + clock(left) + '</b>') : s.duel ? 'Destroy their headquarters &nbsp; <b>' + s.duel.sc[me] + ' : ' + s.duel.sc[1 - me] + '</b>' : 'Destroy every enemy position'; if (txt !== this.objText) { this.objText = txt; el.obj.innerHTML = txt; } }
    el.xh.classList.toggle('hide', hide); el.xh.style.setProperty('--gap', (sol.tank ? 10 : 5 + sol.spread * 900 + Math.min(1, Math.hypot(sol.vel.x, sol.vel.z) / 5) * 7 + (sol.w === 1 ? 5 : 0)).toFixed(1) + 'px');
    this.xhT -= dt;
    if (this.xhT <= 0 && alive) {
      this.xhT = 0.09; const c = g.scene.camera, d = c.getWorldDirection(g.scene._v), k = sol.tank ? 13 : 0, h = g.scene.raycast(c.position.x + d.x * k, c.position.y + d.y * k, c.position.z + d.z * k, d.x, d.y, d.z, 260, me), foeHit = h.kind === 'unit' || h.kind === 'veh' || (h.kind === 'wall' && h.o !== me);
      if (foeHit !== this.foe) { this.foe = foeHit; el.xh.classList.toggle('foe', foeHit); }
    }
    // health or hull
    const hp = tk ? tk.hp / tk.mhp * 100 : alive ? sol.hp : 0; el['hp-k'].textContent = tk ? (CREW[tk.t] && CREW[tk.t].sp ? 'Hull' : 'Gun') : 'Health'; el['hp-v'].textContent = Math.max(0, Math.ceil(hp)); el['hp-bar'].style.width = Math.max(0, hp) + '%'; el.vit.classList.toggle('low', hp < 35);
    // weapon
    if (tk) { el['am-mag'].textContent = sol.tcool > 0 ? sol.tcool.toFixed(1) : 'Ready'; el['am-res'].textContent = ''; el['am-name'].textContent = unitName(tk.t, pl.fac); el.ammo.classList.toggle('low', sol.tcool > 0); }
    else { const A = sol.gun, fl = A.kind === 'flame'; el['am-mag'].textContent = sol.reload > 0 ? '--' : sol.mag[sol.w]; el['am-res'].textContent = fl ? '% fuel' : A.kind ? '/ ' + sol.rockets : '/ ' + A.mag; el['am-name'].textContent = sol.reload > 0 ? 'Reloading' : A.name; el.ammo.classList.toggle('low', sol.mag[sol.w] <= (A.kind ? 0 : Math.ceil(A.mag * 0.2))); }
    el['sl-1'].classList.toggle('on', !tk && sol.w === 0); el['sl-2'].classList.toggle('on', !tk && sol.w === 1); el['sl-1t'].textContent = GUNS[sol.slots[0]].short; el['sl-2t'].textContent = GUNS[sol.slots[1]].short; el['sl-2n'].textContent = GUNS[sol.slots[1]].kind && GUNS[sol.slots[1]].kind !== 'flame' ? sol.rockets + sol.mag[1] : ''; el['sl-1n'] && (el['sl-1n'].textContent = ''); el['sl-gt'].textContent = THROW[sol.tk].short; el['sl-gn'].textContent = sol.kit[sol.tk] || 0; el['sl-g'].classList.toggle('off', !(sol.kit[sol.tk] > 0));
    { const aw = Math.max(pl.airAt - s.tick, HERO.airFirst - (s.tick - s.warTick), 0); el['sl-b'].classList.toggle('off', aw > 0); el['sl-b'].lastElementChild.style.height = (Math.min(1, aw / HERO.airCd) * 100).toFixed(0) + '%'; el['sl-m'].hidden = !!pl.ban.nuclear || !!s.duel; el['sl-q'].hidden = el['sl-b'].hidden = !!s.duel; }
    const hasArty = !!pl.tech.ballistics, wait = Math.max(0, pl.strikeAt - s.tick); el['sl-q'].classList.toggle('off', !hasArty || wait > 0); el['sl-q'].lastElementChild.style.height = hasArty ? (wait / HERO.strikeCd * 100).toFixed(0) + '%' : '0';
    const silo = s.buildings.find(b => b.o === me && b.t === 'silo' && b.armed), arming = s.buildings.find(b => b.o === me && b.t === 'silo' && b.ml > 0);
    el['sl-m'].classList.toggle('hot', !!silo); el['sl-m'].classList.toggle('off', !silo); el['sl-m'].lastElementChild.style.height = !silo && arming ? (100 - arming.ml / 600 * 100).toFixed(0) + '%' : '0'; this.silo = silo || null;
    // prompt
    let pr = '';
    if (alive && !this.tac) { if (sol.tank) pr = ''; else if (sol.near) { const nu = sim.um.get(sol.near), C = nu && CREW[nu.t]; pr = C ? '<kbd>F</kbd>' + (C.sea ? 'Board the ' : C.sp ? 'Drive this ' : 'Man this ') + esc(unitName(nu.t, pl.fac)) : ''; } else if (sol.base && (sol.base.free[0] || sol.base.free[1])) { const b = sol.base, air = b.t === 'airfield'; pr = air ? b.have.map((k, i) => '<kbd>' + (i + 1) % 10 + '</kbd>' + esc(unitName(k, pl.fac))).join(' &nbsp; ') : (b.free[0] ? '<kbd>F</kbd>Take a destroyer' : '') + (b.free[0] && b.free[1] ? ' &nbsp; ' : '') + (b.free[1] ? '<kbd>' + (b.free[0] ? 'B' : 'F') + '</kbd>Take the cruiser' : ''); } else if (silo) pr = '<kbd>M</kbd>Missile ready: choose the target'; }
    if (!pr && alive) { const hm = sol.tank ? sol.tank.C.lock || '' : sol.gun.homing && sol.mag[sol.w] > 0 ? sol.gun.homing : ''; if (hm) { const lv = sol.lockId ? g.scene.uv.get(sol.lockId) : null; pr = lv ? '<kbd>&#9679;</kbd>Locked on the ' + esc(unitName(lv.t, foe.fac)) + (sol.tank ? (sol.tank.C.nogun ? ': fire' : ': Space') : ': fire') : hm === 'air' ? 'No lock: put the crosshair on an aircraft' : hm === 'any' ? 'No lock: put the crosshair on an aircraft or a vehicle' : 'No lock: put the crosshair on a vehicle'; } }
    if (pr !== this.promptText) { this.promptText = pr; el.prompt.innerHTML = pr; el.prompt.hidden = !pr; }
    { const mine = alive ? (sol.tank ? sol.tank.id : sol.id) : 0; let warn = 0;      // a missile in the air for you, or a launcher holding you: say so
      if (mine) { if ((this.lkUntil || 0) > performance.now()) warn = 2; else { for (const sh of s.shots) if (sh.tid === mine && !sh.tb && sh.o !== me && WEAPONS[sh.wk].guided) { warn = 2; break; } if (!warn && sol.tank && sol.tank.C.mode === 'fly') for (const b of s.buildings) if (b.o !== me && b.cur === mine && B[b.t].weapon && WEAPONS[B[b.t].weapon].guided) { warn = 1; break; } } }
      if (warn !== this._mw) { this._mw = warn; el.mwarn.hidden = !warn; el.mwarn.textContent = warn === 2 ? 'Missile  ·  C: flares' : 'Radar lock'; el.mwarn.classList.toggle('lk', warn === 1); }
      if (warn === 2) g.audio.play('warn'); }
    // waiting to deploy
    if (!alive && !g.over) {
      const left = se.hdead + HERO.respawn - s.tick; el['dp-front'].disabled = el['dp-city'].disabled = left > 0;
      el['dead-t'].textContent = left > 0 ? 'Back in ' + Math.ceil(left / 10) : this.touch ? '' : 'or press 1 for the front, 2 for headquarters and your machines';
      if (el.dead.hidden && !this.paused && !this.tac && !this.picking) { if (this.first) this.askDeploy(); else el.dead.hidden = false; }
    }
    // the other soldiers' names over their heads, and online the state of the link
    {
      let html = '';
      for (const o2 of s.seats) {              // names over the other soldiers: your side from further away than theirs
        if (o2.id === g.seat || g.over) continue; const o = sim.hero(o2.id); if (!o || o.in) continue;
        const v = g.scene.uv.get(o.id), p = v && v.sp && v.sp[0]; if (!p) continue;
        const q = g.scene.project(p[0], p[1] + 2.05, p[2]), mate = o2.side === me; if (q[2] && Math.hypot(p[0] - sol.pos.x, p[2] - sol.pos.z) < (mate ? 320 : 160)) html += `<span${mate ? ' class="me"' : ''} style="left:${q[0].toFixed(0)}px;top:${q[1].toFixed(0)}px">${esc(o2.name)}</span>`;
      }
      if (html !== this._names) { this._names = html; el.names.innerHTML = html; }
    }
    if (g.online) {
      const st = g.net.status(), txt = st === 'waiting' ? 'Waiting for ' + (g.net.waitingOn().join(', ') || 'the others') : st === 'resync' ? 'Re-syncing the battlefield' : st === 'lost' || st === 'gone' ? 'The others have left the war' : '';
      el.netwait.hidden = !txt; if (txt) el['nw-text'].textContent = txt;
    } else el.netwait.hidden = true;
    this.miniT -= dt; if (this.miniT <= 0) { this.miniT = 0.1; this.radar(); if (this.tac) this.drawTac(); }
  }

  // The round radar: you in the middle, forward is up.
  radar() {
    const fly = !!this.g.soldier.tank && this.g.soldier.tank.C.mode === 'fly';
    const g = this.g, c = this.el.mini, x = c.getContext('2d'), W = c.width, sol = g.soldier, sim = g.war.sim, s = sim.s, me = g.me, R = fly ? 560 : 130, k = W / 2 / R, px = fly ? sol.tank.x : sol.pos.x, pz = fly ? sol.tank.z : sol.pos.z;      // in the air the scope looks four times as far
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, W); x.translate(W / 2, W / 2); x.rotate(sol.yaw); x.scale(k, k); x.translate(-px, -pz);
    const cs = CELL * S, c0 = Math.max(0, Math.floor((px - R * 1.5) / cs)), c1 = Math.min(GW - 1, Math.ceil((px + R * 1.5) / cs)), z0 = Math.max(0, Math.floor((pz - R * 1.5) / cs)), z1 = Math.min(GH - 1, Math.ceil((pz + R * 1.5) / cs));
    for (let z = z0; z <= z1; z++) for (let cx = c0; cx <= c1; cx++) { const t = sim.terr[z * GW + cx]; if (t === T_WATER) x.fillStyle = 'rgba(70,130,160,.55)'; else if (t === T_BRIDGE) x.fillStyle = 'rgba(200,195,180,.5)'; else if (sim.roadG[z * GW + cx]) x.fillStyle = 'rgba(235,229,213,.13)'; else if (t === T_TREE) x.fillStyle = 'rgba(60,110,60,.3)'; else continue; x.fillRect(cx * cs, z * cs, cs + 0.5, cs + 0.5); }
    for (const b of s.buildings) { const d = B[b.t]; x.fillStyle = b.o === me ? TEAMS[me].css : TEAMS[1 - me].css; x.globalAlpha = 0.35 + 0.4 * b.hp / b.mhp; x.fillRect(b.cx * cs + 1.5, b.cz * cs + 1.5, d.w * cs - 3, d.h * cs - 3); }
    x.globalAlpha = 1;
    const zoom = fly ? 3.2 : 1;
    for (const u of s.units) { if (u.in) continue; const air = U[u.t].cls === 'air'; if (air && u.o !== me && !this.seesAir(u, px, pz)) continue; if (fly && sol.tank.id === u.id) continue; x.fillStyle = u.o === me ? TEAMS[me].css : TEAMS[1 - me].css; const r = (U[u.t].cls === 'ship' ? 6.5 : U[u.t].cls === 'veh' ? 4.2 : u.t === 'hero' ? 4.6 : air ? 3.4 : 2.6) * zoom; if (u.t === 'hero' && u.id === sol.id) continue;
      if (air) { const a = Math.atan2(u.dz || 0, u.dx || 1), ca = Math.cos(a), sa = Math.sin(a), X = u.x * S, Z = u.z * S, q = r * 1.5; x.beginPath(); x.moveTo(X + ca * q * 1.4, Z + sa * q * 1.4); x.lineTo(X - ca * q - sa * q, Z - sa * q + ca * q); x.lineTo(X - ca * q + sa * q, Z - sa * q - ca * q); x.closePath(); x.fill(); continue; }      // aircraft are arrowheads, pointing the way they fly
      x.beginPath(); x.arc(u.x * S, u.z * S, r, 0, 6.3); x.fill(); if (u.t === 'hero') { x.strokeStyle = '#fff'; x.lineWidth = 1.4; x.stroke(); } }
    if (fly || s.players[me].radar > 0) { for (const sh of s.shots) { if (sh.o === me || !WEAPONS[sh.wk].guided) continue; x.fillStyle = '#ff5a3c'; x.beginPath(); x.arc(sh.tx * S, sh.tz * S, 2.2 * zoom, 0, 6.3); x.fill(); } }
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = 'rgba(235,229,213,.82)'; x.font = '600 ' + Math.round(W / 15) + 'px sans-serif'; x.textAlign = 'center'; x.fillText(s.players[me].radar > 0 ? 'RADAR' : fly && sol.tank.C.sp > 60 ? 'OWN RADAR' : 'NO RADAR', W / 2, W * 0.14); if (fly) x.fillText(R + ' m', W / 2, W * 0.93);      // the scope is round: keep the words inside it
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(W / 2, W / 2 - 9); x.lineTo(W / 2 + 6, W / 2 + 7); x.lineTo(W / 2, W / 2 + 3); x.lineTo(W / 2 - 6, W / 2 + 7); x.closePath(); x.fill();
  }

  // Is this enemy aircraft on the scope? By eye when close; further off only with a radar station, or from a jet's own radar. Stealth shows only close in.
  seesAir(u, px, pz) {
    const g = this.g, s = g.war.sim.s, sol = g.soldier, d = Math.hypot(u.x * S - px, u.z * S - pz), st = !!U[u.t].stealth;
    if (d < (st ? RADAR.stealth : RADAR.eye)) return true; if (st) return false;
    return s.players[g.me].radar > 0 || (!!sol.tank && sol.tank.C.mode === 'fly' && sol.tank.C.sp > 60 && d < 900);
  }
  // ------------------------------------------------------------------ tactical map (and missile targeting)
  sizeTac() { const c = this.el['tac-c'], col = innerWidth <= 760, W = col ? innerWidth - 28 : innerWidth - 28 - 248, H = col ? innerHeight * 0.4 : innerHeight - 150, w = Math.max(160, Math.min(W, H * 104 / 60)); c.style.width = Math.floor(w) + 'px'; c.style.height = Math.floor(w * 60 / 104) + 'px'; }
  openTac() { if (this.g.mode !== 'play' || this.g.over) return; { const duel = !!this.g.war.sim.s.duel; this.el.tac.classList.toggle('duel', duel); if (duel && this.tab !== 'orders') this.setTab('orders'); } this.sizeTac(); this.tac = true; this.tacTarget = null; this.pick = 0; this.el.tac.hidden = false; this.el.dead.hidden = true; this.unlock(); this.g.soldier.fire = false; this.g.soldier.keys = {}; this.drawTac(); }
  closeTac(quiet) { this.tac = false; this.el.tac.hidden = true; if (!quiet && this.g.soldier.alive && !this.paused) this.lock(); }
  setTab(t) { this.tab = t; this.placing = ''; this.bsel = 0; for (const b of $('tac-tabs').children) b.setAttribute('aria-pressed', String(b.dataset.t === t)); for (const k of ['orders', 'squads', 'build', 'army', 'lab']) $('tb-' + k).hidden = k !== t; this.listKey = ''; this.drawTac(); }
  boxSelect(b) { const s = this.g.war.sim.s; if (!this.tacShift) this.sel.clear(); for (const u of s.units) if (u.o === this.g.me && u.t !== 'hero' && !u.drv && u.hp > 0 && u.x >= b[0] && u.x <= b[2] && u.z >= b[1] && u.z <= b[3]) this.sel.add(u.id); this.g.audio.play('click'); }
  tacClick(e) {
    const g = this.g, sim = g.war.sim, s = sim.s, c = this.el['tac-c'], r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * GW * CELL, z = (e.clientY - r.top) / r.height * GH * CELL;
    let best = 0, bd = 9; for (const u of s.units) { if (u.o !== g.me || u.t === 'hero' || u.hp <= 0) continue; const d = (u.x - x) * (u.x - x) + (u.z - z) * (u.z - z); if (d < bd) { bd = d; best = u.id; } }
    g.audio.play('click');
    if (this.tab === 'squads') {
      if (best) { if (this.sel.has(best)) this.sel.delete(best); else this.sel.add(best); return; }
      const ids = [...this.sel].filter(id => { const u = sim.um.get(id); return u && u.hp > 0; });
      if (!ids.length) return this.say('Select some squads first: drag a box over them.');
      g.issue(['squad', ids, Math.round(x * 10) / 10, Math.round(z * 10) / 10]); this.marks.push([x, z, 2.5]); this.say(ids.length + (ids.length === 1 ? ' squad' : ' squads') + ' ordered there.', true); return;
    }
    if (this.tab === 'build') {
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      if (this.placing === 'road') { if (sim.canRoad(g.me, cz * GW + cx)) g.issue(['road', [cz * GW + cx]]); else this.say('A road must continue from one of your roads, on open ground.'); return; }
      if (this.placing) { const d = B[this.placing], ox = cx - ((d.w - 1) >> 1), oz = cz - ((d.h - 1) >> 1), why = sim.canPlace(g.me, this.placing, ox, oz); if (why) this.say(why + '.'); else { g.issue(['build', this.placing, ox, oz]); this.say(d.name + ' ordered.', true); } return; }
      const id = cx >= 0 && cz >= 0 && cx < GW && cz < GH ? sim.occ[cz * GW + cx] : 0, bb = id > 0 ? sim.bm.get(id) : null; this.bsel = bb && bb.o === g.me ? bb.id : 0; return;
    }
    if (best) { this.pick = best; this.tacTarget = null; } else if (this.silo) { this.tacTarget = [Math.round(x * 10) / 10, Math.round(z * 10) / 10]; this.pick = 0; } else this.pick = 0;
  }
  // The lists beside the map: what can be built, trained and researched right now.
  tacLists() {
    const g = this.g, sim = g.war.sim, s = sim.s, me = g.me, pl = s.players[me], m = s.aim[me] || {}, money = Math.floor(pl.money), t = this.tab;
    const fill = (id, rows, onPick) => { const el = $(id), key = rows.map(r => r.join('|')).join(';'); if (key === this.listKey) return; this.listKey = key; el.textContent = ''; for (const r of rows) { const b = document.createElement('button'); b.innerHTML = '<span>' + esc(r[1]) + '</span><i>' + esc(r[2]) + '</i>'; b.title = r[3] || ''; b.disabled = !!r[4]; if (r[5]) b.setAttribute('aria-pressed', 'true'); if (r[6]) b.className = 'done'; b.addEventListener('click', () => onPick(r[0])); el.appendChild(b); } };
    if (t === 'build') {
      for (const b of $('cm-eco').children) b.setAttribute('aria-pressed', String(+b.dataset.v === (m.eco === 0 ? 0 : 1)));
      $('ec-stat').textContent = 'Funds ' + money + '   Income ' + (pl.inc >= 0 ? '+' : '') + pl.inc.toFixed(1) + ' a second\nPower ' + Math.round(pl.pu) + ' of ' + Math.round(pl.pw) + '   People ' + pl.pop + '   Jobs ' + pl.jobs;
      fill('bl-list', BUILD_ORDER.filter(k => !pl.ban[k]).map(k => { const d = B[k], lock = d.req && !pl.tech[d.req]; return [k, d.name, lock ? 'locked' : String(d.cost), lock ? 'Research ' + TECH[d.req].name + ' first. ' + d.desc : d.desc, lock || money < d.cost || !pl.hall ? 1 : 0, this.placing === k ? 1 : 0]; }), (k) => { this.placing = this.placing === k ? '' : k; this.bsel = 0; g.audio.play('click'); this.listKey = ''; });
      const bb = this.bsel ? sim.bm.get(this.bsel) : null; if (!bb) this.bsel = 0; $('bl-sel').hidden = false; $('bl-name').textContent = bb ? (B[bb.t].levels && bb.lvl ? B[bb.t].levels[bb.lvl].name : B[bb.t].name) + '  ' + Math.ceil(bb.hp) + ' / ' + bb.mhp : '';
      const up = bb && B[bb.t].levels && B[bb.t].levels[bb.lvl + 1]; $('bl-up').hidden = !bb; $('bl-sell').hidden = !bb || bb.t === 'hall'; $('bl-up').disabled = !up || bb.upg > 0 || bb.prog < 1 || money < (up ? up.cost : 0); $('bl-up').textContent = !bb ? '' : bb.upg > 0 ? 'Upgrading' : up ? 'Upgrade to ' + up.name + ' (' + up.cost + ')' : 'Fully upgraded';
      $('bl-road').textContent = this.placing === 'road' ? 'Laying roads: click the map' : 'Lay a road (' + RULES.roadCost + ' a square)'; $('bl-road').setAttribute('aria-pressed', String(this.placing === 'road'));
    } else if (t === 'army') {
      const have = {}, q = {}; for (const u of s.units) if (u.o === me) have[u.t] = (have[u.t] || 0) + 1; for (const b of s.buildings) if (b.o === me) for (const it of b.q) q[it.u] = (q[it.u] || 0) + 1;
      $('ar-stat').textContent = 'Funds ' + money + '   Supply ' + pl.sup + ' of ' + pl.cap;
      const room = {}; for (const b of s.buildings) if (b.o === me && b.prog >= 1 && b.q.length < RULES.queueMax) room[b.t] = 1;
      fill('ar-list', Object.keys(U).filter(k => k !== 'hero' && (U[k].cls !== 'ship' || s.buildings.some(b => b.o === me && b.t === 'shipyard'))).map(k => { const d = U[k], lock = d.req && !pl.tech[d.req], no = !room[d.from]; return [k, unitName(k, pl.fac) + '  ' + (have[k] || 0) + (q[k] ? ' +' + q[k] : ''), lock ? 'locked' : no ? 'no ' + B[d.from].name.toLowerCase() : String(d.cost), (unitName(k, pl.fac) !== d.name ? d.name + '. ' : '') + (lock ? 'Research ' + TECH[d.req].name + ' first. ' + d.desc : d.desc), lock || no || money < d.cost || pl.sup + d.sup > pl.cap ? 1 : 0]; }), (k) => { g.issue(['train', k]); g.audio.play('click'); });
    } else if (t === 'lab') {
      const r = pl.res; $('rs-stat').textContent = 'Funds ' + money + '   Labs ' + pl.labs + (r ? '\nWorking on ' + TECH[r.id].name + ', ' + Math.ceil(r.left / 10) + ' s left' : pl.labs ? '\nThe labs are idle.' : '\nBuild a Research Lab first.');
      fill('rs-list', TECH_ORDER.filter(k => !pl.ban[k]).map(k => { const d = TECH[k], done = pl.tech[k], now = r && r.id === k, lock = d.req && !pl.tech[d.req]; return [k, d.name, done ? 'done' : now ? 'in work' : lock ? 'locked' : String(d.cost), lock ? 'Research ' + TECH[d.req].name + ' first. ' + d.desc : d.desc, done || now || lock || r || pl.labs < 1 || money < d.cost ? 1 : 0, 0, done ? 1 : 0]; }), (k) => { g.issue(['research', k]); g.audio.play('click'); });
      const silo = s.buildings.find(b => b.o === me && b.t === 'silo' && b.prog >= 1 && !b.armed && b.ml <= 0); $('rs-icbm').hidden = !silo; $('rs-icbm').disabled = money < ICBM.cost; $('rs-icbm').textContent = 'Build a missile (' + ICBM.cost + ')';
    } else if (t === 'squads') { let n = 0; for (const id of this.sel) { const u = sim.um.get(id); if (u && u.hp > 0) n++; else this.sel.delete(id); } $('sq-n').textContent = n ? n + (n === 1 ? ' squad selected' : ' squads selected') : 'None selected'; }
  }
  drawTac() {
    const g = this.g, c = this.el['tac-c'], x = c.getContext('2d'), sim = g.war.sim, s = sim.s, me = g.me, k = c.width / (GW * CELL), sol = g.soldier;
    const m = s.aim[me] || {}, pl = s.players[me], se = s.seats[g.seat], pu = this.pick ? sim.um.get(this.pick) : null; if (!pu) this.pick = 0;
    for (const [id, v] of [['cm-stance', m.stance | 0], ['cm-lane', m.lane === undefined ? -1 : m.lane], ['cm-mix', m.mix | 0]]) for (const b of $(id).children) b.setAttribute('aria-pressed', String(+b.dataset.v === v));
    { const go = this.el['tac-go'], wait = Math.max(0, se.moveAt - s.tick), dead = se.hdead + HERO.respawn - s.tick; go.hidden = !pu; go.disabled = sol.alive ? wait > 0 : dead > 0; go.textContent = sol.alive ? (wait > 0 ? 'Move there in ' + Math.ceil(wait / 10) + ' s' : 'Move to this squad') : dead > 0 ? 'Deploy in ' + Math.ceil(dead / 10) + ' s' : 'Deploy with this squad'; }
    this.el['tac-h'].textContent = this.silo ? 'Choose the target' : 'Tactical map';
    this.el['tac-p'].textContent = s.duel ? 'Your side is in ' + (me ? 'blue, east' : 'amber, west') + '. Click one of your machines to come back beside it.' : this.silo ? (this.tacTarget ? 'Target set. Launch, or click somewhere else.' : 'Click the map where the missile should land. The staff fires on its own in ' + Math.max(0, Math.ceil((HERO.holdNuke - (s.tick - (this.silo.at || 0))) / 10)) + ' s.') : s.players[me].city + ' in ' + (me ? 'blue, east' : 'amber, west') + '. Your city will tell you when a missile is armed.';
    this.el['tac-fire'].hidden = !(this.silo && this.tacTarget);
    this.tacLists();
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#18221f'; x.fillRect(0, 0, c.width, c.height); x.scale(k, k);
    for (let z = 0; z < GH; z++) for (let cx = 0; cx < GW; cx++) { const t = sim.terr[z * GW + cx]; if (t === T_WATER) x.fillStyle = '#2f5f78'; else if (t === T_BRIDGE) x.fillStyle = '#9a968a'; else if (sim.roadG[z * GW + cx]) x.fillStyle = '#39413f'; else if (t === T_TREE) x.fillStyle = '#20352a'; else continue; x.fillRect(cx * CELL, z * CELL, CELL + 0.05, CELL + 0.05); }
    for (const b of s.buildings) { const d = B[b.t]; x.fillStyle = TEAMS[b.o].css; x.globalAlpha = 0.3 + 0.6 * b.hp / b.mhp; x.fillRect(b.cx * CELL + 0.2, b.cz * CELL + 0.2, d.w * CELL - 0.4, d.h * CELL - 0.4); }
    x.globalAlpha = 1;
    for (const u of s.units) { if (u.in) continue; if (u.o !== me && U[u.t].cls === 'air' && !this.seesAir(u, sol.pos.x, sol.pos.z)) continue; x.fillStyle = TEAMS[u.o].css; x.beginPath(); x.arc(u.x, u.z, U[u.t].cls === 'ship' ? 1.9 : U[u.t].cls === 'veh' ? 1.1 : u.t === 'hero' ? 1.3 : U[u.t].cls === 'air' ? 0.9 : 0.7, 0, 6.3); x.fill(); if (u.t === 'hero') { x.strokeStyle = '#fff'; x.lineWidth = 0.35; x.stroke(); } }
    x.lineWidth = 0.4; for (const m of s.missiles) { x.strokeStyle = TEAMS[m.o].css; x.setLineDash([1.5, 1.5]); x.beginPath(); x.moveTo(m.sx, m.sz); x.lineTo(m.tx, m.tz); x.stroke(); x.setLineDash([]); x.beginPath(); x.arc(m.tx, m.tz, 6, 0, 6.3); x.stroke(); }
    if (sol.alive) { x.save(); x.translate(sol.pos.x / S, sol.pos.z / S); x.rotate(-sol.yaw); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -2.6); x.lineTo(1.7, 2); x.lineTo(0, 1); x.lineTo(-1.7, 2); x.closePath(); x.fill(); x.restore(); }
    if (pu) { x.strokeStyle = '#fff'; x.lineWidth = 0.5; x.beginPath(); x.arc(pu.x, pu.z, 3, 0, 6.3); x.stroke(); }
    if (this.tab === 'squads') {
      x.strokeStyle = '#fff'; x.lineWidth = 0.45; for (const id of this.sel) { const u = sim.um.get(id); if (u) { x.beginPath(); x.arc(u.x, u.z, 1.9, 0, 6.3); x.stroke(); } }
      x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 0.3; for (const u of s.units) if (u.o === me && (u.fl || u.pc > s.tick)) { x.beginPath(); x.arc(u.x, u.z, 1.4, 0, 6.3); x.stroke(); if (u.k) { x.beginPath(); x.moveTo(u.x, u.z); x.lineTo(u.ox, u.oz); x.stroke(); } }
      if (this.tacBox) { const b = this.tacBox; x.strokeStyle = '#fff'; x.lineWidth = 0.4; x.setLineDash([1.2, 1.2]); x.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); x.setLineDash([]); }
    }
    if (this.tab === 'build') {
      const h = this.tacHover, bb = this.bsel ? sim.bm.get(this.bsel) : null;
      if (bb) { const d = B[bb.t]; x.strokeStyle = '#fff'; x.lineWidth = 0.5; x.strokeRect(bb.cx * CELL, bb.cz * CELL, d.w * CELL, d.h * CELL); }
      if (h && this.placing) { const cx = Math.floor(h[0] / CELL), cz = Math.floor(h[1] / CELL);
        if (this.placing === 'road') { x.fillStyle = sim.canRoad(me, cz * GW + cx) ? 'rgba(120,255,140,.6)' : 'rgba(255,80,60,.6)'; x.fillRect(cx * CELL, cz * CELL, CELL, CELL); }
        else { const d = B[this.placing], ox = cx - ((d.w - 1) >> 1), oz = cz - ((d.h - 1) >> 1), ok = sim.canPlace(me, this.placing, ox, oz) === ''; x.fillStyle = ok ? 'rgba(120,255,140,.55)' : 'rgba(255,80,60,.55)'; x.fillRect(ox * CELL, oz * CELL, d.w * CELL, d.h * CELL); x.strokeStyle = ok ? '#9f9' : '#f64'; x.lineWidth = 0.35; x.strokeRect(ox * CELL, oz * CELL, d.w * CELL, d.h * CELL); } }
      for (const b of s.buildings) if (b.o === me && b.prog < 1) { const d = B[b.t]; x.strokeStyle = '#ffd98a'; x.lineWidth = 0.35; x.setLineDash([0.8, 0.8]); x.strokeRect(b.cx * CELL + 0.2, b.cz * CELL + 0.2, d.w * CELL - 0.4, d.h * CELL - 0.4); x.setLineDash([]); }
    }
    { let n = 0; for (const mk of this.marks) { mk[2] -= 0.1; if (mk[2] <= 0) continue; this.marks[n++] = mk; x.strokeStyle = 'rgba(255,255,255,' + Math.min(1, mk[2]).toFixed(2) + ')'; x.lineWidth = 0.45; x.beginPath(); x.arc(mk[0], mk[1], 2 + (2.5 - mk[2]) * 1.6, 0, 6.3); x.stroke(); } this.marks.length = n; }
    if (this.tacTarget) { const t = this.tacTarget; x.strokeStyle = '#ff4b36'; x.lineWidth = 0.5; x.beginPath(); x.arc(t[0], t[1], 7, 0, 6.3); x.stroke(); x.globalAlpha = 0.25; x.fillStyle = '#ff4b36'; x.beginPath(); x.arc(t[0], t[1], 24, 0, 6.3); x.fill(); x.globalAlpha = 1; x.beginPath(); x.moveTo(t[0] - 10, t[1]); x.lineTo(t[0] + 10, t[1]); x.moveTo(t[0], t[1] - 10); x.lineTo(t[0], t[1] + 10); x.stroke(); }
  }
}
