import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const S = globalThis.Sundial ?? Sundial, $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, easeOut = t => 1 - (1 - t) ** 3;
let W = SundialWords[document.documentElement.lang];                       // the words of the player's language
const sqName = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
const PI = Math.PI, H = PI / 12;

/* ---------- The sky is scenery: twenty minutes go by with every move ---------- */
const hourAt = plies => 8 + plies / 3;
const shadowAngle = t => (t - 6) * H;                                       // clockwise from west
const stretchAt = t => 1 + .4 * Math.sin((t - 12) * H) ** 2;                // shadow length for a piece one unit tall
const sectorOf = t => Math.floor((((t % 24) + 19) % 24) / 3);

// hour, zenith, middle, horizon, light, light strength, fill strength
const SEA = [
  [0, '#0a0f33', '#1b2a5c', '#3c4f86', '#a9c2ff', 2.7, .85], [3.6, '#10163f', '#33366f', '#6a5a90', '#a9b8ff', 2.6, .85], [4.7, '#26316f', '#8a5a8c', '#e58b86', '#ffb09a', 2.5, .95],
  [6, '#3f63ad', '#d995a4', '#ffc49a', '#ffb884', 3.1, .7], [8, '#3d86c8', '#9cc6de', '#ffe3c2', '#ffe2ba', 3.3, .72], [12, '#2b7cc2', '#7fbfe0', '#e2f2ee', '#fff6e6', 3.5, .8], [15, '#3480c0', '#9cc9dc', '#f7e8c6', '#ffe9c4', 3.3, .75],
  [17, '#41579f', '#dd9086', '#ffcb86', '#ffbf7c', 3.1, .65], [18.6, '#2c2f74', '#b4486f', '#ff7a52', '#ff9a68', 2.8, .85], [19.5, '#1a2058', '#6a3a76', '#c75a72', '#e0a4c0', 2.6, 1.0], [21, '#0e1440', '#2a3168', '#5b5688', '#a9bcff', 2.6, .9], [24, '#0a0f33', '#1b2a5c', '#3c4f86', '#a9c2ff', 2.7, .85],
];
/* ---------- Worlds: the same board, somewhere else ----------
   A world is a sky for every hour, the stone, the two sets of pieces, what floats on the water and what drifts in the air.
   tiles: light, dark, roughness. rim: colour, metalness, roughness. finish: roughness and metalness of White's and Black's pieces.
   sea: a colour the water leans to, and how far. night: how dark it always is (left out, it follows the hour). */
const skyRows = rows => rows.map(([h, ...r]) => ({ h, c: r.slice(0, 4).map(x => new THREE.Color(x)), light: r[4], fill: r[5] })), blend = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const THEMES = {
  sundial: { key: 'sundial', sky: skyRows(SEA), accent: '#f6b02c',
    stone: '#a89e8c', ring: ['#39625e', '#eef2e8'], ink: '#231d18', tiles: ['#c6bfae', '#2f6b64', .55], rim: ['#b98a3e', .85, .38], hand: '#ffb52e',
    coat: ['#ece7dc', '#341a30'], finish: [[.5, 0], [.3, 0]], lamp: ['#ffb347', '#ff4d3a'], trim: '#f0c47c', sea: ['#000000', 0], mark: '#ffc545', dust: '#d9a860', tune: 'still' },
  aurora: { key: 'aurora', night: 1, moonlit: true, stars: 1.7, aurora: 1,
    sky: skyRows([[0, '#040a22', '#0a1a3c', '#16385a', '#b8d4ff', 2.7, .9], [8, '#050c28', '#0d2146', '#1d4a68', '#c4dcff', 2.8, .95], [13, '#07123a', '#12305a', '#2f6f86', '#d0e6ff', 2.9, 1], [19, '#050c28', '#0d2146', '#1d4a68', '#c4dcff', 2.8, .95], [24, '#040a22', '#0a1a3c', '#16385a', '#b8d4ff', 2.7, .9]]), accent: '#8fe3d0',
    stone: '#aebfc9', ring: ['#1d3454', '#dbeaf2'], ink: '#14263c', tiles: ['#d3e3ea', '#34608c', .2], rim: ['#a9bccb', .9, .22], hand: '#8ff0ff',
    coat: ['#eef6fa', '#16233f'], finish: [[.18, 0], [.26, .55]], lamp: ['#7fe9ff', '#8dffb0'], trim: '#dfe7ee', sea: ['#03101f', .4], floats: 'floe', air: 'snow', mark: '#4ff0d2', dust: '#e6f6ff', tune: 'aurora' },
  ember: { key: 'ember', night: .85, stars: 0, sun: .55, lava: 1,
    sky: skyRows([[0, '#0c0506', '#2a0b0a', '#7a210c', '#ff9c6e', 2.5, .85], [9, '#140708', '#3b100c', '#a8370f', '#ffb07a', 2.7, .9], [15, '#1a090a', '#4a140d', '#c94a12', '#ffb884', 2.8, .95], [21, '#0f0607', '#30100c', '#8a260d', '#ffa070', 2.6, .85], [24, '#0c0506', '#2a0b0a', '#7a210c', '#ff9c6e', 2.5, .85]]), accent: '#ff8f4d',
    stone: '#4b4243', ring: ['#241c1d', '#f0b080'], ink: '#e8c7a6', tiles: ['#b5a596', '#8a3d22', .6], rim: ['#3b3233', .7, .45], hand: '#ff7a2a',
    coat: ['#eadfce', '#17131a'], finish: [[.55, 0], [.07, 0]], lamp: ['#ffb040', '#ff4a1c'], trim: '#e09060', sea: ['#120404', .6], floats: 'rock', air: 'sparks', mark: '#ffd84a', dust: '#ff8a3a', tune: 'ember' },
  lotus: { key: 'lotus',
    sky: skyRows(SEA.map(([h, a, b, c, d, l, f]) => [h, blend(a, '#7fb89a', .2), blend(b, '#cfe6c6', .28), blend(c, '#ffe7d8', .22), d, l, f])), accent: '#f4a9b8',
    stone: '#a3a78f', ring: ['#3f5f47', '#f1efdc'], ink: '#26301f', tiles: ['#ece2cb', '#4f9a74', .3], rim: ['#6b3a2a', .1, .45], hand: '#ffd36a',
    coat: ['#f4f0e8', '#5a1d26'], finish: [[.16, 0], [.2, 0]], lamp: ['#ffd27a', '#ff8fb0'], trim: '#e8c069', sea: ['#1b5a48', .5], floats: 'pad', air: 'flies', mark: '#ff6f9c', dust: '#f7b6cc', tune: 'lotus' },
};
let theme = THEMES.sundial;
const skyAt = (t, out = { c: [0, 1, 2, 3].map(() => new THREE.Color()) }) => {
  const h = ((t % 24) + 24) % 24; const SKY = theme.sky; let i = 0; while (SKY[i + 1].h < h) i++;
  const a = SKY[i], b = SKY[i + 1], f = (h - a.h) / (b.h - a.h);
  a.c.forEach((c, k) => out.c[k].lerpColors(c, b.c[k], f)); out.light = lerp(a.light, b.light, f); out.fill = lerp(a.fill, b.fill, f);
  out.night = theme.night ?? (h < 12 ? 1 - THREE.MathUtils.smoothstep(h, 4.4, 6.3) : THREE.MathUtils.smoothstep(h, 17.8, 19.8)); return out;
};
const inkOn = c => c.r * .2126 + c.g * .7152 + c.b * .0722 > .2 ? '#16202c' : '#ffffff';

/* ---------- Renderer and scene ---------- */
const canvas = $('view'), stage = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, .1, 2000);
const U = { zenith: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 }, time: { value: 0 }, eclipse: { value: 0 }, stars: { value: 1 }, sunOn: { value: 1 }, starry: { value: 1 }, aurora: { value: 0 }, mark: { value: new THREE.Color() } };
const NOISE = `float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.;a*=.5;}return s;}`;

// The sky is painted twice: round the world, on the inside of a dome, and flat, as a panorama (PANORAMA) from which the
// light that the stones and pieces mirror is made.
const FLAT = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const SKY = `#ifdef PANORAMA
  varying vec2 vUv;uniform vec3 ground;
  #else
  varying vec3 vDir;
  #endif
  uniform vec3 zenith,mid,low,glow,sunDir,moonDir;uniform float night,time,eclipse,stars,sunOn,starry,aurora;${NOISE}
  void main(){
  #ifdef PANORAMA
    float lon=(vUv.x-.5)*6.2831853,lat=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));
  #else
    vec3 d=normalize(vDir);
  #endif
    float y=max(d.y,0.);
    vec3 c=mix(low,mid,smoothstep(0.,.2,y));c=mix(c,zenith,smoothstep(.12,.75,y));
    float s=max(dot(d,sunDir),0.),up=smoothstep(-.12,.02,sunDir.y);
    c+=glow*(pow(s,10.)*.32+pow(s,90.)*.6)*up*(1.-eclipse)*sunOn;
    vec2 q=d.xz/(y+.18);float cl=fbm(q*vec2(.9,2.3)+vec2(time*.006,0.));cl=smoothstep(.5,.86,cl)*smoothstep(.02,.16,y)*(1.-smoothstep(.5,.95,y));
    c=mix(c,mix(low*1.12,glow,.28*pow(s,3.)),cl*mix(.6,.16,night));
    if(stars*starry*max(night,eclipse)>0.){vec2 st=vec2(atan(d.z,d.x)*60.,asin(clamp(d.y,-1.,1.))*60.);vec2 id=floor(st);vec2 o=fract(st)-.5-(vec2(hash(id),hash(id+7.))-.5)*.6;
      float star=stars*step(.93,hash(id+3.))*smoothstep(.02+.1*hash(id+11.),.0,length(o))*(.5+.5*sin(time*1.4+hash(id)*40.));c+=star*max(night,eclipse*.8)*smoothstep(.03,.3,y)*1.3*starry;}
    c=mix(c,c*vec3(.2,.15,.3)+vec3(.05,.008,.03)*exp(-y*5.)*night,eclipse);
    float sd=acos(clamp(dot(d,sunDir),-1.,1.)),disc=smoothstep(.052,.047,sd);
    c=mix(c,glow*4.5+vec3(1.4,1.,.5),disc*up*(1.-eclipse)*sunOn);
    if(eclipse>0.){float corona=exp(-max(sd-.05,0.)*26.)*(.75+.5*fbm(vec2(atan(d.y-sunDir.y,d.x-sunDir.x+d.z-sunDir.z)*5.,time*.3)));
      c=mix(c+vec3(1.,.86,.7)*corona*2.2*eclipse*up,vec3(.004,.002,.012),disc*eclipse*up);}
    if(aurora>0.){vec2 a=d.xz/(y+.3);float w=fbm(vec2(a.x*.9+time*.012,a.y*.35-time*.006)),veil=smoothstep(.42,.8,w)*smoothstep(.02,.22,y)*(1.-smoothstep(.45,.82,y)),rays=.5+.5*fbm(vec2(a.x*9.+w*6.,time*.08));
      c+=mix(vec3(.12,1.,.5),vec3(.55,.3,1.),smoothstep(.4,.85,y+.25*w-.1))*veil*rays*aurora*1.15*(1.-eclipse*.7);}
    if(night>0.){float md=acos(clamp(dot(d,moonDir),-1.,1.)),m=smoothstep(.05,.047,md)*smoothstep(-.08,.04,moonDir.y);
      c+=(vec3(1.,.12,.05)*exp(-md*7.)*.5*eclipse+vec3(.5,.62,1.)*exp(-md*11.)*.34)*night;
      if(m>0.){float f=fbm(d.xy*34.);c=mix(c,mix(vec3(1.5,1.6,1.8)*(.62+.5*f),vec3(1.7,.26,.1)*(.55+.7*f),eclipse),m*night);}}
    
  #ifdef PANORAMA
    if(d.y<-.051)c=ground;
  #endif
    gl_FragColor=vec4(c,1.);}`;
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U,
  vertexShader: `varying vec3 vDir;void main(){vec4 w=modelMatrix*vec4(position,1.);vDir=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`, fragmentShader: SKY });
const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), skyMat); dome.renderOrder = 1; scene.add(dome);  // drawn after the solid things, so that the sky behind them is never worked out
// What the stones and pieces mirror: the sky as a small panorama (one step), softened by three.js into the texture that
// its materials read. Asked for in one go, the softening is some seventeen steps on one frame and makes that frame late;
// so after the first time it is asked for one level at a time, a level a frame. That uses parts of three.js that are not
// promised to stay (the version is fixed in this page); if they are not there, it is done in one go as before.
const pano = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false }); pano.texture.wrapS = THREE.RepeatWrapping;
const skyFlat = new THREE.ShaderMaterial({ defines: { PANORAMA: 1 }, uniforms: { ...U, ground: { value: new THREE.Color() } }, vertexShader: FLAT, fragmentShader: SKY, depthTest: false, depthWrite: false });
const pmrem = new THREE.PMREMGenerator(renderer), piecewise = ['_textureToCubeUV', '_blur', '_cleanup'].every(k => typeof pmrem[k] === 'function');
const AXES = (P => [[-P, 1 / P, 0], [P, 1 / P, 0], [-1 / P, 0, P], [1 / P, 0, P], [0, P, -1 / P], [0, P, 1 / P], [-1, 1, -1], [1, 1, -1], [-1, 1, 1], [1, 1, 1]].map(a => new THREE.Vector3(...a)))((1 + Math.sqrt(5)) / 2);
let envRT = null;
const light = new THREE.DirectionalLight(0xffffff, 3); light.castShadow = true; light.shadow.mapSize.set(2048, 2048); light.shadow.radius = 2.2; light.shadow.bias = -.0004; light.shadow.normalBias = .018;
Object.assign(light.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 60 }); scene.add(light, light.target);
const fill = new THREE.HemisphereLight(0xffffff, 0x445566, .6); scene.add(fill);

/* Still water that mirrors everything above it */
const water = new Reflector(new THREE.CircleGeometry(880, 64), { textureWidth: 1024, textureHeight: 1024, clipBias: .001, multisample: 0, shader: { name: 'Water',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, lava: { value: 0 }, deep: { value: new THREE.Color() }, low: { value: new THREE.Color() } },
  vertexShader: `uniform mat4 textureMatrix;varying vec4 vUv;varying vec3 vW;void main(){vUv=textureMatrix*vec4(position,1.);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform vec3 color,deep,low;uniform sampler2D tDiffuse;uniform float time,lava;varying vec4 vUv;varying vec3 vW;${NOISE}
  float h(vec2 p){return fbm(p*.55+vec2(time*.05,time*.03))+.5*fbm(p*1.7-vec2(time*.06,-time*.04));}
  void main(){vec3 v=cameraPosition-vW;float dist=length(v);v/=dist;float e=.06;vec2 p=vW.xz;float a=h(p);vec2 n=vec2(h(p+vec2(e,0.))-a,h(p+vec2(0.,e))-a)/e;
    float near=1./(1.+dist*.03);vec2 uv=vUv.xy/vUv.w+n*vec2(.02,.024)*near;vec3 r=texture2D(tDiffuse,uv).rgb;
    float f=pow(1.-clamp(dot(normalize(vec3(-n.x*.12,1.,-n.y*.12)),v),0.,1.),2.4);
    vec3 c=mix(deep,r,mix(.5,1.,f));
    float ring=length(p);c*=mix(1.,.8,smoothstep(8.6,7.4,ring));
    if(lava>0.){float far=smoothstep(50.,240.,dist);vec2 q=p*.16+vec2(time*.006,-time*.004);float cr=abs(fbm(q)-.5)+.5*abs(fbm(q*2.7+5.)-.5),hot=smoothstep(.11,0.,cr)*(1.-far);
      c=mix(c*.45,vec3(2.4,.6,.08)*(.7+.3*sin(time*.7+fbm(q*3.)*9.)),hot*lava)+vec3(.55,.1,.015)*far*lava;}
    gl_FragColor=vec4(mix(c,low,smoothstep(160.,800.,dist)*.7),1.);}` } });
// The mirror's camera sees left and right the other way round, so when the picture is shifted sideways the mirror's has to be shifted to the opposite side. Reflected stars only look like scratches.
{ const mirror = water.onBeforeRender; water.onBeforeRender = (...a) => { const veil = U.aurora.value, P = a[2].projectionMatrix.elements; U.stars.value = 0; U.aurora.value = veil * .3; P[8] = -P[8]; mirror.apply(water, a); P[8] = -P[8]; U.stars.value = 1; U.aurora.value = veil; }; }
water.rotation.x = -PI / 2; water.position.y = -1.15; scene.add(water);

