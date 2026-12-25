/* A friend on another computer.
   No server holds the game. Each page shows the whole game (seat, round, every move) to the other through room.js, and
   accepts from the other only what extends its own game by legal moves. Whoever drops out finds the game again on return. */
import S from '../logic/engine.js';
import SundialWords from '../logic/words.js';
import { app, net, view, stage, store, changed, W } from './state.js';
import { hourAt } from './worlds.js';
import { sound } from './sound.js';
import { LIMITS, running, spent } from './clock.js';
import { begin, commit, conclude, freeze, next, outOfTime, refresh, resign, save, title } from './play.js';

const VERSION = 4;                                                            // of the messages. A page that shows another number is told to the player
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const pack = m => ABC[S.from(m)] + ABC[S.to(m)] + ABC[S.promo(m)];
const unpack = (g, t) => { const [a, z, x] = [...t].map(c => ABC.indexOf(c)); return g.legal().find(m => S.from(m) === a && S.to(m) === z && S.promo(m) === x); };
const packTime = ms => { const n = Math.min(262143, Math.round(ms / 100)); return ABC[n >> 12] + ABC[(n >> 6) & 63] + ABC[n & 63]; }, readTimes = text => (text.match(/.{3}/g) ?? []).map(t => [...t].reduce((n, c) => n * 64 + ABC.indexOf(c), 0) * 100);  // tenths of a second
function replay(text) { const g = new S.Game(), out = []; for (const t of text.match(/.{3}/g) ?? []) { const m = g.outcome() ? undefined : unpack(g, t); if (m === undefined) return null; g.make(m); out.push(m); } return out; }
// The game's code goes into the address, so that a reload or a bookmark comes back to it.
const mark = hash => { try { location.hash = hash; } catch { /* the game goes on without it */ } };
export const link = () => location.href.split('#')[0] + '#game-' + net.id;
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const mySide = () => (net.seat || 1) * (net.round % 2 ? -1 : 1);              // sides swap every round
// Names. A player may write one; the other page shows it, by seat, and the sentences use the friend's. One that comes from another page is cut to
// a short line of ordinary signs before it is shown anywhere.
const plain = v => typeof v === 'string' ? [...v.slice(0, 200).normalize('NFC').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim()].slice(0, 16).join('').trim() : '';
export let myName = plain(store.get('name')); export const nameOf = side => app.foe !== 'online' ? '' : net.seat && side === app.side ? myName : net.names[side * (net.round % 2 ? -1 : 1)];
const call = () => { SundialWords.names.friend = net.seat ? net.names[-net.seat] : ''; };
export function rename(v) { const n = plain(v); if (n === myName) return; myName = n; store.set('name', n); if (net.id) publish(); if (app.mode === 'play') refresh(); else changed(); }
const tab = { get() { try { return JSON.parse(sessionStorage.getItem('sundial.net2')); } catch { return null; } }, set(v) { try { sessionStorage.setItem('sundial.net2', JSON.stringify(v)); } catch { /* no storage: the friend's page still has the game */ } } };
export const keepNet = () => { if (!net.id) return; const v = { id: net.id, seat: net.seat, t: net.t, round: net.round, moves: net.moves, clock: net.clock, flag: net.flag, quit: net.quit, draw: net.draw, halt: net.halt, turnAt: net.turnAt, held: net.held, limit: net.limit, back: net.back, ask: net.ask, asks: net.asks, answered: net.answered, names: net.names, at: Date.now() }; tab.set(v); store.set('net2', v); };
export const savedNet = () => { const v = tab.get() ?? store.get('net2'); return v?.id && v.moves && Date.now() - v.at < 3 * 864e5 ? v : null; };
export function saveOnline() { net.moves = app.game.undo.map(u => pack(u.m)).join(''); net.clock = app.limit ? app.used.map(packTime).join('') : ''; net.flag = app.out; net.quit = app.quit; net.draw = app.draw; net.turnAt = app.since; net.held = app.held; keepNet(); publish(); }

