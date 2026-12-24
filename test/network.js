// Runs before the game in test/two-tabs.html: two frames share one browser, so each gets its own storage, and testNet can pull the plug.
window.AudioContext = window.webkitAudioContext = undefined;  // tests make no sound: the game carries on without an audio device
{ const g = Storage.prototype.getItem, w = Storage.prototype.setItem, prefix = (window.name || 'tab') + ':'; Storage.prototype.getItem = function (k) { return g.call(this, prefix + k); }; Storage.prototype.setItem = function (k, v) { return w.call(this, prefix + k, v); }; }
{ const Real = window.WebSocket, live = new Set(); let blocked = () => false;
  window.WebSocket = class extends Real { constructor(url, p) { super(blocked(url) ? 'wss://localhost:1/' : url, p); live.add(this); this.addEventListener('close', () => live.delete(this)); } };
  window.testNet = { cut(match = () => true) { blocked = match; live.forEach(s => { if (match(s.url)) s.close(); }); }, mend() { blocked = () => false; }, open: () => [...live].filter(s => s.readyState === 1).map(s => new URL(s.url).host) }; }
