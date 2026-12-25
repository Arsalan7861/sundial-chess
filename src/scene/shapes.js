/* The shapes of the pieces: little towers whose windows light at dusk. Each is made once and drawn many times. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI } from './core.js';

const lerp = (a, b, t) => a + (b - a) * t;
export const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
export const FIT = [0, [1, 1], [.98, .9], [.98, .84], [1, .92], [.94, .77], [.94, .77]];   // width and height, kept low so nobody hides the pawn in front
export const TALL = [0, .95, 1.42, 1.62, 1.32, 2.1, 2.36].map((h, t) => t ? h * FIT[t][1] : 0);
// window rows: first height, last height, how many around, how many rows
export const WINDOWS = { 1: [.3, .42, 6, 1], 2: [0, 0, 0, 0], 3: [.36, .84, 6, 3], 4: [.34, .8, 8, 2], 5: [.38, 1.2, 7, 4], 6: [.38, 1.26, 8, 4] };

const foot = r => [[0, 0], [r, 0], [r, .06], [r * .97, .09], [r * .84, .11], [r * .84, .16], [r * .8, .19], [r * .7, .21]];
const curve = (a, b, bend, n = 12) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n; return [lerp(a[0], b[0], 1 - (1 - t) ** bend), lerp(a[1], b[1], t)]; });
const ball = (r, y, n = 12, from = -1) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(Math.asin(from), PI / 2, i / n); return [Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r]; });
const collar = (r, y, t = .05) => [[r * .55, y], [r, y + t * .35], [r, y + t * .75], [r * .55, y + t * 1.3]];
const move = (g, x, y, z) => g.translate(x, y, z), around = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// The outline that is turned on the lathe, and how many sides it gets.
const OUTLINE = {
  1: [[...foot(.31), ...curve([.21, .21], [.1, .55], 2.2), ...collar(.19, .55), [.09, .625], ...ball(.175, .775, 14, -.86)], 40],
  2: [[...foot(.35), [.27, .21], [0, .21]], 48],
  3: [[...foot(.33), ...curve([.23, .21], [.1, .94], 2.4), ...collar(.2, .94), ...collar(.15, 1.02, .04), [.1, 1.08], [.165, 1.16], [.192, 1.24], [.18, 1.32], [.13, 1.42], [.07, 1.5], [.035, 1.53]], 44],
  4: [[...foot(.36), ...curve([.27, .21], [.2, .86], 1.7), ...collar(.3, .86, .06), [.27, .95], [.29, 1.0], [.29, 1.14], [.2, 1.14], [.2, 1.04], [0, 1.04]], 48],
  5: [[...foot(.38), ...curve([.28, .21], [.115, 1.32], 2.6), ...collar(.24, 1.32, .06), ...collar(.18, 1.42, .045), [.12, 1.5], [.15, 1.62], [.21, 1.76], [.27, 1.86], [.25, 1.9], [.2, 1.86], [.17, 1.88], [.13, 1.96], [.06, 2.0], [0, 2.01]], 52],
  6: [[...foot(.4), ...curve([.3, .21], [.135, 1.38], 2.6), ...collar(.26, 1.38, .065), ...collar(.2, 1.48, .045), [.14, 1.56], [.17, 1.68], [.235, 1.86], [.25, 1.92], [.22, 1.95], [.17, 1.97], [.1, 2.02], [.05, 2.05], [.03, 2.08]], 52],
};
function knightHead(fine) {
  const s = new THREE.Shape(); s.moveTo(-.25, .2); s.lineTo(.25, .2);
  s.bezierCurveTo(.27, .4, .1, .5, .09, .66); s.bezierCurveTo(.12, .75, .2, .74, .27, .68); s.bezierCurveTo(.33, .62, .42, .66, .435, .74); s.bezierCurveTo(.45, .84, .36, .92, .29, 1.02);
  s.bezierCurveTo(.24, 1.12, .19, 1.18, .13, 1.22); s.lineTo(.1, 1.4); s.lineTo(-.02, 1.25); s.bezierCurveTo(-.22, 1.18, -.34, .95, -.33, .68); s.bezierCurveTo(-.32, .5, -.22, .4, -.25, .2);
  const g = new THREE.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelThickness: .07, bevelSize: .035, bevelSegments: fine ? 5 : 1, curveSegments: fine ? 14 : 3 }); g.translate(0, 0, -.08);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); let k = lerp(1.45, .82, THREE.MathUtils.smoothstep(y, .2, .85)); if (x > .22 && y > .55) k *= .78; if (y > 1.24) k *= .55; p.setZ(i, p.getZ(i) * k); }
  return g;
}
const moon = () => { const s = new THREE.Shape(); s.absarc(0, 0, .15, -PI * .28, PI * 1.28, true); s.absarc(0, .062, .113, PI * 1.2, -PI * .2, false); return new THREE.ExtrudeGeometry(s, { depth: .04, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -.02); };
// What is added to the turned body: shape, 1 for gold, and how sharp an edge has to be to stay an edge.
const EXTRAS = {
  2: () => [[knightHead(true), 0, .55], ...[1, -1].map(z => [move(new THREE.SphereGeometry(.032, 10, 8), .17, 1.0, z * .118), 1])],
  3: () => [[move(new THREE.SphereGeometry(.05, 14, 10), 0, 1.57, 0), 1]],
  4: () => around(6, i => [new THREE.BoxGeometry(.1, .18, .17).translate(.243, 1.22, 0).rotateY(i * PI / 3), 0]),
  5: () => [...around(9, i => [new THREE.SphereGeometry(.042, 10, 8).translate(.255, 1.92, 0).rotateY(i * PI * 2 / 9), 1]), [move(new THREE.SphereGeometry(.062, 14, 10), 0, 2.05, 0), 1]],
  6: () => [[move(new THREE.CylinderGeometry(.085, .085, .05, 24).rotateX(PI / 2), 0, 2.21, 0), 1], ...around(8, i => [move(new THREE.ConeGeometry(.024, .075, 4).translate(0, .13, 0).rotateZ(i * PI / 4), 0, 2.21, 0), 1])],  // the sun
  [-6]: () => [[move(moon(), 0, 2.24, 0), 1]],                                 // the moon
};
const bare = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k); return n; };
function finish(parts) { return mergeVertices(mergeGeometries(parts.map(([g, trim, crease = .7]) => { const n = toCreasedNormals(bare(g), crease); n.setAttribute('trim', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count).fill(trim), 1)); return n; }))); }

export const KEYS = [1, 2, 3, 4, 5, 6, -6], keyOf = p => p === -6 ? -6 : Math.abs(p);   // the two kings differ
const fine = {}, plain = {};
export const shapeOf = key => fine[key] ??= finish([[lathe(...OUTLINE[Math.abs(key)]), 0], ...(EXTRAS[key]?.() ?? [])]);
// A rough copy with a tenth of the corners, never drawn, to find out which piece is under the pointer.
export const outlineOf = key => plain[key] ??= (() => { const t = Math.abs(key), body = bare(lathe(OUTLINE[t][0], 10)), g = t === 2 ? mergeGeometries([body, bare(knightHead(false))]) : t === 6 ? mergeGeometries([body, bare(new THREE.BoxGeometry(.24, .3, .05).translate(0, 2.2, 0))]) : body; g.computeBoundingSphere(); return g; })();
