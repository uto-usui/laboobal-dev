import * as T from 'three'

// 街の模様と揺れは 36 の約数で繰り返す。原点を街区一つ分ずらしても、同じ石と同じ窓が同じ姿で残る。
export const TURN = (Math.PI * 2) / 36

const shadow: { light?: T.DirectionalLight } = {}
export const shadeWith = (light: T.DirectionalLight) => {
  shadow.light = light
}

/** 街のすべての材質が共有する値。光、風、時刻、人の位置をここだけで動かす。 */
export const scene = {
  uTime: { value: 8 },
  /** 街が立ち上がる輪の半径。人から遠い家ほど後に起きる。 */
  uRise: { value: 1e4 },
  uHero: { value: new T.Vector4() },
  uSun: { value: new T.Vector3(0, 1, 0) },
  uSunColor: { value: new T.Color() },
  uSky: { value: new T.Color() },
  uBounce: { value: new T.Color() },
  uNight: { value: 0 },
  uClouds: { value: 1 },
  uLamps: { value: Array.from({ length: 10 }, () => new T.Vector4()) },
  uShadowMatrix: { value: new T.Matrix4() },
  uShadowMap: {
    get value() {
      return shadow.light?.shadow.map?.depthTexture ?? null
    },
  },
}

export const noise = `
float hash(vec2 p){ vec3 q=fract(p.xyx*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p,float wrap){
  vec2 i=floor(p),f=fract(p); f*=f*(3.0-2.0*f);
  vec4 c=vec4(i,i+1.0); c=mod(c,wrap);
  return mix(mix(hash(c.xy),hash(c.zy),f.x),mix(hash(c.xw),hash(c.zw),f.x),f.y);
}`

export const light = `
uniform vec3 uSun,uSunColor,uSky,uBounce;
uniform float uNight,uClouds,uTime;
uniform vec4 uLamps[10];
uniform highp sampler2DShadow uShadowMap;
varying vec3 vPos,vNor;
varying vec4 vShade;
float lit(){
  vec3 c=vShade.xyz/vShade.w; c.z-=0.0011;
  if(any(lessThan(c,vec3(0.0)))||any(greaterThan(c,vec3(1.0)))) return 1.0;
  // 格子に並べた 4 点で縁をぼかす。1 点ごとに隣の画素とならして読む。画素ごとに向きを変えると、細い影に網目が出る。
  vec3 d=vec3(0.0006,-0.0006,0.0);
  return (texture(uShadowMap,c+d.xxz)+texture(uShadowMap,c+d.xyz)+texture(uShadowMap,c+d.yxz)+texture(uShadowMap,c+d.yyz))*0.25;
}
vec3 lamps(vec3 n){
  vec3 sum=vec3(0.0);
  if(uNight>0.01) for(int i=0;i<10;i++){
    vec3 d=uLamps[i].xyz-vPos; float r=dot(d,d);
    sum+=uLamps[i].w*(0.45+0.55*max(0.0,dot(n,normalize(d))))/(1.0+r*0.24)*smoothstep(64.0,9.0,r);
  }
  return sum*uNight*vec3(1.55,0.88,0.36);
}
vec3 shine(vec3 albedo,vec3 n,float ao,vec3 shaded){
  float s=dot(n,uSun)>-0.065?lit():0.0;
  float cloud=s==0.0?1.0:1.0-uClouds*0.42*smoothstep(0.5,0.74,noise(vPos.xz/9.0-uTime*vec2(0.05,0.027),4.0));
  float sun=clamp(dot(n,uSun)*0.94+0.06,0.0,1.0)*s*cloud;
  // 影の縁だけ赤みを残し、日なたと影を違う色でつなぐ。
  vec3 direct=uSunColor*sun*mix(vec3(1.0,0.72,0.6),vec3(1.0),s);
  vec3 around=mix(uBounce,uSky,n.y*0.5+0.5)*ao*mix(shaded,vec3(1.0),max(s,uNight));
  return albedo*(direct+around+lamps(n));
}
vec3 grade(vec3 c){
  c=mix(vec3(dot(c,vec3(0.24,0.68,0.08))),c,1.04);
  // 明るい面を白で切らず、色を残して頭打ちにする。
  return mix(c,1.0-0.34*exp((0.66-c)/0.34),step(0.66,c));
}`

