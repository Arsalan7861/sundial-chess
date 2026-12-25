import { useEffect, useRef, useState } from 'react';
import { app, changed, lang, speak, store, useGame, W } from '../game/state.js';
import { WORLDS } from '../game/worlds.js';
import { changeWorld, refresh } from '../game/play.js';
import { chosenTune, sound, tuneNow, TUNES } from '../game/sound.js';
import * as I from './icons.jsx';

const LANGS = { en: 'English', tr: 'Türkçe' };
function Menu({ id, label, open, children }) {
  const box = useRef(null); useEffect(() => { if (open) box.current.querySelector('[aria-pressed=true]')?.focus(); }, [open]);
  return <div id={id} ref={box} role="group" aria-label={label} hidden={!open}>{children}</div>;
}
function pickTune(k) { store.set('music', k); if (!sound.on && k !== 'none') sound.set(true); else sound.start(); if (sound.tune !== tuneNow()) sound.play(tuneNow()); changed(); }

export default function Bar() { // sound, music, world and language, at the top left
  useGame(); const [open, setOpen] = useState(''), box = useRef(null), other = lang === 'tr' ? 'en' : 'tr', picked = chosenTune(), hear = sound.on ? W.soundOff : W.soundOn;
  useEffect(() => { const shut = e => { if (!box.current.contains(e.target)) setOpen(''); }; addEventListener('pointerdown', shut); return () => removeEventListener('pointerdown', shut); }, []);
  const toggle = m => ({ 'aria-expanded': open === m, onClick: () => setOpen(open === m ? '' : m) });
  return <div id="audio" ref={box} onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(''); box.current.querySelector('#' + open).focus(); } }}>
    <button id="sound" aria-pressed={sound.on} aria-label={hear} title={hear} onClick={() => { sound.set(!sound.on); changed(); }}>{I.Speaker}</button>
    <button id="tune" aria-controls="tunes" title={W.tuneTitle} {...toggle('tune')}>{I.Note}<span>{W.music[tuneNow()]}</span></button>
    <button id="realm" aria-controls="realms" title={W.realmTitle} {...toggle('realm')}>{I.Globe}<span>{W.worlds[app.theme]}</span></button>
    <button id="lang" lang={other} value={other} title={LANGS[other]} aria-label={LANGS[other]} onClick={() => { store.set('lang', other); setOpen(''); app.promo = null; speak(other); refresh(); }}><span>{LANGS[other]}</span><b aria-hidden="true">{other.toUpperCase()}</b></button>
    <Menu id="tunes" label={W.tunes} open={open === 'tune'}>{['auto', ...TUNES].map(k => <button key={k} value={k} aria-pressed={k === picked} onClick={() => pickTune(k)}>{W.music[k]}</button>)}</Menu>
    <Menu id="realms" label={W.realms} open={open === 'realm'}>{Object.entries(WORLDS).map(([k, { accent }]) => <button key={k} value={k} aria-pressed={k === app.theme} onClick={() => { setOpen(''); changeWorld(k); }}><i style={{ background: accent }} />{W.worlds[k]}</button>)}</Menu>
  </div>;
}