// What another page says about itself is checked before anything uses it.
const text = v => typeof v === 'string' && v.length < 3600 && /^(?:[\w-]{3})*$/.test(v), side3 = v => [1, 0, -1].includes(v), count = v => Number.isInteger(v) && v >= 0 && v < 1e6;
const ASKS = ['back', 'draw', 'pause', 'resume'], DRAWS = ['', 'agreed', 'repetition', 'fifty'];
function tidy(g) {
  if (g && typeof g === 'object' && g.id === net.id && Number.isInteger(g.v) && g.v !== VERSION && !net.old) { net.old = true; setTimeout(changed); }  // a friend with the game as it was before, or as it will be
  if (!g || typeof g !== 'object' || g.v !== VERSION || !/^[a-z0-9]{6,12}$/.test(g.id) || !side3(g.seat) || !Number.isFinite(g.t) || !Number.isInteger(g.round) || g.round < 0 || g.round > 999 || !text(g.moves)) return null;
  if (!(g.limit === null || LIMITS.includes(g.limit)) || !text(g.clock) || g.clock.length !== (g.limit ? g.moves.length : 0) || !side3(g.flag) || !side3(g.quit) || !DRAWS.includes(g.draw) || !count(g.halt) || !count(g.back) || !count(g.no) || !(g.ask === null || (Array.isArray(g.ask) && g.ask.length === 3 && count(g.ask[0]) && count(g.ask[1]) && ASKS.includes(g.ask[2]))) || !(g.run >= 0 && g.run < 1e9)) return null;
  const out = { id: g.id, seat: g.seat, t: g.t, round: g.round, moves: g.moves, clock: g.clock, limit: g.limit, flag: g.flag, quit: g.quit, draw: g.draw, halt: g.halt, run: g.run, back: g.back, ask: g.ask, no: g.no, name: plain(g.name) };
  return Object.defineProperty(out, 'at', { value: Date.now() });  // when it came; not listed, so that two copies of the same news still compare as equal
}
/* Clocks online. Each page keeps its own player's time and the friend's page follows it. So what a friend says of a turn's
   length (`run`) counts in full for their own clock, and for mine only as far as I was out of reach myself: `down` is the last
   stretch this page spent unconnected or asleep, `upAt` since when it has been reachable without a break. */
const runOf = f => f.run + (f.limit && f.moves && !f.flag && !f.quit && !f.draw && f.halt % 2 === 0 ? Date.now() - f.at : 0);                       // their count, brought up to now
const outage = run => { const d = net.down, now = Date.now(); return d ? Math.max(0, (net.upAt ? d[1] : now) - Math.max(d[0], now - run)) : 0; };
const turnOf = f => f.moves.length / 3 % 2 ? -1 : 1, owed = f => { const run = runOf(f); return !net.seat || turnOf(f) !== net.seat * (f.round % 2 ? -1 : 1) ? run : Math.min(run, outage(run)); };
const others = () => (net.room?.peers() ?? []).filter(o => o.g.id === net.id);
export const publish = () => net.room?.set(() => ({ v: VERSION, id: net.id, seat: net.seat, t: net.t, round: net.round, moves: net.moves, clock: net.clock, limit: net.limit, flag: net.flag, quit: net.quit, draw: net.draw, halt: net.halt, run: app.foe === 'online' ? spent() : 0, back: net.back, ask: asking() ? [net.ask.k, net.ask.to, net.ask.what] : null, no: net.answered, name: myName }));
async function connect() {
  const id = net.id, turn = ++net.tries; hangUp(); net.since = Date.now(); changed(); setTimeout(() => { if (turn === net.tries) changed(); }, 12000);
  try { const { default: Room } = await import('../logic/room.js'), room = await Room.open(id, { check: tidy, changed: () => { if (turn === net.tries && net.room) settle(); } }); if (turn !== net.tries || net.id !== id) return room.close(); net.room = room; publish(); settle(); }
  catch { if (turn === net.tries) { net.fault = true; changed(); } }
}
function hangUp() { app.plea = null; net.room?.close(); net.room = null; net.fault = net.old = false; }
// What to say when moves can't get through. Short gaps pass without a word.
let fretting = 0;
function fret() {
  const now = () => !net.id || !net.playing ? '' : !net.room?.connected() ? 'lost' : !net.friend ? (app.limit ? 'awayTimed' : 'away') : '', set = () => { fretting = 0; const t = now(); if (t === net.trouble) return; net.trouble = t; if (app.foe === 'online' && app.mode === 'play' && !app.over) refresh(); };
  if (net.trouble || !now()) { clearTimeout(fretting); set(); } else if (!fretting) fretting = setTimeout(set, 2500);
}

