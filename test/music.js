/* Measures music.js without ears: node test/music.js [file] [--wav folder] [--minutes n] [--only piece]
   Plays every piece through a stand-in AudioContext that keeps each sound node and its automation, renders those nodes into
   a buffer, and measures the notes one by one and the mix as the game would hear it. Exits 1 if anything is out of bounds. */
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), option = k => { const i = args.indexOf('--' + k); return i < 0 ? null : args.splice(i, 2)[1]; };
const wavFolder = option('wav'), minutes = +(option('minutes') || 3), only = option('only'), file = args[0] || path.join(__dirname, '../src/music.js');
const source = fs.readFileSync(file, 'utf8'), RATE = 24000, dB = x => 20 * Math.log10(Math.max(x, 1e-9)), hz = m => 440 * 2 ** ((m - 69) / 12);
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], noteName = m => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

// What the numbers must stay within. A note may cost 6 ms: the game makes one new note at a time, alone between two frames of the scene.
const LIMIT = { cents: 5, cost: 6, spread: 2, reduction: 1, silence: 6, dc: 1e-3, megabytes: 16, start: .02, end: .002 };

/* ---------- A stand-in for Web Audio: just the nodes the music uses, remembering instead of sounding ---------- */
class Param { constructor(v) { this.value = v; this.events = []; }
  add(kind, v, t, k) { this.events.push({ kind, v, t, k }); return this; }
  setValueAtTime(v, t) { return this.add('set', v, t); } linearRampToValueAtTime(v, t) { return this.add('line', v, t); }
  exponentialRampToValueAtTime(v, t) { return this.add('exp', v, t); } setTargetAtTime(v, t, k) { return this.add('target', v, t, k); }
  // The value at every sample from t0, by the rules of the specification.
  curve(t0, n, rate = RATE) {
    const out = new Float32Array(n), ev = this.events; let v = this.value, from = 0, target = null, e = 0;
    for (let i = 0; i < n; i++) { const t = t0 + i / rate;
      while (e < ev.length && ev[e].t <= t) { const x = ev[e++]; if (x.kind === 'target') { if (target) v = target.v + (v - target.v) * Math.exp(-(x.t - from) / target.k); target = x; } else { v = x.v; target = null; } from = x.t; }
      const next = ev[e]; if (target) out[i] = target.k ? target.v + (v - target.v) * Math.exp(-(t - from) / target.k) : target.v; else if (next?.kind === 'line') out[i] = v + (next.v - v) * (t - from) / (next.t - from); else if (next?.kind === 'exp') out[i] = v > 0 ? v * (next.v / v) ** ((t - from) / (next.t - from)) : v; else out[i] = v; }
    return out; } }
class FakeBuffer { constructor(ch, n, rate) { this.data = Array.from({ length: ch }, () => new Float32Array(n)); this.length = n; this.sampleRate = rate; this.duration = n / rate; } getChannelData(c) { return this.data[c]; } }
class Node { constructor(kind, params = {}) { this.kind = kind; this.to = []; for (const [k, v] of Object.entries(params)) this[k] = new Param(v); }
  connect(n) { this.to.push(n); return n; } disconnect() { this.gone = true; this.to = []; } start(t) { this.at = t; this.onStart?.(this); } stop(t) { this.until = t; } }
class FakeContext { constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = RATE; this.sources = []; this.buffers = []; }
  createGain() { return new Node('gain', { gain: 1 }); } createStereoPanner() { return new Node('pan', { pan: 0 }); }
  createBuffer(c, n, r) { const b = new FakeBuffer(c, n, r); this.buffers.push(b); return b; }
  make(kind, params) { const s = new Node(kind, params); s.onStart = x => { this.sources.push(x); this.started?.(x); }; return s; }
  createBufferSource() { return this.make('buffer', { playbackRate: 1 }); } createOscillator() { return this.make('wave', { frequency: 440 }); } }
class FakeOffline extends FakeContext {}

