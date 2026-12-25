/* The heart of the scene: time passes, the camera moves, and in the end the picture is drawn. In between, the other parts do their
   share. The numbers given to useFrame are the order: 1 time, 2 camera, 3 to 5 the things in the scene, 10 the picture. */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { app, calm, view } from '../game/state.js';
import { AWAY, due, keep, run, stepTweens, U, wake } from './core.js';
import { BAKE, DIM, FINALE, FLAT } from './shaders.js';
import { Gleam } from './Around.jsx';

export function Time() {
  useFrame(() => {
    const now = document.timeline?.currentTime ?? performance.now(), moving = run.more; run.raw = now - run.now; run.now = now; run.dt = moving || run.half ? Math.min(.1, Math.max(0, run.raw / 1000)) : 1 / 60; run.steady = moving; run.more = run.half = false; run.frames++;
    // The wind: it blows while somebody is there, and dies down when nobody has been for long.
    if (!calm) { const alone = now - run.quietAt, want = alone < AWAY ? 1 : 0; if (run.flow !== want) { run.flow += (want - run.flow) * (1 - Math.exp(-run.dt * (want ? 4 : 2))); if (Math.abs(want - run.flow) < .01) run.flow = want; } if (alone < 0) keep(); else if (run.flow || want) run.half = true; U.time.value += run.dt * run.flow; }
    U.sand.value += run.dt; stepTweens(); if (app.mode === 'title' && run.flow && !calm) { view.hour += run.dt * .42 * run.flow; if (view.hour >= 30) view.hour -= 24; due.sky = true; }
  }, 1);
  return null;
}
export function Eye({ rig }) { useFrame(() => rig.step(), 2); return null; }

/* The picture is made in few steps: the scene into one smoothed target of small numbers (4 bytes for each colour, where it used to be 8);
   the glow in three small steps; and one last step that paints the screen. */
const GLOW = [.38, .19, .38], ROOM = 2.6e6, SHARE = [1, .7, .48], FLOOR = [1, .85, .7];  // how many pixels a picture may have at most, and what is left of that on a slow machine
export class Easel {
  constructor(gl, scene, camera, canvas) {
    Object.assign(this, { gl, scene, camera, canvas, level: 0, fitted: 0, size: '', resized() {} }); this.shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, samples: 4, resolveDepthBuffer: false });
    this.halo = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false })); this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.pane = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.pane.frustumCulled = false;
    const brush = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: FLAT, fragmentShader, uniforms, depthTest: false, depthWrite: false }), v = value => ({ value }), [a, b, c] = this.halo;
    this.dim = brush(DIM, { t: v(null), px: v(new THREE.Vector2()), cut: v(0) }); this.finale = brush(FINALE, { t: v(this.shot.texture), g0: v(a.texture), g1: v(b.texture), g2: v(c.texture), p0: v(new THREE.Vector2()), p1: v(new THREE.Vector2()), p2: v(new THREE.Vector2()), glow: v(new THREE.Vector3(...GLOW)) });
    this.noise = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }); U.noiseMap.value = this.noise.texture;
    this.lay = (material, to) => { this.pane.material = material; gl.setRenderTarget(to); gl.render(this.pane, this.eye); }; this.gleam = null;
  }
  // What only exists on the graphics card. After it has let go of everything, this is made once more.
  prepare() {
    const bake = new THREE.ShaderMaterial({ vertexShader: FLAT, fragmentShader: BAKE, depthTest: false, depthWrite: false }); this.lay(bake, this.noise); this.gl.setRenderTarget(null); bake.dispose(); this.forget(); this.gleam = new Gleam(this.gl, this.scene, this.lay); Object.assign(due, { sky: true, shadows: true, mirror: true });
    const { gl, shot } = this, g = gl.getContext(); if (shot.texture.type !== THREE.HalfFloatType) { gl.setRenderTarget(shot); if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE && !g.isContextLost()) { shot.dispose(); shot.texture.type = THREE.HalfFloatType; shot.texture.format = THREE.RGBAFormat; } gl.setRenderTarget(null); }
  }
  forget() { this.gleam?.dispose(); this.gleam = null; }                     // while it is gone: what belonged to it can't be thrown away later
  fit() { // as sharp as the screen, but never more pixels than a picture may have
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, most = Math.min(devicePixelRatio || 1, 2), full = Math.min(most, Math.max(Math.min(most, 1), Math.sqrt(ROOM / (w * h)))), ratio = Math.max(Math.min(full, FLOOR[this.level]), full * Math.sqrt(SHARE[this.level])), size = [w, h, ratio].join(); this.fitted = this.level; if (!w || !h || size === this.size) return; this.size = size;
    const { gl, shot, halo, finale, canvas } = this; run.width = w; run.height = h; run.px = ratio * h / 900; gl.setPixelRatio(ratio); gl.setSize(w, h, false); shot.setSize(canvas.width, canvas.height); halo.forEach((t, i) => { t.setSize(Math.max(1, canvas.width >> i * 2 + 2), Math.max(1, canvas.height >> i * 2 + 2)); finale.uniforms['p' + i].value.set(.75 / t.width, .75 / t.height); });
    due.mirror = true; this.resized();
  }
  draw() {
    if (this.fitted !== this.level) this.fit();                                // before drawing: a canvas that changes its size is empty until it is drawn
    const { gl, scene, camera, shot, halo, dim, finale } = this; gl.setRenderTarget(shot); gl.render(scene, camera); let from = shot; dim.uniforms.cut.value = 1;  // only what is brighter than white glows
    for (const to of halo) { dim.uniforms.t.value = from.texture; dim.uniforms.px.value.set(1 / from.width, 1 / from.height); this.lay(dim, to); from = to; dim.uniforms.cut.value = 0; } this.lay(finale, null);
  }
  dispose() { this.forget(); for (const x of [this.shot, ...this.halo, this.noise, this.dim, this.finale, this.pane.geometry]) x.dispose(); }
}

