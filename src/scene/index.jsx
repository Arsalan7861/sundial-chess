/* The scene in three dimensions: React components drawn by Three.js. It comes in a file of its own, after the start screen is there. */
import { useLayoutEffect, useState } from 'react';
import { createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { app, setStage, view } from '../game/state.js';
import { hourAt, WORLDS } from '../game/worlds.js';
import { canPlay } from '../game/play.js';
import { at, clearTweens, due, DYE, even, run, stir, TOP, tween, wake } from './core.js';
import { crumbleKing, hands, mark, marks, movePiece, pieces, setBoard, setTrophies, shown, squareAt } from './pieces.js';
import { makeRig } from './rig.js';
import { holdHands } from './hands.js';
import { Easel, Eye, Picture, Time } from './Picture.jsx';
import { Afloat, Air, DRIFTING, FLOATING, Sky, Water } from './Around.jsx';
import { Dial, Squares } from './Board.jsx';
import Pieces, { finish } from './Pieces.jsx';
import Dust from './Dust.jsx';
import SandClock, { shatter } from './SandClock.jsx';

const { AmbientLight, BoxGeometry, DirectionalLight, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, Points, SphereGeometry } = THREE;
extend({ AmbientLight, BoxGeometry, DirectionalLight, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, Points, SphereGeometry });

function World({ easel, rig, tell }) {
  const [key, setKey] = useState(app.theme), look = WORLDS[key]; tell.world = setKey;
  useLayoutEffect(() => { [0, 1].forEach(i => { DYE.coat[i].set(look.coat[i]); DYE.lamp[i].set(look.lamp[i]); finish[i].set(...look.finish[i]); }); DYE.trim.set(look.trim); DYE.dust.set(look.dust); Object.assign(due, { sky: true, shadows: true, mirror: true }); if (easel.gleam) easel.gleam.hour = -99; stir(); }, [look, easel]);
  return <>
    <Time /><Eye rig={rig} />
    <Sky look={look} /><Water look={look} />{FLOATING.map(k => <Afloat key={k} kind={k} shown={look.floats === k} />)}{DRIFTING.map(k => <Air key={k} kind={k} shown={look.air === k} />)}
    <Dial look={look} /><Squares look={look} /><Pieces /><Dust /><SandClock look={look} />
    <Picture easel={easel} />
  </>;
}

/* Every shader is built and used once behind the curtain. A shader is only finished by the graphics card when something is first drawn
   with it, and that takes a moment: the first capture or the first clock would stop the picture otherwise. */
async function warmUp(easel) {
  const { gl, scene, camera, shot } = easel, hidden = [], empty = [], culled = []; gl.setRenderTarget(shot); const built = gl.compileAsync(scene, camera); gl.setRenderTarget(null); await built;
  scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.isInstancedMesh && !o.count) { empty.push(o); o.count = 1; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  gl.shadowMap.needsUpdate = due.mirror = true; easel.draw(); for (const o of hidden) o.visible = false; for (const o of empty) o.count = 0; for (const o of culled) o.frustumCulled = true; Object.assign(due, { sky: true, shadows: true, mirror: true }); shown.changed = marks.changed = true;
}

export function open(canvas, { ready, lost, again }) {
  let closed = false, root = null, timer = 0, drop = () => {};
  const start = async () => {
    const camera = new THREE.PerspectiveCamera(34, 1, .1, 2000), tell = {}; camera.manual = true; camera.layers.enable(1); let gl; root = createRoot(canvas);
    await root.configure({ gl: () => { gl = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' }); gl.debug.checkShaderErrors = !!import.meta.env.DEV; const drop = gl.forceContextLoss; gl.forceContextLoss = () => { if (!gl.getContext().isContextLost()) drop.call(gl); }; return gl; }, camera, frameloop: 'demand', shadows: true, dpr: 1, size: { width: 0, height: 0, top: 0, left: 0 } }); if (closed) return;
    canvas.style.width = canvas.style.height = ''; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = .92; gl.shadowMap.autoUpdate = false; run.dark = true; run.now = performance.now();
    const rig = makeRig(camera, canvas), scene = new THREE.Scene(); let easel = null;
    // The game goes on without a picture, so the scene starts from wherever the game is now.
    const catchUp = () => { clearTweens(); view.eclipse = app.over?.why === 'mate' && app.face === 'over' ? 1 : 0; view.hour = view.aim = app.mode === 'title' ? 5.75 : hourAt(app.game.undo.length); due.sky = true; setBoard(); if (app.mode === 'title') rig.title(); else if (app.mode === 'lapse') rig.lapse(); else rig.settle(); };
    const store = root.render(null); easel = new Easel(gl, store.getState().scene, camera, canvas); easel.resized = rig.resized; run.invalidate = () => store.getState().invalidate(); easel.fit(); catchUp(); root.render(<World easel={easel} rig={rig} tell={tell} />);
    setStage({
      board: setBoard, marks: mark, move: movePiece, trophies: setTrophies, crumbleKing, shatter, wake,
      reset() { clearTweens(); rig.stop(); hands.hover = -1; hands.grab = null; due.sky = true; run.quietAt = 0; stir(); }, hour(h) { view.hour = view.aim = h; due.sky = true; wake(); },
      hourTo(h, ms) { const a = view.hour; view.aim = h; tween(ms, k => { view.hour = a + (h - a) * k; due.sky = true; }, even); }, eclipse(to, ms) { const a = view.eclipse; tween(ms, k => { view.eclipse = a + (to - a) * k; due.sky = true; }); },
      home: rig.home, toKing: rig.toKing, lapse: rig.lapse, title() { view.hour = 5.75; due.sky = true; rig.title(); }, theme: () => tell.world(app.theme), cursor(on) { marks.cursor = on; wake(); },
    });
    const letGo = holdHands(canvas, camera, rig), watch = new ResizeObserver(() => { easel.fit(); wake(); }); watch.observe(canvas); const fit = () => { easel.fit(); wake(); }; addEventListener('resize', fit);
    let tries = 0; const show = async () => { const mine = ++tries, here = () => mine === tries && !closed; await new Promise(done => { run.tell = done; wake(); }); if (!here()) return; easel.prepare(); easel.gleam.all(); await warmUp(easel); if (!here()) return; run.dark = false; ready(); stir(app.mode === 'title' ? 45000 : undefined); };
    const gone = e => { e.preventDefault(); tries++; run.dark = true; easel.forget(); lost(); clearTimeout(timer); timer = setTimeout(again, 4000); }, back = () => { clearTimeout(timer); show().catch(fail); };
    canvas.addEventListener('webglcontextlost', gone); canvas.addEventListener('webglcontextrestored', back);
    drop = () => { canvas.removeEventListener('webglcontextlost', gone); canvas.removeEventListener('webglcontextrestored', back); removeEventListener('resize', fit); watch.disconnect(); letGo(); rig.dispose(); easel.dispose(); run.invalidate = () => {}; };
    Object.assign(globalThis.sundial, { camera, pieces, renderer: gl, run, due, easel, squareAt: e => squareAt(e, camera, canvas, canPlay()), see(h) { view.hour = view.aim = h; due.sky = true; wake(); }, project(name, up = 0) { const v = at(name.charCodeAt(0) - 97 + (name.charCodeAt(1) - 49) * 8).setY(TOP + up).project(camera), r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; } });
    await show();
  };
  const fail = e => { console.error(e); if (!closed) { clearTimeout(timer); timer = setTimeout(again, 5000); } };
  start().catch(fail); return () => { closed = true; clearTimeout(timer); clearTweens(); setStage({}); drop(); root?.unmount(); };
}
