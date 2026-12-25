// Random games to the end, checking every position. node test/random.js <seed> <games>
const S = require('../src/logic/engine.js').default, { Game } = S, assert = require('assert');
const seed = +process.argv[2] || 1, games = +process.argv[3] || 250;
let r = 12345 * seed; const rand = k => (((r = Math.imul(r, 1103515245) + 12345 & 0x7fffffff)) >> 7) % k;
const state = g => JSON.stringify([[...g.board], g.side, g.castle, g.ep, g.half, g.lo, g.hi, g.mg, g.eg, g.phase, g.kings]);
const ends = {}, seen = { castle: 0, ep: 0, promo: 0, capture: 0 }; let plies = 0;
for (let i = 0; i < games; i++) {
  const g = new Game(); let o;
  while (!(o = g.outcome())) {
    const L = g.legal(), m = L[rand(L.length)], before = state(g);
    if (S.flag(m) === S.CASTLE) seen.castle++; if (S.flag(m) === S.EP) seen.ep++; if (S.promo(m)) seen.promo++; if (g.board[S.to(m)]) seen.capture++;
    g.make(m); g.unmake(); assert.equal(state(g), before, 'undo mismatch');
    g.make(m); plies++;
    assert(!g.isAttacked(g.kingSq(-g.side), g.side), 'king left open');
    const { lo, hi, mg, eg, phase } = g; g.rehash(); assert.deepEqual([lo, hi, mg, eg, phase], [g.lo, g.hi, g.mg, g.eg, g.phase], 'incremental state');
  }
  ends[o.why] = (ends[o.why] || 0) + 1;
}
console.log(games, 'games ok', JSON.stringify(ends), JSON.stringify(seen), 'average plies', Math.round(plies / games));
