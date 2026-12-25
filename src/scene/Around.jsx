/* What is round the board: the sky, the light that comes from it, the water, and what floats and drifts. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { app, calm, changed, clamp, lerp, view } from '../game/state.js';
import { sound } from '../game/sound.js';
import { due, H, keep, PI, readSky, run, shadowAngle, sky, stretchAt, U } from './core.js';
import { AIR, DOME, FLAT, SKY, WATER } from './shaders.js';

export const LEVEL = -1.15;                                                   // of the water
const RED = new THREE.Color('#ff3a1a'), PALE = new THREE.Color('#c9b6ff'), WHITE = new THREE.Color('#fff'), tone = new THREE.Color();
const inkOn = c => c.r * .2126 + c.g * .7152 + c.b * .0722 > .2 ? '#16202c' : '#ffffff';

export function Sky({ look }) { // the dome, sun and moon, and the light they give
  const light = useRef(null), fill = useRef(null), scene = useThree(s => s.scene), material = useMemo(() => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: DOME, fragmentShader: SKY }), []), wait = useRef(0);
  useEffect(() => { const l = light.current; scene.add(l.target); l.shadow.mapSize.set(1536, 1536); l.shadow.bias = -.0004; l.shadow.normalBias = .018; Object.assign(l.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 60 }); return () => { l.shadow.map?.dispose(); l.shadow.map = null; material.dispose(); }; }, [scene, material]);
  useEffect(() => { U.mark.value.set(look.mark); U.sunOn.value = look.sun ?? 1; U.starry.value = look.stars ?? 1; U.aurora.value = look.aurora ?? 0; due.sky = true; }, [look]);
  useFrame(() => {
    if (app.mode === 'play' && view.hour !== view.aim) { const d = view.aim - view.hour; view.hour = calm || Math.abs(d) < .004 ? view.aim : view.hour + d * (1 - Math.exp(-run.dt * 2)); if (view.hour === view.aim) sound.chord(view.aim); else keep(); due.sky = true; }
    if (!due.sky) return; const t = view.hour, e = view.eclipse, l = light.current, f = fill.current; readSky(app.theme); due.mirror = true;
    U.zenith.value.copy(sky.c[0]); U.mid.value.copy(sky.c[1]); U.low.value.copy(sky.c[2]); U.glow.value.copy(sky.c[3]); U.night.value = sky.night; U.eclipse.value = e;
    const phi = (t - 6) * H, hh = ((t % 24) + 24) % 24, rise = Math.sin((hh - 6) * H), low = .125, sunEl = look.moonlit ? -1 : lerp(Math.sign(rise) * Math.abs(rise) ** 1.7 * .92 + .045, low, hh > 4.5 && hh < 19.5 ? e : 0), moonEl = lerp(look.moonlit ? .36 + .2 * rise : Math.sin((hh - 18) * H) * .3 + .05, low, sky.night > .5 ? e : 0);
    U.sunDir.value.set(Math.cos(phi) * Math.cos(sunEl), Math.sin(sunEl), Math.sin(phi) * Math.cos(sunEl)).normalize(); U.moonDir.value.set(Math.cos(phi) * Math.cos(moonEl), Math.sin(moonEl), Math.sin(phi) * Math.cos(moonEl)).normalize();
    const a = shadowAngle(t), el = Math.atan(1 / stretchAt(t)); l.position.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)).multiplyScalar(26);
    l.color.copy(sky.c[3]); l.intensity = sky.light * (1 - e * .72); if (e) l.color.lerp(sky.night > .5 ? RED : PALE, e * .8);
    f.color.copy(sky.c[1]).lerp(WHITE, .25); f.groundColor.copy(sky.c[2]).multiplyScalar(.5); f.intensity = sky.fill * (1 - e * .5);
    if (++wait.current > 2) { wait.current = 0; due.shadows = true; } due.sun = !!wait.current;                                     // the sun is slow: the shadows it moves are redrawn on every third picture
    const ink = inkOn(tone.copy(sky.c[1]).multiplyScalar(1 - e * .8)); if (ink !== app.ink) { app.ink = ink; if (app.mode === 'title') queueMicrotask(changed); }
  }, 3);
  return <>
    <mesh material={material} renderOrder={1}><sphereGeometry args={[900, 48, 32]} /></mesh>{/* drawn after the solid things, so that the sky behind them is never worked out */}
    <directionalLight ref={light} castShadow />
    <hemisphereLight ref={fill} />
  </>;
}

