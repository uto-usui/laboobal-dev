import { color, glColor } from './palette.ts'
import {
  COLUMNS,
  HEIGHT_ROWS,
  HEIGHT_START,
  HEIGHT_STEP,
  material,
  RING,
  SEA_LEVEL,
  SECTION,
  TERRAIN_FAR,
  TERRAIN_VERTICES,
} from './world.ts'

const header = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`

const materials = Object.entries(material)
  .map(([name, id]) => `const int M_${name} = ${id};`)
  .join('\n')

const frame = /* glsl */ `
uniform mat4 uView;
uniform vec4 uScreen;
uniform vec4 uFrame;
uniform vec3 uColor[7];
uniform vec4 uSun;
uniform float uDaylight;
uniform float uClock;
uniform vec3 uHills[3];
uniform vec3 uPaint[5];
uniform vec4 uRidge;
uniform vec4 uWind;
uniform vec4 uGusts[3];
uniform vec4 uWave;
uniform vec3 uEye;
uniform vec3 uTrainLights[3];

vec2 turn(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec2(c*p.x - s*p.y, s*p.x + c*p.y);
}

float breeze(vec2 p) {
  float band = sin(p.x*.031 - p.y*.073 + uWind.x);
  float second = sin(p.x*-.024 + p.y*.041 + uWind.y);
  float third = sin(p.x*.063 - p.y*.043 + uWind.z);
  float wind = .48*band + .32*second + .20*third;
  for (int i = 0; i < 3; i++) {
    vec4 g = uGusts[i];
    if (g.w==0.) continue;
    float delta = length(p - g.xy) - g.z*27.;
    wind += exp(-delta*delta/112.) * max(0., 1.-g.z/3.) * g.w;
  }
  return wind;
}

vec3 horizon() {
  return mix(uColor[1], uColor[6], .67);
}

float blueSky() {
  return smoothstep(.44, .63, uSun.y);
}

float duskLight() {
  return smoothstep(.43,.54,uClock)*(1.-smoothstep(.635,.72,uClock));
}

float moonLight() {
  return smoothstep(.57,.97,uSun.w);
}

float facingDisk(float x) {
  float side = abs(x-uFrame.z)*max(.82,uScreen.z/uScreen.w);
  return (1.-smoothstep(0.,.76,side))*smoothstep(.04,.60,uSun.z);
}

vec3 scattered(vec3 base, float facing, float amount) {
  float dusk = duskLight();
  float sun = mix(.07,.47,dusk)*uDaylight;
  float moon = .13*moonLight();
  base = mix(base,uColor[4],(1.-facing)*amount*(sun*.27+moon*.16));
  return mix(base,uColor[3]*(1.+.10*dusk),facing*amount*(sun+moon));
}

vec3 skyColor(float y) {
  vec3 sky = mix(mix(horizon(), uColor[5], smoothstep(0., .68, y)),
    uColor[0], smoothstep(.23, 1., y));
  return mix(sky, mix(uColor[1], uColor[0], smoothstep(0., .40, y)), blueSky());
}

vec3 horizonMist() {
  float evening = smoothstep(.23,.78,uSun.w) * (1.-smoothstep(.85,1.,uSun.w));
  return mix(uColor[1], uColor[2], evening*.72);
}

float haze(vec3 p) {
  float beyond = max(0., p.z - 23.);
  float start = mix(36., 160., uFrame.x);
  float d = max(0., length(vec2(p.x*.45, beyond)) - start);
  float height = .8 + .2*exp(-max(0., p.y)*.042);
  return min(.99, 1.-exp(-d * height * (.0042 + uSun.w*.0048)));
}

vec3 mist(vec2 uv) {
  float facing = facingDisk(uv.x);
  return scattered(mix(uColor[2],horizon(),facing*.19),facing,1.-uFrame.x*.8);
}

float terrainEdge(float x, float height) {
  // 地形の最奥を投影し、有限の海面が空と接する高さを求める。
  vec4 edge = uView*vec4(0., height, ${TERRAIN_FAR}., 1.);
  float ndcX = 2.*x-1.;
  float offset = (ndcX*edge.w-edge.x)/(uView[0].x-ndcX*uView[0].w);
  edge += offset*uView[0];
  return .5+.5*edge.y/edge.w;
}

