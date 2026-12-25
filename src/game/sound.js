/* Sound, all synthesised. Nothing is made while the sound is off. */
import { app, store, view, lerp } from './state.js';
import { WORLDS, sectorOf, nightAt } from './worlds.js';

export const TUNES = ['still', 'harp', 'piano', 'oud', 'box', 'aurora', 'ember', 'lotus', 'none'];
export const chosenTune = () => { const c = store.get('music'); return TUNES.includes(c) ? c : 'auto'; };
export const tuneNow = () => { const c = chosenTune(); return c === 'auto' ? WORLDS[app.theme].tune : c; };  // the chosen piece, or the world's own

export const sound = { on: store.get('sound') !== false, ctx: null, tune: 'still', piece: null, rest: 0,
  // Starting takes about a twentieth of a second in all, at the player's first click: too long for one go, with the picture
  // moving. So only what the first sounds need is made at once, and the echo room and the music follow, each in a turn of its own.
  start() { if (!this.on) return; if (this.ctx) { this.ctx.resume?.(); return; } try { const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = .8; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
      this.room = c.createConvolver(); const wet = c.createGain(); wet.gain.value = .3; this.room.connect(wet).connect(this.out);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1; this.tune = tuneNow(); this.pad();
      const len = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate), later = (f, ms) => setTimeout(() => { try { f(); } catch { } }, ms);
      // the room dies away smoothly, so how loud it still is need only be worked out every 64th sample
      later(() => { for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < len; i += 64) { const a = (1 - i / len) ** 3.2, b = (1 - Math.min(len, i + 64) / len) ** 3.2, m = Math.min(64, len - i); for (let j = 0; j < m; j++) d[i + j] = (Math.random() * 2 - 1) * (a + (b - a) * j / 64); } } }, 30);
      later(() => { this.room.buffer = ir; }, 60); later(() => { if (!this.piece) this.play(this.tune, true); }, 90); } catch { this.ctx = null; } },
  // change the music, letting the old piece fade
  async play(name, first = false) { this.tune = name; if (!this.ctx) return; this.piece?.stop(1.2); this.piece = null; this.padGain.gain.setTargetAtTime(name === 'still' ? .05 : 0, this.ctx.currentTime, first ? 4 : .6);
    try { const { default: Music } = await import('../logic/music.js'); if (this.tune === name && !this.piece) this.piece = Music.play(this.ctx, this.band, this.room, name); } catch { /* the game goes on without music */ } },
  set(on) { this.on = on; store.set('sound', on); clearTimeout(this.rest); if (on) this.start(); const c = this.ctx; if (!c) return; this.out.gain.setTargetAtTime(on ? .8 : 0, c.currentTime, .08); if (!on) this.rest = setTimeout(() => c.suspend?.(), 600); },  // an instrument nobody hears rests altogether
  pad() { const c = this.ctx; this.padGain = c.createGain(); this.padGain.gain.value = 0; this.band = c.createGain(); this.band.gain.value = .3; this.band.connect(this.out); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 500; this.lp.connect(this.padGain).connect(this.out); this.padGain.connect(this.room);
    this.voices = [0, 1, 2, 3].flatMap(i => [-5, 5].map(d => { const o = c.createOscillator(); o.type = 'triangle'; o.detune.value = d; const g = c.createGain(); g.gain.value = .3; o.connect(g).connect(this.lp); o.start(); return { o, i }; })); this.chord(view.hour); },
  chord(h) { if (!this.ctx) return; const roots = [[146.8, 220, 277.2, 370], [146.8, 220, 293.7, 440], [164.8, 246.9, 329.6, 415.3], [146.8, 220, 277.2, 440], [123.5, 185, 246.9, 293.7], [110, 164.8, 220, 261.6], [98, 146.8, 196, 246.9], [110, 164.8, 246.9, 293.7]][sectorOf(h)]; const t = this.ctx.currentTime; this.voices.forEach(v => v.o.frequency.setTargetAtTime(roots[v.i], t, 1.2)); this.lp.frequency.setTargetAtTime(lerp(900, 320, nightAt(app.theme, h)), t, 2); },
  tone(f, { at = 0, dur = 1, gain = .2, type = 'sine', slide = 0, wet = 1 } = {}) { const c = this.ctx; if (!c || !this.on) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(this.out); if (wet) g.connect(this.room); o.start(t); o.stop(t + dur + .05); },
  hiss({ at = 0, dur = .3, gain = .2, from = 2000, to = 400, q = .8 } = {}) { const c = this.ctx; if (!c || !this.on) return; const t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(this.out); g.connect(this.room); s.start(t, Math.random()); s.stop(t + dur + .05); },
  clack() { this.tone(2350, { dur: .035, gain: .05, type: 'triangle' }); this.tone(700, { at: .012, dur: .1, gain: .07, type: 'triangle', slide: 520 }); this.hiss({ at: .05, dur: .3, gain: .03, from: 5200, to: 3200 }); }, tick() { this.tone(1560, { dur: .03, gain: .05, type: 'triangle', wet: 0 }); },
  shatter() { for (let i = 0; i < 16; i++) this.tone(2100 + Math.random() * 4200, { at: Math.random() ** 2 * .5, dur: .12 + Math.random() * .3, gain: .045 }); this.hiss({ dur: .16, gain: .3, from: 7000, to: 3000, q: .4 }); this.hiss({ at: .08, dur: 1.6, gain: .24, from: 4600, to: 800, q: .5 }); },
  lift() { this.tone(330, { dur: .09, gain: .05, type: 'triangle' }); }, place() { this.hiss({ dur: .11, gain: .32, from: 900, to: 240 }); this.tone(130, { dur: .2, gain: .32, slide: 62 }); this.tone(1180, { dur: .05, gain: .03, type: 'triangle' }); },
  sand() { this.hiss({ dur: 1.5, gain: .26, from: 5200, to: 700, q: .5 }); this.tone(92, { dur: .5, gain: .32, slide: 44 }); },
  bell(f = 440, gain = .12) { [1, 2.0, 2.76, 5.4].forEach((r, i) => this.tone(f * r, { dur: 3.2 / (i + 1), gain: gain / (i + 1.2) })); },
  no() { this.tone(196, { dur: .16, gain: .1, type: 'triangle' }); this.tone(174.6, { at: .1, dur: .24, gain: .1, type: 'triangle' }); },
  check() { this.bell(233, .2); }, end() { [146.8, 220, 293.7, 440].forEach((f, i) => this.tone(f, { at: i * .16, dur: 4.5, gain: .13 })); this.hiss({ dur: 3, gain: .1, from: 300, to: 2400 }); } };

// Browsers allow sound only after a first touch, and may put it to sleep again.
for (const n of ['pointerup', 'keyup']) addEventListener(n, () => sound.start(), { once: true });
addEventListener('pointerdown', () => { if (sound.on && sound.ctx?.state === 'suspended') sound.ctx.resume(); }, true);
