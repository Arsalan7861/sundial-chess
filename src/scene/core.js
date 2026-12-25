/* What every part of the scene shares: the values the shaders read, the list of things in motion, and what has to be made again
   before the next picture. A picture is only drawn when something asks for one: `wake()` from outside a frame, `keep()` from inside one. */
import * as THREE from 'three';
import { calm, clamp, view } from '../game/state.js';
import { WORLDS, nightAt } from '../game/worlds.js';

export const PI = Math.PI, H = PI / 12;
export const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, easeOut = t => 1 - (1 - t) ** 3, even = t => t;
export const TOP = .07;                                                       // the height of the board
export const at = s => new THREE.Vector3((s & 7) - 3.5, 0, 3.5 - (s >> 3));
export const shadowAngle = t => (t - 6) * H;                                  // clockwise from west
export const stretchAt = t => 1 + .4 * Math.sin((t - 12) * H) ** 2;           // shadow length for a piece one unit tall
export const dirOf = t => { const a = (t - 6) * H; return [-Math.cos(a), -Math.sin(a)]; };  // hour to a direction on the dial (x, z)
const color = () => ({ value: new THREE.Color() }), number = n => ({ value: n });

export const U = { noiseMap: { value: null }, zenith: color(), mid: color(), low: color(), glow: color(), sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, 1, 0) }, night: number(0), time: number(0), eclipse: number(0), stars: number(1), sunOn: number(1), starry: number(1), aurora: number(0), mark: color(), sand: number(0) };
// Colours that both the pieces and other things wear.
export const DYE = { coat: [new THREE.Color(), new THREE.Color()], lamp: [new THREE.Color(), new THREE.Color()], trim: new THREE.Color(), dust: new THREE.Color() };

/* ---------- Frames ---------- */
export const run = { invalidate() {}, now: performance.now(), dt: 0, raw: 0, more: false, half: false, flow: calm ? 0 : 1, quietAt: 0, frames: 0, width: 1, height: 1, px: 1 };
export const wake = () => run.invalidate(), keep = () => { run.more = true; };
// The wind blows and waves run as long as somebody is there: a world that stops while a player thinks looks as if the game had hung.
// Three minutes after the last move or touch every second picture is left out, and when nobody has come back for AWAY more, the world rests.
export const AWAY = 9e5, stir = (ms = 18e4) => { run.quietAt = Math.max(run.quietAt, performance.now() + ms); wake(); };
export const due = { sky: true, sun: false, shadows: true, mirror: true };                // what the next picture has to make anew

const tweens = new Set();
export function tween(ms, f, e = ease) { const t = { start: performance.now(), ms: Math.max(1, calm ? 1 : ms), f, e }; tweens.add(t); wake(); return new Promise(done => { t.done = done; }); }
export const clearTweens = () => tweens.clear();
export function stepTweens() { for (const t of [...tweens]) { const k = clamp((run.now - t.start) / t.ms); t.f(t.e(k), k); if (k >= 1) { tweens.delete(t); t.done(); } } if (tweens.size) keep(); return tweens.size; }

/* ---------- The world that shows: its colours as numbers ---------- */
const shade = (hex, tint) => tint ? new THREE.Color(hex).lerp(new THREE.Color(tint[0]), tint[1]) : new THREE.Color(hex), made = {};
const skyOf = key => made[key] ??= WORLDS[key].sky.map(([h, ...r]) => ({ h, c: r.slice(0, 4).map((x, i) => shade(x, WORLDS[key].tint?.[i])), light: r[4], fill: r[5] }));
export const sky = { c: [0, 1, 2, 3].map(() => new THREE.Color()), light: 0, fill: 0, night: 0 };
export function readSky(key, t = view.hour) {
  const h = ((t % 24) + 24) % 24, SKY = skyOf(key); let i = 0; while (SKY[i + 1].h < h) i++; const a = SKY[i], b = SKY[i + 1], f = (h - a.h) / (b.h - a.h);
  a.c.forEach((c, k) => sky.c[k].lerpColors(c, b.c[k], f)); sky.light = a.light + (b.light - a.light) * f; sky.fill = a.fill + (b.fill - a.fill) * f; sky.night = nightAt(key, t); return sky;
}
