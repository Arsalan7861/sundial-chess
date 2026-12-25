/* The sand clock: two glasses on brass axles, behind the board. The glass of whoever is thinking stands up and runs; the other lies on
   its side and rests. */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { app, calm, clamp, lerp, view } from '../game/state.js';
import { clockOf, running } from '../game/clock.js';
import { sound } from '../game/sound.js';
import { due, DYE, keep, PI, run, shadowAngle, U } from './core.js';
import { lathe } from './shapes.js';
import { BULB, glassEdge, sandCut, STREAM } from './shaders.js';
import { crumble } from './pieces.js';

const R = .4, AXLE = 1.12, bulb = y => { const a = Math.abs(y); return a < .5 ? .034 + (R - .034) * (1 - Math.cos(PI * a / .5)) / 2 : R - .07 * ((a - .5) / .34) ** 2; };
const skin = (k, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const y = lerp(-.84, .84, i / n); return [Math.max(.012, bulb(y) - k), y]; });
const cap = f => { if (f <= .002) return -9; if (f >= .998) return R; let a = -1, b = 1; for (let i = 0; i < 18; i++) { const h = (a + b) / 2; if ((h + 1) ** 2 * (2 - h) / 4 < f) a = h; else b = h; } return a * R; };  // how high sand stands in a round bulb
let made = null; const shapes = () => made ??= {
  sand: lathe([[0, -.83], ...skin(.02), [0, .83]], 40), glass: lathe(skin(-.012), 48), lid: lathe([[0, -.06], [.44, -.06], [.48, -.035], [.48, .035], [.44, .06], [0, .06]], 48),
  bars: mergeGeometries([0, 1, 2].map(i => new THREE.CylinderGeometry(.021, .021, 1.72, 10).translate(.435, 0, 0).rotateY(i * PI * 2 / 3 + .55))), stream: new THREE.CylinderGeometry(.017, .024, 1, 8, 1, true).translate(0, -.5, 0),
  frame: mergeGeometries([new THREE.BoxGeometry(4.3, .12, .5).translate(0, 0, -.42), new THREE.CylinderGeometry(.035, .035, 2.6, 12).rotateZ(PI / 2).translate(0, AXLE, -.6), new THREE.SphereGeometry(.1, 20, 14).translate(0, AXLE, -.6),
    ...[-1.25, 1.25].flatMap(x => [new THREE.CylinderGeometry(.05, .075, AXLE, 14).translate(x, AXLE / 2, -.6), new THREE.CylinderGeometry(.05, .05, .2, 14).rotateX(PI / 2).translate(x, AXLE, -.52)])]) };
const up = { value: new THREE.Vector3() }, solid = { castShadow: true, receiveShadow: true };
const fresh = side => ({ side, a: 0, v: 0, want: 0, broken: false, group: null, u: { uUp: { value: new THREE.Vector2(0, 1) }, uTop: { value: R }, uBot: { value: -9 }, uFlow: { value: 0 }, uHot: { value: 0 }, uNight: U.night, uUpView: up } });
const glasses = [fresh(1), fresh(-1)]; let size = 0, ran = 0;

export function shatter(side) { // time is up: the glass of the player who lost breaks and its sand runs out
  const q = glasses.find(q => q.side === side); if (!size || !q?.group || q.broken) return; q.broken = true; due.shadows = due.mirror = true; const a = shadowAngle(view.hour), m = new THREE.Matrix4().makeTranslation(0, -.84, 0); q.group.updateWorldMatrix(true, false);
  crumble(shapes().sand.clone().translate(0, .84, 0), m.premultiply(q.group.matrixWorld), new THREE.Vector3(-Math.cos(a) * .7, 0, app.facing * .6), 1.68, DYE.lamp[side > 0 ? 0 : 1]);
}

