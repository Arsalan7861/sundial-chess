/* The computer player: iterative-deepening alpha-beta over the engine's own rules. Needs Sundial in scope. */
const SundialAI = (() => {
  const S = typeof Sundial !== 'undefined' ? Sundial : require('./engine.js');
  const { from, to, promo, VALUE } = S;
  const MATE = 30000, INF = 31000,  // INF must fit the 16-bit score table
     SIZE = 1 << 19, MASK = SIZE - 1;
  const tLo = new Int32Array(SIZE), tHi = new Int32Array(SIZE), tMove = new Int32Array(SIZE), tScore = new Int16Array(SIZE), tInfo = new Uint8Array(SIZE); // depth * 4 + bound
  const history = new Int32Array(13 * 64), killers = new Int32Array(256);
  const FILE_FREE = new Int8Array(16);
  let g, nodes, deadline, stopped, ply;

  function evaluate() {
    const b = g.board, ph = Math.min(24, g.phase);
    let s = (g.mg * ph + g.eg * (24 - ph)) / 24;
    FILE_FREE.fill(0);
    let wb = 0, bb = 0;
    for (let i = 0; i < 64; i++) { const p = b[i]; if (p === 1) FILE_FREE[i & 7]++; else if (p === -1) FILE_FREE[8 + (i & 7)]++; else if (p === 3) wb++; else if (p === -3) bb++; }
    if (wb > 1) s += 30; if (bb > 1) s -= 30;
    for (let i = 0; i < 64; i++) {
      const p = b[i], f = i & 7, r = i >> 3;
      if (p === 1) { // passed pawns run
        if (FILE_FREE[f] > 1) s -= 6;
        let free = true; for (let q = i + 8; q < 64 && free; q += 8) if (b[q] === -1 || (f && b[q - 1] === -1) || (f < 7 && b[q + 1] === -1)) free = false;
        if (free) s += 8 + r * r * 3;
      } else if (p === -1) {
        if (FILE_FREE[8 + f] > 1) s += 6;
        let free = true; for (let q = i - 8; q >= 0 && free; q -= 8) if (b[q] === 1 || (f && b[q - 1] === 1) || (f < 7 && b[q + 1] === 1)) free = false;
        if (free) s -= 8 + (7 - r) * (7 - r) * 3;
      } else if (p === 4) { if (!FILE_FREE[f]) s += FILE_FREE[8 + f] ? 8 : 16; }
      else if (p === -4) { if (!FILE_FREE[8 + f]) s -= FILE_FREE[f] ? 8 : 16; }
    }
    // Drive a bare king to the edge
    if (ph < 10 && Math.abs(s) > 350) {
      const w = s > 0, win = g.kings[w ? 0 : 1], lose = g.kings[w ? 1 : 0], lf = lose & 7, lr = lose >> 3;
      const edge = Math.max(3 - lf, lf - 4) + Math.max(3 - lr, lr - 4), dist = Math.abs(lf - (win & 7)) + Math.abs(lr - (win >> 3));
      s += (w ? 1 : -1) * (edge * 12 + (14 - dist) * 5);
    }
    return Math.round(s * g.side) + 10;
  }
  const tick = () => { if ((++nodes & 1023) === 0 && Date.now() > deadline) stopped = true; };
  function order(moves, best) {
    const n = moves.length, sc = new Int32Array(n), b = g.board;
    for (let i = 0; i < n; i++) { const m = moves[i], v = b[to(m)], p = b[from(m)];
      sc[i] = m === best ? 1e9 : v ? 1e6 + VALUE[Math.abs(v)] * 16 - VALUE[Math.abs(p)] : promo(m) ? 9e5 + promo(m) : m === killers[ply * 2] ? 8e5 : m === killers[ply * 2 + 1] ? 7e5 : history[(p + 6) * 64 + to(m)]; }
    return sc;
  }
  const pick = (moves, sc, i) => { let k = i; for (let j = i + 1; j < moves.length; j++) if (sc[j] > sc[k]) k = j; const m = moves[k], s = sc[k]; moves[k] = moves[i]; sc[k] = sc[i]; moves[i] = m; sc[i] = s; return m; };

  function quiet(alpha, beta, depth) {
    tick(); if (stopped) return 0;
    let top = evaluate(); const stand = top;
    if (top >= beta || depth <= 0) return top;
    if (top > alpha) alpha = top;
    const moves = g.pseudo(true), sc = order(moves, 0);
    for (let i = 0; i < moves.length; i++) {
      const m = pick(moves, sc, i), gain = stand + VALUE[Math.abs(g.board[to(m)]) || 1] + 150;
      if (!promo(m) && gain < alpha) { if (gain > top) top = gain; continue; }
      ply++; const ok = g.make(m), s = ok ? -quiet(-beta, -alpha, depth - 1) : 0; g.unmake(); ply--;
      if (stopped) return 0; if (!ok) continue;
      if (s > top) top = s; if (s >= beta) return s; if (s > alpha) alpha = s;
    }
    return top;
  }
  function search(depth, alpha, beta, nullOk) {
    tick(); if (stopped) return 0;
    if (ply && (g.half >= S.DRAW_PLIES || g.repeats() > 1)) return 0;
    const check = g.inCheck(); if (check) depth++;
    if (depth <= 0 || ply > 60) return quiet(alpha, beta, 8);
    const lo = g.keyLo(), hi = g.keyHi(), slot = lo & MASK; let best = 0;
    if (tLo[slot] === lo && tHi[slot] === hi) {
      best = tMove[slot];
      if (ply && tInfo[slot] >> 2 >= depth) { let s = tScore[slot]; const k = tInfo[slot] & 3; if (s > MATE - 200) s -= ply; else if (s < 200 - MATE) s += ply; if (k === 0 || (k === 1 && s >= beta) || (k === 2 && s <= alpha)) return s; }
    }
    if (nullOk && !check && depth >= 3 && g.phase > 3 && beta < MATE - 200 && evaluate() >= beta) { // would passing already be good enough?
      const ep = g.ep; g.keys.push(g.keyLo(), g.keyHi()); g.ep = 64; g.side = -g.side; g.flipSide(); ply++;
      const s = -search(depth - 3, -beta, -beta + 1, false);
      ply--; g.flipSide(); g.side = -g.side; g.ep = ep; g.keys.length -= 2;
      if (stopped) return 0; if (s >= beta && s < MATE - 200) return s;
    }
    const moves = g.pseudo(), sc = order(moves, best), a0 = alpha; let top = -INF, legal = 0; best = 0;
    for (let i = 0; i < moves.length; i++) {
      const m = pick(moves, sc, i), calm = !g.board[to(m)] && !promo(m);
      ply++; const ok = g.make(m); let s = 0;
      if (ok) { legal++;
        if (legal === 1) s = -search(depth - 1, -beta, -alpha, true);
        else { const cut = depth >= 3 && legal > 4 && calm && !check ? (legal > 12 ? 2 : 1) : 0;
          s = -search(depth - 1 - cut, -alpha - 1, -alpha, true);
          if (s > alpha && cut) s = -search(depth - 1, -alpha - 1, -alpha, true);
          if (s > alpha && s < beta) s = -search(depth - 1, -beta, -alpha, true); } }
      g.unmake(); ply--;
      if (stopped) return 0; if (!ok) continue;
      if (s > top) { top = s; best = m; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) { if (calm) { if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; } history[(g.board[from(m)] + 6) * 64 + to(m)] += depth * depth; } break; }
    }
    if (!legal) return check ? ply - MATE : 0;
    let st = top; if (st > MATE - 200) st += ply; else if (st < 200 - MATE) st -= ply;
    tLo[slot] = lo; tHi[slot] = hi; tMove[slot] = best; tScore[slot] = st; tInfo[slot] = Math.min(depth, 60) << 2 | (top <= a0 ? 2 : top >= beta ? 1 : 0);
    return top;
  }
  const LEVELS = { gentle: { depth: 2, time: 500, noise: 90 }, steady: { depth: 4, time: 1200, noise: 18 }, fierce: { depth: 30, time: 2200, noise: 0 } };

  // Returns { move, score, depth, nodes }. random() may be supplied for repeatable tests.
  function choose(game, level = 'steady', { time, depth: maxDepth, noise, random = Math.random } = {}) {
    const L = { ...LEVELS[level], ...(time && { time }), ...(maxDepth && { depth: maxDepth }), ...(noise != null && { noise }) };
    g = game; nodes = 0; stopped = false; ply = 0; killers.fill(0); for (let i = 0; i < history.length; i++) history[i] >>= 3;
    deadline = Date.now() + L.time;
    const L2 = L.noise || (game.undo.length < 8 ? 8 : 0);  // even the strongest level varies its openings
    let root = g.legal().map(m => ({ m, bias: Math.round((random() - .5) * 2 * L2) }));
    for (const r of root) r.s = r.bias;
    if (root.length < 2) return { move: root[0] && root[0].m, score: 0, depth: 0, nodes };
    let done = 0;
    for (let d = 1; d <= L.depth && !stopped; d++) {
      let alpha = -INF; const next = [];
      for (const r of root) {
        g.make(r.m); ply = 1;
        const w = Math.max(-INF, alpha - r.bias); let s = alpha === -INF ? INF : -search(d - 1, -w - 1, -w, true);
        if (!stopped && s > w) s = -search(d - 1, -INF, -w, true);
        g.unmake(); ply = 0;
        if (stopped) break;
        // A rejected move only has an upper bound, which must not influence ordering: keep it where it was.
        const t = s > w ? s + r.bias : -Infinity; next.push({ m: r.m, bias: r.bias, s: t }); if (t > alpha) alpha = t;
      }
      if (stopped) { if (next.length) { const b = next.reduce((a, c) => c.s > a.s ? c : a); if (next[0].m === root[0].m || b.s > root[0].s) root = [b, ...root.filter(r => r.m !== b.m)]; } break; }
      root = next.sort((a, b) => a.s === b.s ? 0 : b.s - a.s); done = d;
      if (root[0].s > MATE - 200) break;
    }
    return { move: root[0].m, score: Math.round(root[0].s), depth: done, nodes };
  }
  // Exact value of one move at a fixed depth, for tests.
  const probe = (game, m, depth) => { g = game; nodes = 0; stopped = false; deadline = Infinity; g.make(m); ply = 1; const s = -search(depth - 1, -INF, INF, true); g.unmake(); ply = 0; return s; };
  const cacheRange = () => { let hi = 0; for (let i = 0; i < SIZE; i++) if (tInfo[i]) hi = Math.max(hi, Math.abs(tScore[i])); return hi; };
  return { probe, cacheRange, choose, LEVELS, MATE, forget() { tLo.fill(0); tHi.fill(0); tInfo.fill(0); history.fill(0); } };
})();
if (typeof module !== 'undefined') module.exports = SundialAI;
