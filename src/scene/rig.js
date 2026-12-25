/* The camera: where it stands at home, how it flies there, and how the player turns it. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { app, calm, clamp, lerp, view } from '../game/state.js';
import { at, due, keep, PI, run, shadowAngle, stir, tween } from './core.js';

const PANEL = 332;                                                            // room the side panel takes on wide screens
export function makeRig(camera, canvas) {
  const orbit = new OrbitControls(camera, canvas); Object.assign(orbit, { enablePan: false, enableDamping: true, dampingFactor: .08, minPolarAngle: .02, maxPolarAngle: 1.42, rotateSpeed: .6, enabled: false }); canvas.style.touchAction = 'none';
  let flight = 0, flying = false, titleT = 0, lapseAt = 0, inset = 0, shape = ''; const before = { p: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4() };
  const slim = () => run.width < 761 || innerWidth < 761, timed = () => app.limit > 0 && !app.above;
  const home = side => { const a = Math.max(.3, (run.width - (slim() ? 0 : PANEL)) / run.height), half = Math.tan(camera.fov * PI / 360), t = clamp((a - .7) / .5), pol = app.above ? .02 : lerp(.44, .68, t); return { az: side > 0 ? 0 : PI, pol, dist: clamp(Math.max(lerp(4.85, 6, t) / (half * a), (app.above ? 5 : lerp(4.6, 5.15, t)) * (timed() ? 1.1 : 1) / half), 13, 60) }; };
  const put = c => { camera.position.set(Math.sin(c.az) * Math.sin(c.pol) * c.dist, Math.cos(c.pol) * c.dist, Math.cos(c.az) * Math.sin(c.pol) * c.dist).add(orbit.target); camera.lookAt(orbit.target); };
  const read = () => { const d = camera.position.clone().sub(orbit.target); return { az: Math.atan2(d.x, d.z), pol: Math.acos(clamp(d.y / d.length(), -1, 1)), dist: d.length() }; };
  const middle = () => new THREE.Vector3(0, 0, app.above ? 0 : app.facing * (timed() ? -.55 : .12));
  const free = () => { orbit.enabled = !flying && app.mode === 'play' && app.face !== 'over'; };
  function fly(c, ms = 1600, look = new THREE.Vector3()) {
    const id = ++flight, a = read(), from = orbit.target.clone(); let turn = (c.az - a.az) % (PI * 2); if (turn > PI) turn -= PI * 2; if (turn < -PI) turn += PI * 2; orbit.enabled = false; flying = true; orbit.maxDistance = 90; stir(ms + 5000);
    tween(ms, k => { if (id !== flight) return; orbit.target.lerpVectors(from, look, k); put({ az: a.az + turn * k, pol: lerp(a.pol, c.pol, k), dist: lerp(a.dist, c.dist, k) }); }).then(() => { if (id !== flight) return; flying = false; free(); orbit.minDistance = 8; orbit.maxDistance = c.dist * 1.35; });
  }
  const settle = () => { flight++; flying = false; orbit.minDistance = 0; orbit.maxDistance = 90; orbit.target.copy(middle()); const c = home(app.facing); put(c); inset = room(); orbit.minDistance = 8; orbit.maxDistance = c.dist * 1.35; free(); };
  const room = () => app.mode !== 'play' || app.face === 'over' || slim() ? 0 : PANEL;
  function offset() {
    const w = run.width, h = run.height;
    if (app.mode === 'title') { const narrow = camera.aspect < .9; return camera.setViewOffset(w, h, narrow ? 0 : -w * .17, narrow ? h * .24 : -h * .13, w, h); }
    const want = room(); if (inset !== want) { inset = calm || Math.abs(want - inset) < .5 ? want : lerp(inset, want, 1 - Math.exp(-run.dt * 5)); keep(); } if (inset) camera.setViewOffset(w, h, inset / 2, 0, w, h); else if (camera.view?.enabled) camera.clearViewOffset();
  }
  return {
    orbit, free, settle, home: ms => fly(home(app.facing), ms, middle()), stop() { flight++; flying = false; }, get flying() { return flying; },
    title() { flight++; flying = false; orbit.enabled = false; inset = 0; stir(45000); },
    lapse() { flight++; flying = false; orbit.enabled = false; orbit.maxDistance = 90; lapseAt = run.now = performance.now(); },
    toKing(s) { const a = shadowAngle(view.hour), narrow = camera.aspect < .9; fly({ az: Math.atan2(-Math.cos(a), -Math.sin(a)), pol: 1.45, dist: narrow ? 21 : 13.5 }, 3000, at(s).multiplyScalar(.6).setY(narrow ? .2 : .55)); },
    resized() { camera.aspect = run.width / run.height; camera.updateProjectionMatrix(); const was = shape; shape = run.width + 'x' + run.height; if (was && was !== shape && app.mode === 'play' && (!app.over || (app.over.why !== 'mate' && app.ended))) settle(); },
    step() {
      if (app.mode === 'title') { titleT += run.dt * run.flow; const narrow = camera.aspect < .9; orbit.target.set(0, .4, 0); put({ az: -1.42 + (calm ? 0 : Math.sin(titleT * .045) * .5), pol: narrow ? 1.33 : 1.36, dist: narrow ? 31 : 21 }); }
      else if (app.mode === 'lapse') { orbit.target.set(0, .2, 0); put({ az: (app.facing > 0 ? 0 : PI) + (calm ? 0 : (run.now - lapseAt) / 9000), pol: 1.08, dist: home(1).dist * .92 }); if (!calm) keep(); }
      else if (orbit.enabled && orbit.update()) keep();
      offset(); camera.updateMatrixWorld();
      if (!before.p.equals(camera.position) || !before.q.equals(camera.quaternion) || !before.m.equals(camera.projectionMatrix)) { before.p.copy(camera.position); before.q.copy(camera.quaternion); before.m.copy(camera.projectionMatrix); due.mirror = true; }
    },
    dispose() { orbit.dispose(); },
  };
}