/* What the stones and pieces mirror: the sky as a small panorama (one step), softened by three.js into the texture that its materials read.
   Asked for in one go, the softening is some seventeen steps in one picture and makes that picture late; so after the first time it is asked
   for one level at a time. That uses parts of three.js that are not promised to stay (package.json fixes the version); if they are not there,
   it is done in one go. */
const AXES = (P => [[-P, 1 / P, 0], [P, 1 / P, 0], [-1 / P, 0, P], [1 / P, 0, P], [0, P, -1 / P], [0, P, 1 / P], [-1, 1, -1], [1, 1, -1], [-1, 1, 1], [1, 1, 1]].map(a => new THREE.Vector3(...a)))((1 + Math.sqrt(5)) / 2), STEP = .3;
export class Gleam {
  constructor(gl, scene, lay) {
    Object.assign(this, { gl, scene, lay, hour: -99, eclipse: 0, step: 0, want: false, map: null }); this.pano = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false }); this.pano.texture.wrapS = THREE.RepeatWrapping;
    this.flat = new THREE.ShaderMaterial({ defines: { PANORAMA: 1 }, uniforms: { ...U, ground: { value: new THREE.Color() } }, vertexShader: FLAT, fragmentShader: SKY, depthTest: false, depthWrite: false });
    this.pmrem = new THREE.PMREMGenerator(gl); this.piecewise = ['_textureToCubeUV', '_blur', '_cleanup'].every(k => typeof this.pmrem[k] === 'function');
  }
  paint() { this.flat.uniforms.ground.value.copy(sky.c[2]).multiplyScalar(.35); this.lay(this.flat, this.pano); this.gl.setRenderTarget(null); }
  all() { this.paint(); this.map = this.pmrem.fromEquirectangular(this.pano.texture, this.map); this.scene.environment = this.map.texture; this.scene.environmentIntensity = .5; this.step = 0; this.want = false; this.hour = view.hour; this.eclipse = view.eclipse; }
  // Once a picture. Tells whether there is more to do.
  go(resting) {
    const t = view.hour, e = view.eclipse; if (!this.map) { this.all(); return false; }
    if (Math.abs(t - this.hour) > STEP || Math.abs(e - this.eclipse) > .2 || (resting && (t !== this.hour || e !== this.eclipse))) { this.hour = t; this.eclipse = e; this.want = true; }
    if (!this.step) { if (!this.want) return false; this.want = false; this.step = 1; }
    const { gl, pmrem: p, map } = this, levels = p._lodPlanes?.length ?? 0, sig = p._sigmas; if (!this.piecewise || levels < 2 || !sig) { this.all(); return false; }
    if (this.step === 1) { this.paint(); this.step = 2; return true; }
    const auto = gl.autoClear; gl.autoClear = false;
    if (this.step === 2) p._textureToCubeUV(this.pano.texture, map); else { const i = this.step - 2; p._blur(map, i - 1, i, Math.sqrt(sig[i] * sig[i] - sig[i - 1] * sig[i - 1]), AXES[(levels - i - 1) % AXES.length]); }
    gl.autoClear = auto; p._cleanup(map); gl.setRenderTarget(null); this.step = this.step - 2 >= levels - 1 ? 0 : this.step + 1; return this.step > 0 || this.want;
  }
  dispose() { this.map?.dispose(); this.pano.dispose(); this.flat.dispose(); this.pmrem.dispose(); this.scene.environment = null; }
}