/* Steady is worth more than fine. When one picture in five comes late in two counts of thirty running, the next ones get fewer pixels;
   after a long steady stretch the finer picture is tried again. If fewer pixels change nothing, the pictures aren't late because of them,
   and the fine one comes back. Nothing of this is remembered for the next visit. */
const pace = { n: 0, late: 0, spent: 0, strikes: 0, good: 0, rest: 3, wait: 12, before: 0, given: false };
function judge(easel) {
  const p = pace; if (!run.steady || run.raw > 250 || run.raw <= 0) return; p.spent += run.raw; if (run.raw > 24) p.late++; if (++p.n < 30) return; const mean = p.spent / p.n, bad = p.late > 5; p.n = p.late = p.spent = 0; if (p.rest) { p.rest--; return; }
  const step = d => { easel.level += d; p.rest = 1; p.strikes = p.good = 0; }; if (p.before) { const helped = mean < p.before * .9; p.before = 0; if (!helped) { p.given = true; return step(-1); } }
  if (bad) { p.good = 0; if (++p.strikes > 1 && easel.level < SHARE.length - 1 && !p.given) { p.before = mean; if (easel.level === 0) p.wait = Math.min(p.wait * 2, 400); step(1); } return; }
  p.strikes = 0; if (easel.level && ++p.good >= p.wait) step(-1);
}

export function Picture({ easel }) {
  const gl = useThree(s => s.gl), timer = useMemo(() => ({ id: 0, n: 0 }), []); useEffect(() => () => cancelAnimationFrame(timer.id), [timer]);
  useFrame(() => {
    if (run.dark) { run.tell?.(); run.tell = null; } else {
      if (due.sky) keep(); else if (due.sun) { due.sun = false; due.shadows = true; } if (run.flow && ++timer.n % 12 === 0) due.mirror = true;
      run.shaded = run.steady && due.shadows; if (due.shadows) { due.shadows = false; gl.shadowMap.needsUpdate = true; keep(); } else if (easel.gleam?.go(!due.sky)) keep();
      easel.draw(); if (due.mirror) keep(); judge(easel);
    }
    if (!run.dark) due.sky = false; cancelAnimationFrame(timer.id); if (run.more) run.invalidate(); else if (run.half) timer.id = requestAnimationFrame(wake);  // evenly, every second one
  }, 10);
  return null;
}