// Load a fresh copy, with its insides showing. Fresh code also means cold code, which is what the first notes of a game meet.
function load(world = {}) {
  const w = { AudioBuffer: FakeBuffer, OfflineAudioContext: FakeOffline, setInterval, clearInterval, setTimeout, document: { hidden: false }, ...world }, open = source.replace(/return \{ play, names/, 'return { PIECES, MADE, play, names');
  if (open === source) throw Error('music.js no longer ends in "return { play, names": check.js cannot see inside');
  return new Function(...Object.keys(w), open + '\nreturn SundialMusic;')(...Object.values(w));
}

/* ---------- Playing: run the real scheduler, and note what every step asked for. The cost of a note is the smaller of processor time, which also counts node's other threads, and time on the wall, which also counts other programs ---------- */
function perform(name, seconds, { keep = true } = {}) {
  const M = load(), ctx = new FakeOffline(), piece = M.PIECES[name], log = [], costs = [], out = new Node('out'), room = new Node('room'); let now = null, making = null, stepCost = 0;
  for (const [kind, make] of Object.entries(M.MADE)) M.MADE[kind] = (...a) => { making = { kind, note: now.note, wall: performance.now(), t0: process.cpuUsage() }; return make(...a); };
  const play = piece.play, steps = [];
  piece.play = (i, hit, memo, drum, ...rest) => { stepCost = 0;
    play.call(piece, i, (kind, note, gain, ...more) => { now = { i, kind, note, gain, more }; hit(kind, note, gain, ...more); now = null; }, memo, drum && ((kind, gain) => { now = { i, kind, note: null, gain, more: [] }; drum(kind, gain); now = null; }), ...rest); steps.push(stepCost); };
  ctx.started = s => { if (making) { const u = process.cpuUsage(making.t0), ms = Math.min((u.user + u.system) / 1000, performance.now() - making.wall); costs.push({ kind: making.kind, note: making.note, ms, order: costs.length }); stepCost += ms; making = null; } const e = { ...now, t: s.at, node: s }; log.push(e); if (!keep) { e.node = null; ctx.sources.length = 0; } };
  const run = M.play(ctx, out, room, name); const made = ctx.buffers;
  for (; ctx.currentTime < seconds; ctx.currentTime += .1) run.ahead(ctx.currentTime + .4);
  return { M, ctx, piece, log, costs, steps, made, out, room, run };
}

/* ---------- Rendering ---------- */
// Follow a source out to the bus (the first node on the way that also feeds the room), gathering its gain and place on the way.
function renderNote(e, end) {
  const s = e.node, t0 = s.at, b = s.buffer; let n;
  if (b) { n = s.loop ? Infinity : Math.ceil(b.length / b.sampleRate * RATE * 1.1); } else n = Infinity;
  n = Math.min(n, Math.ceil(((s.until ?? Infinity) - t0) * RATE), Math.ceil((end - t0) * RATE)); if (!(n > 0)) return null; const y = new Float32Array(n);
  if (b) { const d = b.getChannelData(0), r = b.sampleRate / RATE; if (!s.playbackRate.events.length && r === 1) for (let i = 0; i < n; i++) y[i] = s.loop ? d[i % d.length] : i < d.length ? d[i] : 0;
    else { const v = s.playbackRate.curve(t0, n); let p = 0; for (let i = 0; i < n; i++) { let k = Math.floor(p); if (s.loop) k %= d.length; const w = p - Math.floor(p); y[i] = (d[k] || 0) * (1 - w) + (d[s.loop ? (k + 1) % d.length : k + 1] || 0) * w; p += v[i] * r; } } }
  else { const f = s.frequency.curve(t0, n); let p = 0; for (let i = 0; i < n; i++) { y[i] = s.type === 'triangle' ? 1 - 4 * Math.abs(((p + .25) % 1) - .5) : Math.sin(2 * Math.PI * p); if (s.type === 'triangle') y[i] = -y[i]; p += f[i] / RATE; } }
  let pan = null, node = s.to[0]; while (node && node.to.length < 2) { if (node.kind === 'gain') { const g = node.gain.curve(t0, n); for (let i = 0; i < n; i++) y[i] *= g[i]; } else if (node.kind === 'pan') pan = node.pan.value; node = node.to[0]; }
  return { y, pan, bus: node };
}
// A buffer's samples at the rate everything is measured at, read between its own samples as a browser would.
function atRate(b) { const d = b.getChannelData(0), r = b.sampleRate / RATE; return r === 1 ? d : Float32Array.from({ length: Math.floor(d.length / r) }, (_, i) => { const p = i * r, k = Math.floor(p); return d[k] + ((d[k + 1] ?? d[k]) - d[k]) * (p - k); }); }
function mixdown(run, seconds) {
  const n = Math.ceil(seconds * RATE), L = new Float32Array(n), R = new Float32Array(n), notes = []; let bus = null;
  for (const e of run.log) { if (e.t >= seconds) continue; const r = renderNote(e, seconds); if (!r) continue; bus ??= r.bus; const { y, pan } = r, a = r.pan === null ? 1 : Math.cos((pan + 1) * Math.PI / 4), b = r.pan === null ? 1 : Math.sin((pan + 1) * Math.PI / 4), at = Math.round(e.t * RATE), g = r.bus.gain.value;
    for (let i = 0; i < y.length && at + i < n; i++) { L[at + i] += y[i] * a * g; R[at + i] += y[i] * b * g; }
    const w = RATE / 50, env = new Float32Array(Math.ceil(y.length / w)); let peak = 0; for (let k = 0; k < env.length; k++) { let q = 0, c = 0; for (let i = k * w; i < Math.min(y.length, (k + 1) * w); i++, c++) { q += y[i] * y[i]; peak = Math.max(peak, Math.abs(y[i])); } env[k] = Math.sqrt(q / c) * g; }
    notes.push({ ...e, env, first: Math.abs(y[0]) / peak, last: Math.abs(y[y.length - 1]) / peak, cut: e.t + y.length / RATE >= seconds - .01, peak: peak * g }); }
  return { L, R, notes, send: bus?.to.map(x => x.gain?.value).find(x => x !== undefined) ?? 0 };
}
// The game's reverb: falling noise 2.6 s long, scaled as ConvolverNode scales it, returned at .3.
function fft(re, im, back) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (back ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1, cr = new Float64Array(h), ci = new Float64Array(h); cr[0] = 1; for (let k = 1; k < h; k++) { cr[k] = Math.cos(a * k); ci[k] = Math.sin(a * k); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const p = i + k, q = p + h, xr = re[q] * cr[k] - im[q] * ci[k], xi = re[q] * ci[k] + im[q] * cr[k]; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } } if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; } }
let seed = 7; const noise = () => { seed = Math.imul(seed ^ (seed >>> 15), 1597334677) + 12345 | 0; return (seed >>> 0) / 2147483648 - 1; };
const ROOM = [0, 1].map(() => { const n = Math.floor(RATE * 2.6), h = Float64Array.from({ length: n }, (_, i) => noise() * (1 - i / n) ** 3.2); let q = 0; for (const v of h) q += v * v; const real = 48000 * 2.6 * (.00125 * 44100 / 48000) ** 2; return h.map(v => v * Math.sqrt(real / q)); });
function reverb(x, h) { const N = 1 << 17, block = N - h.length, hr = new Float64Array(N), hi = new Float64Array(N), out = new Float32Array(x.length); hr.set(h); fft(hr, hi);
  for (let at = 0; at < x.length; at += block) { const re = new Float64Array(N), im = new Float64Array(N); re.set(x.subarray(at, at + block)); fft(re, im); for (let i = 0; i < N; i++) { const a = re[i] * hr[i] - im[i] * hi[i]; im[i] = re[i] * hi[i] + im[i] * hr[i]; re[i] = a; } fft(re, im, true); for (let i = 0; i < N && at + i < x.length; i++) out[at + i] += re[i]; } return out; }

