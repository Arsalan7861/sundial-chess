// Standard chess, checked against published move counts and known positions.
const S = require('../src/logic/engine.js').default, { Game } = S, assert = require('assert');
const sq = n => n.charCodeAt(0) - 97 + (n.charCodeAt(1) - 49) * 8, uci = m => 'abcdefgh'[S.from(m) & 7] + ((S.from(m) >> 3) + 1) + 'abcdefgh'[S.to(m) & 7] + ((S.to(m) >> 3) + 1);
const play = (g, ...ms) => { for (const t of ms) { const m = g.legal().find(m => uci(m) === t); assert(m !== undefined, 'illegal ' + t); g.make(m); } return g; };
let n = 0; const test = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };
const perft = (g, d) => { if (!d) return 1; let c = 0; for (const m of g.pseudo()) { if (g.make(m)) c += perft(g, d - 1); g.unmake(); } return c; };
for (const [fen, counts] of [[S.START, [20, 400, 8902, 197281, 4865609]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862, 4085603]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379, 2103487]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890, 3894594]]])
  counts.forEach((want, i) => test('move count ' + fen + ' depth ' + (i + 1), () => assert.equal(perft(new Game(fen), i + 1), want)));
test("fool's mate", () => assert.deepEqual(play(new Game(), 'f2f3', 'e7e5', 'g2g4', 'd8h4').outcome(), { result: -1, why: 'mate' }));
test("scholar's mate", () => assert.deepEqual(play(new Game(), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7').outcome(), { result: 1, why: 'mate' }));
test('stalemate', () => assert.deepEqual(new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').outcome(), { result: 0, why: 'stalemate' }));
const round = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
test('three times the same position: a draw can be claimed, but the game goes on', () => { const g = play(new Game(), ...round, 'g1f3', 'g8f6', 'f3g1'); assert.equal(g.claim(), null); play(g, 'f6g8'); assert.equal(g.claim(), 'repetition'); assert.equal(g.outcome(), null); play(g, 'e2e4'); assert.equal(g.claim(), null); });
test('five times the same position ends the game by itself', () => { const g = play(new Game(), ...round, ...round, ...round); assert.equal(g.outcome(), null); assert.equal(g.claim(), 'repetition'); play(g, ...round); assert.deepEqual(g.outcome(), { result: 0, why: 'five' }); });
test('a double step nobody can take does not hide a repetition', () => { const g = play(new Game(), 'e2e4', 'g8f6', 'g1f3', 'f6g8', 'f3g1', 'g8f6', 'g1f3', 'f6g8', 'f3g1'); assert.equal(g.claim(), 'repetition'); });
test('nor does one that only a pinned pawn could take', () => { const after = f => play(new Game(f + ' w - - 0 1'), 'e2e4').ep; assert.equal(after('7k/8/8/8/3p4/8/4P3/3RK3'), sq('e3')); assert.equal(after('3k4/8/8/8/3p4/8/4P3/3RK3'), 64); assert.equal(after('8/8/8/8/k2p3R/8/4P3/4K3'), 64); assert.equal(after('3k4/8/8/8/3p1p2/8/4P3/3RK3'), sq('e3')); });
test('castling rights make positions different', () => { const g = play(new Game('4k3/8/8/8/8/8/8/4K2R w K - 0 1'), 'h1g1', 'e8e7', 'g1h1', 'e7e8', 'h1g1', 'e8e7', 'g1h1', 'e7e8'); assert.equal(g.claim(), null); play(g, 'h1g1', 'e8e7'); assert.equal(g.claim(), 'repetition'); });
test('fifty moves: a draw can be claimed, but the game goes on', () => { const g = new Game('4k3/8/8/8/8/8/8/R3K3 w - - 98 80'); assert.equal(g.claim(), null); play(g, 'a1a2'); assert.equal(g.claim(), null); play(g, 'e8e7'); assert.equal(g.claim(), 'fifty'); assert.equal(g.outcome(), null); });
test('seventy-five moves end the game by themselves', () => { const g = play(new Game('4k3/8/8/8/8/8/8/R3K3 w - - 148 120'), 'a1a2'); assert.equal(g.outcome(), null); play(g, 'e8e7'); assert.deepEqual(g.outcome(), { result: 0, why: 'seventyFive' }); });
test('mate counts before the seventy-five-move rule', () => assert.equal(play(new Game('6k1/5ppp/8/8/8/8/8/R3K3 w - - 149 120'), 'a1a8').outcome().why, 'mate'));
test('who could still give mate, for a flag that falls', () => { for (const [f, white] of [['4k3/8/8/8/8/8/8/4K3', 0], ['4k3/8/8/8/8/8/8/4KN2', 0], ['3qk3/8/8/8/8/8/8/4KN2', 0], ['3rk3/8/8/8/8/8/8/4KN2', 1], ['4k3/p7/8/8/8/8/8/4KN2', 1], ['4k3/8/8/8/8/8/8/3NKN2', 1], ['3qk3/8/8/8/8/8/8/4KB2', 0], ['3rk3/8/8/8/8/8/8/4KB2', 0], ['3nk3/8/8/8/8/8/8/4KB2', 1], ['4k3/p7/8/8/8/8/8/4KB2', 1], ['4kb2/8/8/8/8/8/8/4KB2', 1], ['2b1k3/8/8/8/8/8/8/4KB2', 0], ['4k3/8/8/8/8/8/7P/4K3', 1], ['q3k3/8/8/8/8/8/8/R3K3', 1]]) assert.equal(new Game(f + ' w - - 0 1').canMate(1), !!white, f); });
test('not enough material', () => { for (const [f, dead] of [['4k3/8/8/8/8/8/8/4K3', 1], ['4k3/8/8/8/8/8/8/4KB2', 1], ['4k3/8/8/8/8/8/8/4KN2', 1], ['2b1k3/8/8/8/8/8/8/4KB2', 1], ['4kb2/8/8/8/8/8/8/4KB2', 0], ['4k3/8/8/8/8/8/8/3NKN2', 0], ['4k3/8/8/8/8/8/7P/4K3', 0]]) assert.equal(new Game(f + ' w - - 0 1').deadDraw(), !!dead, f); });
test('no castling through, out of or into check', () => { const can = f => new Game(f).legal().filter(m => S.flag(m) === S.CASTLE).map(uci).sort().join(); assert.equal(can('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1c1,e1g1'); assert.equal(can('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1c1'); assert.equal(can('4k1r1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1c1'); assert.equal(can('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), ''); assert.equal(can('1r2k3/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1c1,e1g1'); });
test('en passant only straight away', () => { const g = play(new Game(), 'e2e4', 'a7a6', 'e4e5', 'd7d5'); assert(g.legal().some(m => uci(m) === 'e5d6')); play(g, 'h2h3', 'h7h6'); assert(!g.legal().some(m => uci(m) === 'e5d6')); });
test('names', () => { assert.equal(new Game('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1').name(S.mv(sq('e1'), sq('g1'), 0, S.CASTLE)), 'O-O'); assert.equal(new Game('4k3/8/8/8/8/8/4K3/R6R w - - 0 1').name(S.mv(sq('a1'), sq('d1'))), 'Rad1'); assert.equal(new Game('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1').name(S.mv(sq('a1'), sq('a8'))), 'Ra8#'); });
console.log(n, 'passed');