/* ---------- Sundial: plinth, hour ring, board ---------- */
const STONE = '#a89e8c', world = new THREE.Group(); scene.add(world);
const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const stoneMat = new THREE.MeshStandardMaterial({ color: STONE, roughness: .82 });
const grain = (mat, scale, amount) => { mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb*=1.+${amount}*(fbm(vWp.xz*${scale}+vWp.y*3.)-.5);`); }; };
grain(stoneMat, '2.6', '.5');
const plinth = new THREE.Mesh(lathe([[0, -1.4], [8.9, -1.4], [8.9, -.86], [8.84, -.8], [8.1, -.8], [8.1, -.52], [8.04, -.46], [7.35, -.46], [7.35, -.1], [7.28, -.03], [0, -.03]], 128), stoneMat);
plinth.geometry = toCreasedNormals(plinth.geometry, .5); plinth.receiveShadow = plinth.castShadow = true; world.add(plinth);

const dial = document.createElement('canvas'); dial.width = dial.height = 2048; const dialTex = new THREE.CanvasTexture(dial); dialTex.colorSpace = THREE.SRGBColorSpace; dialTex.anisotropy = 8;
const dirOf = t => { const a = (t - 6) * H; return [-Math.cos(a), -Math.sin(a)]; };      // hour to a direction on the dial (x, z)
function drawDial() {
  const c = dial.getContext('2d'), R = 1024, k = R / 7.2; c.clearRect(0, 0, 2048, 2048); c.fillStyle = theme.ring[0]; c.fillRect(0, 0, 2048, 2048);
  c.strokeStyle = c.fillStyle = theme.ring[1]; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '74px Marcellus, Palatino, serif';
  for (const r of [5.93, 7.08]) { c.lineWidth = 5; c.beginPath(); c.arc(R, R, r * k, 0, 7); c.stroke(); }
  for (let q = 0; q < 96; q++) { const [x, z] = dirOf(q / 4), big = q % 4 === 0; c.lineWidth = big ? 6 : 3; c.beginPath(); c.moveTo(R + x * 5.93 * k, R + z * 5.93 * k); const r = big ? 6.17 : 6.05; c.lineTo(R + x * r * k, R + z * r * k); c.stroke(); }
  for (let s = 0; s < 8; s++) { const [x, z] = dirOf(4.5 + s * 3); c.lineWidth = 6; c.beginPath(); c.moveTo(R + x * 5.93 * k, R + z * 5.93 * k); c.lineTo(R + x * 7.08 * k, R + z * 7.08 * k); c.stroke(); }
  for (let h = 0; h < 24; h++) { const [x, z] = dirOf(h); c.save(); c.translate(R + x * 6.6 * k, R + z * 6.6 * k); c.rotate(Math.atan2(z, x) + PI / 2); c.fillText(h, 0, 4); c.restore(); }
  dialTex.needsUpdate = true;
}
drawDial(); document.fonts?.load('74px Marcellus').then(drawDial).catch(() => {});
const flat = (mesh, y) => { mesh.rotation.x = -PI / 2; mesh.position.y = y; mesh.receiveShadow = true; world.add(mesh); return mesh; };
flat(new THREE.Mesh(new THREE.RingGeometry(5.86, 7.2, 128, 1), new THREE.MeshStandardMaterial({ map: dialTex, roughness: .42, metalness: .35 })), .004);
let drawMarks; { // file letters and rank numbers, cut into the stone so both players can read them
  const c = document.createElement('canvas'), n = c.width = c.height = 2048, k = n / 9.6, tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const draw = () => { const x = c.getContext('2d'); x.clearRect(0, 0, n, n); x.fillStyle = theme.ink; x.font = `${.34 * k}px Marcellus, Palatino, serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const put = (t, a, b, turn) => { x.save(); x.translate(n / 2 + a * k, n / 2 + b * k); x.rotate(turn); x.fillText(t, 0, 0); x.restore(); };
    for (let i = 0; i < 8; i++) { put('abcdefgh'[i], i - 3.5, 4.47, 0); put('abcdefgh'[i], i - 3.5, -4.47, PI); put(i + 1, -4.45, 3.5 - i, 0); put(i + 1, 4.45, 3.5 - i, PI); } tex.needsUpdate = true; };
  drawMarks = draw; draw(); document.fonts?.load('40px Marcellus').then(draw).catch(() => {});
  flat(new THREE.Mesh(new THREE.PlaneGeometry(9.6, 9.6), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), -.02); }
const hand = new THREE.Mesh(new THREE.ConeGeometry(.17, .42, 3).rotateX(PI / 2).rotateY(0), new THREE.MeshStandardMaterial({ color: '#ffb52e', emissive: '#ff9a10', emissiveIntensity: .7, metalness: .6, roughness: .3 })); world.add(hand);

