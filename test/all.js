// Runs every test that needs no browser: those that don't depend on each other side by side, then online play by itself, because it measures time.
const { execFile } = require('child_process'), path = require('path');
const run = (name, ...args) => new Promise(done => { const t = Date.now(); execFile(process.execPath, [path.join(__dirname, name + '.js'), ...args], { maxBuffer: 1e8 }, (error, out, err) => { const lines = (out + err).trim().split('\n'); console.log(`${error ? 'FAILED' : 'ok    '} ${name} (${((Date.now() - t) / 1000).toFixed(1)} s): ${error ? '\n' + lines.slice(-30).join('\n') : lines.at(-1)}`); done(!error); }); });
(async () => {
  const together = await Promise.all([run('rules'), run('ai'), run('random', '1', '60'), run('crypto'), run('words'), run('music')]), alone = await run('online');
  process.exit(alone && together.every(Boolean) ? 0 : 1);
})();
