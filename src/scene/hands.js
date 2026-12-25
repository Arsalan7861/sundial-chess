/* The pointer: choosing, dragging and dropping pieces, and turning the view when it takes hold of nothing. */
import S from '../logic/engine.js';
import { app, clamp } from '../game/state.js';
import { canPlay, choose } from '../game/play.js';
import { at, stir, TOP } from './core.js';
import { aimAt, floorHit, hands, hit, marks, pieces, putBack, squareAt, tileAt, touch } from './pieces.js';

export function holdHands(canvas, camera, rig) {
  const ground = canvas.parentElement; let down = null; const find = e => squareAt(e, camera, canvas, canPlay()), goal = s => app.moves.some(m => S.to(m) === s), cursor = c => { if (canvas.style.cursor !== c) canvas.style.cursor = c; };
  const over = s => { if (hands.hover !== s) { hands.hover = s; stir(); } };
  function press(e) { // runs before the camera control, so a piece never turns the view
    if (e.target !== canvas || !e.isPrimary || e.button || app.mode !== 'play') return; stir(); down = { x: e.clientX, y: e.clientY }; marks.cursor = false; rig.free(); const s = find(e), g = app.game; if (s < 0 || !g.board[s]) return; rig.orbit.enabled = false; try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    if (!canPlay() || !(g.board[s] * g.side > 0)) return;
    const again = app.picked === s; app.cursor = s; if (!again) choose(s); const q = pieces.get(s); aimAt(e, camera, canvas); floorHit(); hands.grab = { s, q, again, moved: false, from: hit.clone(), off: at(s).sub(hit).setY(0) };
  }
  function move(e) {
    if (app.mode === 'title') return; const { grab } = hands;
    if (grab && e.isPrimary) {
      if (!grab.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) return; if (!canPlay() || pieces.get(grab.s) !== grab.q) return drop(false); grab.moved = true; cursor('grabbing'); aimAt(e, camera, canvas); if (!floorHit()) return;
      const slack = 1 - clamp(hit.distanceTo(grab.from)), to = hit.clone().addScaledVector(grab.off, slack), t = tileAt(to); over(goal(t) ? t : -1); grab.q.body.position.set(clamp(to.x, -6, 6), TOP + .3, clamp(to.z, -6, 6)); touch(); stir(); return;
    }
    if (e.pointerType === 'touch' || e.buttons) return; const s = find(e), g = app.game, can = canPlay() && s >= 0 && (g.board[s] * g.side > 0 || (app.picked >= 0 && goal(s))); over(can ? s : -1); cursor(can ? g.board[s] * g.side > 0 ? 'grab' : 'pointer' : '');
  }
  function drop(play) {
    const { s, q, moved } = hands.grab, to = hands.hover; hands.grab = null; over(-1); cursor(''); rig.free(); stir(); if (!moved) return;
    if (play && to >= 0 && canPlay() && app.picked === s) { const p = at(to); q.body.position.set(p.x, TOP + .3, p.z); q.busy = true; touch(); choose(to, true); if (app.promo) q.held = true; return; }
    if (pieces.get(s) === q) putBack(q);
  }
  function up(e) {
    if (!down || !e.isPrimary) return; rig.free(); const far = Math.hypot(e.clientX - down.x, e.clientY - down.y), g = hands.grab; down = null;
    if (g) { drop(true); if (!g.moved && g.again) choose(g.s); return; }
    if (far < 8 && e.button === 0) { const s = find(e); if (s >= 0) { app.cursor = s; choose(s); } else if (app.picked >= 0) choose(app.picked); }
  }
  const cancel = () => { down = null; rig.free(); if (hands.grab) drop(false); }, away = () => { if (!hands.grab) over(-1); }, wind = () => stir(app.mode === 'title' ? 45000 : undefined);
  const heard = [[ground, 'pointerdown', press, true], [ground, 'pointermove', wind], [canvas, 'pointermove', move], [canvas, 'pointerup', up], [canvas, 'pointercancel', cancel], [canvas, 'pointerleave', away], [canvas, 'wheel', () => stir(), { passive: true }]];
  heard.forEach(([el, ...a]) => el.addEventListener(...a)); return () => { heard.forEach(([el, ...a]) => el.removeEventListener(...a)); hands.grab = null; hands.hover = -1; };
}
