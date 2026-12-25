/* A table for two browsers.
   Everyone at a table shows one thing: the whole game as they know it. It travels as a small message through free public
   MQTT services, all of them at once, so the game goes on while any one of them works for both players. Those services are
   open to anyone, so each message is encrypted with a key made from the game's code, which only the link carries. */
const SundialRoom = (() => {
  const SERVICES = [
    { url: 'wss://broker.hivemq.com:8884/mqtt' },
    { url: 'wss://broker.emqx.io:8084/mqtt' },
    { url: 'wss://public.cloud.shiftr.io:443/mqtt', user: 'public', pass: 'public' },  // the ordinary https port, for strict networks
  ];
  const TICK = 4000, ASK = 3, SILENT = 20000, DEAD = 7000, SOFT = 4000;  // ms; ASK counts ticks
  const enc = new TextEncoder(), dec = new TextDecoder(), none = new Uint8Array(0);
  const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
  const word = n => [n >> 8, n & 255], field = v => { const b = typeof v === 'string' ? enc.encode(v) : v; return join(word(b.length), b); };
  const packet = (head, ...parts) => { const body = join(...parts), size = []; let n = body.length; do { size.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return join([head], size, body); };
  const random = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnopqrstuvwxyz2345678'[b & 31]).join('');

  // One service: just enough MQTT 3.1.1 to subscribe to a topic and publish to it, redialling for as long as the table is open.
  function dialUp({ url, user, pass }, topic, will, on) {
    let ws = null, ready = false, waiting = 0, tries = 0, timer = 0, buf = none, ended = false;
    const write = bytes => { if (ws?.readyState !== 1) return; ws.send(bytes); waiting ||= Date.now(); };
    const drop = () => { const s = ws, was = ready; ws = null; ready = false; waiting = 0; buf = none; clearTimeout(timer); try { s?.close(); } catch { /* already gone */ } if (ended) return; timer = setTimeout(dial, Math.min(15000, 800 * 2 ** tries++)); if (was) on.link(); };
    function dial() {
      clearTimeout(timer); if (ended) return; let s; waiting = Date.now(); try { s = ws = new WebSocket(url, 'mqtt'); } catch { return drop(); } s.binaryType = 'arraybuffer';
      s.onopen = () => { if (s === ws) write(packet(0x10, field('MQTT'), [4, 0x06 | (user ? 0xc0 : 0)], word(120), field('sundial' + random(12)), field(topic), field(will), ...(user ? [field(user), field(pass)] : []))); };
      s.onmessage = e => { if (s !== ws) return; waiting = 0; buf = join(buf, new Uint8Array(e.data)); read(); };
      s.onclose = s.onerror = () => { if (s === ws) drop(); };
    }
    function read() {
      while (ws && buf.length > 1) {
        let size = 0, i = 1, shift = 0, b; do { if (i >= buf.length) return; if (i > 4) return drop(); b = buf[i++]; size += (b & 127) * 2 ** shift; shift += 7; } while (b & 128);
        if (size > 65536) return drop(); if (buf.length < i + size) return; const head = buf[0], body = buf.slice(i, i + size); buf = buf.slice(i + size);
        if (head >> 4 === 2) { if (body[1] !== 0) return drop(); write(packet(0x82, word(1), field(topic), [0])); }
        else if (head >> 4 === 9) { if (body[2] & 128) return drop(); ready = true; tries = 0; on.link(true); }
        else if (head >> 4 === 3) { const at = 2 + body[0] * 256 + body[1] + (head & 6 ? 2 : 0); if (at <= body.length) on.message(body.slice(at)); }
      }
    }
    dial();
    return {
      ready: () => ready, drop, publish(bytes) { if (ready) write(packet(0x30, field(topic), bytes)); },
      check() { if (waiting && Date.now() - waiting > DEAD) drop(); },      // our own messages come back too, so silence means a dead line
      nudge() { if (!ws && !ended) { tries = 0; dial(); } },
      end(bye) { this.publish(bye); if (ready) write(new Uint8Array([0xe0, 0])); ended = true; drop(); },
    };
  }

  /* A browser keeps its own SHA-256 and AES-GCM from pages it does not count as secure: a plain http address, or a file shown inside
     another app. For those pages the same two are written out here. They give byte for byte what the built-in ones give, so the two
     kinds of page can play each other. */
  const soft = (() => {
    const K = Uint32Array.from('428a2f9871374491b5c0fbcfe9b5dba53956c25b59f111f1923f82a4ab1c5ed5d807aa9812835b01243185be550c7dc372be5d7480deb1fe9bdc06a7c19bf174e49b69c1efbe47860fc19dc6240ca1cc2de92c6f4a7484aa5cb0a9dc76f988da983e5152a831c66db00327c8bf597fc7c6e00bf3d5a7914706ca63511429296727b70a852e1b21384d2c6dfc53380d13650a7354766a0abb81c2c92e92722c85a2bfe8a1a81a664bc24b8b70c76c51a3d192e819d6990624f40e3585106aa07019a4c1161e376c082748774c34b0bcb5391c0cb34ed8aa4a5b9cca4f682e6ff3748f82ee78a5636f84c878148cc7020890befffaa4506cebbef9a3f7c67178f2'.match(/.{8}/g), h => parseInt(h, 16));
    function sha256(bytes) {
      const H = Uint32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19), n = bytes.length, data = new Uint8Array(((n + 8 >> 6) + 1) * 64), view = new DataView(data.buffer), w = new Uint32Array(64);
      data.set(bytes); data[n] = 128; view.setUint32(data.length - 4, n * 8); const rot = (x, k) => (x >>> k) | (x << (32 - k));
      for (let at = 0; at < data.length; at += 64) {
        for (let i = 0; i < 16; i++) w[i] = view.getUint32(at + i * 4);
        for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + (rot(x, 7) ^ rot(x, 18) ^ (x >>> 3)) + w[i - 7] + (rot(y, 17) ^ rot(y, 19) ^ (y >>> 10)); }
        let [a, b, c, d, e, f, g, h] = H;
        for (let i = 0; i < 64; i++) { const t = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, u = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0; h = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0; }
        [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] += v; });
      }
      const out = new Uint8Array(32), to = new DataView(out.buffer); H.forEach((v, i) => to.setUint32(i * 4, v)); return out;
    }
    // AES with a 256-bit key, forwards only, which is all that GCM asks for. The table of substitutions is worked out rather than typed in.
    const S = new Uint8Array(256), double = x => ((x << 1) ^ (x & 128 ? 0x1b : 0)) & 255;
    { let p = 1, q = 1; const turn = (x, k) => ((x << k) | (x >> (8 - k))) & 255; do { p = (p ^ (p << 1) ^ (p & 128 ? 0x1b : 0)) & 255; q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; S[p] = q ^ turn(q, 1) ^ turn(q, 2) ^ turn(q, 3) ^ turn(q, 4) ^ 0x63; } while (p !== 1); S[0] = 0x63; }
    function aes(key) {
      const w = new Uint8Array(240); w.set(key);
      for (let i = 32, round = 1; i < 240; i += 4) { let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]]; if (i % 32 === 0) { t = [S[t[1]] ^ round, S[t[2]], S[t[3]], S[t[0]]]; round = double(round); } else if (i % 32 === 16) t = t.map(b => S[b]); for (let k = 0; k < 4; k++) w[i + k] = w[i - 32 + k] ^ t[k]; }
      return block => {
        const s = Uint8Array.from(block), t = new Uint8Array(16), add = r => { for (let i = 0; i < 16; i++) s[i] ^= w[r * 16 + i]; }; add(0);
        for (let r = 1; r <= 14; r++) {
          for (let i = 0; i < 16; i++) t[i] = S[s[(i + (i & 3) * 4) & 15]];  // substitute, and shift the rows
          if (r === 14) s.set(t); else for (let c = 0; c < 16; c += 4) { const a = t[c], b = t[c + 1], d = t[c + 2], e = t[c + 3], all = a ^ b ^ d ^ e; s[c] = a ^ all ^ double(a ^ b); s[c + 1] = b ^ all ^ double(b ^ d); s[c + 2] = d ^ all ^ double(d ^ e); s[c + 3] = e ^ all ^ double(e ^ a); }  // mix the columns
          add(r);
        }
        return s;
      };
    }
    // GCM with a 12-byte starting value. Sealing takes the text and gives the sealed text with a 16-byte tag after it; opening takes those and gives the text, or fails if anything was changed.
    function gcm(cipher, iv, input, opening) {
      const n = input.length - (opening ? 16 : 0); if (n < 0) throw new Error('too short to be sealed');
      const out = new Uint8Array(opening ? n : n + 16), count = new Uint8Array(16); count.set(iv); count[15] = 1; const mask = cipher(count);
      for (let at = 0; at < n; at += 16) { for (let k = 15; k > 11; k--) { count[k]++; if (count[k]) break; } const pad = cipher(count), end = Math.min(n, at + 16); for (let i = at; i < end; i++) out[i] = input[i] ^ pad[i - at]; }
      // The tag: the sealed text and its length, folded into 16 bytes by multiplying in the field GCM uses.
      const sealed = opening ? input : out, h = new DataView(cipher(new Uint8Array(16)).buffer), [h0, h1, h2, h3] = [0, 4, 8, 12].map(i => h.getUint32(i)), y = new Uint32Array(4);
      const fold = () => { let z0 = 0, z1 = 0, z2 = 0, z3 = 0, v0 = h0, v1 = h1, v2 = h2, v3 = h3;
        for (let i = 0; i < 128; i++) { if (y[i >> 5] >>> (31 - (i & 31)) & 1) { z0 ^= v0; z1 ^= v1; z2 ^= v2; z3 ^= v3; } const low = v3 & 1; v3 = (v3 >>> 1) | (v2 << 31); v2 = (v2 >>> 1) | (v1 << 31); v1 = (v1 >>> 1) | (v0 << 31); v0 = (v0 >>> 1) ^ (low ? 0xe1000000 : 0); }
        y[0] = z0; y[1] = z1; y[2] = z2; y[3] = z3; };
      for (let at = 0; at < n; at += 16) { for (let i = 0; i < 16 && at + i < n; i++) y[i >> 2] ^= sealed[at + i] << (24 - 8 * (i & 3)); fold(); }
      y[3] ^= n * 8; fold(); let wrong = 0;
      for (let i = 0; i < 16; i++) { const b = mask[i] ^ (y[i >> 2] >>> (24 - 8 * (i & 3)) & 255); if (opening) wrong |= b ^ input[n + i]; else out[n + i] = b; }
      if (wrong) throw new Error('the seal is broken'); return out;
    }
    return { sha256, aes, gcm };
  })();

  async function open(code, { check, changed }) {
    const own = globalThis.crypto?.subtle;                                               // the browser's own tools where it lends them, else the ones above
    const hash = own ? async text => new Uint8Array(await own.digest('SHA-256', enc.encode(text))) : async text => soft.sha256(enc.encode(text));
    const secret = await hash('sundial key ' + code), key = own ? await own.importKey('raw', secret, 'AES-GCM', false, ['encrypt', 'decrypt']) : soft.aes(secret);
    const topic = 'sundial-chess/' + Array.from((await hash('sundial table ' + code)).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
    const seal = async v => { const iv = crypto.getRandomValues(new Uint8Array(12)), text = enc.encode(JSON.stringify(v)); return join(iv, own ? new Uint8Array(await own.encrypt({ name: 'AES-GCM', iv }, key, text)) : soft.gcm(key, iv, text, false)); };
    const unseal = async b => JSON.parse(dec.decode(own ? await own.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)) : soft.gcm(key, b.slice(0, 12), b.slice(12), true)));

    const me = random(12), known = new Map(); let game = null, count = 0, order = 0, ticks = 0, closed = false;
    const bye = await seal({ w: me, bye: 1 }), will = await seal({ w: me, bye: 2 });     // 1: leaving. 2: sent by a service that lost us
    async function send(ask) {
      if (closed) return; if (ask) known.forEach(p => { if (p.here) p.owed ||= Date.now(); });
      const bytes = await seal({ w: me, n: ++count, g: typeof game === 'function' ? game() : game, q: ask ? 1 : 0 }); if (!closed) lines.forEach(l => l.publish(bytes));
    }
    async function message(bytes) {
      let m; try { m = await unseal(bytes); } catch { return; }                            // not from this table
      if (closed || !m || typeof m.w !== 'string' || m.w.length > 24 || m.w === me) return; const p = known.get(m.w);
      if (m.bye === 1) { if (p && !p.left) { const was = p.here; p.left = true; p.here = false; if (was) changed(); } return; }
      if (m.bye === 2) { if (p?.here) { p.owed = Math.min(p.owed || Infinity, Date.now() - SILENT + SOFT); send(true); } return; }  // maybe only one service lost them: ask
      if (!Number.isInteger(m.n) || p?.left || (p && m.n <= p.n)) return;
      if (!p && known.size >= 40) { const old = [...known].find(([, q]) => !q.here); if (!old) return; known.delete(old[0]); }
      const g = check(m.g), news = !p || !p.here || JSON.stringify(g) !== JSON.stringify(p.g);
      known.set(m.w, { n: m.n, g, here: true, left: false, owed: 0, order: p?.order ?? ++order }); if (m.q) send(false); if (news) changed();
    }
    const lines = SERVICES.map(s => dialUp(s, topic, will, { message, link(up) { if (closed) return; if (up) send(true); changed(); } }));
    function tick() {
      lines.forEach(l => l.check()); let lost = false; known.forEach(p => { if (p.here && p.owed && Date.now() - p.owed > SILENT) { p.here = false; p.owed = 0; lost = true; } });
      if (++ticks % ASK === 0) send(true); if (lost) changed();
    }
    const timer = setInterval(tick, TICK), wake = () => { if (globalThis.document?.visibilityState === 'hidden') return; lines.forEach(l => l.nudge()); send(true); }, lost = () => lines.forEach(l => l.drop());
    const events = [[globalThis.document, 'visibilitychange', wake], [globalThis, 'online', wake], [globalThis, 'offline', lost]]; events.forEach(([t, n, f]) => t?.addEventListener?.(n, f));
    return {
      me, connected: () => lines.some(l => l.ready()),
      peers: () => [...known].filter(([, p]) => p.here && p.g).map(([peer, p]) => ({ peer, g: p.g, order: p.order })),
      set(g) { game = g; send(false); },
      close() { if (closed) return; closed = true; clearInterval(timer); events.forEach(([t, n, f]) => t?.removeEventListener?.(n, f)); lines.forEach(l => l.end(bye)); },
    };
  }
  return { open, soft };
})();
export default SundialRoom;
