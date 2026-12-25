/* The hand-written parts of the shaders. */

// Cloudy noise. It is worked out once into a small picture that repeats every 32 units (see BAKE) and read from there: fbm() is the value,
// slope() how fast it changes to either side. Working it out again for every pixel was most of what a picture used to cost.
export const HASH = `float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}`;
export const NOISE = `uniform sampler2D noiseMap;
  ${HASH}
  float fbm(vec2 p){return texture2D(noiseMap,p*.03125).r;}
  float fbmAt(vec2 p){return textureLod(noiseMap,p*.03125,0.).r;}
  vec2 slope(vec2 p){return texture2D(noiseMap,p*.03125).gb;}`;
export const FLAT = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export const BAKE = `varying vec2 vUv;${HASH}
  float cell(vec2 p,float n){return hash(mod(p,n)+.5);}
  float vnoise(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(cell(i,n),cell(i+vec2(1,0),n),f.x),mix(cell(i+vec2(0,1),n),cell(i+vec2(1,1),n),f.x),f.y);}
  float fbm(vec2 p){float a=.5,s=0.,n=32.;for(int i=0;i<4;i++){s+=a*vnoise(p,n);p=p*2.+17.;n*=2.;a*=.5;}return s;}
  void main(){vec2 p=vUv*32.;float e=.03;gl_FragColor=vec4(fbm(p),(fbm(p+vec2(e,0.))-fbm(p-vec2(e,0.)))/(2.*e),(fbm(p+vec2(0.,e))-fbm(p-vec2(0.,e)))/(2.*e),1.);}`;

// The sky is painted twice: round the world, on the inside of a dome, and flat, as a panorama (PANORAMA) from which the
// light that the stones and pieces mirror is made.
export const DOME = 'varying vec3 vDir;void main(){vec4 w=modelMatrix*vec4(position,1.);vDir=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}';
export const SKY = `#ifdef PANORAMA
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
    vec2 q=d.xz/(y+.18);float cl=fbmAt(q*vec2(.9,2.3)+vec2(time*.006,0.));cl=smoothstep(.5,.86,cl)*smoothstep(.02,.16,y)*(1.-smoothstep(.5,.95,y));
    c=mix(c,mix(low*1.12,glow,.28*pow(s,3.)),cl*mix(.6,.16,night));
    if(stars*starry*max(night,eclipse)>0.){vec2 st=vec2(atan(d.z,d.x)*60.,asin(clamp(d.y,-1.,1.))*60.);vec2 id=floor(st);vec2 o=fract(st)-.5-(vec2(hash(id),hash(id+7.))-.5)*.6;
      float star=stars*step(.93,hash(id+3.))*smoothstep(.02+.1*hash(id+11.),.0,length(o))*(.5+.5*sin(time*1.4+hash(id)*40.));c+=star*max(night,eclipse*.8)*smoothstep(.03,.3,y)*1.3*starry;}
    c=mix(c,c*vec3(.2,.15,.3)+vec3(.05,.008,.03)*exp(-y*5.)*night,eclipse);
    float sd=acos(clamp(dot(d,sunDir),-1.,1.)),disc=smoothstep(.052,.047,sd);
    c=mix(c,glow*4.5+vec3(1.4,1.,.5),disc*up*(1.-eclipse)*sunOn);
    if(eclipse>0.){float corona=exp(-max(sd-.05,0.)*26.)*(.75+.5*fbmAt(vec2(atan(d.y-sunDir.y,d.x-sunDir.x+d.z-sunDir.z)*5.,time*.3)));
      c=mix(c+vec3(1.,.86,.7)*corona*2.2*eclipse*up,vec3(.004,.002,.012),disc*eclipse*up);}
    if(aurora>0.){vec2 a=d.xz/(y+.3);float w=fbmAt(vec2(a.x*.9+time*.012,a.y*.35-time*.006)),veil=smoothstep(.42,.8,w)*smoothstep(.02,.22,y)*(1.-smoothstep(.45,.82,y)),rays=.5+.5*fbmAt(vec2(a.x*9.+w*6.,time*.08));
      c+=mix(vec3(.12,1.,.5),vec3(.55,.3,1.),smoothstep(.4,.85,y+.25*w-.1))*veil*rays*aurora*1.15*(1.-eclipse*.7);}
    if(night>0.){float md=acos(clamp(dot(d,moonDir),-1.,1.)),m=smoothstep(.05,.047,md)*smoothstep(-.08,.04,moonDir.y);
      c+=(vec3(1.,.12,.05)*exp(-md*7.)*.5*eclipse+vec3(.5,.62,1.)*exp(-md*11.)*.34)*night;
      if(m>0.){float f=fbmAt(d.xy*34.);c=mix(c,mix(vec3(1.5,1.6,1.8)*(.62+.5*f),vec3(1.7,.26,.1)*(.55+.7*f),eclipse),m*night);}}
  #ifdef PANORAMA
    if(d.y<-.051)c=ground;
  #endif
    gl_FragColor=vec4(c,1.);}`;

