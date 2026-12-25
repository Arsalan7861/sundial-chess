import { useEffect, useRef } from 'react';
import S from '../logic/engine.js';
import { app, focusBoard, useGame, W } from '../game/state.js';
import { begin, escape, lapse, look, promote, result, stop } from '../game/play.js';
import { answer, pleaText, rematch } from '../game/online.js';
import { GLYPH } from './Panel.jsx';

export function Plea() { // a question from the other player, and its two answers
  useGame(); const q = app.plea, say = yes => { answer(yes); focusBoard(); }, [yes, no] = q ? W.answers[q.what] : ['', ''];
  return <section id="plea" role="alertdialog" aria-labelledby="pleaText" hidden={!q}><p id="pleaText">{q ? pleaText(q) : ''}</p><div className="row"><button id="allow" className="main" onClick={() => say(true)}>{yes}</button><button id="refuse" onClick={() => say(false)}>{no}</button></div></section>;
}
export function Promotion() {
  useGame(); const box = useRef(null), open = !!app.promo; useEffect(() => { if (open) box.current.firstChild?.focus({ preventScroll: true }); }, [open]);
  return <div id="promo" ref={box} role="group" aria-label={W.promo} hidden={!open} onKeyDown={e => { if (e.key === 'Escape') { escape(); focusBoard(); } }}>{open && [S.Q, S.R, S.B, S.N].map(t => <button key={t} onClick={() => promote(t)}><i>{GLYPH[t]}</i>{W.Piece(t)}</button>)}</div>;
}
export function Ending() {
  useGame(); const first = useRef(null), { title, note, ok } = result(), again = () => app.foe === 'online' ? rematch() : begin({ foe: app.foe, side: app.side, limit: app.limit / 60000 });
  useEffect(() => { if (app.ended) first.current.focus({ preventScroll: true }); }, [app.ended]);
  useEffect(() => { const esc = e => { if (e.key === 'Escape' && app.mode === 'lapse') { e.preventDefault(); stop(); } }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc); }, []);
  return <section id="ending" hidden={!app.ended} aria-label={W.ending}><h2 id="endTitle">{title}</h2><p id="endNote">{note}</p>
    <div className="row"><button id="lapse" ref={first} className="main" onClick={lapse}>{W.lapse}</button><button id="again" disabled={!ok} onClick={again}>{W.again}</button><button id="look" onClick={look}>{W.look}</button></div></section>;
}