const vertex = `
uniform float uTime,uRise;
uniform vec4 uHero;
uniform mat4 uShadowMatrix;
varying vec3 vPos,vNor,vTint,vLoc,vRoot;
varying vec4 vShade;
#ifdef BAKED
attribute vec3 color;
#endif
#ifdef GROUND
attribute vec3 tint;
attribute float kind;
varying float vKind;
#endif
const float K=${TURN};
vec2 wind(vec2 p){
  return vec2(0.9,0.42)*(0.5+0.32*sin((p.x*3.0+p.y*2.0)*K-uTime*1.25)+0.24*sin((p.x*7.0-p.y*4.0)*K-uTime*2.3));
}
void main(){
#ifdef GROUND
  vec4 w=vec4(position,1.0);
  vec3 n=normal; vRoot=w.xyz; vTint=tint; vKind=kind; vLoc=position;
#else
  mat3 m=mat3(instanceMatrix);
  vec3 size=vec3(length(m[0]),length(m[1]),length(m[2]));
  vec4 w=instanceMatrix*vec4(position,1.0);
  vec3 n=m*(normal/(size*size));
  vRoot=instanceMatrix[3].xyz; vLoc=position*size;
  vTint=instanceColor;
#endif
#ifdef BAKED
  vTint*=color;
#endif
#ifdef LEAF
  vec2 g=wind(vRoot.xz);
  float flutter=sin(uTime*4.6+position.x*9.0+position.z*7.0+vRoot.x);
  w.xz+=g*w.y*0.028+g*flutter*0.02;
  w.y+=flutter*0.012*g.x;
#endif
#ifdef GRASS
  float tall=position.y*size.y;
  w.xz+=wind(vRoot.xz)*tall*0.62;
  // 人が通ったところだけ、葉が足元から左右へ分かれる。
  vec2 away=w.xz-uHero.xz;
  float press=tall*(1.0-smoothstep(0.25,1.15,length(away)))*(1.0-smoothstep(0.2,1.1,uHero.y));
  w.xz+=normalize(away+0.001)*press*1.1; w.y-=press*0.72;
#endif
#ifdef CLOTH
  // 上の辺を留めた布。下へ行くほど風で膨らむ。
  float slack=0.5-position.y;
  float wave=sin(uTime*3.4+(vRoot.x+vRoot.z)*1.7+position.x*3.0-position.y*3.4);
  w.xyz+=normalize(n)*slack*(wind(vRoot.xz).x*0.24+wave*0.11)*min(1.0,size.y);
#endif
#if !defined(STILL) && !defined(GROUND)
  float r=clamp((uRise-distance(vRoot.xz,uHero.xz))/7.0,0.0,1.0)-1.0;
  float grown=1.0+r*r*(2.9*r+1.9);
  if(w.y>0.0) w.y=w.y*grown-0.4*(1.0-min(1.0,grown));
#endif
  vPos=w.xyz; vNor=normalize(n);
  vShade=uShadowMatrix*vec4(w.xyz+vNor*0.045,1.0);
  gl_Position=projectionMatrix*viewMatrix*w;
}`

