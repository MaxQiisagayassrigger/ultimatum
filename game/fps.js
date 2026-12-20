// game/fps.js — you. A soldier on foot with a rifle, a rocket launcher and grenades, who can climb into a friendly tank,
// call artillery onto what the crosshair is on, and choose where the city's strategic missile lands.
// Movement and aiming happen here at full frame rate; what matters to the war is sent to the simulation as commands.

import * as THREE from './three.js';
import { WEAPONS, HERO, GUNS, CLASSES, CREW, THROW, U, B, CELL, WORLD_W, WORLD_H, pickArms, unitName, FLARE, RADAR, AIRCRAFT } from './data.js';
import { S, TRACER } from './scene.js';
import { gunView, handsGeo, gloss } from './models.js';

const EYE = 1.68, EYE_C = 1.08, RAD = 0.38, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const r2 = (v) => Math.round(v * 100) / 100, r1 = (v) => Math.round(v * 10) / 10;
function angTo(a, b, max) { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return a + clamp(d, -max, max); }
const PAD_DZ = 0.18;      // a stick resting off centre, or a worn one, must not creep
function padAxis(v) { const a = Math.abs(v || 0); if (a <= PAD_DZ) return 0; const s = (a - PAD_DZ) / (1 - PAD_DZ); return v < 0 ? -s : s; }
function padVec(x, y) { const m = Math.hypot(x, y); if (!m || m <= PAD_DZ) return [0, 0]; const s = Math.min(1, (m - PAD_DZ) / (1 - PAD_DZ)) / m; return [x * s, y * s]; }

// where each kind of weapon sits in view: from the hip, and raised to the eye
const POSE = { gun: { hip: [0.15, -0.162, -0.38], ads: [0, -0.0835, -0.27] }, sniper: { hip: [0.15, -0.162, -0.38], ads: [0, -0.085, -0.16] }, pistol: { hip: [0.13, -0.15, -0.34], ads: [0, -0.066, -0.3] }, launcher: { hip: [0.2, -0.15, -0.3], ads: [0.07, -0.105, -0.22] }, mortar: { hip: [0.17, -0.2, -0.34], ads: [0.12, -0.17, -0.3] }, flamer: { hip: [0.17, -0.2, -0.36], ads: [0.09, -0.15, -0.32] }, revolver: { hip: [0.13, -0.15, -0.34], ads: [0, -0.07, -0.3] }, faust: { hip: [0.19, -0.13, -0.34], ads: [0.075, -0.075, -0.26] }, gl: { hip: [0.15, -0.17, -0.38], ads: [0, -0.1, -0.3] } };
const poseOf = (k) => POSE[k] || POSE.gun;

