// Runs before the game in test/no-speaker.html: sound is made as it is for a player, but sent to no device, so a test can measure it in silence.
// If the browser cannot do that, no sound is made at all.
{ const Real = window.AudioContext, join = AudioNode.prototype.connect; window.webkitAudioContext = undefined;
  window.AudioContext = Real && class extends Real {
    constructor() { super({ sinkId: { type: 'none' } }); if (this.sinkId?.type !== 'none') { this.close(); throw new Error('this browser cannot send sound to no device'); } this.tap = this.createAnalyser(); this.tap.fftSize = 8192; window.testSound = this; } };
  AudioNode.prototype.connect = function (to, ...rest) { if (to === this.context.destination && this.context.tap && this !== this.context.tap) join.call(this, this.context.tap); return join.call(this, to, ...rest); }; }