const fragment = `
varying vec3 vTint,vLoc,vRoot;
${noise}
${light}
#ifdef GROUND
varying float vKind;
#endif
// 目地の太さを画面の画素より細くしない。
float joint(vec2 p,vec2 edge,float w){
  vec2 q=min(p,1.0-p)*edge;
  float d=min(q.x,q.y),a=max(fwidth(p.y*edge.y),0.004);
  return 1.0-smoothstep(w-a,w+a,d);
}
vec4 course(vec2 p,vec2 cell,float shift){
  vec2 q=p/cell; float row=floor(q.y);
  q.x+=shift*hash(vec2(mod(row,36.0/cell.y),3.0));
  vec2 id=vec2(mod(floor(q.x),36.0/cell.x),mod(row,36.0/cell.y));
  return vec4(fract(q),hash(id),hash(id+7.0));
}
void main(){
  vec3 n=normalize(vNor),a=vTint;
  float ao=1.0;
  vec3 shaded=vec3(1.0);
  vec3 glow=vec3(0.0);
  float seed=0.5+0.5*sin((vRoot.x*7.0+vRoot.z*11.0)*${TURN}+vRoot.y*2.3);
#ifdef GROUND
  vec2 p=vPos.xz;
  float broad=noise(p/3.0,12.0)*0.6+noise(p/1.2,30.0)*0.4;
  if(vKind<0.5){
    vec4 s=course(p,vec2(0.6,0.45),1.0);
    float worn=smoothstep(0.34,0.56,broad);
    a*=1.0+(s.z-0.5)*0.17*worn;
    a=mix(a,a*vec3(0.76,0.72,0.79),joint(s.xy,vec2(0.6,0.45),0.028)*(0.16+0.72*worn));
    a*=0.95+0.1*broad;
  }else if(vKind<1.5){
    vec4 s=course(p,vec2(1.2,0.9),1.0);
    float worn=smoothstep(0.3,0.6,broad);
    a*=1.0+(s.z-0.5)*0.1*worn;
    a=mix(a,a*vec3(0.83,0.76,0.72),joint(s.xy,vec2(1.2,0.9),0.02)*(0.14+0.62*worn));
  }else if(vKind<2.5){
    float mown=noise(p/1.8+3.0,20.0),fine=noise(p/0.18,200.0);
    a=mix(a*vec3(0.56,0.76,0.74),a*vec3(0.86,0.92,0.86),smoothstep(0.25,0.75,mown*0.7+broad*0.3));
    a*=0.92+0.16*fine;
  }else if(vKind<3.5){
    // 橙の石に青い空の光が乗ると灰色に濁るので、陰だけ青を足す。
    shaded=vec3(0.89,0.98,1.22);
    vec4 s=course(p,vec2(0.9,0.6),1.0);
    a=mix(a,mix(vec3(0.72,0.36,0.24),vec3(0.98,0.74,0.47),s.w),0.15+0.2*s.z);
    a=mix(a,a*vec3(0.72,0.62,0.6),joint(s.xy,vec2(0.9,0.6),0.018)*0.72);
  }else if(vKind<4.5){
    // 石積みの岸。水際ほど濡れて暗い。
    vec4 s=course(vec2(p.x+p.y,vPos.y),vec2(0.9,0.45),1.0);
    a*=0.86+0.28*s.z;
    a=mix(a,a*0.62,joint(s.xy,vec2(0.9,0.45),0.022));
    a*=mix(vec3(0.42,0.5,0.46),vec3(1.0),smoothstep(-2.25,-1.35,vPos.y+0.2*broad));
    a=mix(a,vec3(0.24,0.36,0.17)*(0.7+0.5*s.w),smoothstep(0.5,0.72,broad)*smoothstep(-0.7,-1.9,vPos.y)*0.7);
  }
#endif
#ifdef WALL
  if(abs(n.y)<0.5){
    vec2 p=vec2(vPos.x+vPos.z,vPos.y);
    float old=noise(p/vec2(1.5,1.2)+vRoot.y,24.0)*0.65+noise(p/0.4,90.0)*0.35;
    a*=0.95+0.1*old;
    vec4 s=course(p,vec2(0.6,0.225),1.0);
    // しっくいが剥げたところに、下のれんがを少しだけ見せる。
    float bare=smoothstep(0.69,0.72,old);
    vec3 brick=mix(vec3(0.62,0.27,0.17),vec3(0.8,0.43,0.27),s.z);
    brick=mix(brick,vec3(0.86,0.72,0.56),joint(s.xy,vec2(0.6,0.225),0.022));
    a=mix(a,brick,bare*0.82);
    a*=1.0-0.12*smoothstep(0.65,0.69,old)*(1.0-bare);
    ao=0.7+0.3*smoothstep(0.1,1.7,vPos.y);
  }
#endif
#ifdef TILE
  if(n.y>0.2){
    vec2 cell=vec2(0.44,0.36);
    vec2 q=vec2(vLoc.x,vLoc.z)/cell;
    float row=floor(q.y);
    q.x+=0.5*mod(row,2.0);
    vec2 f=vec2(fract(q.x)-0.5,fract(q.y));
    // 丸い瓦の下端が次の段に掛かる。
    float lip=0.62+0.38*sqrt(max(0.0,1.0-4.0*f.x*f.x));
    float over=step(lip,f.y);
    vec2 id=over>0.5?vec2(floor(q.x+0.5)+50.0,row+1.0):vec2(floor(q.x),row);
    float edge=max(fwidth(q.y),0.03);
    float under=(1.0-smoothstep(0.0,0.24,f.y-lip))*over;
    a*=0.86+0.26*hash(id);
    a*=1.0-0.44*under;
    a*=1.0+0.2*smoothstep(0.17+edge,0.0,lip-f.y)*(1.0-over);
    n=normalize(n+vec3(f.x*0.35,0.0,0.0));
  }
#endif
#ifdef WOOD
  a*=0.93+0.14*noise(vec2(vPos.x*3.0+vPos.y*8.0,vPos.z*3.0),108.0);
#endif
#ifdef GLASS
  float up=clamp(vLoc.y+0.5,0.0,1.0);
  float gleam=smoothstep(0.08,0.0,abs(fract((vPos.x-vPos.z*0.5+vPos.y*0.8)*0.42+seed)-0.5)-0.07);
  a=mix(a*0.8,uSky*0.62+vec3(0.02,0.06,0.09),0.35+0.3*up)+uSunColor*gleam*0.055;
  float open=step(0.36,seed)*uNight;
  float curtain=0.78+0.22*sin(vLoc.x*26.0+vLoc.z*26.0);
  glow=open*curtain*mix(vec3(1.25,0.6,0.2),vec3(1.4,0.92,0.44),up)*(0.7+0.5*seed);
#endif
#ifdef POOL
  if(n.y>0.5){
    // 噴水の鉢。中心から広がる輪と、底に落ちる光の網。
    float r=length(vLoc.xz);
    float ring=sin(r*9.0-uTime*4.2+noise(vPos.xz*2.0,72.0)*2.0);
    float net=abs(noise(vPos.xz*2.5+uTime*0.3,90.0)-noise(vPos.xz*2.5-uTime*0.24+5.0,90.0));
    a=mix(a,a*vec3(0.5,0.78,0.86),smoothstep(0.4,2.0,r));
    a+=vec3(0.32,0.36,0.34)*(smoothstep(0.86,1.0,ring)*0.5+smoothstep(0.06,0.0,net)*0.5);
  }
#endif
#ifdef GLOW
  glow=a*mix(0.25,1.25,uNight);
#endif
#ifdef LEAF
  ao=0.72+0.28*n.y;
#endif
  vec3 c=shine(a,n,ao,shaded)+glow;
#ifdef LEAF
  // 日に透ける葉。縁がわずかに明るい。
  c+=a*uSunColor*0.16*max(0.0,dot(-n,uSun));
#endif
#ifndef GROUND
  vec3 v=normalize(cameraPosition-vPos);
  float rim=1.0-max(0.0,dot(n,v));
  c+=uSky*a*0.5*rim*rim*rim;
#endif
  gl_FragColor=vec4(grade(c),1.0);
  #include <colorspace_fragment>
}`

