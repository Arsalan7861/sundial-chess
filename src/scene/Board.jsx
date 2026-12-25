import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { app, calm, view } from '../game/state.js';
import { at, dirOf, due, keep, PI, run, TOP, U, wake } from './core.js';
import { lathe } from './shapes.js';
import { stoneGrain, tilePaint } from './shaders.js';
import { hands, marks } from './pieces.js';

const DRY = 2;                                                                // the layer of things the water never shows, since the stone hides them from it
const CELL = 160, ACROSS = 8, DOWN = 5, SIGNS = [...Array(24).keys(), ...'abcdefgh', ...'12345678'].map(String);
/* Numbers of the hours, letters of the files and numbers of the ranks: one small sheet of signs, and a square of it for each place. */
function useSigns() {
  const map = useMemo(() => {
    const c = document.createElement('canvas'), t = new THREE.CanvasTexture(c); t.anisotropy = 8;
    t.draw = () => { c.width = ACROSS * CELL; c.height = DOWN * CELL; const x = c.getContext('2d'); x.font = '112px Marcellus, Palatino, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; SIGNS.forEach((s, i) => x.fillText(s, (i % ACROSS + .5) * CELL, (Math.floor(i / ACROSS) + .5) * CELL + 4)); t.needsUpdate = true; wake(); };
    t.draw(); return t;
  }, []);
  useEffect(() => { let on = true; document.fonts?.load('112px Marcellus').then(() => { if (on) map.draw(); }).catch(() => {}); return () => { on = false; map.dispose(); }; }, [map]);
  return map;
}
function signs(list, em) { // each: sign, x, z, and the way it is turned
  const pos = [], uv = [], idx = [], r = em * CELL / 112 / 2;
  list.forEach(([sign, x, z, turn], n) => { const i = SIGNS.indexOf(sign), u = i % ACROSS, v = Math.floor(i / ACROSS), c = Math.cos(turn), s = Math.sin(turn); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + (a * c - b * s) * r, 0, z + (a * s + b * c) * r); uv.push((u + (a + 1) / 2) / ACROSS, 1 - (v + (b + 1) / 2) / DOWN); } idx.push(n * 4, n * 4 + 2, n * 4 + 1, n * 4, n * 4 + 3, n * 4 + 2); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); return g;
}
const HOURS = Array.from({ length: 24 }, (_, h) => { const [x, z] = dirOf(h); return [String(h), x * 6.6, z * 6.6, Math.atan2(z, x) + PI / 2]; });
const FILES = Array.from({ length: 8 }, (_, i) => [['abcdefgh'[i], i - 3.5, 4.47, 0], ['abcdefgh'[i], i - 3.5, -4.47, PI], [String(i + 1), -4.45, 3.5 - i, 0], [String(i + 1), 4.45, 3.5 - i, PI]]).flat();
// The circles and strokes of the dial, as thin flat shapes, so that they are sharp from any distance.
function strokes() {
  const up = g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }, ring = r => up(new THREE.RingGeometry(r - .0176, r + .0176, 160, 1).rotateX(-PI / 2));
  const line = (t, a, b, w) => { const [x, z] = dirOf(t); return up(new THREE.PlaneGeometry(b - a, w).rotateX(-PI / 2).rotateY(-Math.atan2(z, x)).translate(x * (a + b) / 2, 0, z * (a + b) / 2)); };
  return mergeGeometries([ring(5.93), ring(7.08), ...Array.from({ length: 96 }, (_, q) => line(q / 4, 5.93, q % 4 ? 6.05 : 6.17, q % 4 ? .021 : .042)), ...Array.from({ length: 8 }, (_, s) => line(4.5 + s * 3, 5.93, 7.08, .042))]);
}
const above = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n });