/* ---------- Measuring ---------- */
// Pitch of the lowest partial: turn the note by its nominal frequency, and see how fast what is left still turns.
function cents(y, f) {
  const w = Math.min(Math.round(RATE * 8 / f), y.length >> 2), hop = w >> 1, win = Float64Array.from({ length: w }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * (i + .5) / w)), pts = []; let last = 0, turn = 0;
  for (let at = Math.round(RATE * .03); at + w < Math.min(y.length, RATE * 5) && pts.length < 4000; at += hop) { let a = 0, b = 0; for (let i = 0; i < w; i++) { const p = 2 * Math.PI * f * (at + i) / RATE; a += y[at + i] * win[i] * Math.cos(p); b -= y[at + i] * win[i] * Math.sin(p); } let p = Math.atan2(b, a); if (pts.length) { while (p + turn - last > Math.PI) turn -= 2 * Math.PI; while (p + turn - last < -Math.PI) turn += 2 * Math.PI; } p += turn; last = p; pts.push([at / RATE, p, a * a + b * b]); }
  let W = 0, T = 0, P = 0; for (const [t, p, q] of pts) { W += q; T += t * q; P += p * q; } T /= W; P /= W; let u = 0, v = 0; for (const [t, p, q] of pts) { u += q * (t - T) * (p - P); v += q * (t - T) ** 2; } return 1200 * Math.log2(1 + u / v / (2 * Math.PI * f)); }
{ // the ruler first: tones of known pitch must read true, or no reading below means anything
  for (const f of [40, 65.4, 220, 1318.5, 2093]) for (const off of [-9, 0, 4]) { const g = f * 2 ** (off / 1200), y = Float32Array.from({ length: RATE * 2 }, (_, i) => Math.exp(-i / RATE * 2) * (Math.sin(2 * Math.PI * g * i / RATE) + .3 * Math.sin(4.004 * Math.PI * g * i / RATE))); const got = cents(y, f); if (Math.abs(got - off) > .3) throw Error(`the pitch ruler is wrong: ${f} Hz ${off} cents read ${got}`); } }
