/* The course of a game: moves, the computer's turn, draws, taking back, endings and the time lapse. Nothing here touches the page or
   the scene: it changes what state.js holds, tells the interface with changed(), and asks the scene through `stage`. What has to happen
   after a while is timed by timers, not by pictures, so the game goes on in a tab that draws none. */
import S from '../logic/engine.js';
import { app, net, view, stage, store, calm, clamp, changed, after, seen, W, sqName, titleGame, focusBoard } from './state.js';
import { hourAt, worldOf } from './worlds.js';
import { sound, tuneNow } from './sound.js';
import { LIMITS, running, spent, clockOf, keepTime } from './clock.js';
import { ask, asking, backTo, inStep, leaveTable, myName, nameOf, pull, saveOnline, weigh } from './online.js';

export const human = () => app.foe === 'friend' || app.game.side === app.side;
export const canPlay = () => !app.busy && !app.over && !app.paused && human() && app.mode === 'play';
export const looksOn = () => app.foe === 'friend' || (app.foe === 'online' && !net.seat);
export const whoOf = side => looksOn() ? side > 0 ? 'white' : 'black' : side === app.side ? 'you' : app.foe === 'online' ? 'friend' : 'computer';  // a player, by the name the words know them under
const say = (title, note = '') => { app.said = [title, note]; changed(); };
export function refresh() { app.said = null; app.seeking = false; net.step = inStep(); keepTime({ human, outOfTime }); changed(); }
const letGo = () => { app.picked = -1; app.moves = []; app.hint = null; };

export function save() { if (app.mode !== 'play') return; if (app.foe === 'online') saveOnline(); else store.set('game', { v: 2, moves: app.game.undo.map(u => u.m), foe: app.foe, side: app.side, limit: app.limit / 60000, used: app.used, spent: spent(), paused: app.paused }); }
export const savedGame = () => { const g = store.get('game'); return g?.v === 2 && Array.isArray(g.moves) && g.moves.length ? g : null; };

/* ---------- Beginning ---------- */
export function begin({ foe, side, moves = [], limit = 0, used = [], spent = 0, out = 0, quit = 0, draw = '', paused = false }) {
  app.turn++; app.asked++; const passed = Math.max(0, +spent || 0); letGo();
  Object.assign(app, { mode: 'play', face: 'play', foe, side, game: new S.Game(), busy: false, over: null, ended: false, plea: null, promo: null, names: [], limit: LIMITS.includes(limit) ? limit * 60000 : 0, used: [], since: Date.now() - passed, held: passed, paused: paused === true && limit > 0 && !out && !quit && !draw, out, quit, draw, word: '', offered: -9 });
  app.facing = foe === 'friend' ? 1 : side || 1;
  for (const m of moves) { if (!app.game.legal().includes(m)) break; app.names.push(app.game.name(m)); app.game.make(m); app.used.push(Math.max(0, +used[app.used.length] || 0)); }  // a saved game is checked like any other
  view.eclipse = 0; stage.reset(); stage.hour(hourAt(app.game.undo.length)); stage.board(); sound.start(); refresh(); stage.home(1500); sound.chord(view.aim); save(); next(); focusBoard();
}
export function title() {
  app.turn++; app.asked++; letGo(); Object.assign(app, { mode: 'title', face: 'title', game: titleGame(), busy: false, over: null, ended: false, paused: false, word: '', plea: null, promo: null, facing: 1 }); view.eclipse = 0; stage.reset(); stage.title(); stage.board(); refresh();
}
export function leave() { if (app.foe !== 'online' && !app.over) save(); leaveTable(); title(); }

