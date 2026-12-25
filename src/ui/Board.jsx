import { useEffect, useRef, useState } from 'react';
import { app, changed, W, useGame, stage, sqName } from '../game/state.js';
import S from '../logic/engine.js';
import { choose, escape } from '../game/play.js';

/* The canvas, and the scene drawn into it. The scene comes in a file of its own after the start screen is there. If the graphics card
   lets go of the picture and doesn't give it back within a few seconds, a new canvas takes its place; the game itself knows nothing of it. */
export default function Board() {
  useGame(); const canvas = useRef(null), [life, setLife] = useState(0), [slow, setSlow] = useState(false), coming = app.picture !== 'there';
  useEffect(() => {
    let gone = false, close = null; const set = s => { if (!gone && app.picture !== s) { app.picture = s; changed(); } };
    import('../scene/index.jsx').then(({ open }) => { if (!gone) close = open(canvas.current, { ready: () => set('there'), lost: () => set('coming'), again: () => { if (!gone) setLife(n => n + 1); } }); }).catch(e => { console.error(e); setSlow(true); });
    return () => { gone = true; close?.(); };
  }, [life]);
  useEffect(() => { if (!coming) return; const t = setTimeout(() => setSlow(true), 15000); return () => { clearTimeout(t); setSlow(false); }; }, [coming]);
  const goal = app.picked >= 0 && app.moves.some(m => S.to(m) === app.cursor);
  const [walked, setWalked] = useState(false);
  const onKeyDown = e => {
    const d = { ArrowUp: 8, ArrowDown: -8, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); const k = d * app.facing, f = (app.cursor & 7) + (Math.abs(k) === 1 ? k : 0), r = (app.cursor >> 3) + (Math.abs(k) === 8 ? k / 8 : 0); if (f >= 0 && f < 8 && r >= 0 && r < 8) app.cursor = r * 8 + f; stage.cursor(true); setWalked(true); changed(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(app.cursor); } else if (e.key === 'Escape') escape();
  };
  return <>
    <canvas key={life} ref={canvas} id="view" tabIndex={0} role="application" aria-label={walked && app.mode === 'play' ? W.square(sqName(app.cursor), app.game.board[app.cursor], goal) : W.canvas} style={{ opacity: app.veiled || coming ? 0 : 1 }}
      onKeyDown={onKeyDown} onFocus={e => { if (e.target.matches(':focus-visible') && app.keyed) stage.cursor(true); }} onBlur={() => stage.cursor(false)} />
    {coming && <p id="loading">{slow ? W.slow : W.loading}</p>}
  </>;
}
addEventListener('keydown', () => { app.keyed = true; }, true); addEventListener('pointerdown', () => { app.keyed = false; }, true);
