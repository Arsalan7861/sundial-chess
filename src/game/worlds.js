/* Worlds: the same board, somewhere else. Plain data, so that the start screen can use it without the scene.
   A world is a sky for every hour, the stone, the two sets of pieces, what floats on the water and what drifts in the air.
   sky: hour, zenith, middle, horizon, light, light strength, fill strength. tiles: light, dark, roughness. rim: colour, metalness,
   roughness. finish: roughness and metalness of White's and Black's pieces. sea: a colour the water leans to, and how far.
   night: how dark it always is (left out, it follows the hour). */
const SEA = [
  [0, '#0a0f33', '#1b2a5c', '#3c4f86', '#a9c2ff', 2.7, .85], [3.6, '#10163f', '#33366f', '#6a5a90', '#a9b8ff', 2.6, .85], [4.7, '#26316f', '#8a5a8c', '#e58b86', '#ffb09a', 2.5, .95],
  [6, '#3f63ad', '#d995a4', '#ffc49a', '#ffb884', 3.1, .7], [8, '#3d86c8', '#9cc6de', '#ffe3c2', '#ffe2ba', 3.3, .72], [12, '#2b7cc2', '#7fbfe0', '#e2f2ee', '#fff6e6', 3.5, .8], [15, '#3480c0', '#9cc9dc', '#f7e8c6', '#ffe9c4', 3.3, .75],
  [17, '#41579f', '#dd9086', '#ffcb86', '#ffbf7c', 3.1, .65], [18.6, '#2c2f74', '#b4486f', '#ff7a52', '#ff9a68', 2.8, .85], [19.5, '#1a2058', '#6a3a76', '#c75a72', '#e0a4c0', 2.6, 1.0], [21, '#0e1440', '#2a3168', '#5b5688', '#a9bcff', 2.6, .9], [24, '#0a0f33', '#1b2a5c', '#3c4f86', '#a9c2ff', 2.7, .85],
];

export const WORLDS = {
  sundial: { sky: SEA, accent: '#f6b02c',
    stone: '#a89e8c', ring: ['#39625e', '#eef2e8'], ink: '#231d18', tiles: ['#c6bfae', '#2f6b64', .55], rim: ['#b98a3e', .85, .38], hand: '#ffb52e',
    coat: ['#ece7dc', '#341a30'], finish: [[.5, 0], [.3, 0]], lamp: ['#ffb347', '#ff4d3a'], trim: '#f0c47c', sea: ['#000000', 0], mark: '#ffc545', dust: '#d9a860', tune: 'still' },
  aurora: { night: 1, moonlit: true, stars: 1.7, aurora: 1, accent: '#8fe3d0',
    sky: [[0, '#040a22', '#0a1a3c', '#16385a', '#b8d4ff', 2.7, .9], [8, '#050c28', '#0d2146', '#1d4a68', '#c4dcff', 2.8, .95], [13, '#07123a', '#12305a', '#2f6f86', '#d0e6ff', 2.9, 1], [19, '#050c28', '#0d2146', '#1d4a68', '#c4dcff', 2.8, .95], [24, '#040a22', '#0a1a3c', '#16385a', '#b8d4ff', 2.7, .9]],
    stone: '#aebfc9', ring: ['#1d3454', '#dbeaf2'], ink: '#14263c', tiles: ['#d3e3ea', '#34608c', .2], rim: ['#a9bccb', .9, .22], hand: '#8ff0ff',
    coat: ['#eef6fa', '#16233f'], finish: [[.18, 0], [.26, .55]], lamp: ['#7fe9ff', '#8dffb0'], trim: '#dfe7ee', sea: ['#03101f', .4], floats: 'floe', air: 'snow', mark: '#4ff0d2', dust: '#e6f6ff', tune: 'aurora' },
  ember: { night: .85, stars: 0, sun: .55, lava: 1, accent: '#ff8f4d',
    sky: [[0, '#0c0506', '#2a0b0a', '#7a210c', '#ff9c6e', 2.5, .85], [9, '#140708', '#3b100c', '#a8370f', '#ffb07a', 2.7, .9], [15, '#1a090a', '#4a140d', '#c94a12', '#ffb884', 2.8, .95], [21, '#0f0607', '#30100c', '#8a260d', '#ffa070', 2.6, .85], [24, '#0c0506', '#2a0b0a', '#7a210c', '#ff9c6e', 2.5, .85]],
    stone: '#4b4243', ring: ['#241c1d', '#f0b080'], ink: '#e8c7a6', tiles: ['#b5a596', '#8a3d22', .6], rim: ['#3b3233', .7, .45], hand: '#ff7a2a',
    coat: ['#eadfce', '#17131a'], finish: [[.55, 0], [.07, 0]], lamp: ['#ffb040', '#ff4a1c'], trim: '#e09060', sea: ['#120404', .6], floats: 'rock', air: 'sparks', mark: '#ffd84a', dust: '#ff8a3a', tune: 'ember' },
  lotus: { sky: SEA, tint: [['#7fb89a', .2], ['#cfe6c6', .28], ['#ffe7d8', .22]], accent: '#f4a9b8',
    stone: '#a3a78f', ring: ['#3f5f47', '#f1efdc'], ink: '#26301f', tiles: ['#ece2cb', '#4f9a74', .3], rim: ['#6b3a2a', .1, .45], hand: '#ffd36a',
    coat: ['#f4f0e8', '#5a1d26'], finish: [[.16, 0], [.2, 0]], lamp: ['#ffd27a', '#ff8fb0'], trim: '#e8c069', sea: ['#1b5a48', .5], floats: 'pad', air: 'flies', mark: '#ff6f9c', dust: '#f7b6cc', tune: 'lotus' },
};
export const worldOf = key => Object.hasOwn(WORLDS, key ?? '') ? key : 'sundial';

/* The sky is scenery: twenty minutes go by with every move. */
export const hourAt = plies => 8 + plies / 3;
export const sectorOf = t => Math.floor((((t % 24) + 19) % 24) / 3);
export const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const nightAt = (key, t) => { const h = ((t % 24) + 24) % 24; return WORLDS[key].night ?? (h < 12 ? 1 - smooth(h, 4.4, 6.3) : smooth(h, 17.8, 19.8)); };

// A colour a third of the way to white, mixed as light mixes.
export const lighter = hex => { const line = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, back = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055; return '#' + [1, 3, 5].map(i => Math.round(255 * back(line(parseInt(hex.slice(i, i + 2), 16) / 255) * .7 + .3)).toString(16).padStart(2, '0')).join(''); };
