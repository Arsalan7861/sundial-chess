// The written-out SHA-256 and AES-GCM in room.js against Node's own, which are the same as a browser's: every answer must match byte for byte.
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert'), nodeCrypto = require('crypto');
const box = { TextEncoder, TextDecoder, Uint8Array, Uint32Array, DataView, crypto: globalThis.crypto }; box.globalThis = box; vm.createContext(box);
const { soft } = vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/room.js'), 'utf8') + ';SundialRoom', box), hex = b => Buffer.from(b).toString('hex'), rnd = n => new Uint8Array(nodeCrypto.randomBytes(n));
(async () => {
  let n = 0;
  assert.equal(hex(soft.sha256(new TextEncoder().encode('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  for (let len = 0; len <= 300; len++) { const m = rnd(len); assert.equal(hex(soft.sha256(m)), nodeCrypto.createHash('sha256').update(m).digest('hex'), 'sha256 of ' + len + ' bytes'); n++; }
  // AES itself, on the example in the standard (FIPS 197, C.3)
  assert.equal(hex(soft.aes(Uint8Array.from({ length: 32 }, (_, i) => i))(Buffer.from('00112233445566778899aabbccddeeff', 'hex'))), '8ea2b7ca516745bfeafc49904b496089'); n++;
  // GCM on a published example (McGrew and Viega, test case 14: a zero key, a zero starting value, one zero block)
  assert.equal(hex(soft.gcm(soft.aes(new Uint8Array(32)), new Uint8Array(12), new Uint8Array(16), false)), 'cea7403d4d606b6e074ec5d3baf39d18' + 'd0d1c8a799996bf0265b98b5d48ab919'); n++;
  for (let len = 0; len <= 400; len += len < 70 ? 1 : 13) {
    const raw = rnd(32), iv = rnd(12), text = rnd(len), key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']), cipher = soft.aes(raw);
    const theirs = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text)), ours = soft.gcm(cipher, iv, text, false);
    assert.equal(hex(ours), hex(theirs), 'sealing ' + len + ' bytes');                                                             // sealed alike
    assert.equal(hex(soft.gcm(cipher, iv, theirs, true)), hex(text), 'opening what the browser sealed');                          // each opens the other's
    assert.equal(hex(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ours))), hex(text), 'the browser opening ours');
    for (const at of [0, ours.length - 1, ours.length >> 1]) { const bad = Uint8Array.from(ours); bad[at] ^= 1; assert.throws(() => soft.gcm(cipher, iv, bad, true), 'a changed byte must be noticed'); }
    n++;
  }
  assert.throws(() => soft.gcm(soft.aes(rnd(32)), rnd(12), rnd(9), true));
  console.log(n + ' encryption checks passed');
})().catch(e => { console.log('FAIL', e.message); process.exitCode = 1; });
