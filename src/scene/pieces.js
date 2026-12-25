/* The pieces that stand on the board: where each is, how it moves, and what the pointer finds. The drawing is in Pieces.jsx. */
import * as THREE from 'three';
import S from '../logic/engine.js';
import { app, calm, clamp, lerp, view } from '../game/state.js';
import { due, DYE, easeOut, even, PI, run, shadowAngle, stir, TOP, tween, U, wake, at } from './core.js';
import { FIT, TALL, keyOf, outlineOf, shapeOf } from './shapes.js';

export const pieces = new Map();                                               // square to piece
export const trophies = [];                                                   // taken pieces stand beside the player who took them
export const hands = { hover: -1, grab: null };                                // the square under the pointer, and the piece being dragged
export const marks = { on: new Uint8Array(64), recent: new Float32Array(64), aimed: new Set(), dots: [], changed: true };
export const shown = { changed: true };
export const touch = () => { shown.changed = true; due.shadows = due.mirror = true; };

const probe = new THREE.MeshBasicMaterial();
function make(p, x, y, z, turn, size = 1) {
  const [w, h] = FIT[Math.abs(p)], body = new THREE.Mesh(outlineOf(keyOf(p)), probe); body.position.set(x, y, z); body.rotation.y = turn; body.scale.set(w, h, w).multiplyScalar(size); body.matrixAutoUpdate = false;
  return { p, key: keyOf(p), side: p > 0 ? 0 : 1, body, pick: 0, aim: 0, busy: false, held: false, hidden: false };
}
function place(p, s) { const { x, z } = at(s), t = Math.abs(p), side = Math.sign(p), q = make(p, x, TOP, z, side * PI / 2 - (t === 6 ? side * PI / 2 : 0) + (t === 2 ? -.3 : 0)); q.s = s; q.body.userData.piece = q; pieces.set(s, q); return q; }

export function setTrophies() {
  trophies.length = 0; const n = { 1: 0, [-1]: 0 };
  for (const p of app.game.undo.map(u => u.taken).filter(Boolean).sort((a, b) => Math.abs(b) - Math.abs(a))) { const by = -Math.sign(p), i = n[by]++, row = i > 8 ? 1 : 0, k = row ? i - 9 : i; trophies.push(make(p, (k - (row ? 3 : 4)) * .43, -.03, by * (4.98 + row * .42), -by * PI / 2, .4)); }
  touch(); wake();
}
export const leaving = new Set();                                             // taken, but the other piece has not arrived yet
let landing = null;                                                            // puts whatever is still on its way where it is going
let life = 0;                                                                  // goes up when the board is set anew, so that moves still under way stop
export function setBoard() { life++; hands.grab = null; pieces.clear(); leaving.clear(); landing = null; app.game.board.forEach((p, s) => { if (p) place(p, s); }); setTrophies(); mark(); }

export function mark() { // which squares are lit, and where the piece in hand may go
  const g = app.game, last = g.undo.at(-1), { on, recent, aimed, dots } = marks, goals = app.picked >= 0 ? [...new Set(app.moves.map(m => S.to(m)))] : []; on.fill(0); recent.fill(0); aimed.clear(); dots.length = 0;
  if (last && app.mode !== 'title') recent[S.from(last.m)] = recent[S.to(last.m)] = 1;
  if (!app.over && g.inCheck()) on[g.kingSq(g.side)] = 5;
  if (app.hint) on[S.from(app.hint)] = on[S.to(app.hint)] = 4;
  if (app.picked >= 0) on[app.picked] = 4;
  for (const s of goals) { const prey = g.board[s] ? s : app.moves.some(m => S.to(m) === s && S.flag(m) === S.EP) ? s - g.side * 8 : -1; if (prey >= 0) { aimed.add(prey); on[prey] = 2; } if (!g.board[s]) dots.push(s); }
  marks.changed = true; stir();
}