// 64 tiles. aState = pointer over it, marker, unused, last-move tint
const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(.985, .14, .985), new THREE.MeshStandardMaterial({ roughness: .55 }), 64);
const state = new THREE.InstancedBufferAttribute(new Float32Array(256), 4); state.setUsage(THREE.DynamicDrawUsage); tiles.geometry.setAttribute('aState', state);
tiles.material.onBeforeCompile = sh => { sh.uniforms.uTime = U.time; sh.uniforms.uNight = U.night; sh.uniforms.uMark = U.mark;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aState;varying vec4 vS;varying vec3 vL;varying vec3 vN2;varying vec2 vId;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aState;vL=position;vN2=normal;vId=(instanceMatrix*vec4(0.,0.,0.,1.)).xz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vS;varying vec3 vL;varying vec3 vN2;varying vec2 vId;uniform float uTime,uNight;uniform vec3 uMark;vec3 gMark;${NOISE}\nfloat band(float x,float a,float b){float w=fwidth(x);return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}`)
  .replace('#include <color_fragment>', `#include <color_fragment>\ngMark=vec3(0.);{vec2 p=vL.xz;vec2 g=p+vId*7.3;float v=fbm(g*3.1);diffuseColor.rgb*=.86+.3*v;diffuseColor.rgb*=1.-.14*smoothstep(.03,.0,abs(fbm(g*1.6+9.)-.5));
    if(vN2.y>.5){float e=max(abs(p.x),abs(p.y));vec3 sun=uMark;
      float n=mix(1.,.45,uNight);
      diffuseColor.rgb=mix(diffuseColor.rgb,sun,vS.w*.42);
      gMark+=sun*n*vS.x*(.16+.8*band(e,.42,.475));
      float m=vS.y;
      if(m>1.5&&m<2.5)gMark+=vec3(1.,.13,.07)*n*(.3+.9*band(e,.4,.475));
      else if(m>3.5&&m<4.5){gMark+=sun*n*(.24+.9*band(e,.42,.475));}
      else if(m>4.5)gMark+=vec3(1.,.1,.07)*n*(.35+.9*band(e,.36,.475))*(.75+.25*sin(uTime*4.));}}`)
  .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gMark;'); };
const at = s => new THREE.Vector3((s & 7) - 3.5, 0, 3.5 - (s >> 3));
{ const m = new THREE.Matrix4(), light = new THREE.Color('#c6bfae'), dark = new THREE.Color('#2f6b64'); for (let s = 0; s < 64; s++) { tiles.setMatrixAt(s, m.setPosition(at(s).setY(.0))); tiles.setColorAt(s, ((s & 7) + (s >> 3)) % 2 ? light : dark); } }
tiles.receiveShadow = true; tiles.frustumCulled = false; world.add(tiles);
const TOP = .07;
const rim = new THREE.Mesh(new THREE.BoxGeometry(8.34, .1, 8.34), new THREE.MeshStandardMaterial({ color: '#b98a3e', metalness: .85, roughness: .38 })); rim.position.y = .0; rim.receiveShadow = true; world.add(rim);
const dots0 = { back: new THREE.CircleGeometry(.185, 28), front: new THREE.CircleGeometry(.14, 28) };
// Where the piece in hand may go. Drawn over everything, so a tall piece in front never hides a choice.
const dots = Array.from({ length: 28 }, () => { const g = new THREE.Group(), flatten = (geo, color, opacity, order) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false })); m.rotation.x = -PI / 2; m.renderOrder = order; g.add(m); return m; };
  flatten(dots0.back, '#1a1206', .5, 20); flatten(dots0.front, '#ffc14a', .95, 21); g.visible = false; world.add(g); return g; });
const cursor = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, .02, 1)), new THREE.LineBasicMaterial({ color: 0xffffff })); cursor.visible = false; world.add(cursor);

/* ---------- Pieces: little towers whose windows light at dusk ---------- */
const FIT = [0, [1, 1], [.98, .9], [.98, .84], [1, .92], [.94, .77], [.94, .77]];  // width and height, kept low so nobody hides the pawn in front
const TALL = [0, .95, 1.42, 1.62, 1.32, 2.1, 2.36].map((h, t) => t ? h * FIT[t][1] : 0);
const foot = r => [[0, 0], [r, 0], [r, .06], [r * .97, .09], [r * .84, .11], [r * .84, .16], [r * .8, .19], [r * .7, .21]];
const curve = (a, b, bend, n = 12) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n; return [lerp(a[0], b[0], 1 - (1 - t) ** bend), lerp(a[1], b[1], t)]; });
const ball = (r, y, n = 12, from = -1) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(Math.asin(from), PI / 2, i / n); return [Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r]; });
const collar = (r, y, t = .05) => [[r * .55, y], [r, y + t * .35], [r, y + t * .75], [r * .55, y + t * 1.3]];
function finish(parts) { return mergeGeometries(parts.map(([g, trim, crease = .7]) => { let n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k); n = toCreasedNormals(n, crease); n.setAttribute('trim', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count).fill(trim), 1)); return n; })); }
const move = (g, x, y, z) => g.translate(x, y, z);
function knightHead() {
  const s = new THREE.Shape(); s.moveTo(-.25, .2); s.lineTo(.25, .2);
  s.bezierCurveTo(.27, .4, .1, .5, .09, .66); s.bezierCurveTo(.12, .75, .2, .74, .27, .68); s.bezierCurveTo(.33, .62, .42, .66, .435, .74); s.bezierCurveTo(.45, .84, .36, .92, .29, 1.02);
  s.bezierCurveTo(.24, 1.12, .19, 1.18, .13, 1.22); s.lineTo(.1, 1.4); s.lineTo(-.02, 1.25); s.bezierCurveTo(-.22, 1.18, -.34, .95, -.33, .68); s.bezierCurveTo(-.32, .5, -.22, .4, -.25, .2);
  const g = new THREE.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelThickness: .07, bevelSize: .035, bevelSegments: 5, curveSegments: 14 }); g.translate(0, 0, -.08);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); let k = lerp(1.45, .82, THREE.MathUtils.smoothstep(y, .2, .85)); if (x > .22 && y > .55) k *= .78; if (y > 1.24) k *= .55; p.setZ(i, p.getZ(i) * k); }
  return g;
}
const SHAPE = {
  1: () => finish([[lathe([...foot(.31), ...curve([.21, .21], [.1, .55], 2.2), ...collar(.19, .55), [.09, .625], ...ball(.175, .775, 14, -.86)], 40), 0]]),
  2: () => finish([[lathe([...foot(.35), [.27, .21], [0, .21]], 48), 0], [knightHead(), 0, .55], ...[1, -1].map(z => [move(new THREE.SphereGeometry(.032, 10, 8), .17, 1.0, z * .118), 1])]),
  3: () => finish([[lathe([...foot(.33), ...curve([.23, .21], [.1, .94], 2.4), ...collar(.2, .94), ...collar(.15, 1.02, .04), [.1, 1.08], [.165, 1.16], [.192, 1.24], [.18, 1.32], [.13, 1.42], [.07, 1.5], [.035, 1.53]], 44), 0], [move(new THREE.SphereGeometry(.05, 14, 10), 0, 1.57, 0), 1]]),
  4: () => finish([[lathe([...foot(.36), ...curve([.27, .21], [.2, .86], 1.7), ...collar(.3, .86, .06), [.27, .95], [.29, 1.0], [.29, 1.14], [.2, 1.14], [.2, 1.04], [0, 1.04]], 48), 0], ...Array.from({ length: 6 }, (_, i) => [new THREE.BoxGeometry(.1, .18, .17).translate(.243, 1.22, 0).rotateY(i * PI / 3), 0])]),
  5: () => finish([[lathe([...foot(.38), ...curve([.28, .21], [.115, 1.32], 2.6), ...collar(.24, 1.32, .06), ...collar(.18, 1.42, .045), [.12, 1.5], [.15, 1.62], [.21, 1.76], [.27, 1.86], [.25, 1.9], [.2, 1.86], [.17, 1.88], [.13, 1.96], [.06, 2.0], [0, 2.01]], 52), 0], ...Array.from({ length: 9 }, (_, i) => [new THREE.SphereGeometry(.042, 10, 8).translate(.255, 1.92, 0).rotateY(i * PI * 2 / 9), 1]), [move(new THREE.SphereGeometry(.062, 14, 10), 0, 2.05, 0), 1]]),
};
const kingBody = () => [lathe([...foot(.4), ...curve([.3, .21], [.135, 1.38], 2.6), ...collar(.26, 1.38, .065), ...collar(.2, 1.48, .045), [.14, 1.56], [.17, 1.68], [.235, 1.86], [.25, 1.92], [.22, 1.95], [.17, 1.97], [.1, 2.02], [.05, 2.05], [.03, 2.08]], 52), 0];
SHAPE[6] = () => finish([kingBody(), [move(new THREE.CylinderGeometry(.085, .085, .05, 24).rotateX(PI / 2), 0, 2.21, 0), 1], ...Array.from({ length: 8 }, (_, i) => [move(new THREE.ConeGeometry(.024, .075, 4).translate(0, .13, 0).rotateZ(i * PI / 4), 0, 2.21, 0), 1])]);  // the sun
SHAPE[-6] = () => { const s = new THREE.Shape(); s.absarc(0, 0, .15, -PI * .28, PI * 1.28, true); s.absarc(0, .062, .113, PI * 1.2, -PI * .2, false); return finish([kingBody(), [move(new THREE.ExtrudeGeometry(s, { depth: .04, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -.02), 0, 2.24, 0), 1]]); };  // the moon
const geo = {}; const shapeOf = p => { const k = p === -6 ? -6 : Math.abs(p); return geo[k] ??= SHAPE[k](); };
// window rows: first height, last height, how many around, how many rows
const WINDOWS = { 1: [.3, .42, 6, 1], 2: [0, 0, 0, 0], 3: [.36, .84, 6, 3], 4: [.34, .8, 8, 2], 5: [.38, 1.2, 7, 4], 6: [.38, 1.26, 8, 4] };
const COAT = { 1: new THREE.Color('#ece7dc'), [-1]: new THREE.Color('#341a30') }, LAMP = { 1: new THREE.Color('#ffb347'), [-1]: new THREE.Color('#ff4d3a') }, TRIM = new THREE.Color('#f0c47c');
const idle = {};                                  // materials of pieces that left the board, kept by piece and worn again: preparing a new one stalls the picture
function pieceMaterial(p) {
  const side = Math.sign(p), [rough, metal] = theme.finish[side > 0 ? 0 : 1], worn = idle[p]?.pop();
  if (worn) { worn.color.copy(COAT[side]); worn.roughness = rough; worn.metalness = metal; worn.userData.u.uAim.value = worn.userData.u.uPick.value = 0; return worn; }
  const m = new THREE.MeshStandardMaterial({ color: COAT[side], roughness: rough, metalness: metal });
  const u = m.userData.u = { uAim: { value: 0 }, uLamp: { value: LAMP[side] }, uTrim: { value: TRIM }, uWin: { value: new THREE.Vector4(...WINDOWS[Math.abs(p)]) }, uNight: U.night, uPick: { value: 0 }, uSlit: { value: Math.abs(p) === 3 ? 1 : 0 } };
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float trim;varying float vTrim;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrim=trim;vP=position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vTrim;varying vec3 vP;uniform float uAim,uNight,uPick,uSlit;uniform vec3 uLamp,uTrim;uniform vec4 uWin;float gWin;${NOISE}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\ngWin=0.;
      if(uWin.z>0.){float gap=uWin.w>1.?(uWin.y-uWin.x)/(uWin.w-1.):1.;float row=clamp(floor((vP.y-uWin.x)/gap+.5),0.,uWin.w-1.);float a=atan(vP.z,vP.x)/6.2831853*uWin.z+mod(row,2.)*.5;float r=length(vP.xz);
        float dx=(fract(a)-.5)*6.2831853*r/uWin.z,dy=vP.y-(uWin.x+row*gap);float w=.022,h=.05;float dd=max(abs(dx)-w,dy>h?length(vec2(dx,dy-h))-w:abs(dy)-h);gWin=(1.-smoothstep(-.004,.006,dd))*(1.-vTrim);}
      diffuseColor.rgb*=.92+.16*fbm(vP.xy*9.+vP.z*5.);
      if(uSlit>0.){float q=abs((vP.y-1.27)*.8-vP.x*.75);diffuseColor.rgb*=1.-.8*(1.-smoothstep(.012,.02,q))*step(1.14,vP.y)*step(.03,vP.x);}
      diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,vTrim);diffuseColor.rgb*=1.-gWin*.8;`)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.95,vTrim);roughnessFactor=mix(roughnessFactor,.26,vTrim);')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.6);
      totalEmissiveRadiance+=uLamp*gWin*(.1+2.6*uNight)+vec3(1.,.1,.05)*(fr*1.5+.1)*uAim+vec3(1.,.6,.12)*(fr*1.5+.07)*uPick+uLamp*vTrim*.12*uNight+uNight*fr*vec3(.3,.36,.5)*.5;}`); };
  m.customProgramCacheKey = () => 'piece'; return m;
}
const pieces = new Map();                         // square to mesh
function makePiece(p, s) {
  const mesh = new THREE.Mesh(shapeOf(p), pieceMaterial(p)); mesh.castShadow = mesh.receiveShadow = true; mesh.position.copy(at(s)).setY(TOP); mesh.rotation.y = Math.sign(p) * PI / 2 - (Math.abs(p) === 6 ? Math.sign(p) * PI / 2 : 0) + (Math.abs(p) === 2 ? -.3 : 0);
  const [w, h] = FIT[Math.abs(p)]; mesh.scale.set(w, h, w); mesh.userData = { p, s, busy: false }; world.add(mesh); pieces.set(s, mesh); return mesh;
}
const shelve = mesh => (idle[mesh.userData.p] ??= []).push(mesh.material), dropPiece = mesh => { world.remove(mesh); shelve(mesh); };
const trophies = new THREE.Group(); world.add(trophies);  // taken pieces stand beside the player who took them
function drawTrophies() {
  trophies.children.forEach(shelve); trophies.clear(); const n = { 1: 0, [-1]: 0 };
  const taken = app.game.undo.map(u => u.taken).filter(Boolean).sort((a, b) => Math.abs(b) - Math.abs(a));
  for (const p of taken) { const by = -Math.sign(p), i = n[by]++, m = new THREE.Mesh(shapeOf(p), pieceMaterial(p)); m.userData.p = p; const [w, h] = FIT[Math.abs(p)]; m.scale.set(w, h, w).multiplyScalar(.4); const row = i > 8 ? 1 : 0, k = row ? i - 9 : i; m.position.set((k - (row ? 3 : 4)) * .43, -.03, by * (4.98 + row * .42)); m.rotation.y = -by * PI / 2; m.receiveShadow = true; trophies.add(m); }
}

/* ---------- Sand: what a captured piece becomes ---------- */
const newGrit = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, tall: { value: 1 }, wind: { value: new THREE.Vector3() }, col: { value: new THREE.Color() }, lit: { value: 1 }, px: { value: 1 } },
  vertexShader: `attribute vec4 rnd;uniform float t,tall,px;uniform vec3 wind;varying float vA;void main(){vec3 p=position;float start=(1.-p.y/tall)*.75+rnd.x*.22,k=max(t*2.3-start,0.);
    vec3 q=(modelMatrix*vec4(p,1.)).xyz;q+=wind*k*k*(.45+rnd.y*.9)+vec3(rnd.z-.5,0.,rnd.w-.5)*k*.7;q.y=max(q.y+k*.25*rnd.y-k*k*1.1,.085+rnd.x*.02);vA=1.-smoothstep(1.1,1.75,k);
    vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=(1.6+rnd.w*2.4)*px*18./-v.z;}`,
  fragmentShader: `uniform vec3 col;uniform float lit;varying float vA;void main(){if(length(gl_PointCoord-.5)>.5||vA<=.01)discard;gl_FragColor=vec4(col*lit,vA);}` });
const sands = [], grit = [];                      // the sand that is blowing now, and sand materials waiting for the next capture
function crumble(mesh, wind, { tall = TALL[Math.abs(mesh.userData.p)] / FIT[Math.abs(mesh.userData.p)][1], col = mesh.material.color.clone().lerp(DUST, mesh.userData.p > 0 ? .25 : .3) } = {}) {
  const src = mesh.geometry.attributes.position, n = calm ? 500 : 2600, pos = new Float32Array(n * 3), rnd = new Float32Array(n * 4), a = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const t = Math.floor(Math.random() * src.count / 3) * 3; let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } a.set(0, 0, 0); [1 - u - v, u, v].forEach((w, k) => { a.x += src.getX(t + k) * w; a.y += src.getY(t + k) * w; a.z += src.getZ(t + k) * w; }); a.toArray(pos, i * 3); rnd.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 4));
  const m = grit.pop() ?? newGrit();
  Object.entries({ t: 0, tall, wind, col, lit: 1 - U.night.value * .55, px: renderer.getPixelRatio() * canvas.clientHeight / 900 }).forEach(([k, v]) => { m.uniforms[k].value = v; });
  const pts = new THREE.Points(g, m); mesh.updateWorldMatrix(true, false); mesh.matrixWorld.decompose(pts.position, pts.quaternion, pts.scale); pts.frustumCulled = false; world.add(pts); sands.push(pts);
  return tween(calm ? 500 : 1500, k => { m.uniforms.t.value = k; }, x => x).then(() => { world.remove(pts); g.dispose(); grit.push(m); sands.splice(sands.indexOf(pts), 1); });
}

/* ---------- The sand clock: two glasses on brass axles, behind the board ----------
   The glass of whoever is thinking stands up and runs; the other lies on its side and rests. The sand is one solid shape cut
   by a level surface, and the cut follows gravity, so it slides as the glass swings. */
const sandClock = (() => {
  const all = new THREE.Group(), stand = new THREE.Group(); world.add(all); all.add(stand); all.visible = false;
  const brass = new THREE.MeshStandardMaterial({ color: '#c1913f', metalness: .92, roughness: .3 }), R = .4, C = .46, AXLE = 1.12, bulb = y => { const a = Math.abs(y); return a < .5 ? .034 + (R - .034) * (1 - Math.cos(PI * a / .5)) / 2 : R - .07 * ((a - .5) / .34) ** 2; };
  const skin = (k, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const y = lerp(-.84, .84, i / n); return [Math.max(.012, bulb(y) - k), y]; }), sandGeo = lathe([[0, -.83], ...skin(.02), [0, .83]], 40), glassGeo = lathe(skin(-.012), 48);
  const lid = lathe([[0, -.06], [.44, -.06], [.48, -.035], [.48, .035], [.44, .06], [0, .06]], 48), bar = mergeGeometries([0, 1, 2].map(i => new THREE.CylinderGeometry(.021, .021, 1.72, 10).translate(.435, 0, 0).rotateY(i * PI * 2 / 3 + .55)));
  const put = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  put(new THREE.BoxGeometry(4.3, .12, .5), brass, stand, 0, .0, -.42); put(new THREE.CylinderGeometry(.035, .035, 2.6, 12).rotateZ(PI / 2), brass, stand, 0, AXLE, -.6); put(new THREE.SphereGeometry(.1, 20, 14), brass, stand, 0, AXLE, -.6);
  for (const x of [-1.25, 1.25]) { put(new THREE.CylinderGeometry(.05, .075, AXLE, 14), brass, stand, x, AXLE / 2, -.6); put(new THREE.CylinderGeometry(.05, .05, .2, 14).rotateX(PI / 2), brass, stand, x, AXLE, -.52); }
  const glassMat = new THREE.MeshStandardMaterial({ color: '#eaf6f6', transparent: true, depthWrite: false, roughness: .05, metalness: 0 });
  glassMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{float fr=pow(1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),2.4);vec3 sp=reflectedLight.directSpecular;diffuseColor.a=clamp(.05+.6*fr+max(sp.r,max(sp.g,sp.b))*.8,0.,.95);}\n#include <opaque_fragment>`); };
  const upView = { value: new THREE.Vector3() }, SAND = { 1: new THREE.Color('#f3bd55'), [-1]: new THREE.Color('#c4392d') };
  const cap = f => { if (f <= .002) return -9; if (f >= .998) return R; let a = -1, b = 1; for (let i = 0; i < 18; i++) { const h = (a + b) / 2; if ((h + 1) ** 2 * (2 - h) / 4 < f) a = h; else b = h; } return a * R; };  // how high sand stands in a round bulb
  const glasses = [1, -1].map(side => {
    const x = -side * 1.25, g = new THREE.Group(); g.position.set(x, AXLE, 0); stand.add(g); const u = { uUp: { value: new THREE.Vector2(0, 1) }, uTop: { value: R }, uBot: { value: -9 }, uFlow: { value: 0 }, uHot: { value: 0 }, uNight: U.night, uUpView: upView };
    const mat = new THREE.MeshStandardMaterial({ color: SAND[side], roughness: .95, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;uniform vec2 uUp;uniform float uTop,uBot,uFlow,uHot,uNight;uniform vec3 uUpView;${NOISE}`)
        .replace('#include <clipping_planes_fragment>', `{float s=vP.y>0.?1.:-1.,r=length(vP.xz),lv=s>0.?uTop:uBot;lv+=uFlow*(s>0.?(r-.2)*.45*smoothstep(-.4,-.1,uTop):(.15-r)*.5*smoothstep(-.4,-.2,uBot));if(dot(vP.xy-vec2(0.,s*${C}),uUp)>lv)discard;}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.78+.44*hash(floor(vP.xy*85.)+floor(vP.z*85.)*7.);')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(!gl_FrontFacing)normal=normalize(uUpView);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(.1+.85*uNight)+vec3(1.,.16,.04)*uHot;'); };
    const sand = put(sandGeo, mat, g), shell = put(glassGeo, glassMat, g); shell.castShadow = shell.receiveShadow = false; shell.renderOrder = 6; const coat = new THREE.MeshStandardMaterial({ color: COAT[side], roughness: .35 }); put(lid, coat, g, 0, .9); put(lid, coat, g, 0, -.9); put(bar, brass, g);
    const stream = put(new THREE.CylinderGeometry(.017, .024, 1, 8, 1, true).translate(0, -.5, 0), new THREE.ShaderMaterial({ uniforms: { t: U.time, col: { value: SAND[side] }, n: U.night }, vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;p.x=position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;uniform float t,n;uniform vec3 col;${NOISE}void main(){if(hash(vec2(floor(p.y*44.+t*46.),floor(p.x*120.)))<.3)discard;gl_FragColor=vec4(col*(1.15-.25*n),1.);}` }), g); stream.castShadow = stream.receiveShadow = false;
    const ghost = new THREE.Mesh(sandGeo.toNonIndexed().translate(0, .84, 0), mat); ghost.position.y = -.84; ghost.visible = false; g.add(ghost);
    return { side, g, u, sand, shell, stream, ghost, coat, a: 0, v: 0, want: 0, left: 1, broken: false };
  });
  let size = 0, ran = 0;
  return {
    step(dt) {
      const show = app.limit > 0 && app.mode === 'play' && !above && !(app.over && app.over.why !== 'clock' && document.body.classList.contains('over')); size += ((show ? 1 : 0) - size) * (calm ? 1 : 1 - Math.exp(-dt * 6)); all.visible = size > .01; if (!all.visible) { size = show ? size : 0; glasses.forEach(q => { q.a = q.v = 0; }); ran = 0; return; }
      all.scale.setScalar(Math.max(.001, size)); all.position.set(0, .02, -playSide * 6.3); all.rotation.y = playSide > 0 ? 0 : PI; stand.rotation.x = -.42; stand.scale.x = 1; upView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      const on = running() ? app.game.side : 0; if (on && on !== ran) { sound.clack(); ran = on; } if (!on && !app.over) ran = 0;
      for (const q of glasses) {
        const x = q.side * playSide; q.g.position.x = -x * 1.25; if (!app.out) q.broken = false; q.sand.visible = q.shell.visible = !q.broken;
        q.want = on ? (on === q.side ? 0 : x * PI / 2) : app.over ? q.want : app.paused ? x * PI / 2 : 0; if (calm) q.a = q.want; else for (let k = 0; k < 4; k++) { q.v += ((q.want - q.a) * 130 - q.v * 13) * dt / 4; q.a += q.v * dt / 4; } if (Math.abs(q.v) > .02) wakeShadows = true; q.g.rotation.z = q.a;
        const t = Math.max(0, clockOf(q.side)), f = clamp(t / app.limit), flow = on === q.side && Math.abs(q.a) < .35 && t > 0 ? 1 : 0; q.u.uUp.value.set(Math.sin(q.a), Math.cos(q.a)); q.u.uTop.value = cap(f * .86); q.u.uBot.value = cap((1 - f) * .86); q.u.uFlow.value += (flow - q.u.uFlow.value) * Math.min(1, dt * 7);
        q.u.uHot.value = t < 20000 && !app.out ? (on === q.side ? .28 + .22 * Math.sin(U.time.value * (t < 10000 ? 11 : 6)) : .12) : 0; q.stream.visible = !!flow && !q.broken; q.stream.scale.y = Math.max(.02, C - Math.max(-R, q.u.uBot.value));
      }
    },
    paint() { for (const q of glasses) { SAND[q.side].copy(LAMP[q.side]); q.sand.material.color.copy(SAND[q.side]); q.coat.color.copy(COAT[q.side]); } brass.color.copy(TRIM).multiplyScalar(.82); },
    shatter(side) { const q = glasses.find(q => q.side === side); if (!all.visible || q.broken) return; q.broken = true; sound.shatter(); const a = shadowAngle(view.hour); return crumble(q.ghost, new THREE.Vector3(-Math.cos(a) * .7, 0, playSide * .6), { tall: 1.68, col: SAND[side].clone() }); },
  };
})();

/* ---------- Worlds: what floats on the water and drifts in the air ---------- */
const afloat = new THREE.Group(); scene.add(afloat); let air = null; const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const FLOATS = { // shape, how many, smallest, largest, two colours, roughness, height above the water, thickness
  floe: [() => new THREE.CylinderGeometry(1, 1.07, 1, 7), 46, .9, 3.8, '#e3f0f5', '#b4cfdd', .35, .05, () => .18],
  pad: [() => new THREE.CircleGeometry(1, 22, .3, PI * 2 - .6).rotateX(-PI / 2), 90, .45, 1.3, '#3f7d4c', '#79a655', .5, .012, () => 1],
  rock: [() => new THREE.DodecahedronGeometry(1, 0), 34, .6, 2.8, '#1f1a1b', '#3b2f2d', .8, -.05, s => s * .5] };
const AIR = { // how many, colour, size, rising (+) falling (-) or hovering (0), sway, brightness, height, 1 = only in the dark
  snow: [700, '#ffffff', 2.1, -.03, 1.2, .9, 17, 0], sparks: [260, '#ff7a1a', 2.6, .05, 1.6, 3.4, 11, 0], flies: [120, '#d8ff6a', 3.2, 0, 2.2, 3.2, 3.4, 1] };
const floatMat = [false, true].map(flatShading => new THREE.MeshStandardMaterial({ flatShading })), bloomMat = new THREE.MeshStandardMaterial({ roughness: .5 });
const airMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: calm ? { value: 3 } : U.time, col: { value: new THREE.Color() }, size: { value: 1 }, fall: { value: 0 }, sway: { value: 0 }, high: { value: 1 }, show: { value: 1 }, px: { value: 1 } },
    vertexShader: `attribute vec4 rnd;uniform float t,size,fall,sway,high,px;varying float vA;void main(){float life=fract(rnd.y+t*abs(fall)*(.6+.8*rnd.w)),h=fall<0.?1.-life:fall>0.?life:rnd.y,turn=rnd.x*6.2832,far=2.5+sqrt(rnd.z)*27.;
      vec3 p=vec3(cos(turn)*far,-1.+h*high,sin(turn)*far);p.x+=sin(t*.5+rnd.w*50.)*sway*(.3+h);p.z+=cos(t*.4+rnd.x*50.)*sway*(.3+h);
      if(fall==0.){p.y+=sin(t*.6+rnd.z*40.)*.5;vA=pow(max(sin(t*1.7+rnd.w*60.),0.),6.);}else vA=fall>0.?(1.-life)*smoothstep(0.,.08,life):smoothstep(0.,.1,life);
      vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=min((.6+rnd.w)*size*px*14./max(-v.z,.5),28.*px);}`,
    fragmentShader: `uniform vec3 col;uniform float show;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;gl_FragColor=vec4(col,(1.-d*d)*vA*show);}` });
function scatter() {
  for (const m of [...afloat.children, ...(air ? [air] : [])]) { m.removeFromParent(); m.geometry.dispose(); m.dispose?.(); } air = null;   // the materials stay: each is made once, for every world
  const f = FLOATS[theme.floats], level = water.position.y, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  if (f) { const [geo, n, small, big, c0, c1, rough, lift, thick] = f, rnd = dice(11), mat = floatMat[theme.floats !== 'pad' ? 1 : 0], mesh = new THREE.InstancedMesh(geo(), mat, n), a = new THREE.Color(c0), b = new THREE.Color(c1), spots = []; mat.roughness = rough;
    for (let i = 0; i < n; i++) { const turn = rnd() * PI * 2, far = 10.2 + rnd() ** 1.5 * 46, size = lerp(small, big, rnd() ** 2), p = new THREE.Vector3(Math.cos(turn) * far, level + lift, Math.sin(turn) * far); mesh.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, rnd() * 7), new THREE.Vector3(size, thick(size), size * lerp(.7, 1.3, rnd())))); mesh.setColorAt(i, c.lerpColors(a, b, rnd())); spots.push([p, size]); }
    mesh.frustumCulled = false; afloat.add(mesh);
    if (theme.floats === 'pad') { // a lotus on every fourth leaf: two rings of petals
      const petals = mergeGeometries(Array.from({ length: 13 }, (_, i) => { const inner = i > 7, k = inner ? .62 : 1; return new THREE.SphereGeometry(.5, 6, 5).scale(.36, .1, 1).translate(0, 0, .5).rotateX(inner ? -1.05 : -.42).rotateY((inner ? (i - 8) / 5 : i / 8) * PI * 2 + (inner ? .4 : 0)).scale(k, k, k); }));
      const blooms = new THREE.InstancedMesh(petals, bloomMat, 22); spots.filter((_, i) => i % 4 === 0).slice(0, 22).forEach(([p, size], i) => { const k = size * lerp(.55, .8, rnd()); blooms.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, level + .03, p.z), q.setFromAxisAngle(up, rnd() * 7), new THREE.Vector3(k, k, k))); blooms.setColorAt(i, c.set(rnd() < .3 ? '#fff4f0' : '#f7a8c4')); }); blooms.frustumCulled = false; afloat.add(blooms); } }
  const A = AIR[theme.air]; if (!A) return; const [n, col, size, fall, sway, glow, high, dusk] = A, rnd = dice(5), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('rnd', new THREE.BufferAttribute(new Float32Array(n * 4).map(() => rnd()), 4));
  Object.entries({ col: new THREE.Color(col).multiplyScalar(glow), size, fall, sway, high, show: 1, px: renderer.getPixelRatio() * canvas.clientHeight / 900 }).forEach(([k, v]) => { airMat.uniforms[k].value = v; });
  air = new THREE.Points(g, airMat); air.userData.dusk = dusk; air.frustumCulled = false; scene.add(air);
}
const DUST = new THREE.Color('#d9a860'), SEAC = new THREE.Color(), paintPiece = m => { const side = Math.sign(m.userData.p), [rough, metal] = theme.finish[side > 0 ? 0 : 1]; m.material.color.copy(COAT[side]); m.material.roughness = rough; m.material.metalness = metal; };
function applyTheme(name) {
  theme = THEMES[name] ?? THEMES.sundial; const T = theme, css = document.documentElement.style; css.setProperty('--sun', T.accent); css.setProperty('--sun2', blend(T.accent, '#ffffff', .3)); $('line').textContent = W.lines[T.key];
  stoneMat.color.set(T.stone); rim.material.color.set(T.rim[0]); rim.material.metalness = T.rim[1]; rim.material.roughness = T.rim[2]; hand.material.color.set(T.hand); hand.material.emissive.set(T.hand);
  const light = new THREE.Color(T.tiles[0]), dark = new THREE.Color(T.tiles[1]); for (let s = 0; s < 64; s++) tiles.setColorAt(s, ((s & 7) + (s >> 3)) % 2 ? light : dark); tiles.instanceColor.needsUpdate = true; tiles.material.roughness = T.tiles[2];
  [1, -1].forEach((side, i) => { COAT[side].set(T.coat[i]); LAMP[side].set(T.lamp[i]); }); TRIM.set(T.trim); pieces.forEach(paintPiece); trophies.children.forEach(paintPiece); sandClock.paint();
  U.mark.value.set(T.mark); DUST.set(T.dust); U.sunOn.value = T.sun ?? 1; U.starry.value = T.stars ?? 1; U.aurora.value = T.aurora ?? 0; water.material.uniforms.lava.value = T.lava ?? 0;
  drawDial(); drawMarks(); scatter(); envHour = -99; paintWorld(); if (sound.tune !== tuneNow()) sound.play(tuneNow()); showSound();
}
let fading = 0; function changeTheme(k) { showMenu(''); if (THEMES[k] === theme || !THEMES[k]) return; store.set('theme', k); clearTimeout(fading); canvas.style.opacity = 0; fading = setTimeout(() => { applyTheme(k); canvas.style.opacity = 1; }, calm ? 0 : 260); }

/* ---------- Motion ---------- */
const tweens = new Set();
const tween = (ms, f, e = ease) => new Promise(done => { const t = { start: performance.now(), ms: Math.max(1, ms), f, e, done }; tweens.add(t); });
const stepTweens = now => { for (const t of [...tweens]) { const k = clamp((now - t.start) / t.ms); t.f(t.e(k), k); if (k >= 1) { tweens.delete(t); t.done(); } } };
const wait = ms => tween(ms, () => {});
let wakeShadows = true, sunMoved = false, sunWait = 0, inkNow = '';

const view = { hour: 6, aim: 6, eclipse: 0, inset: 0 };
const sky = skyAt(6), ENV_STEP = .3; let envHour = -99, envEclipse = 0, envDue = 0, envWant = false;
function renewEnv() {
  if (!envDue) { if (!envWant) return; envWant = false; envDue = 1; }
  const levels = pmrem._lodPlanes?.length ?? 0, sig = pmrem._sigmas;
  if (envDue === 1) { skyFlat.uniforms.ground.value.copy(sky.c[2]).multiplyScalar(.35); lay(skyFlat, pano); renderer.setRenderTarget(null); envDue = 2; return; }
  if (!envRT || !piecewise || levels < 2 || !sig) { envRT = pmrem.fromEquirectangular(pano.texture, envRT); scene.environment = envRT.texture; scene.environmentIntensity = .5; envDue = 0; return; }
  renderer.autoClear = false;
  if (envDue === 2) pmrem._textureToCubeUV(pano.texture, envRT);
  else { const i = envDue - 2; pmrem._blur(envRT, i - 1, i, Math.sqrt(sig[i] * sig[i] - sig[i - 1] * sig[i - 1]), AXES[(levels - i - 1) % AXES.length]); }
  renderer.autoClear = true; pmrem._cleanup(envRT); renderer.setRenderTarget(null); envDue = envDue - 2 >= levels - 1 ? 0 : envDue + 1;
}
function paintWorld() {
  const t = view.hour; skyAt(t, sky); const e = view.eclipse;
  U.zenith.value.copy(sky.c[0]); U.mid.value.copy(sky.c[1]); U.low.value.copy(sky.c[2]); U.glow.value.copy(sky.c[3]); U.night.value = sky.night; U.eclipse.value = e;
  const phi = (t - 6) * H, hh = ((t % 24) + 24) % 24, rise = Math.sin((hh - 6) * H), low = .125, sunEl = theme.moonlit ? -1 : lerp(Math.sign(rise) * Math.abs(rise) ** 1.7 * .92 + .045, low, hh > 4.5 && hh < 19.5 ? e : 0), moonEl = lerp(theme.moonlit ? .36 + .2 * rise : Math.sin((hh - 18) * H) * .3 + .05, low, sky.night > .5 ? e : 0);
  U.sunDir.value.set(Math.cos(phi) * Math.cos(sunEl), Math.sin(sunEl), Math.sin(phi) * Math.cos(sunEl)).normalize(); U.moonDir.value.set(Math.cos(phi) * Math.cos(moonEl), Math.sin(moonEl), Math.sin(phi) * Math.cos(moonEl)).normalize();
  const a = shadowAngle(t), el = Math.atan(1 / stretchAt(t)); light.position.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)).multiplyScalar(26);
  light.color.copy(sky.c[3]); light.intensity = sky.light * (1 - e * .72); if (e) light.color.lerp(new THREE.Color(sky.night > .5 ? '#ff3a1a' : '#c9b6ff'), e * .8);
  fill.color.copy(sky.c[1]).lerp(new THREE.Color('#fff'), .25); fill.groundColor.copy(sky.c[2]).multiplyScalar(.5); fill.intensity = sky.fill * (1 - e * .5);
  const wu = water.material.uniforms; wu.deep.value.copy(sky.c[0]).lerp(sky.c[2], .3).multiplyScalar(.62 * (1 - e * .7)).lerp(SEAC.set(theme.sea[0]), theme.sea[1]); if (air) air.material.uniforms.show.value = air.userData.dusk ? sky.night : 1; wu.low.value.copy(sky.c[2]).multiplyScalar(1 - e * .8);
  const [hx, hz] = dirOf(t); hand.position.set(hx * 7.02, .05, hz * 7.02); hand.rotation.y = Math.atan2(-hx, -hz);
  if (Math.abs(t - envHour) > ENV_STEP || Math.abs(e - envEclipse) > .2 || (t === view.aim && !tweens.size && (t !== envHour || e !== envEclipse))) { envHour = t; envEclipse = e; envWant = true; if (!envRT) renewEnv(), renewEnv(); }
  const back = sky.c[1].clone().multiplyScalar(1 - e * .8), ink = inkOn(back); if (ink !== inkNow) { const card = $('intro').style; card.setProperty('--ink', inkNow = ink); card.setProperty('--veil', ink === '#16202c' ? 'transparent' : '#07101ed9'); } sunMoved = true;
}

/* ---------- Camera ---------- */
const orbit = new OrbitControls(camera, canvas); Object.assign(orbit, { enablePan: false, enableDamping: true, dampingFactor: .08, minPolarAngle: .02, maxPolarAngle: 1.42, rotateSpeed: .6 }); orbit.target.set(0, 0, 0);
let above = false;                                 // straight down, like a printed diagram
const slim = () => canvas.clientWidth < 761 || innerWidth < 761, PANEL = 332;  // room the side panel takes on wide screens
const homeView = side => { const a = Math.max(.3, (canvas.clientWidth - (slim() ? 0 : PANEL)) / canvas.clientHeight), half = Math.tan(camera.fov * PI / 360), t = clamp((a - .7) / .5), pol = above ? .02 : lerp(.44, .68, t); return { az: side > 0 ? 0 : PI, pol, dist: clamp(Math.max(lerp(4.85, 6, t) / (half * a), (above ? 5 : lerp(4.6, 5.15, t)) * (timed() ? 1.1 : 1) / half), 13, 60) }; }, timed = () => app.limit > 0 && !above;
const applyCam = c => { camera.position.set(Math.sin(c.az) * Math.sin(c.pol) * c.dist, Math.cos(c.pol) * c.dist, Math.cos(c.az) * Math.sin(c.pol) * c.dist).add(orbit.target); camera.lookAt(orbit.target); };
const readCam = () => { const d = camera.position.clone().sub(orbit.target); return { az: Math.atan2(d.x, d.z), pol: Math.acos(clamp(d.y / d.length(), -1, 1)), dist: d.length() }; };
let flight = 0, flying = false;
function flyTo(c, ms = 1600, look = new THREE.Vector3(0, 0, 0)) { const id = ++flight, a = readCam(), from = orbit.target.clone(); let turn = (c.az - a.az) % (PI * 2); if (turn > PI) turn -= PI * 2; if (turn < -PI) turn += PI * 2; orbit.enabled = false; flying = true; orbit.maxDistance = 90; return tween(calm ? 1 : ms, k => { if (id !== flight) return; orbit.target.lerpVectors(from, look, k); applyCam({ az: a.az + turn * k, pol: lerp(a.pol, c.pol, k), dist: lerp(a.dist, c.dist, k) }); }).then(() => { if (id !== flight) return; flying = false; orbit.enabled = app.mode !== 'title'; orbit.minDistance = 8; orbit.maxDistance = c.dist * 1.35; }); }
let playSide = 1; const lookAtBoard = () => new THREE.Vector3(0, 0, above ? 0 : playSide * (timed() ? -.55 : .12));
const goHome = ms => flyTo(homeView(playSide), ms, lookAtBoard());

// The picture is made in as few steps as it can be, because on many machines every change of target costs time whatever
// its size: the scene into one smoothed target; the glow in three small steps, each a sixteenth of the one before (first
// only what is brighter than white, then twice more, wider and fainter); and one last step that paints the screen, where
// scene and glow are added, toned and coloured together.
const shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, resolveDepthBuffer: false }), halo = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }));
const pane = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))), paneCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); pane.frustumCulled = false;
const brush = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: FLAT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
const dim = brush(`uniform sampler2D t;uniform vec2 px;uniform float cut;varying vec2 vUv;
  vec3 s(float x,float y){vec3 c=texture2D(t,vUv+vec2(x,y)*px).rgb;return cut>0.?c*smoothstep(cut,cut+.01,dot(c,vec3(.2126,.7152,.0722))):c;}
  void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++)for(int j=0;j<4;j++)c+=s(float(i)*2.-3.,float(j)*2.-3.);gl_FragColor=vec4(c/16.,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } });
const finale = brush(`uniform sampler2D t,g0,g1,g2;uniform vec2 p0,p1,p2;uniform vec3 glow;varying vec2 vUv;
  vec3 soft(sampler2D g,vec2 p){return (texture2D(g,vUv+p).rgb+texture2D(g,vUv-p).rgb+texture2D(g,vUv+vec2(p.x,-p.y)).rgb+texture2D(g,vUv+vec2(-p.x,p.y)).rgb)*.25;}
  void main(){gl_FragColor=vec4(texture2D(t,vUv).rgb+soft(g0,p0)*glow.x+soft(g1,p1)*glow.y+soft(g2,p2)*glow.z,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`, { t: { value: shot.texture }, g0: { value: halo[0].texture }, g1: { value: halo[1].texture }, g2: { value: halo[2].texture }, p0: { value: new THREE.Vector2() }, p1: { value: new THREE.Vector2() }, p2: { value: new THREE.Vector2() }, glow: { value: new THREE.Vector3() } });
const lay = (mat, to) => { pane.material = mat; renderer.setRenderTarget(to); renderer.render(pane, paneCam); };
function picture() {
  renderer.setRenderTarget(shot); renderer.render(scene, camera);
  let from = shot; dim.uniforms.cut.value = 1;                         // only what is brighter than white glows
  for (const to of halo) { dim.uniforms.t.value = from.texture; dim.uniforms.px.value.set(1 / from.width, 1 / from.height); lay(dim, to); from = to; dim.uniforms.cut.value = 0; }
  lay(finale, null);
}
const wantInset = () => app.mode === 'title' || app.mode === 'lapse' || app.over && !$('ending').hidden || slim() || document.body.classList.contains('over') ? 0 : PANEL;
// What the picture costs, from the plainest to the finest: the most screen pixels drawn for each pixel of the page, how
// many times each edge is sampled to smooth it, and the sizes of the mirror in the water and of the map of shadows.
const LEVELS = [[.75, 0, 384, 1024], [1, 2, 512, 1024], [1.5, 4, 512, 1536], [2, 4, 768, 2048]], GLOW = [.38, .19, .38];
let quality = LEVELS.length - 1, size = '', shape = '';
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, [most, smooth, mirror, shade] = LEVELS[quality], dpr = Math.min(devicePixelRatio, most), key = [w, h, dpr, quality].join(); if (key === size || !w || !h) return; size = key;
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (shot.samples !== smooth) { shot.samples = smooth; shot.dispose(); } shot.setSize(canvas.width, canvas.height); halo.forEach((t, i) => { t.setSize(Math.max(1, canvas.width >> i * 2 + 2), Math.max(1, canvas.height >> i * 2 + 2)); finale.uniforms['p' + i].value.set(.75 / t.width, .75 / t.height); });
  if (light.shadow.mapSize.x !== shade) { light.shadow.mapSize.set(shade, shade); light.shadow.map?.dispose(); light.shadow.map = null; wakeShadows = true; }
  finale.uniforms.glow.value.fromArray(GLOW).multiplyScalar(quality ? 1 : .8); water.getRenderTarget().setSize(mirror, mirror); const was = shape; shape = w + 'x' + h; if (app.mode === 'title') titleCam(0); else if (was !== shape && (!app.over || (app.over.why !== 'mate' && !$('ending').hidden)) && app.mode !== 'lapse') { flight++; flying = false; orbit.enabled = true; orbit.maxDistance = 90; view.inset = wantInset(); orbit.target.copy(lookAtBoard()); applyCam(homeView(playSide)); }
}

