// Serves the built game (npm run build) to the browser tests. `change` may alter a text file on its way: it gets the path asked for and the text.
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '../dist');
const KIND = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff: 'font/woff', woff2: 'font/woff2' };
module.exports = async (change = (file, text) => text) => {
  if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('there is no dist/ yet: npm run build');
  const server = http.createServer((q, r) => {
    let file = decodeURIComponent(q.url.split(/[?#]/)[0]).slice(1); if (!file || file.endsWith('/')) file += 'index.html'; const at = path.normalize(path.join(root, file.replace(/^older\//, ''))), kind = KIND[path.extname(at).slice(1)];
    if (!at.startsWith(root + path.sep) || !kind || !fs.existsSync(at)) return r.writeHead(404).end(); const data = fs.readFileSync(at); r.writeHead(200, { 'content-type': kind.startsWith('text') ? kind + '; charset=utf-8' : kind }).end(kind.startsWith('text') ? change(file, data.toString('utf8')) : data);
  });
  await new Promise(go => server.listen(0, '127.0.0.1', go)); return { server, base: 'http://localhost:' + server.address().port };
};
