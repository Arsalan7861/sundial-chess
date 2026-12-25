// The text of one of the game's own files, without its import and export lines, for tests that run it in a small world of their own.
const fs = require('fs'), path = require('path');
module.exports = name => { const file = path.join(__dirname, '../src/logic', name + '.js'), text = fs.readFileSync(file, 'utf8'), bare = text.replace(/^import .*$/gm, '').replace(/^export default \w+;\s*$/m, ''); if (bare === text || /^(im|ex)port /m.test(bare)) throw new Error(name + '.js does not end the way this expects'); return bare; };