// Still water that mirrors everything above it.
export const WATER = { vertex: `uniform mat4 textureMatrix;varying vec4 vUv;varying vec3 vW;void main(){vUv=textureMatrix*vec4(position,1.);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragment: `uniform vec3 color,deep,low;uniform sampler2D tDiffuse;uniform float time,lava;varying vec4 vUv;varying vec3 vW;${NOISE}
  void main(){vec3 v=cameraPosition-vW;float dist=length(v);v/=dist;vec2 p=vW.xz;
    vec2 n=slope(p*.55+vec2(time*.05,time*.03))*.55+slope(p*1.7-vec2(time*.06,-time*.04))*.85;
    float near=1./(1.+dist*.03);vec2 uv=vUv.xy/vUv.w+n*vec2(.02,.024)*near;vec3 r=texture2D(tDiffuse,uv).rgb;
    float f=pow(1.-clamp(dot(normalize(vec3(-n.x*.12,1.,-n.y*.12)),v),0.,1.),2.4);
    vec3 c=mix(deep,r,mix(.5,1.,f));
    c*=mix(1.,.8,smoothstep(8.6,7.4,length(p)));
    if(lava>0.){float far=smoothstep(50.,240.,dist);vec2 q=p*.16+vec2(time*.006,-time*.004);float cr=abs(fbm(q)-.5)+.5*abs(fbm(q*2.7+5.)-.5),hot=smoothstep(.11,0.,cr)*(1.-far);
      c=mix(c*.45,vec3(2.4,.6,.08)*(.7+.3*sin(time*.7+fbm(q*3.)*9.)),hot*lava)+vec3(.55,.1,.015)*far*lava;}
    gl_FragColor=vec4(mix(c,low,smoothstep(160.,800.,dist)*.7),1.);}` };

const put = (text, pairs) => { for (const [a, b] of pairs) { if (!text.includes(a)) throw new Error('no ' + a + ' in this version of Three.js'); text = text.replace(a, a + '\n' + b); } return text; };
export const stoneGrain = noiseMap => sh => { sh.uniforms.noiseMap = noiseMap; sh.vertexShader = put(sh.vertexShader, [['#include <common>', 'varying vec3 vWp;'], ['#include <begin_vertex>', 'vWp=(modelMatrix*vec4(position,1.)).xyz;']]);
  sh.fragmentShader = put(sh.fragmentShader, [['#include <common>', `varying vec3 vWp;${NOISE}`], ['#include <color_fragment>', 'diffuseColor.rgb*=1.+.5*(fbm(vWp.xz*2.6+vWp.y*3.)-.5);']]); };

// aState: pointer over it, marker, unused, last-move tint.
export const tilePaint = U => sh => { Object.assign(sh.uniforms, { noiseMap: U.noiseMap, uTime: U.time, uNight: U.night, uMark: U.mark });
  sh.vertexShader = put(sh.vertexShader, [['#include <common>', 'attribute vec4 aState;varying vec4 vS;varying vec3 vL;varying vec3 vN2;varying vec2 vId;'], ['#include <begin_vertex>', 'vS=aState;vL=position;vN2=normal;vId=(instanceMatrix*vec4(0.,0.,0.,1.)).xz;']]);
  sh.fragmentShader = put(sh.fragmentShader, [['#include <common>', `varying vec4 vS;varying vec3 vL;varying vec3 vN2;varying vec2 vId;uniform float uTime,uNight;uniform vec3 uMark;vec3 gMark;${NOISE}\nfloat band(float x,float a,float b){float w=fwidth(x);return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}`],
    ['#include <color_fragment>', `gMark=vec3(0.);{vec2 p=vL.xz;vec2 g=p+vId*7.3;float v=fbm(g*3.1);diffuseColor.rgb*=.86+.3*v;diffuseColor.rgb*=1.-.14*smoothstep(.03,.0,abs(fbm(g*1.6+9.)-.5));
      float e=max(abs(p.x),abs(p.y)),hover=band(e,.42,.475),caught=band(e,.4,.475),check=band(e,.36,.475);
      if(vN2.y>.5){vec3 sun=uMark;float n=mix(1.,.45,uNight);
        diffuseColor.rgb=mix(diffuseColor.rgb,sun,vS.w*.42);
        gMark+=sun*n*vS.x*(.16+.8*hover);
        float m=vS.y;
        if(m>1.5&&m<2.5)gMark+=vec3(1.,.13,.07)*n*(.3+.9*caught);
        else if(m>3.5&&m<4.5)gMark+=sun*n*(.24+.9*hover);
        else if(m>4.5)gMark+=vec3(1.,.1,.07)*n*(.35+.9*check)*(.75+.25*sin(uTime*4.));}}`],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gMark;']]); };

// The pieces of both sides are drawn together. aLook: threatened, chosen, side (0 White, 1 Black).
export const pieceCoat = u => sh => { Object.assign(sh.uniforms, u);
  sh.vertexShader = put(sh.vertexShader, [['#include <common>', 'attribute float trim;attribute vec3 aLook;varying float vTrim;varying vec3 vP;varying vec3 vLook;'], ['#include <begin_vertex>', 'vTrim=trim;vP=position;vLook=aLook;']]);
  sh.fragmentShader = put(sh.fragmentShader, [['#include <common>', `varying float vTrim;varying vec3 vP;varying vec3 vLook;uniform float uNight,uSlit;uniform vec3 uCoat[2],uLamp[2],uTrim;uniform vec2 uFinish[2];uniform vec4 uWin;float gWin;vec3 gLamp;${NOISE}`],
    ['#include <color_fragment>', `gWin=0.;gLamp=mix(uLamp[0],uLamp[1],vLook.z);diffuseColor.rgb=mix(uCoat[0],uCoat[1],vLook.z);
      if(uWin.z>0.){float gap=uWin.w>1.?(uWin.y-uWin.x)/(uWin.w-1.):1.;float row=clamp(floor((vP.y-uWin.x)/gap+.5),0.,uWin.w-1.);float a=atan(vP.z,vP.x)/6.2831853*uWin.z+mod(row,2.)*.5;float r=length(vP.xz);
        float dx=(fract(a)-.5)*6.2831853*r/uWin.z,dy=vP.y-(uWin.x+row*gap);float w=.022,h=.05;float dd=max(abs(dx)-w,dy>h?length(vec2(dx,dy-h))-w:abs(dy)-h);gWin=(1.-smoothstep(-.004,.006,dd))*(1.-vTrim);}
      diffuseColor.rgb*=.92+.16*fbm(vP.xy*9.+vP.z*5.);
      if(uSlit>0.){float q=abs((vP.y-1.27)*.8-vP.x*.75);diffuseColor.rgb*=1.-.8*(1.-smoothstep(.012,.02,q))*step(1.14,vP.y)*step(.03,vP.x);}
      diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,vTrim);diffuseColor.rgb*=1.-gWin*.8;`],
    ['#include <metalnessmap_fragment>', 'vec2 polish=mix(uFinish[0],uFinish[1],vLook.z);metalnessFactor=mix(polish.y,.95,vTrim);roughnessFactor=mix(polish.x,.26,vTrim);'],
    ['#include <emissivemap_fragment>', `{float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.6);
      totalEmissiveRadiance+=gLamp*gWin*(.1+2.6*uNight)+vec3(1.,.1,.05)*(fr*1.5+.1)*vLook.x+vec3(1.,.6,.12)*(fr*1.5+.07)*vLook.y+gLamp*vTrim*.12*uNight+uNight*fr*vec3(.3,.36,.5)*.5;}`]]); };

// What a captured piece becomes.
export const GRIT = { vertex: `attribute vec4 rnd;uniform float t,tall,px;uniform vec3 wind;varying float vA;void main(){vec3 p=position;float start=(1.-p.y/tall)*.75+rnd.x*.22,k=max(t*2.3-start,0.);
    vec3 q=(modelMatrix*vec4(p,1.)).xyz;q+=wind*k*k*(.45+rnd.y*.9)+vec3(rnd.z-.5,0.,rnd.w-.5)*k*.7;q.y=max(q.y+k*.25*rnd.y-k*k*1.1,.085+rnd.x*.02);vA=1.-smoothstep(1.1,1.75,k);
    vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=(1.6+rnd.w*2.4)*px*18./-v.z;}`,
  fragment: 'uniform vec3 col;uniform float lit;varying float vA;void main(){if(length(gl_PointCoord-.5)>.5||vA<=.01)discard;gl_FragColor=vec4(col*lit,vA);}' };

// Snow, sparks and fireflies.
export const AIR = { vertex: `attribute vec4 rnd;uniform float t,size,fall,sway,high,px;varying float vA;void main(){float life=fract(rnd.y+t*abs(fall)*(.6+.8*rnd.w)),h=fall<0.?1.-life:fall>0.?life:rnd.y,turn=rnd.x*6.2832,far=2.5+sqrt(rnd.z)*27.;
      vec3 p=vec3(cos(turn)*far,-1.+h*high,sin(turn)*far);p.x+=sin(t*.5+rnd.w*50.)*sway*(.3+h);p.z+=cos(t*.4+rnd.x*50.)*sway*(.3+h);
      if(fall==0.){p.y+=sin(t*.6+rnd.z*40.)*.5;vA=pow(max(sin(t*1.7+rnd.w*60.),0.),6.);}else vA=fall>0.?(1.-life)*smoothstep(0.,.08,life):smoothstep(0.,.1,life);
      vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=min((.6+rnd.w)*size*px*14./max(-v.z,.5),28.*px);}`,
  fragment: 'uniform vec3 col;uniform float show;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;gl_FragColor=vec4(col,(1.-d*d)*vA*show);}' };

/* The sand in a glass is one solid shape cut by a level surface, and the cut follows gravity, so it slides as the glass swings. */
export const BULB = .46;
export const sandCut = u => sh => { Object.assign(sh.uniforms, u); sh.vertexShader = put(sh.vertexShader, [['#include <common>', 'varying vec3 vP;'], ['#include <begin_vertex>', 'vP=position;']]);
  sh.fragmentShader = put(sh.fragmentShader, [['#include <common>', `varying vec3 vP;uniform vec2 uUp;uniform float uTop,uBot,uFlow,uHot,uNight;uniform vec3 uUpView;${HASH}`],
    ['#include <clipping_planes_fragment>', `{float s=vP.y>0.?1.:-1.,r=length(vP.xz),lv=s>0.?uTop:uBot;lv+=uFlow*(s>0.?(r-.2)*.45*smoothstep(-.4,-.1,uTop):(.15-r)*.5*smoothstep(-.4,-.2,uBot));if(dot(vP.xy-vec2(0.,s*${BULB}),uUp)>lv)discard;}`],
    ['#include <color_fragment>', 'diffuseColor.rgb*=.78+.44*hash(floor(vP.xy*85.)+floor(vP.z*85.)*7.);'],
    ['#include <normal_fragment_begin>', 'if(!gl_FrontFacing)normal=normalize(uUpView);'],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*(.1+.85*uNight)+vec3(1.,.16,.04)*uHot;']]); };
export const glassEdge = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{float fr=pow(1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),2.4);vec3 sp=reflectedLight.directSpecular;diffuseColor.a=clamp(.05+.6*fr+max(sp.r,max(sp.g,sp.b))*.8,0.,.95);}\n#include <opaque_fragment>`); };
export const STREAM = { vertex: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;p.x=position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragment: `varying vec3 p;uniform float t,n;uniform vec3 col;${HASH}void main(){if(hash(vec2(floor(p.y*44.+t*46.),floor(p.x*120.)))<.3)discard;gl_FragColor=vec4(col*(1.15-.25*n),1.);}` };

