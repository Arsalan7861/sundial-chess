/* What is being played, in plain objects that the course of play changes directly. The interface is told with `changed()`
   and reads them again; the scene looks at them when it draws. */
import { useSyncExternalStore } from 'react';
import S from '../logic/engine.js';
import SundialWords from '../logic/words.js';

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
export const sqName = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1);

const signal = () => { let n = 0; const heard = new Set(), hear = f => { heard.add(f); return () => heard.delete(f); }, now = () => n; return { tell() { n++; heard.forEach(f => f()); }, hear, now }; };
const game = signal(), clocks = signal();
export const changed = game.tell, ticked = clocks.tell;
export const useGame = () => useSyncExternalStore(game.hear, game.now);
export const useTick = read => useSyncExternalStore(clocks.hear, read);       // only what is read counts: a clock that still shows the same is not drawn again

export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('sundial.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('sundial.' + k, JSON.stringify(v)); } catch { /* private window: play on without saving */ } },
};

// The words of the player's language.
export let lang = SundialWords.first(), W = SundialWords[lang];
export function speak(l) { lang = l; W = SundialWords[l]; document.documentElement.lang = l; document.title = W.title; }
speak(lang);

const TITLE = 'r2q1rk1/ppp2ppp/2n1bn2/2bpp3/4P3/2PP1N2/PPBN1PPP/R1BQ1RK1 w - - 0 1';
export const titleGame = () => new S.Game(TITLE);

/* mode: title, play or lapse, for the rules of what can be done; face: which of the screens shows (title, play, over, looking, lapse).
   Times are in ms: `limit` for each player, `used` for every move, `since` when the move being thought about began, and `held` how long the
   turn had taken when the clocks stopped. `out` is the side that ran out of time, `quit` the one that resigned, `draw` why it is a draw.
   `turn` goes up whenever what was under way no longer counts, `asked` with every question to the computer player. */
export const app = {
  mode: 'title', face: 'title', game: titleGame(), foe: 'steady', side: 1, facing: 1, above: !!store.get('above'), theme: 'sundial',
  picked: -1, moves: [], busy: false, cursor: 12, names: [], over: null, end: null, ended: false, hint: null, seeking: false, turn: 0, asked: 0, pondering: -1,
  limit: 0, used: [], since: 0, held: 0, paused: false, out: 0, quit: 0, draw: '', word: '', offered: -9,
  said: null, plea: null, promo: null, veiled: false, ink: '#16202c', picture: 'coming',
};
export const view = { hour: 6, aim: 6, eclipse: 0 };

/* An online game. Each page keeps its own copy; see online.js. */
export const net = { room: null, tries: 0, since: 0, fault: false, id: null, seat: 0, t: 0, round: 0, moves: '', clock: '', flag: 0, quit: 0, draw: '', halt: 0, turnAt: 0, held: 0, limit: null, back: 0, ask: null, asks: 0, answered: 0, names: { 1: '', '-1': '' }, friend: null, old: false, playing: false, trouble: '', met: -1, step: false, rival: '', beat: Date.now(), upAt: 0, down: null };

/* What the game asks of the scene. The scene puts its own functions here when it is there. Until then, or while a lost picture is
   being made again, nothing happens and the game goes on. */
const NONE = { board() {}, marks() {}, move() {}, trophies() {}, reset() {}, hour() {}, hourTo() {}, eclipse() {}, home() {}, toKing() {}, lapse() {}, crumbleKing() {}, shatter() {}, theme() {}, title() {}, cursor() {}, wake() {} };
export const stage = { ...NONE };
export const setStage = impl => Object.assign(stage, NONE, impl);

export const after = ms => new Promise(done => setTimeout(done, ms));
export const seen = () => document.visibilityState !== 'hidden' ? null : new Promise(done => { const f = () => { if (document.visibilityState !== 'hidden') { document.removeEventListener('visibilitychange', f); done(); } }; document.addEventListener('visibilitychange', f); });
export const focusBoard = () => document.getElementById('view')?.focus({ preventScroll: true });
