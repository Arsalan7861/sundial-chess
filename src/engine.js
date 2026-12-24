/* Chess rules engine: the standard rules, nothing added. Pure logic: no DOM, no Three.js.
   Runs in the page, in the computer player's worker and in Node. */
const Sundial = (() => {
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const DRAW_PLIES = 100, END_PLIES = 150;  // fifty moves each without a capture or a pawn move, and seventy-five
  const LETTERS = ' PNBRQK';

  const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
  const ray = (sq, df, dr, max) => {
    const out = [];
    let f = (sq & 7) + df, r = (sq >> 3) + dr;
    while (onBoard(f, r) && out.length < max) { out.push(r * 8 + f); f += df; r += dr; }
    return out;
  };
  const squares = Array.from({ length: 64 }, (_, i) => i);
  const KNIGHT_D = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const ROOK_D = [[1, 0], [-1, 0], [0, 1], [0, -1]], BISHOP_D = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const KNIGHT = squares.map(s => KNIGHT_D.flatMap(([f, r]) => ray(s, f, r, 1)));
  const KING = squares.map(s => [...ROOK_D, ...BISHOP_D].flatMap(([f, r]) => ray(s, f, r, 1)));
  const ROOK_RAYS = squares.map(s => ROOK_D.map(([f, r]) => ray(s, f, r, 7)).filter(a => a.length));
  const BISHOP_RAYS = squares.map(s => BISHOP_D.map(([f, r]) => ray(s, f, r, 7)).filter(a => a.length));
  const QUEEN_RAYS = squares.map(s => [...ROOK_RAYS[s], ...BISHOP_RAYS[s]]);
  const PAWN_CAPS = { 1: squares.map(s => [...ray(s, -1, 1, 1), ...ray(s, 1, 1, 1)]), [-1]: squares.map(s => [...ray(s, -1, -1, 1), ...ray(s, 1, -1, 1)]) };
  const CASTLE_MASK = new Uint8Array(64).fill(15);
  CASTLE_MASK[0] = 13; CASTLE_MASK[7] = 14; CASTLE_MASK[4] = 12; CASTLE_MASK[56] = 7; CASTLE_MASK[63] = 11; CASTLE_MASK[60] = 3;

  // Moves are integers: from | to << 6 | promotion << 12 | flag << 15
  const EP = 1, CASTLE = 2, DOUBLE = 3;
  const mv = (from, to, promo = 0, flag = 0) => from | to << 6 | promo << 12 | flag << 15;
  const from = m => m & 63, to = m => m >> 6 & 63, promo = m => m >> 12 & 7, flag = m => m >> 15 & 7;

  // Position hash: two 32-bit halves.
  let seed = 0x9e3779b9;
  const rnd = () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) | 0; };
  const table = n => Int32Array.from({ length: n }, rnd);
  const Z = { pieceLo: table(13 * 64), pieceHi: table(13 * 64), castleLo: table(16), castleHi: table(16), epLo: table(65), epHi: table(65), sideLo: rnd(), sideHi: rnd() };

  // Piece values and square bonuses (from White's side, rank 1 first).
  const VALUE = [0, 100, 320, 330, 500, 950, 0];
  const pst = rows => rows.reverse().flat();
  const PST = [null,
    pst([[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[14,14,22,32,32,22,14,14],[6,6,12,26,26,12,6,6],[0,0,4,22,22,4,0,0],[4,-2,-6,4,4,-6,-2,4],[4,8,8,-18,-18,8,8,4],[0,0,0,0,0,0,0,0]]),
    pst([[-50,-35,-30,-30,-30,-30,-35,-50],[-35,-15,0,4,4,0,-15,-35],[-28,4,14,18,18,14,4,-28],[-28,6,18,24,24,18,6,-28],[-28,2,16,22,22,16,2,-28],[-28,6,12,14,14,12,6,-28],[-35,-18,0,6,6,0,-18,-35],[-50,-36,-28,-28,-28,-28,-36,-50]]),
    pst([[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,6,10,10,6,0,-10],[-10,6,8,12,12,8,6,-10],[-10,2,12,12,12,12,2,-10],[-10,10,10,10,10,10,10,-10],[-10,8,2,4,4,2,8,-10],[-20,-10,-14,-10,-10,-14,-10,-20]]),
    pst([[0,0,0,0,0,0,0,0],[8,12,12,12,12,12,12,8],[-4,0,0,0,0,0,0,-4],[-4,0,0,0,0,0,0,-4],[-4,0,0,0,0,0,0,-4],[-4,0,0,0,0,0,0,-4],[-4,0,0,2,2,0,0,-4],[-2,0,4,8,8,4,0,-2]]),
    pst([[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,6,6,5,0,-5],[-2,0,5,6,6,5,0,-5],[-10,4,5,5,5,5,0,-10],[-10,0,4,2,2,0,0,-10],[-20,-10,-10,-2,-5,-10,-10,-20]]),
    pst([[-40,-40,-40,-50,-50,-40,-40,-40],[-40,-40,-40,-50,-50,-40,-40,-40],[-40,-40,-40,-50,-50,-40,-40,-40],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-12,-20,-20,-24,-24,-20,-20,-12],[14,14,-4,-8,-8,-4,14,14],[18,28,10,-4,0,8,30,18]])];
  const KING_END = pst([[-50,-34,-24,-20,-20,-24,-34,-50],[-28,-12,0,4,4,0,-12,-28],[-24,2,20,28,28,20,2,-24],[-24,4,28,38,38,28,4,-24],[-24,2,28,38,38,28,2,-24],[-26,0,18,24,24,18,0,-26],[-30,-18,2,4,4,2,-18,-30],[-50,-34,-26,-22,-22,-26,-34,-50]]);
  const PHASE = [0, 0, 1, 1, 2, 4, 0];

  class Game {
    constructor(fen = START) {
      this.board = new Int8Array(64);
      this.kings = [-1, -1];            // [white, black]
      this.undo = [];
      this.keys = [];                   // position keys, for repetition
      const [rows, side, castle, ep, half = 0] = fen.split(' ');
      rows.split('/').forEach((row, i) => { let f = 0; for (const c of row) { if (c > '0' && c < '9') { f += +c; continue; } const t = LETTERS.indexOf(c.toUpperCase()), s = (7 - i) * 8 + f++; this.board[s] = c < 'a' ? t : -t; if (t === K) this.kings[c < 'a' ? 0 : 1] = s; } });
      this.side = side === 'b' ? -1 : 1;
      this.castle = [...'KQkq'].reduce((a, c, i) => a | (castle.includes(c) ? 1 << i : 0), 0);
      this.ep = ep === '-' ? 64 : ep.charCodeAt(0) - 97 + (ep.charCodeAt(1) - 49) * 8;
      this.half = +half;
      this.rehash();
    }
    rehash() {
      let lo = 0, hi = 0, mg = 0, eg = 0, phase = 0;
      for (let s = 0; s < 64; s++) { const p = this.board[s]; if (!p) continue;
        lo ^= Z.pieceLo[(p + 6) * 64 + s]; hi ^= Z.pieceHi[(p + 6) * 64 + s];
        const t = p < 0 ? -p : p, c = p < 0 ? -1 : 1, q = p < 0 ? s ^ 56 : s;
        mg += c * (VALUE[t] + PST[t][q]); eg += c * (VALUE[t] + (t === K ? KING_END[q] : PST[t][q])); phase += PHASE[t]; }
      if (this.side < 0) { lo ^= Z.sideLo; hi ^= Z.sideHi; }
      this.lo = lo; this.hi = hi; this.mg = mg; this.eg = eg; this.phase = phase;
    }
    // The board hash plus castling rights and en passant.
    keyLo() { return this.lo ^ Z.castleLo[this.castle] ^ Z.epLo[this.ep]; }
    keyHi() { return this.hi ^ Z.castleHi[this.castle] ^ Z.epHi[this.ep]; }

    isAttacked(sq, by) {
      const b = this.board;
      let L = KNIGHT[sq]; for (let i = 0; i < L.length; i++) if (b[L[i]] === N * by) return true;
      L = PAWN_CAPS[-by][sq]; for (let i = 0; i < L.length; i++) if (b[L[i]] === P * by) return true;
      L = KING[sq]; for (let i = 0; i < L.length; i++) if (b[L[i]] === K * by) return true;
      let rays = ROOK_RAYS[sq];
      for (let i = 0; i < rays.length; i++) { const r = rays[i]; for (let j = 0; j < r.length; j++) { const p = b[r[j]]; if (p) { if (p === R * by || p === Q * by) return true; break; } } }
      rays = BISHOP_RAYS[sq];
      for (let i = 0; i < rays.length; i++) { const r = rays[i]; for (let j = 0; j < r.length; j++) { const p = b[r[j]]; if (p) { if (p === B * by || p === Q * by) return true; break; } } }
      return false;
    }
    kingSq(side) { return this.kings[side > 0 ? 0 : 1]; }
    inCheck() { return this.isAttacked(this.kingSq(this.side), -this.side); }

    // Moves that obey piece movement, before king safety.
    pseudo(capturesOnly = false, out = []) {
      const b = this.board, me = this.side;
      for (let s = 0; s < 64; s++) {
        const p = b[s] * me; if (p <= 0) continue;
        if (p === P) {
          const fwd = me * 8, last = me > 0 ? 7 : 0, home = me > 0 ? 1 : 6, t = s + fwd;
          const add = (d, f = 0) => { if (d >> 3 === last) { out.push(mv(s, d, Q), mv(s, d, N)); if (!capturesOnly) out.push(mv(s, d, R), mv(s, d, B)); } else out.push(mv(s, d, 0, f)); };
          if (!b[t] && (!capturesOnly || t >> 3 === last)) { add(t); if (!capturesOnly && s >> 3 === home && !b[t + fwd]) add(t + fwd, DOUBLE); }
          for (const c of PAWN_CAPS[me][s]) { if (b[c] * me < 0) add(c); else if (c === this.ep && !b[c] && b[c - fwd] === -me) add(c, EP); }
        } else if (p === N || p === K) {
          const L = (p === N ? KNIGHT : KING)[s];
          for (let i = 0; i < L.length; i++) { const d = L[i]; if (b[d] ? b[d] * me < 0 : !capturesOnly) out.push(mv(s, d)); }
        } else {
          const rays = (p === R ? ROOK_RAYS : p === B ? BISHOP_RAYS : QUEEN_RAYS)[s];
          for (let i = 0; i < rays.length; i++) { const r = rays[i]; for (let j = 0; j < r.length; j++) { const d = r[j]; if (!b[d]) { if (!capturesOnly) out.push(mv(s, d)); } else { if (b[d] * me < 0) out.push(mv(s, d)); break; } } }
        }
      }
      if (!capturesOnly) {
        const row = me > 0 ? 0 : 56, bits = me > 0 ? this.castle : this.castle >> 2;
        if (bits & 3 && b[row + 4] === K * me && !this.inCheck()) {
          const safe = s => !this.isAttacked(s, -me);
          if (bits & 1 && b[row + 7] === R * me && !b[row + 5] && !b[row + 6] && safe(row + 5)) out.push(mv(row + 4, row + 6, 0, CASTLE));
          if (bits & 2 && b[row] === R * me && !b[row + 1] && !b[row + 2] && !b[row + 3] && safe(row + 3)) out.push(mv(row + 4, row + 2, 0, CASTLE));
        }
      }
      return out;
    }
    put(s, p) {
      const t = p < 0 ? -p : p, c = p < 0 ? -1 : 1, q = p < 0 ? s ^ 56 : s;
      this.board[s] = p; this.lo ^= Z.pieceLo[(p + 6) * 64 + s]; this.hi ^= Z.pieceHi[(p + 6) * 64 + s];
      this.mg += c * (VALUE[t] + PST[t][q]); this.eg += c * (VALUE[t] + (t === K ? KING_END[q] : PST[t][q])); this.phase += PHASE[t];
      if (t === K) this.kings[c > 0 ? 0 : 1] = s;
    }
    lift(s) {
      const p = this.board[s], t = p < 0 ? -p : p, c = p < 0 ? -1 : 1, q = p < 0 ? s ^ 56 : s;
      this.board[s] = 0; this.lo ^= Z.pieceLo[(p + 6) * 64 + s]; this.hi ^= Z.pieceHi[(p + 6) * 64 + s];
      this.mg -= c * (VALUE[t] + PST[t][q]); this.eg -= c * (VALUE[t] + (t === K ? KING_END[q] : PST[t][q])); this.phase -= PHASE[t];
      return p;
    }
    flipSide() { this.lo ^= Z.sideLo; this.hi ^= Z.sideHi; }
    // Plays a move. Returns false (position still changed) if it leaves the mover's king open to capture.
    make(m) {
      const a = from(m), z = to(m), f = flag(m), me = this.side;
      const capSq = f === EP ? z - me * 8 : z, taken = this.board[capSq];
      this.undo.push({ m, taken, capSq, castle: this.castle, ep: this.ep, half: this.half });
      this.keys.push(this.keyLo(), this.keyHi());
      if (taken) this.lift(capSq);
      const p = this.lift(a);
      this.put(z, promo(m) ? promo(m) * me : p);
      if (f === CASTLE) { const k = z > a; this.put(k ? z - 1 : z + 1, this.lift(k ? z + 1 : z - 2)); }
      this.castle &= CASTLE_MASK[a] & CASTLE_MASK[z];
      // Only a square an enemy pawn could really take on counts, so repetition is judged the way the rules say.
      this.ep = f === DOUBLE && this.canPass(z, me) ? a + me * 8 : 64;
      this.half = taken || p === me * P ? 0 : this.half + 1;
      this.side = -me; this.lo ^= Z.sideLo; this.hi ^= Z.sideHi;
      return !this.isAttacked(this.kingSq(me), -me);
    }
    // Could an enemy pawn beside z take the pawn that has just gone there, without leaving its own king open?
    canPass(z, me) {
      const b = this.board, on = z - me * 8;
      for (const n of [z & 7 ? z - 1 : -1, (z & 7) < 7 ? z + 1 : -1]) if (n >= 0 && b[n] === -me) {
        b[n] = b[z] = 0; b[on] = -me; const ok = !this.isAttacked(this.kingSq(-me), me); b[n] = -me; b[z] = me; b[on] = 0;
        if (ok) return true;
      }
      return false;
    }
    unmake() {
      const u = this.undo.pop(), m = u.m, a = from(m), z = to(m), f = flag(m);
      this.keys.length -= 2;
      this.side = -this.side; this.lo ^= Z.sideLo; this.hi ^= Z.sideHi;
      const me = this.side;
      this.castle = u.castle; this.ep = u.ep; this.half = u.half;
      if (f === CASTLE) { const k = z > a; this.put(k ? z + 1 : z - 2, this.lift(k ? z - 1 : z + 1)); }
      const p = this.lift(z);
      this.put(a, promo(m) ? P * me : p);
      if (u.taken) this.put(u.capSq, u.taken);
      return m;
    }
    // Every legal move.
    legal() { return this.pseudo().filter(m => { const ok = this.make(m); this.unmake(); return ok; }); }
    repeats() {
      const lo = this.keyLo(), hi = this.keyHi(), k = this.keys; let n = 1;
      for (let i = k.length - 2, left = this.half; i >= 0 && left > 0; i -= 2, left--) if (k[i] === lo && k[i + 1] === hi) n++;
      return n;
    }
    // Neither side can ever give mate: bare kings, one minor piece, or bishops that all stand on one colour.
    deadDraw() {
      let knights = 0; const bishops = [0, 0];
      for (let s = 0; s < 64; s++) { const t = Math.abs(this.board[s]); if (t === P || t === R || t === Q) return false; if (t === N) knights++; if (t === B) bishops[(s + (s >> 3)) & 1]++; }
      return knights ? knights === 1 && !bishops[0] && !bishops[1] : !bishops[0] || !bishops[1];
    }
    // Could this side still give mate, however badly the other side played? If not, it can't win on time either.
    canMate(side) {
      let own = 0, knights = 0, foes = 0; const colours = [0, 0];   // foes: enemy men that could stand in their own king's way
      for (let s = 0; s < 64; s++) { const p = this.board[s] * side, t = Math.abs(p); if (!t || t === K) continue; if (p > 0) { if (t === P || t === R || t === Q) return true; own++; if (t === N) knights++; } else if (t !== Q) foes++; if (t === B) colours[(s + (s >> 3)) & 1]++; else if (t === N) colours[0]++, colours[1]++; else if (t === P) colours[0]++, colours[1]++; }
      if (!own) return false; if (knights) return own > 1 || foes > 0;
      return colours[0] > 0 && colours[1] > 0;   // bishops need something on the colour they never touch: a knight, a pawn or another bishop
    }
    // A draw that a player may ask for and gets, or null. The game goes on until one of them does.
    claim() { return this.repeats() >= 3 ? 'repetition' : this.half >= DRAW_PLIES ? 'fifty' : null; }
    // null while play continues, else { result: 1 | -1 | 0, why }
    outcome() {
      if (!this.legal().length) return this.inCheck() ? { result: -this.side, why: 'mate' } : { result: 0, why: 'stalemate' };
      if (this.deadDraw()) return { result: 0, why: 'material' };
      if (this.half >= END_PLIES) return { result: 0, why: 'seventyFive' };
      if (this.repeats() >= 5) return { result: 0, why: 'five' };
      return null;
    }
    // Short notation, called before the move is played.
    name(m) {
      const a = from(m), z = to(m), t = Math.abs(this.board[a]), sq = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1), takes = this.board[z] || flag(m) === EP;
      let s;
      if (flag(m) === CASTLE) s = z > a ? 'O-O' : 'O-O-O';
      else if (t === P) s = (takes ? 'abcdefgh'[a & 7] + 'x' : '') + sq(z) + (promo(m) ? '=' + LETTERS[promo(m)] : '');
      else {
        const rivals = this.legal().filter(x => to(x) === z && from(x) !== a && this.board[from(x)] === this.board[a]).map(from);
        const tag = !rivals.length ? '' : rivals.every(r => (r & 7) !== (a & 7)) ? 'abcdefgh'[a & 7] : rivals.every(r => r >> 3 !== a >> 3) ? String((a >> 3) + 1) : sq(a);
        s = LETTERS[t] + tag + (takes ? 'x' : '') + sq(z);
      }
      this.make(m);
      const o = this.outcome(); if (o && o.why === 'mate') s += '#'; else if (this.inCheck()) s += '+';
      this.unmake();
      return s;
    }
  }
  return { Game, P, N, B, R, Q, K, LETTERS, START, DRAW_PLIES, EP, CASTLE, DOUBLE, VALUE, from, to, promo, flag, mv };
})();
if (typeof module !== 'undefined') module.exports = Sundial;