export function openTable(id, side = 0, limit = null) {
  const old = [tab.get(), store.get('net2')].find(v => v?.id === id), kept = tab.get()?.id === id; if (app.mode !== 'title') title();
  Object.assign(net, { id, seat: side || old?.seat || 0, t: kept ? old.t : Date.now(), round: old?.round ?? 0, moves: old?.moves ?? '', clock: old?.clock ?? '', flag: old?.flag ?? 0, quit: old?.quit ?? 0, draw: old?.draw ?? '', halt: old?.halt ?? 0, turnAt: old?.turnAt ?? 0, held: old?.held ?? 0, limit: old?.limit ?? limit, back: old?.back ?? 0, ask: old?.ask?.what ? old.ask : null, asks: old?.asks ?? 0, answered: old?.answered ?? 0, names: { 1: plain(old?.names?.[1]), '-1': plain(old?.names?.[-1]) }, friend: null, playing: false, trouble: '', met: -1, step: false, rival: '', upAt: 0, down: [Number.isFinite(old?.at) ? old.at : Date.now(), Date.now()] });
  if (!replay(net.moves) || net.clock.length !== (net.limit ? net.moves.length : 0)) wipe(); mark('game-' + id); keepNet(); sound.start(); refresh(); connect();
}
export const invite = (side, limit) => openTable(newId(), side, limit);
const wipe = () => Object.assign(net, { moves: '', clock: '', flag: 0, quit: 0, draw: '', halt: 0, turnAt: 0, held: 0, back: 0, ask: null });
export function leaveTable() { if (!net.id) return; hangUp(); net.tries++; Object.assign(net, { id: null, seat: 0, moves: '', names: { 1: '', '-1': '' }, friend: null, playing: false, trouble: '' }); call(); mark(''); changed(); }
// What the waiting page says.
export function lobby() {
  const mine = net.seat !== 0; return { title: net.fault ? W.notConnected : mine ? W.inviteTitle : W.finding, note: net.fault ? W.fault : mine ? W.sendLink : W.keepOpen, invite: mine && !net.fault,
    waiting: net.fault ? '' : net.old ? W.oldFriend : net.room?.connected() ? W.waiting : Date.now() - net.since > 11000 ? W.unreachable : W.connecting };
}
// Decide who sits where. Every page runs the same rules on the same facts, so they agree without a referee.
const further = (a, b) => a.round !== b.round ? a.round > b.round : a.back !== b.back ? a.back > b.back : a.moves.length > b.moves.length && a.moves.startsWith(b.moves);
function settle() {
  if (!net.id || !net.room) return; const all = others(), me = net.room.me; let seat = net.seat;
  // Two pages on one seat: the one whose game has gone further keeps it (the same player, carrying on from another device), and otherwise the one
  // that sat down first. The page I am playing against cannot have my seat. The same sitting time is my own page from before a reload.
  if (seat && all.some(o => o.g.seat === seat && !(net.playing && o.peer === net.rival) && (further(o.g, net) || (!further(net, o.g) && o.g.t < net.t)))) seat = 0;
  if (!seat && !net.playing) { const w = all.some(o => o.g.seat === 1), b = all.some(o => o.g.seat === -1); if (w !== b) seat = w ? -1 : 1; else if (!w && all.length && all.every(o => me < o.peer)) seat = 1; }
  const moved = seat !== net.seat; if (moved) { net.seat = seat; net.t = Date.now(); keepNet(); publish(); }
  const seated = all.filter(o => seat ? o.g.seat === -seat : o.g.seat).sort((a, b) => a.g.t - b.g.t || b.order - a.order); net.friend = seated[0] ?? null; if (seat && net.friend) net.rival = net.friend.peer; const were = net.names[1] + '\n' + net.names[-1]; for (const o of seat ? seated.slice(0, 1) : [...seated].reverse()) net.names[o.g.seat] = o.g.name; call(); if (were !== net.names[1] + '\n' + net.names[-1]) { keepNet(); if (net.playing && app.mode === 'play' && !moved) refresh(); } fret();  // after a reload the newer of two copies is the live one
  if (net.friend && (!net.playing || (moved && app.mode === 'play'))) { net.limit ??= net.friend.g.limit ?? 0; catchUp(net.friend.g); return seatDown(); }
  if (net.playing) { pull(); weigh(); } changed();
}
/* Some things take two: taking a move back, a draw, stopping the clocks and letting them go on. One player asks; only the
   other's page can say yes, and the one who asked follows only if that is what they asked for. Every move taken back is counted
   in `back`, every stop and go of the clocks in `halt`, so odd means stopped. A request falls once the other plays on instead. */