export class Soldier {
  constructor(game) {
    this.g = game; this.sc = game.scene; this.cam = this.sc.camera;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.eye = EYE; this.alive = false; this.id = 0; this.hp = 0; this.lastHp = 0;
    this.keys = {}; this.mdx = 0; this.mdy = 0; this.fire = false; this.fireEdge = false; this.ads = false; this.adsT = 0; this.crouch = false; this.onGround = true; this.swim = false;
    this.stick = [0, 0]; this.touchSprint = false;
    this.padMove = [0, 0]; this.padLook = [0, 0]; this.padSprint = false; this.padPrev = []; this.padAds = false;
    this.cls = 0; this.slots = ['garand', 'bazooka']; this.w = 0; this.mag = [8, 1]; this.rockets = 4; this.lobs = []; this.cool = 0; this.reload = 0; this.swapT = 0; this.spread = 0; this.kick = 0; this.rp = 0; this.ry = 0; this.bobT = 0; this.land = 0; this.regenR = 0; this.regenG = 0; this.gcool = 0; this.flash = 0;
    this.tank = null; this.tcool = 0; this.myRockets = []; this.myGren = []; this.pending = []; this.near = 0; this.nearT = 0; this.deadT = 0; this.killer = -1; this.hurt = 0; this.hurtDir = null; this.sway = [0, 0]; this.fov = 74; this.time = 0;
    // the weapon in your hands: Blender models, sleeves in your army's cloth, bare steel shinier than wood and leather
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.0, envMapIntensity: 0.4 }); this.vmTint = { value: new THREE.Color(0.2, 0.235, 0.105) };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTint = this.vmTint;
      sh.vertexShader = 'attribute float mask; uniform vec3 uTint;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb *= mix(vec3(1.0), uTint, step(0.5, mask) * step(mask, 1.5));');
      gloss(sh, 0.32, 0.45);
    };
    this.sc.envMats.push(mat); if (this.sc.env) mat.envMap = this.sc.env;
    this.vmk = {}; this.vmz = {}; this.vm = []; this.vmMat = mat; this.hgeo = {};          // view models are built the first time a weapon is held
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 1, 32, 32, 30); gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(0.25, 'rgba(255,180,80,0.55)'); gr.addColorStop(1, 'rgba(255,110,20,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,215,150,0.75)'; c.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.3, r = 15 + (i * 37 % 14); c.lineWidth = 2 + (i % 3); c.beginPath(); c.moveTo(32, 32); c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); c.stroke(); }
    this.flashM = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, color: new THREE.Color(3.2, 2.3, 1.2) }));
    this.flashM.position.set(0, 0.012, -0.86); this.flashM.visible = false;
    this.gMesh = []; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2c3326, roughness: 0.7 })); m.visible = false; this.sc.scene.add(m); this.gMesh.push(m); }
    // the arc a throw will follow, drawn while G is held
    this.kit = {}; this.tk = 'frag'; this.cook = false; this.load = {};
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48 * 3), 3)); this.arc = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xfff1c8, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.9, depthTest: false })); this.arc.frustumCulled = false; this.arc.visible = false; this.arc.renderOrder = 20; this.sc.scene.add(this.arc);
      const r = new THREE.RingGeometry(0.55, 0.7, 24); r.rotateX(-Math.PI / 2); this.arcEnd = new THREE.Mesh(r, new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.85, depthTest: false })); this.arcEnd.visible = false; this.arcEnd.renderOrder = 20; this.sc.scene.add(this.arcEnd); }
    this._d = new THREE.Vector3(); this._r = new THREE.Vector3(); this._u = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ');
  }
  get me() { return this.g.me; }
  get sim() { return this.g.war.sim; }
  get gun() { return GUNS[this.slots[this.w]]; }
  // the model of a weapon in the player's hands: the gun, and the pair of hands that fits it
  vmOf(k) {
    let m = this.vmk[k]; if (m) return m;
    const v = gunView(GUNS[k].mdl); m = this.vmk[k] = new THREE.Mesh(v.geo, this.vmMat); m.visible = false; m.frustumCulled = false; this.vmz[k] = [v.mz, v.my];
    if (v.rig) { const hg = this.hgeo[v.rig] || (this.hgeo[v.rig] = handsGeo(v.rig)), h = new THREE.Mesh(hg, this.vmMat); h.frustumCulled = false; m.add(h); }
    this.sc.vmScene.add(m); this.vm.push(m); return m;
  }
  get klass() { return CLASSES[this.cls] || CLASSES[0]; }
  hideGuns() { for (const m of this.vm) m.visible = false; this.sc.vmOn = false; }
  reset() { this.alive = false; this.id = 0; this.tank = null; this.sc.drive = null; this.sc.myHero = 0; this.myRockets.length = 0; this.myGren.length = 0; this.pending.length = 0; this.keys = {}; this.fire = false; this.ads = false; this.deadT = 0; this.hurt = 0; this.lobs.length = 0; for (const m of this.gMesh) m.visible = false; this.padPrev = []; this.padMove = [0, 0]; this.padLook = [0, 0]; this.padSprint = false; this.padAds = false; }

  // ---------------------------------------------------------------- input (the page calls these)
  // Without a mouse: the arrow keys look, Enter or / fires (hold), . raises and lowers the sights, E snaps onto the nearest enemy in view.
  key(code, down) {
    if (code === 'Enter' || code === 'Slash' || code === 'NumpadEnter') { if (down && !this.keys[code]) { this.fire = true; this.fireEdge = true; this.kfAt = this.time; } else if (!down) this.fire = false; this.keys[code] = down; return; }
    if (code === 'Period' || code === 'NumpadDecimal') { if (down && !this.keys[code] && this.alive) this.ads = !this.ads; this.keys[code] = down; return; }
    if (code === 'KeyE') { if (down && !this.keys[code]) this.snapAim(); this.keys[code] = down; return; }
    if (down && !this.keys[code]) this.press(code); else if (!down && this.keys[code] && code === 'KeyG') this.throwGrenade();
    this.keys[code] = down;
  }
  press(code) {
    if (!this.alive) return;
    if (code === 'KeyF') return this.use();
    if (code === 'KeyB' && !this.tank && this.base) return this.use(1);
    if (/^Digit[0-9]$/.test(code) && !this.tank && this.base && this.base.t === 'airfield') { const k = this.base.have[(+code.slice(5) + 9) % 10]; if (k) { this.pending.push(['board', k]); return; } }
    if (this.tank) { if (code === 'KeyT') this.squad('follow'); else if (code === 'KeyV') this.squad('send'); else if (code === 'KeyX') this.squad('release'); return; }
    if (code === 'Digit1') this.swap(0); else if (code === 'Digit2') this.swap(1);
    else if (code === 'KeyR') this.startReload(); else if (code === 'KeyG') this.cook = true; else if (code === 'Digit3' || code === 'KeyH') this.nextThrow(); else if (code === 'KeyQ') this.callStrike(); else if (code === 'KeyB') this.callAir();
    else if (code === 'KeyT') this.squad('follow'); else if (code === 'KeyV') this.squad('send'); else if (code === 'KeyX') this.squad('release');
    else if (code === 'KeyC') this.crouch = !this.crouch;
    else if (code === 'Space') { if (this.crouch) this.crouch = false; else if (this.onGround && !this.swim) { this.vel.y = 7.0; this.onGround = false; } }
  }
  swap(i) { if (i === this.w || this.swapT > 0) return; this.w = i; this.swapT = 0.45; this.reload = 0; this.ads = false; this.g.audio.play('swap'); }
  wheel() { if (this.alive && !this.tank) this.swap(1 - this.w); }
  startReload() {
    const a = this.gun; if (this.reload > 0 || this.mag[this.w] >= a.mag) return;
    if (a.kind && a.kind !== 'flame' && this.rockets <= 0) return;
    this.reload = a.reload; this.g.audio.play('reload');
  }

  // ---------------------------------------------------------------- gamepad
  // The standard mapping, polled every frame: left stick moves, right stick looks, RT fires.
  // Buttons go through key() so the pad does exactly what the keyboard does: A jumps (and is held for a
  // vehicle's second weapon), B crouches and drops flares, X reloads, Y swaps, LB cooks a grenade for as
  // long as it is held, RB uses a vehicle. LT aims while held; clicking the right stick snaps onto the
  // nearest enemy in view. Nothing is pressed while the map, a menu or a pause is up, and letting go of
  // a button (or the pad vanishing) releases everything it was holding.
  pollGamepad() {
    let gp = null;
    try { if (typeof navigator !== 'undefined' && navigator.getGamepads) for (const p of navigator.getGamepads()) if (p && p.connected !== false) { gp = p; if (p.mapping === 'standard') break; } } catch (e) { gp = null; }
    const live = !!gp && this.g.hud && this.g.hud.playing && !this.g.hud.picking;
    const down = [];
    for (let i = 0; i < 16; i++) { const b = live && gp.buttons ? gp.buttons[i] : null; down[i] = !!(b && (b.pressed || b.value > 0.25)); }
    const ax = (i) => live && gp.axes ? gp.axes[i] || 0 : 0;
    const mv = padVec(ax(0), ax(1)); this.padMove = [mv[0], -mv[1]]; this.padSprint = down[10] || Math.hypot(ax(0), ax(1)) > 0.92;
    this.padLook = [padAxis(ax(2)), -padAxis(ax(3))];
    const prev = this.padPrev || [];
    const tap = (i) => down[i] && !prev[i], letGo = (i) => !down[i] && prev[i];
    if (down[6] && !this.padAds) { this.ads = true; this.padAds = true; } else if (!down[6] && this.padAds) { this.ads = false; this.padAds = false; }      // LT aim, held
    if (tap(7)) this.key('Enter', true); else if (letGo(7)) this.key('Enter', false);          // RT fire
    if (tap(0)) this.key('Space', true); else if (letGo(0)) this.key('Space', false);         // A jump, second weapon
    if (tap(1)) this.key('KeyC', true); else if (letGo(1)) this.key('KeyC', false);           // B crouch, flares
    if (tap(2)) this.key('KeyR', true); else if (letGo(2)) this.key('KeyR', false);           // X reload
    if (tap(3)) this.wheel();                                                                  // Y swap weapon
    if (tap(4)) this.key('KeyG', true); else if (letGo(4)) this.key('KeyG', false);           // LB grenade: hold to aim, let go to throw
    if (tap(5)) this.key('KeyF', true); else if (letGo(5)) this.key('KeyF', false);           // RB use
    if (tap(11)) this.snapAim();                                                               // R3 snap onto the nearest enemy in view
    this.padPrev = down;
  }

  // ---------------------------------------------------------------- what the simulation tells us
  onEvents(ev) {
    const me = this.me, seat = this.g.seat, sc = this.sc;
    for (const e of ev) {
      if (e.e === 'hspawn' && e.q === seat) {
        if (this.wantKind) { this.pending.push(['take', this.wantKind]); this.wantKind = ''; }
        this.id = e.id; sc.myHero = e.id; this.alive = true; this.vmTint.value.fromArray(sc.cloth[me]).multiplyScalar(0.8); this.tank = null; sc.drive = null; this.pos.set(e.x * S, 0, e.z * S); this.pos.y = sc.groundY(this.pos.x, this.pos.z); this.vel.set(0, 0, 0);
        this.yaw = this.faceEnemy(); this.pitch = 0; this.eye = EYE; this.crouch = false; { const c = this.klass, L = this.loadout(); this.slots = [L[0], L[1]]; this.mag = [GUNS[L[0]].mag, GUNS[L[1]].mag]; this.rockets = c.extra; this.kit = Object.assign({}, c.kit); this.tk = Object.keys(c.kit)[0]; this.cook = false; } this.reload = 0; this.cool = 0.3; this.w = 0; this.hp = this.lastHp = HERO.hp; this.hurt = 0; this.deadT = 0; this.swapT = 0.4;
        this.g.hud.onSpawn();
      } else if (e.e === 'udead' && e.id === this.id && this.id) {
        this.alive = false; this.id = 0; sc.myHero = 0; this.tank = null; sc.drive = null; this.deadT = 0; this.killer = e.kb; this.fire = false; this.ads = false; this.hideGuns();
        this.g.audio.play('down'); this.g.hud.onDeath(e);
      } else if (e.e === 'enter' && e.q === seat) {
        const u = this.sim.um.get(e.id); if (!u) continue;
        const a = Math.atan2(-u.dz, u.dx), C = CREW[u.t] || CREW.tank; const fly = C.mode === 'fly'; this.tank = { id: e.id, kind: u.t, C, x: u.x * S, z: u.z * S, y: fly ? U[u.t].alt * S : 0, pitch: 0, roll: 0, ang: a, tang: a, sp: fly ? C.sp * 0.85 : 0, salvo: 0, st: 0, hum: 0 }; if (fly || C.sea) { this.yaw = a - Math.PI / 2; this.pitch = fly ? 0 : -0.24; } this.tcool = 0.6; this.ads = false; this.g.audio.play('hatch'); this.g.hud.say(unitName(u.t, this.sim.s.players[this.me].fac) + '. ' + C.say + ' F to get out.');
      } else if (e.e === 'exit' && e.q === seat) {
        const was = this.tank, flew = !!was && was.C.mode === 'fly'; this.tank = null; sc.drive = null; this.arcEnd.visible = false; this.arcEnd.scale.setScalar(1); this.pos.set(e.x * S, 0, e.z * S); this.pos.y = sc.groundY(this.pos.x, this.pos.z); this.vel.set(0, 0, 0); this.swapT = 0.4;
        if (flew && e.remote) this.g.hud.say(e.boom ? 'The drone is shot down. You are still at the airfield.' : 'You let go of the drone.', true);
        else if (flew) { this.pos.set(was.x, Math.max(this.pos.y, was.y - 2), was.z); this.chute = true; this.onGround = false; this.pitch = Math.max(-0.5, Math.min(0.3, this.pitch)); this.g.hud.say(e.boom ? 'You are hit and going down. Your parachute is open.' : 'You bail out. Your parachute is open.', true); }
        else if (e.boom && was && was.C.sea) this.g.hud.say('She is going down. Swim for the shore.', true);
        else if (e.boom) this.g.hud.say('Your vehicle is destroyed. Get clear.', true);
      }
    }
  }
  faceEnemy() {
    const s = this.sim.s, eh = s.buildings.find(b => b.o !== this.me && b.t === 'hall') || s.buildings.find(b => b.o !== this.me); if (!eh) return this.me ? Math.PI / 2 : -Math.PI / 2;
    const c = this.sim.bcenter(eh), dx = c[0] * S - this.pos.x, dz = c[1] * S - this.pos.z; return Math.atan2(-dx, -dz);
  }
  // Once per simulation tick: tell the war where we are.
  tick() {
    for (const c of this.pending) this.g.issue(c); this.pending.length = 0;
    if (!this.alive) return;
    const t = this.tank;
    if (t) this.g.issue(['pos', r2(t.x / S), r2(t.z / S), r2(Math.cos(t.ang)), r2(-Math.sin(t.ang)), 0, r2(Math.cos(t.tang)), r2(-Math.sin(t.tang)), t.C.mode === 'fly' ? r1(t.y) : 0]);
    else this.g.issue(['pos', r2(this.pos.x / S), r2(this.pos.z / S), r2(-Math.sin(this.yaw)), r2(-Math.cos(this.yaw)), this.crouch ? 1 : 0]);
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const sc = this.sc, cam = this.cam, fx = sc.fx, K = this.keys; this.time += dt; this.pollGamepad();
    const sens = 0.0022 * (this.g.settings.sens || 1) * (this.adsT > 0.5 ? Math.max(0.18, (this.tank ? 38 : this.gun.fov) / 74 * 0.9) : 1);
    if (this.mdx || this.mdy) this.mouseAt = this.time;
    { const lx = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0), ly = (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0);      // the arrow keys: slow at first, so a tap is a small correction
      const px = this.padLook[0], py = this.padLook[1];      // the right stick looks, in proportion to how far it is pushed
      if (px || py) { const ads = this.adsT > 0.5, rate = (ads ? 0.85 : 2.3) * (this.g.settings.sens || 1) * this.assist(dt, true); this.yaw -= px * rate * dt; this.pitch = clamp(this.pitch + py * rate * 0.7 * dt, -1.45, 1.45); this.padAt = this.time; }
      else if (lx || ly) { this.kbT = Math.min(1, (this.kbT || 0) + dt * 2.4); this.kbAt = this.time; const ads = this.adsT > 0.5, rate = ((ads ? 0.16 : 0.45) + (ads ? 1.05 : 2.45) * this.kbT * this.kbT) * (this.g.settings.sens || 1) * this.assist(dt, true); this.yaw -= lx * rate * dt; this.pitch = clamp(this.pitch + ly * rate * 0.7 * dt, -1.45, 1.45); }
      else { this.kbT = 0; if (this.time - (this.kbAt || -9) < 0.6 || this.time - (this.padAt || -9) < 0.6 || this.time - (this.kfAt || -9) < 0.6) this.assist(dt, false); }      // the lean goes on for a moment after a turn or a shot from the keyboard
      if (this.snap) { const sn = this.snap, k = Math.min(1, dt / Math.max(0.001, sn.t)); let dy = sn.yaw - this.yaw; dy -= Math.round(dy / 6.28319) * 6.28319; this.yaw += dy * k; this.pitch = clamp(this.pitch + (sn.pitch - this.pitch) * k, -1.45, 1.45); sn.t -= dt; if (sn.t <= 0) this.snap = null; } }
    this.yaw -= this.mdx * sens; this.pitch = clamp(this.pitch - this.mdy * sens, -1.45, 1.45); this.sway[0] += (clamp(-this.mdx * 0.0006, -0.04, 0.04) - this.sway[0]) * Math.min(1, dt * 10); this.sway[1] += (clamp(this.mdy * 0.0006, -0.04, 0.04) - this.sway[1]) * Math.min(1, dt * 10); this.mdx = this.mdy = 0;
    const sk = fx.shake, shx = rnd(-sk, sk), shy = rnd(-sk, sk);
    const u = this.id ? this.sim.um.get(this.id) : null;
    if (u) { this.hp = u.hp; if (u.hp < this.lastHp - 0.5) { this.hurt = Math.min(1, this.hurt + (this.lastHp - u.hp) / 45 + 0.25); this.hurtDir = sc.hurtFrom; this.g.hud.onHurt(this.lastHp - u.hp, sc.hurtFrom, this.yaw, this.tank ? this.tank : this.pos); this.g.audio.play('hurt'); } this.lastHp = u.hp; }
    this.hurt = Math.max(0, this.hurt - dt * 0.9);
    const gu = sc.grade.uniforms; gu.uHurt.value = this.alive ? Math.min(1, this.hurt * 0.8 + Math.max(0, 0.55 - this.hp / HERO.hp) * 1.1) : 0.9;
    this.updateOrdnance(dt);
    if (!this.alive && this.g.hud.first) {    // not deployed yet: look over your own city from above
      this.hideGuns(); gu.uHurt.value = 0; gu.uWater.value = 0; gu.uScope.value = 0;
      const a = this.yaw + Math.sin(this.time * 0.12) * 0.35; cam.position.set(this.pos.x, sc.groundY(this.pos.x, this.pos.z) + 34, this.pos.z); cam.rotation.set(-0.2, a, 0);
      if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); } sc.eye = null; return;
    }
    if (!this.alive) {                       // down: the view sinks to the ground and looks at the sky a little
      this.deadT += dt; this.eye += (0.32 - this.eye) * Math.min(1, dt * 5); gu.uWater.value = 0; gu.uScope.value = 0;
      cam.position.set(this.pos.x + shx * 0.1, this.pos.y + this.eye, this.pos.z + shy * 0.1); cam.rotation.set(this.pitch * 0.4 + 0.25 * Math.min(1, this.deadT), this.yaw, 0.5 * Math.min(1, this.deadT * 2));
      if (cam.fov !== 74) { cam.fov = 74; cam.updateProjectionMatrix(); } sc.eye = cam.position; return;
    }
    if (this.tank) return this.updateTank(dt, shx, shy);
    // --- on foot
    const p = this.pos, v = this.vel, f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) + this.stick[1] + this.padMove[1], s = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0) + this.stick[0] + this.padMove[0];
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    let gy = sc.groundY(p.x, p.z); const wy = sc.waterY; this.swim = gy < wy - 1.3;
    const sprint = (K.ShiftLeft || this.touchSprint || this.padSprint) && f > 0.5 && !this.ads && !this.crouch && !this.swim && this.reload <= 0;
    const sp = (this.swim ? 2.7 : this.crouch ? 2.3 : this.ads ? 2.9 : sprint ? 7.9 : 4.7) * (this.gun.heavy ? 0.86 : 1), grip = this.onGround || this.swim ? 13 : 2.2;
    v.x += (wx * sp - v.x) * Math.min(1, grip * dt); v.z += (wz * sp - v.z) * Math.min(1, grip * dt);
    const hs = Math.hypot(v.x, v.z), n = Math.max(1, Math.ceil(hs * dt / 0.22));
    for (let i = 0; i < n; i++) { const c = sc.collide(p.x + v.x * dt / n, p.z + v.z * dt / n, p.y, RAD); p.x = c[0]; p.z = c[1]; }
    gy = sc.groundY(p.x, p.z);
    if (this.swim && this.chute && p.y > wy) { v.y = -6.5; p.y += v.y * dt; this.onGround = false; } else
    if (this.swim) { this.chute = false; const ty = wy - 1.45; p.y += (Math.max(gy, ty) - p.y) * Math.min(1, dt * 6); v.y = 0; this.onGround = false; }
    else {
      v.y -= 24 * dt; if (this.chute && v.y < -6.5) v.y = -6.5; p.y += v.y * dt;
      if (p.y <= gy) { if (this.chute) { this.chute = false; v.y = Math.max(v.y, -5); } if (v.y < -7) { this.land = Math.min(1, -v.y / 14); this.g.audio.play('land'); } p.y = gy; v.y = 0; this.onGround = true; }
      else if (this.onGround && p.y - gy < 0.45 && v.y <= 0) p.y = gy; else this.onGround = false;
    }
    this.land = Math.max(0, this.land - dt * 4);
    if (this.onGround && hs > 0.6) { const b0 = Math.sin(this.bobT * 2); this.bobT += hs * dt * 1.55; if (b0 > 0 && Math.sin(this.bobT * 2) <= 0) this.g.audio.play('step', undefined, undefined, undefined, sprint ? 1 : 0.6); }
    this.eye += ((this.crouch ? EYE_C : EYE) - this.eye) * Math.min(1, dt * 12);
    const bobK = this.onGround ? Math.min(1, hs / 4.7) * (this.adsT > 0.5 ? 0.25 : 1) : 0, by = Math.sin(this.bobT * 2) * 0.034 * bobK, bx = Math.cos(this.bobT) * 0.02 * bobK;
    // --- weapons
    this.cool -= dt; this.gcool -= dt; this.swapT = Math.max(0, this.swapT - dt);
    this.spread = Math.max(0, this.spread - dt * 0.035); this.kick = Math.max(0, this.kick - dt * 9); this.rp += (0 - this.rp) * Math.min(1, dt * 7); this.ry += (0 - this.ry) * Math.min(1, dt * 7); this.flash = Math.max(0, this.flash - dt * 22);
    const C = this.klass; if (this.rockets < C.extra) { this.regenR += dt; if (this.regenR > 13) { this.regenR = 0; this.rockets++; } }
    { this.regenG += dt; if (this.regenG > 12) { this.regenG = 0; let low = '', lv = 1; for (const k in C.kit) { const f = (this.kit[k] || 0) / C.kit[k]; if (f < lv) { lv = f; low = k; } } if (low) this.kit[low] = (this.kit[low] || 0) + 1; } }      // the emptiest pouch is refilled first
    this.drawArc();
    const A = this.gun, kind = this.slots[this.w], PZ = poseOf(A.pose);
    if (this.reload > 0) { this.reload -= dt; if (this.reload <= 0) { if (!A.kind || A.kind === 'flame') this.mag[this.w] = A.mag; else if (this.rockets > 0) { const n = Math.min(A.mag, this.rockets); this.rockets -= n; this.mag[this.w] = n; } } }
    const canAds = this.ads && this.reload <= 0 && !sprint && this.swapT <= 0; this.adsT += ((canAds ? 1 : 0) - this.adsT) * Math.min(1, dt * 13);
    if (this.fire && this.cool <= 0 && this.reload <= 0 && this.swapT <= 0 && !sprint) {
      if (this.mag[this.w] > 0) { if (!A.kind) { if (A.auto || this.fireEdge) this.fireGun(hs, A); } else if (A.kind === 'flame') this.fireFlame(A); else if (this.fireEdge) { if (A.kind === 'mortar') this.fireMortar(); else if (A.kind === 'gl') this.fireGL(); else this.fireRocket(); } }
      else if (this.fireEdge) { this.g.audio.play('dry'); this.startReload(); }
    }
    if (this.mag[this.w] <= 0 && this.reload <= 0 && this.cool <= 0) this.startReload();
    this.fireEdge = false;
    // --- camera
    cam.position.set(p.x + shx * 0.05 + cy * bx, p.y + this.eye + by - this.land * 0.14 + shy * 0.05, p.z - sy * bx + shx * 0.05);
    cam.rotation.set(this.pitch + this.rp + shy * 0.012, this.yaw + this.ry + shx * 0.012, shx * 0.01);
    const fov = 74 + (sprint ? 5 : 0) + (A.fov - 74) * this.adsT; this.fov += (fov - this.fov) * Math.min(1, dt * 14); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.scoped = !!A.scope && this.adsT > 0.9; sc.eye = cam.position; gu.uWater.value = cam.position.y < wy + 0.05 ? 1 : 0; gu.uScope.value = this.scoped ? 0 : this.adsT * 0.5;
    // --- the weapon in view
    const t = this.adsT, sw = this.swapT > 0 ? Math.sin(this.swapT / 0.45 * Math.PI) : 0, rl = this.reload > 0 ? Math.sin((1 - this.reload / A.reload) * Math.PI) : 0, spK = sprint ? 1 : 0;
    this.sprT = (this.sprT || 0) + (spK - (this.sprT || 0)) * Math.min(1, dt * 9);
    const m = this.vmOf(kind); for (const o of this.vm) o.visible = o === m && !this.scoped; sc.vmOn = !this.scoped;
    if (!A.kind && this.flashM.parent !== m) { m.add(this.flashM); this.flashM.position.set(0, this.vmz[kind][1], this.vmz[kind][0]); }
    const h = PZ.hip, a = PZ.ads, kz = this.kick * (A.kind ? 0.09 : 0.02 + A.kick * 2.2);
    m.position.set(h[0] + (a[0] - h[0]) * t + this.sway[0] + bx * 0.6 * (1 - t) + this.sprT * 0.06, h[1] + (a[1] - h[1]) * t + this.sway[1] + by * 0.5 * (1 - t) - sw * 0.25 - rl * 0.16 - this.sprT * 0.07 - this.land * 0.03, h[2] + (a[2] - h[2]) * t + kz);
    m.rotation.set(this.kick * (A.kind ? 0.1 : 0.02 + A.kick * 2.5) + rl * 0.7 - sw * 0.6 - this.sprT * 0.25 + (kind === 'mortar' ? 0.5 : 0), this.sway[0] * 1.5 + this.sprT * 0.6, rl * 0.35 + this.sprT * 0.2);
    this.flashM.visible = this.flash > 0.45 && !A.kind; sc.vmFlash.intensity = this.flash * 1.6;
    const flaming = A.kind === 'flame' && this.fire && this.mag[this.w] > 0 && this.reload <= 0 && this.swapT <= 0 && !sprint;
    if (flaming) { this.flameT = Math.min(0.3, (this.flameT || 0) + dt); const span = this.flameT; while (this.flameT > 0.045) { this.flameT -= 0.045; const d = this.aim(0.012), mz = this.muzzle(0.15, 0.17, 0.95); fx.flame(mz.x, mz.y, mz.z, d.x, d.y, d.z, this.flameLen || 26, 3, span); } }
    if (this.fires && this.fires.length) { let n = 0; for (const f of this.fires) { f.t -= dt; if (f.t <= 0) continue; this.fires[n++] = f; if (Math.random() < dt * 9) fx.burn(f.x, f.y, f.z, f.s, false); } this.fires.length = n; }
    // --- is there a tank to climb into?
    this.nearT -= dt; if (this.nearT <= 0) { this.nearT = 0.25; this.near = this.findTank(); this.base = this.near ? null : this.findBase(); }
    if (this.nearT === 0.25) { const G0 = this.alive && !this.tank ? this.gun : null; this.lockId = G0 && G0.homing && this.mag[this.w] > 0 ? this.lockOn(G0.homing) : 0; }
  }
  aim(spread) {
    const d = this._d.set(rnd(-1, 1) * spread, rnd(-1, 1) * spread, -1).normalize(); this._e.set(this.pitch + this.rp, this.yaw + this.ry, 0); return d.applyEuler(this._e);
  }
  muzzle(side, down, fwd) {
    this._e.set(this.pitch, this.yaw, 0); this._q.setFromEuler(this._e); const o = this._r.set(side * (1 - this.adsT), -down, -fwd).applyQuaternion(this._q); return o.add(this.cam.position);
  }
  fireGun(hs, G) {
    const sc = this.sc, fx = sc.fx, cp = this.cam.position, moving = Math.min(1, hs / 5), aimed = this.adsT > 0.6, n = G.pellets || 1;
    const base = (aimed ? G.spread[1] : G.spread[0]) * (G.heavy && this.crouch ? 0.55 : 1) + (n > 1 ? 0 : this.spread * (aimed ? 0.4 : 1) + moving * 0.008 + (this.onGround ? 0 : 0.03));
    const mz = this.muzzle(0.15, 0.1, 0.85), hits = new Map(); let first = null, mark = -1;
    for (let i = 0; i < n; i++) {
      const d = this.aim(base), h = sc.raycast(cp.x, cp.y, cp.z, d.x, d.y, d.z, WEAPONS[G.wk].reach * S + 12, this.me); if (!first) first = h;
      if (n === 1 || i % 2 === 0) fx.tracer(mz.x, mz.y, mz.z, h.x, h.y, h.z, TRACER[this.me], 520);
      let tid = 0, tb = 0;
      if (h.kind === 'unit') { tid = h.id; fx.impact(h.x, h.y, h.z, 0); mark = Math.max(mark, h.head ? 1 : 0); }
      else if (h.kind === 'veh') { tid = h.id; fx.impact(h.x, h.y, h.z, 2); mark = Math.max(mark, 0); if (i === 0) this.g.audio.play('ping'); }
      else if (h.kind === 'wall') { fx.impact(h.x, h.y, h.z, 1); if (h.o !== this.me) { tid = h.id; tb = 1; } }
      else if (h.kind === 'ground' || h.kind === 'tree') fx.impact(h.x, h.y, h.z, 0);
      else if (h.kind === 'water') fx.smoke.add(h.x, h.y, h.z, rnd(-0.4, 0.4), rnd(2, 4), rnd(-0.4, 0.4), { life: 0.5, s0: 0.1, s1: 0.5, c0: [0.8, 0.86, 0.9], a: 0.5, g: -9 });
      if (tid) { const k = tid * 2 + tb, e = hits.get(k); if (e) { e.n++; e.head = e.head || h.head; } else hits.set(k, { tid, tb, head: h.head, n: 1, x: h.x, y: h.y, z: h.z }); }
    }
    if (mark >= 0) this.g.hud.hitMark(mark);
    if (!hits.size) this.pending.push(['shot', 0, 0, 0, r2(first.x / S), r1(first.y), r2(first.z / S), G.wk, 1]);
    for (const e of hits.values()) this.pending.push(['shot', e.tid, e.tb, e.head ? 1 : 0, r2(e.x / S), r1(e.y), r2(e.z / S), G.wk, e.n]);
    fx.light(mz.x, mz.y, mz.z, 22, 16, 0.05);
    this.mag[this.w]--; this.cool = G.gap; this.kick = 1; this.flash = 1; this.flashM.rotation.z = rnd(TAU); this.flashM.scale.setScalar(rnd(0.7, 1.25) * (n > 1 || G.scope ? 1.6 : 1));
    const k = aimed ? 0.7 : 1; this.rp += G.kick * k; this.pitch = clamp(this.pitch + G.kick * 0.65 * k, -1.45, 1.45); this.ry += rnd(-0.6, 0.6) * G.kick * k; this.spread = Math.min(0.03, this.spread + G.kick * 0.5);
    this.g.audio.play(G.snd);
  }
  // one pulse of the flamethrower: the war is told which way it points; the stream itself is drawn every frame
  fireFlame(A) {
    const sc = this.sc, cp = this.cam.position, d = this.aim(0), hl = Math.hypot(d.x, d.z) || 1, h = sc.raycast(cp.x, cp.y, cp.z, d.x, d.y, d.z, 30, this.me);
    this.pending.push(['flame', r2(d.x / hl), r2(d.z / hl)]); this.mag[this.w] = Math.max(0, this.mag[this.w] - 3); this.cool = A.gap; this.g.audio.play('myflame'); this.flameLen = h.kind ? Math.max(6, Math.min(26, h.t + 2)) : 26;
    if (h.kind === 'unit' || h.kind === 'veh') this.g.hud.hitMark(0);
    if (h.kind && h.kind !== 'water') { if (!this.fires) this.fires = []; if (this.fires.length < 26) this.fires.push({ x: h.x + rnd(-1.2, 1.2), y: h.kind === 'ground' ? h.y : h.y - 0.4, z: h.z + rnd(-1.2, 1.2), t: rnd(3, 6), s: rnd(0.8, 1.3) }); if (h.kind === 'ground' && Math.random() < 0.4) sc.fx.scorch(h.x, h.z, rnd(1.6, 2.6), 0.5); }
  }
  // T: the squads round you fall in behind you. V: they go where you are looking. X: they go back to the staff's plan.
  squad(what) {
    if (!this.alive) return; const hud = this.g.hud; if (this.sim.s.duel) return hud.say('There are no squads in a duel: only you and the machines.');
    if (what === 'send') { const cp = this.cam.position, d = this.aim(0), k = this.tank ? 13 : 0, h = this.sc.raycast(cp.x + d.x * k, cp.y + d.y * k, cp.z + d.z * k, d.x, d.y, d.z, 520, -1); if (!h.kind) return hud.say('Look at the ground where they should go.'); this.pending.push(['send', r2(h.x / S), r2(h.z / S)]); }
    else this.pending.push([what]);
    this.g.audio.play('radio');
  }
  // the mortar drops a shell where the crosshair points, after a high arc
  fireMortar() {
    const sc = this.sc, fx = sc.fx, cp = this.cam.position, d = this.aim(0), mz = this.muzzle(0.18, 0.1, 0.5);
    let h = sc.raycast(cp.x, cp.y, cp.z, d.x, d.y, d.z, 260, -1), x = h.x, y = h.y, z = h.z;
    if (!h.kind) { const hd = Math.hypot(d.x, d.z) || 1; x = cp.x + d.x / hd * 200; z = cp.z + d.z / hd * 200; y = sc.groundY(x, z); }
    const dist = Math.hypot(x - mz.x, z - mz.z), T = 1.4 + dist / 80;
    fx.projectile('arc', mz.x, mz.y, mz.z, x, y, z, T); fx.muzzle(mz.x, mz.y + 0.3, mz.z, 0, 1, 0, 1.6, true); this.lobs.push({ t: T, x, y, z, wk: this.gun.blast || 'hmort', s: this.gun.size || 1.25 });
    this.pending.push(['fx', 'm', [r2(mz.x / S), r1(mz.y), r2(mz.z / S), r2(x / S), r1(y), r2(z / S), r1(T)]]);
    this.mag[this.w] = 0; this.cool = this.gun.gap; this.kick = 1; this.rp += 0.02; this.g.audio.play('mortar');
  }
  callAir() {
    if (this.sim.s.duel) return this.g.hud.say('No bombers to call in a duel. Take an aircraft yourself.');
    const s = this.sim.s, pl = s.players[this.me], hud = this.g.hud, early = HERO.airFirst - (s.tick - s.warTick);
    if (early > 0) return hud.say('The bombers are still taking off: ' + Math.ceil(early / 10) + ' s.');
    if (s.tick < pl.airAt) return hud.say('The bombers are rearming: ' + Math.ceil((pl.airAt - s.tick) / 10) + ' s.');
    const cp = this.cam.position, d = this.aim(0), h = this.sc.raycast(cp.x, cp.y, cp.z, d.x, d.y, d.z, 700, -1);
    if (!h.kind) return hud.say('Aim at the ground or a building to mark it.');
    this.pending.push(['air', r2(h.x / S), r2(h.z / S)]); hud.say('Bombers called in. Keep clear of the target.', true); this.g.audio.play('radio');
    for (let i = 0; i < 16; i++) this.sc.fx.smoke.add(h.x, h.y + 0.4, h.z, rnd(-0.8, 0.8), rnd(1.5, 3.5), rnd(-0.8, 0.8), { life: rnd(4, 7), s0: 0.5, s1: rnd(2.4, 3.8), c0: [1.2, 0.75, 0.08], a: 0.75, drag: 0.4, g: 0.3 });
  }
  fireRocket() {
    const sc = this.sc, fx = sc.fx, A = this.gun, d = this.aim(this.adsT > 0.6 ? 0.002 : 0.012), mz = this.muzzle(0.2, 0.06, 0.7), v = A.speed || 64;
    const e = fx.missile(mz.x, mz.y, mz.z, d.x * v, d.y * v + (A.drop ? 2 : 0), d.z * v, A.homing ? 9 : 5.5, A.drop || 0); e.wk = A.blast || 'hbaz'; e.size = A.size || 1.3; e.sp = v; e.lock = A.homing ? this.lockOn(A.homing) : 0; this.myRockets.push(e);
    if (e.lock) this.pending.push(['fx', 'lk', [e.lock]]);
    if (A.homing) this.g.hud.say(e.lock ? 'Missile away: it has the ' + U[sc.uv.get(e.lock).t].name.toLowerCase() + '.' : A.homing === 'air' ? 'No lock: fired blind. Put the crosshair on an aircraft first.' : 'No lock: fired blind. Put the crosshair on a vehicle first.');
    for (let i = 0; i < 9; i++) fx.smoke.add(mz.x - d.x * 1.2, mz.y, mz.z - d.z * 1.2, -d.x * rnd(3, 14) + rnd(-2, 2), rnd(-0.5, 2), -d.z * rnd(3, 14) + rnd(-2, 2), { life: rnd(1, 2.2), s0: 0.4, s1: rnd(1.4, 2.6), c0: [0.75, 0.73, 0.7], a: 0.5, drag: 2.5, heat: 1 });
    fx.light(mz.x, mz.y, mz.z, 120, 26, 0.12); fx.shake += 0.35;
    this.pending.push(['fx', 'r', [r2(mz.x / S), r1(mz.y), r2(mz.z / S), r1(d.x * v), r1(d.y * v), r1(d.z * v)]]);
    this.mag[this.w] = 0; this.cool = this.gun.gap; this.kick = 1; this.rp += 0.03; this.g.audio.play('mylaunch');
  }
  // the grenade launcher: a small shell on a low arc that bursts where it lands
  fireGL() {
    const d = this.aim(0.006), mz = this.muzzle(0.14, 0.1, 0.6), v = 34; this.myGren.push({ k: 'gl', wk: this.gun.blast || 'hgl', x: mz.x, y: mz.y, z: mz.z, vx: d.x * v, vy: d.y * v + 2.2, vz: d.z * v, t: 0 });
    this.sc.fx.muzzle(mz.x, mz.y, mz.z, d.x, d.y, d.z, 1.3, true); this.mag[this.w]--; this.cool = this.gun.gap; this.kick = 1; this.rp += 0.025; this.g.audio.play('mortar');
  }
  // --- things thrown or laid with G. Hold G to see the arc, let go to throw; 3 changes what is in your hand.
  loadout() { const c = this.klass; return pickArms(c, this.load[c.key], this.g.maxYear); }
  nextThrow() { const ks = Object.keys(this.klass.kit); let i = ks.indexOf(this.tk); for (let n = 0; n < ks.length; n++) { i = (i + 1) % ks.length; if ((this.kit[ks[i]] || 0) > 0) break; } this.tk = ks[i]; this.g.audio.play('swap'); this.g.hud.say(THROW[this.tk].name + ' in hand.'); }
  throwStart() { const T = THROW[this.tk], d = this.aim(0), mz = this.muzzle(0.2, 0.1, 0.4), v = T.v; return { T, x: mz.x, y: mz.y, z: mz.z, vx: d.x * v + this.vel.x, vy: d.y * v + (T.stick ? 2.5 : 4.6), vz: d.z * v + this.vel.z }; }
  drawArc() {
    const T = THROW[this.tk], on = this.cook && this.alive && !this.tank && T && !T.lay && (this.kit[this.tk] || 0) > 0 && this.keys.KeyG; this.arc.visible = this.arcEnd.visible = !!on; if (!on) return;
    const s = this.throwStart(), P = this.arc.geometry.attributes.position, sc = this.sc, dt = 0.05; let x = s.x, y = s.y, z = s.z, vy = s.vy, n = 0;
    for (; n < 47; n++) { P.setXYZ(n, x, y, z); x += s.vx * dt; vy -= 15 * dt; y += vy * dt; z += s.vz * dt; const gy = sc.groundY(x, z) + 0.06; if (y <= gy) { y = gy; break; } }
    for (let i = n; i < 48; i++) P.setXYZ(i, x, y, z); P.needsUpdate = true; this.arc.computeLineDistances(); this.arcEnd.position.set(x, y + 0.04, z);
  }
  throwGrenade() {
    const was = this.cook; this.cook = false; if (!was || !this.alive || this.tank || this.gcool > 0 || this.swim) return; const T = THROW[this.tk], hud = this.g.hud;
    if (!((this.kit[this.tk] || 0) > 0)) return hud.say('No ' + T.name.toLowerCase() + ' left. Press 3 for something else.');
    if (T.lay) {                                   // a mine goes into the ground just ahead of you
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), x = this.pos.x + fx * 1.6, z = this.pos.z + fz * 1.6; if (this.sc.groundY(x, z) < this.sc.waterY + 0.2) return hud.say('Not in the water.');
      this.kit[this.tk]--; this.gcool = 1.2; this.pending.push(['mine', T.lay, r2(x / S), r2(z / S)]); this.g.audio.play('reload'); hud.say(T.name + ' buried. It is live in two seconds.', true); return;
    }
    this.kit[this.tk]--; this.gcool = 0.9; const s = this.throwStart(); this.myGren.push({ k: this.tk, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, t: 0 }); this.g.audio.play('throw');
    if (T.stick) hud.say('Charge set. Five seconds. Get clear.', true);
    if (!((this.kit[this.tk] || 0) > 0)) { const ks = Object.keys(this.klass.kit), nx = ks.find(k => (this.kit[k] || 0) > 0); if (nx) this.tk = nx; }
  }
  burst(g) {                                       // what a thrown thing does when its time comes
    const fx = this.sc.fx, T = g.k === 'gl' ? { blast: g.wk || 'hgl', size: 1.05 } : THROW[g.k];
    if (T.blast) { fx.explode(g.x, g.y + 0.2, g.z, T.size); this.g.audio.play('boom', g.x, g.y, g.z, T.size); this.pending.push(['blast', T.blast, r2(g.x / S), r2(g.z / S), r1(g.y)]); }
    else this.pending.push(['zone', T.zone, r2(g.x / S), r2(g.z / S)]);
  }
  callStrike() {
    const s = this.sim.s, pl = s.players[this.me], hud = this.g.hud;
    if (s.duel) return hud.say('No guns to call in a duel. Man one yourself.');
    if (!pl.tech.ballistics) return hud.say('Your city has no artillery yet.');
    if (s.tick < pl.strikeAt) return hud.say('The guns are reloading: ' + Math.ceil((pl.strikeAt - s.tick) / 10) + ' s.');
    const cp = this.cam.position, d = this.aim(0), h = this.sc.raycast(cp.x, cp.y, cp.z, d.x, d.y, d.z, 520, -1);
    if (!h.kind) return hud.say('Aim at the ground or a building to mark it.');
    this.pending.push(['strike', r2(h.x / S), r2(h.z / S)]); hud.say('Fire mission sent. Shells in three seconds.', true); this.g.audio.play('radio');
    for (let i = 0; i < 14; i++) this.sc.fx.smoke.add(h.x, h.y + 0.4, h.z, rnd(-0.8, 0.8), rnd(1.5, 3.5), rnd(-0.8, 0.8), { life: rnd(3, 5.5), s0: 0.5, s1: rnd(2.2, 3.6), c0: [1.3, 0.12, 0.08], a: 0.75, drag: 0.4, g: 0.3 });
  }
  findTank() {
    const s = this.sim.s; let best = 0, bd = (HERO.enterDist - 0.7) * (HERO.enterDist - 0.7); const x = this.pos.x / S, z = this.pos.z / S;
    for (const u of s.units) { if (u.o !== this.me || !CREW[u.t] || u.drv || u.cpu || u.hp <= 0 || U[u.t].cls === 'air') continue; const d = (u.x - x) * (u.x - x) + (u.z - z) * (u.z - z); if (d < bd) { bd = d; best = u.id; } }
    return best;
  }
  // Standing at your own airfield or shipyard: which aircraft or ships are free to take?
  findBase() {
    const s = this.sim.s, x = this.pos.x / S, z = this.pos.z / S;
    for (const b of s.buildings) {
      if (b.o !== this.me || (b.t !== 'airfield' && b.t !== 'shipyard') || b.prog < 1 || this.sim.bdist2(b, x, z) >= 16) continue;
      const all = b.t === 'airfield' ? AIRCRAFT : ['destroyer', 'cruiser'], hang = s.duel && b.t === 'airfield' ? s.duel.hang[this.me] : null, have = all.filter(k => hang ? hang[k] > 0 : s.units.some(u => u.o === this.me && u.t === k && !u.drv && !u.cpu && u.hp > 0));      // in a duel the aircraft are in the hangar
      const kinds = b.t === 'airfield' ? [have.find(k => !CREW[k].bomb || CREW[k].bomb === 2) || 'fighter', have.find(k => CREW[k].bomb === 1) || 'bomber'] : all, free = kinds.map(k => have.indexOf(k) >= 0);
      return { t: b.t, kinds, free, have };
    }
    return null;
  }
  use(second) {
    if (this.tank) return this.pending.push(['exit']);
    const id = this.findTank(); if (id && !second) return this.pending.push(['enter', id]);
    const b = this.base = this.findBase(); if (!b) return;
    const k = second ? 1 : b.free[0] ? 0 : 1; if (!b.free[k]) return this.g.hud.say(b.free[1 - k] ? 'No ' + CREW[b.kinds[k]].name + ' is free. There is a ' + CREW[b.kinds[1 - k]].name + '.' : b.t === 'airfield' ? 'No aircraft of yours is in the air. Order some on the map (M), Army tab.' : 'No ship of yours is afloat.');
    this.pending.push(['board', b.kinds[k]]);
  }

  // What a guided missile would follow if fired now: the enemy aircraft (or vehicle) nearest the crosshair, within a narrow cone.
  lockPos(v) { if (!v || !(v.hp > 0)) return null; const sc = this.sc, cl = U[v.t].cls, x = v.x * S, z = v.z * S; return [x, cl === 'air' ? sc.airY(v) : cl === 'ship' ? sc.waterY + 3 : sc.groundY(x, z) + 1.4, z]; }
  lockOn(kind) {
    const sc = this.sc, cp = this.cam.position, d = this.aim(0); let best = 0, bd = 0.972;                // about 13 degrees either side
    for (const v of sc.uv.values()) {
      if (v.o === this.me || !(v.hp > 0) || v.t === 'hero') continue; const cl = U[v.t].cls; if (kind === 'any' ? cl === 'inf' : kind === 'air' ? cl !== 'air' : cl !== 'veh' && cl !== 'ship') continue;
      const p = this.lockPos(v), x = p[0] - cp.x, y = p[1] - cp.y, z = p[2] - cp.z, l = Math.hypot(x, y, z); if (l > (U[v.t].stealth ? RADAR.stealth : RADAR.lock) || l < 12) continue;      // a stealth aircraft cannot be locked until it is close
      const dot = (x * d.x + y * d.y + z * d.z) / l; if (dot > bd) { bd = dot; best = v.id; }
    }
    return best;
  }
  // ---- aim help for players who look with the keyboard (it never acts for someone moving a mouse)
  // The enemy nearest the crosshair: [x, y, z, angle from the crosshair in radians] or null. Looked for ten times a second.
  aimFind(cone) {
    const sc = this.sc, cp = this.cam.position, cpz = Math.cos(this.pitch), fx = -Math.sin(this.yaw) * cpz, fy = Math.sin(this.pitch), fz = -Math.cos(this.yaw) * cpz, far = this.tank ? 760 : 340, me = this.me; let best = null, bd = Math.cos(cone);
    const tryP = (x, y, z) => { const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z, l = Math.hypot(dx, dy, dz); if (l > far || l < 3) return; const dot = (dx * fx + dy * fy + dz * fz) / l; if (dot > bd) { bd = dot; best = [x, y, z, 0, l]; } };
    for (const v of sc.uv.values()) {
      if (v.o === me || !(v.hp > 0) || v.in) continue; const cl = U[v.t].cls;
      if (cl === 'inf' && v.sp && v.sp.length) { for (const p of v.sp) tryP(p[0], p[1] + 1.25, p[2]); } else { const p = this.lockPos(v); if (p) tryP(p[0], p[1], p[2]); }
    }
    if (!best) return null;
    const dx = best[0] - cp.x, dy = best[1] - cp.y, dz = best[2] - cp.z, l = best[4], h = sc.raycast(cp.x + dx / l * 2.5, cp.y + dy / l * 2.5, cp.z + dz / l * 2.5, dx / l, dy / l, dz / l, l - 2.5, me);
    if ((h.kind === 'wall' || h.kind === 'ground' || h.kind === 'tree') && h.t < l - 6) return null;      // something solid is in the way
    best[3] = Math.acos(Math.min(1, bd)); return best;
  }
  // Slows the turn while the crosshair is on an enemy and, while you are turning or firing, leans it toward him. Returns the factor for the turn rate.
  assist(dt, turning) {
    if (this.g.settings.assist === false || !this.alive || this.time - (this.mouseAt || -9) < 2.5) return 1;
    this.aaT = (this.aaT || 0) - dt; if (this.aaT <= 0) { this.aaT = 0.1; this.aaP = this.aimFind(0.16); }
    const p = this.aaP; if (!p) return 1; const cp = this.cam.position, dx = p[0] - cp.x, dy = p[1] - cp.y, dz = p[2] - cp.z, l = Math.hypot(dx, dy, dz) || 1;
    let dyaw = Math.atan2(-dx, -dz) - this.yaw; dyaw -= Math.round(dyaw / 6.28319) * 6.28319; const dpit = Math.asin(Math.max(-1, Math.min(1, dy / l))) - this.pitch, pull = Math.min(1, dt * (turning ? 2.2 : 3.4));
    if (Math.abs(dyaw) < 0.11 && Math.abs(dpit) < 0.11) { this.yaw += dyaw * pull; this.pitch = clamp(this.pitch + dpit * pull, -1.45, 1.45); }
    return p[3] < 0.05 ? 0.42 : 1;
  }
  // E: the crosshair jumps onto the nearest enemy in view. Only for keyboard players: a mouse does this better already.
  snapAim() {
    if (!this.alive || this.g.settings.assist === false || this.time - (this.mouseAt || -9) < 2.5 || this.time - (this.snapAt || -9) < 0.7) return;
    this.snapAt = this.time; const p = this.aimFind(0.52); if (!p) return this.g.hud.say('Nothing in view to snap to.');
    const cp = this.cam.position, dx = p[0] - cp.x, dy = p[1] - cp.y, dz = p[2] - cp.z, l = Math.hypot(dx, dy, dz) || 1; this.snap = { yaw: Math.atan2(-dx, -dz), pitch: Math.asin(Math.max(-1, Math.min(1, dy / l))), t: 0.12 }; this.kbAt = this.time; this.g.audio.play('click');
  }
  // From the air a building is its whole plot: the aim lands on it even where the model has open ground between the tents. Distance along the ray, or -1.
  plotHit(ox, oy, oz, dx, dy, dz, max) {
    const cs = CELL * S, o = [ox, oy, oz], d = [dx, dy, dz]; let best = -1;
    for (const b of this.sim.s.buildings) {
      if (b.o === this.me || b.hp <= 0) continue; const D = B[b.t], x0 = b.cx * cs, z0 = b.cz * cs, x1 = x0 + D.w * cs, z1 = z0 + D.h * cs, y0 = this.sc.groundY((x0 + x1) / 2, (z0 + z1) / 2) - 1, lo = [x0, y0, z0], hi = [x1, y0 + 5, z1];
      let t0 = 0, t1 = max, ok = true;
      for (let i = 0; i < 3 && ok; i++) { if (Math.abs(d[i]) < 1e-6) { if (o[i] < lo[i] || o[i] > hi[i]) ok = false; } else { let a = (lo[i] - o[i]) / d[i], c = (hi[i] - o[i]) / d[i]; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) ok = false; } }
      if (ok && (best < 0 || t0 < best)) best = t0;
    }
    return best;
  }
  // rockets and grenades already in the air
  updateOrdnance(dt) {
    const sc = this.sc, fx = sc.fx; let live = 0;
    for (const e of this.myRockets) {
      if (e.dead) continue;
      if (e.lock) { const tu = this.sim.um.get(e.lock); if (tu && tu.flr > this.sim.s.tick && e.fseen !== tu.flr) { e.fseen = tu.flr; if (Math.random() < 0.8) { e.lock = 0; this.g.hud.say('Flares: the missile has lost it.'); } } }
      if (e.lock || e.pt) {                      // a guided missile turns toward what it was locked on, as hard as it can; a guided bomb toward the marked spot
        const tp = e.lock ? this.lockPos(sc.uv.get(e.lock)) : e.pt;
        if (!tp) e.lock = 0; else {
          if (e.lock && e.pt) e.pt = tp;
          let tx = tp[0] - e.x, ty = tp[1] - e.y, tz = tp[2] - e.z; const td = Math.hypot(tx, ty, tz) || 1; tx /= td; ty /= td; tz /= td;
          if (td < 7) { e.dead = true; fx.explode(tp[0], tp[1], tp[2], e.size || 1.3, { noScorch: tp[1] > sc.groundY(tp[0], tp[2]) + 6 }); this.g.audio.play('boom', tp[0], tp[1], tp[2], 1.2); this.pending.push(['blast', e.wk, r2(tp[0] / S), r2(tp[2] / S), r1(tp[1])]); this.g.hud.hitMark(0); e.t = e.T; continue; }
          const s0 = Math.hypot(e.vx, e.vy, e.vz) || 1, k = Math.min(1, 3.2 * dt); let nx = e.vx / s0 + (tx - e.vx / s0) * k, ny = e.vy / s0 + (ty - e.vy / s0) * k, nz = e.vz / s0 + (tz - e.vz / s0) * k; const nl = Math.hypot(nx, ny, nz) || 1; e.vx = nx / nl * e.sp; e.vy = ny / nl * e.sp; e.vz = nz / nl * e.sp;
        }
      }
      if (e.at && !e.lock) {                    // aimed from the air at a building's plot: it bursts there, not on the ground beyond the tents
        const ax = e.at[0] - e.x, ay = e.at[1] - e.y, az = e.at[2] - e.z;
        if (ax * e.vx + ay * e.vy + az * e.vz <= 0 || ax * ax + ay * ay + az * az < 36) { e.dead = true; e.t = e.T; fx.explode(e.at[0], e.at[1], e.at[2], e.size || 1.3); this.g.audio.play('boom', e.at[0], e.at[1], e.at[2], 1.2); this.pending.push(['blast', e.wk || 'hbaz', r2(e.at[0] / S), r2(e.at[2] / S), r1(e.at[1])]); this.g.hud.hitMark(0); continue; }
      }
      const sp = Math.hypot(e.vx, e.vy, e.vz), step = sp * dt + 0.4, h = sc.raycast(e.x, e.y, e.z, e.vx / sp, e.vy / sp, e.vz / sp, step, this.me);
      if (h.kind || e.t + dt >= e.T) { e.dead = true; const x = h.kind ? h.x : e.x, y = h.kind ? h.y : e.y, z = h.kind ? h.z : e.z; fx.explode(x, y, z, e.size || 1.3); this.g.audio.play('boom', x, y, z, 1.2); this.pending.push(['blast', e.wk || 'hbaz', r2(x / S), r2(z / S), r1(y)]); if (h.kind === 'unit' || h.kind === 'veh') this.g.hud.hitMark(0); continue; }
      this.myRockets[live++] = e;
    }
    this.myRockets.length = live; live = 0;
    for (const m of this.gMesh) m.visible = false;
    for (const g of this.myGren) {
      const T = g.k === 'gl' ? { fuse: 0 } : THROW[g.k]; g.t += dt; g.vy -= 15 * dt; const sp = Math.hypot(g.vx, g.vy, g.vz) || 1, step = sp * dt, h = sc.raycast(g.x, g.y, g.z, g.vx / sp, g.vy / sp, g.vz / sp, step + 0.08, this.me); let done = false;
      if (h.kind === 'wall' || h.kind === 'tree') { if (!T.fuse) done = true; g.vx *= T.stick ? 0 : -0.3; g.vz *= T.stick ? 0 : -0.3; }
      else if (h.kind === 'unit' || h.kind === 'veh') { if (!T.stick) done = true; }
      else { g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; const gy = sc.groundY(g.x, g.z) + 0.07; if (g.y < gy) { g.y = gy; if (!T.fuse) done = true; if (g.vy < -1.5) this.g.audio.play('clink', g.x, g.y, g.z); g.vy = T.stick ? 0 : Math.abs(g.vy) * 0.32; g.vx *= T.stick ? 0 : 0.55; g.vz *= T.stick ? 0 : 0.55; } }
      if (done || (T.fuse && g.t >= T.fuse) || g.t > 8) { this.burst(g); continue; }
      const m = this.gMesh[live]; if (m) { m.visible = true; m.position.set(g.x, g.y, g.z); m.scale.setScalar(g.k === 'sat' ? 2.6 : g.k === 'fire' ? 1.4 : 1); } this.myGren[live++] = g;
    }
    this.myGren.length = live; live = 0;
    for (const l of this.lobs) { l.t -= dt; if (l.t > 0) { this.lobs[live++] = l; continue; } fx.explode(l.x, l.y + 0.3, l.z, l.s); this.g.audio.play('boom', l.x, l.y, l.z, 0.9 * l.s); this.pending.push(['blast', l.wk, r2(l.x / S), r2(l.z / S), r1(l.y)]); }
    this.lobs.length = live;
  }

  // ---------------------------------------------------------------- driving
  // Any vehicle or gun with a seat: drive it (if it has an engine), turn the gun with the mouse, fire with the left button.
  updateTank(dt, shx, shy) {
    const sc = this.sc, cam = this.cam, fx = sc.fx, K = this.keys, t = this.tank, C = t.C, u = this.sim.um.get(t.id);
    this.hideGuns(); this.scoped = false;
    const thr = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) + this.stick[1] + this.padMove[1], turn = (K.KeyA ? 1 : 0) - (K.KeyD ? 1 : 0) - this.stick[0] - this.padMove[0];
    const fly = C.mode === 'fly', W = WORLD_W * S, H = WORLD_H * S;
    if (fly) {                                    // the mouse says where to go; the aircraft banks round to it
      let want = this.yaw + Math.PI / 2, wp = Math.max(-0.8, Math.min(0.62, this.pitch));
      if (t.x < 30 || t.x > W - 30 || t.z < 30 || t.z > H - 30) { want = Math.atan2(t.z - H / 2, W / 2 - t.x); wp = Math.max(wp, 0); if (!(t.warn > 0)) { t.warn = 5; this.g.hud.say('Edge of the battlefield. Turning back.'); } }
      if (t.warn > 0) t.warn -= dt;
      let da = want - t.ang; da -= Math.round(da / 6.28319) * 6.28319; t.ang += Math.max(-C.turn * dt, Math.min(C.turn * dt, da));
      if (C.heli) {                               // a helicopter: speed down to a hover, height from where you look
        t.roll += (Math.max(-0.5, Math.min(0.5, -da * 1.2)) - t.roll) * Math.min(1, dt * 3.2); t.sp = Math.max(0, Math.min(C.sp, t.sp + thr * 12 * dt)); t.pitch += (-0.24 * t.sp / C.sp - t.pitch) * Math.min(1, dt * 3);
        t.x = Math.max(6, Math.min(W - 6, t.x + Math.cos(t.ang) * t.sp * dt)); t.z = Math.max(6, Math.min(H - 6, t.z - Math.sin(t.ang) * t.sp * dt)); t.y += Math.sin(wp) * 15 * dt;
      } else {
      t.roll += (Math.max(-1.15, Math.min(1.15, -da * 1.7)) - t.roll) * Math.min(1, dt * 3.2); t.pitch += Math.max(-0.9 * dt, Math.min(0.9 * dt, wp - t.pitch));
      t.sp = Math.max(C.rev, Math.min(C.sp, t.sp + thr * (C.sp > 60 ? 18 : 9) * dt - Math.sin(t.pitch) * 5 * dt));
      const cpz = Math.cos(t.pitch); t.x = Math.max(6, Math.min(W - 6, t.x + Math.cos(t.ang) * cpz * t.sp * dt)); t.z = Math.max(6, Math.min(H - 6, t.z - Math.sin(t.ang) * cpz * t.sp * dt)); t.y += Math.sin(t.pitch) * t.sp * dt;
      }
      const floor = Math.max(sc.groundY(t.x, t.z), sc.waterY) + 11; if (t.y < floor) { t.y += (floor - t.y) * Math.min(1, dt * 6); if (t.pitch < 0.06) t.pitch = 0.06; } if (t.y > 240) { t.y = 240; if (t.pitch > 0) t.pitch *= 0.9; }
      t.tang = t.ang; t.hum -= dt; if (t.hum <= 0) { t.hum = 3.1; this.g.audio.play('plane'); }
    } else if (C.sea) {                           // a ship answers her helm slowly and keeps to deep water
      t.ang += turn * C.turn * dt * Math.min(1, Math.abs(t.sp) / (C.sp * 0.45)) * (t.sp < 0 ? -1 : 1); const goal = thr > 0 ? C.sp * thr : thr < 0 ? C.rev * thr : 0; t.sp += (goal - t.sp) * Math.min(1, 0.6 * dt);
      const dx = Math.cos(t.ang), dz = -Math.sin(t.ang), nx = t.x + dx * t.sp * dt, nz = t.z + dz * t.sp * dt, L = (C.fw + 7) * (t.sp < 0 ? -1 : 1), deep = (x, z) => x > 8 && z > 8 && x < W - 8 && z < H - 8 && sc.groundY(x, z) < sc.waterY - 2.2;
      if (deep(nx, nz) && deep(nx + dx * L, nz + dz * L)) { t.x = nx; t.z = nz; } else { if (Math.abs(t.sp) > 1.5 && !(t.warn > 0)) { t.warn = 4; this.g.hud.say('Shoal water. She will not go closer in.'); } t.sp *= Math.max(0, 1 - 4 * dt); }
      if (t.warn > 0) t.warn -= dt;
    } else if (C.sp > 0) {
      t.ang += turn * C.turn * dt * (thr < -0.2 ? -1 : 1); const goal = thr > 0 ? C.sp * thr : thr < 0 ? C.rev * thr : 0; t.sp += (goal - t.sp) * Math.min(1, 2.4 * dt);
      const dx = Math.cos(t.ang), dz = -Math.sin(t.ang), nx = t.x + dx * t.sp * dt, nz = t.z + dz * t.sp * dt, gyN = sc.groundY(nx, nz);
      if (gyN < sc.waterY + 0.25) t.sp = 0; else { const c = sc.collide(nx, nz, gyN, 2.7); if (Math.hypot(c[0] - nx, c[1] - nz) > 0.02) t.sp *= 0.9; t.x = c[0]; t.z = c[1]; }
    }
    if (!fly) t.tang = angTo(t.tang, this.yaw + Math.PI / 2, (C.sea ? 0.8 : C.sp > 0 ? 1.9 : C.turn * 1.6) * dt);
    sc.drive = { id: t.id, x: t.x, z: t.z, y: t.y, pitch: t.pitch, roll: t.roll, ang: t.ang, tang: t.tang, moving: Math.abs(t.sp) > 0.4 };
    this.pos.set(t.x, fly ? t.y : C.sea ? sc.waterY : sc.groundY(t.x, t.z), t.z);
    const gy = this.pos.y, cp = Math.cos(this.pitch), fxv = -Math.sin(this.yaw) * cp, fyv = Math.sin(this.pitch), fzv = -Math.cos(this.yaw) * cp, chase = fly || !!C.sea, dist = this.ads && !chase ? 0.5 : C.cam[0], lead = C.cam[0] + (C.sea ? C.fw + 12 : 2.5);
    let cx = t.x - fxv * dist, cy = gy + (this.ads && !chase ? C.mz[1] + 0.5 : C.cam[1]) - fyv * dist * 0.8, cz = t.z - fzv * dist; cy = Math.max(cy, sc.groundY(cx, cz) + 1.0, sc.waterY + 1.4);
    cam.position.set(cx + shx * 0.08, cy + shy * 0.08, cz); cam.rotation.set(this.pitch + shy * 0.01, this.yaw + shx * 0.01, 0);
    const fov = this.ads ? 38 : 70; this.fov += (fov - this.fov) * Math.min(1, dt * 10); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    sc.eye = cam.position; sc.grade.uniforms.uWater.value = 0; sc.grade.uniforms.uScope.value = this.ads ? 0.6 : 0;
    this.tcool -= dt;
    const fw = C.fw || 0, mx = t.x + Math.cos(t.ang) * fw + Math.cos(t.tang) * C.mz[0], mz = t.z - Math.sin(t.ang) * fw - Math.sin(t.tang) * C.mz[0], my = gy + C.mz[1], big = C.wk === 'hbig' ? 3.3 : C.wk === 'hnav' ? 2.3 : C.wk === 'hhow' ? 3.1 : C.wk === 'harty' ? 2.1 : C.wk === 'hheavy' ? 1.6 : C.wk === 'hrock' ? 1.5 : 1.35;
    const target = (far) => { const sx = cam.position.x + fxv * lead, sy = cam.position.y + fyv * lead, sz = cam.position.z + fzv * lead, a = sc.raycast(sx, sy, sz, fxv, fyv, fzv, far, fly || far <= 600 ? this.me : -1); if (fly) { const tb = this.plotHit(sx, sy, sz, fxv, fyv, fzv, a.kind ? a.t : far); if (tb >= 0) return { x: sx + fxv * tb, y: sy + fyv * tb, z: sz + fzv * tb, t: tb, kind: 'wall', plot: 1 }; } if (a.kind) return a; const hd = Math.hypot(fxv, fzv) || 1, x = cam.position.x + fxv / hd * far * 0.6, z = cam.position.z + fzv / hd * far * 0.6; return { x, y: sc.groundY(x, z), z, t: far, kind: '' }; };
    const clear = (a, min) => { const ex = a.x - t.x, ez = a.z - t.z, d = Math.hypot(ex, ez); if (d >= min) return a; const k = min / (d || 1), x = t.x + (d ? ex : fxv) * k, z = t.z + (d ? ez : fzv) * k; return { x, y: sc.groundY(x, z), z, t: min, kind: 'ground' }; };      // shells are never dropped on your own gun
    if (t.salvo > 0) {                              // the rest of a rocket salvo, one rocket every quarter second
      t.st -= dt;
      if (t.st <= 0) { t.st += 0.25; t.salvo--; const a = t.aim, x = a[0] + rnd(-9, 9), z = a[1] + rnd(-9, 9), y = sc.groundY(x, z), T = 1.5 + Math.hypot(x - mx, z - mz) / 85; fx.projectile('salvo', mx, my, mz, x, y, z, T); fx.muzzle(mx, my, mz, Math.cos(t.tang), 0.5, -Math.sin(t.tang), 2.2, true); fx.shake += 0.25; this.g.audio.play('mylaunch'); this.pending.push(['lob', r2(x / S), r2(z / S), Math.round(T * 10)]); }
    }
    if (fly) {
      const cpz = Math.cos(t.pitch), nx = Math.cos(t.ang) * cpz, ny = Math.sin(t.pitch), nz = -Math.sin(t.ang) * cpz, space = !!this.keys.Space;
      t.bcool = (t.bcool || 0) - dt; t.c2 = (t.c2 || 0) - dt; t.lk = (t.lk || 0) - dt; if (C.lock && t.lk <= 0) { t.lk = 0.25; this.lockId = this.lockOn(C.lock); }
      if (C.bomb) {                               // the ring on the ground is where a bomb released now would land
        const vy0 = ny * t.sp; let bx = t.x, bz = t.z, by = sc.groundY(t.x, t.z), T = 1;
        for (let i = 0; i < 2; i++) { const hgt = Math.max(4, t.y - 1.6 - Math.max(by, sc.waterY)); T = (vy0 + Math.sqrt(vy0 * vy0 + 19.6 * hgt)) / 9.8; bx = t.x + nx * t.sp * T; bz = t.z + nz * t.sp * T; by = sc.groundY(bx, bz); }
        by = Math.max(by, sc.waterY); this.arcEnd.visible = true; this.arcEnd.scale.setScalar(C.stick ? 11 : 7); this.arcEnd.position.set(bx, by + 0.3, bz);
        if ((C.bomb === 2 ? space : this.fire) && t.bcool <= 0 && u) {
          t.bcool = C.bomb === 2 ? 2.4 : C.reload; if (C.bomb === 1) this.tcool = C.reload; const n = C.stick || 1, hx = Math.cos(t.ang), hz = -Math.sin(t.ang);
          for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 2.3 * S, px = bx + hx * o, pz = bz + hz * o; fx.projectile('bomb', t.x, t.y - 1.6, t.z, px, Math.max(sc.groundY(px, pz), sc.waterY), pz, T + i * 0.1); }
          this.g.audio.play('swap'); this.pending.push(['lob', r2(bx / S), r2(bz / S), Math.round(T * 10)]);
        }
      }
      if (C.bomb !== 1 && !C.nogun && this.fire && this.tcool <= 0 && u) {
        this.tcool = C.reload; const a = target(700); let ex = a.x - t.x, ey = a.y - t.y, ez = a.z - t.z; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
        if (ex * nx + ey * ny + ez * nz < (C.heli ? 0.3 : 0.86)) { ex = nx; ey = ny; ez = nz; }     // fixed guns only bear forward; a helicopter's gun swings with the gunner's head
        ex += rnd(-0.012, 0.012); ey += rnd(-0.012, 0.012); ez += rnd(-0.012, 0.012);
        const ox = t.x + nx * C.mz[0], oy = t.y + ny * C.mz[0] - 0.3 + C.mz[1], oz = t.z + nz * C.mz[0], h = sc.raycast(ox, oy, oz, ex, ey, ez, 380, this.me), wide = C.heli ? 0 : 2.6, rx = Math.sin(t.ang) * wide, rz = Math.cos(t.ang) * wide;
        for (const sg of (wide ? [-1, 1] : [0])) { fx.tracer(ox + rx * sg, oy, oz + rz * sg, h.x, h.y, h.z, TRACER[this.me], 520); fx.muzzle(ox + rx * sg, oy, oz + rz * sg, ex, ey, ez, 0.7, false); }
        this.g.audio.play('mylmg'); fx.shake += 0.06; let tid = 0, tb = 0;
        if (h.kind === 'unit' || h.kind === 'veh') { tid = h.id; fx.impact(h.x, h.y, h.z, h.kind === 'veh' ? 2 : 0); this.g.hud.hitMark(0); } else if (h.kind === 'wall') { fx.impact(h.x, h.y, h.z, 1); if (h.o !== this.me) { tid = h.id; tb = 1; } } else if (h.kind === 'ground') fx.impact(h.x, h.y, h.z, 0);
        this.pending.push(['shot', tid, tb, 0, r2(h.x / S), r1(h.y), r2(h.z / S), C.wk, wide ? 2 : 1]);
      }
      t.c3 = (t.c3 || 0) - dt; t.fc = (t.fc || 0) - dt;
      if (this.keys.KeyC && t.fc <= 0 && u) {                    // flares
        const left = FLARE.n - (u.fln | 0); t.fc = FLARE.cd / 10;
        if (left > 0) { this.pending.push(['flare']); fx.flares(t.x, t.y - 1, t.z, -nx * t.sp * 0.4, -ny * t.sp * 0.4, -nz * t.sp * 0.4); this.g.audio.play('flare'); this.g.hud.say('Flares away. ' + (left - 1) + ' left.'); } else this.g.hud.say('No flares left.');
      }
      if (C.wk3 && this.keys.KeyG && t.c3 <= 0 && u) {             // a laser-guided bomb: it steers onto the spot you are looking at, or the vehicle you have locked
        t.c3 = 4.2; const a = target(1100), lk = this.lockOn('veh'), tp = lk ? this.lockPos(sc.uv.get(lk)) : [a.x, a.y, a.z], ox = t.x, oy = t.y - 1.8, oz = t.z, v = 95; let ex = tp[0] - ox, ey = tp[1] - oy, ez = tp[2] - oz; const el = Math.hypot(ex, ey, ez) || 1;
        const e = fx.missile(ox, oy, oz, nx * t.sp * 0.6 + ex / el * v * 0.4, ny * t.sp * 0.6 - 6, nz * t.sp * 0.6 + ez / el * v * 0.4, 14, 0); e.wk = C.wk3; e.size = 2.3; e.sp = v; e.lock = lk; e.pt = tp; e.bomb = 1; this.myRockets.push(e); this.g.audio.play('swap'); this.pending.push(['fx', 'r', [r2(ox / S), r1(oy), r2(oz / S), r1(ex / el * v), r1(ey / el * v), r1(ez / el * v)]]);
        this.g.hud.say(lk ? 'Bomb away: guided onto the ' + U[sc.uv.get(lk).t].name.toLowerCase() + '.' : 'Bomb away: guided onto the spot you marked.');
      }
      if (C.wk2 && C.bomb !== 2 && (space || (C.nogun && this.fire)) && t.c2 <= 0 && u) {      // missiles from a jet, rockets from a helicopter
        t.c2 = C.heli ? 0.45 : C.remote ? 4.5 : 3.2; const a = target(700), v = C.heli ? 120 : 170, ox = t.x + nx * 3, oy = t.y + ny * 3 - 1, oz = t.z + nz * 3; let ex = a.x - ox, ey = a.y - oy, ez = a.z - oz; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
        if (ex * nx + ey * ny + ez * nz < 0.7) { ex = nx; ey = ny; ez = nz; }
        const e = fx.missile(ox, oy, oz, ex * v, ey * v, ez * v, 7, 0); e.wk = C.wk2; e.size = C.heli ? 1.25 : 1.45; e.sp = v; e.lock = C.lock ? this.lockOn(C.lock) : 0; if (a.plot) e.at = [a.x, a.y, a.z]; this.myRockets.push(e); this.g.audio.play('mylaunch'); fx.shake += 0.2;
        if (e.lock) this.pending.push(['fx', 'lk', [e.lock]]);      // the other side's pilot hears it coming
        if (C.lock) this.g.hud.say(e.lock ? 'Missile away: it has the ' + unitName(sc.uv.get(e.lock).t, this.sim.s.players[1 - this.me].fac) + '.' : C.lock === 'air' ? 'No lock: the missile flies straight. Put the crosshair on an aircraft first.' : C.lock === 'veh' ? 'No lock: the missile flies straight. Put the crosshair on a vehicle first.' : 'No lock: the missile flies straight. Put the crosshair on an aircraft or a vehicle first.');
      }
      this.fireEdge = false; return;
    }
    if (U[t.kind].mg && u) {                     // the machine gun beside the main gun: hold Space
      t.mgc = (t.mgc || 0) - dt;
      if (this.keys.Space && t.mgc <= 0) {
        t.mgc = 0.075; const a = target(500), ox = t.x - Math.cos(t.tang) * 0.2, oy = gy + C.mz[1] + 1.25, oz = t.z + Math.sin(t.tang) * 0.2; let ex = a.x - ox, ey = a.y - oy, ez = a.z - oz; const el = Math.hypot(ex, ey, ez) || 1; ex = ex / el + rnd(-0.01, 0.01); ey = ey / el + rnd(-0.01, 0.01); ez = ez / el + rnd(-0.01, 0.01);
        const h = sc.raycast(ox, oy, oz, ex, ey, ez, 290, this.me); fx.tracer(ox + ex * 1.4, oy + ey * 1.4, oz + ez * 1.4, h.x, h.y, h.z, TRACER[this.me], 520); fx.muzzle(ox + ex * 1.4, oy + ey * 1.4, oz + ez * 1.4, ex, ey, ez, 0.7, false); this.g.audio.play('mylmg'); let tid = 0, tb = 0;
        if (h.kind === 'unit' || h.kind === 'veh') { tid = h.id; fx.impact(h.x, h.y, h.z, h.kind === 'veh' ? 2 : 0); this.g.hud.hitMark(0); } else if (h.kind === 'wall') { fx.impact(h.x, h.y, h.z, 1); if (h.o !== this.me) { tid = h.id; tb = 1; } } else if (h.kind === 'ground' || h.kind === 'tree') fx.impact(h.x, h.y, h.z, 0);
        this.pending.push(['shot', tid, tb, 0, r2(h.x / S), r1(h.y), r2(h.z / S), 'htmg', 1]);
      }
    }
    if (this.fire && this.tcool <= 0 && u && t.salvo <= 0) {
      this.tcool = C.reload;
      if (C.mode === 'direct') {
        const a = target(520); let ex = a.x - mx, ey = a.y - my, ez = a.z - mz; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
        const h = sc.raycast(mx, my, mz, ex, ey, ez, el + 2, this.me);
        fx.muzzle(mx, my, mz, ex, ey, ez, 3 * big / 1.35, true); fx.dust(t.x, t.z, 6, 2.6); fx.shake += 0.8; fx.projectile('shell', mx, my, mz, h.x, h.y, h.z, Math.max(0.04, h.t / 600));
        fx.explode(h.x, h.y, h.z, big); this.g.audio.play('mytank'); this.g.audio.play('boom', h.x, h.y, h.z, 1.2);
        this.pending.push(['blast', C.wk, r2(h.x / S), r2(h.z / S), r1(h.y)]); if (h.kind === 'unit' || h.kind === 'veh') this.g.hud.hitMark(0);
      } else if (C.mode === 'lob') {
        const a = clear(target(C.sea ? 1400 : 900), C.sea ? 70 : 34), T = 1.8 + Math.hypot(a.x - mx, a.z - mz) / (C.sea ? 110 : 75);
        fx.projectile('arc', mx, my, mz, a.x, a.y, a.z, T); fx.muzzle(mx, my, mz, Math.cos(t.tang), 0.6, -Math.sin(t.tang), 3.6 * big / 2, true); if (!C.sea) fx.dust(t.x, t.z, 8, 3); fx.shake += 1.0; this.g.audio.play('mytank');
        this.pending.push(['lob', r2(a.x / S), r2(a.z / S), Math.round(T * 10)]);
      } else { const a = clear(target(900), 40); t.aim = [a.x, a.z]; t.salvo = C.n || 6; t.st = 0; }
    }
    this.fireEdge = false;
  }
}
