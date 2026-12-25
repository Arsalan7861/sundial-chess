/* The clocks. They start after White's first move. */
import { app, net, clamp, ticked } from './state.js';
import { sound } from './sound.js';

export const LIMITS = [0, 3, 5, 10];                                          // minutes for each player; 0 is no limit
export const running = () => app.limit > 0 && app.mode === 'play' && !app.over && !app.paused && app.game.undo.length > 0;
export const spent = () => app.paused || app.over ? app.held : running() ? Math.max(0, Date.now() - app.since) : 0;
export const clockOf = side => app.out === side ? 0 : app.limit - app.used.reduce((n, t, i) => n + ((i % 2 ? -1 : 1) === side ? t : 0), 0) - (app.game.side === side ? spent() : 0);
export const readClock = ms => { const t = Math.max(0, ms); if (t < 20000) return (Math.ceil(t / 100) / 10).toFixed(1); const n = Math.ceil(t / 1000); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
export const leftOf = side => clamp(clockOf(side) / app.limit);

// The beat goes only while something depends on it: a game with clocks, or a table online, which has to know how long this page was asleep.
let timer = 0, last = 0;
export function keepTime({ human, outOfTime }) {
  const wanted = !!net.id || (app.limit > 0 && app.mode === 'play'); if (!wanted) { clearInterval(timer); timer = 0; return; } if (timer) return; net.beat = Date.now();
  timer = setInterval(() => { // online, each page keeps its own player's time; the other steps in only when that page has gone quiet
    const now = Date.now(), up = !!net.room?.connected() && now - net.beat < 2000;                                // a page that slept was out of reach as well
    if (net.id) { if (up) net.upAt ||= now; else { net.down = [net.upAt || !net.down ? net.beat : net.down[0], now]; net.upAt = 0; } } net.beat = now;
    if (!app.limit || app.mode !== 'play') return; const online = app.foe === 'online';
    if (online && net.seat && net.met !== net.round && app.game.side === -app.side && running()) app.since = now;  // a friend who has not reached this round yet has all their time
    ticked(); if (!running()) return; const s = app.game.side, left = clockOf(s), sec = Math.ceil(left / 1000); if (human() && left > 0 && left <= 10000 && sec !== last) sound.tick(); last = sec;
    if (left <= 0 && (!online || (net.seat && (s === app.side || (left < -5000 && net.upAt && now - net.upAt > 5000))))) outOfTime(s);
  }, 100);
}