export const asking = () => net.ask && !net.ask.off;
export const inStep = () => { const f = net.friend?.g; return !!f && f.round === net.round && f.back === net.back && f.halt === net.halt && f.moves === net.moves; };  // the friend's page shows the game as mine does
export const backTo = () => { const n = app.game.undo.length, to = n - (app.game.side === app.side ? 2 : 1); return to >= 0 ? to : -1; };  // up to my own last move
export function ask(what) { const to = what === 'back' ? backTo() : app.game.undo.length; if (!net.seat || app.mode !== 'play' || app.over || asking() || to < 0 || !inStep()) return; net.ask = { k: net.asks = Math.max(net.asks, net.friend.g.no) + 1, to, what }; app.word = ''; keepNet(); publish(); sound.lift(); refresh(); weigh(); }
const granted = f => net.ask?.what === 'back' && f.back === net.back + 1 && f.moves.length === net.ask.to * 3 && net.moves.startsWith(f.moves);
function rewind(n, run = 0) {
  const g = app.game, names = [...app.names]; app.turn++; app.asked++; Object.assign(app, { busy: false, picked: -1, moves: [], hint: null, promo: null, offered: -9 }); net.ask = null;
  while (g.undo.length > n) { g.unmake(); names.pop(); app.used.pop(); } app.names = names; app.since = Date.now() - run; view.aim = hourAt(n); stage.reset(); stage.board(); save(); sound.lift(); next();
}
const pleaded = () => { // what the friend is asking for, if it is still up to me
  const f = net.friend?.g, n = app.game.undo.length, mine = asking() ? net.ask : null; if (!f?.ask || !net.seat || app.over || app.busy || app.mode !== 'play' || app.foe !== 'online' || f.round !== net.round || f.back !== net.back || f.halt !== net.halt || f.moves !== net.moves || f.ask[0] <= net.answered) return null;
  const [, to, what] = f.ask; if (mine && (mine.what !== what ? net.seat === 1 : what === 'back' && mine.to < to)) return null;       // of two different requests at once the first seat's stands, and of two moves to take back the earlier one
  if (what === 'back') return !app.paused && to >= 0 && n - to === (app.game.side === app.side ? 1 : 2) ? f.ask : null;
  return (what === 'resume') === app.paused && (n === to || (n === to + 1 && app.game.side === app.side)) ? f.ask : null;
};
let rung = 0;
export function weigh() { // is the friend waiting for an answer?
  const q = pleaded(), was = !app.plea; if (q && asking()) { if (q[2] !== 'back' && q[2] === net.ask.what) return grant(q); net.ask = null; keepNet(); publish(); refresh(); }  // both asked for the same: that is a yes
  if (!q) { if (app.plea) { app.plea = null; changed(); } return; } const [k, to, what] = q; app.plea = { what, to }; changed(); if (was && rung !== k) sound.bell(494, .1); rung = k;
}
// The words of a question for the player.
export function pleaText({ what, to, here }) { if (here) return W.drawHere(here); const too = app.names[to + 1]; return what === 'back' ? W.plea(W.san(app.names[to] ?? ''), too && W.san(too)) : W.pleas[what]; }
function grant([k, to, what]) {
  net.answered = k; app.plea = null; if (what === 'back') { net.back++; app.word = 'youAllowed'; rewind(to); } else if (what === 'draw') conclude({ draw: 'agreed' }); else { net.ask = null; turnClocks(net.halt + 1); }
}
const turnClocks = n => { net.halt = n; freeze(n % 2 === 1); }, claimAt = moves => { const g = new S.Game(); for (const m of replay(moves) ?? []) g.make(m); return g.claim(); };
// The friend's page says it is a draw: I offered one, or the position they stopped at gives them the right to it.
const drawStands = f => !net.seat ? f.moves === net.moves : f.draw === 'agreed' ? net.ask?.what === 'draw' && f.no === net.ask.k : net.moves.startsWith(f.moves) && claimAt(f.moves) === f.draw;
const REFUSED = { back: 'friendRefused', draw: 'drawRefused', pause: 'pauseRefused', resume: 'resumeRefused' };
export function answer(yes) {
  if (app.foe === 'friend') { if (yes) return conclude({ draw: 'agreed' }); app.plea = null; app.word = 'drawRefused'; sound.no(); return refresh(); }
  const q = pleaded(); if (q && yes) return grant(q); if (q) { net.answered = q[0]; keepNet(); publish(); } weigh();
}

