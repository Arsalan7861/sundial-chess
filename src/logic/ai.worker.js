// The computer player thinks here, so that the picture never waits for it.
import Sundial from './engine.js';
import SundialAI from './ai.js';

onmessage = ({ data: { id, moves, level, opts, fresh } }) => {
  const g = new Sundial.Game();
  moves.forEach(m => g.make(m));
  if (fresh) SundialAI.forget();
  const { move, score } = SundialAI.choose(g, level, opts);
  postMessage({ id, move, score });
};