/* ---------- Sound, all synthesised ---------- */
const sound = { on: true, ctx: null,
  // Starting takes about a twentieth of a second in all, at the player's first click: too long for one go, with the picture
  // moving. So only what the first sounds need is made at once, and the echo room and the music follow, each in a turn of its own.
  start() { if (this.ctx) { this.ctx.resume?.(); return; } try { const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = this.on ? .8 : 0; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
      this.room = c.createConvolver(); const wet = c.createGain(); wet.gain.value = .3; this.room.connect(wet).connect(this.out);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1; this.tune = tuneNow(); this.pad();
      const len = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate), later = (f, ms) => setTimeout(() => { try { f(); } catch { } }, ms);
      // the room dies away smoothly, so how loud it still is need only be worked out every 64th sample
      later(() => { for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < len; i += 64) { const a = (1 - i / len) ** 3.2, b = (1 - Math.min(len, i + 64) / len) ** 3.2, m = Math.min(64, len - i); for (let j = 0; j < m; j++) d[i + j] = (Math.random() * 2 - 1) * (a + (b - a) * j / 64); } } }, 30);
      later(() => { this.room.buffer = ir; }, 60); later(() => { if (!this.piece) this.play(this.tune, true); }, 90); } catch { this.ctx = null; } },
  // change the music, letting the old piece fade
  play(name, first = false) { this.tune = name; if (!this.ctx) return; this.piece?.stop(1.2); this.piece = null; this.padGain.gain.setTargetAtTime(name === 'still' ? .05 : 0, this.ctx.currentTime, first ? 4 : .6); this.piece = SundialMusic.play(this.ctx, this.band, this.room, name); },
  set(on) { this.on = on; if (this.ctx) this.out.gain.setTargetAtTime(on ? .8 : 0, this.ctx.currentTime, .08); },
  pad() { const c = this.ctx; this.padGain = c.createGain(); this.padGain.gain.value = 0; this.band = c.createGain(); this.band.gain.value = .3; this.band.connect(this.out); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 500; this.lp.connect(this.padGain).connect(this.out); this.padGain.connect(this.room);
    this.voices = [0, 1, 2, 3].flatMap(i => [-5, 5].map(d => { const o = c.createOscillator(); o.type = 'triangle'; o.detune.value = d; const g = c.createGain(); g.gain.value = .3; o.connect(g).connect(this.lp); o.start(); return { o, i }; })); this.chord(view.hour); },
  chord(h) { if (!this.ctx) return; const roots = [[146.8, 220, 277.2, 370], [146.8, 220, 293.7, 440], [164.8, 246.9, 329.6, 415.3], [146.8, 220, 277.2, 440], [123.5, 185, 246.9, 293.7], [110, 164.8, 220, 261.6], [98, 146.8, 196, 246.9], [110, 164.8, 246.9, 293.7]][sectorOf(h)]; const t = this.ctx.currentTime; this.voices.forEach(v => v.o.frequency.setTargetAtTime(roots[v.i], t, 1.2)); this.lp.frequency.setTargetAtTime(lerp(900, 320, sky.night), t, 2); },
  tone(f, { at = 0, dur = 1, gain = .2, type = 'sine', slide = 0, wet = 1 } = {}) { const c = this.ctx; if (!c || !this.on) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(this.out); if (wet) g.connect(this.room); o.start(t); o.stop(t + dur + .05); },
  hiss({ at = 0, dur = .3, gain = .2, from = 2000, to = 400, q = .8 } = {}) { const c = this.ctx; if (!c || !this.on) return; const t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(this.out); g.connect(this.room); s.start(t, Math.random()); s.stop(t + dur + .05); },
  clack() { this.tone(2350, { dur: .035, gain: .05, type: 'triangle' }); this.tone(700, { at: .012, dur: .1, gain: .07, type: 'triangle', slide: 520 }); this.hiss({ at: .05, dur: .3, gain: .03, from: 5200, to: 3200 }); }, tick() { this.tone(1560, { dur: .03, gain: .05, type: 'triangle', wet: 0 }); },
  shatter() { for (let i = 0; i < 16; i++) this.tone(2100 + Math.random() * 4200, { at: Math.random() ** 2 * .5, dur: .12 + Math.random() * .3, gain: .045 }); this.hiss({ dur: .16, gain: .3, from: 7000, to: 3000, q: .4 }); this.hiss({ at: .08, dur: 1.6, gain: .24, from: 4600, to: 800, q: .5 }); },
  lift() { this.tone(330, { dur: .09, gain: .05, type: 'triangle' }); }, place() { this.hiss({ dur: .11, gain: .32, from: 900, to: 240 }); this.tone(130, { dur: .2, gain: .32, slide: 62 }); this.tone(1180, { dur: .05, gain: .03, type: 'triangle' }); },
  sand() { this.hiss({ dur: 1.5, gain: .26, from: 5200, to: 700, q: .5 }); this.tone(92, { dur: .5, gain: .32, slide: 44 }); },
  bell(f = 440, gain = .12) { [1, 2.0, 2.76, 5.4].forEach((r, i) => this.tone(f * r, { dur: 3.2 / (i + 1), gain: gain / (i + 1.2) })); },
  no() { this.tone(196, { dur: .16, gain: .1, type: 'triangle' }); this.tone(174.6, { at: .1, dur: .24, gain: .1, type: 'triangle' }); },
  check() { this.bell(233, .2); }, end() { [146.8, 220, 293.7, 440].forEach((f, i) => this.tone(f, { at: i * .16, dur: 4.5, gain: .13 })); this.hiss({ dur: 3, gain: .1, from: 300, to: 2400 }); } };