// The mirror in the water is only drawn again when something it shows has changed. Reflected stars only look like scratches.
export function Water({ look }) {
  const water = useMemo(() => {
    const w = new Reflector(new THREE.CircleGeometry(880, 64), { textureWidth: 512, textureHeight: 512, clipBias: .001, multisample: 0, shader: { name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, lava: { value: 0 }, deep: { value: new THREE.Color() }, low: { value: new THREE.Color() } }, vertexShader: WATER.vertex, fragmentShader: WATER.fragment } });
    w.material.uniforms.noiseMap = U.noiseMap; w.material.uniforms.time = U.time; w.rotation.x = -PI / 2; w.position.y = LEVEL; const mirror = w.onBeforeRender;
    // The mirror's camera sees left and right the other way round, so when the picture is shifted sideways the mirror's has to be shifted to the opposite side.
    let put = false;   // a picture whose shadows are new leaves the mirror to the next one, so that no picture has to do both
    w.onBeforeRender = (...a) => { if (!due.mirror) return; if (run.shaded && !put) { put = true; return; } put = due.mirror = false; const veil = U.aurora.value, P = a[2].projectionMatrix.elements; U.stars.value = 0; U.aurora.value = veil * .3; P[8] = -P[8]; mirror.apply(w, a); P[8] = -P[8]; U.stars.value = 1; U.aurora.value = veil; };
    return w;
  }, []);
  useEffect(() => () => { water.geometry.dispose(); water.dispose(); }, [water]);
  const leaning = useMemo(() => new THREE.Color(look.sea[0]), [look]); useEffect(() => { water.material.uniforms.lava.value = look.lava ?? 0; }, [water, look]);
  useFrame(() => {
    if (due.sky) { const u = water.material.uniforms, e = view.eclipse; u.deep.value.copy(sky.c[0]).lerp(sky.c[2], .3).multiplyScalar(.62 * (1 - e * .7)).lerp(leaning, look.sea[1]); u.low.value.copy(sky.c[2]).multiplyScalar(1 - e * .8); }
    const { width, height } = run, w = Math.min(960, Math.max(2, width)), h = Math.round(w * clamp(height / Math.max(1, width), .3, 2)), t = water.getRenderTarget(); if (t.width !== w || t.height !== h) { t.setSize(w, h); due.mirror = true; }
  }, 5);
  return <primitive object={water} />;
}

/* ---------- What floats on the water and drifts in the air ---------- */
const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const FLOATS = { // shape, how many, smallest, largest, two colours, roughness, height above the water, thickness
  floe: [() => new THREE.CylinderGeometry(1, 1.07, 1, 7), 46, .9, 3.8, '#e3f0f5', '#b4cfdd', .35, .05, () => .18],
  pad: [() => new THREE.CircleGeometry(1, 22, .3, PI * 2 - .6).rotateX(-PI / 2), 90, .45, 1.3, '#3f7d4c', '#79a655', .5, .012, () => 1],
  rock: [() => new THREE.DodecahedronGeometry(1, 0), 34, .6, 2.8, '#1f1a1b', '#3b2f2d', .8, -.05, s => s * .5] };
const DRIFT = { // how many, colour, size, rising (+) falling (-) or hovering (0), sway, brightness, height, 1 = only in the dark
  snow: [700, '#ffffff', 2.1, -.03, 1.2, .9, 17, 0], sparks: [260, '#ff7a1a', 2.6, .05, 1.6, 3.4, 11, 0], flies: [120, '#d8ff6a', 3.2, 0, 2.2, 3.2, 3.4, 1] };
const petals = () => mergeGeometries(Array.from({ length: 13 }, (_, i) => { const inner = i > 7, k = inner ? .62 : 1; return new THREE.SphereGeometry(.5, 6, 5).scale(.36, .1, 1).translate(0, 0, .5).rotateX(inner ? -1.05 : -.42).rotateY((inner ? (i - 8) / 5 : i / 8) * PI * 2 + (inner ? .4 : 0)).scale(k, k, k); }));