/* ---------- Sand: what a captured piece becomes ---------- */
const N = calm ? 500 : 2600;
export const sands = Array.from({ length: 8 }, () => ({ pos: new Float32Array(N * 3), rnd: new Float32Array(N * 4), matrix: new THREE.Matrix4(), wind: new THREE.Vector3(), color: new THREE.Color(), version: 0, live: false, t: 0, tall: 1, lit: 1 }));  // clouds of sand, used again and again
export function crumble(shape, matrix, wind, tall, color, lit = 1 - .55 * U.night.value) {
  const c = sands.find(c => !c.live) ?? sands.reduce((a, b) => b.t > a.t ? b : a);
  const src = shape.attributes.position, idx = shape.index, n = (idx ?? src).count / 3, corner = i => idx ? idx.getX(i) : i, { pos, rnd } = c;
  for (let i = 0; i < N; i++) { const t = Math.floor(Math.random() * n) * 3, a = corner(t), b = corner(t + 1), d = corner(t + 2); let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v; pos[i * 3] = src.getX(a) * w + src.getX(b) * u + src.getX(d) * v; pos[i * 3 + 1] = src.getY(a) * w + src.getY(b) * u + src.getY(d) * v; pos[i * 3 + 2] = src.getZ(a) * w + src.getZ(b) * u + src.getZ(d) * v; }
  for (let i = 0; i < rnd.length; i++) rnd[i] = Math.random();
  c.matrix.copy(matrix); c.wind.copy(wind); c.color.copy(color); Object.assign(c, { tall, lit, t: 0, live: true }); c.version++; const mine = c.version;
  return tween(1500, k => { if (c.version === mine) c.t = k; }, even).then(() => { if (c.version === mine) c.live = false; });
}
function blow(q) { const a = shadowAngle(view.hour), t = Math.abs(q.p); q.body.updateMatrix(); return crumble(shapeOf(q.key), q.body.matrix, new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)), TALL[t] / FIT[t][1], DYE.coat[q.side].clone().lerp(DYE.dust, q.side ? .3 : .25)); }
export function crumbleKing(s) { const king = pieces.get(s); if (!king) return; king.hidden = true; touch(); blow(king); }

/* ---------- Moving ---------- */
export function movePiece(m, piece, takenSq, ms, dropped) {
  landing?.(); const mine = life, a = S.from(m), z = S.to(m), q = pieces.get(a); if (!q) return setBoard(); const jobs = [], here = () => mine === life; stir();
  const job = (wait, f) => { let done = false; const go = () => { if (done || !here()) return; done = true; f(); touch(); }; jobs.push(go); return wait.then(go); };
  const slide = (q, to, ms, hop) => { const { x, y, z } = q.body.position, end = at(to), trip = q.trip = (q.trip ?? 0) + 1; q.busy = true; q.held = false;
    return job(tween(ms, (k, raw) => { if (!here() || !q.busy || q.trip !== trip) return; q.body.position.set(lerp(x, end.x, k), lerp(y, TOP, k) + Math.sin(raw * PI) * hop, lerp(z, end.z, k)); touch(); }), () => { q.body.position.set(end.x, TOP, end.z); q.busy = false; }); };
  pieces.delete(a); const all = [];
  if (takenSq >= 0) { const v = pieces.get(takenSq); pieces.delete(takenSq); if (v) { leaving.add(v); all.push(job(tween(ms * .6, () => {}), () => { leaving.delete(v); blow(v); })); } }
  pieces.set(z, q); q.s = z; const moved = slide(q, z, ms, dropped ? 0 : Math.abs(piece) === S.N ? 1.15 : .22); all.push(S.promo(m) ? job(moved, () => { if (pieces.get(z) === q) place(S.promo(m) * Math.sign(piece), z); }) : moved);
  if (S.flag(m) === S.CASTLE) { const k = z > a, rf = k ? z + 1 : z - 2, rt = k ? z - 1 : z + 1, r = pieces.get(rf); if (r) { pieces.delete(rf); pieces.set(rt, r); r.s = rt; all.push(slide(r, rt, Math.max(ms, 320), .9)); } }
  const land = landing = () => { landing = null; jobs.forEach(f => f()); }; Promise.all(all).then(() => { if (landing === land) landing = null; });
}
export function putBack(q) { const { x, y, z } = q.body.position, end = at(q.s), trip = q.trip = (q.trip ?? 0) + 1; q.busy = true; tween(180, k => { if (q.trip !== trip) return; q.body.position.set(lerp(x, end.x, k), lerp(y, TOP, k), lerp(z, end.z, k)); touch(); }, easeOut).then(() => { if (q.trip === trip) q.busy = false; touch(); wake(); }); }