/* ---------- The game itself ---------- */
const store = { get(k) { try { return JSON.parse(localStorage.getItem('sundial.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('sundial.' + k, JSON.stringify(v)); } catch { /* private window: play on without saving */ } } };
const app = { mode: 'title', game: new S.Game(), foe: 'steady', side: 1, picked: -1, moves: [], busy: false, cursor: 12, names: [], over: null, hint: null, turn: 0, limit: 0, used: [], since: 0, held: 0, paused: false, out: 0, quit: 0, draw: '', word: '', offered: -9 };
/* The clocks: a time limit for each player, the time every move took, and when the move being thought about began.
   They start after White's first move. While they are stopped, or the game is over, `held` is how long the turn had taken by then.
   `out` is the side that ran out of time. All in ms, except the choices, in minutes. */
const LIMITS = [0, 3, 5, 10], running = () => app.limit > 0 && app.mode === 'play' && !app.over && !app.paused && app.game.undo.length > 0, spent = () => app.paused || app.over ? app.held : running() ? Math.max(0, Date.now() - app.since) : 0;
const clockOf = side => app.out === side ? 0 : app.limit - app.used.reduce((n, t, i) => n + ((i % 2 ? -1 : 1) === side ? t : 0), 0) - (app.game.side === side ? spent() : 0);
const readClock = ms => { const t = Math.max(0, ms); if (t < 20000) return (Math.ceil(t / 100) / 10).toFixed(1); const n = Math.ceil(t / 1000); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
function drawClocks() { for (const [id, side] of [['them', -playSide], ['us', playSide]]) { const e = $(id).lastElementChild; e.hidden = !app.limit; if (!app.limit) continue; const t = clockOf(side), text = readClock(t); if (e.textContent !== text) e.textContent = text; e.classList.toggle('low', t < 20000); $(id).style.setProperty('--left', clamp(t / app.limit)); } document.body.classList.toggle('timed', app.limit > 0); }
function conclude(how) { // the game stops here for a reason that isn't on the board
  if (app.over || app.mode !== 'play') return; app.held = spent(); app.turn++; asked++; Object.assign(app, { busy: false, picked: -1, moves: [], hint: null, paused: false, ...how }); $('promo').hidden = $('plea').hidden = true; save(); setBoard(); next();
}
const outOfTime = side => conclude({ out: side }), resign = side => conclude({ quit: side });
function freeze(on) { // stop both clocks and the pieces, or let them go on
  if (on === app.paused || app.over || app.mode !== 'play') return; const thinking = pondering === asked; app.held = spent(); app.paused = on; app.since = Date.now() - app.held; asked++; app.word = '';
  if (thinking) app.busy = false; if (on) { app.picked = -1; app.moves = []; app.hint = null; $('promo').hidden = true; } save(); remark(); refresh(); if (on) sound.bell(330, .1); else if (!app.busy && !human() && app.foe !== 'online') think();
}
let ticked = 0; setInterval(() => { // online, each page keeps its own player's time; the other steps in only when that page has gone quiet
  const now = Date.now(), up = !!net.room?.connected() && now - net.beat < 2000;                                  // a page that slept was out of reach as well
  if (net.id) { if (up) net.upAt ||= now; else { net.down = [net.upAt || !net.down ? net.beat : net.down[0], now]; net.upAt = 0; } } net.beat = now;
  if (!app.limit || app.mode !== 'play') return; const online = app.foe === 'online';
  if (online && net.seat && net.met !== net.round && app.game.side === -app.side && running()) app.since = now;  // a friend who has not reached this round yet has all their time
  drawClocks(); if (!running()) return; const s = app.game.side, left = clockOf(s), sec = Math.ceil(left / 1000); if (human() && left > 0 && left <= 10000 && sec !== ticked) sound.tick(); ticked = sec;
  if (left <= 0 && (!online || (net.seat && (s === app.side || (left < -5000 && net.upAt && now - net.upAt > 5000))))) outOfTime(s);
}, 100);
const human = () => app.foe === 'friend' || app.game.side === app.side;
const canPlay = () => !app.busy && !app.over && !app.paused && human() && app.mode === 'play';
const say = (title, note = '') => { $('turn').textContent = title; $('note').textContent = note; };

const markers = new Uint8Array(64), recent = new Float32Array(64), aimed = new Set();
function remark() {
  const g = app.game, last = g.undo.at(-1), goals = app.picked >= 0 ? [...new Set(app.moves.map(m => S.to(m)))] : []; markers.fill(0); recent.fill(0); aimed.clear();
  if (last && app.mode !== 'title') { recent[S.from(last.m)] = 1; recent[S.to(last.m)] = 1; }
  if (!app.over && g.inCheck()) markers[g.kingSq(g.side)] = 5;
  if (app.hint) { markers[S.from(app.hint)] = 4; markers[S.to(app.hint)] = 4; }
  if (app.picked >= 0) markers[app.picked] = 4;
  let n = 0; for (const s of goals) { const prey = g.board[s] ? s : app.moves.some(m => S.to(m) === s && S.flag(m) === S.EP) ? s - g.side * 8 : -1; if (prey >= 0) { aimed.add(prey); markers[prey] = 2; } if (!g.board[s]) { dots[n].position.copy(at(s)).setY(TOP + .012); dots[n++].visible = true; } }
  for (; n < dots.length; n++) dots[n].visible = false;
}
function setBoard() { grab = null; pieces.forEach(dropPiece); pieces.clear(); app.game.board.forEach((p, s) => { if (p) makePiece(p, s); }); drawTrophies(); remark(); wakeShadows = true; }
function animateMove(m, piece, takenSq, ms, dropped = false) {
  const a = S.from(m), z = S.to(m), mesh = pieces.get(a), end = at(z), start = mesh.position.clone(), hop = dropped ? 0 : Math.abs(piece) === S.N ? 1.15 : .22, jobs = [];
  pieces.delete(a); mesh.userData.busy = true; mesh.userData.held = false;
  if (takenSq >= 0) { const v = pieces.get(takenSq); pieces.delete(takenSq); jobs.push(wait(ms * .6).then(() => { v.visible = false; wakeShadows = true; const s = shadowAngle(view.hour); crumble(v, new THREE.Vector3(-Math.cos(s), 0, -Math.sin(s))); dropPiece(v); if (app.mode !== 'lapse') sound.sand(); })); }
  pieces.set(z, mesh); mesh.userData.s = z;
  jobs.push(tween(calm ? 1 : ms, (k, raw) => { mesh.position.set(lerp(start.x, end.x, k), lerp(start.y, TOP, k) + Math.sin(raw * PI) * hop, lerp(start.z, end.z, k)); wakeShadows = true; }).then(() => { mesh.position.copy(end).setY(TOP); mesh.userData.busy = false; if (app.mode !== 'lapse') sound.place(); if (S.promo(m)) { pieces.delete(z); dropPiece(mesh); makePiece(S.promo(m) * Math.sign(piece), z); } }));
  if (S.flag(m) === S.CASTLE) { const k = z > a, rf = k ? z + 1 : z - 2, rt = k ? z - 1 : z + 1, r = pieces.get(rf), s0 = r.position.clone(), s1 = at(rt), t = Math.max(ms, 320); pieces.delete(rf); pieces.set(rt, r); r.userData.s = rt; r.userData.busy = true; jobs.push(tween(calm ? 1 : t, (q, raw) => { r.position.set(lerp(s0.x, s1.x, q), TOP + Math.sin(raw * PI) * .9, s0.z); wakeShadows = true; }).then(() => { r.position.copy(s1).setY(TOP); r.userData.busy = false; })); }
  return Promise.all(jobs);
}
async function commit(m, dropped = false, took = Math.round(spent() / 100) * 100, run = 0) {
  if (running() && clockOf(app.game.side) <= 0 && human()) return outOfTime(app.game.side); const g = app.game, turn = app.turn, piece = g.board[S.from(m)], z = S.to(m), takenSq = S.flag(m) === S.EP ? z - g.side * 8 : g.board[z] ? z : -1;
  $('promo').hidden = true; app.busy = true; app.word = ''; if (net.ask?.what === 'back') net.ask.off = true; if (app.foe === 'friend') $('plea').hidden = true; app.names.push(g.name(m)); app.picked = -1; app.moves = []; app.hint = null; asked++; g.make(m); app.used.push(took); app.since = Date.now() + 400 - run; app.held = Math.max(0, run - 400); save(); if (app.foe === 'online') weigh(); remark(); refresh(); view.aim = hourAt(g.undo.length);
  await animateMove(m, piece, takenSq, dropped ? 110 : 400, dropped); if (turn !== app.turn) return;
  drawTrophies(); app.busy = false; next();
}
function next() {
  const g = app.game; app.over = g.outcome() ?? (app.out ? { result: g.canMate(-app.out) ? -app.out : 0, why: 'clock' } : app.quit ? { result: -app.quit, why: 'resign' } : app.draw ? { result: 0, why: app.draw } : null); remark(); refresh(); if (app.over) return finishGame();
  if (g.inCheck()) sound.check(); if (app.foe === 'online') { pull(); weigh(); } else if (!human()) think();
}

/* The opponent thinks in a worker so the sky never stutters */
let worker = null, asked = 0, pondering = -1;   // pondering: which question is the computer's own next move
try { const src = $('engine').textContent + $('ai').textContent + `\nonmessage=e=>{const d=e.data,g=new Sundial.Game();d.moves.forEach(m=>g.make(m));if(d.fresh)SundialAI.forget();const r=SundialAI.choose(g,d.level,d.opts);postMessage({id:d.id,move:r.move,score:r.score})};`; worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); worker.onerror = () => { worker = null; if (app.busy && app.mode === 'play' && !human()) { app.busy = false; think(); } }; } catch { worker = null; }
const consider = (id, moves, level, opts) => worker ? new Promise(r => { worker.onmessage = e => { if (e.data.id === id) r(e.data); }; worker.postMessage({ id, moves, level, opts, fresh: moves.length < 2 }); }) : wait(60).then(() => SundialAI.choose(app.game, level, { time: 700, ...opts }));
async function think() {
  if (app.paused) return; const id = pondering = ++asked, turn = app.turn; app.busy = true; refresh(); const left = app.limit ? clockOf(app.game.side) : Infinity, pause = wait(Math.min(450, left / 40)), found = await consider(id, app.game.undo.map(u => u.m), app.foe, app.limit ? { time: Math.max(50, Math.min({ gentle: 500, steady: 1200, fierce: 2200 }[app.foe], left / 30)) } : undefined);
  await pause; if (turn !== app.turn || id !== asked) return; const claim = app.game.claim(); if (claim && found.score <= 0) return conclude({ draw: claim }); commit(found.move);  // it takes a draw it has a right to, unless it is winning
}
async function hint() {
  if (!canPlay() || app.foe === 'online') return; const id = ++asked, turn = app.turn; app.picked = -1; app.moves = []; app.hint = null; app.word = ''; remark(); say(W.looking, ''); $('hint').disabled = true;
  const { move } = await consider(id, app.game.undo.map(u => u.m), 'fierce', { time: 900, noise: .001 }); if (turn !== app.turn || id !== asked || !canPlay()) return; app.hint = move; sound.lift(); remark(); refresh();
}

/* Draws. When the same position has come up three times, or fifty moves have passed without a capture or a pawn move, a
   player may simply take the draw. At any other time they offer one, once for every move of their own; the other side says
   yes, says no, or plays on. The computer agrees when it stands worse, or late in a game that is even. */
const claimable = () => app.mode === 'play' && !app.over && !app.paused && (app.foe !== 'online' || net.seat) ? app.game.claim() : null;
const playedSince = n => { const d = app.game.undo.length - n; return d > 1 || (d === 1 && app.game.side !== app.side); };
const canOffer = () => app.mode === 'play' && !app.over && !app.paused && app.game.undo.length > 1 && (app.foe === 'friend' ? app.offered !== app.game.undo.length : playedSince(app.offered) && (app.foe === 'online' ? !!net.seat && !asking() && inStep() : canPlay()));
async function offerDraw() {
  const claim = claimable(), n = app.game.undo.length; if (claim) return conclude({ draw: claim }); if (!canOffer()) return; app.offered = n; if (app.foe === 'online') return ask('draw');
  app.picked = -1; app.moves = []; app.hint = null; remark(); if (app.foe === 'friend') { sound.bell(494, .1); question(W.drawHere(app.game.side), 'draw'); return refresh(); }
  const id = ++asked, turn = app.turn; app.word = 'computerWeighs'; refresh(); const { score } = await consider(id, app.game.undo.map(u => u.m), 'fierce', { time: 500, noise: .001 }); if (turn !== app.turn || id !== asked || !canPlay()) return;
  if (score >= 80 || (score >= -20 && n >= 60)) return conclude({ draw: 'agreed' }); app.word = 'computerRefused'; sound.no(); refresh();
}
// The box with a question for the other player, and its two answers.
function question(text, what) { $('pleaText').textContent = text; [$('allow').textContent, $('refuse').textContent] = W.answers[what]; $('plea').hidden = false; }

const save = () => { if (app.mode === 'play' && app.foe === 'online') { net.moves = app.game.undo.map(u => pack(u.m)).join(''); net.clock = app.limit ? app.used.map(packTime).join('') : ''; net.flag = app.out; net.quit = app.quit; net.draw = app.draw; net.turnAt = app.since; net.held = app.held; keepNet(); publish(); } else if (app.mode === 'play') store.set('game', { v: 2, moves: app.game.undo.map(u => u.m), foe: app.foe, side: app.side, limit: app.limit / 60000, used: app.used, spent: spent(), paused: app.paused }); };
function begin({ foe, side, moves = [], limit = 0, used = [], spent = 0, out = 0, quit = 0, draw = '', paused = false }) {
  app.turn++; asked++; flight++; Object.assign(app, { mode: 'play', foe, side, game: new S.Game(), picked: -1, moves: [], busy: false, over: null, hint: null, names: [], limit: LIMITS.includes(limit) ? limit * 60000 : 0, used: [], since: Date.now() - Math.max(0, +spent || 0), held: Math.max(0, +spent || 0), paused: paused === true && limit > 0 && !out && !quit && !draw, out, quit, draw, word: '', offered: -9 }); playSide = foe === 'friend' ? 1 : side || 1;
  for (const m of moves) { if (!app.game.legal().includes(m)) break; app.names.push(app.game.name(m)); app.game.make(m); app.used.push(Math.max(0, +used[app.used.length] || 0)); }  // a saved game is checked like any other
  document.body.className = ''; $('ending').hidden = true; $('promo').hidden = true; $('plea').hidden = true; view.eclipse = 0; view.aim = hourAt(app.game.undo.length); view.hour = view.aim; setBoard(); paintWorld(); resize(); sound.start(); refresh(); goHome(1500); sound.chord(view.aim); save(); next(); canvas.focus({ preventScroll: true });
}
function undo() {
  const g = app.game; if (app.foe === 'online') return ask('back'); if (app.mode !== 'play' || !g.undo.length || app.paused) return; app.turn++; asked++; tweens.clear(); flying = false; $('ending').hidden = true; $('promo').hidden = true; document.body.classList.remove('over', 'looking'); view.eclipse = 0; $('plea').hidden = true; app.over = null; app.out = app.quit = 0; app.draw = app.word = ''; app.offered = -9; app.busy = false; app.picked = -1; app.moves = []; app.hint = null;
  do { g.unmake(); app.names.pop(); app.used.pop(); } while (app.foe !== 'friend' && g.side !== app.side && g.undo.length); app.since = Date.now(); view.aim = hourAt(g.undo.length); setBoard(); paintWorld(); save(); refresh(); orbit.enabled = true; sound.lift(); if (!human()) think();
}

/* ---------- Words and controls ---------- */
const WORTH = [0, 1, 3, 3, 5, 9, 0], GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'].map(c => c + '\uFE0E');
const looksOn = () => app.foe === 'friend' || (app.foe === 'online' && !net.seat), whoOf = side => looksOn() ? side > 0 ? 'white' : 'black' : side === app.side ? 'you' : app.foe === 'online' ? 'friend' : 'computer';  // a player, by the name the words know them under
function drawPlayer(box, side) { // who sits here, whose turn it is, and what they have taken
  const g = app.game, taken = g.undo.map(u => u.taken).filter(p => p * side < 0).map(Math.abs).sort((a, b) => b - a), lead = side * g.board.reduce((n, p) => n + Math.sign(p) * WORTH[Math.abs(p)], 0);
  box.classList.toggle('turn', g.side === side && !app.over); const [who, won] = box.children, [label, pen] = who.children, mine = app.foe === 'online' && net.seat !== 0 && side === app.side; label.textContent = nameOf(side) || W.seat(whoOf(side), app.foe); who.className = side > 0 ? 'white' : 'black';
  pen.hidden = !mine; if (mine) { pen.title = W.rename; pen.lastChild.textContent = myName ? '' : W.addName; if (myName) pen.setAttribute('aria-label', W.rename); else pen.removeAttribute('aria-label'); }
  won.replaceChildren(...taken.map(t => { const i = document.createElement('i'); i.textContent = GLYPH[t]; return i; }), ...(lead > 0 ? [Object.assign(document.createElement('b'), { textContent: '+' + lead })] : [])); won.setAttribute('aria-label', taken.length ? W.taken(taken) : W.noneTaken); box.classList.toggle('none', !taken.length && lead <= 0);
}
let listed = '';
function refresh() {
  const g = app.game, me = g.side, mine = human(), online = app.foe === 'online', watching = online && !net.seat, claim = claimable(); net.step = inStep(); for (const [c, on] of [['online', online], ['watch', watching], ['paused', app.paused]]) document.body.classList.toggle(c, on); $('undo').hidden = $('quit').hidden = $('draw').hidden = watching; $('halt').hidden = watching || !app.limit; $('hint').hidden = online; $('quit').disabled = app.mode !== 'play' || !!app.over || !g.undo.length; $('undo').disabled = app.mode !== 'play' || app.paused || (online ? !!asking() || !!app.over || backTo() < 0 || !inStep() : !g.undo.length); $('hint').disabled = !canPlay();
  $('draw').disabled = !claim && !canOffer(); $('draw').classList.toggle('ready', !!claim); $('draw').lastChild.textContent = claim ? W.claimDraw : W.offerDraw; $('halt').disabled = app.mode !== 'play' || !!app.over || !g.undo.length || (online && (!!asking() || !inStep())); $('halt').setAttribute('aria-pressed', app.paused); $('halt').lastChild.textContent = app.paused ? W.goOn : W.halt;
  if (app.mode !== 'play') return; drawPlayer($('them'), -playSide); drawPlayer($('us'), playSide); drawClocks();
  const key = app.names.join(); if (key !== listed || !key) { listed = key; const row = (n, i) => { const e = document.createElement('span'); e.textContent = W.san(n); if (i === app.names.length - 1) e.className = 'last'; return e; };
    $('moves').replaceChildren(...app.names.reduce((rows, n, i) => { if (i % 2 === 0) { const li = document.createElement('li'); li.append(`${i / 2 + 1}.`); rows.push(li); } rows.at(-1).append(row(n, i)); return rows; }, [])); $('moves').scrollTop = $('moves').scrollHeight; $('moves').scrollLeft = $('moves').scrollWidth; }
  if (app.over) return say('', '');
  const last = app.names.at(-1), two = looksOn(), who = two ? W.toMove(me) : mine ? W.yourMove : online ? W.friendsMove() : W.thinking;
  const said = online && net.trouble ? W[net.trouble === 'awayTimed' && app.paused ? 'away' : net.trouble] : online && asking() ? W.asked[net.ask.what] : app.word ? W[app.word] : ''; if (app.paused) return say(W.paused, said || (online ? W.pausedOnline : W.pausedHere)); if (said) return say(g.inCheck() && mine ? W.youInCheck : who, said);
  if (app.hint) return say(W.tryMove(W.san(g.name(app.hint))), W.tryNote(Math.abs(g.board[S.from(app.hint)]), sqName(S.from(app.hint)), sqName(S.to(app.hint))));
  if (claim) return say(g.inCheck() && mine && !two ? W.youInCheck : who, W.canClaim[claim]);
  if (g.inCheck()) return say(two ? W.inCheck(me) : mine ? W.youInCheck : who, mine ? W.getOut : two ? '' : W.gaveCheck);
  say(who, last ? W.played(whoOf(-me), W.san(last)) : app.limit ? W.clocksWait : mine ? W.howTo : '');
}

function choose(s, dropped = false) {
  $('promo').hidden = true; if (!canPlay()) return; const g = app.game, p = g.board[s], m = app.picked >= 0 ? app.moves.filter(m => S.to(m) === s) : [];
  if (m.length > 1) return askPromotion(m, dropped);
  if (m.length) return commit(m[0], dropped);
  if (app.hint) app.hint = null;
  if (p * g.side > 0 && s !== app.picked) { app.picked = s; app.moves = g.legal().filter(m => S.from(m) === s); sound.lift(); refresh(); if (!app.moves.length) say(W.stuck(Math.abs(p)), g.inCheck() ? W.stuckCheck : W.stuckOther); }
  else { app.picked = -1; app.moves = []; refresh(); }
  remark();
}
function askPromotion(list, dropped) { const box = $('promo'), turn = app.turn; box.replaceChildren(...[S.Q, S.R, S.B, S.N].map(t => { const b = document.createElement('button'), i = document.createElement('i'); i.textContent = GLYPH[t]; b.append(i, W.Piece(t)); b.onclick = () => { box.hidden = true; if (turn === app.turn && canPlay()) commit(list.find(m => S.promo(m) === t), dropped); }; return b; })); box.hidden = false; box.firstChild.focus({ preventScroll: true }); }

/* ---------- Pointing: what you see under the pointer is what you get ---------- */
const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP), ptr = new THREE.Vector2(), hit = new THREE.Vector3(), spot = new THREE.Vector3();
const toScreen = v => { v.project(camera); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight]; };
const tileAt = v => { const f = Math.floor(v.x + 4), q = Math.floor(4 - v.z); return f >= 0 && f < 8 && q >= 0 && q < 8 ? q * 8 + f : -1; };
const aimRay = e => { const b = canvas.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ptr, camera); return [e.clientX - b.left, e.clientY - b.top]; };
function squareAt(e) {
  const [x, y] = aimRay(e), g = app.game, tile = ray.ray.intersectPlane(floor, hit) ? tileAt(hit) : -1, seen = ray.intersectObjects([...pieces.values()].filter(m => m !== grab?.mesh), false)[0]?.object.userData.s ?? -1;
  const goal = s => s >= 0 && app.picked >= 0 && app.moves.some(m => S.to(m) === s), mine = s => s >= 0 && g.board[s] * g.side > 0;
  if (app.picked >= 0) { // the dots lie on top of everything, so they win inside their own circle
    const [cx] = toScreen(spot.copy(at(app.picked)).setX(at(app.picked).x + .5)), [dx] = toScreen(spot.copy(at(app.picked)).setX(at(app.picked).x - .5)), one = Math.abs(cx - dx); let best = -1, near = one * (mine(seen) && seen !== app.picked ? .26 : .48);
    for (const m of app.moves) { const s = S.to(m); if (g.board[s]) continue; const [px, py] = toScreen(spot.copy(at(s)).setY(TOP)), d = Math.hypot(px - x, py - y); if (d < near) { near = d; best = s; } } if (best >= 0) return best;
  }
  if (goal(seen)) return seen; if (mine(seen)) return seen; if (goal(tile)) return tile; if (seen >= 0) return seen;
  if (canPlay()) { // a near miss still counts: the closest of your own pieces within a fingertip
    let best = -1, near = e.pointerType === 'touch' ? 26 : 12; for (const [s, m] of pieces) { if (!mine(s)) continue; const r = .2 * canvas.clientHeight / (camera.position.distanceTo(m.position) * .61), [ax, ay] = toScreen(spot.copy(m.position)), [bx, by] = toScreen(spot.copy(m.position).setY(TOP + TALL[Math.abs(m.userData.p)])); const vx = bx - ax, vy = by - ay, k = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy + .01)), d = Math.hypot(ax + vx * k - x, ay + vy * k - y) - r; if (d < near) { near = d; best = s; } } if (best >= 0) return best;
  }
  return tile;
}
let down = null, hover = -1;
let grab = null;                                   // the piece being dragged
const release = () => { orbit.enabled = !flying && app.mode === 'play' && !document.body.classList.contains('over'); };
stage.addEventListener('pointerdown', e => { // runs before the camera control, so a piece never turns the view
  if (e.target !== canvas || !e.isPrimary || e.button || app.mode !== 'play') return; down = { x: e.clientX, y: e.clientY }; cursor.visible = false; release(); const s = squareAt(e), g = app.game; if (s < 0 || !g.board[s]) return; orbit.enabled = false; try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  if (!canPlay() || !(g.board[s] * g.side > 0)) return;
  const again = app.picked === s; app.cursor = s; if (!again) choose(s); const mesh = pieces.get(s); aimRay(e); ray.ray.intersectPlane(floor, hit); grab = { s, mesh, again, moved: false, from: hit.clone(), off: at(s).sub(hit).setY(0) };
}, true);
canvas.addEventListener('pointermove', e => {
  if (app.mode === 'title') return;
  if (grab && e.isPrimary) { if (!grab.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) return; if (!canPlay() || pieces.get(grab.s) !== grab.mesh) return drop(false); grab.moved = true; canvas.style.cursor = 'grabbing'; aimRay(e); if (!ray.ray.intersectPlane(floor, hit)) return;
    const slack = 1 - clamp(hit.distanceTo(grab.from)), to = hit.clone().addScaledVector(grab.off, slack), t = tileAt(to); hover = app.moves.some(m => S.to(m) === t) ? t : -1; grab.mesh.position.set(clamp(to.x, -6, 6), TOP + .3, clamp(to.z, -6, 6)); wakeShadows = true; return; }
  if (e.pointerType === 'touch' || e.buttons) return; const s = squareAt(e), g = app.game, can = canPlay() && s >= 0 && (g.board[s] * g.side > 0 || (app.picked >= 0 && app.moves.some(m => S.to(m) === s))); hover = can ? s : -1; canvas.style.cursor = can ? g.board[s] * g.side > 0 ? 'grab' : 'pointer' : '';
});
function drop(play) { const { s, mesh, moved } = grab, to = hover; grab = null; hover = -1; canvas.style.cursor = ''; release(); if (!moved) return;
  if (play && to >= 0 && canPlay() && app.picked === s) { mesh.position.copy(at(to)).setY(TOP + .3); mesh.userData.busy = true; choose(to, true); if (!$('promo').hidden) mesh.userData.held = true; return; }
  if (pieces.get(s) !== mesh) return; const a = mesh.position.clone(), b = at(s).setY(TOP); mesh.userData.busy = true; tween(calm ? 1 : 180, k => { mesh.position.lerpVectors(a, b, k); wakeShadows = true; }, easeOut).then(() => { mesh.userData.busy = false; }); }
