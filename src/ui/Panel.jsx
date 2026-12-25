import { memo, useEffect, useRef, useState } from 'react';
import { app, lang, useGame, useTick, W, focusBoard } from '../game/state.js';
import { clockOf, leftOf, readClock } from '../game/clock.js';
import { controls, halt, hint, leave, offerDraw, player, resign, status, stop, toggleAbove, turnBoard, undo } from '../game/play.js';
import { rename } from '../game/online.js';
import * as I from './icons.jsx';

export const GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'].map(c => c + '\uFE0E');

function Clock({ side }) {
  const text = useTick(() => app.limit ? readClock(clockOf(side)) : ''), low = useTick(() => app.limit > 0 && clockOf(side) < 20000);
  return <time role="timer" hidden={!app.limit} className={low ? 'low' : ''}>{text}</time>;
}
function Seat({ id, side, onRename }) {
  const { taken, lead, turn, mine, name, myName } = player(side), left = useTick(() => app.limit ? Math.round(leftOf(side) * 500) / 500 : 1);
  return <div id={id} className={`seat${turn ? ' turn' : ''}${!taken.length && !lead ? ' none' : ''}`} style={{ '--left': left }}>
    <b className={side > 0 ? 'white' : 'black'}><span className="name">{name}</span><button className="rename" type="button" hidden={!mine} title={W.rename} aria-label={myName ? W.rename : undefined} onClick={onRename}>{I.Pencil}<span>{myName ? '' : W.addName}</span></button></b>
    <span role="img" aria-label={taken.length ? W.taken(taken) : W.noneTaken}>{taken.map((t, i) => <i key={i}>{GLYPH[t]}</i>)}{lead > 0 && <b>+{lead}</b>}</span>
    <Clock side={side} />
  </div>;
}
// The list is only made anew when a move is added or taken back, or the language changes.
const Moves = memo(function Moves({ names }) {
  const list = useRef(null), rows = []; names.forEach((n, i) => { if (i % 2 === 0) rows.push([]); rows.at(-1).push(n); });
  useEffect(() => { const end = () => { const e = list.current; e.scrollTop = e.scrollHeight; e.scrollLeft = e.scrollWidth; }; end(); addEventListener('resize', end); return () => removeEventListener('resize', end); }, [names]);
  return <ol id="moves" ref={list} aria-label={W.moves} data-none={W.noMoves} tabIndex={0}>
    {rows.map((row, i) => <li key={i}>{i + 1}.{row.map((n, k) => <span key={k} className={i * 2 + k === names.length - 1 ? 'last' : undefined}>{W.san(n)}</span>)}</li>)}
  </ol>;
});
function Rename({ open, close }) {
  const field = useRef(null); useEffect(() => { if (open) { field.current.value = player(app.side).myName; field.current.focus(); } }, [open]); const done = () => { close(); focusBoard(); };
  return <form id="rename" hidden={!open} onSubmit={e => { e.preventDefault(); rename(field.current.value); done(); }} onKeyDown={e => { if (e.key === 'Escape') done(); }}>
    <label htmlFor="newName">{W.yourName}</label><div className="row"><input id="newName" ref={field} maxLength={16} autoComplete="nickname" spellCheck={false} placeholder={W.nameHint} /><button className="main">{W.save}</button></div></form>;
}
function Tool({ id, icon, text, off, ...rest }) { return <button id={id} disabled={off} {...rest}>{icon}<span>{text}</span></button>; }
function Resign({ off, hidden }) { // asks once more before it gives up
  const [sure, setSure] = useState(false); useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3500); return () => clearTimeout(t); }, [sure]); useEffect(() => setSure(false), [off, lang]);
  return <Tool id="quit" icon={I.Quit} text={sure ? W.sure : W.quit} off={off} hidden={hidden} onClick={() => { if (sure) resign(); setSure(!sure); }} />;
}

export default function Panel() {
  useGame(); const [turn, note] = status(), can = controls(), online = app.foe === 'online', { watching } = can, [naming, setNaming] = useState(false), back = useRef(null), shown = app.mode === 'play' && !app.over;
  const resting = app.face === 'lapse' || app.face === 'looking'; useEffect(() => { if (resting) back.current.focus({ preventScroll: true }); }, [resting]); useEffect(() => { if (!shown) setNaming(false); }, [shown]);
  const seat = { onRename: () => setNaming(o => !o) };
  return <>
    <aside id="panel" aria-label={W.panel}>
      <header id="status" aria-live="polite"><h2 id="turn">{turn}</h2><p id="note">{note}</p></header>
      <button id="stop" ref={back} onClick={stop}>{W.stop}</button>
      <Seat id="them" side={-app.facing} {...seat} />
      <Moves names={app.names} key={lang} />
      <Seat id="us" side={app.facing} {...seat} />
      <nav id="tools" aria-label={W.tools}>
        <Tool id="undo" icon={I.Undo} text={W.undo} off={!can.undo} hidden={watching} onClick={undo} /><Tool id="hint" icon={I.Hint} text={W.hint} off={!can.hint} hidden={online} onClick={hint} /><Tool id="above" icon={I.Above} text={W.above} aria-pressed={app.above} onClick={toggleAbove} /><Tool id="turnBoard" icon={I.Turn} text={W.turnBoard} onClick={turnBoard} />
        <Tool id="draw" icon={I.Draw} text={can.claim ? W.claimDraw : W.offerDraw} className={can.claim ? 'ready' : ''} off={!can.draw} hidden={watching} onClick={offerDraw} /><Resign off={!can.quit} hidden={watching} /><Tool id="halt" icon={I.Halt} text={app.paused ? W.goOn : W.halt} aria-pressed={app.paused} off={!can.halt} hidden={watching || !app.limit} onClick={halt} /><Tool id="fresh" icon={I.Plus} text={W.fresh} onClick={leave} />
      </nav>
    </aside>
    <Rename open={naming} close={() => setNaming(false)} />
  </>;
}