/* ---------- A move ---------- */
export function next() {
  const g = app.game; app.over = g.outcome() ?? (app.out ? { result: g.canMate(-app.out) ? -app.out : 0, why: 'clock' } : app.quit ? { result: -app.quit, why: 'resign' } : app.draw ? { result: 0, why: app.draw } : null); stage.marks(); refresh(); if (app.over) return finishGame();
  if (g.inCheck()) sound.check(); if (app.foe === 'online') { pull(); weigh(); } else if (!human()) think();
}
// Show a move and wait until it has been seen.
async function show(m, piece, takenSq, ms, dropped = false) {
  const turn = app.turn, heard = app.mode !== 'lapse', here = () => turn === app.turn && heard, castling = S.flag(m) === S.CASTLE; stage.move(m, piece, takenSq, ms, dropped);
  if (takenSq >= 0) after(ms * .6).then(() => { if (here()) sound.sand(); }); await after(calm ? 1 : ms); if (here()) sound.place(); if (castling && !calm && ms < 320) await after(320 - ms);
}
const preyOf = (g, m) => S.flag(m) === S.EP ? S.to(m) - g.side * 8 : g.board[S.to(m)] ? S.to(m) : -1;
export async function commit(m, dropped = false, took = Math.round(spent() / 100) * 100, run = 0) {
  if (running() && clockOf(app.game.side) <= 0 && human()) return outOfTime(app.game.side); const g = app.game, turn = app.turn, piece = g.board[S.from(m)], takenSq = preyOf(g, m);
  app.promo = null; app.busy = true; app.word = ''; if (net.ask?.what === 'back') net.ask.off = true; if (app.foe === 'friend') app.plea = null; app.names = [...app.names, g.name(m)]; letGo(); app.asked++; g.make(m); app.used.push(took); app.since = Date.now() + 400 - run; app.held = Math.max(0, run - 400); save(); if (app.foe === 'online') weigh(); stage.marks(); refresh(); view.aim = hourAt(g.undo.length);
  await show(m, piece, takenSq, dropped ? 110 : 400, dropped); if (turn !== app.turn) return;
  stage.trophies(); app.busy = false; next();
}
export function choose(s, dropped = false) {
  app.promo = null; if (!canPlay()) return changed(); const g = app.game, p = g.board[s], m = app.picked >= 0 ? app.moves.filter(m => S.to(m) === s) : [];
  if (m.length > 1) { app.promo = { moves: m, dropped, turn: app.turn }; return changed(); }
  if (m.length) return commit(m[0], dropped);
  if (app.hint) app.hint = null;
  if (p * g.side > 0 && s !== app.picked) { app.picked = s; app.moves = g.legal().filter(m => S.from(m) === s); sound.lift(); refresh(); if (!app.moves.length) say(W.stuck(Math.abs(p)), g.inCheck() ? W.stuckCheck : W.stuckOther); }
  else { app.picked = -1; app.moves = []; refresh(); }
  stage.marks();
}
export function promote(piece) { const { moves, dropped, turn } = app.promo ?? {}; app.promo = null; changed(); if (moves && turn === app.turn && canPlay()) commit(moves.find(m => S.promo(m) === piece), dropped); }
export function escape() { letGo(); app.promo = null; stage.marks(); if (app.mode === 'play') refresh(); else changed(); }

/* ---------- The computer thinks in a worker, so the sky never stutters ---------- */
let worker; const LIMIT = { gentle: 500, steady: 1200, fierce: 2200 };
function brain() {
  if (worker === undefined) try { worker = new Worker(new URL('../logic/ai.worker.js', import.meta.url), { type: 'module' }); worker.onerror = () => { worker = null; if (app.busy && app.mode === 'play' && !human()) { app.busy = false; think(); } }; } catch { worker = null; }
  return worker;
}
const consider = (id, moves, level, opts) => brain() ? new Promise(r => { worker.onmessage = e => { if (e.data.id === id) r(e.data); }; worker.postMessage({ id, moves, level, opts, fresh: moves.length < 2 }); })
  : after(60).then(() => import('../logic/ai.js')).then(({ default: AI }) => AI.choose(app.game, level, { time: 700, ...opts }));