// Loudness as broadcasters measure it (BS.1770): two filters, 0.4 s blocks, quiet blocks left out, so rests do not count.
function loudness(L, R) {
  const filter = (x, type, f0, Q, G) => { const K = Math.tan(Math.PI * f0 / RATE), V = 10 ** (G / 20), Vb = V ** .4996667741545416, a0 = 1 + K / Q + K * K, [b0, b1, b2] = type ? [1, -2, 1] : [(V + Vb * K / Q + K * K) / a0, 2 * (K * K - V) / a0, (V - Vb * K / Q + K * K) / a0], a1 = 2 * (K * K - 1) / a0, a2 = (1 - K / Q + K * K) / a0, y = new Float32Array(x.length); let p = 0, q = 0, r = 0, s = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * p + b2 * q - a1 * r - a2 * s; q = p; p = x[i]; s = r; r = v; y[i] = v; } return y; };
  const blocks = (a, b) => { const w = RATE * .4, out = []; for (let at = 0; at + w <= a.length; at += w / 4) { let q = 0; for (let i = at; i < at + w; i++) q += a[i] * a[i] + b[i] * b[i]; out.push(q / w); } return out; };
  const gate = z => { const m = a => a.reduce((s, v) => s + v, 0) / a.length, one = z.filter(v => v > 1e-7), two = one.filter(v => v > m(one) / 10); return m(two); };
  const k = x => filter(filter(x, 0, 1681.974450955533, .7071752369554196, 3.999843853973347), 1, 38.13547087602444, .5003270373238773, 0), z = blocks(k(L), k(R));
  return { lufs: -.691 + 10 * Math.log10(gate(z)), rms: 10 * Math.log10(gate(blocks(L, R)) / 2), blocks: z.map(v => -.691 + 10 * Math.log10(v + 1e-12)) }; }
// The game's DynamicsCompressor has the default settings: how far would a peak this high be turned down?
const reduction = (() => { const thr = 10 ** (-24 / 20), knee = 10 ** (6 / 20), curve = (x, k) => x < thr ? x : thr + (1 - Math.exp(-k * (x - thr))) / k; let lo = .1, hi = 10000; for (let i = 0; i < 60; i++) { const k = Math.sqrt(lo * hi), slope = (dB(curve(knee * 1.001, k)) - dB(curve(knee, k))) / dB(1.001); if (slope < 1 / 12) hi = k; else lo = k; } return x => dB(x) - dB(curve(x, lo)); })();

