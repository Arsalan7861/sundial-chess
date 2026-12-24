// Joins src/ into one readable HTML file. No bundling, no minifying.
const fs = require('fs'), path = require('path'), at = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8').trimEnd();
let html = at('page.html');
for (const [tag, file] of [['STYLE', 'style.css'], ['WORDS', 'words.js'], ['ENGINE', 'engine.js'], ['ROOM', 'room.js'], ['MUSIC', 'music.js'], ['AI', 'ai.js'], ['MAIN', 'main.js']]) { const code = at(file); if (/<\/script/i.test(code)) throw new Error(file + ' contains a closing script tag'); html = html.replace(`/*${tag}*/`, () => code); }
fs.writeFileSync(path.join(__dirname, 'sundial.html'), html + '\n'); console.log('sundial.html', (html.length / 1024).toFixed(0) + ' KB');
// Copies for local tests. Both are silent; the two-player one can also have its network cut.
if (process.argv[2] === 'test') fs.writeFileSync(path.join(__dirname, 'test', 'quiet.html'), html.replace('<script id="engine">', () => '<script>window.AudioContext = window.webkitAudioContext = undefined;</script>\n<script id="engine">'));
// A third copy makes its sound as usual but sends it to no device, so that a test can measure the music without anyone hearing it.
if (process.argv[2] === 'test') fs.writeFileSync(path.join(__dirname, 'test', 'no-speaker.html'), html.replace('<script id="engine">', () => '<script>' + fs.readFileSync(path.join(__dirname, 'test', 'no-speaker.js'), 'utf8') + '</script>\n<script id="engine">'));
if (process.argv[2] === 'test') fs.writeFileSync(path.join(__dirname, 'test', 'two-tabs.html'), html.replace('<script id="engine">', () => '<script>' + fs.readFileSync(path.join(__dirname, 'test', 'network.js'), 'utf8') + '</script>\n<script id="engine">').replace(/const PAGE = .*/, "const PAGE = location.href.split('#')[0];"));