vec3 ridges(vec3 base, vec2 uv, float foot, float crest, float coastal) {
  float x = uv.x;
  // 高さを画面の幅で決め、縦長でも稜線の勾配を保つ。
  float scale = (uScreen.z/uScreen.w)/1.6;
  float edge = max(uScreen.y*.86, .0007);
  if (uv.y >= crest+.10*scale+edge) return base;
  for (int i = 2; i >= 0; i--) {
    float id = float(i);
    float a = i == 0 ? uRidge.x : i == 1 ? uRidge.y : uRidge.z;
    float wave = .54 + .24*sin(x*(8.6+id*.76) + a)
      + .13*sin(x*(15.1+id*2.) - a*2. + id*1.5)
      + .045*sin(x*(32.+id*6.) + a*3.);
    float shoulder = .14 + id*.044 + .036*tanh(uRidge.w);
    float headland = 1.-smoothstep(shoulder, .402+id*.049, x);
    float coast = mix(1., headland, coastal);
    if (coast <= 0.) continue;
    float relief = min(.10, .045 + wave*.048 + id*.014) * scale;
    float top = mix(foot, crest+relief, coast);
    float mask = 1.-smoothstep(top-edge, top+edge, uv.y);
    float mistAtFoot = 1.-smoothstep(foot, max(foot+.001,top), uv.y);
    vec3 tint = max(uHills[i], uColor[2]);
    base = mix(base, mix(uHills[i], tint, .32*mistAtFoot), mask);
  }
  return base;
}

vec3 highRidges(vec3 painted, vec2 uv) {
  if (uFrame.x > .01 && uv.y > .85) {
    // 高い構えでは地形が画面いっぱいに映るので、上端だけに遠い山を重ねる。
    vec3 backdrop = mix(painted, uColor[2], smoothstep(.935, 1., uv.y));
    vec3 top = ridges(backdrop, uv, .85, .864, 0.);
    painted = mix(painted, top, uFrame.x*smoothstep(.85, .935, uv.y));
  }
  return painted;
}

vec3 applyHaze(vec3 base, vec3 p, vec2 uv) {
  return highRidges(mix(base, mist(uv), haze(p)), uv);
}

vec3 lightMultiplier(float sunlit) {
  float dusk = duskLight();
  vec3 shadow = mix(vec3(.94),uColor[4],mix(.21,.49,dusk));
  vec3 light = mix(vec3(1.02),uColor[3]*1.19,mix(.29,.73,dusk));
  return mix(shadow,light,sunlit);
}

vec3 moonTint(vec3 n) {
  float top = step(.28,n.y) * step(0.,dot(n,uSun.xyz));
  return uColor[3]*top*moonLight();
}

float trainWindow() {
  return smoothstep(.20,.77,uSun.w);
}

vec2 trainOffset(vec2 p, vec3 lamp) {
  return turn(p-lamp.xy,-lamp.z);
}

float windowSpill(vec3 p, vec3 n, float reach) {
  float power = 0.;
  for (int i=0; i<3; i++) {
    vec3 lamp = uTrainLights[i];
    vec2 q = trainOffset(p.xz,lamp);
    vec2 toWindow = vec2(clamp(q.x,-8.5,8.5)-q.x,-q.y);
    vec2 ray = turn(toWindow,lamp.z);
    float side = max(0.,dot(n.xz,ray)/max(.01,length(ray)));
    vec2 distance = toWindow/vec2(5.1,reach);
    float falloff = max(0.,1.-dot(distance,distance));
    power = max(power,side*falloff*falloff);
  }
  return min(1.,power)*trainWindow()*.25;
}

float farmlandShade(vec3 p) {
  float position = abs(fract((p.x*.0062+uWind.w)/6.2831853+.54)-.5)*6.2831853;
  float width = .63 + .05*breeze(p.xz);
  float shape = length(vec2(position/width,(p.z-48.)/62.));
  return 1.-.23*uDaylight*(1.-smoothstep(.57,1.23,shape));
}

float houseLight(float key) {
  float on = .634 + key*.066;
  float off = .838 + fract(key*9.71)*.128;
  float late = key < .03334 ? 1. : 0.;
  float clock = uClock < .04 ? uClock+1. : uClock;
  float allNight = late*(1.-smoothstep(.988,1.025,clock))*smoothstep(on,on+.006,clock);
  float household = smoothstep(on,on+.006,uClock)*(1.-smoothstep(off,off+.019,uClock))
    * step(fract(key*19.63),.38);
  return max(allNight,household);
}

