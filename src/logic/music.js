/* Music that is written as it plays. Every instrument is a small physical or additive model rendered once per note, and every
   piece is a set of chords and habits from which phrases are drawn, repeated and answered, so it never loops exactly. */
const SundialMusic = (() => {
  const RATE = 24000, TAU = 2 * Math.PI, hz = m => 440 * 2 ** ((m - 69) / 12), chance = (...k) => { let h = 2166136261; for (const v of k) { h ^= v * 2654435761 | 0; h = Math.imul(h ^ (h >>> 15), 16777619); } h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const draw = (list, ...k) => list[Math.floor(chance(...k) * list.length)];

  /* ---------- Instruments. A note is made on the main thread between two frames of the scene, so each must cost only a few ms ---------- */

  // A plucked string: a pulse going round a loop that takes a little away each time (Karplus and Strong).
  // `ring` is the time the note takes to fade by 60 dB, `dull` how much of that loss falls on the overtones, `place` where along the string it is plucked, `soft` the width of the fingertip in ms.
  function string(f, { dur, ring, dull, place, soft, scratch = 0 }) {
    const n = Math.floor(RATE * dur), y = new Float32Array(n), w = TAU * f / RATE, keep = 10 ** (-3 / (f * ring));
    // Left alone, the loop would let low notes ring for half a minute and kill high ones at once, so the loss is worked out for each pitch.
    const d = .5 - Math.sqrt(.25 - Math.min(.25, dull * (1 - keep * keep) / (2 - 2 * Math.cos(w)))), loss = keep / Math.sqrt(1 - 2 * d * (1 - d) * (1 - Math.cos(w)));
    // The part of the period that is no whole number of samples goes into an all-pass filter, which unlike interpolation dulls nothing.
    const period = RATE / f - Math.atan2(d * Math.sin(w), 1 - d + d * Math.cos(w)) / w, L = Math.floor(period - .1), part = period - L, c = Math.sin((1 - part) * w / 2) / Math.sin((1 + part) * w / 2);
    // A smooth pulse up and the same pulse down: it starts from rest, has no DC, and sounds alike from note to note, as a burst of noise would not.
    const shift = Math.round(place * L), wide = Math.max(2, Math.min(L - shift, Math.round(RATE * soft / 1000)));
    for (let i = 0; i < wide; i++) { const v = .5 - .5 * Math.cos(TAU * i / wide); y[i] += v; y[i + shift] -= v; }
    for (let i = 1; i < L && scratch; i++) { const v = (chance(3, i) - .5) * scratch * Math.sin(Math.PI * i / L); y[i] += v; y[i - 1] -= v; }
    let was = 0, last = 0, out = 0; for (let i = L; i < n; i++) { const x = y[i - L], soft = (1 - d) * x + d * was; was = x; out = c * (soft - out) + last; last = soft; y[i] += loss * out; }
    return y;
  }
  // Struck things: a handful of partials, each fading at its own pace. Each sample of a fading sine follows from the two before it, which spares a sine and an exponential per sample; two partials share a pass, because the processor can work on one while it waits for the other.
  function struck(f, { dur, parts, attack }, rate = RATE) {
    const n = Math.floor(rate * dur), y = new Float32Array(n), sines = parts.filter(([ratio]) => f * ratio < rate * .42).map(([ratio, gain, fade]) => { const w = TAU * f * ratio / rate, r = Math.exp(-fade / rate); return [2 * r * Math.cos(w), r * r, gain * r * Math.sin(w), Math.log(gain / 5e-4) / fade * rate]; });
    for (let k = 0; k < sines.length; k += 2) { const [a, b, p0, stop] = sines[k], [c, d, r0, halt] = sines[k + 1] ?? [0, 0, 0, 0], end = Math.min(n, Math.ceil(Math.max(stop, halt))); let p = p0, q = 0, r = r0, s = 0; for (let i = 1; i < end; i++) { y[i] += p + r; const next = a * p - b * q, then = c * r - d * s; q = p; p = next; s = r; r = then; } }
    const rise = Math.max(1, attack * rate); for (let i = 0; i < rise; i++) y[i] *= .5 - .5 * Math.cos(Math.PI * i / rise); return y;
  }
  // Bowed or blown things: one period drawn once, then read round and round by a few voices a hair apart. Every voice fits a whole number of periods into the buffer, so it loops without a seam and a note can last as long as it likes.
  function held(f, { dur, parts, voices, sway = 0 }, rate = RATE) {
    const size = 1024, wave = new Float32Array(size + 1); parts.forEach((g, k) => { if (f * (k + 1) < 5000) for (let i = 0; i <= size; i++) wave[i] += g * Math.sin(TAU * (((k + 1) * i) % size) / size); });
    const turns = Math.round(f * dur), n = Math.round(turns / f * rate), y = new Float32Array(n), beats = Math.round(5.1 * dur), wide = sway * f / (TAU * 5.1);
    for (const [v, [off, loud]] of voices.entries()) { const speed = (turns + off) / n, turn = TAU * beats / n, a = 2 * Math.cos(turn); let q = Math.sin(v * 2 - turn) * wide, s = Math.sin(v * 2) * wide; for (let i = 0; i < n; i++) { let p = i * speed + s + v * .37 + 2; p = (p - Math.floor(p)) * size; const k = p | 0; y[i] += loud * (wave[k] + (wave[k + 1] - wave[k]) * (p - k)); const next = a * s - q; q = s; s = next; } }
    return y;
  }
  // Skins: a tone that falls as the skin slackens, and the slap of the hand.
  function skin(f, { dur, drop, fade, slap, bite }) {
    const n = Math.floor(RATE * dur), y = new Float32Array(n), less = k => Math.exp(-k / RATE), [a, b, c, d] = [fade, fade + 14, 60, 38].map(less); let p = 0, low = 0, tone = 1, ring = .3, hand = slap, bend = drop;
    for (let i = 0; i < n; i++) { p += TAU * f * (1 + bend) / RATE; y[i] = tone * Math.sin(p) + ring * Math.sin(1.59 * p); if (hand > .001) { low += (chance(5, i) * 2 - 1 - low) * bite; y[i] += hand * low; } if (i < 60) y[i] *= i / 60; tone *= a; ring *= b; hand *= c; bend *= d; }
    return y;
  }
  // The upper partials of a piano string are a little sharp. The two strings of a note part ways: one gives the blow, the other the long tail.
  const pianoParts = (f, warm) => [[-.0004, .7, 1.5, 7], [.0005, .4, .62, 4]].flatMap(([d, g, pace, length]) => Array.from({ length }, (_, i) => { const k = i + 1; return [k * (1 + d) * Math.sqrt((1 + .0004 * k * k) / 1.0004), g / k ** 1.7 * Math.exp(-(k - 1) * warm), (.7 + .42 * k) * pace * (f / 260) ** .45]; }));
  const longer = (f, power) => (220 / f) ** power;                          // low strings ring longer than high ones, but not by as much as their pitch differs
  const MADE = {
    harp: f => string(f, { dur: Math.min(3.4, 3.2 * longer(f, .4)), ring: 4.2 * longer(f, .4), dull: .2, place: .38, soft: 1.3, scratch: .05 }),
    oud: f => string(f, { dur: Math.min(1.9, 1.5 * longer(f, .4)), ring: 2 * longer(f, .4), dull: .3, place: .17, soft: 1.25, scratch: .2 }),
    lute: f => string(f, { dur: Math.min(3, 2.6 * longer(f, .4)), ring: 3.2 * longer(f, .4), dull: .45, place: .3, soft: 1.8, scratch: .08 }),
    zither: f => string(f, { dur: Math.min(3.4, 3.6 * longer(f, .5)), ring: 4.4 * longer(f, .5), dull: .12, place: .13, soft: .6, scratch: .12 }),
    piano: f => struck(f, { dur: 3.1, attack: .004, parts: pianoParts(f, .16) }), felt: (f, rate) => struck(f, { dur: 3.1, attack: .009, parts: pianoParts(f, .55) }, rate),
    box: f => struck(f, { dur: 2.6, attack: .0015, parts: [[1, 1, 2.1 * (f / 700) ** .4], [2.001, .12, 3.5], [4.07, .13, 11], [6.27, .06, 20]] }),
    glass: f => struck(f, { dur: 4.8, attack: .012, parts: [[.9994, .6, .95], [1.0006, .5, 1.1], [2.756, .14, 2.6], [5.404, .04, 6]] }),
    gong: (f, rate) => struck(f, { dur: 4.8, attack: .05, parts: [[.997, .7, .95], [1.004, .6, 1.05], [1.51, .22, 1.2], [2.01, .4, 1.1], [2.74, .12, 1.9], [3.02, .1, 2.2], [4.1, .05, 3.4]] }, rate),
    bed: (f, rate) => held(f, { dur: 3.2, parts: [1, .34, .16, .05, .03], voices: [[0, 1], [1, .4], [-1, .3]] }, rate),
    bow: f => held(f, { dur: 3, parts: Array.from({ length: 14 }, (_, i) => (1 + (i === 2 || i === 5) * .6) / (i + 1) ** 1.35 * Math.exp(-(i * f / 1500))), voices: [[0, 1], [0, .6]], sway: .0035 }),
    dum: f => skin(f, { dur: .5, drop: .6, fade: 9, slap: .25, bite: .2 }), tek: f => skin(f, { dur: .16, drop: .1, fade: 45, slap: 1.6, bite: .7 }), heart: f => skin(f, { dur: .6, drop: .45, fade: 10, slap: .12, bite: .06 }),
  };
  const LOOPED = new Set(['bed', 'bow']), DARK = new Set(['bed', 'gong', 'felt']);          // dark sounds have nothing up high to lose, and are made at half the rate for half the work
  const RELEASE = { bed: .7, bow: .22, oud: .05, lute: .07 };   // how long a note takes to die once it is let go, where .09 s is wrong

  /* ---------- Tunes ---------- */
  const has = (chord, n) => chord.some(c => (n - c) % 12 === 0), grates = (chord, n) => chord.some(c => (n - c + 120) % 12 === 1 || c - n === 1 || n - c === 11 && c < 60);   // next door to a note of the chord, or a minor ninth above it, sounds like a mistake, and so does a major seventh down low
  const FIGURES = [[0, 1, 2, 1, 0, 1], [0, -1, 0, 1, 2, 1], [0, 2, 1, 0, -1, 0], [0, 1, 0, -1, -2, -1], [0, -1, -2, -1, 0, 1], [0, 2, 3, 2, 1, 0], [0, -2, -1, 0, 1, 0]];
  // Four bars made the way simple songs are: say something, say it again over the next chord, push on, come to rest on `end`.
  // Notes that last lean on the chord; quick ones may pass through anything that does not grate for longer than `quick` steps.
  function tune({ seed, chords, scale, rhythms, start, end, steps, quick = .9, rest = [[0]], rise = 1 }) {
    const line = [], say = draw(FIGURES, seed, 1), said = draw(rhythms, seed, 2), push = draw(FIGURES, seed, 3), pushed = draw(rhythms, seed, 4), near = (at, good) => { for (let d = 0; d < scale.length; d++) for (const k of [at - d, at + d]) if (scale[k] !== undefined && good(scale[k])) return k; return at; }; let at = near(Math.max(0, scale.indexOf(draw(start, seed, 6))), () => true);
    chords.forEach((chord, bar) => { const flat = n => chord.some(c => (n - c) % 12 === 1 && !has(scale, c)) ? n - 1 : n, last = bar === 3, beats = last ? draw(rest, seed, 5) : bar === 2 ? pushed : said, figure = bar === 2 ? push : say, goal = last && end ? end : chord, head = near(at + (last ? -1 : bar ? rise : 0), n => has(goal, flat(n)));
      // the last bar walks down onto its goal; no note but the first of a bar says what the one before it said
      beats.forEach((step, j) => { const length = (beats[j + 1] ?? steps) - step, closing = last && j === beats.length - 1, before = line.at(-1)?.note; at = closing ? head : near(head + (last ? beats.length - 1 - j : figure[j]), n => (!j || flat(n) !== before) && !(last && flat(n) === flat(scale[head])) && (length > quick * 2.5 || !j && !last ? has(chord, flat(n)) : length <= quick || !grates(chord, flat(n)))); line.push({ bar, step, length, note: flat(scale[at]), last: closing }); }); at = head; });
    return line; }
  // Keep one tune per part of the form, and only for as long as this time round lasts.
  const recall = (memo, part, round, make) => (memo[part]?.round === round ? memo[part] : memo[part] = { round, line: make() }).line;
  const under = (n, chord) => [3, 4, 8, 9].map(d => n - d).find(m => has(chord, m) && m > chord.at(-1));   // a third or a sixth below, where the chord has one to give
  const now = (line, bar, step) => line.filter(n => n.bar === bar && n.step === step), swell = x => Math.sin(Math.PI * Math.min(1, Math.max(0, x))), scaleOf = (steps, low, high) => Array.from({ length: high - low + 1 }, (_, i) => low + i).filter(n => steps.includes(n % 12));

  /* ---------- Pieces. Chords are written from the bass up. `chord(i)` is the harmony at step i, `pace(i)` stretches a step where the music should breathe ---------- */
  const HARP = [[[38, 50, 57, 62, 66, 69, 74], [37, 52, 57, 61, 64, 69, 73], [35, 50, 54, 59, 62, 66, 74], [43, 50, 55, 59, 62, 67, 71], [42, 50, 57, 62, 66, 69, 74], [40, 52, 55, 59, 62, 67, 71], [43, 50, 55, 59, 64, 67, 71], [45, 52, 57, 61, 64, 69, 76]],
    [[35, 54, 59, 62, 66, 71, 74], [42, 54, 57, 61, 66, 69, 73], [43, 50, 59, 62, 67, 71, 74], [42, 50, 57, 62, 66, 69, 74], [40, 52, 55, 59, 64, 67, 71], [42, 50, 57, 62, 66, 69, 74], [43, 50, 59, 62, 67, 71, 74], [45, 52, 57, 62, 64, 69, 76]]];
  const harpPlace = i => { const bar = Math.floor(i / 8), part = Math.floor(bar / 8) % 4; return { bar, s: i % 8, b: bar % 8, part, round: Math.floor(bar / 32), chords: HARP[part === 2 ? 1 : 0] }; };
  // The waltz: a verse that stays open, one that closes, a middle that borrows a chord from the minor.
  const OPEN = [[36, 52, 59, 64], [45, 52, 55, 60], [41, 53, 57, 64], [43, 53, 57, 62], [40, 52, 55, 62], [45, 55, 60, 64], [38, 53, 60, 64], [43, 53, 59, 64]], CLOSE = [...OPEN.slice(0, 5), [38, 53, 60, 64], [43, 53, 59, 64], [36, 52, 57, 62]], MIDDLE = [[41, 53, 57, 60], [41, 53, 56, 62], [40, 52, 55, 62], [45, 52, 55, 60], [38, 53, 57, 60], [40, 55, 59, 62], [41, 57, 60, 64], [43, 53, 59, 62]];
  const waltzPlace = i => { const bar = Math.floor(i / 6), at = bar % 36, part = at < 4 ? -1 : Math.floor((at - 4) / 8), b = part < 0 ? at : (at - 4) % 8; return { bar, s: i % 6, b, part, round: Math.floor(bar / 36), chords: part === 2 ? MIDDLE : part === 1 || part === 3 ? CLOSE : OPEN }; };
  // Hijaz on D, with the chords its tune leans on: the home note, the fourth above, the seventh below.
  const D = [38, 50, 54, 57], G = [43, 50, 55, 58], C = [36, 48, 51, 55], ROAD = [[D, D, G, D], [D, D, G, D], [D, C, G, D], [G, G, C, D], [G, C, C, D], [D, D, C, D], [D, D, G, D], [D, C, G, D]], HIJAZ = scaleOf([0, 2, 3, 6, 7, 9, 10], 57, 75);
  const BEATS = [{ 0: ['dum', .48], 2: ['tek', .22], 6: ['tek', .25], 8: ['dum', .4], 12: ['tek', .28] }, { 0: ['dum', .48], 2: ['dum', .31], 6: ['tek', .25], 8: ['dum', .4], 12: ['tek', .28] }, { 0: ['dum', .48], 2: ['tek', .22], 6: ['tek', .25], 8: ['dum', .4], 11: ['tek', .14], 12: ['tek', .28], 14: ['tek', .17], 15: ['tek', .20] }];
  const roadPlace = i => { const bar = Math.floor(i / 16), turn = Math.floor(bar / 4) % 8; return { bar, s: i % 16, b: bar % 4, turn, round: Math.floor(bar / 32) }; };
  const BOX = [[[60, 64, 71], [62, 66, 72], [57, 64, 67], [55, 62, 71], [60, 64, 71], [59, 62, 66], [57, 64, 72], [62, 67, 69]], [[64, 67, 71], [59, 66, 74], [60, 67, 76], [59, 67, 74], [57, 64, 72], [59, 67, 74], [60, 64, 69], [62, 66, 72]], [[60, 64, 71], [62, 66, 72], [57, 64, 67], [55, 62, 71], [60, 64, 71], [59, 62, 67], [62, 66, 72], [55, 62, 71]]];
  const boxPlace = i => { const bar = Math.floor(i / 8), at = bar % 29, part = at < 4 ? -1 : Math.floor((at - 4) / 8), b = part < 0 ? at : (at - 4) % 8; return { bar, s: i % 8, b, part, round: Math.floor(bar / 29), chords: BOX[Math.max(0, part)] ?? null }; };
  // Stacked fifths that drift: at each change one voice stays, the others move by step. First what the bed holds, then what the bells may touch.
  const AURORA = [[[50, 57, 64], [69, 76, 78, 85, 88]], [[45, 59, 64], [71, 76, 81, 85, 88]], [[42, 57, 64], [69, 73, 78, 85, 88]], [[40, 59, 66], [71, 76, 80, 83, 90]], [[38, 57, 66], [69, 76, 80, 85, 90]], [[47, 61, 66], [71, 78, 83, 85, 90]]];
  // E minor with the flattened second as its dark corner. Two bars to a chord.
  const EMBER = [[40, 55, 59], [36, 55, 60], [45, 57, 60], [41, 57, 60], [40, 55, 59], [45, 57, 60], [41, 57, 60], [47, 54, 62]];
  const emberPlace = i => { const bar = Math.floor(i / 8); return { bar, s: i % 8, b: bar % 16, part: Math.floor(bar / 16) % 4, round: Math.floor(bar / 64), c: EMBER[Math.floor(bar / 2) % 8] }; };
  const LOTUS = [[41, 48, 57], [38, 50, 57], [43, 50, 62], [41, 53, 60], [38, 50, 57], [36, 48, 55], [43, 50, 62], [41, 53, 60]], PETALS = scaleOf([5, 7, 9, 0, 2], 60, 86);

  const PIECES = {
    harp: { gain: 1.27, echo: .8, step: .3, chord: i => { const p = harpPlace(i); return p.chords[p.b]; }, pace: i => { const p = harpPlace(i); return p.b === 7 ? 1 + .035 * p.s : 1; }, play(i, hit, memo) {
      const { bar, s, b, part, round, chords } = harpPlace(i), c = chords[b], sung = part > 0, left = 8 - s, breath = .72 + .28 * swell((b + s / 8) / 8);
      // under a tune the arpeggio keeps low and leaves gaps; alone it reaches up; at the end of a verse it stops and lets the last chord ring
      const run = b === 7 ? [0, 2, 3, 4, 5, null, null, null] : draw(sung ? [[0, 2, 3, 4, 3, 2, 3, null], [0, 1, 3, 2, 4, null, 3, 2], [0, 2, 4, 3, null, 2, 3, 4]] : [[0, 2, 3, 4, 5, 4, 3, 2], [0, 2, 4, 3, 5, 4, 6, 4], [0, 3, 4, 5, 6, 5, 4, 3], [0, 2, 3, 5, 4, 6, 5, null]], bar >> 1, 4), k = run[s];
      if (k !== null) hit('harp', c[k], (s ? sung ? .3 : .42 : .5) * breath * (.9 + .2 * chance(i, 5)), { hold: left, late: s ? chance(i, 6) * .012 : 0 }); if (s === 0) hit('harp', c[1], .28 * breath, { late: .035, hold: left });
      if (!sung) return; const half = b >> 2, line = recall(memo, (part === 2 ? 2 : 0) + half, round, () => tune({ seed: 100 + round * 8 + (part === 2 ? 1 : 0), chords: chords.slice(half * 4, half * 4 + 4), scale: scaleOf([2, 4, 6, 7, 9, 11, 1], part === 2 ? 71 : 69, part === 2 ? 88 : 85), rhythms: [[0, 3, 4], [0, 4], [0, 2, 4, 6], [0, 3, 6], [0, 4, 6]], start: part === 2 ? [78, 83] : [74, 78, 81], steps: 8, rest: half ? [[0]] : [[0, 4], [0, 3]] }));
      for (const n of now(line, b % 4, s)) hit('harp', n.note, .62 * breath, { late: .02, hold: n.length }); } },
    piano: { gain: 1.36, echo: .8, step: .41, chord: i => { const p = waltzPlace(i); return p.chords[p.b]; }, pace: i => { const p = waltzPlace(i); return p.part >= 0 && p.b === 7 ? 1 + .04 * p.s : 1; }, play(i, hit, memo) {
      const { bar, s, b, part, round, chords } = waltzPlace(i), c = chords[b], left = 6 - s, breath = .75 + .25 * swell((b + s / 6) / 8), low = (k, gain, late = 0) => hit('felt', c[k], gain * breath, { late, hold: left });
      if (s === 0) low(0, .5); else if (part === 2) low([0, 1, 2, 3, 2, 1][s], .26, chance(i, 7) * .02); else if (s === 2) { low(1, .24, .01); low(3, .2, .025); } else if (s === 4 && !(b === 7 && part >= 0) && chance(bar, 8) < .85) { low(2, .2, .012); if (chance(bar, 9) < .6) low(3, .17, .03); }
      if (part < 0) return; const half = b >> 2, middle = part === 2, line = recall(memo, middle ? 4 + half : (part ? 2 : 0) + half, round, () => tune({ seed: 200 + round * 8 + (middle ? 1 : 0), chords: chords.slice(half * 4, half * 4 + 4), scale: scaleOf([0, 2, 4, 5, 7, 9, 11], middle ? 69 : 67, middle ? 86 : 81), rhythms: [[0, 4], [0, 3, 4], [0, 2, 4], [0, 4, 5], [0, 2, 3, 4]], start: middle ? [77, 81] : [76, 79, 71], end: half && part % 2 ? [60] : null, steps: 6, rise: middle ? 0 : 1, rest: half ? [[0]] : [[0, 3], [0]] }));
      for (const n of now(line, b % 4, s)) { hit('piano', n.note, (n.step ? .62 : .72) * breath, { late: .02 + .015 * chance(i, 9), hold: n.length }); const second = part === 3 && s === 0 && under(n.note, c); if (second) hit('felt', second, .34 * breath, { late: .01, hold: n.length }); } } },
    oud: { gain: 1, echo: .55, step: .165, chord: i => { const p = roadPlace(i); return ROAD[p.turn][p.b]; }, pace: i => { const p = roadPlace(i); return p.turn === 0 ? 1.12 + (p.b === 3 ? .02 * p.s : 0) : 1; }, play(i, hit, memo) {
      const { bar, s, b, turn, round } = roadPlace(i), c = ROAD[turn][b], alone = turn === 0, bare = turn === 5;
      if (!alone) { const beat = BEATS[b === 3 ? 2 : turn === 4 || bare ? 1 : 0][s]; if (beat && !(turn === 7 && b === 3 && s > 8)) hit(beat[0], beat[0] === 'dum' ? 38 : 62, beat[1] * (.9 + .2 * chance(i, 1))); else if (s % 2 === 1 && chance(bar, s, 3) < .16) hit('tek', 62, .08); }
      if (s === 0) hit('oud', c[0], .4, { late: .012, hold: alone ? 16 : 5 }); if (!alone && (s === 8 && b !== 3 || s === 6 && chance(bar, 4) < .4)) hit('oud', c[1], .34, { hold: 3 }); if (bare && s > 8 && s % 2 === 0 && chance(bar, s, 6) < .7) hit('oud', c[s === 14 ? 1 : 2], .3, { hold: 2 });
      if (bare) return; const part = [0, 1, 2, 3, 4, 5, 1, 2][turn], closes = part === 2 || part === 4, high = part === 3 || part === 4, line = recall(memo, part, round, () => tune({ seed: 300 + round * 8 + (alone ? 2 : high ? 1 : 0), chords: ROAD[turn], scale: HIJAZ, start: high ? [70, 74] : alone ? [62, 57] : [66, 69, 62], end: closes || alone ? [62] : [57, 62], steps: 16, quick: 2, rise: high ? 0 : 1, rest: [[0, 2, 4], [0, 2, 4, 6], [0, 4]], rhythms: alone ? [[0, 6, 8], [0, 8, 10, 12], [0, 2, 4]] : [[0, 4, 6, 8, 10, 12], [0, 2, 4, 8, 10], [0, 3, 4, 6, 8, 12], [0, 4, 6, 8, 10], [0, 2, 4, 6, 8]] }));
      for (const n of now(line, b, s)) { const long = n.length >= 4; hit('oud', n.note, .7, { hold: n.length, late: alone ? chance(i, 8) * .05 : .03 + .012 * chance(i, 8), bend: long && !n.last && chance(part, n.bar, s, 7) < .3 ? -1 : 0 }); if (n.last && !alone) [4, 5, 6, 7, 8].forEach((k, j) => hit('oud', n.note, .34 - .05 * j, { late: k * .0825, hold: 2 })); else if (long && chance(part, n.bar, s, 5) < .25) hit('oud', n.note, .3, { late: .0825, hold: n.length - .5 }); } } },
    // The spring runs down towards the end of every verse; then it is wound again.
    box: { gain: 1.22, echo: .9, step: .27, chord: i => { const p = boxPlace(i); return p.chords?.[p.b] ?? BOX[2][7]; }, pace: i => { const p = boxPlace(i); return p.part === 2 && p.b > 3 ? 1 + .7 * ((p.b - 4 + p.s / 8) / 4) ** 2 : 1; }, play(i, hit, memo) {
      const { bar, s, b, part, round, chords } = boxPlace(i); if (!chords) return; const c = chords[b], left = 8 - s, final = part === 2 && b === 7;
      if (part < 0) { const wide = [...c, ...c.map(n => n + 12)], k = draw([[0, 2, 1, 3, 2, 4, 3, 1], [0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 3, 4, 5, 4, 3, 2]], round, b >> 1)[s]; hit('box', wide[k], (s % 4 ? .34 : .44) * (.92 + .16 * chance(i, 2)), { hold: left }); return; }
      const k = part === 1 ? [0, null, 1, 2, null, 1, 2, null][s] : final ? [0, 1, 2][s] : [0, null, 1, null, 2, null, bar % 2 ? 1 : null, null][s]; if (k !== null && k !== undefined) hit('box', c[k], (s ? .27 : .4) * (.92 + .16 * chance(i, 2)), { hold: left });
      const half = b >> 2, line = recall(memo, part * 2 + half, round, () => tune({ seed: 400 + round * 8 + (part === 1 ? 1 : 0), chords: chords.slice(half * 4, half * 4 + 4), scale: scaleOf([7, 9, 11, 0, 2, 4, 6], part === 1 ? 76 : 74, 91), rhythms: [[0, 2, 4], [0, 4, 6], [0, 3, 4], [0, 2, 4, 6], [0, 4]], start: part === 1 ? [83, 88] : [79, 83, 76], end: half && part === 2 ? [67] : null, steps: 8, rise: part === 1 ? -1 : 1, rest: half ? [[0]] : [[0, 4], [0]] }));
      for (const n of now(line, b % 4, s)) { hit('box', n.note, .62, { hold: n.length }); const second = part === 2 && s === 0 && under(n.note, c); if (second) hit('box', second, .3, { hold: n.length }); } } },
    aurora: { gain: 1.07, echo: 1.4, step: .5, chord: i => AURORA[Math.floor(i / 24) % 6].flat(), play(i, hit) {
      const change = Math.floor(i / 24), s = i % 24, [bed, bells] = AURORA[change % 6], theme = change >> 1; bed.forEach((n, k) => { if (s === k * 2) hit('bed', n, k ? .3 : .42, { swell: 3, hold: 21.5 - s }); });
      // the same shape is rung over two chords running, so it is heard as a thought and not as chance
      const third = s >> 3, shape = draw([[0, 3], [1], [0, 2, 5], [1, 4], [2]], theme, third, 1).indexOf(s % 8); if (shape >= 0 && !(third === 2 && change % 3 === 2)) hit('glass', bells[(Math.floor(chance(theme, third, 2) * 5) + shape * draw([2, 3], theme, third, 3)) % 5], (shape ? .42 : .55) * (.85 + .3 * chance(i, 4)), { late: chance(i, 5) * .14 });
      // now and then a curtain falls
      if (change % 3 === 2 && s > 15 && s < 19) for (const k of [0, 1]) { const n = bells[4 - (s - 16) * 2 - k]; if (n) hit('glass', n, .26 - .025 * (2 * s - 32 + k), { late: k * .22 + (s - 16) * .04 }); } } },
    ember: { gain: 1.22, echo: .8, step: .25, chord: i => emberPlace(i).c, play(i, hit, memo) {
      const { bar, s, b, part, round, c } = emberPlace(i), fresh = b % 2 === 0 && s === 0, next = 16 - s - (b % 2) * 8; const sings = part === 2;
      // the heart: two soft beats, then a long wait. It skips where the line rests
      if (part !== 3 || b % 2 === 0) { if (s === 0) hit('heart', 33, .42); if (s === 1) hit('heart', 33, .27, { late: .05 }); }
      if (fresh) hit('bow', c[0] < 40 ? c[0] + 12 : c[0], .3, { swell: .9, hold: 15 }); if (!sings && b % 2 === 0 && (s === 1 || s === 2)) hit('bow', c[s], .17, { swell: 1.2, hold: 15 - s });
      if (part !== 3 && (s === 0 && b % 2 || s === 6 && chance(bar, 1) < .55)) hit('lute', c[0] < 40 ? c[0] + 12 : c[0], .32, { late: .03, hold: next });
      if (sings && s % 2 === 0 && s && chance(bar, s, 2) < .6) hit('lute', c[1 + (s >> 1) % 2], .3, { hold: next }); if (part === 3 || part === 0 && b < 8 || b % 8 > 5 && b < 8) return;
      const quarter = b >> 2, line = recall(memo, part * 4 + quarter, round, () => tune({ seed: 500 + round * 16 + (sings ? 4 : 0) + (quarter >> 1), chords: [0, 1, 2, 3].map(k => EMBER[quarter * 2 + (k >> 1)]), scale: scaleOf([4, 6, 7, 9, 11, 0, 2], sings ? 59 : 52, 72), start: sings ? [66, 71] : [64, 59, 67], end: quarter === 3 ? [59, 62] : null, steps: 8, rise: 2, rest: [[0], [0, 2]], rhythms: sings ? [[0], [0, 6], [0, 4]] : [[0, 3, 4], [0, 5, 6], [0, 2, 4], [0, 4, 7], [0, 6]] }));
      for (const n of now(line, b % 4, s)) sings ? hit('bow', n.note, .5, { swell: .35, hold: n.length - .5 }) : hit('lute', n.note, .62, { hold: n.length, late: .015 + chance(i, 3) * .02 }); } },
    // Every breath is six seconds: a short gesture, then water.
    lotus: { gain: 1.12, echo: 1, step: .2, chord: i => LOTUS[Math.floor(i / 32) % 8], pace: i => i % 32 > 20 ? 1 + .3 * chance(i >> 5, 1) : 1, play(i, hit, memo) {
      const breath = Math.floor(i / 32), s = i % 32, b = breath % 4, round = breath >> 2, c = LOTUS[breath % 8]; if (s === 0 && (breath % 8 === 0 || breath % 16 === 11)) hit('gong', 41, .6); if (s === 1) c.forEach((n, k) => { if (!k || chance(breath, k, 8) < .75) hit('zither', n, .34 - .06 * k, { late: k * (.07 + .1 * chance(breath, 9)), hold: 31 }); });
      const line = recall(memo, 0, round, () => tune({ seed: 600 + (round >> 1) * 8 + (round % 4 === 3 ? 1 : 0), chords: LOTUS.slice((round % 2) * 4, (round % 2) * 4 + 4), scale: PETALS, start: round % 2 ? [77, 81] : [74, 72], end: [65], steps: 32, quick: 4, rest: [[2], [2, 6], [2, 5, 8]], rhythms: [[2, 5, 6, 8, 14], [2, 6, 8, 9, 10], [2, 8, 10], [2, 4, 5, 6, 12], [2, 3, 4, 10]] }));
      for (const n of now(line, b, s)) hit('zither', n.note, (n.length > 6 ? .72 : .6) * (.9 + .2 * chance(i, 2)), { hold: Math.min(n.length + 4, 34 - s), late: chance(i, 3) * .03, bend: n.length > 3 && chance(breath, s, 4) < .4 ? -2 : 0 });
      if (s === 20 && b === 2 && chance(breath, 5) < .75) { const top = 11 - Math.floor(chance(breath, 6) * 3), up = chance(breath, 7) < .35; for (let k = 0; k < 7; k++) hit('zither', PETALS[up ? top - 6 + k : top - k], .2 + .02 * k, { late: k * .075 + .004 * k * k, hold: 10 }); } } },
  };

  // Make a note, and bring all notes to one loudness rather than one height of peak: a sharp pluck and a round tone of equal peak are far from equally loud.
  function press(ctx, kind, note) { const rate = DARK.has(kind) ? RATE / 2 : RATE, y = MADE[kind](hz(note), rate), n = y.length, tail = rate / 20, head = LOOPED.has(kind) ? n : Math.min(n, rate * .3); let q = 0; for (let i = 0; i < head; i++) q += y[i] * y[i]; const scale = .2 / Math.sqrt(q / head), b = ctx.createBuffer(1, n, rate); for (let i = 0; i < n; i++) y[i] *= scale; if (!LOOPED.has(kind)) for (let i = 1; i <= tail; i++) y[n - i] *= (i - 1) / tail; b.getChannelData(0).set(y); return b; }

  // Play a piece into `out` (and its echo into `room`) until told to stop.
  function play(ctx, out, room, name) {
    const piece = PIECES[name]; if (!piece) return null; const bus = ctx.createGain(), send = ctx.createGain(), made = {}, memo = {}; bus.gain.value = piece.gain; send.gain.value = piece.echo; bus.connect(out); bus.connect(send).connect(room);
    let i = 0, next = ctx.currentTime + .15, span = piece.step, done = false, making = false;
    // A note that has not been made yet is made a moment later and alone, between two frames of the scene: a chord of new
    // notes made in one go would hold a frame up. There is time, since every note is asked for well before it sounds.
    // A hidden tab draws no frames and its timers are slow, so there nothing waits.
    const live = !(ctx instanceof OfflineAudioContext), todo = [], make = () => { do { const job = todo.shift(); if (!job || done) { making = false; todo.length = 0; return; } job(); } while (document.hidden); setTimeout(make, 12); };
    // `hold` is in steps, after which the string is damped; `swell` and `late` are in seconds; `bend` is how many semitones away the note starts before the finger brings it home.
    const hit = (kind, note, gain, { late = 0, hold = 0, swell = 0, bend = 0 } = {}) => { const t = next + late, len = span, sound = () => {
      const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner?.() ?? ctx.createGain(); s.buffer = made[kind + note] ??= press(ctx, kind, note); s.loop = LOOPED.has(kind); if (p.pan) p.pan.value = Math.max(-.5, Math.min(.5, (note - 62) / 45));  // an old browser without panning plays every note in the middle
      if (swell) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + swell); } else g.gain.setValueAtTime(gain, t); if (bend) { s.playbackRate.setValueAtTime(2 ** (bend / 12), t); s.playbackRate.setTargetAtTime(1, t + .07, .035); }
      s.connect(g).connect(p).connect(bus); s.start(t); if (hold) { const end = t + hold * len, fade = RELEASE[kind] ?? .09; g.gain.setTargetAtTime(0, end, fade); s.stop(end + fade * 8); } };
      if (made[kind + note] || !live || (document.hidden && !todo.length)) sound(); else { todo.push(sound); if (!making) { making = true; setTimeout(make, 0); } } };
    const step = () => { span = piece.step * (piece.pace?.(i) ?? 1); piece.play(i++, hit, memo); next += span; }, ahead = until => { if (next < ctx.currentTime) next = ctx.currentTime + .05; while (!done && next < until) step(); };
    // A hidden tab's timers slow to once a second without warning, so there must always be more than a second in hand. It is built up one step at a time, to spread
    // the work: a step every tenth of a second until 1.8 s are in hand, and one every fiftieth while less than .4 s are, as when a piece begins.
    let timer = 0; const tick = () => { if (done) return; let wait = 100;
      if (ctx.state === 'running') { if (document.hidden) ahead(ctx.currentTime + 1.8); else { if (next < ctx.currentTime) next = ctx.currentTime + .05; if (next < ctx.currentTime + 1.8) { step(); if (next < ctx.currentTime + .4) wait = 20; } } }
      timer = setTimeout(tick, wait); };
    if (live) timer = setTimeout(tick, 20);
    return { ahead, stop(fade = .5) { done = true; clearTimeout(timer); bus.gain.setTargetAtTime(0, ctx.currentTime, fade / 5); setTimeout(() => { bus.disconnect(); send.disconnect(); }, fade * 1000 + 300); } };
  }
  return { play, names: { still: 'Still water', harp: 'Harbour harp', piano: 'Night piano', oud: 'Desert road', box: 'Music box', aurora: 'Northern lights', ember: 'Embers', lotus: 'Lotus pond', none: 'No music' } };
})();
export default SundialMusic;