canvas.addEventListener('pointerup', e => { if (!down || !e.isPrimary) return; release(); const far = Math.hypot(e.clientX - down.x, e.clientY - down.y), g = grab; down = null;
  if (g) { const { again, moved, s } = g; drop(true); if (!moved && again) choose(s); return; }
  if (far < 8 && e.button === 0) { const s = squareAt(e); if (s >= 0) { app.cursor = s; choose(s); } else if (app.picked >= 0) choose(app.picked); } });
canvas.addEventListener('pointercancel', () => { down = null; release(); if (grab) drop(false); }); canvas.addEventListener('pointerleave', () => { if (!grab) hover = -1; });
canvas.addEventListener('focus', () => { if (canvas.matches(':focus-visible') && keyed) showCursor(); }); canvas.addEventListener('blur', () => { cursor.visible = false; });
let keyed = false; addEventListener('keydown', () => { keyed = true; }, true); addEventListener('pointerdown', () => { keyed = false; }, true);
const showCursor = () => { cursor.visible = app.mode !== 'title'; cursor.position.copy(at(app.cursor)).setY(TOP + .02); };
canvas.addEventListener('keydown', e => {
  const d = { ArrowUp: 8, ArrowDown: -8, ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (d) { e.preventDefault(); const k = d * (playSide > 0 ? 1 : -1), f = (app.cursor & 7) + (Math.abs(k) === 1 ? k : 0), r = (app.cursor >> 3) + (Math.abs(k) === 8 ? k / 8 : 0); if (f >= 0 && f < 8 && r >= 0 && r < 8) app.cursor = r * 8 + f; showCursor(); const p = app.game.board[app.cursor]; canvas.setAttribute('aria-label', W.square(sqName(app.cursor), p, app.picked >= 0 && app.moves.some(m => S.to(m) === app.cursor))); }
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(app.cursor); } else if (e.key === 'Escape') { app.picked = -1; app.moves = []; app.hint = null; $('promo').hidden = true; remark(); if (app.mode === 'play') refresh(); } });
let sure = 0; const unsure = () => { clearTimeout(sure); sure = 0; $('quit').lastChild.textContent = W.quit; };
$('quit').onclick = () => { if (!sure) { sure = setTimeout(unsure, 3500); $('quit').lastChild.textContent = W.sure; return; } unsure(); resign(app.foe === 'friend' ? app.game.side : app.side); };
$('undo').onclick = undo; $('hint').onclick = hint; $('draw').onclick = offerDraw; $('halt').onclick = () => app.foe === 'online' ? ask(app.paused ? 'resume' : 'pause') : freeze(!app.paused);
$('above').onclick = () => { above = !above; store.set('above', above); $('above').setAttribute('aria-pressed', above); goHome(700); }; $('turnBoard').onclick = () => { playSide = -playSide; refresh(); goHome(900); };
const tuneNow = () => { const c = store.get('music'); return c in SundialMusic.names ? c : theme.tune in SundialMusic.names ? theme.tune : 'still'; };  // the chosen piece, or the world's own
const MENUS = { tune: 'tunes', realm: 'realms' }, showMenu = which => { for (const [b, m] of Object.entries(MENUS)) { $(m).hidden = b !== which; $(b).setAttribute('aria-expanded', b === which); } };
const showSound = () => { const pick = store.get('music') in SundialMusic.names ? store.get('music') : 'auto', say = sound.on ? W.soundOff : W.soundOn; $('sound').setAttribute('aria-pressed', sound.on); $('sound').setAttribute('aria-label', say); $('sound').title = say; $('tune').lastChild.textContent = W.music[sound.tune]; $('realm').lastChild.textContent = W.worlds[theme.key];
  $('tunes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === pick)); $('realms').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', THEMES[b.value] === theme)); };
$('sound').onclick = () => { sound.start(); sound.set(!sound.on); store.set('sound', sound.on); showSound(); };
for (const [b, m] of Object.entries(MENUS)) $(b).onclick = () => { showMenu($(m).hidden ? b : ''); $(m).querySelector('[aria-pressed=true]')?.focus(); };
const option = (text, value, onclick, dot) => { const b = Object.assign(document.createElement('button'), { value, onclick }); if (dot) b.append(Object.assign(document.createElement('i'), { style: `background:${dot}` })); b.append(text); return b; };
$('tunes').append(...['auto', ...Object.keys(SundialMusic.names)].map(k => option(W.music[k], k, () => { sound.start(); store.set('music', k); if (sound.tune !== tuneNow()) sound.play(tuneNow()); if (!sound.on && k !== 'none') { sound.set(true); store.set('sound', true); } showSound(); })));
$('realms').append(...Object.entries(THEMES).map(([k, T]) => option(W.worlds[k], k, () => changeTheme(k), T.accent)));
addEventListener('pointerdown', e => { if (!$('audio').contains(e.target)) showMenu(''); }); $('audio').onkeydown = e => { const open = Object.keys(MENUS).find(b => !$(MENUS[b]).hidden); if (e.key === 'Escape' && open) { e.stopPropagation(); showMenu(''); $(open).focus(); } };
for (const n of ['pointerup', 'keyup']) addEventListener(n, () => { if (sound.on) sound.start(); }, { once: true });  // browsers allow sound only after a first touch
$('fresh').onclick = () => { if (app.foe !== 'online' && !app.over) save(); leaveTable(); title(); }; $('again').onclick = () => app.foe === 'online' ? rematch() : begin({ foe: app.foe, side: app.side, limit: app.limit / 60000 }); $('look').onclick = () => { $('ending').hidden = true; document.body.classList.remove('over'); document.body.classList.add('looking'); setBoard(); refresh(); orbit.enabled = true; tween(calm ? 1 : 900, k => { view.eclipse = 1 - k; paintWorld(); }); goHome(1400); say(verdict()[0]); endNote(); $('stop').focus({ preventScroll: true }); };
const showResult = () => { document.body.classList.remove('looking'); document.body.classList.add('over'); $('ending').hidden = false; say('', ''); endNote(); goHome(calm ? 0 : 700); $('lapse').focus({ preventScroll: true }); };
const chosen = n => document.querySelector(`input[name=${n}]:checked`).value; const syncSide = () => { $('side').hidden = chosen('foe') === 'friend'; $('enter').hidden = $('me').hidden = chosen('foe') !== 'online'; $('play').textContent = chosen('foe') === 'online' ? W.invite : W.play; }; $('foe').onchange = syncSide;
$('play').onclick = () => { const c = { foe: chosen('foe'), side: +chosen('side'), limit: +chosen('limit') }; store.set('choice', c); if (c.foe === 'online') openTable(newId(), c.side, c.limit); else begin(c); };
const savedGame = () => { const g = store.get('game'); return g?.v === 2 && Array.isArray(g.moves) && g.moves.length ? g : null; };
$('resume').onclick = () => { const n = savedNet(); if (n) return openTable(n.id); const g = savedGame(); if (g) begin(g); };

/* ---------- Endings and the time lapse ---------- */
const verdict = () => { const e = app.end; if (!e) return ['', '']; const text = { mate: () => W.mate(e.moves), stalemate: () => W.stalemate(e.side), material: () => W.material, agreed: () => W.agreed, fifty: () => W.fifty, seventyFive: () => W.seventyFive, repetition: () => W.repetition, five: () => W.five, resign: () => W.resigned(e.quit), clock: () => e.winner ? W.outOfTime(e.late) : W.outOfTimeDraw(e.late) }; return [e.winner ? W.wins(e.winner) : W.draw, text[e.why]()]; };
async function finishGame() {
  const { result, why } = app.over, g = app.game, turn = app.turn;
  app.end = { why, winner: !result ? '' : looksOn() || (result !== app.side && app.foe !== 'online') ? result > 0 ? 'white' : 'black' : whoOf(result), moves: Math.ceil(g.undo.length / 2), side: g.side, late: whoOf(app.out), quit: whoOf(app.quit) };
  app.busy = true; if (app.foe !== 'online') store.set('game', null); say('', ''); $('plea').hidden = $('rename').hidden = true; document.body.classList.add('over'); $('undo').disabled = false; await wait(500); if (turn !== app.turn) return; sound.end(); if (why !== 'mate') goHome(calm ? 0 : 900);
  if (why === 'mate') { const s = g.kingSq(g.side), a = shadowAngle(view.hour), c = camera.aspect < .9 ? 21 : 13.5; tween(calm ? 1 : 2600, k => { view.eclipse = k; paintWorld(); }); await flyTo({ az: Math.atan2(-Math.cos(a), -Math.sin(a)), pol: 1.45, dist: c }, 3000, at(s).multiplyScalar(.6).setY(camera.aspect < .9 ? .2 : .55)); if (turn !== app.turn) return; const king = pieces.get(s); if (king) { king.visible = false; wakeShadows = true; sound.sand(); crumble(king, new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a))); } await wait(900); } else if (why === 'clock') { sandClock.shatter(app.out); await wait(1900); } else await wait(700);
  if (turn !== app.turn) return; $('endTitle').textContent = verdict()[0]; endNote(); $('ending').hidden = false; $('lapse').focus({ preventScroll: true }); if (app.foe === 'online') pull();
}
let stopLapse = () => {};
$('lapse').onclick = async () => { // the whole game again, the days flying past
  const moves = app.game.undo.map(u => u.m), over = app.over, mode = app.mode, turn = ++app.turn, full = app.game; $('ending').hidden = true; app.mode = 'lapse'; app.game = new S.Game(); document.body.className = 'lapse'; view.eclipse = 0; view.hour = view.aim = hourAt(0); setBoard(); paintWorld(); say('', ''); $('stop').focus({ preventScroll: true });
  const step = clamp(24000 / moves.length, 170, 520), look = new THREE.Vector3(0, .2, 0), d = homeView(1).dist * .92, t0 = performance.now(); orbit.enabled = false; orbit.target.copy(look); const turnCam = () => { if (turn !== app.turn) return; if (!calm) applyCam({ az: playSide > 0 ? (performance.now() - t0) / 9000 : PI + (performance.now() - t0) / 9000, pol: 1.08, dist: d }); requestAnimationFrame(turnCam); }; applyCam({ az: playSide > 0 ? 0 : PI, pol: 1.08, dist: d }); turnCam();
  stopLapse = () => { if (turn !== app.turn) return; app.turn++; tweens.clear(); Object.assign(app, { mode, over, game: full }); view.hour = view.aim = hourAt(moves.length); setBoard(); paintWorld(); remark(); document.body.className = 'over'; $('ending').hidden = false; orbit.enabled = true; goHome(calm ? 0 : 700); say('', ''); $('lapse').focus({ preventScroll: true }); if (app.foe === 'online') pull(); };
  for (const m of moves) { const g = app.game, p = g.board[S.from(m)], z = S.to(m), k = S.flag(m) === S.EP ? z - g.side * 8 : g.board[z] ? z : -1; const label = W.san(g.name(m)); g.make(m); remark(); say(label, W.lapseNote(Math.ceil(g.undo.length / 2), -g.side)); const a = view.hour, b = view.aim = hourAt(g.undo.length); await Promise.all([animateMove(m, p, k, step * .8), tween(step, q => { view.hour = lerp(a, b, q); paintWorld(); }, x => x)]); if (turn !== app.turn) return; drawTrophies(); }
  stopLapse();
};
$('stop').onclick = () => app.mode === 'lapse' ? stopLapse() : showResult(); addEventListener('keydown', e => { if (e.key === 'Escape' && app.mode === 'lapse') { e.preventDefault(); stopLapse(); } });