function catchUp(f) {
  const same = f.round === net.round, on = f.moves.startsWith(net.moves) && f.moves.length > net.moves.length; if (!((f.round > net.round && !net.moves) || (same && (f.back === net.back ? on : f.back > net.back && (!net.moves || !net.seat || granted(f)))))) return;
  if (!replay(f.moves)) return; const me = net.seat * (f.round % 2 ? -1 : 1), held = !!net.seat && !!net.moves && same, live = held && net.playing;   // held: a player who has part of this game already; live: and is at the board now
  if (live && ((f.limit ?? 0) !== (net.limit ?? 0) || (f.back === net.back && (f.moves.length !== net.moves.length + 3 || turnOf(net) === me)))) return;  // at the board, a player takes one move of the friend's at a time
  const run = held ? owed(f) : runOf(f), own = v => live && v === me;                                                                                         // and nothing said in their own name. A page just opened takes the game as it finds it: it may have gone on from another device
  Object.assign(net, { round: f.round, moves: f.moves, clock: held ? net.clock.slice(0, f.clock.length) + f.clock.slice(net.clock.length) : f.clock, limit: held ? net.limit : f.limit ?? 0, flag: own(f.flag) ? net.flag : f.flag, quit: own(f.quit) ? net.quit : f.quit, draw: live ? net.draw : f.draw, halt: live ? net.halt : f.halt, turnAt: Date.now() - run, held: run, back: f.back, ask: null });  // a page new to the game takes the turn's length as it is told
}
function seatDown() { net.playing = true; begin({ foe: 'online', side: mySide(), moves: replay(net.moves) ?? [], limit: net.limit ?? 0, used: readTimes(net.clock), spent: net.halt % 2 ? net.held : net.turnAt ? Date.now() - net.turnAt : 0, out: net.flag, quit: net.quit, draw: net.draw, paused: net.halt % 2 === 1 }); if (!net.seat) app.side = 0; refresh(); sound.bell(587, .12); }
// Take in what the friend has played since we last looked.
export function pull() {
  if (!net.friend || app.foe !== 'online' || app.mode !== 'play') return; const f = net.friend.g, step = inStep(); if (f.round === net.round) net.met = net.round;
  if (app.over) changed(); else if (step !== net.step) refresh();
  if (f.round > net.round) { if (!net.moves || !net.seat) { wipe(); catchUp(f); if (net.round === f.round) seatDown(); } else if (!app.over && app.word !== 'gone') { app.word = 'gone'; refresh(); } return; }
  if (f.round < net.round) return;
  if (app.over) { // I called time on a friend who was out of reach, and their own clock says the move was made in time: theirs is the clock that counts
    if (app.over.why === 'clock' && net.seat && app.out === -app.side && f.back === net.back && !f.flag && !f.quit && !f.draw && f.moves.length === net.moves.length + 3 && f.moves.startsWith(net.moves)) { net.flag = 0; catchUp(f); if (net.moves === f.moves) { seatDown(); app.word = 'inTime'; keepNet(); publish(); refresh(); } }
    return; }
  if (net.seat && f.quit === -app.side) return resign(f.quit);                                // what a friend says of their own side is final, whatever else crossed on the way
  if (net.seat && app.limit && f.flag === -app.side) return outOfTime(f.flag);
  if (f.draw && drawStands(f)) return conclude({ draw: f.draw });
  if (!net.seat && f.back !== net.back) { catchUp(f); return seatDown(); }
  if (f.halt !== net.halt && (!net.seat || (f.halt === net.halt + 1 && net.ask?.what === (app.paused ? 'resume' : 'pause') && f.no === net.ask.k))) { net.ask = null; turnClocks(f.halt); if (app.paused && (!net.seat || app.game.side === -app.side)) app.held = f.run; }
  if (net.ask && f.back === net.back) { if (f.moves.length > net.moves.length) { net.ask = null; app.word = ''; } else if (f.no === net.ask.k) { const { off, what } = net.ask; net.ask = null; if (!off) { app.word = REFUSED[what]; sound.no(); } keepNet(); publish(); refresh(); } }
  else if (granted(f)) { net.back = f.back; app.word = 'friendAllowed'; return rewind(net.ask.to, app.limit ? owed(f) : 0); }
  if (f.back !== net.back) return; if (f.flag && net.moves.startsWith(f.moves) && lostOnTime(f)) return outOfTime(f.flag);
  if (f.quit && !net.seat && net.moves.startsWith(f.moves)) return resign(f.quit);
  if (net.seat && !app.busy && step && f.halt === net.halt && app.game.side === -app.side) { if (app.paused) app.held = f.run; else if (running() && f.run > 0) app.since = Date.now() - runOf(f); }  // their clock, as they count it
  if (app.busy || f.moves.length <= net.moves.length || !f.moves.startsWith(net.moves)) return;
  const rest = f.moves.slice(net.moves.length); if (rest.length > 3) { if (!net.seat) { catchUp(f); seatDown(); } return; }
  if (net.seat && app.game.side === app.side) return; const m = unpack(app.game, rest); if (m !== undefined) commit(m, false, app.limit ? readTimes(f.clock).at(-1) : 0, app.limit ? owed(f) : 0);
}
// A friend may say my time is up. My own clock has to agree: the time I had left when the move they are waiting for began, against how long that move took me, or has taken so far.
function lostOnTime(f) { if (!app.limit) return false; if (!net.seat) return true; const n = f.moves.length / 3; if (f.flag !== app.side || turnOf(f) !== app.side) return false; const before = app.used.slice(0, n).reduce((t, u, i) => t + ((i % 2 ? -1 : 1) === app.side ? u : 0), 0); return (n < app.used.length ? app.used[n] : spent()) > app.limit - before - 1000; }
export function rematch() { net.round++; wipe(); keepNet(); if (net.friend) catchUp(net.friend.g); seatDown(); publish(); }

// A game's code, from a link or by itself.
export const codeIn = v => { const t = v.trim().toLowerCase(); return (/#game-([a-z0-9]{6,12})$/.exec(t) ?? /^([a-z0-9]{6,12})$/.exec(t))?.[1] ?? null; };
export function fromAddress() { const id = /^#game-([a-z0-9]{6,12})$/.exec(location.hash)?.[1]; if (id && id !== net.id) openTable(id); return !!id; }
addEventListener('hashchange', fromAddress);
addEventListener('pagehide', () => { if (app.mode === 'play' && app.foe !== 'online' && !app.over) save(); keepNet(); net.room?.close(); });
addEventListener('pageshow', e => { if (e.persisted && net.id) connect(); });