const played = () => app.game.undo.map(u => u.m);
export async function think() {
  if (app.paused) return; const id = app.pondering = ++app.asked, turn = app.turn; app.busy = true; refresh(); const left = app.limit ? clockOf(app.game.side) : Infinity, pause = after(Math.min(450, left / 40)), found = await consider(id, played(), app.foe, app.limit ? { time: Math.max(50, Math.min(LIMIT[app.foe], left / 30)) } : undefined);
  await pause; if (turn !== app.turn || id !== app.asked) return; const claim = app.game.claim(); if (claim && found.score <= 0) return conclude({ draw: claim }); commit(found.move);  // it takes a draw it has a right to, unless it is winning
}
export async function hint() {
  if (!canPlay() || app.foe === 'online') return; const id = ++app.asked, turn = app.turn; letGo(); app.word = ''; stage.marks(); app.seeking = true; say(W.looking);
  const { move } = await consider(id, played(), 'fierce', { time: 900, noise: .001 }); if (turn !== app.turn || id !== app.asked || !canPlay()) return; app.hint = move; sound.lift(); stage.marks(); refresh();
}

/* ---------- Stopping: time, resigning, and draws ----------
   When the same position has come up three times, or fifty moves have passed without a capture or a pawn move, a player may simply take
   the draw. At any other time they offer one, once for every move of their own; the other side says yes, says no, or plays on. The
   computer agrees when it stands worse, or late in a game that is even. */
export function conclude(how) { // the game stops here for a reason that isn't on the board
  if (app.over || app.mode !== 'play') return; app.held = spent(); app.turn++; app.asked++; letGo(); Object.assign(app, { busy: false, paused: false, promo: null, plea: null, ...how }); save(); stage.board(); next();
}
export const outOfTime = side => conclude({ out: side }), resign = (side = app.foe === 'friend' ? app.game.side : app.side) => conclude({ quit: side });
export function freeze(on) { // stop both clocks and the pieces, or let them go on
  if (on === app.paused || app.over || app.mode !== 'play') return; const thinking = app.pondering === app.asked; app.held = spent(); app.paused = on; app.since = Date.now() - app.held; app.asked++; app.word = '';
  if (thinking) app.busy = false; if (on) { letGo(); app.promo = null; } save(); stage.marks(); refresh(); if (on) sound.bell(330, .1); else if (!app.busy && !human() && app.foe !== 'online') think();
}
export const halt = () => app.foe === 'online' ? ask(app.paused ? 'resume' : 'pause') : freeze(!app.paused);
export const claimable = () => app.mode === 'play' && !app.over && !app.paused && (app.foe !== 'online' || net.seat) ? app.game.claim() : null;
const playedSince = n => { const d = app.game.undo.length - n; return d > 1 || (d === 1 && app.game.side !== app.side); };
export const canOffer = () => app.mode === 'play' && !app.over && !app.paused && app.game.undo.length > 1 && (app.foe === 'friend' ? app.offered !== app.game.undo.length : playedSince(app.offered) && (app.foe === 'online' ? !!net.seat && !asking() && inStep() : canPlay()));
export async function offerDraw() {
  const claim = claimable(), n = app.game.undo.length; if (claim) return conclude({ draw: claim }); if (!canOffer()) return; app.offered = n; if (app.foe === 'online') return ask('draw');
  letGo(); stage.marks(); if (app.foe === 'friend') { sound.bell(494, .1); app.plea = { what: 'draw', here: app.game.side }; return refresh(); }
  const id = ++app.asked, turn = app.turn; app.word = 'computerWeighs'; refresh(); const { score } = await consider(id, played(), 'fierce', { time: 500, noise: .001 }); if (turn !== app.turn || id !== app.asked || !canPlay()) return;
  if (score >= 80 || (score >= -20 && n >= 60)) return conclude({ draw: 'agreed' }); app.word = 'computerRefused'; sound.no(); refresh();
}
export function undo() {
  const g = app.game; if (app.foe === 'online') return ask('back'); if (app.mode !== 'play' || !g.undo.length || app.paused) return; app.turn++; app.asked++; letGo(); Object.assign(app, { face: 'play', ended: false, promo: null, plea: null, over: null, out: 0, quit: 0, draw: '', word: '', offered: -9, busy: false }); view.eclipse = 0;
  const names = [...app.names]; do { g.unmake(); names.pop(); app.used.pop(); } while (app.foe !== 'friend' && g.side !== app.side && g.undo.length); app.names = names; app.since = Date.now(); view.aim = hourAt(g.undo.length); stage.reset(); stage.board(); save(); refresh(); sound.lift(); if (!human()) think();
}