export type Matter =
  | 'plain'
  | 'wall'
  | 'tile'
  | 'wood'
  | 'glass'
  | 'glow'
  | 'leaf'
  | 'grass'
  | 'cloth'
  | 'ground'
  | 'pool'

/** 材質と、同じ揺れ方で影を落とすための奥行き用の材質。 */
export function matter(kind: Matter, baked = false, still = false) {
  const defines: Record<string, string> = {}
  if (kind !== 'plain') defines[kind.toUpperCase()] = ''
  if (baked) defines.BAKED = ''
  if (still) defines.STILL = ''
  const side =
    kind === 'cloth' || kind === 'grass' || (kind === 'leaf' && baked)
      ? T.DoubleSide
      : T.FrontSide
  const common = {
    defines,
    uniforms: scene,
    vertexShader: vertex,
    side,
  }
  return {
    surface: new T.ShaderMaterial({ ...common, fragmentShader: fragment }),
    depth: new T.ShaderMaterial({
      ...common,
      fragmentShader: 'void main(){ gl_FragColor=vec4(1.0); }',
    }),
  }
}

/** 物の裏を通る人。網点で抜いて、手前の壁を残したまま居場所を見せる。 */
export const ink = () =>
  new T.ShaderMaterial({
    defines: { STILL: '' },
    uniforms: scene,
    vertexShader: vertex,
    fragmentShader: `void main(){
      vec2 p=mod(gl_FragCoord.xy,6.0)-3.0;
      if(length(p)>2.35) discard;
      gl_FragColor=vec4(mix(vec3(0.5,0.1,0.13),vec3(1.0,0.86,0.66),0.12),1.0);
      #include <colorspace_fragment>
    }`,
    depthFunc: T.GreaterDepth,
    depthWrite: false,
  })