export function Dial({ look }) { // the plinth, the ring of hours and the hand
  const stone = useRef(null), hand = useRef(null), map = useSigns(), grain = useMemo(() => stoneGrain(U.noiseMap), []);
  const shape = useMemo(() => ({ plinth: toCreasedNormals(lathe([[0, -1.4], [8.9, -1.4], [8.9, -.86], [8.84, -.8], [8.1, -.8], [8.1, -.52], [8.04, -.46], [7.35, -.46], [7.35, -.1], [7.28, -.03], [0, -.03]], 128), .5), ring: new THREE.RingGeometry(5.86, 7.2, 128, 1).rotateX(-PI / 2), strokes: strokes(), hours: signs(HOURS, .52), files: signs(FILES, .34), hand: new THREE.ConeGeometry(.17, .42, 3).rotateX(PI / 2) }), []);
  useFrame(() => { if (!due.sky) return; const [x, z] = dirOf(view.hour); hand.current.position.set(x * 7.02, .05, z * 7.02); hand.current.rotation.y = Math.atan2(-x, -z); }, 3);
  return <>
    <mesh geometry={shape.plinth} castShadow receiveShadow><meshStandardMaterial ref={stone} color={look.stone} roughness={.82} onBeforeCompile={grain} customProgramCacheKey={() => 'stone'} /></mesh>
    <mesh geometry={shape.ring} position-y={.004} receiveShadow layers-mask={DRY}><meshStandardMaterial color={look.ring[0]} roughness={.42} metalness={.35} /></mesh>
    <mesh geometry={shape.strokes} position-y={.006} receiveShadow layers-mask={DRY}><meshStandardMaterial color={look.ring[1]} roughness={.42} metalness={.35} {...above(2)} /></mesh>
    <mesh geometry={shape.hours} position-y={.006} receiveShadow layers-mask={DRY}><meshStandardMaterial map={map} color={look.ring[1]} roughness={.42} metalness={.35} transparent depthWrite={false} {...above(2)} /></mesh>
    <mesh geometry={shape.files} position-y={-.02} receiveShadow layers-mask={DRY}><meshStandardMaterial map={map} color={look.ink} roughness={.9} transparent depthWrite={false} {...above(2)} /></mesh>
    <mesh ref={hand} geometry={shape.hand} layers-mask={DRY}><meshStandardMaterial color={look.hand} emissive={look.hand} emissiveIntensity={.7} metalness={.6} roughness={.3} /></mesh>
  </>;
}

const flat = r => new THREE.CircleGeometry(r, 28).rotateX(-PI / 2), spot = new THREE.Matrix4();
export function Squares({ look }) { // the 64 squares, the rim, the dots where a piece may go, and the frame that the arrow keys move
  const tiles = useRef(null), back = useRef(null), front = useRef(null), cursor = useRef(null), paint = useMemo(() => tilePaint(U), []);
  const [box, state] = useMemo(() => { const g = new THREE.BoxGeometry(.985, .14, .985), a = new THREE.InstancedBufferAttribute(new Float32Array(256), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aState', a); return [g, a]; }, []);
  const shape = useMemo(() => ({ back: flat(.185), front: flat(.14), frame: new THREE.EdgesGeometry(new THREE.BoxGeometry(1, .02, 1)) }), []);
  useEffect(() => { const t = tiles.current, light = new THREE.Color(look.tiles[0]), dark = new THREE.Color(look.tiles[1]); for (let s = 0; s < 64; s++) { t.setMatrixAt(s, spot.makeTranslation(at(s))); t.setColorAt(s, ((s & 7) + (s >> 3)) % 2 ? light : dark); } t.instanceMatrix.needsUpdate = t.instanceColor.needsUpdate = true; marks.changed = true; wake(); }, [look]);
  useFrame(() => {
    const a = state.array, k = Math.min(1, (calm ? 1 : 1 - Math.exp(-run.dt * 7)) * 2.5), { hover } = hands; let changed = marks.changed;
    for (let s = 0; s < 64; s++) { const i = s * 4, want = s === hover && app.picked >= 0 && s !== app.picked && !marks.aimed.has(s) ? 1 : 0; if (a[i] !== want) { a[i] = Math.abs(want - a[i]) < .01 ? want : a[i] + (want - a[i]) * k; changed = true; if (a[i] !== want) keep(); } if (marks.changed) { a[i + 1] = marks.on[s]; a[i + 3] = marks.recent[s]; } }
    if (marks.changed) { marks.changed = false; for (const m of [back.current, front.current]) { marks.dots.forEach((s, i) => m.setMatrixAt(i, spot.makeTranslation(at(s).setY(TOP + .012)))); m.count = marks.dots.length; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } }
    if (changed) state.needsUpdate = true; const c = cursor.current; c.visible = marks.cursor && app.mode !== 'title'; if (c.visible) c.position.copy(at(app.cursor)).setY(TOP + .02);
  }, 4);
  const dot = { frustumCulled: false, 'layers-mask': DRY }, over = { transparent: true, depthTest: false, depthWrite: false };
  return <>
    <instancedMesh ref={tiles} args={[box, null, 64]} receiveShadow {...dot}><meshStandardMaterial roughness={look.tiles[2]} onBeforeCompile={paint} customProgramCacheKey={() => 'tiles'} /></instancedMesh>
    <mesh receiveShadow layers-mask={DRY}><boxGeometry args={[8.34, .1, 8.34]} /><meshStandardMaterial color={look.rim[0]} metalness={look.rim[1]} roughness={look.rim[2]} /></mesh>
    <instancedMesh ref={back} args={[shape.back, null, 32]} renderOrder={20} {...dot}><meshBasicMaterial color="#1a1206" opacity={.5} {...over} /></instancedMesh>
    <instancedMesh ref={front} args={[shape.front, null, 32]} renderOrder={21} {...dot}><meshBasicMaterial color="#ffc14a" opacity={.95} {...over} /></instancedMesh>
    <lineSegments ref={cursor} geometry={shape.frame} visible={false} layers-mask={DRY}><lineBasicMaterial color="#fff" /></lineSegments>
  </>;
}