/* ---------- A friend on another laptop ----------
   No server holds the game. Each page shows the whole game (seat, round, every move) to the other through room.js, and
   accepts from the other only what extends its own game by legal moves. Whoever drops out finds the game again on return. */
const PAGE = /^https?:$/.test(location.protocol) && !/^(localhost|127\.|\[::1\])/.test(location.hostname) ? location.href.split('#')[0] : '';  // the address to send; none while this is just a file
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const pack = m => ABC[S.from(m)] + ABC[S.to(m)] + ABC[S.promo(m)];
const unpack = (g, t) => { const [a, z, x] = [...t].map(c => ABC.indexOf(c)); return g.legal().find(m => S.from(m) === a && S.to(m) === z && S.promo(m) === x); };
const packTime = ms => { const n = Math.min(262143, Math.round(ms / 100)); return ABC[n >> 12] + ABC[(n >> 6) & 63] + ABC[n & 63]; }, readTimes = text => (text.match(/.{3}/g) ?? []).map(t => [...t].reduce((n, c) => n * 64 + ABC.indexOf(c), 0) * 100);  // tenths of a second
function replay(text) { const g = new S.Game(), out = []; for (const t of text.match(/.{3}/g) ?? []) { const m = g.outcome() ? undefined : unpack(g, t); if (m === undefined) return null; g.make(m); out.push(m); } return out; }
// The game's code goes into the address, so that a reload or a bookmark comes back to it. A page shown from inside another app has no address of its own to change.
const mark = hash => { if (!/^(https?|file):$/.test(location.protocol)) return; try { location.hash = hash; } catch { /* the game goes on without it */ } };
const net = { room: null, tries: 0, since: 0, fault: false, id: null, seat: 0, t: 0, round: 0, moves: '', clock: '', flag: 0, quit: 0, draw: '', halt: 0, turnAt: 0, held: 0, limit: null, back: 0, ask: null, asks: 0, answered: 0, names: { 1: '', '-1': '' }, friend: null, old: false, playing: false, trouble: '', met: -1, step: false, rival: '', beat: Date.now(), upAt: 0, down: null };
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const mySide = () => (net.seat || 1) * (net.round % 2 ? -1 : 1);           // sides swap every round
// Names. A player may write one; the other page shows it, by seat, and the sentences use the friend's. One that comes from another page is cut to
// a short line of ordinary signs before it is shown anywhere.
const plain = v => typeof v === 'string' ? [...v.slice(0, 200).normalize('NFC').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim()].slice(0, 16).join('').trim() : '';
let myName = plain(store.get('name')); const nameOf = side => app.foe !== 'online' ? '' : net.seat && side === app.side ? myName : net.names[side * (net.round % 2 ? -1 : 1)];
const call = () => { SundialWords.names.friend = net.seat ? net.names[-net.seat] : ''; };
function rename(v) { const n = plain(v); if (n === myName) return; myName = n; store.set('name', n); if (net.id) publish(); if (app.mode === 'play') refresh(); }
const tab = { get() { try { return JSON.parse(sessionStorage.getItem('sundial.net2')); } catch { return null; } }, set(v) { try { sessionStorage.setItem('sundial.net2', JSON.stringify(v)); } catch { /* no storage: the friend's page still has the game */ } } };
const keepNet = () => { if (!net.id) return; const v = { id: net.id, seat: net.seat, t: net.t, round: net.round, moves: net.moves, clock: net.clock, flag: net.flag, quit: net.quit, draw: net.draw, halt: net.halt, turnAt: net.turnAt, held: net.held, limit: net.limit, back: net.back, ask: net.ask, asks: net.asks, answered: net.answered, names: net.names, at: Date.now() }; tab.set(v); store.set('net2', v); };
const savedNet = () => { const v = tab.get() ?? store.get('net2'); return v?.id && v.moves && Date.now() - v.at < 3 * 864e5 ? v : null; };
// What another page says about itself is checked before anything uses it.
const text = v => typeof v === 'string' && v.length < 3600 && /^(?:[\w-]{3})*$/.test(v), side3 = v => [1, 0, -1].includes(v), count = v => Number.isInteger(v) && v >= 0 && v < 1e6;
const ASKS = ['back', 'draw', 'pause', 'resume'], DRAWS = ['', 'agreed', 'repetition', 'fifty'];
function tidy(g) {
  if (g && typeof g === 'object' && g.id === net.id && Number.isInteger(g.v) && g.v !== 4 && !net.old) { net.old = true; setTimeout(lobby); }  // a friend with the game as it was before, or as it will be
  if (!g || typeof g !== 'object' || g.v !== 4 || !/^[a-z0-9]{6,12}$/.test(g.id) || !side3(g.seat) || !Number.isFinite(g.t) || !Number.isInteger(g.round) || g.round < 0 || g.round > 999 || !text(g.moves)) return null;
  if (!(g.limit === null || LIMITS.includes(g.limit)) || !text(g.clock) || g.clock.length !== (g.limit ? g.moves.length : 0) || !side3(g.flag) || !side3(g.quit) || !DRAWS.includes(g.draw) || !count(g.halt) || !count(g.back) || !count(g.no) || !(g.ask === null || (Array.isArray(g.ask) && g.ask.length === 3 && count(g.ask[0]) && count(g.ask[1]) && ASKS.includes(g.ask[2]))) || !(g.run >= 0 && g.run < 1e9)) return null;
  const out = { id: g.id, seat: g.seat, t: g.t, round: g.round, moves: g.moves, clock: g.clock, limit: g.limit, flag: g.flag, quit: g.quit, draw: g.draw, halt: g.halt, run: g.run, back: g.back, ask: g.ask, no: g.no, name: plain(g.name) };
  return Object.defineProperty(out, 'at', { value: Date.now() });  // when it came; not listed, so that two copies of the same news still compare as equal
}
/* Clocks online. Each page keeps its own player's time and the friend's page follows it. So what a friend says of a turn's
   length (`run`) counts in full for their own clock, and for mine only as far as I was out of reach myself: `down` is the last
   stretch this page spent unconnected or asleep, `upAt` since when it has been reachable without a break. */
const runOf = f => f.run + (f.limit && f.moves && !f.flag && !f.quit && !f.draw && f.halt % 2 === 0 ? Date.now() - f.at : 0);                       // their count, brought up to now
const outage = run => { const d = net.down, now = Date.now(); return d ? Math.max(0, (net.upAt ? d[1] : now) - Math.max(d[0], now - run)) : 0; };
const turnOf = f => f.moves.length / 3 % 2 ? -1 : 1, owed = f => { const run = runOf(f); return !net.seat || turnOf(f) !== net.seat * (f.round % 2 ? -1 : 1) ? run : Math.min(run, outage(run)); };
const others = () => (net.room?.peers() ?? []).filter(o => o.g.id === net.id);
const publish = () => net.room?.set(() => ({ v: 4, id: net.id, seat: net.seat, t: net.t, round: net.round, moves: net.moves, clock: net.clock, limit: net.limit, flag: net.flag, quit: net.quit, draw: net.draw, halt: net.halt, run: app.foe === 'online' ? spent() : 0, back: net.back, ask: asking() ? [net.ask.k, net.ask.to, net.ask.what] : null, no: net.answered, name: myName }));
async function connect() {
  const id = net.id, turn = ++net.tries; hangUp(); net.since = Date.now(); lobby(); setTimeout(() => { if (turn === net.tries) lobby(); }, 12000);
  try { const room = await SundialRoom.open(id, { check: tidy, changed: () => { if (turn === net.tries && net.room) settle(); } }); if (turn !== net.tries || net.id !== id) return room.close(); net.room = room; publish(); settle(); }
  catch { if (turn === net.tries) { net.fault = true; lobby(); } }
}
function hangUp() { $('plea').hidden = true; net.room?.close(); net.room = null; net.fault = net.old = false; }
// What to say when moves can't get through. Short gaps pass without a word.
let fretting = 0;
function fret() {
  const now = () => !net.id || !net.playing ? '' : !net.room?.connected() ? 'lost' : !net.friend ? (app.limit ? 'awayTimed' : 'away') : '', set = () => { fretting = 0; const t = now(); if (t === net.trouble) return; net.trouble = t; if (app.foe === 'online' && app.mode === 'play' && !app.over) refresh(); };
  if (net.trouble || !now()) { clearTimeout(fretting); set(); } else if (!fretting) fretting = setTimeout(set, 2500);
}

function openTable(id, side = 0, limit = null) {
  const old = [tab.get(), store.get('net2')].find(v => v?.id === id), kept = tab.get()?.id === id; if (app.mode !== 'title') title();
  Object.assign(net, { id, seat: side || old?.seat || 0, t: kept ? old.t : Date.now(), round: old?.round ?? 0, moves: old?.moves ?? '', clock: old?.clock ?? '', flag: old?.flag ?? 0, quit: old?.quit ?? 0, draw: old?.draw ?? '', halt: old?.halt ?? 0, turnAt: old?.turnAt ?? 0, held: old?.held ?? 0, limit: old?.limit ?? limit, back: old?.back ?? 0, ask: old?.ask?.what ? old.ask : null, asks: old?.asks ?? 0, answered: old?.answered ?? 0, names: { 1: plain(old?.names?.[1]), '-1': plain(old?.names?.[-1]) }, friend: null, playing: false, trouble: '', met: -1, step: false, rival: '', upAt: 0, down: [Number.isFinite(old?.at) ? old.at : Date.now(), Date.now()] });
  if (!replay(net.moves) || net.clock.length !== (net.limit ? net.moves.length : 0)) wipe(); document.body.classList.add('wait'); mark('game-' + id); keepNet(); sound.start(); connect();
}
const wipe = () => Object.assign(net, { moves: '', clock: '', flag: 0, quit: 0, draw: '', halt: 0, turnAt: 0, held: 0, back: 0, ask: null });
function leaveTable() { if (!net.id) return; hangUp(); net.tries++; Object.assign(net, { id: null, seat: 0, moves: '', names: { 1: '', '-1': '' }, friend: null, playing: false, trouble: '' }); call(); document.body.classList.remove('wait'); mark(''); }
function lobby() {
  if (!net.id || net.playing) return; const mine = net.seat !== 0, on = net.room?.connected(); $('lobbyTitle').textContent = net.fault ? W.notConnected : mine ? W.inviteTitle : W.finding;
  $('lobbyNote').textContent = net.fault ? W.fault : !mine ? W.keepOpen : PAGE ? W.sendLink : W.sendCode;
  $('invite').hidden = net.fault || !mine; $('link').value = PAGE ? PAGE + '#game-' + net.id : net.id; $('link').setAttribute('aria-label', PAGE ? W.linkLabel : W.codeLabel); if (!copied) $('copy').textContent = PAGE ? W.copyLink : W.copyCode;
  $('waiting').textContent = net.fault ? '' : net.old ? W.oldFriend : on ? W.waiting : Date.now() - net.since > 11000 ? W.unreachable : W.connecting;
}
// Decide who sits where. Every page runs the same rules on the same facts, so they agree without a referee.
const further = (a, b) => a.round !== b.round ? a.round > b.round : a.back !== b.back ? a.back > b.back : a.moves.length > b.moves.length && a.moves.startsWith(b.moves);
function settle() {
  if (!net.id || !net.room) return; const all = others(), me = net.room.me; let seat = net.seat;
  // Two pages on one seat: the one whose game has gone further keeps it (the same player, carrying on from another device), and otherwise the one
  // that sat down first. The page I am playing against cannot have my seat. The same sitting time is my own page from before a reload.
  if (seat && all.some(o => o.g.seat === seat && !(net.playing && o.peer === net.rival) && (further(o.g, net) || (!further(net, o.g) && o.g.t < net.t)))) seat = 0;
  if (!seat && !net.playing) { const w = all.some(o => o.g.seat === 1), b = all.some(o => o.g.seat === -1); if (w !== b) seat = w ? -1 : 1; else if (!w && all.length && all.every(o => me < o.peer)) seat = 1; }
  const moved = seat !== net.seat; if (moved) { net.seat = seat; net.t = Date.now(); keepNet(); publish(); }
  const seated = all.filter(o => seat ? o.g.seat === -seat : o.g.seat).sort((a, b) => a.g.t - b.g.t || b.order - a.order); net.friend = seated[0] ?? null; if (seat && net.friend) net.rival = net.friend.peer; const were = net.names[1] + '\n' + net.names[-1]; for (const o of seat ? seated.slice(0, 1) : [...seated].reverse()) net.names[o.g.seat] = o.g.name; call(); if (were !== net.names[1] + '\n' + net.names[-1]) { keepNet(); if (net.playing && app.mode === 'play' && !moved) refresh(); } fret();  // after a reload the newer of two copies is the live one
  if (net.friend && (!net.playing || (moved && app.mode === 'play'))) { net.limit ??= net.friend.g.limit ?? 0; catchUp(net.friend.g); return seatDown(); }
  lobby(); if (net.playing) { pull(); weigh(); }
}
/* Some things take two: taking a move back, a draw, stopping the clocks and letting them go on. One player asks; only the
   other's page can say yes, and the one who asked follows only if that is what they asked for. Every move taken back is counted
   in `back`, every stop and go of the clocks in `halt`, so odd means stopped. A request falls once the other plays on instead. */
const asking = () => net.ask && !net.ask.off;
const inStep = () => { const f = net.friend?.g; return !!f && f.round === net.round && f.back === net.back && f.halt === net.halt && f.moves === net.moves; };  // the friend's page shows the game as mine does
const backTo = () => { const n = app.game.undo.length, to = n - (app.game.side === app.side ? 2 : 1); return to >= 0 ? to : -1; };  // up to my own last move
function ask(what) { const to = what === 'back' ? backTo() : app.game.undo.length; if (!net.seat || app.mode !== 'play' || app.over || asking() || to < 0 || !inStep()) return; net.ask = { k: net.asks = Math.max(net.asks, net.friend.g.no) + 1, to, what }; app.word = ''; keepNet(); publish(); sound.lift(); refresh(); weigh(); }
const granted = f => net.ask?.what === 'back' && f.back === net.back + 1 && f.moves.length === net.ask.to * 3 && net.moves.startsWith(f.moves);
function rewind(n, run = 0) {
  const g = app.game; app.turn++; asked++; tweens.clear(); flying = false; orbit.enabled = true; Object.assign(app, { busy: false, picked: -1, moves: [], hint: null, offered: -9 }); $('promo').hidden = true; net.ask = null;
  while (g.undo.length > n) { g.unmake(); app.names.pop(); app.used.pop(); } app.since = Date.now() - run; view.aim = hourAt(n); setBoard(); save(); sound.lift(); next();
}
const pleaded = () => { // what the friend is asking for, if it is still up to me
  const f = net.friend?.g, n = app.game.undo.length, mine = asking() ? net.ask : null; if (!f?.ask || !net.seat || app.over || app.busy || app.mode !== 'play' || app.foe !== 'online' || f.round !== net.round || f.back !== net.back || f.halt !== net.halt || f.moves !== net.moves || f.ask[0] <= net.answered) return null;
  const [, to, what] = f.ask; if (mine && (mine.what !== what ? net.seat === 1 : what === 'back' && mine.to < to)) return null;       // of two different requests at once the first seat's stands, and of two moves to take back the earlier one
  if (what === 'back') return !app.paused && to >= 0 && n - to === (app.game.side === app.side ? 1 : 2) ? f.ask : null;
  return (what === 'resume') === app.paused && (n === to || (n === to + 1 && app.game.side === app.side)) ? f.ask : null;
};
let rung = 0;
function weigh() { // is the friend waiting for an answer?
  const q = pleaded(), was = $('plea').hidden; if (q && asking()) { if (q[2] !== 'back' && q[2] === net.ask.what) return grant(q); net.ask = null; keepNet(); publish(); refresh(); }  // both asked for the same: that is a yes
  if (!q) { $('plea').hidden = true; return; } const [, to, what] = q, too = app.names[to + 1]; question(what === 'back' ? W.plea(W.san(app.names[to]), too && W.san(too)) : W.pleas[what], what); if (was && rung !== q[0]) sound.bell(494, .1); rung = q[0];
}
function grant([k, to, what]) {
  net.answered = k; $('plea').hidden = true; if (what === 'back') { net.back++; app.word = 'youAllowed'; rewind(to); } else if (what === 'draw') conclude({ draw: 'agreed' }); else { net.ask = null; turnClocks(net.halt + 1); }
}
const turnClocks = n => { net.halt = n; freeze(n % 2 === 1); }, claimAt = moves => { const g = new S.Game(); for (const m of replay(moves) ?? []) g.make(m); return g.claim(); };
// The friend's page says it is a draw: I offered one, or the position they stopped at gives them the right to it.
const drawStands = f => !net.seat ? f.moves === net.moves : f.draw === 'agreed' ? net.ask?.what === 'draw' && f.no === net.ask.k : net.moves.startsWith(f.moves) && claimAt(f.moves) === f.draw;
const REFUSED = { back: 'friendRefused', draw: 'drawRefused', pause: 'pauseRefused', resume: 'resumeRefused' };
$('allow').onclick = () => { if (app.foe === 'friend') conclude({ draw: 'agreed' }); else { const q = pleaded(); if (q) grant(q); else weigh(); } canvas.focus({ preventScroll: true }); };
$('refuse').onclick = () => { if (app.foe === 'friend') { $('plea').hidden = true; app.word = 'drawRefused'; sound.no(); refresh(); } else { const q = pleaded(); if (q) { net.answered = q[0]; keepNet(); publish(); } weigh(); } canvas.focus({ preventScroll: true }); };

