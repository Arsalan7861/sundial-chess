import { useState } from 'react';
import { app, store, useGame, W } from '../game/state.js';
import { LIMITS } from '../game/clock.js';
import { begin, savedGame } from '../game/play.js';
import { codeIn, invite, myName, openTable, rename, savedNet } from '../game/online.js';

const FOES = ['gentle', 'steady', 'fierce', 'friend', 'online'];
function Choice({ id, name, legend, options, value, set, hidden }) {
  return <fieldset id={id} hidden={hidden}><legend>{legend}</legend>
    {options.map(([v, text]) => <label key={v}><input type="radio" name={name} value={v} checked={value === v} onChange={() => set(v)} /><span>{text}</span></label>)}</fieldset>;
}
export default function Intro() { // the start screen
  useGame(); const kept = store.get('choice') ?? {}, [foe, setFoe] = useState(FOES.includes(kept.foe) ? kept.foe : 'steady'), [side, setSide] = useState(kept.side === -1 ? -1 : 1), [limit, setLimit] = useState(LIMITS.includes(kept.limit) ? kept.limit : 0);
  const [name, setName] = useState(null), [code, setCode] = useState(''), [wrong, setWrong] = useState(false), online = foe === 'online', here = app.mode === 'title', table = here ? savedNet() : null, saved = here && (table || savedGame());
  const play = () => { store.set('choice', { foe, side, limit }); if (online) invite(side, limit); else begin({ foe, side, limit }); };
  const join = e => { e.preventDefault(); const id = codeIn(code); setWrong(!id); if (!id) return e.target.elements[0].focus(); setCode(''); openTable(id); };
  return <section id="intro" aria-label={W.intro} style={{ '--ink': app.ink, '--veil': app.ink === '#16202c' ? 'transparent' : '#07101ed9' }}>
    <h1>Sundial</h1>
    <p id="line">{W.lines[app.theme]}</p>
    <Choice id="foe" name="foe" legend={W.foe} value={foe} set={setFoe} options={FOES.map(k => [k, W[k]])} />
    <Choice id="side" name="side" legend={W.yourSide} value={side} set={setSide} hidden={foe === 'friend'} options={[[1, W.white], [-1, W.black]]} />
    <Choice id="time" name="limit" legend={W.time} value={limit} set={setLimit} options={[[0, W.noLimit], [3, W.min3], [5, W.min5], [10, W.min10]]} />
    <p id="me" hidden={!online}><label htmlFor="myName">{W.yourName}</label><input id="myName" maxLength={16} autoComplete="nickname" spellCheck={false} placeholder={W.nameHint} value={name ?? myName} onChange={e => setName(e.target.value)} onBlur={() => { if (name !== null) rename(name); setName(null); }} /></p>
    <div className="row"><button id="play" className="main" onClick={play}>{online ? W.invite : W.play}</button><button id="resume" hidden={!saved} onClick={() => table ? openTable(table.id) : begin(savedGame())}>{table ? W.resumeOnline : W.resume}</button></div>
    <form id="enter" hidden={!online} onSubmit={join}><label htmlFor="code">{W.join}</label><div className="row"><input id="code" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={W.codeHint} aria-describedby="codeNote" value={code} onChange={e => { setCode(e.target.value); setWrong(false); }} /><button>{W.joinButton}</button></div><p id="codeNote" role="alert">{wrong ? W.badCode : ''}</p></form>
  </section>;
}