// Which notes really sound together, and how rough that is. Levels come from the rendered envelopes, so a note that has died away cannot clash, and a note in passing (under .45 s together) is not counted.
function clashes(notes, piece) {
  const pitched = notes.filter(n => n.note !== null && !/^(dum|tek|heart|gong)/.test(n.kind)), found = {}; const level = (n, t) => { const k = Math.floor((t - n.t) * 50); return k < 0 || k >= n.env.length ? 0 : n.env[k]; };
  for (let j = 0; j < pitched.length; j++) for (let i = j - 1; i >= 0 && pitched[j].t - pitched[i].t < 30; i--) { const a = pitched[i], b = pitched[j], low = Math.min(a.note, b.note), gap = Math.abs(a.note - b.note); if (gap === 0) continue;
    const rough = gap === 1 || gap === 13 || (gap === 11 && low < 60) || gap === 25, mud = gap < 5 && low < 48 || gap < 3 && low < 55; if (!rough && !mud) continue; let time = 0, worst = -99; const end = Math.min(a.t + a.env.length / 50, b.t + b.env.length / 50);
    for (let t = b.t + .03; t < end; t += .02) { const x = dB(level(a, t)), y = dB(level(b, t)), least = Math.min(x, y); if (Math.abs(x - y) < 15 && least > -46) { time += .02; worst = Math.max(worst, least); } }
    if (time < .45) continue; const chord = piece.chord?.(b.i), meant = chord && [a, b].every(n => chord.some(c => (c - n.note) % 12 === 0)), key = [noteName(low), noteName(low + gap), a.kind === b.kind ? a.kind : a.kind + '+' + b.kind, mud ? 'mud' : 'rough', meant ? 'in the chord' : 'NOT MEANT'].join(' '); const f = found[key] ??= { key, meant: !!meant && !mud, times: 0, longest: 0, worst: -99, at: b.t }; f.times++; if (time > f.longest) { f.longest = time; f.at = b.t; } f.worst = Math.max(f.worst, worst); }
  return Object.values(found).sort((a, b) => a.meant - b.meant || b.longest * b.times - a.longest * a.times); }

// How long until a stretch of a piece comes back note for note?
function repeats(log, stretch = 24) { const steps = []; for (const e of log) (steps[e.i] ??= []).push(e.kind + e.note); const row = Array.from(steps, s => s ? s.sort().join() : ''), seen = new Map(), len = 8 * stretch; for (let i = 0; i + len <= row.length; i += 4) { const k = row.slice(i, i + len).join('|'); if (seen.has(k)) return [seen.get(k), i]; seen.set(k, i); } return null; }

function writeWav(to, L, R) { const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40); for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-1, Math.min(1, L[i])) * 32767 | 0, 44 + i * 4); b.writeInt16LE(Math.max(-1, Math.min(1, R[i])) * 32767 | 0, 46 + i * 4); } fs.writeFileSync(to, b); }

/* ---------- The report ---------- */
const faults = [], fault = (piece, text) => faults.push(piece + ': ' + text), table = [], N = (x, d = 1) => x.toFixed(d);
const M = load(), keys = Object.keys(M.names), pieces = keys.filter(k => k !== 'still' && k !== 'none' && (!only || k === only));
for (const k of ['still', 'none']) { if (!keys.includes(k)) fault('names', k + ' is missing'); else if (M.play(new FakeOffline(), new Node('out'), new Node('room'), k) !== null) fault(k, 'should have no piece'); }
if (keys[0] !== 'still' || keys.at(-1) !== 'none') fault('names', 'the menu should start with still and end with none');
for (const k of Object.keys(M.PIECES)) if (!keys.includes(k)) fault('names', k + ' has no label'); if (/<\/script|<!--/i.test(source)) fault('file', 'holds text that ends or upsets a script element');
if (load.toString() && Object.keys(globalThis).includes('SundialMusic')) fault('file', 'leaks a global');