/* ---------- Endings and the time lapse ---------- */
export const verdict = () => { const e = app.end; if (!e) return ['', '']; const text = { mate: () => W.mate(e.moves), stalemate: () => W.stalemate(e.side), material: () => W.material, agreed: () => W.agreed, fifty: () => W.fifty, seventyFive: () => W.seventyFive, repetition: () => W.repetition, five: () => W.five, resign: () => W.resigned(e.quit), clock: () => e.winner ? W.outOfTime(e.late) : W.outOfTimeDraw(e.late) }; return [e.winner ? W.wins(e.winner) : W.draw, text[e.why]()]; };
async function finishGame() {
  const { result, why } = app.over, g = app.game, turn = app.turn, gone = () => turn !== app.turn;
  app.end = { why, winner: !result ? '' : looksOn() || (result !== app.side && app.foe !== 'online') ? result > 0 ? 'white' : 'black' : whoOf(result), moves: Math.ceil(g.undo.length / 2), side: g.side, late: whoOf(app.out), quit: whoOf(app.quit) };
  app.busy = true; if (app.foe !== 'online') store.set('game', null); app.plea = null; app.face = 'over'; say('', ''); await after(500); if (gone()) return; sound.end(); if (why !== 'mate') stage.home(calm ? 0 : 900);
  if (why === 'mate') { stage.eclipse(1, 2600); stage.toKing(g.kingSq(g.side)); await after(calm ? 1 : 3000); if (gone()) return; stage.crumbleKing(g.kingSq(g.side)); sound.sand(); await after(900); } else if (why === 'clock') { stage.shatter(app.out); if (!app.above) sound.shatter(); await after(1900); } else await after(700);
  if (gone()) return; app.ended = true; changed(); if (app.foe === 'online') pull();
}
export function look() { app.ended = false; app.face = 'looking'; stage.board(); refresh(); stage.eclipse(0, 900); stage.home(1400); }
export function showResult() { app.face = 'over'; app.ended = true; refresh(); stage.home(calm ? 0 : 700); }
let stopLapse = () => {}; export const stop = () => app.mode === 'lapse' ? stopLapse() : showResult();
export async function lapse() { // the whole game again, the days flying past
  const moves = played(), { over, mode, game } = app, turn = ++app.turn; Object.assign(app, { ended: false, mode: 'lapse', face: 'lapse', game: new S.Game() }); view.eclipse = 0; stage.reset(); stage.hour(hourAt(0)); stage.board(); stage.lapse(); say('', ''); const step = clamp(24000 / moves.length, 170, 520);
  stopLapse = () => { if (turn !== app.turn) return; app.turn++; Object.assign(app, { mode, over, game, face: 'over', ended: true }); stage.reset(); stage.hour(hourAt(moves.length)); stage.board(); refresh(); stage.home(calm ? 0 : 700); if (app.foe === 'online') pull(); };
  for (const m of moves) { const g = app.game, p = g.board[S.from(m)], prey = preyOf(g, m), label = W.san(g.name(m)); g.make(m); stage.marks(); say(label, W.lapseNote(Math.ceil(g.undo.length / 2), -g.side)); stage.hourTo(hourAt(g.undo.length), step); await Promise.all([show(m, p, prey, step * .8), after(step), seen()]); if (turn !== app.turn) return; stage.trophies(); }
  stopLapse();
}