// The glow, in three small steps, each a sixteenth of the one before: first only what is brighter than white, then twice more, wider and fainter.
export const DIM = `uniform sampler2D t;uniform vec2 px;uniform float cut;varying vec2 vUv;
  vec3 s(float x,float y){vec3 c=texture2D(t,vUv+vec2(x,y)*px).rgb;return cut>0.?c*smoothstep(cut,cut+.01,dot(c,vec3(.2126,.7152,.0722))):c;}
  void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++)for(int j=0;j<4;j++)c+=s(float(i)*2.-3.,float(j)*2.-3.);gl_FragColor=vec4(c/16.,1.);}`;
// The last step paints the screen: scene and glow are added, toned and coloured together.
export const FINALE = `uniform sampler2D t,g0,g1,g2;uniform vec2 p0,p1,p2;uniform vec3 glow;varying vec2 vUv;
  vec3 soft(sampler2D g,vec2 p){return (texture2D(g,vUv+p).rgb+texture2D(g,vUv-p).rgb+texture2D(g,vUv+vec2(p.x,-p.y)).rgb+texture2D(g,vUv+vec2(-p.x,p.y)).rgb)*.25;}
  void main(){gl_FragColor=vec4(texture2D(t,vUv).rgb+soft(g0,p0)*glow.x+soft(g1,p1)*glow.y+soft(g2,p2)*glow.z,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`;
