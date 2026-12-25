import { useEffect, useRef, useState } from 'react';
import { net, useGame, W } from '../game/state.js';
import { leaveTable, link, lobby } from '../game/online.js';
import { title } from '../game/play.js';

export default function Lobby() { // waiting for the friend
  useGame(); const { title: head, note, invite, waiting } = lobby(), field = useRef(null), [copied, setCopied] = useState('');
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(''), 2200); return () => clearTimeout(t); }, [copied]);
  const copy = async () => { try { await navigator.clipboard.writeText(field.current.value); setCopied('copied'); } catch { field.current.select(); setCopied('copyKeys'); } };
  return <section id="lobby" aria-label={W.lobby}><h2 id="lobbyTitle">{head}</h2><p id="lobbyNote">{note}</p>
    <div id="invite" className="row" hidden={!invite}><input id="link" ref={field} readOnly aria-label={W.linkLabel} value={net.id ? link() : ''} /><button id="copy" className="main" onClick={copy}>{copied === 'copied' ? W.copied : copied === 'copyKeys' ? W.copyKeys : W.copyLink}</button></div>
    <p id="waiting" role="status">{waiting}</p><button id="back" onClick={() => { leaveTable(); title(); }}>{W.back}</button></section>;
}