for (const name of pieces) { if (!M.PIECES[name]) { fault(name, 'is in the menu but has no piece'); continue; }
  const seconds = minutes * 60; console.log(`\n=== ${name} (${M.names[name]}) ===`);
  // cost first, on cold code; the best of six fresh loads, so that a pause of node's own is not blamed on a note
  const runs = Array.from({ length: 6 }, () => perform(name, 90, { keep: false })), cost = runs[0].costs.map((c, i) => ({ ...c, ms: Math.min(...runs.map(r => r.costs[i].ms)) })), worst = cost.reduce((a, b) => a.ms > b.ms ? a : b), middle = cost.map(c => c.ms).sort((a, b) => a - b)[cost.length >> 1], stepWorst = Math.max(...runs[0].steps.map((_, i) => Math.min(...runs.map(r => r.steps[i] ?? 0))));
  console.log(`cost     worst note ${N(worst.ms, 2)} ms (${worst.kind} ${noteName(worst.note)}, note ${worst.order + 1} to be made), middle ${N(middle, 2)} ms, worst step ${N(stepWorst, 2)} ms`); if (worst.ms > LIMIT.cost) fault(name, `a note costs ${N(worst.ms, 1)} ms`);

  const run = perform(name, seconds), again = perform(name, Math.min(60, seconds), { keep: false }), { L, R, notes, send } = mixdown(run, seconds), piece = run.piece;
  if (again.log.some((e, i) => e.kind !== run.log[i].kind || e.note !== run.log[i].note || e.t !== run.log[i].t || e.gain !== run.log[i].gain)) fault(name, 'two runs differ');

  // each distinct note, as made
  const each = new Map(); for (const n of notes) if (n.node.buffer && !each.has(n.kind + n.note)) each.set(n.kind + n.note, n); const tuning = [];
  for (const n of each.values()) { const y = atRate(n.node.buffer); let top = 0, dc = 0; for (const v of y) { if (!Number.isFinite(v)) { fault(name, `${n.kind} ${n.note} is not a number`); break; } top = Math.max(top, Math.abs(v)); dc += v / y.length; }
    if (Math.abs(dc) / top > .01) fault(name, `${n.kind} ${noteName(n.note)} has a DC offset of ${N(dc / top, 3)}`);
    const rmsAt = (a, b) => { let q = 0; for (let i = a; i < b; i++) q += y[i] * y[i]; return Math.sqrt(q / (b - a)); }, w = 1200; let loud = 0; for (let i = 0; i + w < y.length; i += w) loud = Math.max(loud, rmsAt(i, i + w));
    let sixty = null; for (let i = 0; i + w < y.length; i += w) { const v = rmsAt(i, i + w); if (sixty === null && v < loud / 10) sixty = i / RATE * 3; if (v >= loud / 10) sixty = null; }
    if (n.node.loop) { let jump = 0; for (let i = 1; i < y.length; i++) jump = Math.max(jump, Math.abs(y[i] - y[i - 1])); if (Math.abs(y[0] - y.at(-1)) > jump * 1.2) fault(name, `${n.kind} ${noteName(n.note)} jumps where its loop closes`); }
    if (n.note !== null && !/^(dum|tek|heart|gong)/.test(n.kind)) tuning.push({ n, off: cents(y, hz(n.note)), sixty, seconds: y.length / RATE }); }
  // how loud each note still is, a tenth of a second before it ends, as played: a string damped on purpose has faded by then, one whose buffer runs out has not
  for (const t of tuning) t.tail = Math.max(-99, ...notes.filter(n => n.kind === t.n.kind && n.note === t.n.note && !n.cut && n.env.length > 8).map(n => dB(n.env.at(-5) / Math.max(...n.env))));
  for (const kind of new Set(tuning.map(t => t.n.kind))) { const mine = tuning.filter(t => t.n.kind === kind).sort((a, b) => a.n.note - b.n.note), off = mine.reduce((a, b) => Math.abs(a.off) > Math.abs(b.off) ? a : b), tail = mine.filter(t => t.tail > -99), lo = mine[0], hi = mine.at(-1);
    console.log(`tuning   ${kind}: ${mine.length} notes ${noteName(lo.n.note)} to ${noteName(hi.n.note)}, worst ${N(off.off, 2)} cents (${noteName(off.n.note)})` + (tail.length ? `; level where a note ends ${N(Math.max(...tail.map(t => t.tail)), 0)} dB at worst (${noteName(tail.reduce((a, b) => a.tail > b.tail ? a : b).n.note)}); fades 60 dB in ${lo.sixty === null ? 'over ' + N(lo.seconds) : N(lo.sixty)} s at the bottom, ${hi.sixty === null ? 'over ' + N(hi.seconds) : N(hi.sixty)} s at the top` : ''));
    if (Math.abs(off.off) > LIMIT.cents) fault(name, `${kind} ${noteName(off.n.note)} is ${N(off.off)} cents off`); if (tail.some(t => t.tail > -30)) fault(name, `${kind} is cut off while it still sounds (${N(Math.max(...tail.map(t => t.tail)), 0)} dB)`); }

  if (notes.some(n => n.note !== null && !Number.isFinite(n.note))) fault(name, 'asks for a note that is no number');

  console.log('peaks    ' + [...new Set(notes.map(n => n.kind))].map(k => { const m = notes.filter(n => n.kind === k); return `${k} ${N(dB(Math.max(...m.map(n => n.peak))))}`; }).join(', ') + ' dB at most, one note');

  // clicks: every note must begin and end at nothing
  const start = notes.reduce((a, b) => a.first > b.first ? a : b), endNote = notes.filter(n => !n.cut).reduce((a, b) => a.last > b.last ? a : b); console.log(`edges    worst first sample ${N(start.first * 100, 2)}% of the note's peak (${start.kind}), worst last sample ${N(endNote.last * 100, 3)}% (${endNote.kind})`);
  if (start.first > LIMIT.start) fault(name, `${start.kind} starts with a click`); if (endNote.last > LIMIT.end) fault(name, `${endNote.kind} ends with a click`);

  // harmony
  const rough = clashes(notes, piece), bad = rough.filter(c => !c.meant); console.log(`harmony  ${bad.length} kinds of clash not meant, ${rough.length - bad.length} inside a chord`); for (const c of [...bad.slice(0, 8), ...rough.filter(c => c.meant).slice(0, 3)]) console.log(`           ${c.key}: ${c.times} times, longest ${N(c.longest)} s near ${N(c.at, 0)} s, at ${N(c.worst, 0)} dB`);
  if (piece.chord ? bad.length : bad.some(c => c.longest > .5)) fault(name, `${bad.length} kinds of clash not meant, worst ${bad[0].key}`);

  // the mix, on the bus and where the compressor hears it
  let peak = 0, mean = 0; for (let i = 0; i < L.length; i++) { if (!Number.isFinite(L[i])) { fault(name, 'the mix is not a number'); break; } peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); mean += (L[i] + R[i]) / 2 / L.length; }
  const wetL = reverb(L, ROOM[0]), wetR = reverb(R, ROOM[1]); let top = 0; const outL = L.map((v, i) => (v * .3 + wetL[i] * send * .3) * .8), outR = R.map((v, i) => (v * .3 + wetR[i] * send * .3) * .8); for (let i = 0; i < L.length; i++) top = Math.max(top, Math.abs(outL[i]), Math.abs(outR[i])); const loud = loudness(L, R), heard = loudness(outL, outR), squeeze = reduction(top);
  console.log(`mix      bus: peak ${N(dB(peak))} dB, RMS ${N(loud.rms)} dB, loudness ${N(loud.lufs)} LUFS, DC ${mean.toExponential(0)}; at the compressor, echo included: peak ${N(dB(top))} dB, loudness ${N(heard.lufs)} LUFS, turned down ${N(squeeze, 2)} dB at most`);
  if (Math.abs(mean) > LIMIT.dc) fault(name, 'the mix has a DC offset'); if (squeeze > LIMIT.reduction) fault(name, `the peak is turned down ${N(squeeze)} dB by the compressor`);

  // density
  const per = Array(Math.floor(seconds / 10)).fill(0); for (const n of notes) if (n.t < per.length * 10) per[Math.floor(n.t / 10)]++; let still = 0, longest = 0, from = 0; heard.blocks.forEach((b, i) => { still = b < heard.lufs - 25 ? still + .1 : 0; if (still > longest) { longest = still; from = i * .1 - still; } });
  let most = 0; for (let t = 0; t < seconds; t += .5) most = Math.max(most, notes.filter(n => { const k = Math.floor((t - n.t) * 50); return k >= 0 && k < n.env.length && dB(n.env[k]) > -50; }).length); let gap = 0; const on = notes.map(n => n.t).sort((a, b) => a - b); on.forEach((t, i) => { if (i) gap = Math.max(gap, t - on[i - 1]); });
  console.log(`density  ${N(notes.length / seconds)} notes a second; in ten seconds ${Math.min(...per)} to ${Math.max(...per)}; at most ${most} sounding at once; longest gap between notes ${N(gap)} s; longest near-silence ${N(longest)} s` + (longest > 1 ? ` at ${N(from, 0)} s` : '')); if (longest > LIMIT.silence) fault(name, `goes silent for ${N(longest)} s`);

  // half an hour of play, for memory and repetition
  const long = perform(name, 1800, { keep: false }), bytes = long.made.reduce((s, b) => s + b.length * 4, 0), rep = repeats(long.log); console.log(`memory   ${long.made.length} notes made in half an hour, ${N(bytes / 1e6)} MB; ` + (rep ? `192 steps at step ${rep[0]} come back note for note at step ${rep[1]} (${N((long.log.find(e => e.i >= rep[1]).t) / 60)} minutes in)` : 'no 192 steps come back note for note')); if (bytes / 1e6 > LIMIT.megabytes) fault(name, `keeps ${N(bytes / 1e6)} MB`); if (rep) fault(name, 'repeats note for note');

  hiddenTab(name); if (wavFolder) { const lift = .1 / Math.max(...outL.map(Math.abs), .1) * 5; fs.mkdirSync(wavFolder, { recursive: true }); writeWav(path.join(wavFolder, name + '.wav'), outL.map(v => v * lift), outR.map(v => v * lift)); }
  table.push({ name, off: tuning.reduce((a, b) => Math.max(a, Math.abs(b.off)), 0), peak: dB(peak), rms: loud.rms, lufs: loud.lufs, heard: heard.lufs, squeeze, cost: worst.ms, step: stepWorst, mb: bytes / 1e6 }); }