// Once a frame: how brightly each piece shines, and a chosen one is lifted a little. Tells whether anything still moves.
export function stepPieces() {
  const k = Math.min(1, (calm ? 1 : 1 - Math.exp(-run.dt * 7)) * 2), { hover, grab } = hands; let moving = false; const near = (a, b) => { const v = a + (b - a) * k; return Math.abs(b - v) < .004 ? b : v; };
  for (const [s, q] of pieces) { const up = s === app.picked, lit = up || (app.hint && s === S.from(app.hint)) ? 1 : s === hover && q.p * app.game.side > 0 ? .55 : 0, aim = marks.aimed.has(s) ? s === hover ? 1.6 : 1 : 0;
    if (q.pick !== lit || q.aim !== aim) { q.pick = near(q.pick, lit); q.aim = near(q.aim, aim); shown.changed = true; moving ||= q.pick !== lit || q.aim !== aim; }
    if (q.held && !app.promo) { q.held = q.busy = false; const p = at(s); q.body.position.set(p.x, TOP, p.z); touch(); }
    const y = TOP + (up ? .14 : 0), pos = q.body.position; if (!q.busy && !(grab?.moved && grab.q === q) && pos.y !== y) { pos.y = Math.abs(y - pos.y) < .002 ? y : pos.y + (y - pos.y) * k; moving ||= pos.y !== y; touch(); } }
  return moving;
}

/* ---------- Pointing: what you see under the pointer is what you get ---------- */
const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP), ptr = new THREE.Vector2(), spot = new THREE.Vector3(), cast = []; export const hit = new THREE.Vector3();
export const tileAt = v => { const f = Math.floor(v.x + 4), q = Math.floor(4 - v.z); return f >= 0 && f < 8 && q >= 0 && q < 8 ? q * 8 + f : -1; };
export function aimAt(e, camera, canvas) { const b = canvas.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ptr, camera); return [e.clientX - b.left, e.clientY - b.top]; }
export const floorHit = () => ray.ray.intersectPlane(floor, hit);
export function squareAt(e, camera, canvas, canPlay) {
  const [x, y] = aimAt(e, camera, canvas), g = app.game, tile = floorHit() ? tileAt(hit) : -1, w = canvas.clientWidth, h = canvas.clientHeight, toScreen = v => { v.project(camera); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; };
  cast.length = 0; for (const q of pieces.values()) if (q !== hands.grab?.q && !q.hidden) { q.body.updateMatrix(); q.body.matrixWorld.copy(q.body.matrix); cast.push(q.body); }
  const seen = ray.intersectObjects(cast, false)[0]?.object.userData.piece.s ?? -1, goal = s => s >= 0 && app.picked >= 0 && app.moves.some(m => S.to(m) === s), mine = s => s >= 0 && g.board[s] * g.side > 0;
  if (app.picked >= 0) { // the dots lie on top of everything, so they win inside their own circle
    const c = at(app.picked), [cx] = toScreen(spot.copy(c).setX(c.x + .5)), [dx] = toScreen(spot.copy(c).setX(c.x - .5)), one = Math.abs(cx - dx); let best = -1, near = one * (mine(seen) && seen !== app.picked ? .26 : .48);
    for (const m of app.moves) { const s = S.to(m); if (g.board[s]) continue; const [px, py] = toScreen(spot.copy(at(s)).setY(TOP)), d = Math.hypot(px - x, py - y); if (d < near) { near = d; best = s; } } if (best >= 0) return best;
  }
  if (goal(seen)) return seen; if (mine(seen)) return seen; if (goal(tile)) return tile; if (seen >= 0) return seen;
  if (canPlay) { // a near miss still counts: the closest of your own pieces within a fingertip
    let best = -1, near = e.pointerType === 'touch' ? 26 : 12; for (const [s, q] of pieces) { if (!mine(s)) continue; const p = q.body.position, r = .2 * h / (camera.position.distanceTo(p) * .61), [ax, ay] = toScreen(spot.copy(p)), [bx, by] = toScreen(spot.copy(p).setY(TOP + TALL[Math.abs(q.p)])); const vx = bx - ax, vy = by - ay, k = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy + .01)), d = Math.hypot(ax + vx * k - x, ay + vy * k - y) - r; if (d < near) { near = d; best = s; } } if (best >= 0) return best;
  }
  return tile;
}
