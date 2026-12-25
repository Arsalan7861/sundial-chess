// Does each level beat the one below? node test/levels.js <strong> <weak> <games>
const S = require('../src/logic/engine.js').default, AI = require('../src/logic/ai.js').default; const [, , a, b, n] = process.argv; const T = { gentle: 20, steady: 60, fierce: 110 }; let w = 0, d = 0, l = 0, end = Date.now() + 50000;
for (let i = 0; i < +n && Date.now() < end; i++) { const g = new S.Game(), side = i % 2 ? -1 : 1; let o; AI.forget(); while (!(o = g.outcome()) && g.undo.length < 240) { const lv = g.side === side ? a : b; g.make(AI.choose(g, lv, { time: T[lv] }).move); } const r = o ? o.result * side : 0; if (r > 0) w++; else if (r < 0) l++; else d++; }
console.log(`${a} against ${b}: won ${w}, drew ${d}, lost ${l}`);