// The same piece on a live clock whose timers slow to once a second when the tab is hidden: no note may be asked for in the past, and none may move.
// The clock moves a hundredth of a second at a time, and every timer the music sets is kept and run when it falls due, as a browser would.
function hiddenTab(name) {
  const timers = []; let ids = 0; const doc = { hidden: false }, M = load({ document: doc, setTimeout: (f, ms = 0) => { timers.push({ id: ++ids, at: ctx.currentTime + ms / 1000, f }); return ids; }, clearTimeout: id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); }, setInterval: () => { throw Error('music.js was expected to keep time with setTimeout'); }, clearInterval() {} }), ctx = new FakeContext(), out = new Node('out'), room = new Node('room'); let tardy = 0; const times = []; ctx.started = s => { if (s.at < ctx.currentTime) tardy++; times.push(s.at); ctx.sources.length = 0; };
  const due = () => { for (let guard = 0; guard < 10000; guard++) { const t = timers.filter(t => t.at <= ctx.currentTime + 1e-9).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!t) return; timers.splice(timers.indexOf(t), 1); t.f(); } throw Error('timers never end'); };
  let bus = null; const make = ctx.createGain; ctx.createGain = () => { const g = make.call(ctx); bus ??= g; return g; }; const run = M.play(ctx, out, room, name);
  for (let k = 0; k < 9000; k++) { doc.hidden = k >= 3000 && k < 7000; if (!doc.hidden || k % 100 === 99) due(); ctx.currentTime += .01; }
  const steady = perform(name, 88, { keep: false }).log.map(e => e.t).sort((a, b) => a - b), live = times.slice().sort((a, b) => a - b), slip = steady.reduce((m, t, i) => Math.max(m, Math.abs(t - (live[i] ?? Infinity))), 0); console.log(`hidden   timers once a second for 40 s: ${tardy} notes late, timing moved ${N(slip * 1000, 0)} ms`); if (tardy || slip > .001) fault(name, `stumbles when the tab is hidden (${tardy} late, moved ${N(slip * 1000, 0)} ms)`);
  const t0 = ctx.currentTime, had = new Set(timers.map(t => t.id)); run.stop(1.2); const when = Math.min(Infinity, ...timers.filter(t => !had.has(t.id)).map(t => t.at)), left = bus.gain.curve(when, 1)[0] / (bus.gain.value || 1);
  for (let k = 0; k < 300; k++) { ctx.currentTime += .01; due(); } if (timers.length) fault(name, 'keeps its timer after stop'); if (left > .003) fault(name, `is cut ${N(-dB(left), 0)} dB down when it stops, ${N(when - t0)} s after being told to`); }

console.log('\npiece     tuning   peak    RMS    loudness  heard at    turned  worst   worst   memory\n          cents    dB      dB     LUFS      compressor  down dB note ms step ms MB');
for (const t of table) console.log(t.name.padEnd(9), N(t.off, 2).padStart(5), N(t.peak).padStart(8), N(t.rms).padStart(7), N(t.lufs).padStart(8), N(t.heard).padStart(10), N(t.squeeze, 2).padStart(10), N(t.cost, 2).padStart(7), N(t.step, 2).padStart(7), N(t.mb).padStart(7));
for (const [k, what] of [['rms', 'RMS'], ['heard', 'loudness']]) { const v = table.map(t => t[k]), s = Math.max(...v) - Math.min(...v); console.log(`${what}: ${N(s)} dB between the loudest piece and the quietest`); if (s > LIMIT.spread) fault('balance', `${what} differs by ${N(s)} dB between pieces`); }
console.log(faults.length ? `\n${faults.length} faults\n  ` + faults.join('\n  ') : '\nNo faults.'); process.exit(faults.length ? 1 : 0);