float windowOn(float key, float column, float row) {
  return step(.26,fract(column*13.4+row*.43+key));
}
`

export const skyVertex = /* glsl */ `${header}
out vec2 vUv;
void main() {
  vec2 uv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = uv;
  gl_Position = vec4(uv*2.-1., 1., 1.);
}
`

export const skyFragment = /* glsl */ `${header}${frame}
in vec2 vUv;
out vec4 outColor;
const float bayer[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void main() {
  float line = uFrame.y;
  float rise = max(0., (vUv.y-line)/max(.2, 1.-line));
  vec3 sky = skyColor(rise);
  sky = mix(horizonMist(), sky, smoothstep(line-.02, line+.025, vUv.y));
  sky = scattered(sky,facingDisk(vUv.x),exp(-rise*4.5)*(1.-uFrame.x));

  float moon = moonLight();
  float diskY = line + mix(.073, .29, moon) + .28*smoothstep(.27, .76, uSun.y);
  vec2 disk = (vUv-vec2(uFrame.z, diskY))*vec2(uScreen.z/uScreen.w, 1.);
  float rim = max(.0011, uScreen.y*.82);
  float circle = 1.-smoothstep(.023-rim, .023+rim, length(disk));
  float across = smoothstep(.04, .48, uSun.z);
  vec3 sunColor = mix(vec3(1., .954, .66), uColor[3], moon*.88);
  sky = mix(sky, sunColor, circle*across*max(uDaylight, moon)*(1.-uFrame.x));
  float crest = mix(line, .864, uFrame.x);
  float foot = min(crest, terrainEdge(vUv.x, ${SEA_LEVEL})-.018);
  sky = ridges(sky, vUv, foot, crest, uFrame.w*(1.-uFrame.x));
  ivec2 p = ivec2(gl_FragCoord.xy) & ivec2(3);
  sky += (bayer[p.y*4+p.x]/16.-.46875)/255.;
  outColor = vec4(sky, 1.);
}
`

const sectionOffsets = /* glsl */ `
uniform float uSections[${RING}];
float sectionX(int slot) { return uSections[slot]; }
`

const heightGrid = /* glsl */ `
uniform sampler2D uHeights;
uniform vec2 uGrid;
vec2 landAt(vec2 p) {
  float segment = (p.x-uGrid.x)/${SECTION}.;
  float row = clamp((p.y-float(${HEIGHT_START}))/${HEIGHT_STEP}., 0., float(${HEIGHT_ROWS - 1})-.001);
  float col = fract(segment)*float(${COLUMNS - 1});
  int slot = int(mod(uGrid.y+floor(segment), float(${RING})));
  ivec2 at = ivec2(slot*${COLUMNS} + int(col), int(row));
  vec2 a = mix(texelFetch(uHeights, at, 0).rg, texelFetch(uHeights, at+ivec2(1,0), 0).rg, fract(col));
  vec2 b = mix(texelFetch(uHeights, at+ivec2(0,1), 0).rg, texelFetch(uHeights, at+ivec2(1,1), 0).rg, fract(col));
  return mix(a, b, fract(row));
}
`

const shadows = /* glsl */ `
uniform sampler2D uShadow;
bool portrait() { return uScreen.z < uScreen.w*.72; }
vec2 shadowUv(vec2 p) {
  vec2 edge = portrait() ? vec2(138.,405.) : vec2(267.,262.);
  vec2 size = vec2(edge.x*2.,edge.y+239.);
  return (p+edge)/size;
}
vec3 groundLight(vec3 paint, vec3 p, float dry) {
  vec2 uv = shadowUv(p.xz);
  float edge = smoothstep(0.,.055,min(uv.x,uv.y)) * smoothstep(0.,.065,1.-max(uv.x,uv.y));
  vec3 mask = texture(uShadow,uv).rgb * edge;
  float shade = mask.r*smoothstep(.002,.76,uDaylight)*mix(.50,.69,duskLight());
  paint *= mix(vec3(1.),uColor[4],shade) * (1.-.39*mask.g);
  return paint + ${glColor(color.streetlight)}*mask.b*dry;
}

float patchFalloff(vec2 local) {
  float distance = dot(local,local)*4.;
  return 1.-smoothstep(.13,1.,distance);
}

float castStrength(float stretch) {
  return 1.-.75*smoothstep(0.,mix(16.,47.,duskLight()),stretch);
}
`

const shadowProjection = /* glsl */ `
vec2 patchCorner() {
  int id = gl_VertexID % 6;
  return vec2((id==1||id==2||id==4) ? .5 : -.5,(id>=2&&id!=3) ? .5 : -.5);
}

vec2 ontoGround(vec3 p, out float stretch) {
  vec2 direction = uSun.xz / max(.19, uSun.y);
  float ground = landAt(p.xz).x;
  vec2 q = p.xz;
  for (int i = 0; i < 2; i++) {
    q = p.xz - direction*clamp(p.y-ground, 0., 34.);
    ground = landAt(q).x;
  }
  stretch = length(q-p.xz);
  return q;
}

`

export const terrainVertex = /* glsl */ `${header}${frame}${sectionOffsets}
layout(location=0) in vec3 aPosition;
layout(location=1) in vec4 aLand;
out vec3 vPosition;
out vec4 vLand;
void main() {
  float origin = sectionX(gl_VertexID / ${TERRAIN_VERTICES});
  vPosition = aPosition + vec3(origin,0,0);
  vLand = aLand;
  gl_Position = abs(origin)>3800. ? vec4(2,2,2,1) : uView*vec4(vPosition,1);
}
`

export const terrainFragment = /* glsl */ `${header}${frame}${shadows}
in vec3 vPosition;
in vec4 vLand;
out vec4 outColor;
vec3 trainLight(vec3 p) {
  float light = 0.;
  for (int i = 0; i < 3; i++) {
    vec3 lamp = uTrainLights[i];
    vec2 q = trainOffset(p.xz,lamp) + vec2(0., 1.5);
    q /= vec2(10.2, 6.2);
    float shape = max(0., 1.-dot(q,q));
    light = max(light, shape*shape);
  }
  return ${glColor(color.train[4])} * light * smoothstep(.32,.84,uSun.w) * .31;
}

void main() {
  vec3 p = vPosition;
  vec2 uv = gl_FragCoord.xy*uScreen.xy;
  float u = vLand.y;
  float coast = vLand.x;
  vec3 groundNormal = cross(dFdx(p),dFdy(p));
  float seam = (1.-smoothstep(0., .02, terrainEdge(uv.x, p.y)-uv.y))*(1.-uFrame.x);
  vec3 landHorizon = mix(uHills[0], uColor[2], .32);
  float feather = clamp(fwidth(p.x/1.6)*.45,.016,.19);
  vec3 painted = vec3(0.);
  if (coast < 6. || u <= 7.) {
    vec3 n = normalize(groundNormal);
    float variation = sin(p.x*.0132 + uWave.z + u*.035) + .36*sin(p.x*.0292 + uWave.w - u*.019);
    float bands = .075*(1.-smoothstep(.12,.70,uSun.w));
    vec3 grass = mix(uPaint[2], uPaint[3], mix(.5, smoothstep(-.72,.89,variation), bands));
    float incidence = dot(n,uSun.xyz);
    float feather = max(.001,fwidth(incidence)*uScreen.y*uScreen.w*.75);
    float sunlit = smoothstep(.02-feather,.02+feather,incidence);
    grass *= mix(vec3(1.),lightMultiplier(sunlit),.29*uDaylight);

    float bedWidth = mix(2.58,1.67,uFrame.x);
    float bed = 1.-smoothstep(bedWidth-.11,bedWidth+.11,abs(u));
    vec3 ballast = uPaint[4];
    float sleeper = abs(fract(p.x/1.6 + uWave.y)-.5);
    float sleepers = (1.-smoothstep(.17-feather,.17+feather,sleeper))
      *(1.-smoothstep(1.6,1.74,abs(u)));
    vec3 timber = mix(${glColor(color.timber)}, uPaint[4]*.72, uSun.w);
    ballast = mix(ballast, timber, sleepers*.53);
    float sand = smoothstep(-18.,-3.,coast) * smoothstep(6.5,11.,u);
    vec3 beach = mix(${glColor(color.sand)}, uPaint[2], uSun.w*.84);
    grass = mix(grass, beach, sand);
    vec3 soil = groundLight(mix(grass,ballast,bed),p,1.-smoothstep(-3.,0.,coast));
    if (vLand.z>.01 && abs(p.z-48.)<80.) soil *= mix(1., farmlandShade(p), vLand.z);
    if (uSun.w > .32 && abs(u) < 11.) soil += trainLight(p);
    vec3 landMist = mix(mist(uv), landHorizon,
      smoothstep(130., 540., p.z)*(1.-uFrame.x));
    soil = mix(soil, landMist, haze(p));
    painted = mix(soil, uColor[2], .22*seam);
  }
  if (coast > -3. && u > 7.) {
    float depth = max(0., coast);
    float below = uFrame.y - uv.y;
    float wind = breeze(p.xz);
    float swell = .007*sin(4.*uv.x + uWave.x) + wind*.003;
    float first = 1.-smoothstep(.012,.041,abs(below-.073+swell));
    float second = 1.-smoothstep(.016,.051,abs(below-.137-swell*.76));
    float along = smoothstep(.035,.192,below);
    vec3 sea = mix(${glColor(color.sea[0])}, ${glColor(color.sea[1])}, along);
    vec3 nightSea = mix(${glColor(color.nightSea[0])}, ${glColor(color.nightSea[1])}, along);
    sea = mix(sea,nightSea,uSun.w);
    float facing = facingDisk(uv.x);
    sea = scattered(sea,facing,(1.-smoothstep(.015,.22,below))*.46);
    float band = max(first,second) * (.026+.062*facing) * mix(1.,.48,uSun.w);
    sea = mix(sea,uColor[3],band*smoothstep(.04,.59,uSun.z));
    // 内陸から見た地形の奥は、手前の陸と同じ霞へつなぐ。
    float inland = smoothstep(500.,720.,u-coast)*(1.-uFrame.x);
    vec3 water = mix(sea, landHorizon, inland);
    water = mix(water,scattered(uColor[2],facing,1.-inland),mix(.24,.22,inland)*seam);

    float glints = 0.;
    float viewScale = uScreen.w/uScreen.z;
    float reach = mix(1.19,.60,smoothstep(.21,.83,uSun.y));
    if (abs(uv.x-uFrame.z) < .15*viewScale) {
      for (int i = 0; i < 7; i++) {
        float k = float(i)/6.;
        float center = uFrame.y-.032-.129*k*k*reach;
        float side = uFrame.z + (.012*sin(float(i)*2.1+uWave.x) + .009*wind)*viewScale;
        vec2 ellipse = (uv-vec2(side,center)) / vec2((.013+.081*k)*viewScale, (.0016+.0067*k*k)*reach);
        glints = max(glints, 1.-smoothstep(.69, 1.06, dot(ellipse,ellipse)));
      }
    }
    float path = smoothstep(.08,.59,uSun.z)*mix(uDaylight*.93,.43,uSun.w)*(1.-uFrame.x);
    vec3 shine = mix(mix(uColor[3],${glColor(color.sea[2])},.31),uColor[3]*vec3(.68,.82,1.),uSun.w);
    // 水平線に近い光ほど薄くなる、光の道の形を保つ。
    float distanceFade = 1.-max(1.-smoothstep(.025,.098,below),smoothstep(575.,1130.,p.z))*(1.-uFrame.x);
    water += (shine-sea)*glints*path*smoothstep(0., 12.,depth)*distanceFade*(1.-inland);
    painted = mix(painted, water, smoothstep(-3.,6.,coast));
  }
  outColor = vec4(highRidges(painted, uv),1.);
}
`

export const objectVertex = /* glsl */ `${header}${frame}${sectionOffsets}${heightGrid}${shadows}${shadowProjection}${materials}
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aCenter;
layout(location=3) in vec3 aScale;
layout(location=4) in vec3 aColor;
layout(location=5) in vec4 aDetail;
uniform int uCapacity;
uniform int uPass;
out vec3 vPosition;
out vec3 vLocal;
out vec3 vNormal;
flat out vec3 vBase;
flat out vec3 vDetail;
flat out float vReflectionTop;
out float vStretch;

vec2 limitPool(vec3 center, vec2 size, float yaw) {
  vec4 clip = uView*vec4(center,1.);
  vec2 x = turn(vec2(size.x,0.),yaw);
  vec2 z = turn(vec2(0.,size.y),yaw);
  vec4 dx = uView*vec4(x.x,0.,x.y,0.);
  vec4 dz = uView*vec4(z.x,0.,z.y,0.);
  vec2 centerNdc = clip.xy / max(4.,clip.w);
  vec2 span = abs(dx.xy-centerNdc*dx.w) + abs(dz.xy-centerNdc*dz.w);
  // 板の手前側の深さで測り、どの角度でも画面で 24px に収める。
  float near = max(4.,clip.w-(abs(dx.w)+abs(dz.w))*.5);
  return size*min(1.,48.*near/max(1.,length(span*uScreen.zw)));
}

void groundPatch(int kind, vec3 mid) {
  vec2 corner = patchCorner();
  bool pool = gl_VertexID >= 6;
  bool house = kind==M_house || kind==M_building;
  bool train = kind==M_train || kind==M_head;
  vec2 size = aScale.xz*1.23;
  float power = 0.;
  if (pool) {
    if (kind==M_lampPost) power = .24*smoothstep(.32,.86,uSun.w);
    if (house && uSun.w>.3) {
      power = .112*houseLight(aDetail.z);
      if (power>0.) {
        float floors = kind==M_building ? 3. : step(1.5,aDetail.w)+1.;
        float windows = 0.;
        for (int i=0; i<3; i++) {
          if (float(i)>=floors) break;
          windows = max(windows,max(windowOn(aDetail.z,-.225,float(i)),windowOn(aDetail.z,.225,float(i))));
        }
        power *= windows;
      }
      mid.xz += turn(vec2(0.,-aScale.z*.64),aDetail.x);
    }
  } else if (house || train || kind==M_trunk || kind==M_lampPost || kind==M_shrub) {
    if (train) size = aScale.xz*vec2(1.09,1.57);
    if (kind==M_trunk || kind==M_lampPost) size += vec2(2.9,2.3);
    power = train ? .92 : kind==M_shrub ? .64 : .79;
  }
  if (power==0.) {
    gl_Position = vec4(2,2,2,1);
    return;
  }
  if (pool) size = limitPool(vec3(mid.x,mid.y-aScale.y*.5,mid.z),
    house ? aScale.xz*vec2(.82,.7) : vec2(6.4,5.2),aDetail.x);
  vLocal = vec3(corner.x,0.,corner.y);
  vDetail = vec3(float(pool),power,0.);
  vec2 p = mid.xz+turn(corner*size,aDetail.x);
  gl_Position = vec4(shadowUv(p)*2.-1.,0,1);
}

void main() {
  int kind = int(aDetail.y+.5);
  float origin = uCapacity==0 ? 0. : sectionX(gl_InstanceID / max(1,uCapacity));
  vec3 mid = aCenter + vec3(origin,0,0);
  bool reflection = kind==M_lampReflection;
  bool glow = reflection || kind==M_lampGlow;
  float limit = portrait() ? 391. : mix(133.,295.,uFrame.x);
  bool outsideShadow = uPass==1 &&
    (abs(mid.z)>limit || abs(mid.x)>399. || kind==M_bird || kind==M_lamp);
  if (aScale.x==0. || abs(origin)>3800. || (uPass==0 && glow) ||
      (uPass==2 && !glow) || outsideShadow) {
    gl_Position = vec4(2,2,2,1);
    return;
  }
  if (uPass==3) {
    if (abs(mid.x)>340. || abs(mid.z)>limit) gl_Position = vec4(2,2,2,1);
    else groundPatch(kind,mid);
    return;
  }
  vec3 local = aPosition;
  if (kind==M_head) local.x -= max(0.,local.x)*smoothstep(-.15,.49,local.y)*.21;
  vec3 p = local*aScale;
  if (kind==M_lampGlow) p = vec3(0.);
  vReflectionTop = 0.;
  if (reflection) {
    // 灯りを通る視線に合わせ、奥行きのある板を縦の筋に見せる。
    float lampZ = aDetail.z;
    float ray = mid.x/max(4.,lampZ-uEye.z);
    float nearW = (uView*vec4(mid-vec3(0,0,aScale.z*.5),1)).w;
    float maxWidth = 47.*max(4.,nearW)/(abs(uView[0][0])*uScreen.z);
    p.x = local.x*min(aScale.x,maxWidth) + (mid.z+p.z-lampZ)*ray;
    vec4 root = uView*vec4(mid.x, aDetail.w, lampZ, 1.);
    vReflectionTop = .5+.5*root.y/root.w;
  }
  p.xz = turn(p.xz,aDetail.x);
  p += mid;
  if (kind==M_foliage || kind==M_shrub) {
    float bend = pow(clamp(local.y+.5,0.,1.), 2.) * (kind==M_shrub ? .27 : .82);
    float wind = breeze(mid.xz);
    p.xz += wind*bend*vec2(.9,.53);
  }
  if (kind==M_bird) {
    p.y += abs(local.x)*.65*sin(aDetail.z);
  }
  if (kind==M_wetField || kind==M_rice || kind==M_road) p.y = landAt(p.xz).x + (kind==M_road ? .23 : .30);
  vec3 n = normalize(aNormal / aScale);
  n.xz = turn(n.xz,aDetail.x);
  vPosition = p;
  vLocal = aPosition;
  vNormal = n;
  vBase = aColor;
  vDetail = aDetail.yzw;
  vStretch = 0.;
  if (uPass == 1) {
    vec2 q = ontoGround(p,vStretch);
    gl_Position = vec4(shadowUv(q)*2.-1.,0,1);
    return;
  }
  gl_Position = uView*vec4(p,1.);
  if (kind==M_lampGlow)
    gl_Position.xy += aPosition.xz*(2.*aScale.x/uScreen.zw)*gl_Position.w;
}
`

export const objectFragment = /* glsl */ `${header}${frame}${heightGrid}${shadows}${materials}
in vec3 vPosition;
in vec3 vLocal;
in vec3 vNormal;
flat in vec3 vBase;
flat in vec3 vDetail;
flat in float vReflectionTop;
in float vStretch;
uniform int uPass;
out vec4 outColor;

float cssGradient(float value) {
  return max(.00001,length(vec2(dFdx(value),dFdy(value)))*uScreen.y*uScreen.w);
}

float lightStep(float incidence) {
  float edge = max(.001,cssGradient(incidence)*.75);
  return smoothstep(-.035-edge,-.035+edge,incidence);
}

vec3 rimLight(vec3 base, vec3 p, vec3 local, vec3 n, bool leaves, bool roof) {
  vec3 eye = normalize(uEye-p);
  float behind = smoothstep(.18,.68,-dot(eye,uSun.xyz));
  vec3 towardSun = normalize(uSun.xyz-eye*dot(eye,uSun.xyz));
  float facing = smoothstep(.15,.72,dot(n,towardSun));
  float toEdge;
  if (leaves) {
    // 裏側の冠が見える接線だけに光を置く。
    toEdge = abs(dot(n,eye));
  } else if (roof) {
    toEdge = .5-local.y;
  } else {
    // 車体の屋根は平らなので、光源側の端までの距離も使う。
    toEdge = min(abs(local.z-.38),.47-local.x) + abs(local.y-.49)*2.;
  }
  float px = cssGradient(toEdge);
  float band = 1.-smoothstep(.45*px,1.65*px,toEdge);
  float up = smoothstep(.08,.48,n.y);
  return mix(base,uColor[3],.68*band*up*behind*facing*duskLight());
}

float square(vec2 p, vec2 center, vec2 halfSize) {
  vec2 d = abs(p-center) - halfSize;
  float edge = max(d.x,d.y);
  return 1.-smoothstep(-.006,.012,edge);
}
float rounded(vec2 p, vec2 halfSize, float r) {
  vec2 d = abs(p)-halfSize+r;
  float edge = length(max(d,0.))+min(max(d.x,d.y),0.)-r;
  return 1.-smoothstep(-.004,.009,edge);
}
void main() {
  if (uPass==1) {
    outColor = vec4(castStrength(vStretch),0,0,1);
    return;
  }
  if (uPass==3) {
    float power = patchFalloff(vLocal.xz)*vDetail.y;
    outColor = vec4(0.,power*(1.-vDetail.x),power*vDetail.x,1.);
    return;
  }
  vec3 p = vPosition;
  vec3 local = vLocal;
  int kind = int(vDetail.x+.5);
  float key = vDetail.y;
  if (kind==M_lampGlow) {
    float falloff = max(0., 1.-dot(local.xz,local.xz)*4.);
    float power = falloff*falloff*smoothstep(.33,.81,uSun.w)*.44;
    outColor = vec4(vBase*power*(1.-haze(p)*.86),1.);
    return;
  }
  if (kind==M_lampReflection) {
    float below = vReflectionTop-gl_FragCoord.y*uScreen.y;
    if (below <= 0.) discard;
    float water = landAt(p.xz).y;
    if (water < 3.) discard;
    float ripple = sin(p.z*.20+uWave.x*1.9+p.x*.23);
    float sideways = local.x*2. + .12*sin(p.z*.074-uWave.x+p.x*.06);
    float across = max(0.,1.-sideways*sideways);
    float down = (1.-smoothstep(.035,.50,local.z)) * smoothstep(-.50,-.41,local.z);
    float power = across*across * down * (.62+.38*ripple) * .77;
    power *= smoothstep(.48,.92,uSun.w) * smoothstep(3.,10.,water);
    power *= smoothstep(0., 2.*uScreen.y, below);
    outColor = vec4(vBase*vec3(1.,.84,.42)*power,1.);
    return;
  }
  vec3 base = vBase;
  vec3 n = normalize(vNormal);
  float windowMask = 0., lamp = 0.;
  if (kind==M_house || kind==M_building) {
    float wall = (1.-step(-.455,local.z)) * (1.-step(.447,abs(local.y)));
    float floors = kind==M_building ? 3. : step(1.5,vDetail.z)+1.;
    float row = (local.y+.5)*floors;
    float center = local.x < 0. ? -.225 : .225;
    float y = fract(row)-.5;
    windowMask = wall*square(vec2(local.x,y),vec2(center,.08),vec2(.092,.17));
    lamp = houseLight(key) * windowOn(key,center,floor(row));
    base = mix(base, ${glColor(color.train[3])}, windowMask*.64);
  }
  if (kind==M_train || kind==M_head) {
    float wall = step(.414,abs(local.z));
    float roof = smoothstep(.271,.298,local.y);
    float trim = square(local.xy,vec2(0.,-.195),vec2(.503,.061));
    vec3 body = uPaint[0] * (1.+.065*smoothstep(.25,.77,n.y));
    vec3 top = mix(${glColor(color.train[2])}, vec3(.39,.43,.51), uSun.w);
    base = mix(mix(body,uPaint[1],trim),top,roof);
    float column = clamp(floor((local.x+.45)/.18),0.,4.);
    float center = -.36+.18*column;
    float windscreen = step(.5,column-3.0)*float(kind==M_head);
    vec2 q = vec2(local.x-center+(local.y-.05)*.13*windscreen,local.y-.068);
    windowMask = rounded(q,vec2(.069,.119),.021)*wall;
    if (kind==M_head && local.x>.471) {
      windowMask = max(windowMask,rounded(vec2(local.z,local.y-.065),vec2(.335,.118),.035));
    }
    lamp = trainWindow();
    lamp *= 1.-.81*windscreen;
    base = mix(base,${glColor(color.train[3])},windowMask);
    base *= mix(vec3(1.),lightMultiplier(lightStep(dot(n,uSun.xyz))),.29*uDaylight);
    base += moonTint(n)*.067;
    if (uClock>.43 && uClock<.72 && local.y>.29)
      base = rimLight(base,p,local,n,false,false);
    vec3 painted = mix(base,${glColor(color.train[4])},windowMask*lamp);
    outColor = vec4(painted,1.);
    return;
  }
  vec3 painted;
  bool leaves = kind==M_foliage || kind==M_shrub;
  float up = step(.28,n.y);
  float sunlit = lightStep(dot(n,uSun.xyz)+(leaves ? n.y*.28 : 0.));
  vec3 day = base*lightMultiplier(sunlit);
  vec3 night = base*mix(vec3(.25,.31,.39),vec3(.40,.49,.55),up*float(leaves))
    + moonTint(n)*.026;
  painted = mix(day,night,uSun.w*(leaves ? 1. : .86));
  if (uClock>.43 && uClock<.72 && (leaves || kind==M_roof))
    painted = rimLight(painted,p,local,n,leaves,kind==M_roof);
  if (kind==M_trunk && uSun.w>.20 && abs(p.z-uTrainLights[1].y)<26.)
    painted *= 1.+${glColor(color.train[4])}*windowSpill(p,n,24.);
  if (kind==M_wetField) {
    vec2 ripple = p.xz*vec2(.031,.15);
    painted = mix(painted,mix(uColor[5],uColor[1],.5)*(.83+.027*sin(ripple.x+ripple.y+uWave.x)),
      .64-uSun.w*.28);
  }
  if (kind==M_rice)
    painted *= 1.+.13*smoothstep(.12,.92,breeze(p.xz));
  if (kind==M_wetField || kind==M_rice || kind==M_road) {
    painted = groundLight(painted,p,1.) * (kind==M_road ? 1. : farmlandShade(p));
    painted = max(painted,${glColor(color.nightGround)}*smoothstep(.48,.92,uSun.w));
  }
  painted = mix(painted,${glColor(color.window)},windowMask*lamp*.98);
  if (kind==M_lamp) painted=mix(painted,vBase,smoothstep(.48,.8,uSun.w));
  if (kind==M_bird) {
    painted = mix(vBase,uColor[2],.33);
    outColor = vec4(painted,1.);
    return;
  }
  outColor = vec4(applyHaze(painted,p,gl_FragCoord.xy*uScreen.xy),1.);
}
`

export const lineVertex = /* glsl */ `${header}${frame}${sectionOffsets}${heightGrid}${shadows}${shadowProjection}
layout(location=2) in vec3 aFrom;
layout(location=3) in vec3 aTo;
layout(location=4) in vec3 aColor;
layout(location=5) in vec3 aDetail;
uniform int uCapacity;
uniform int uPass;
out vec3 vPosition;
flat out vec3 vBase;
flat out float vAlpha;
out float vSide;
out float vStretch;
out vec2 vPatch;
flat out float vPole;
void main() {
  float origin = sectionX(gl_InstanceID / max(1,uCapacity));
  bool pole = aDetail.z>0. && aTo.y-aFrom.y>4.;
  if (aDetail.x==0. || abs(origin)>3800. || (uPass==1 && (aDetail.z==0.||abs(origin)>365.)) ||
      (uPass==3 && (!pole || abs(origin)>340.))) {
    gl_Position=vec4(2,2,2,1);
    return;
  }
  int id = gl_VertexID;
  float along = (id==2||id==4||id==5) ? 1. : 0.;
  float side = (id==1||id==2||id==4) ? 1. : -1.;
  vec3 a = aFrom + vec3(origin,0,0);
  vec3 b = aTo + vec3(origin,0,0);
  vPole = float(pole);
  if (uPass==3) {
    vPatch = patchCorner();
    gl_Position = vec4(shadowUv(a.xz+vPatch*vec2(3.2,2.9))*2.-1.,0.,1.);
    return;
  }
  vPosition = mix(a,b,along);
  vBase = aColor;
  vSide = side;
  vPatch = vec2(0.,along);
  vStretch = 0.;
  vAlpha = aDetail.y;
  if (uPass==1) {
    float ea, eb;
    vec2 qa = ontoGround(a,ea), qb = ontoGround(b,eb);
    vec2 diff = qb-qa;
    vec2 normal = vec2(-diff.y,diff.x)/max(length(diff),.001);
    vStretch = mix(ea,eb,along);
    gl_Position = vec4(shadowUv(mix(qa,qb,along) + normal*side*aDetail.x*.54)*2.-1., 0., 1.);
    return;
  }
  vec4 pa = uView*vec4(a,1.), pb = uView*vec4(b,1.);
  vec2 delta = (pb.xy/pb.w - pa.xy/pa.w)*uScreen.zw;
  vec2 normal = vec2(-delta.y,delta.x)/max(length(delta),.0001);
  float requested = aDetail.x*abs(uView[1][1])*uScreen.w*.5/max(4.,(pa.w+pb.w)*.5);
  float width = max(1.2, requested);
  float opacity = min(1., .30 + requested/width*.70);
  vAlpha *= opacity;
  vec4 clip = mix(pa,pb,along);
  // CSS ピクセルを基準にして、解像度を落としても線の太さを保つ。
  clip.xy += normal*side*width*clip.w/uScreen.zw;
  gl_Position = clip;
}
`

export const lineFragment = /* glsl */ `${header}${frame}${shadows}
in vec3 vPosition;
flat in vec3 vBase;
flat in float vAlpha;
in float vSide;
in float vStretch;
in vec2 vPatch;
flat in float vPole;
uniform int uPass;
out vec4 outColor;
void main() {
  if (uPass==1) {
    outColor=vec4(castStrength(vStretch),0,0,1);
    return;
  }
  if (uPass==3) {
    outColor=vec4(0.,.88*patchFalloff(vPatch),0.,1.);
    return;
  }
  float edge = 1.-smoothstep(.67,1.,abs(vSide));
  vec3 n = vec3(-.8*vSide,0.,-.72);
  float sunlit = step(-.035,dot(mix(vec3(0.,.76,-.65),n,vPole),uSun.xyz));
  vec3 light = vBase*mix(lightMultiplier(sunlit),vec3(.235,.294,.374),uSun.w*.86)
    + vec3(.105,.095,.08)*(1.-uSun.w*.76);
  if (vPole>0. && uSun.w>.20) {
    float windowHeight = 1.-smoothstep(.20,.59,abs(vPatch.y-.54));
    light *= 1.+${glColor(color.train[4])}*windowSpill(vPosition,n,9.2)*windowHeight;
  }
  outColor = vec4(applyHaze(light,vPosition,gl_FragCoord.xy*uScreen.xy), edge*vAlpha);
}
`
