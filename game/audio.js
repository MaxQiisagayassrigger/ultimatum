// game/audio.js — every sound is synthesised here; there are no audio files.
// Sounds have a place in the world: they are quieter, duller and later the farther away they are, and they sit left or right of you.

import { S } from './scene.js';
import { U } from './data.js';

export class Sound {
  constructor() { this.tr = {}; this.cur = ''; this.want = ''; this.mus = 0.55; this.synI = 0; this.ctx = null; this.vol = 0.7; this.lx = 0; this.ly = 0; this.lz = 0; this.yaw = 0; this.last = {}; }
  // Browsers only allow audio after a click or key press: call this from one.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC(); this.master = c.createGain(); this.master.gain.value = this.vol;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 7; comp.attack.value = 0.003; comp.release.value = 0.2; this.master.connect(comp); comp.connect(c.destination);
      const len = c.sampleRate * 2, buf = this.noise = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let b = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = w * 0.6 + b * 0.5; }
      // wind over the valley, so it is never silent
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; const g = c.createGain(); g.gain.value = 0.045;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.09; const lg = c.createGain(); lg.gain.value = 110; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
      src.connect(lp); lp.connect(g); g.connect(this.master); src.start();
      this.mg = c.createGain(); this.mg.gain.value = this.mus * 0.9; this.mg.connect(comp);
      if (this.want) { const w = this.want; this.cur = ''; this.music(w); }
    } catch (e) { this.ctx = null; }
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  setMusic(v) { this.mus = v; if (this.mg) this.mg.gain.value = v * 0.9; for (const k in this.tr) if (k === this.cur) this.tr[k].a.volume = Math.min(1, v * (k === 'battle' ? 0.7 : 1)); }
  // 'menu', 'battle' or '' for silence. Plays the recorded track when the page has it, otherwise a plain synthesised score.
  music(kind) {
    this.want = kind; if (!this.ctx || this.cur === kind) return; this.cur = kind; clearInterval(this.synI); this.synI = 0;
    for (const k in this.tr) if (k !== kind) { try { this.tr[k].a.pause(); } catch (e) { /* not playing */ } }
    if (!kind) return;
    let t = this.tr[kind];
    if (!t) { const a = new Audio(); a.loop = true; a.preload = 'auto'; t = this.tr[kind] = { a, ok: true }; a.addEventListener('error', () => { t.ok = false; if (this.cur === kind) this.synth(kind); }); a.src = './music/' + (kind === 'menu' ? 'theme' : 'battle') + '.mp3'; }
    if (t.ok) { t.a.volume = Math.min(1, this.mus * (kind === 'battle' ? 0.7 : 1)); const p = t.a.play(); if (p && p.catch) p.catch(() => {}); } else this.synth(kind);
  }
  // stand-in score: a low drone, drums and a slow horn line in D minor, looping every eight beats
  synth(kind) {
    clearInterval(this.synI); const c = this.ctx, o = { v: 1, w: 0, m: 0, out: this.mg }, beat = kind === 'battle' ? 0.42 : 0.75, tune = kind === 'battle' ? [146.8, 0, 174.6, 146.8, 220, 0, 196, 174.6] : [146.8, 0, 0, 174.6, 196, 0, 220, 0]; let bar = 0;
    const play = () => {
      if (this.cur !== kind || c.state !== 'running') return; const L = beat * 8;
      this.tone(o, 'sawtooth', 73.4, 73.4, L, 0.05, 0, 0.3); this.tone(o, 'sawtooth', 110, 110, L, 0.035, 0, 0.3);
      for (let i = 0; i < 8; i++) {
        const t = i * beat, f = tune[i] * (bar % 4 === 3 && i > 3 ? 0.89 : 1);
        if (f) { this.tone(o, 'triangle', f, f, beat * 1.7, 0.09, t, 0.08); this.tone(o, 'sawtooth', f / 2, f / 2, beat * 1.7, 0.03, t, 0.1); }
        if (i % 4 === 0) { this.tone(o, 'sine', 82, 44, 0.5, 0.3, t); this.hiss(o, 'lowpass', 300, 80, 0.4, 0.14, t); }
        if (kind === 'battle') { this.hiss(o, 'bandpass', 2400, 1800, 0.07, i % 2 ? 0.07 : 0.035, t + beat / 2, 1.5); if (i % 4 === 2) this.tone(o, 'sine', 110, 60, 0.3, 0.2, t); }
      }
      bar++;
    };
    play(); this.synI = setInterval(play, beat * 8000);
  }
  listen(x, y, z, yaw) { this.lx = x; this.ly = y; this.lz = z; this.yaw = yaw; }
  ok(name, gap) { const t = this.ctx.currentTime; if (this.last[name] && t - this.last[name] < gap) return false; this.last[name] = t; return true; }
  env(g, t, a, peak, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
  tone(o, type, f0, f1, dur, vol, when = 0, attack = 0.005) {
    const c = this.ctx, t = c.currentTime + o.w + when, n = c.createOscillator(), g = c.createGain(); n.type = type; n.frequency.setValueAtTime(f0, t); if (f1 !== f0) n.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    this.env(g, t, attack, vol * o.v, dur); n.connect(g); g.connect(o.out); n.start(t); n.stop(t + dur + 0.05);
  }
  hiss(o, type, f0, f1, dur, vol, when = 0, q = 0.8, attack = 0.004) {
    const c = this.ctx, t = c.currentTime + o.w + when, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), mf = type === 'highpass' ? 1 : 1 - 0.7 * o.m; s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0 * mf, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * mf), t + dur);
    this.env(g, t, attack, vol * o.v, dur); s.connect(f); f.connect(g); g.connect(o.out); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // where a sound sits: gain, pan, delay and dullness from its place relative to the listener. ref = distance at which it is half as loud.
  place(x, y, z, k, ref) {
    const o = { v: k, w: 0, m: 0, out: this.master }; if (x === undefined) return o;
    const dx = x - this.lx, dy = (y || 0) - this.ly, dz = z - this.lz, d = Math.hypot(dx, dy, dz);
    o.v = k * ref / (ref + Math.pow(d, 1.2)); o.w = Math.min(5, d / 343); o.m = Math.min(1, d / 420);
    if (o.v >= 0.012 && this.ctx.createStereoPanner && d > 1) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, (dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / d)) * 0.85 * Math.min(1, d / 6); p.connect(this.master); o.out = p; }
    return o;
  }

  play(name, x, y, z, k = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const P = (ref) => this.place(x, y, z, k, ref); let o;
    switch (name) {
      case 'click': o = P(1); this.tone(o, 'triangle', 720, 940, 0.05, 0.12); break;
      case 'myrifle': o = P(1); this.hiss(o, 'highpass', 1100, 600, 0.07, 0.34); this.hiss(o, 'lowpass', 3200, 380, 0.17, 0.42); this.tone(o, 'square', 170, 62, 0.08, 0.3); break;
      case 'mysmg': o = P(1); this.hiss(o, 'highpass', 1500, 800, 0.05, 0.26); this.hiss(o, 'lowpass', 3600, 500, 0.11, 0.32); this.tone(o, 'square', 210, 90, 0.05, 0.2); break;
      case 'mylmg': o = P(1); this.hiss(o, 'highpass', 900, 500, 0.08, 0.34); this.hiss(o, 'lowpass', 2600, 300, 0.2, 0.5); this.tone(o, 'square', 140, 52, 0.1, 0.36); break;
      case 'mysniper': o = P(1); this.hiss(o, 'lowpass', 4200, 200, 0.5, 0.7); this.hiss(o, 'highpass', 1200, 500, 0.1, 0.4); this.tone(o, 'sine', 150, 40, 0.3, 0.6); this.hiss(o, 'bandpass', 1800, 600, 0.9, 0.08, 0.15, 0.5); break;
      case 'myshot': o = P(1); this.hiss(o, 'lowpass', 2800, 180, 0.34, 0.75); this.tone(o, 'sine', 120, 42, 0.22, 0.6); this.hiss(o, 'bandpass', 1600, 1200, 0.06, 0.2, 0.42, 3); break;
      case 'mypistol': o = P(1); this.hiss(o, 'highpass', 1300, 700, 0.05, 0.26); this.hiss(o, 'lowpass', 3000, 400, 0.12, 0.34); this.tone(o, 'square', 240, 100, 0.05, 0.2); break;
      case 'mortar': o = P(1); this.tone(o, 'sine', 180, 60, 0.18, 0.6); this.hiss(o, 'lowpass', 900, 200, 0.2, 0.4); this.hiss(o, 'bandpass', 600, 1500, 0.5, 0.06, 0.1, 2, 0.1); break;
      case 'flame': if (!this.ok(name, 0.14)) break; o = P(40); if (o.v < 0.012) break; this.hiss(o, 'bandpass', 900, 380, 0.4, 0.3, 0, 0.8); this.hiss(o, 'lowpass', 500, 260, 0.4, 0.3); break;
      case 'myflame': if (!this.ok(name, 0.15)) break; o = P(1); this.hiss(o, 'lowpass', 1100, 520, 0.34, 0.3); this.hiss(o, 'bandpass', 2600, 1400, 0.3, 0.1, 0, 1.4); this.tone(o, 'sawtooth', 70, 60, 0.3, 0.05); break;
      case 'plane': if (this.ok(name, 3)) { o = P(900); o.w = 0; this.tone(o, 'sawtooth', 62, 88, 3.4, 0.2, 0, 1.4); this.tone(o, 'sawtooth', 93, 131, 3.4, 0.12, 0, 1.4); this.tone(o, 'sawtooth', 88, 58, 3.6, 0.2, 3.3, 0.05); this.hiss(o, 'lowpass', 300, 500, 6.5, 0.3, 0, 0.7, 1.5); } break;
      case 'rifle': case 'botgun': if (!this.ok(name, 0.04)) break; o = P(42); if (o.v < 0.012) break; this.hiss(o, 'lowpass', 2600 + Math.random() * 800, 500, 0.12, 0.42); if (o.m < 0.25) this.hiss(o, 'highpass', 1500, 900, 0.045, 0.2); break;
      case 'turret': case 'flak': case 'fgun': case 'tmg': case 'acannon': if (!this.ok('turret', 0.06)) break; o = P(55); if (o.v < 0.012) break; this.hiss(o, 'lowpass', 1900, 420, 0.1, 0.46); this.tone(o, 'square', 120, 60, 0.06, 0.2); break;
      case 'mytank': o = P(1); this.hiss(o, 'lowpass', 2400, 90, 0.7, 0.9); this.tone(o, 'sine', 95, 26, 0.6, 0.9); this.hiss(o, 'highpass', 800, 400, 0.08, 0.3); break;
      case 'tank': case 'cannon': case 'atgun': case 'heavy': case 'mbt': if (!this.ok('tank', 0.06)) break; o = P(130); if (o.v < 0.012) break; this.hiss(o, 'lowpass', 1700, 120, 0.42, 0.7); this.tone(o, 'sine', 105, 32, 0.34, 0.7); break;
      case 'mylaunch': o = P(1); this.hiss(o, 'bandpass', 500, 2600, 0.5, 0.5, 0, 1.1, 0.02); this.hiss(o, 'lowpass', 1500, 200, 0.3, 0.5); this.tone(o, 'sine', 120, 50, 0.2, 0.4); break;
      case 'bazooka': case 'rocket': case 'jmis': case 'hrockets': case 'sam': case 'agm': if (!this.ok('bazooka', 0.05)) break; o = P(80); if (o.v < 0.012) break; this.hiss(o, 'bandpass', 380, 1700, 0.5, 0.34, 0, 1.2, 0.05); break;
      case 'arty': case 'strike': case 'howitzer': case 'battery': case 'navgun': case 'bigguns': if (!this.ok('arty', 0.08)) break; o = P(260); if (o.v < 0.012) break; this.hiss(o, 'lowpass', 900, 80, 0.7, 0.75); this.tone(o, 'sine', 74, 26, 0.6, 0.8); break;
      case 'boom': if (!this.ok(name, 0.04)) break; o = P(150 * k); if (o.v < 0.012) break; o.v = Math.min(1.4, o.v); this.hiss(o, 'lowpass', 1500 * (0.7 + Math.random() * 0.5), 60, 0.9, 0.75); this.tone(o, 'sine', 80, 26, 0.6, 0.8); this.hiss(o, 'bandpass', 2400, 500, 0.5, 0.12, 0.08, 0.6); break;
      case 'crash': if (!this.ok(name, 0.1)) break; o = P(260); if (o.v < 0.012) break; this.hiss(o, 'lowpass', 2200, 50, 2.0, 0.8); this.tone(o, 'sine', 58, 22, 1.3, 0.8); this.hiss(o, 'bandpass', 3000, 700, 1.1, 0.14, 0.15, 0.6); break;
      case 'launch': o = P(700); this.hiss(o, 'lowpass', 200, 1900, 4.2, 0.8, 0, 0.7, 0.5); this.tone(o, 'sawtooth', 48, 96, 4, 0.24, 0, 0.4); break;
      case 'nuke': o = P(4000); o.v = Math.min(1.6, o.v * 1.6); this.hiss(o, 'lowpass', 900, 26, 8, 1.0, 0.02); this.tone(o, 'sine', 52, 16, 7, 1.0, 0.02); this.hiss(o, 'bandpass', 2400, 260, 3, 0.25, 0.5, 0.5); this.hiss(o, 'lowpass', 160, 60, 14, 0.5, 1.5, 0.7, 2); break;
      case 'siren': if (this.ok(name, 6)) { o = P(1); for (let i = 0; i < 3; i++) { this.tone(o, 'sawtooth', 380, 760, 1.5, 0.07, i * 3, 0.3); this.tone(o, 'sawtooth', 760, 380, 1.5, 0.07, i * 3 + 1.5, 0.05); } } break;
      case 'whiz': if (this.ok(name, 0.07)) { o = P(1); o.out = this.master; this.hiss(o, 'bandpass', 5200 + Math.random() * 1500, 1400, 0.11, 0.2, 0, 5); } break;
      case 'ping': o = P(1); this.tone(o, 'triangle', 1900 + Math.random() * 500, 1500, 0.09, 0.07); break;
      case 'hitm': o = P(1); this.tone(o, 'square', 1250, 900, 0.035, 0.07); break;
      case 'head': o = P(1); this.tone(o, 'square', 1700, 1200, 0.05, 0.09); this.tone(o, 'triangle', 2400, 2400, 0.08, 0.06, 0.03); break;
      case 'kill': o = P(1); this.tone(o, 'triangle', 660, 660, 0.07, 0.1); this.tone(o, 'triangle', 990, 990, 0.12, 0.1, 0.07); break;
      case 'reload': o = P(1); this.hiss(o, 'bandpass', 2200, 1600, 0.05, 0.16, 0.15, 3); this.tone(o, 'square', 300, 180, 0.03, 0.06, 0.16); this.hiss(o, 'bandpass', 1500, 1900, 0.06, 0.18, 1.2, 3); this.tone(o, 'square', 420, 260, 0.03, 0.07, 1.55); this.hiss(o, 'bandpass', 2600, 2000, 0.04, 0.2, 1.56, 4); break;
      case 'dry': o = P(1); this.tone(o, 'square', 900, 500, 0.02, 0.06); break;
      case 'swap': o = P(1); this.hiss(o, 'bandpass', 900, 1500, 0.12, 0.1, 0, 1.2, 0.03); break;
      case 'step': o = P(1); this.hiss(o, 'lowpass', 520 + Math.random() * 160, 140, 0.07, 0.09); break;
      case 'land': o = P(1); this.hiss(o, 'lowpass', 600, 100, 0.14, 0.24); this.tone(o, 'sine', 90, 50, 0.1, 0.2); break;
      case 'hurt': if (this.ok(name, 0.12)) { o = P(1); this.tone(o, 'sine', 130, 50, 0.14, 0.4); this.hiss(o, 'lowpass', 900, 200, 0.1, 0.25); } break;
      case 'down': o = P(1); this.tone(o, 'sine', 200, 40, 0.9, 0.5); this.hiss(o, 'lowpass', 800, 80, 0.8, 0.3); break;
      case 'throw': o = P(1); this.hiss(o, 'bandpass', 700, 1800, 0.16, 0.1, 0, 1, 0.05); break;
      case 'clink': if (this.ok(name, 0.1)) { o = P(14); this.tone(o, 'triangle', 2600, 2100, 0.05, 0.1); } break;
      case 'radio': o = P(1); this.hiss(o, 'bandpass', 1800, 1800, 0.07, 0.07, 0, 6); this.tone(o, 'square', 1040, 1040, 0.07, 0.05, 0.08); this.tone(o, 'square', 1320, 1320, 0.1, 0.05, 0.18); break;
      case 'hatch': o = P(1); this.tone(o, 'sine', 140, 70, 0.14, 0.4); this.hiss(o, 'bandpass', 1200, 500, 0.12, 0.2, 0.02, 2); break;
      case 'war': o = P(1); for (const f of [73.4, 110, 146.8, 174.6]) this.tone(o, 'sawtooth', f, f * 0.985, 2.8, 0.11, 0, 0.08); this.tone(o, 'sine', 62, 34, 1.4, 0.6); this.hiss(o, 'lowpass', 500, 60, 1.6, 0.3); break;
      case 'win': o = P(1); [392, 494, 587, 784].forEach((f, i) => this.tone(o, 'triangle', f, f, 0.5, 0.14, i * 0.16)); break;
      case 'lose': o = P(1); [392, 349, 294, 220].forEach((f, i) => this.tone(o, 'triangle', f, f, 0.6, 0.14, i * 0.22)); break;
      case 'flare': o = P(1); this.hiss(o, 'bandpass', 2400, 900, 0.5, 0.16, 0, 1.4, 0.04); break;
      case 'warn': if (this.ok(name, 0.3)) { o = P(1); this.tone(o, 'square', 1250, 1250, 0.07, 0.07); this.tone(o, 'square', 1250, 1250, 0.07, 0.07, 0.12); } break;      // a missile is coming for you
      case 'alarm': if (this.ok(name, 2)) { o = P(1); this.tone(o, 'square', 660, 660, 0.12, 0.06); this.tone(o, 'square', 660, 660, 0.12, 0.06, 0.2); } break;
    }
  }

  // The simulation's events, turned into what you would hear. me: your side; hero: your soldier's id.
  events(ev, me, hero) {
    if (!this.ctx) return;
    for (const e of ev) {
      switch (e.e) {
        case 'shot': if (e.wk === 'bomb') break; this.play(e.wk, e.x0 * S, e.wk === 'strike' ? 30 : 1.5, e.z0 * S); if (hero && e.tid === hero && e.miss) this.play('whiz'); break;
        case 'hit': this.play('boom', e.x * S, 1, e.z * S, 0.7); break;
        case 'boom': this.play('boom', e.x * S, 1, e.z * S, e.k === 'rocket' ? 0.9 : e.k === 'bomb' ? 2.2 : 1.5); break;
        case 'udead': if (U[e.t].cls !== 'inf') this.play('boom', e.x * S, 1, e.z * S, U[e.t].cls === 'ship' ? 1.8 : 1.3); break;
        case 'hflame': if (e.p !== me) this.play('flame', e.x * S, 1.5, e.z * S); break;
        case 'bdead': if (!e.sold) this.play('crash', (e.cx + e.w / 2) * 2 * S, 4, (e.cz + e.h / 2) * 2 * S); break;
        case 'hshot': if (e.p !== me) this.play('rifle', e.x * S, 1.5, e.z * S, 1.3); break;
        case 'hboom': if (e.p !== me) this.play('boom', e.x * S, e.y, e.z * S, 1.2); break;
        case 'launch': this.play('launch', e.sx * S, 10, e.sz * S); this.play('siren'); break;
        case 'nuke': this.play('nuke', e.x * S, 30, e.z * S); break;
        case 'intercept': this.play('rocket', e.bx * S, 8, e.bz * S, 2); if (e.ok) this.play('boom', e.tx * S, 600, e.tz * S, 5); break;
        case 'strike': if (e.p === me) this.play('radio'); break;
        case 'air': this.play('plane', e.x * S, 100, e.z * S, 1.4); break;
        case 'war': this.play('war'); break;
        case 'over': this.play(e.winner === me ? 'win' : 'lose'); break;
      }
    }
  }
}
