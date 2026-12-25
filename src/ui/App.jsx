import { useLayoutEffect } from 'react';
import { app, net, useGame } from '../game/state.js';
import { WORLDS, lighter } from '../game/worlds.js';
import Board from './Board.jsx';
import Panel from './Panel.jsx';
import Bar from './Bar.jsx';
import Intro from './Intro.jsx';
import Lobby from './Lobby.jsx';
import { Ending, Plea, Promotion } from './Dialogs.jsx';

// What is on the screen at the moment, as the style sheet knows it.
function faces() {
  const title = app.mode === 'title', online = app.foe === 'online', on = { title, wait: title && !!net.id, lapse: app.face === 'lapse', over: app.face === 'over', looking: app.face === 'looking' };
  if (app.mode === 'play') Object.assign(on, { online, watch: online && !net.seat, paused: app.paused, timed: app.limit > 0 });
  return Object.keys(on).filter(k => on[k]).join(' ');
}

export default function App() {
  useGame(); const { accent } = WORLDS[app.theme], look = faces();
  useLayoutEffect(() => { document.body.className = look; }, [look]);
  return <main id="stage" style={{ '--sun': accent, '--sun2': lighter(accent) }}>
    <Board />
    <Panel />
    <Bar />
    <Plea />
    <Intro />
    <Lobby />
    <Promotion />
    <Ending />
  </main>;
}