/* ---------- What the panel says ---------- */
export function status() {
  if (app.mode === 'title') return ['', '']; if (app.said) return app.said; if (app.face === 'looking') return [verdict()[0], friendAhead() ? W.friendReady : app.foe === 'online' ? '' : W.undoLast]; if (app.over) return ['', ''];
  const g = app.game, me = g.side, mine = human(), online = app.foe === 'online', last = app.names.at(-1), two = looksOn(), who = two ? W.toMove(me) : mine ? W.yourMove : online ? W.friendsMove() : W.thinking, claim = claimable();
  const said = online && net.trouble ? W[net.trouble === 'awayTimed' && app.paused ? 'away' : net.trouble] : online && asking() ? W.asked[net.ask.what] : app.word ? W[app.word] : ''; if (app.paused) return [W.paused, said || (online ? W.pausedOnline : W.pausedHere)]; if (said) return [g.inCheck() && mine ? W.youInCheck : who, said];
  if (app.hint) return [W.tryMove(W.san(g.name(app.hint))), W.tryNote(Math.abs(g.board[S.from(app.hint)]), sqName(S.from(app.hint)), sqName(S.to(app.hint)))];
  if (claim) return [g.inCheck() && mine && !two ? W.youInCheck : who, W.canClaim[claim]];
  if (g.inCheck()) return [two ? W.inCheck(me) : mine ? W.youInCheck : who, mine ? W.getOut : two ? '' : W.gaveCheck];
  return [who, last ? W.played(whoOf(-me), W.san(last)) : app.limit ? W.clocksWait : mine ? W.howTo : ''];
}
const WORTH = [0, 1, 3, 3, 5, 9, 0];
export function player(side) { // who sits here, whose turn it is, and what they have taken
  const g = app.game, taken = g.undo.map(u => u.taken).filter(p => p * side < 0).map(Math.abs).sort((a, b) => b - a), lead = side * g.board.reduce((n, p) => n + Math.sign(p) * WORTH[Math.abs(p)], 0);
  return { taken, lead: Math.max(0, lead), turn: g.side === side && !app.over, mine: app.foe === 'online' && net.seat !== 0 && side === app.side, name: nameOf(side) || W.seat(whoOf(side), app.foe), myName };
}
export function controls() { // which buttons show, and which can be pressed
  const { game: g } = app, online = app.foe === 'online', watching = online && !net.seat, playing = app.mode === 'play', on = playing && !app.over, claim = claimable();
  return { watching, claim, undo: playing && !app.paused && (online ? on && !asking() && backTo() >= 0 && inStep() : g.undo.length > 0), hint: canPlay() && !app.seeking, quit: on && g.undo.length > 0, draw: !!claim || canOffer(), halt: on && g.undo.length > 0 && (!online || (!asking() && inStep())) };
}
const friendAhead = () => app.foe === 'online' && !!net.seat && !!net.friend && net.friend.g.round > net.round;
// The second line of the result. Online, a new game can start once both pages show that this one ended the same way.
const sameEnd = f => f.round === net.round && (!!(f.quit || f.flag || f.draw) || (!net.quit && !net.flag && !net.draw && f.moves === net.moves));
export function result() { const f = net.friend?.g, ahead = friendAhead(), ok = app.foe !== 'online' || !net.seat || ahead || (!!f && sameEnd(f)); return { title: verdict()[0], note: [verdict()[1], ahead ? W.friendReady : ok ? '' : W.againSoon].filter(Boolean).join(' '), ok }; }

/* ---------- Worlds and views ---------- */
let fading = 0;
export function changeWorld(key) { if (worldOf(key) !== key || key === app.theme) return; store.set('theme', key); clearTimeout(fading); app.veiled = true; changed(); fading = setTimeout(() => { app.theme = key; stage.theme(); app.veiled = false; if (sound.tune !== tuneNow()) sound.play(tuneNow()); changed(); }, calm ? 0 : 260); }
export function toggleAbove() { app.above = !app.above; store.set('above', app.above); changed(); stage.home(700); }
export function turnBoard() { app.facing = -app.facing; changed(); stage.home(900); }

app.theme = worldOf(store.get('theme'));