function Glass({ q, look, brass }) {
  const s = shapes(), i = q.side > 0 ? 0 : 1, sand = useRef(null), glass = useRef(null), stream = useRef(null), t = useRef(null);
  const falling = useMemo(() => new THREE.ShaderMaterial({ uniforms: { t: U.sand, col: { value: DYE.lamp[i] }, n: U.night }, vertexShader: STREAM.vertex, fragmentShader: STREAM.fragment }), [i]), cut = useMemo(() => sandCut(q.u), [q]);
  useFrame(() => {
    const { dt } = run, { u } = q, x = q.side * app.facing, on = running() ? app.game.side : 0; if (!size) { q.a = q.v = 0; return; }
    t.current.position.x = -x * 1.25; if (!app.out) q.broken = false; sand.current.visible = glass.current.visible = !q.broken;
    q.want = on ? (on === q.side ? 0 : x * PI / 2) : app.over ? q.want : app.paused ? x * PI / 2 : 0;
    if (q.a !== q.want || q.v) { if (calm) { q.a = q.want; q.v = 0; } else for (let k = 0; k < 4; k++) { q.v += ((q.want - q.a) * 130 - q.v * 13) * dt / 4; q.a += q.v * dt / 4; } if (Math.abs(q.v) < .004 && Math.abs(q.want - q.a) < .0006) { q.a = q.want; q.v = 0; } else keep(); due.shadows = due.mirror = true; t.current.rotation.z = q.a; }
    const left = Math.max(0, clockOf(q.side)), f = clamp(left / app.limit), flow = on === q.side && Math.abs(q.a) < .35 && left > 0 ? 1 : 0; u.uUp.value.set(Math.sin(q.a), Math.cos(q.a)); u.uTop.value = cap(f * .86); u.uBot.value = cap((1 - f) * .86);
    if (u.uFlow.value !== flow) { const n = u.uFlow.value + (flow - u.uFlow.value) * Math.min(1, dt * 7); u.uFlow.value = Math.abs(flow - n) < .01 ? flow : n; keep(); }
    u.uHot.value = left < 20000 && !app.out ? (on === q.side ? .28 + .22 * Math.sin(U.sand.value * (left < 10000 ? 11 : 6)) : .12) : 0; stream.current.visible = !!flow && !q.broken; stream.current.scale.y = Math.max(.02, BULB - Math.max(-R, u.uBot.value)); if (flow) run.sand = true;
  }, 4);
  return <group ref={g => { t.current = q.group = g; }} position-y={AXLE}>
    <mesh ref={sand} geometry={s.sand} {...solid}><meshStandardMaterial color={look.lamp[i]} roughness={.95} side={THREE.DoubleSide} onBeforeCompile={cut} customProgramCacheKey={() => 'sand'} /></mesh>
    <mesh ref={glass} geometry={s.glass} renderOrder={6}><meshStandardMaterial color="#eaf6f6" transparent depthWrite={false} roughness={.05} metalness={0} onBeforeCompile={glassEdge} customProgramCacheKey={() => 'glass'} /></mesh>
    {[-.9, .9].map(y => <mesh key={y} geometry={s.lid} position-y={y} {...solid}><meshStandardMaterial color={look.coat[i]} roughness={.35} /></mesh>)}
    <mesh geometry={s.bars} material={brass} {...solid} />
    <mesh ref={stream} geometry={s.stream} material={falling} />
  </group>;
}
export default function SandClock({ look }) {
  const all = useRef(null), brass = useMemo(() => new THREE.MeshStandardMaterial({ metalness: .92, roughness: .3 }), []); brass.color.set(look.trim).multiplyScalar(.82);
  useFrame(({ camera }) => {
    const want = app.limit > 0 && app.mode === 'play' && !app.above && !(app.over && app.over.why !== 'clock' && app.face === 'over') ? 1 : 0, g = all.current;
    if (size !== want) { size += (want - size) * (calm ? 1 : 1 - Math.exp(-run.dt * 6)); if (Math.abs(want - size) < .01) size = want; g.scale.setScalar(Math.max(.001, size)); keep(); due.shadows = due.mirror = true; }
    g.visible = size > 0; if (!size) { ran = 0; return; } g.scale.setScalar(size); g.position.set(0, .02, -app.facing * 6.3); g.rotation.y = app.facing > 0 ? 0 : PI; up.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    const on = running() ? app.game.side : 0; if (on && on !== ran) { sound.clack(); ran = on; } if (!on && !app.over) ran = 0;
  }, 3);
  return <group ref={all} visible={false}><group rotation-x={-.42}><mesh geometry={shapes().frame} material={brass} {...solid} />{glasses.map(q => <Glass key={q.side} q={q} look={look} brass={brass} />)}</group></group>;
}