function scatter(kind) { // where each floating thing lies: the same places every time
  const [shape, n, small, big, c0, c1, , lift, thick] = FLOATS[kind], rnd = dice(11), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), a = new THREE.Color(c0), b = new THREE.Color(c1), spots = [];
  const set = (count, f) => { const matrix = new Float32Array(count * 16), color = new Float32Array(count * 3); for (let i = 0; i < count; i++) { f(i); m.toArray(matrix, i * 16); c.toArray(color, i * 3); } return { matrix, color, count }; };
  const things = set(n, () => { const turn = rnd() * PI * 2, far = 10.2 + rnd() ** 1.5 * 46, size = lerp(small, big, rnd() ** 2), p = new THREE.Vector3(Math.cos(turn) * far, LEVEL + lift, Math.sin(turn) * far); m.compose(p, q.setFromAxisAngle(up, rnd() * 7), new THREE.Vector3(size, thick(size), size * lerp(.7, 1.3, rnd()))); c.lerpColors(a, b, rnd()); spots.push([p, size]); });
  const out = [{ ...things, geometry: shape(), rough: FLOATS[kind][6], faceted: kind !== 'pad' }]; if (kind !== 'pad') return out;
  const lotus = spots.filter((_, i) => i % 4 === 0).slice(0, 22); out.push({ ...set(lotus.length, i => { const [p, size] = lotus[i], k = size * lerp(.55, .8, rnd()); m.compose(new THREE.Vector3(p.x, LEVEL + .03, p.z), q.setFromAxisAngle(up, rnd() * 7), new THREE.Vector3(k, k, k)); c.set(rnd() < .3 ? '#fff4f0' : '#f7a8c4'); }), geometry: petals(), rough: .5, faceted: false }); return out;  // a lotus on every fourth leaf: two rings of petals
}
export const FLOATING = Object.keys(FLOATS), DRIFTING = Object.keys(DRIFT);
// Those of every world are there from the start and only one kind shows, so that a change of world has nothing to build.
export function Afloat({ kind, shown }) {
  const sets = useMemo(() => scatter(kind), [kind]); useEffect(() => () => sets.forEach(s => s.geometry.dispose()), [sets]);
  return sets.map((s, i) => <instancedMesh key={kind + i} args={[s.geometry, null, s.count]} visible={shown} frustumCulled={false}><instancedBufferAttribute attach="instanceMatrix" args={[s.matrix, 16]} /><instancedBufferAttribute attach="instanceColor" args={[s.color, 3]} /><meshStandardMaterial roughness={s.rough} flatShading={s.faceted} /></instancedMesh>);
}
export function Air({ kind, shown }) {
  const [geometry, material, dusk] = useMemo(() => {
    const [n, col, size, fall, sway, glow, high, dusk] = DRIFT[kind], rnd = dice(5), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('rnd', new THREE.BufferAttribute(new Float32Array(n * 4).map(() => rnd()), 4));
    const v = value => ({ value }), uniforms = { t: calm ? v(3) : U.time, col: v(new THREE.Color(col).multiplyScalar(glow)), size: v(size), fall: v(fall), sway: v(sway), high: v(high), show: v(1), px: v(1) };
    return [g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms, vertexShader: AIR.vertex, fragmentShader: AIR.fragment }), dusk];
  }, [kind]); useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  // When the wind dies down they fade with it, so that no snowflake ever hangs in the air.
  useFrame(() => { if (!shown) return; const u = material.uniforms; u.show.value = (dusk ? sky.night : 1) * (calm ? 1 : run.flow); u.px.value = run.px; }, 5);
  return <points geometry={geometry} material={material} visible={shown} frustumCulled={false} layers-mask={2} />;
}