function catchUp(f) {
  const same = f.round === net.round, on = f.moves.startsWith(net.moves) && f.moves.length > net.moves.length; if (!((f.round > net.round && !net.moves) || (same && (f.back === net.back ? on : f.back > net.back && (!net.moves || !net.seat || granted(f)))))) return;
  if (!replay(f.moves)) return; const me = net.seat * (f.round % 2 ? -1 : 1), held = !!net.seat && !!net.moves && same, live = held && net.playing;   // held: a player who has part of this game already; live: and is at the board now
  if (live && ((f.limit ?? 0) !== (net.limit ?? 0) || (f.back === net.back && (f.moves.length !== net.moves.length + 3 || turnOf(net) === me)))) return;  // at the board, a player takes one move of the friend's at a time
  const run = held ? owed(f) : runOf(f), own = v => live && v === me;                                                                                         // and nothing said in their own name. A page just opened takes the game as it finds it: it may have gone on from another device
  Object.assign(net, { round: f.round, moves: f.moves, clock: held ? net.clock.slice(0, f.clock.length) + f.clock.slice(net.clock.length) : f.clock, limit: held ? net.limit : f.limit ?? 0, flag: own(f.flag) ? net.flag : f.flag, quit: own(f.quit) ? net.quit : f.quit, draw: live ? net.draw : f.draw, halt: live ? net.halt : f.halt, turnAt: Date.now() - run, held: run, back: f.back, ask: null });  // a page new to the game takes the turn's length as it is told
}
function seatDown() { net.playing = true; begin({ foe: 'online', side: mySide(), moves: replay(net.moves) ?? [], limit: net.limit ?? 0, used: readTimes(net.clock), spent: net.halt % 2 ? net.held : net.turnAt ? Date.now() - net.turnAt : 0, out: net.flag, quit: net.quit, draw: net.draw, paused: net.halt % 2 === 1 }); if (!net.seat) app.side = 0; refresh(); sound.bell(587, .12); }
// Take in what the friend has played since we last looked.
function pull() {
  if (!net.friend || app.foe !== 'online' || app.mode !== 'play') return; const f = net.friend.g, step = inStep(); if (f.round === net.round) net.met = net.round;
  if (app.over) endNote(); else if (step !== net.step) refresh();
  if (f.round > net.round) { if (!net.moves || !net.seat) { wipe(); catchUp(f); if (net.round === f.round) seatDown(); } else if (!app.over && app.word !== 'gone') { app.word = 'gone'; refresh(); } return; }
  if (f.round < net.round) return;
  if (app.over) { // I called time on a friend who was out of reach, and their own clock says the move was made in time: theirs is the clock that counts
    if (app.over.why === 'clock' && net.seat && app.out === -app.side && f.back === net.back && !f.flag && !f.quit && !f.draw && f.moves.length === net.moves.length + 3 && f.moves.startsWith(net.moves)) { net.flag = 0; catchUp(f); if (net.moves === f.moves) { seatDown(); app.word = 'inTime'; keepNet(); publish(); refresh(); } }
    return; }
  if (net.seat && f.quit === -app.side) return resign(f.quit);                                // what a friend says of their own side is final, whatever else crossed on the way
  if (net.seat && app.limit && f.flag === -app.side) return outOfTime(f.flag);
  if (f.draw && drawStands(f)) return conclude({ draw: f.draw });
  if (!net.seat && f.back !== net.back) { catchUp(f); return seatDown(); }
  if (f.halt !== net.halt && (!net.seat || (f.halt === net.halt + 1 && net.ask?.what === (app.paused ? 'resume' : 'pause') && f.no === net.ask.k))) { net.ask = null; turnClocks(f.halt); if (app.paused && (!net.seat || app.game.side === -app.side)) app.held = f.run; }
  if (net.ask && f.back === net.back) { if (f.moves.length > net.moves.length) { net.ask = null; app.word = ''; } else if (f.no === net.ask.k) { const { off, what } = net.ask; net.ask = null; if (!off) { app.word = REFUSED[what]; sound.no(); } keepNet(); publish(); refresh(); } }
  else if (granted(f)) { net.back = f.back; app.word = 'friendAllowed'; return rewind(net.ask.to, app.limit ? owed(f) : 0); }
  if (f.back !== net.back) return; if (f.flag && net.moves.startsWith(f.moves) && lostOnTime(f)) return outOfTime(f.flag);
  if (f.quit && !net.seat && net.moves.startsWith(f.moves)) return resign(f.quit);
  if (net.seat && !app.busy && step && f.halt === net.halt && app.game.side === -app.side) { if (app.paused) app.held = f.run; else if (running() && f.run > 0) app.since = Date.now() - runOf(f); }  // their clock, as they count it
  if (app.busy || f.moves.length <= net.moves.length || !f.moves.startsWith(net.moves)) return;
  const rest = f.moves.slice(net.moves.length); if (rest.length > 3) { if (!net.seat) { catchUp(f); seatDown(); } return; }
  if (net.seat && app.game.side === app.side) return; const m = unpack(app.game, rest); if (m !== undefined) commit(m, false, app.limit ? readTimes(f.clock).at(-1) : 0, app.limit ? owed(f) : 0);
}
// A friend may say my time is up. My own clock has to agree: the time I had left when the move they are waiting for began, against how long that move took me, or has taken so far.
function lostOnTime(f) { if (!app.limit) return false; if (!net.seat) return true; const n = f.moves.length / 3; if (f.flag !== app.side || turnOf(f) !== app.side) return false; const before = app.used.slice(0, n).reduce((t, u, i) => t + ((i % 2 ? -1 : 1) === app.side ? u : 0), 0); return (n < app.used.length ? app.used[n] : spent()) > app.limit - before - 1000; }
// The second line of the result. Online, a new game can start once both pages show that this one ended the same way.
const sameEnd = f => f.round === net.round && (!!(f.quit || f.flag || f.draw) || (!net.quit && !net.flag && !net.draw && f.moves === net.moves));
function endNote() {
  if (!app.over) return; const f = net.friend?.g, seated = app.foe === 'online' && !!net.seat, ahead = seated && !!f && f.round > net.round, ok = !seated || ahead || (!!f && sameEnd(f));
  const text = [verdict()[1], ahead ? W.friendReady : ok ? '' : W.againSoon].filter(Boolean).join(' '); if ($('endNote').textContent !== text) $('endNote').textContent = text; $('again').disabled = !ok;
  if (document.body.classList.contains('looking')) $('note').textContent = ahead ? W.friendReady : app.foe === 'online' ? '' : W.undoLast;
}
function rematch() { net.round++; wipe(); keepNet(); if (net.friend) catchUp(net.friend.g); seatDown(); publish(); }
let copied = 0; $('copy').onclick = async () => { const done = t => { $('copy').textContent = t; clearTimeout(copied); copied = setTimeout(() => { copied = 0; lobby(); }, 2200); }; try { await navigator.clipboard.writeText($('link').value); done(W.copied); } catch { $('link').select(); done(W.copyKeys); } };
$('back').onclick = () => { leaveTable(); title(); };
const fromHash = () => { const id = /^#game-([a-z0-9]{6,12})$/.exec(location.hash)?.[1]; if (id && id !== net.id) openTable(id); return !!id; }; addEventListener('hashchange', fromHash);
$('myName').value = myName; $('myName').onchange = () => { rename($('myName').value); $('myName').value = myName; };
for (const b of document.querySelectorAll('.rename')) b.onclick = () => { $('rename').hidden = !$('rename').hidden; $('newName').value = myName; $('newName').focus(); };
const named = () => { $('rename').hidden = true; canvas.focus({ preventScroll: true }); }; $('rename').onsubmit = e => { e.preventDefault(); rename($('newName').value); $('myName').value = myName; named(); }; $('rename').onkeydown = e => { if (e.key === 'Escape') named(); };
$('code').oninput = () => { $('codeNote').textContent = ''; };
$('enter').onsubmit = e => { e.preventDefault(); const t = $('code').value.trim().toLowerCase(), id = (/#game-([a-z0-9]{6,12})$/.exec(t) ?? /^([a-z0-9]{6,12})$/.exec(t))?.[1]; if (!id) { $('codeNote').textContent = W.badCode; return $('code').focus(); } $('code').value = ''; openTable(id); };
addEventListener('pagehide', () => { if (app.mode === 'play' && app.foe !== 'online' && !app.over) save(); keepNet(); net.room?.close(); }); addEventListener('pageshow', e => { if (e.persisted && net.id) connect(); });
addEventListener('pointerdown', () => { if (sound.ctx?.state === 'suspended') sound.ctx.resume(); }, true);

/* ---------- Language ---------- */
const showLang = () => { const other = document.documentElement.lang === 'tr' ? ['en', 'English'] : ['tr', 'Türkçe'], b = $('lang'); b.lang = b.value = other[0]; b.firstChild.textContent = b.title = other[1]; b.setAttribute('aria-label', other[1]); b.lastChild.textContent = other[0].toUpperCase(); };
$('lang').onclick = () => { // say everything on the screen again in the other language
  const l = $('lang').value; store.set('lang', l); unsure(); showMenu(''); $('promo').hidden = true; W = SundialWords.dress(l); showLang(); $('line').textContent = W.lines[theme.key]; $('codeNote').textContent = '';
  for (const b of $('tunes').children) b.lastChild.textContent = W.music[b.value]; for (const b of $('realms').children) b.lastChild.textContent = W.worlds[b.value]; showSound(); if (app.mode === 'title') offers(); lobby(); listed = null; refresh();
  if (app.end && app.over) { $('endTitle').textContent = verdict()[0]; if (document.body.classList.contains('looking')) say(verdict()[0]); endNote(); } if (!$('plea').hidden) { if (app.foe === 'friend') question(W.drawHere(app.game.side), 'draw'); else weigh(); } };
showLang();

/* ---------- Title: a day passes over the board every minute ---------- */
let titleT = 0;
function titleCam(dt) { titleT += dt; const narrow = camera.aspect < .9; const c = { az: -1.42 + (calm ? 0 : Math.sin(titleT * .045) * .5), pol: narrow ? 1.33 : 1.36, dist: narrow ? 31 : 21 }; orbit.target.set(0, .4, 0); applyCam(c);
  const w = canvas.clientWidth, h = canvas.clientHeight; camera.setViewOffset(w, h, narrow ? 0 : -w * .17, narrow ? h * .24 : -h * .13, w, h); }
function title() {
  $('promo').hidden = true; app.turn++; asked++; tweens.clear(); flying = false; grab = null; Object.assign(app, { mode: 'title', game: new S.Game('r2q1rk1/ppp2ppp/2n1bn2/2bpp3/4P3/2PP1N2/PPBN1PPP/R1BQ1RK1 w - - 0 1'), picked: -1, moves: [], busy: false, over: null, hint: null, paused: false, word: '' }); $('plea').hidden = $('rename').hidden = true; document.body.className = net.id ? 'title wait' : 'title'; $('ending').hidden = true; orbit.enabled = false; view.eclipse = 0; view.inset = 0; view.hour = 5.75; playSide = 1; setBoard(); paintWorld(); resize(); titleCam(0);
  offers();
}
function offers() { const g = savedGame(), n = savedNet(); $('resume').hidden = !(n || g); $('resume').textContent = n ? W.resumeOnline : W.resume; syncSide(); }
function titleTick(dt) { titleCam(dt); if (!calm) { view.hour += dt * .42; if (view.hour >= 30) view.hour -= 24; paintWorld(); } }

/* ---------- Frame loop ---------- */
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - lastT) / 1000), raw = now - lastT; lastT = now; U.time.value = now / 1000; water.material.uniforms.time.value = calm ? 0 : now / 1000;
  resize(); stepTweens(now); if (app.mode === 'title') titleTick(dt); else { const want = wantInset(); view.inset = Math.abs(want - view.inset) < .5 || calm ? want : lerp(view.inset, want, 1 - Math.exp(-dt * 5)); const w = canvas.clientWidth, h = canvas.clientHeight; if (view.inset) camera.setViewOffset(w, h, view.inset / 2, 0, w, h); else if (camera.view?.enabled) camera.clearViewOffset(); if (orbit.enabled) orbit.update();
    if (app.mode === 'play' && view.hour !== view.aim) { const d = view.aim - view.hour; view.hour = Math.abs(d) < .004 ? view.aim : view.hour + d * (1 - Math.exp(-dt * 2)); if (view.hour === view.aim) sound.chord(view.aim); paintWorld(); } }
  const arr = state.array, k = calm ? 1 : 1 - Math.exp(-dt * 7);
  for (let s = 0; s < 64; s++) { const i = s * 4; arr[i] += ((s === hover && app.picked >= 0 && s !== app.picked && !aimed.has(s) ? 1 : 0) - arr[i]) * Math.min(1, k * 2.5); arr[i + 1] = markers[s]; arr[i + 3] = recent[s]; }
  state.needsUpdate = true; pieces.forEach((m, s) => { const u = m.material.userData.u, up = s === app.picked, lit = up || (app.hint && s === S.from(app.hint)) ? 1 : s === hover && m.userData.p * app.game.side > 0 ? .55 : 0; u.uPick.value += (lit - u.uPick.value) * Math.min(1, k * 2); u.uAim.value += ((aimed.has(s) ? s === hover ? 1.6 : 1 : 0) - u.uAim.value) * Math.min(1, k * 2);
    if (m.userData.held && $('promo').hidden) { m.userData.held = m.userData.busy = false; m.position.copy(at(s)).setY(TOP); }
    const y = TOP + (up ? .14 : 0); if (!m.userData.busy && !(grab?.moved && grab.mesh === m) && m.position.y !== y) { m.position.y += (y - m.position.y) * Math.min(1, k * 2); if (Math.abs(m.position.y - y) < .001) m.position.y = y; wakeShadows = true; } });
  if (sunMoved && ++sunWait > 2) { wakeShadows = true; sunMoved = false; sunWait = 0; } else renewEnv();   // the sun is slow: the shadows it moves are redrawn on every third frame
  if (wakeShadows) { renderer.shadowMap.needsUpdate = true; wakeShadows = false; }
  sandClock.step(dt); picture();
  if (raw < 250 && document.visibilityState === 'visible') pace(raw);
}
// Steady is worth more than fine. Frames are counted thirty at a time. When one in five comes late in two counts running,
// or a whole count crawls, the picture is made a step plainer. After a long steady stretch a finer picture is tried again,
// and each try that fails makes the next one wait three times longer.
const tempo = { seen: 0, late: 0, spent: 0, strikes: 0, steady: 0, patience: 40, rest: 2, trying: false };
function pace(raw) {
  const t = tempo; t.spent += raw; if (raw > 24) t.late++; if (++t.seen < 30) return;
  const bad = t.late > 5, crawl = t.spent > 1200, clean = !t.late; t.seen = t.late = t.spent = 0; if (t.rest) { t.rest--; return; }
  const step = d => { quality += d; size = ''; t.rest = 1; t.strikes = t.steady = 0; t.trying = d > 0; store.set('pace', [quality, t.patience]); };
  if (bad) { t.steady = 0; if ((++t.strikes > 1 || crawl) && quality > 0) { if (t.trying) t.patience = Math.min(t.patience * 3, 3000); step(-1); } return; }
  t.strikes = 0; t.steady = clean ? t.steady + 1 : 0; if (t.trying && t.steady > 7) t.trying = false;
  if (!t.trying && t.steady >= t.patience && quality < LEVELS.length - 1) step(1);
}

/* ---------- Start ---------- */
{ const c = store.get('choice'); if (c) { for (const [n, v] of [['foe', c.foe], ['side', c.side], ['limit', c.limit]]) { const el = document.querySelector(`input[name=${n}][value="${v}"]`); if (el) el.checked = true; } syncSide(); } sound.on = store.get('sound') !== false; applyTheme(store.get('theme')); above = !!store.get('above'); $('above').setAttribute('aria-pressed', above); }
addEventListener('resize', () => { resize(); $('moves').scrollTop = $('moves').scrollHeight; $('moves').scrollLeft = $('moves').scrollWidth; });
{ const [q, wait] = [store.get('pace')].flat(); if (Number.isInteger(q) && q >= 0 && q < LEVELS.length) { quality = q; if (wait >= 40 && wait <= 3000) tempo.patience = wait; } }
// Every shader the game will ever want is built and used once now, behind the curtain. A shader is only finished by the
// graphics card when something is first drawn with it, and that takes about a twentieth of a second: the first piece picked
// up, the first capture, the first clock, the first change of world would each stop the picture for a moment otherwise.
// So one picture is drawn with everything in it: whatever is hidden shows, and one of each thing made later stands in.
function warmUp() {
  const bit = new THREE.SphereGeometry(1, 4, 2), dust = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)).setAttribute('rnd', new THREE.Float32BufferAttribute(12, 4)), sand = newGrit(), stand = new THREE.Group();
  for (const m of [...floatMat, bloomMat]) { const i = new THREE.InstancedMesh(bit, m, 1); i.setColorAt(0, new THREE.Color()); stand.add(i); }
  stand.add(new THREE.Points(dust, airMat), new THREE.Points(dust, sand)); grit.push(sand);
  const hidden = [], culled = []; scene.add(stand); scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  resize(); renderer.shadowMap.needsUpdate = true; picture();
  for (const o of hidden) o.visible = false; for (const o of culled) o.frustumCulled = true; scene.remove(stand);
  stand.children.forEach(c => c.dispose?.()); bit.dispose(); dust.dispose(); wakeShadows = true;
}
title(); warmUp(); frame(performance.now()); $('loading').remove();
globalThis.sundial = { app, net, view, camera, pieces, renderer, begin, choose, title, undo, squareAt, see(h) { view.hour = view.aim = h; paintWorld(); }, project: (n, up = 0) => { const v = at(n.charCodeAt(0) - 97 + (n.charCodeAt(1) - 49) * 8).setY(TOP + up).project(camera), r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; } };  // for poking at from the console
fromHash();
