import { CAR_LANE } from './events.ts'
import { color, glColor } from './palette.ts'
import { accentSafeTint, BODY_WIDTH, face, MAX_CARS } from './trains.ts'
import {
  BASE_HEIGHT_ROWS,
  COLUMNS,
  NEAR_END,
  NEAR_START,
  HEIGHT_START,
  HEIGHT_STEP,
  material,
  NO_CHANNEL,
  RING,
  rows,
  SEA_LEVEL,
  SECTION,
  STEP,
  SURFACE_ROW_OFFSET,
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
uniform vec4 uEventRoads[4];
uniform vec4 uEventPools[6];
uniform float uTownEvening;
uniform vec3 uHills[3];
uniform vec3 uPaint[5];
uniform vec4 uRidge;
uniform vec4 uWind;
uniform vec4 uWeather;
uniform vec4 uStorm;
uniform float uRainOrigin;
uniform vec3 uClimate;
uniform vec4 uCloud[3];
uniform vec4 uGusts[3];
uniform vec4 uWave;
uniform vec3 uEye;
uniform vec4 uTrainLights[${MAX_CARS}];
uniform vec4 uTrainRays[${MAX_CARS}];
uniform vec2 uLightBore;
uniform int uTrainFace;
uniform vec4 uTrainDesign;
uniform vec3 uTrainPaint[3];
uniform vec3 uTrainFloor;
uniform float uTrainVisibility;
uniform float uLegacyTrain;
uniform float uPolePhase;
uniform float uMiddle;
uniform float uFarShadows;
uniform float uReflections;
uniform float uGroundShadows;
uniform vec2 uBore;

bool insideBore(float x) {
  return x > uBore.x && x < uBore.y;
}

vec2 turn(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec2(c*p.x - s*p.y, s*p.x + c*p.y);
}

float gustForce(vec2 p, vec4 g) {
  if (g.w==0.) return 0.;
  float delta = length(p-g.xy)-g.z*27.;
  return exp(-delta*delta/112.)*max(0.,1.-g.z/3.)*g.w;
}

float breeze(vec2 p) {
  float band = sin(p.x*.031 - p.y*.073 + uWind.x);
  float second = sin(p.x*-.024 + p.y*.041 + uWind.y);
  float third = sin(p.x*.063 - p.y*.043 + uWind.z);
  float wind = .48*band + .32*second + .20*third;
  return wind+gustForce(p,uGusts[0])+gustForce(p,uGusts[1])+gustForce(p,uGusts[2]);
}

vec3 regionalGreen(vec3 base) {
  float low = min(base.r,base.b);
  float chroma = max(base.g,max(base.r,base.b))-low;
  float side = base.b-base.r+chroma*uClimate.x;
  return vec3(low+max(-side,0.),base.g,low+max(side,0.));
}

float cloudOval(vec2 p, vec4 oval, vec2 drift) {
  if (oval.z==0.) return 0.;
  float edge = clamp(2.*(1.-length((p-oval.xy-drift)/oval.zw)),0.,1.);
  // 半径の外側半分で薄め、中央はゆるい傾きを保つ。
  float bend = max(0.,.14-min(edge,1.-edge));
  return (edge+sign(.5-edge)*bend*bend/.28-.07)/.86;
}

vec3 cloudTransmission(float shade) {
  return 1.-shade*vec3(1.05,1.,.92);
}

vec3 cloudShade(vec3 base, vec2 p, float sway) {
  if (uClimate.z==0.) return base;
  vec2 drift = sway*vec2(-.39,.92);
  float shade = max(cloudOval(p,uCloud[0],drift),
    max(cloudOval(p,uCloud[1],drift),cloudOval(p,uCloud[2],drift)));
  return base*cloudTransmission(uClimate.z*shade);
}

vec3 cloudShade(vec3 base, vec2 p) {
  // 木や穂波と同じ風を読み、影の縁をわずかに動かす。
  return uClimate.z==0. ? base : cloudShade(base,p,.48*breeze(uCloud[0].xy));
}

float thinCloudCenter(float id, float phase) {
  return mod(.50+id*.54+uWeather.z*.34+phase,2.3)-.65;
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

vec3 skyAir(vec2 uv, float rise, float facing) {
  float line = uFrame.y;
  vec3 sky = mix(horizonMist(), skyColor(rise), smoothstep(line-.02,line+.025,uv.y));
  return scattered(sky,facing,exp(-rise*4.5)*(1.-uFrame.x));
}

float skyRise(float y) {
  return max(0.,(y-uFrame.y)/max(.2,1.-uFrame.y));
}

float haze(vec3 p) {
  float beyond = max(0., p.z - 23.);
  float start = mix(36., 160., uFrame.x) + 38.*uMiddle;
  float d = max(0., length(vec2(p.x*.45, beyond)) - start);
  float height = .8 + .2*exp(-max(0., p.y)*.042);
  float density = d * height * (.0042 + uSun.w*.0048 + uStorm.y*.0035);
  if (uWeather.y>0.) {
    float mistHeight = mix(12.,41.,uWeather.y);
    float low = exp(-max(0.,p.y-1.5)/mistHeight);
    density += max(0.,length(vec2(p.x*.5,beyond))-8.)*.011*uWeather.y*low;
  }
  return min(.99, 1.-exp(-density));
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

const float mistWidth = .05;

vec3 inlandMist() {
  return mix(uColor[2],uHills[0],.28);
}

vec3 ridges(vec3 base, vec2 uv, float foot, float crest, float coastal, float blur) {
  float x = uv.x;
  // 朝と昼の内陸では、縦長でも画面の高さに対して稜線を低く保つ。
  float inland = 1.-coastal;
  float bright = smoothstep(0.,.025,uClock)*(1.-smoothstep(.43,.54,uClock))*inland;
  float scale = (uScreen.z/uScreen.w)/1.6;
  float edge = max(uScreen.y*.86, .0007)+blur;
  if (uv.y >= mix(crest+.10*scale,foot+.10,bright)+edge) return base;
  float rise = smoothstep(foot,foot+mistWidth,uv.y);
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
    float lowRidge = foot+min(.10,.055+.040*wave+id*.004);
    float top = mix(foot, mix(crest+relief,lowRidge,bright), coast);
    float mask = 1.-smoothstep(top-edge, top+edge, uv.y);
    float mistAtFoot = 1.-smoothstep(foot, max(foot+.001,top), uv.y);
    vec3 tint = max(uHills[i], uColor[2]);
    vec3 hill = mix(uHills[i], tint, .32*mistAtFoot*coastal);
    hill = mix(hill,uColor[2],.61*bright);
    hill = cloudShade(hill,vec2((x-.5)*460.,154.));
    if (uWeather.y>0.) {
      float height = max(0.,(uv.y-foot)*1000.);
      hill = mix(hill,mist(uv),uWeather.y*.68*exp(-height/55.));
    }
    base = mix(base, hill, mask*mix(rise,1.,coastal));
  }
  return base;
}

vec3 highRidges(vec3 painted, vec2 uv) {
  float high = max(uFrame.x,uMiddle);
  if (high > 0. && uv.y > .84) {
    // 高い構えでは地形が画面いっぱいに映るので、上端だけに遠い山を重ねる。
    vec3 backdrop = mix(painted, inlandMist(), smoothstep(.84, .89, uv.y));
    backdrop = mix(backdrop, uColor[2], smoothstep(.89, 1., uv.y));
    vec3 top = ridges(backdrop, uv, .89, .864, 0., 0.);
    painted = mix(painted, top, high);
  }
  return painted;
}

vec3 skyBackdrop(vec3 sky, vec2 uv, float edge, float coastal) {
  sky = mix(sky,inlandMist(),(1.-coastal)*(1.-smoothstep(edge,edge+mistWidth,uv.y)));
  float crest = mix(uFrame.y,.864,uFrame.x);
  float foot = mix(edge,min(crest,edge-.018),coastal);
  return ridges(sky,uv,foot,crest,coastal,0.);
}

vec3 applyHaze(vec3 base, vec3 p, vec2 uv) {
  return highRidges(mix(base, mist(uv), haze(p)), uv);
}

vec3 lightMultiplier(float sunlit) {
  float dusk = duskLight();
  vec3 shadow = mix(vec3(.94),uColor[4],mix(.21,.49,dusk));
  vec3 light = mix(vec3(1.02),uColor[3]*1.19,mix(.29,.73,dusk));
  return mix(mix(shadow,light,sunlit),vec3(.91,.92,.93),uStorm.y*.76);
}

vec3 moonTint(vec3 n) {
  float top = step(.28,n.y) * step(0.,dot(n,uSun.xyz));
  return uColor[3]*top*moonLight();
}

float trainWindow() {
  return smoothstep(.20,.77,uSun.w);
}

float windowColumn(float x, float spacing) {
  return clamp(floor((x+.45)/spacing),0.,uTrainDesign.x-1.);
}

float windowCenter(float column, float spacing) {
  return (column+.5)*spacing-.45;
}

bool nearWindows(vec2 offset, float radius) {
  return all(lessThan(abs(offset-vec2(33.,0.)),vec2(50.,48.)+radius));
}

float windowSpill(vec3 p, vec3 n, bool ground) {
  if (p.x>uLightBore.x && p.x<uLightBore.y) return 0.;
  vec2 nearTrain = p.xz-uTrainLights[0].xy;
  if (!nearWindows(nearTrain,0.)) return 0.;
  float spacing = .9/uTrainDesign.x;
  float power = 0.;
  // 1 両目の w に編成の間隔、残りの w に暗い運転席窓の番号を入れる。
  float along = nearTrain.x/max(1.,uTrainRays[0].w);
  // 車体の半分より広く取り、カーブで隣の車両の光が届く画素も含める。
  int first = max(0,int(ceil(along-.72)));
  int last = min(${MAX_CARS - 1},int(floor(along+.72)));
  for (int i=first; i<=last; i++) {
    vec4 lamp = uTrainLights[i];
    vec2 offset = p.xz-lamp.xy;
    if (lamp.w==0. || abs(offset.y)>20.) continue;
    vec4 rayInfo = uTrainRays[i];
    vec2 axis = vec2(lamp.z,rayInfo.y);
    vec2 sideAxis = vec2(-axis.y,axis.x);
    vec2 q = vec2(dot(offset,axis),dot(offset,sideAxis));
    float across = abs(q.y)-${BODY_WIDTH / 2};
    if (across<=0. || across>=12. || (ground && q.y>0.)) continue;
    // 車両の座標で一番近い窓を引き、離れるほど縁を広げる。
    float column = windowColumn(q.x/lamp.w,spacing);
    float center = windowCenter(column,spacing)*lamp.w;
    float dx = q.x-center;
    float width = lamp.w*min(spacing*.43,uTrainDesign.y+across*.0016);
    float edge = min(spacing*lamp.w*.17,.25+across*.075);
    float shape = 1.-smoothstep(width-edge,width+edge,abs(dx));
    if (shape==0.) continue;
    if (uLightBore.x!=uLightBore.y) {
      float windowX = lamp.x+center*axis.x-sign(q.y)*${BODY_WIDTH / 2}*axis.y;
      shape *= smoothstep(-width,width,max(uLightBore.x-windowX,windowX-uLightBore.y));
    }
    float height = rayInfo.x+center*rayInfo.z-p.y;
    vec3 ray = vec3(-dx*axis-sign(q.y)*across*sideAxis,height);
    float side = max(0.,dot(n.xzy,ray)*inversesqrt(max(.25,dot(ray,ray))));
    float falloff = (1.-smoothstep(.4,11.,across))*(1.-smoothstep(.65,3.,-height));
    if (ground) falloff *= smoothstep(0.,1.35,across);
    if (column==rayInfo.w) shape *= .19;
    power = max(power,shape*side*falloff*falloff);
  }
  return power*smoothstep(.32,.84,uSun.w)*uTrainVisibility;
}

vec3 windowTint(vec3 base, float spill) {
  return base*(1.+${glColor(color.train[4])}*vec3(1.,.51,.19)*spill);
}

float farmlandShade(vec3 p) {
  float position = abs(fract((p.x*.0062+uWind.w)/6.2831853+.54)-.5)*6.2831853;
  float width = .63 + .05*breeze(p.xz);
  float shape = length(vec2(position/width,(p.z-48.)/62.));
  return 1.-.23*uDaylight*(1.-smoothstep(.57,1.23,shape));
}

float houseLight(float key, float frontage) {
  float on = .634 + key*.066;
  float off = .838 + fract(key*9.71)*.128;
  float late = key < .03334 ? 1. : 0.;
  float clock = uClock < .04 ? uClock+1. : uClock;
  float allNight = late*(1.-smoothstep(.988,1.025,clock))*smoothstep(on,on+.006,clock);
  float rank = fract(key*19.63);
  // 家ごとの点灯時刻は共通にして、宵の町で点く家を増やす。
  float eveningOccupied = mix(.91,.998,smoothstep(42.,73.,abs(frontage)));
  float occupied = max(step(rank,.38),step(rank,eveningOccupied)*uTownEvening);
  float household = smoothstep(on,on+.006,uClock)*(1.-smoothstep(off,off+.019,uClock))*occupied;
  return max(allNight,household);
}

float windowOn(float key, float column, float row) {
  return step(mix(.26,.12,uTownEvening),fract(column*13.4+row*.43+key));
}

float houseFloors(bool building, float frontage) {
  return building ? 3. : frontage < 0. ? 1. : 2.;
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

const rainHash = /* glsl */ `
vec3 rainKey(vec3 key) {
  key = fract(key*vec3(.1031,.1030,.0973)+uWeather.z);
  key += dot(key,key.yxz+33.33);
  return fract((key.xxy+key.yzz)*key.zyx);
}
`

const shadowMap = /* glsl */ `
uniform sampler2D uShadow;
bool portrait() { return uScreen.z < uScreen.w*.72; }
vec2 shadowUv(vec2 p) {
  vec2 edge = portrait() ? vec2(138.,405.) : vec2(267.,262.);
  vec2 size = vec2(edge.x*2.,edge.y+239.);
  return (p+edge)/size;
}
`

export const rainVertex = /* glsl */ `${header}${frame}${rainHash}${shadowMap}
uniform float uRainLampHeight;
out vec2 vDrop;
flat out vec4 vRain;

float rainLamp(vec3 p) {
  float height = p.y-uRainLampHeight;
  float street = textureLod(uShadow,shadowUv(p.xz),0.).b;
  float lamps = street*(1.-smoothstep(8.,25.,abs(height)));
  for (int i=0; i<${MAX_CARS}; i++) {
    vec4 lamp = uTrainLights[i];
    if (lamp.w==0.) continue;
    vec2 q = abs(p.xz-lamp.xy);
    vec3 d = vec3(max(0.,q.x-lamp.w*.5)/18.,height/30.,q.y/54.);
    lamps = max(lamps,(1.-smoothstep(.08,1.,dot(d,d)))*uTrainVisibility);
  }
  return lamps;
}

void main() {
  float id = float(gl_InstanceID);
  vec3 key = rainKey(vec3(id,id*.23,id*.71));
  float amount = uStorm.x*smoothstep(0.,.14,uStorm.x-.86*key.x);
  if (amount <= 0.) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  float depth = mix(7.,570.,key.z*key.z);
  bool byTrack = gl_InstanceID%3==0 && uTrainLights[0].w>0.;
  if (byTrack) {
    // 遠い筋の一部を線路の前後に散らし、夜も灯りの中を通るようにする。
    vec4 car = uTrainLights[0];
    float track = (uView*vec4(car.x,uRainLampHeight,car.y,1.)).w;
    depth = max(190.,track+mix(-72.,104.,key.z));
  }
  float near = 1.-smoothstep(22.,380.,depth);
  // 周期を整数にそろえ、時計が一周しても画面内の筋を飛ばさない。
  float cycles = floor(mix(625.,1150.,byTrack ? 0. : near)*mix(.97,1.03,key.y));
  float tick = uStorm.w*(cycles/512.)+key.y;
  vec3 drop = rainKey(vec3(id,mod(floor(tick),cycles),19.));
  float y = 1.10-2.20*fract(tick);
  // 雲と同じ風の帯に沿って、落下中は左奥へ流れる。
  vec4 drift = uView*vec4(vec3(-.391,0.,.92)*mix(.22,.44,drop.z)-vec3(0.,1.,0.),0.);
  float slope = drift.x/drift.y;
  vec2 center = vec2(2.14*drop.x-1.07+slope*y,y);
  // 画面上の散らばりを視錐台に戻し、地形や車体と同じ深度で隠す。
  mat3 perspective = mat3(uView[0].xyw,uView[1].xyw,uView[2].xyw);
  vec3 p = inverse(perspective)*(vec3(center,1.)*depth-uView[3].xyw);
  vec4 clip = uView*vec4(p,1.);

  float night = smoothstep(.25,.88,uSun.w);
  float lamp = night > 0. ? rainLamp(p)*night : 0.;
  vec3 air = mix(vec3(.96),uColor[5],.26);
  vec3 tint = mix(air,${glColor(color.streetlight)},lamp*.68);
  float alpha = amount*(mix(.15,.32,near)*(1.-.99*night)+.48*lamp);
  vRain = vec4(tint,alpha);

  vec2 axis = normalize(vec2(-slope,-1.)/uScreen.xy);
  float across = float(gl_VertexID%2)*2.-1.;
  float along = float(gl_VertexID/2);
  vDrop = vec2(across,1.-along);
  // 長さは画面に合わせ、幅は描画バッファでも細くなりすぎないようにする。
  float scale = .00125/uScreen.y;
  float length = mix(6.+9.*drop.y,24.+21.*drop.y,near)*scale;
  float width = clamp(scale,.78,1.35)*mix(.86,1.1,near);
  vec2 offset = axis*(along-.5)*length + vec2(axis.y,-axis.x)*across*width;
  clip.xy += clip.w*offset*2.*uScreen.xy;
  gl_Position = clip;
}
`

export const rainFragment = /* glsl */ `${header}
in vec2 vDrop;
flat in vec4 vRain;
out vec4 outColor;
void main() {
  float edge = 1.-smoothstep(.20,1.,abs(vDrop.x));
  float taper = smoothstep(0.,.19,vDrop.y)*(1.-smoothstep(.38,1.,vDrop.y));
  outColor = vec4(vRain.rgb,edge*taper*vRain.a);
}
`

export const skyFragment = /* glsl */ `${header}${frame}
in vec2 vUv;
out vec4 outColor;
uniform int uPass;

vec3 thinClouds(vec3 sky, vec2 uv, float rise) {
  float dusk = duskLight();
  for (int i=0; i<4; i++) {
    float id = float(i);
    float order = fract(uWeather.z+id*.37);
    // 折り返す両端では、縦長の画面でも雲が縁の外にある。
    float center = thinCloudCenter(id,uWeather.w);
    float y = .17+id*.21+order*.13;
    vec2 q = vec2((uv.x-center)*max(.69,uScreen.z/uScreen.w/1.6),rise-y);
    q /= vec2(.19+.085*order,.039+.034*order)*(1.+1.5*uStorm.y);
    float shape = max(
      1.-smoothstep(.11,1.,length(q)),
      .74*(1.-smoothstep(.06,1.,length((q-vec2(.58,-.21))*vec2(1.12,1.88))))
    );
    float fibers = .88+.12*sin(q.x*7.+q.y*11.+id);
    vec3 top = mix(uColor[5],uColor[3],.62);
    vec3 bottom = mix(uColor[2],uColor[3],.52+.30*dusk);
    vec3 cloud = mix(bottom,top,smoothstep(-.4,.58,q.y));
    cloud = mix(cloud,mist(uv),haze(vec3((uv.x-.5)*230.,64.+y*117.,90.+y*128.))*.77);
    sky = mix(sky,cloud,shape*fibers*uWeather.x*mix(.64,.27,uSun.w));
  }
  return sky;
}

vec3 rainbow(vec3 sky, vec2 uv) {
  // 投影を逆にたどって視線を出し、反太陽点から約 42° の帯を描く。
  vec3 front = vec3(uView[0].w,uView[1].w,uView[2].w);
  vec3 right = vec3(uView[0].x,0.,uView[2].x);
  vec3 up = vec3(uView[0].y,uView[1].y,uView[2].y);
  float offset = dot(front,up);
  up -= front*offset;
  vec2 ndc = 2.*uv-1.;
  vec3 ray = normalize(front+right*ndc.x/dot(right,right)+up*(ndc.y-offset)/dot(up,up));
  float band = (dot(-uSun.xyz,ray)-.734)/.029;
  if (band<=0. || band>=1.) return sky;
  float fade = smoothstep(0.,.25,band)*(1.-smoothstep(.72,1.,band));
  float gaps = .53+.47*smoothstep(-.7,.8,sin(ray.y*31.+ray.x*17.+uWeather.z*11.));
  vec3 spectrum = .60+.39*cos(5.*band-vec3(.85,2.3,4.35));
  return mix(sky,spectrum,fade*gaps*uStorm.z*.23*smoothstep(0.,.031,ray.y));
}

vec4 hillReflection(vec2 uv) {
  float crest = uFrame.y;
  float foot = min(crest, terrainEdge(uv.x, ${SEA_LEVEL})-.018);
  float below = foot-uv.y;
  if (below<=0. || below>.14) discard;
  float lower = smoothstep(0.,.044,below);
  vec2 mirror = vec2(uv.x+.005*lower*sin(uv.y*85.+uWave.x*1.8+uv.x*5.),
    foot+below*.93+.0045*lower*sin(uv.x*22.+uWave.x));
  float coastal = uFrame.w*(1.-uFrame.x);
  vec3 tint = ridges(vec3(1.),mirror,foot,crest,coastal,.0055);
  float alpha = .65*uClimate.y*(1.-uFrame.x)*smoothstep(0.,.021,below)
    *(1.-smoothstep(.065,.13,below))*(.90+.10*sin(uv.y*245.+uWave.x));
  return vec4(mix(vec3(1.),tint,.82)*alpha,alpha);
}

const float bayer[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void main() {
  if (uPass==6) {
    outColor = hillReflection(vUv);
    return;
  }
  float line = uFrame.y;
  float rise = skyRise(vUv.y);
  vec3 sky = skyAir(vUv,rise,facingDisk(vUv.x));

  float moon = moonLight();
  float diskY = line + mix(.073, .29, moon) + .28*smoothstep(.27, .76, uSun.y);
  vec2 disk = (vUv-vec2(uFrame.z, diskY))*vec2(uScreen.z/uScreen.w, 1.);
  float rim = max(.0011, uScreen.y*.82);
  float circle = 1.-smoothstep(.023-rim, .023+rim, length(disk));
  float across = smoothstep(.04, .48, uSun.z);
  vec3 sunColor = mix(vec3(1., .954, .66), uColor[3], moon*.88);
  sky = mix(sky, sunColor, circle*across*max(uDaylight, moon)*(1.-uFrame.x)*(1.-uStorm.y));
  if (uStorm.z>0. && rise>0.) sky = rainbow(sky,vUv);
  if (uWeather.x>0. && rise>0.)
    sky = thinClouds(sky,vUv,rise);
  float edge = terrainEdge(vUv.x, ${SEA_LEVEL});
  float coastal = uFrame.w*(1.-uFrame.x);
  sky = highRidges(skyBackdrop(sky,vUv,edge,coastal),vUv);
  ivec2 p = ivec2(gl_FragCoord.xy) & ivec2(3);
  sky += (bayer[p.y*4+p.x]/16.-.46875)/255.;
  outColor = vec4(sky, 1.);
}
`

const sectionOffsets = /* glsl */ `
uniform float uSections[${RING}];
float sectionX(int slot) { return uSections[slot]; }
`

const seaUniform = /* glsl */ `
uniform vec4 uSea;
`

const surfaceRows = rows.map((u) => u.toFixed(2)).join(',')
const surfaceGrid = /* glsl */ `
uniform sampler2D uHeights;
const float surfaceRows[${rows.length}] = float[](${surfaceRows});
float surfaceTexel(int x, int row) {
  return texelFetch(uHeights,ivec2(x,${SURFACE_ROW_OFFSET}+row/2),0)[row%2];
}
`
const heightGrid = /* glsl */ `${surfaceGrid}
uniform vec2 uGrid;
vec2 heightTexel(int col, int row, float along) {
  ivec2 at = ivec2(col,row);
  return mix(texelFetch(uHeights,at,0).rg,texelFetch(uHeights,at+ivec2(1,0),0).rg,along);
}

float gridHeight(int x, float along, float u, int a, int b, int iterations) {
  for (int i=0; i<iterations; i++) {
    int mid = (a+b)/2;
    if (u < surfaceRows[mid]) b = mid;
    else a = mid;
  }
  float side = (u-surfaceRows[a])/(surfaceRows[b]-surfaceRows[a]);
  // 座標も対角線も、描画する地面の三角形とそろえる。
  bool first = along+side < 1.;
  int step = first ? 1 : -1;
  int cx = x+(first ? 0 : 1), cy = first ? a : b;
  float corner = surfaceTexel(cx,cy);
  float next = surfaceTexel(cx+step,cy);
  float other = surfaceTexel(cx,cy+step);
  return corner + (next-corner)*(first ? along : 1.-along)
    + (other-corner)*(first ? side : 1.-side);
}

vec2 landAt(vec2 p) {
  float segment = (p.x-uGrid.x)/${SECTION}.;
  float row = clamp((p.y-float(${HEIGHT_START}))/${HEIGHT_STEP}., 0., float(${BASE_HEIGHT_ROWS - 1})-.001);
  float col = fract(segment)*float(${COLUMNS - 1});
  int slot = int(mod(uGrid.y+floor(segment), float(${RING})));
  int x = slot*${COLUMNS}+int(col);
  float along = fract(col);
  vec2 low = heightTexel(x,int(row),along);
  vec2 high = heightTexel(x,int(row)+1,along);
  vec2 distant = mix(low,high,fract(row));
  vec2 datum = heightTexel(x,${BASE_HEIGHT_ROWS},along);
  float u = p.y-datum.x;
  if (datum.y >= .999 || u <= surfaceRows[${NEAR_START}] || u >= surfaceRows[${NEAR_END}]) return distant;
  float edge = smoothstep(surfaceRows[${NEAR_START}],-7.,u)
    *(1.-smoothstep(16.,surfaceRows[${NEAR_END}],u));
  float near = gridHeight(x,along,u,${NEAR_START},${NEAR_END},4);
  return vec2(mix(distant.x,near,edge*(1.-datum.y)),distant.y);
}

float surfaceHeight(vec2 p) {
  float segment = (p.x-uGrid.x)/${SECTION}.;
  float col = fract(segment)*float(${COLUMNS - 1});
  int slot = int(mod(uGrid.y+floor(segment),float(${RING})));
  int x = slot*${COLUMNS} + int(col);
  float along = fract(col);
  float u = p.y-heightTexel(x,${BASE_HEIGHT_ROWS},along).x;
  if (u < surfaceRows[0] || u > surfaceRows[${rows.length - 1}]) return landAt(p).x;
  return gridHeight(x,along,u,0,${rows.length - 1},7);
}
`

const shadows = /* glsl */ `${shadowMap}
vec3 townPool(vec3 paint, float power) {
  return paint*(1.+vec3(.54,.28,.08)*power*uTownEvening);
}

vec3 groundLight(vec3 paint, vec3 p, float dry, out float pool) {
  vec2 uv = shadowUv(p.xz);
  float edge = smoothstep(0.,.055,min(uv.x,uv.y)) * smoothstep(0.,.065,1.-max(uv.x,uv.y));
  vec3 mask = texture(uShadow,uv).rgb * edge;
  if (uGroundShadows>0. && uDaylight>.002 && uStorm.y<.96) {
    vec2 d = vec2(1.1)/vec2(textureSize(uShadow,0));
    float neighbors = texture(uShadow,uv+vec2(d.x,0.)).r+texture(uShadow,uv-vec2(d.x,0.)).r
      +texture(uShadow,uv+vec2(0.,d.y)).r+texture(uShadow,uv-vec2(0.,d.y)).r;
    mask.r = .42*mask.r+.145*neighbors*edge;
  }
  float shade = mask.r*smoothstep(.002,.76,uDaylight)*mix(.50,.69,duskLight())
    *(1.-smoothstep(.68,.96,uStorm.y));
  paint *= mix(vec3(1.),uColor[4],shade) * (1.-.39*mask.g);
  pool = mask.b*dry;
  return paint + ${glColor(color.streetlight)}*pool*(1.-uTownEvening);
}

float patchFalloff(vec2 local) {
  float distance = dot(local,local)*4.;
  return 1.-smoothstep(.13,1.,distance);
}

float castStrength(float stretch) {
  return 1.-.75*smoothstep(0.,mix(16.,47.,duskLight()),stretch);
}
`

const riverLight = /* glsl */ `
vec3 riverColor() {
  return mix(${glColor(color.sea[1])},${glColor(color.nightSea[1])},uSun.w);
}

vec4 riverReflection(vec3 paint, vec3 p) {
  float ripple = sin(p.x*.22+p.y*.83+uWave.x*3.);
  return vec4(paint*mix(vec3(1.),riverColor(),.38),.64+.035*ripple);
}
`

const rainRipples = /* glsl */ `${rainHash}
vec3 rainRipples(vec3 p, float scale) {
  if (uStorm.x==0. || p.z>230.) return vec3(0.);
  vec2 grid = (p.xz+vec2(uRainOrigin,0.))*scale;
  vec2 cell = floor(grid);
  cell.x = mod(cell.x,4096.*scale);
  float clock = uStorm.w+2.*fract(dot(cell,vec2(.618,.414)));
  vec3 key = rainKey(vec3(cell,mod(floor(clock*.5),256.)));
  float age = mod(clock,2.)-.5*fract(key.z*23.);
  vec2 offset = fract(grid)-mix(vec2(.28),vec2(.72),key.xy);
  float radius = length(offset);
  float ring = abs(radius-age*(.15+.057*key.z));
  float pixel = clamp(fwidth(radius)*.48,.005,.08);
  float wave = (1.-smoothstep(.007,.007+pixel,ring))*smoothstep(0.,.14,age)
    *(1.-smoothstep(.26,.58+.60*key.z,age))*(1.-smoothstep(.023,.08,pixel));
  return uStorm.x*wave*(1.-smoothstep(90.,230.,p.z))*mix(.19,.115,uSun.w)*(uColor[6]+.25);
}
`

const shadowProjection = /* glsl */ `
vec2 patchCorner() {
  int id = gl_VertexID % 6;
  return vec2((id==1||id==2||id==4) ? .5 : -.5,(id>=2&&id!=3) ? .5 : -.5);
}

vec2 ontoGround(vec3 p, out float stretch) {
  vec2 direction = uSun.xz / max(.19, uSun.y);
  if (uGroundShadows>0.) {
    float height = p.y-surfaceHeight(p.xz);
    stretch = 0.;
    if (height<=0.) return p.xz;
    // 太陽と逆へ進み、斜面に最初に当たる区間を絞る。
    float low = 0., high = min(height,2.);
    for (int i=0; i<6; i++) {
      if (p.y-high <= surfaceHeight(p.xz-direction*high)) break;
      low = high;
      high = min(high*2.+.8,46.);
    }
    for (int i=0; i<5; i++) {
      float halfWay = (low+high)*.5;
      if (p.y-halfWay > surfaceHeight(p.xz-direction*halfWay)) low = halfWay;
      else high = halfWay;
    }
    stretch = length(direction)*high;
    return p.xz-direction*high;
  }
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

export const terrainVertex = /* glsl */ `${header}${frame}${sectionOffsets}${surfaceGrid}${seaUniform}
layout(location=0) in vec3 aPosition;
layout(location=1) in vec4 aLand;
layout(location=2) in float aRelief;
uniform int uPass;
out vec3 vPosition;
out vec4 vLand;
out vec2 vRelief;
out vec3 vSlopeNormal;
flat out float vCloudSway;
flat out vec4 vSeaCloud;
out vec4 vSeaSky;

vec3 slopeNormal(int slot) {
  int vertex = gl_VertexID % ${TERRAIN_VERTICES};
  int row = vertex % ${rows.length};
  int col = vertex / ${rows.length};
  int x = slot*${COLUMNS}+col;
  int before = x-1, after = x+1;
  int previous = (slot+${RING - 1}) % ${RING};
  int next = (slot+1) % ${RING};
  // 区間の端でも同じ二点を読み、まだ読み込んでいない側は片側で測る。
  if (col==0) before = abs(sectionX(slot)-sectionX(previous)-${SECTION}.)<.01
    ? previous*${COLUMNS}+${COLUMNS - 2} : x;
  if (col==${COLUMNS - 1}) after = abs(sectionX(next)-sectionX(slot)-${SECTION}.)<.01
    ? next*${COLUMNS}+1 : x;
  int low = max(0,row-1), high = min(${rows.length - 1},row+1);
  float dx = ${STEP}.*float((before==x || after==x) ? 1 : 2);
  float across = (surfaceTexel(x,high)-surfaceTexel(x,low))/(surfaceRows[high]-surfaceRows[low]);
  float dz = texelFetch(uHeights,ivec2(after,${BASE_HEIGHT_ROWS}),0).r
    - texelFetch(uHeights,ivec2(before,${BASE_HEIGHT_ROWS}),0).r;
  float dy = surfaceTexel(after,row)-surfaceTexel(before,row);
  return normalize(vec3((across*dz-dy)/dx,1.,-across));
}

vec4 seaCloud() {
  if (uPass!=0 || uSea.w==0. || uClimate.z>0. || uFrame.w<=.55)
    return vec4(0.);
  // 空の薄雲を海の上の高さに置き、太陽から海面へ投影する。
  float height = 84.;
  float z = 115.;
  vec4 cloud = uView*vec4(0.,height,z,1.);
  float ndcX = 2.*thinCloudCenter(1.,uSea.z)-1.;
  float x = (ndcX*cloud.w-cloud.x)/(uView[0].x-ndcX*uView[0].w);
  vec2 center = vec2(x,z)-uSun.xz*(height-float(${SEA_LEVEL}))/max(.23,uSun.y);
  return vec4(center,138.,124.);
}

void main() {
  int slot = gl_VertexID / ${TERRAIN_VERTICES};
  float origin = sectionX(slot);
  vPosition = aPosition + vec3(origin,0,0);
  if (uPass==4) vPosition.y = float(${SEA_LEVEL});
  vLand = aLand;
  float woodland = floor(aRelief*.5);
  vRelief = vec2(aRelief-2.*woodland,woodland/255.);
  vCloudSway = uPass==0 && uClimate.z>0. ? .48*breeze(uCloud[0].xy) : 0.;
  vSeaCloud = seaCloud();
  vSlopeNormal = uGroundShadows>0. && uPass==0 && abs(origin)<3800.
    ? slopeNormal(slot) : vec3(0.,1.,0.);
  gl_Position = abs(origin)>3800. ? vec4(2,2,2,1) : uView*vec4(vPosition,1);
  vSeaSky = vec4(0.);
  if ((uPass==0 || uPass==4) && uFrame.w>.55 && max(uFrame.x,uMiddle)>.07) {
    // 霞はゆっくり変わるので頂点で求める。海の端には空の裾と同じ色を渡す。
    float depth = aLand.x-3.;
    if (depth>18.)
      vSeaSky.a = max(smoothstep(24.,750.,depth),.86*haze(vPosition)*smoothstep(18.,210.,depth));
    if (vPosition.z>535.) {
      vec2 uv = .5+.5*gl_Position.xy/gl_Position.w;
      vSeaSky.rgb = skyBackdrop(skyAir(uv,skyRise(uv.y),facingDisk(uv.x)),uv,
        terrainEdge(uv.x,${SEA_LEVEL}),uFrame.w*(1.-uFrame.x));
    }
  }
}
`

export const terrainFragment = /* glsl */ `${header}${frame}${shadows}${riverLight}${seaUniform}${rainRipples}
in vec3 vPosition;
in vec4 vLand;
in vec2 vRelief;
in vec3 vSlopeNormal;
flat in float vCloudSway;
flat in vec4 vSeaCloud;
in vec4 vSeaSky;
uniform int uPass;
out vec4 outColor;
float eventRoad(vec3 p, float u) {
  float coverage = 0.;
  for (int i=0; i<4; i++) {
    vec4 road = uEventRoads[i];
    if (road.w==0.) continue;
    if (road.w==1.) {
      float side = abs(u-float(${CAR_LANE}));
      float d = max(0.,p.x-road.z+9.);
      float branch = abs(u-float(${CAR_LANE})+.032*d*d);
      side = min(side,branch);
      float end = min(p.x-road.x,road.y-p.x);
      coverage=max(coverage,(1.-smoothstep(1.95,2.45,side))*smoothstep(0.,26.,end));
    } else {
      float side = abs(p.x-road.x-u*road.y);
      float roadEnd = 1.-smoothstep(24.,38.,abs(u));
      coverage=max(coverage,(1.-smoothstep(1.93,2.30,side))*roadEnd);
    }
  }
  return coverage;
}

float headlightPool(vec2 p) {
  float power = 0.;
  for (int i=0; i<2; i++) {
    vec4 lamp = uEventPools[i];
    if (lamp.w==0.) continue;
    vec2 q = turn(p-lamp.xy,-lamp.z);
    float reach = lamp.w<0. ? 5. : 4.;
    q = (q-vec2(reach,0.))/vec2(reach,2.6);
    float edge = max(0.,1.-dot(q,q));
    power=max(power,smoothstep(0.,.78,edge)*abs(lamp.w));
  }
  return .20*power;
}

float reflectionOval(vec2 uv, float wind, float scale, float reach, float k) {
  float center = uFrame.y-.032-.129*k*k*reach;
  float side = uFrame.z+(.012*sin(k*12.6+uWave.x)+.009*wind)*scale;
  vec2 ellipse = (uv-vec2(side,center))/vec2((.013+.081*k)*scale,(.0016+.0067*k*k)*reach);
  return 1.-smoothstep(.69,1.06,dot(ellipse,ellipse));
}

float reflectionBand(vec2 uv, float below, float wind, float scale) {
  float reach = mix(1.19,.60,smoothstep(.21,.83,uSun.y));
  // 高さの前後にある二つの楕円だけが、この画素まで届く。
  float index = min(5.,floor(6.*sqrt(max(0.,(below-.032)/(.129*reach)))));
  return max(reflectionOval(uv,wind,scale,reach,index/6.),
    reflectionOval(uv,wind,scale,reach,(index+1.)/6.));
}

float seaGlint(vec2 position, float footprint) {
  vec2 grid = position/vec2(8.,5.);
  vec2 cell = floor(grid);
  cell.x = mod(cell.x,512.);
  // 区画ごとに点灯の時刻をずらし、次の点は別の場所に出す。
  float time = uSea.y+4.*fract(dot(cell,vec2(.618,.414)));
  float cycle = mod(floor(time*.25),350.);
  vec3 key = rainKey(vec3(cell,cycle));
  float age = mod(time,4.);
  float life = mix(.5,1.45,key.z);
  float light = smoothstep(0.,.16,age)*(1.-smoothstep(.24,life,age))*step(.61,fract(key.z*15.71));
  if (light==0.) return 0.;
  vec2 offset = (fract(grid)-mix(vec2(.18,.23),vec2(.82,.77),key.xy))/vec2(.091,.069);
  float size = dot(offset,offset);
  return light*(1.-smoothstep(.25,1.+footprint,size))/(1.+footprint);
}

void main() {
  vec3 p = vPosition;
  vec2 uv = gl_FragCoord.xy*uScreen.xy;
  float u = vLand.y;
  float relief = vRelief.x;
  if (uPass==6) {
    if (u<=7. || vLand.x<6. || p.y>float(${SEA_LEVEL})+.085) discard;
    outColor = vec4(0.);
    return;
  }
  bool inlet = uPass==4;
  float channel = vLand.w;
  float bankWidth = 0.;
  if (channel>-18.) {
    float bend = p.z*.14 + uWeather.z*6.28;
    // 頂点の間も曲げて、水ぎわに五角形や三角形の辺を残さない。
    channel += 1.35*sin(bend) + .55*sin(2.3*bend + 1.8);
    bankWidth = 2.75 + 1.25*sin(.37*bend + 2.4);
  }
  if (inlet && channel<0.) discard;
  bool tunnel = vLand.w < float(${NO_CHANNEL})-.2;
  float coast = vLand.x;
  // 岬の奥で海面すれすれの斜面を、地形の高さに沿って水の色へつなぐ。
  float lowHeadland = (inlet ? 0. : uGroundShadows)*smoothstep(.33,.88,uFrame.w)*smoothstep(72.,145.,u)
    *(1.-smoothstep(5.8,13.,p.y-float(${SEA_LEVEL})));
  coast = mix(coast,max(coast,12.),lowHeadland);
  vec3 groundNormal = cross(dFdx(p),dFdy(p));
  float coastal = uFrame.w*(1.-uFrame.x);
  float edge = terrainEdge(uv.x, mix(p.y,float(${SEA_LEVEL}),relief));
  float seam = (1.-smoothstep(0., .02, edge-uv.y))*coastal;
  vec3 air = inlandMist();
  vec3 landHorizon = mix(air,mix(uHills[0],uColor[2],.32),coastal);
  float feather = clamp(fwidth(p.x/1.6)*.45,.016,.19);
  vec3 painted = vec3(0.);
  float skyMix = 0.;
  if (inlet && (coast < 6. || u <= 7.)) {
    float wave = sin(p.z*.13+(p.x+uSea.x)*.024543693+uWave.x*1.6);
    vec3 water = mix(riverColor(),skyColor(.35+wave*.065),.47);
    float shallow = 1.-smoothstep(0.,bankWidth+9.,channel);
    vec3 tint = max(vec3(0.),uColor[1]-water)*vec3(.24,.42,.18)
      + water*vec3(.040,.093,-.018);
    painted = applyHaze(water+tint*shallow*mix(1.,.42,uSun.w)+rainRipples(p,.25),p,uv);
  }
  if (!inlet && (coast < 6. || u <= 7.)) {
    vec3 n = normalize(uGroundShadows>0. ? vSlopeNormal : groundNormal);
    float variation = sin(p.x*.0132 + uWave.z + u*.035) + .36*sin(p.x*.0292 + uWave.w - u*.019);
    float bands = .075*(1.-smoothstep(.12,.70,uSun.w));
    vec3 grass = mix(uPaint[2], uPaint[3], mix(.5, smoothstep(-.72,.89,variation), bands));
    if (uClimate.x!=0.) grass = regionalGreen(grass);
    float incidence = dot(n,uSun.xyz);
    float feather = max(.001,fwidth(incidence)*uScreen.y*uScreen.w*.75);
    float shoulder = relief*(1.-smoothstep(3.,12.,abs(u)));
    float slope = relief*smoothstep(8.,25.,abs(u));
    feather = mix(feather, max(feather,.095),slope);
    float facing = mix(.02,max(.02,uSun.y*.9),slope);
    float sunlit = smoothstep(facing-feather,facing+feather,incidence);
    float strength = mix(.29,.89,slope);
    grass *= mix(vec3(1.),lightMultiplier(sunlit),strength*(1.-shoulder*.74)*uDaylight);
    grass *= 1.-slope*(1.-sunlit)*mix(.13,.10,uSun.w);
    grass *= 1.-vRelief.y*mix(.16,.26,uSun.w);

    float bedWidth = mix(2.58,1.67,uFrame.x);
    float bed = tunnel ? 0. : 1.-smoothstep(bedWidth-.11,bedWidth+.11,abs(u));
    vec3 ballast = uPaint[4];
    float sleeper = abs(fract(p.x/1.6 + uWave.y)-.5);
    float sleepers = (1.-smoothstep(.17-feather,.17+feather,sleeper))
      *(1.-smoothstep(1.6,1.74,abs(u)));
    vec3 timber = mix(${glColor(color.timber)}, uPaint[4]*.72, uSun.w);
    ballast = mix(ballast, timber, sleepers*.53);
    float gravel = relief*(1.-smoothstep(3.,15.5,abs(u)));
    grass = mix(grass,uPaint[4],gravel*mix(.38,.51,smoothstep(-.72,.89,variation)));
    float sand = smoothstep(-18.,-3.,coast) * smoothstep(6.5,11.,u);
    sand *= 1.-relief*smoothstep(1.,6.,p.y-float(${SEA_LEVEL}));
    if (bankWidth>0.) sand = max(sand,smoothstep(-bankWidth,-.35,channel));
    vec3 beach = mix(${glColor(color.sand)}, uPaint[2], uSun.w*.84);
    grass = mix(grass, beach, sand);
    float pool;
    vec3 surface = mix(grass,ballast,bed);
    if (uEventRoads[0].w!=0.) {
      vec3 roadPaint = ${glColor(color.road)}*mix(lightMultiplier(sunlit),vec3(.22,.28,.36),uSun.w);
      surface = mix(surface,roadPaint,eventRoad(p,u)*.92);
    }
    vec3 soil = groundLight(surface,p,1.-smoothstep(-3.,0.,coast),pool);
    if (uEventPools[0].w!=0.) soil *= 1.+${glColor(color.streetlight)}*headlightPool(p.xz);
    if (vLand.z>.01 && abs(p.z-48.)<80.) soil *= mix(1., farmlandShade(p), vLand.z);
    if (uSun.w>.32 && !tunnel && u<0. && u> -16.)
      soil = windowTint(soil,1.18*windowSpill(p,n,true));
    vec3 landMist = mix(mist(uv), landHorizon,
      smoothstep(130., 540., p.z)*(1.-uFrame.x));
    float fog = haze(p);
    soil = mix(cloudShade(soil,p.xz,vCloudSway), landMist, fog);
    if (uTownEvening>0.) soil = townPool(soil,pool*(1.-fog));
    painted = mix(soil, uColor[2], .22*seam);
  }
  if (coast > -3. && u > 7.) {
    float depth = max(0.,coast-3.);
    float below = uFrame.y - uv.y;
    float seaView = smoothstep(.55,.95,uFrame.w);
    float openWater = seaView*smoothstep(.07,.50,max(uFrame.x,uMiddle));
    float seaCover = smoothstep(-3.,6.,coast);
    skyMix = openWater*seaCover*smoothstep(590.,885.,p.z);
    if (skyMix==1.) {
      outColor = vec4(highRidges(vSeaSky.rgb,uv),1.);
      return;
    }
    float viewScale = uScreen.w/uScreen.z;
    float along = smoothstep(.035,.192,below);
    vec3 sea = mix(${glColor(color.sea[0])}, ${glColor(color.sea[1])}, along);
    vec3 nightSea = mix(${glColor(color.nightSea[0])}, ${glColor(color.nightSea[1])}, along);
    sea = mix(sea,nightSea,uSun.w);
    float facing = facingDisk(uv.x);
    sea = scattered(sea,facing,(1.-smoothstep(.015,.22,below))*.46);
    float towardDisk = smoothstep(.04,.59,uSun.z);
    float glints = 0.;
    if (towardDisk > 0. && openWater < 1.) {
      float wind = breeze(p.xz);
      float swell = .007*sin(4.*uv.x+uWave.x)+wind*.003;
      float first = 1.-smoothstep(.012,.041,abs(below-.073+swell));
      float second = 1.-smoothstep(.016,.051,abs(below-.137-swell*.76));
      float band = max(first,second)*(.026+.062*facing)*mix(1.,.48,uSun.w);
      sea = mix(sea,uColor[3],band*towardDisk*(1.-openWater));
      if (below>.030 && below<.196 && abs(uv.x-uFrame.z)<.15*viewScale)
        glints = reflectionBand(uv,below,wind,viewScale)*(1.-openWater);
    }
    // 内陸から見た地形の奥は、手前の陸と同じ霞へつなぐ。
    float distantLand = smoothstep(500.,720.,u-coast)*(1.-uFrame.x);
    vec3 water = mix(sea, landHorizon, distantLand);
    water = mix(water,scattered(uColor[2],facing,1.-distantLand),mix(.24,.22,distantLand)*seam);

    float path = smoothstep(.08,.59,uSun.z)*mix(uDaylight*.93,.43,uSun.w)*(1.-uFrame.x);
    vec3 shine = mix(mix(uColor[3],${glColor(color.sea[2])},.31),uColor[3]*vec3(.68,.82,1.),uSun.w);
    // 水平線に近い光ほど薄くなる、光の道の形を保つ。
    float distanceFade = 1.-max(1.-smoothstep(.025,.098,below),smoothstep(575.,1130.,p.z))*(1.-uFrame.x);
    water += (shine-sea)*glints*path*smoothstep(0.,12.,coast)*distanceFade*(1.-distantLand);
    bool seaDetail = uReflections>0. && depth<460.;
    if (seaView>0. && (depth<20. || seaDetail)) {
      float x = p.x+uSea.x;
      float bend = sin(x*.024543693+uWeather.z*6.2831853);
      float shallowEnd = 14.+6.*bend;
      float detail = seaView*mix(.12,1.,openWater)*(1.-distantLand);
      if (depth<20.) {
        // 岬を水面色で覆う区間では、一定にした coast に浅瀬の色がたまらないようにする。
        float shallowDepth = mix(depth,20.,lowHeadland*smoothstep(6.,12.,coast));
        float shallows = 1.-smoothstep(0.,shallowEnd,shallowDepth);
        vec3 shallowTint = max(vec3(0.),uColor[1]-sea)*vec3(.14,.28,.06);
        shallowTint += sea*vec3(.021,.063,-.016);
        water += shallowTint*shallows*detail*mix(1.,.42,uSun.w);
      }
      if (seaDetail) {
        float time = uSea.y*(6.2831853/14.);
        float shorePhase = depth*.146+.55*bend+time;
        // x の係数は 4096 m で一周の整数倍にして、座標の折り返しを隠す。
        float seaPhase = p.z*.146-x*.012271846+time
          +.55*sin(x*.006135923+p.z*.005+uWeather.z*17.);
        float shoreWave = sin(shorePhase)*(1.-smoothstep(.30,1.4,fwidth(shorePhase)));
        float seaWave = sin(seaPhase)*(1.-smoothstep(.30,1.4,fwidth(seaPhase)));
        // 波の間隔を保ったまま、浅瀬から 48 m かけて沖の向きへ移す。
        float wave = mix(shoreWave,seaWave,smoothstep(shallowEnd,shallowEnd+48.,depth));
        float lengthwise = .5+.5*sin(x*.05522331+p.z*.027+uWeather.z*13.);
        float breaks = smoothstep(.11,.82,lengthwise);
        float fade = smoothstep(5.,16.,depth)*(1.-smoothstep(105.,430.,depth));
        water *= 1.+.0145*wave*breaks*fade*detail;
        float dusk = duskLight();
        float moon = moonLight();
        float reach = mix(mix(.46,.24,dusk),.20,moon);
        float side = 1.-smoothstep(0.,reach,abs(uv.x-uFrame.z)/viewScale);
        if (side>0.) {
          float power = side*mix(mix(.24,.75,dusk)*uDaylight,.30,moon);
          float footprint = fwidth(p.z)*1.3;
          float grain = seaGlint(vec2(x,p.z),footprint);
          water += max(vec3(0.),shine-sea)*grain*power*detail
            *smoothstep(2.,18.,depth)*(1.-smoothstep(105.,460.,depth));
        }
      }
    }
    if (uClimate.z>0. || vSeaCloud.z>0.) {
      // 低い構えでは水面近くを長く見通すため、沖へ向かうほど影が霞に溶ける。
      float visibility = (1.-haze(p))*exp(-depth*mix(.017,.004,openWater));
      vec3 shadow = vSeaCloud.z>0.
        ? water*cloudTransmission(uSea.w*cloudOval(p.xz,vSeaCloud,vec2(0.)))
        : cloudShade(water,p.xz,vCloudSway);
      water = mix(water,shadow,visibility);
    }
    if (openWater>0.) {
      // 霞に空の色を含め、日中の海は遠くほど明るくする。
      vec3 sky = mix(skyAir(uv,0.,facing),inlandMist(),(1.-coastal)*(1.-.82*uSun.w));
      water = mix(water,sky,vSeaSky.a*openWater);
    }
    if (uWeather.y+uStorm.y>0.)
      water = mix(water,mist(uv),haze(p)*(.7*uWeather.y+.42*uStorm.y));
    water += rainRipples(p,.125);
    painted = mix(painted,water,seaCover);
  }
  // 内陸で遠くの海面が見える角度でも、その手前から同じ霞につなぐ。
  if (coastal < 1. && (coast > -240. || uv.y > edge-mistWidth)) {
    float inlandFade = smoothstep(500.,720.,u-coast)*(1.-uFrame.w)*smoothstep(-240.,-24.,coast);
    float farMist = (1.-coastal)*smoothstep(edge-mistWidth,edge,uv.y);
    farMist *= mix(1.,smoothstep(145.,510.,p.z),max(relief,max(uMiddle,float(tunnel))));
    painted = mix(painted,air,max(farMist,inlandFade));
  }
  painted = mix(painted,vSeaSky.rgb,skyMix);
  float frontRidge = relief*(1.-smoothstep(210.,520.,p.z));
  outColor = vec4(mix(highRidges(painted,uv),painted,frontRidge),1.);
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

void groundPatch(int kind, vec3 mid, float lampVisibility) {
  vec2 corner = patchCorner();
  bool pool = gl_VertexID >= 6;
  bool house = kind==M_house || kind==M_building;
  bool train = kind==M_train || kind==M_head;
  vec2 size = aScale.xz*1.23;
  float power = 0.;
  if (pool) {
    float evening = uTownEvening;
    if (kind==M_lampPost) {
      bool townLamp = aDetail.w>0.;
      power = (townLamp ? .68 : .24)*lampVisibility*smoothstep(.32,townLamp ? .81 : .86,uSun.w);
      size = mix(vec2(6.4,5.2),vec2(17.,8.),evening);
      if (townLamp) mid.z -= 1.6;
    }
    if (house && uSun.w>.3) {
      power = mix(.112,.54,evening)*houseLight(aDetail.z,aDetail.w);
      if (power>0.) {
        float floors = houseFloors(kind==M_building,aDetail.w);
        vec2 windows = vec2(0.);
        for (int i=0; i<3; i++) {
          if (float(i)>=floors) break;
          windows = max(windows,vec2(windowOn(aDetail.z,-.225,float(i)),windowOn(aDetail.z,.225,float(i))));
        }
        power *= max(windows.x,windows.y);
        mid.xz += turn(vec2((windows.y-windows.x)*aScale.x*.225*evening,0.),aDetail.x);
      }
      size = aScale.xz*mix(vec2(.82,.7),vec2(1.43,.86),evening);
      mid.xz += turn(vec2(0.,-aScale.z*.64),aDetail.x);
    }
  } else if (house || train || kind==M_trunk || kind==M_lampPost || kind==M_shrub) {
    if (train) size = aScale.xz*(uGroundShadows>0. ? vec2(.97,1.26) : vec2(1.09,1.57));
    if (kind==M_trunk || kind==M_lampPost) size += vec2(2.9,2.3);
    power = train ? (uGroundShadows>0. ? .71 : .92) : kind==M_shrub ? .64 : .79;
    if (kind==M_lampPost) power *= lampVisibility;
  }
  if (power==0.) {
    gl_Position = vec4(2,2,2,1);
    return;
  }
  vLocal = vec3(corner.x,0.,corner.y);
  if (pool && uTownEvening==0.) size = limitPool(vec3(mid.x,mid.y-aScale.y*.5,mid.z),size,aDetail.x);
  vDetail = vec3(float(pool),power,0.);
  vec2 p = mid.xz+turn(corner*size,aDetail.x);
  vPosition = vec3(p.x,mid.y,p.y);
  gl_Position = vec4(shadowUv(p)*2.-1.,0,1);
}

void main() {
  int kind = int(aDetail.y+.5);
  float origin = uCapacity==0 ? 0. : sectionX(gl_InstanceID / max(1,uCapacity));
  vec3 mid = aCenter + vec3(origin,0,0);
  bool reflection = kind==M_lampReflection || kind==M_eventReflection;
  bool billboard = kind==M_lampGlow || kind==M_eventGlow;
  bool glow = reflection || billboard || kind==M_wake ||
    kind==M_eventPool || kind==M_eventBeam || kind==M_eventMeteor;
  bool fixture = kind==M_lampPost || kind==M_lamp || kind==M_lampGlow;
  float visibility = !fixture || aDetail.w==0. ? 1. :
    aDetail.w>0. ? uTownEvening : 1.-uTownEvening;
  float limit = portrait() ? 391. : mix(133.,295.,uFrame.x);
  float shadowLimit = mix(limit,min(limit,133.),uFarShadows*smoothstep(0.,.25,uFrame.x));
  bool outsideShadow = uPass==1 &&
    ((kind==M_eventBalloon ? uFrame.x<.75 : abs(mid.z-uEye.x)>shadowLimit) ||
    abs(mid.x)>399. || (kind==M_bird && uFrame.x<.75) ||
    kind==M_lamp || kind==M_eventLamp || kind==M_eventTower || glow);
  if (aScale.x==0. || abs(origin)>3800. || (uPass==0 && glow) ||
      (uPass==2 && (!glow || (reflection && uReflections==0.))) || outsideShadow || visibility==0.) {
    gl_Position = vec4(2,2,2,1);
    return;
  }
  if (uPass==3) {
    if (abs(mid.x)>340. || abs(mid.z-uEye.x)>limit) gl_Position = vec4(2,2,2,1);
    else groundPatch(kind,mid,visibility);
    return;
  }
  if (fixture) mid.y -= (1.-visibility)*8.5;
  vec3 local = aPosition;
  bool train = kind==M_train || kind==M_head;
  if (train) {
    float end = sign(local.x);
    bool terminal = aDetail.z==2. || aDetail.z==end;
    if (uTrainFace==${face.slanted} && kind==M_head)
      local.x -= max(0.,local.x)*smoothstep(-.15,.49,local.y)*.21;
    if (terminal && uTrainFace==${face.round} && abs(local.x)>.42) {
      float across = clamp(abs(local.z)*2.,0.,1.);
      local.x -= end*(1.-sqrt(1.-across*across))*1.83/aScale.x;
    }
    if (terminal && uTrainFace==${face.wedge} && abs(local.x)>.42) {
      float across = clamp(abs(local.z)*2.,0.,1.);
      local.x -= end*across*5./aScale.x;
      local.y -= max(0.,local.y+.27)*(1.-across)*.75;
    }
    if (terminal && uTrainFace==${face.leaning})
      local.x -= end*max(0.,local.y+.29)*aScale.y*.08749/aScale.x
        *float(abs(local.x)>.42);
  }
  if (kind==M_canopy && aDetail.w>0.)
    local.xz *= 1.05-.95*local.y;
  if (kind==M_eventTower) {
    float y = local.y < -.38 ? -.5 : local.y > .43 ? .5 : local.y;
    float radius = mix(.50,.33,y+.5);
    local.xz *= radius/max(.001,length(local.xz));
    local.y = y;
  }
  vec3 p = local*aScale;
  bool railSolid = train || kind==M_railSolid || kind==M_trainPart || kind==M_eventTrain ||
    kind==M_eventPool || kind==M_sidingBed || kind==M_eventPassingTrain;
  if (railSolid) p.xy=turn(p.xy,aDetail.w);
  bool eventTilt = kind==M_eventSolid || kind==M_eventCab || kind==M_eventBoat;
  if (eventTilt) p.xy=turn(p.xy,aDetail.w);
  if (kind==M_eventPool) p.xy=turn(vec2(p.x,0.),aDetail.w);
  if (billboard || kind==M_eventBeam || kind==M_eventMeteor) p = vec3(0.);
  if (kind==M_bird) {
    p.xy=turn(p.xy,sign(p.x)*aDetail.z);
    p.xy=turn(p.xy,aDetail.w);
  }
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
  if (kind==M_foliage || kind==M_shrub || kind==M_canopy) {
    float bend = pow(clamp(local.y+.5,0.,1.), 2.) * (kind==M_shrub ? .27 : .82);
    float wind = breeze(mid.xz);
    p.xz += wind*bend*vec2(.9,.53);
  }
  if (kind==M_wetField || kind==M_rice || kind==M_road) p.y = landAt(p.xz).x + (kind==M_road ? .23 : .30);
  vec3 n = normalize(aNormal / aScale);
  if (railSolid || eventTilt) n.xy=turn(n.xy,aDetail.w);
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
  if (uPass==5) {
    p.y=2.*float(${SEA_LEVEL})-p.y;
    p.x += .34*sin(uWave.x*3.+p.y*.72+p.x*.088);
    p.z += .19*sin(uWave.x*2.-p.y*.67);
  }
  // 車両から離れた物は、画素ごとに窓を探さなくてよい。
  vStretch = float(uSun.w>.32 && nearWindows(mid.xz-uTrainLights[0].xy,2.+length(aScale.xz)*.5));
  gl_Position = uView*vec4(p,1.);
  if (kind==M_eventBeam) {
    float angle = aDetail.x-aDetail.w;
    float distance = .25*sin(angle);
    float t = aPosition.x+.5;
    vec2 offset = vec2(t*distance, t*.018*cos(angle)+aPosition.z*.105*t*abs(distance));
    gl_Position.xy += offset*vec2(1.,uScreen.z/uScreen.w)*2.*gl_Position.w;
  }
  if (kind==M_eventMeteor) {
    vec2 along = vec2(cos(aDetail.x)*aScale.z,-sin(aDetail.x));
    vec2 across = vec2(-along.y,along.x);
    vec2 pixel = along*(aPosition.x-.5)*aScale.x*uScreen.z +
      across*aPosition.z*aScale.y*uScreen.z/1280.;
    gl_Position = vec4(mid.xy*2.-1.+2.*pixel/uScreen.zw,.999999,1.);
  }
  if (billboard) {
    float size = kind==M_eventGlow
      ? aScale.x * (uScreen.z/1280.) * mix(.77,1.,1.-smoothstep(.015,.065,uClock)) : aScale.x;
    size *= 1.+.30*uWeather.y+.14*uStorm.x*smoothstep(.25,.75,uSun.w);
    vec2 stretch = vec2(1.,kind==M_eventGlow ? aScale.y : 1.);
    gl_Position.xy += aPosition.xz*stretch*(2.*size/uScreen.zw)*gl_Position.w;
  }
}
`

// 宵の壁は通常の霞へ溶かし、窓明かりには霞を弱くかける。
export const objectFragment = /* glsl */ `${header}${frame}${heightGrid}${shadows}${materials}${riverLight}${rainRipples}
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
  return mix(base,uColor[3],.68*band*up*behind*facing*duskLight()*(1.-uStorm.y));
}

float square(vec2 p, vec2 center, vec2 halfSize) {
  vec2 d = abs(p-center) - halfSize;
  float edge = max(d.x,d.y);
  return 1.-smoothstep(-.006,.012,edge);
}
float roundedEdge(vec2 p, vec2 halfSize, float r) {
  vec2 d = abs(p)-halfSize+r;
  return length(max(d,0.))+min(max(d.x,d.y),0.)-r;
}
float rounded(vec2 p, vec2 halfSize, float r) {
  return 1.-smoothstep(-.004,.009,roundedEdge(p,halfSize,r));
}
void main() {
  if (insideBore(vPosition.x)) discard;
  int kind = int(vDetail.x+.5);
  bool train = kind==M_train || kind==M_head || kind==M_trainPart;
  if (uPass==1) {
    float power = castStrength(vStretch);
    if (uGroundShadows>0. && (kind==M_train || kind==M_head))
      power = .77*exp(-vStretch/mix(12.,41.,duskLight()));
    outColor = vec4(power*(train ? uTrainVisibility : 1.),0,0,0);
    return;
  }
  if (uPass==3) {
    float power = patchFalloff(vLocal.xz)*vDetail.y;
    if (uBore.x!=uBore.y || uTrainVisibility<1.) {
      // このパスの vDetail は材質ではなく、地面に落とす暗がりと灯り。
      power *= uTrainVisibility;
    }
    outColor = vec4(0.,vDetail.x==0. ? power : 0.,vDetail.x==1. ? power : 0.,0.);
    return;
  }
  vec3 p = vPosition;
  vec3 local = vLocal;
  if (train && uTrainVisibility<1.) {
    // 小さな面積だけを間引き、背景やカメラを動かさずに車体を入れ替える。
    vec2 pixel = mod(floor(gl_FragCoord.xy),4.);
    float threshold = mod(pixel.x*7. + pixel.y*11.,16.)/16.;
    if (threshold>=uTrainVisibility) discard;
  }
  float key = vDetail.y;
  if (kind==M_lampGlow) {
    float falloff = max(0., 1.-dot(local.xz,local.xz)*4.);
    float power = falloff*falloff*smoothstep(.33,.81,uSun.w)*.44;
    float fog = haze(p);
    vec3 glow = vDetail.z>0.
      ? vBase*vec3(1.,.76,.47)*power*.43*uTownEvening*(1.-.25*fog)
      : vBase*power*(1.-.86*fog);
    outColor = vec4(glow/(1.+.69*uWeather.y),1.);
    return;
  }
  if (kind==M_eventGlow) {
    float shape = max(0.,1.-4.*dot(local.xz,local.xz));
    float fog = haze(p);
    if (vDetail.z>0.) {
      // 花火は青い空に足すぶん青を抑え、遠くでも霞で光が消えないようにする。
      vec3 spark = mix(vBase,vec3(1.,.84,.40),vDetail.z-1.);
      outColor = vec4(spark*shape*shape*key*(1.-.25*fog)/(1.+.69*uWeather.y),1.);
      return;
    }
    float morning = 1.-smoothstep(.015,.065,uClock);
    vec3 tint = key < 0. ? vBase*mix(uColor[3],uColor[2],fog) : vBase;
    outColor = vec4(tint*shape*shape*abs(key)*.48*(1.-.86*fog)*(1.-.23*morning)/(1.+.69*uWeather.y),1.);
    return;
  }
  if (kind==M_eventPool || kind==M_eventBeam || kind==M_eventMeteor) {
    float power;
    if (kind==M_eventPool) {
      power = patchFalloff(local.xz)*.16*(1.-haze(p));
    } else if (kind==M_eventBeam) {
      float morning = 1.-smoothstep(.015,.065,uClock);
      power = (1.-(local.x+.5))*(1.-smoothstep(.17,.50,abs(local.z)))*
        mix(.18,.25,max(morning,uWeather.y))*(1.-mix(.55,.10,uWeather.y)*haze(p));
    } else {
      power = pow(local.x+.5,2.8)*(1.-smoothstep(.11,.50,abs(local.z)));
    }
    outColor = vec4(vBase*key*power,1.);
    return;
  }
  if (kind==M_wake) {
    float spread = mix(.46,.08,local.x+.5);
    float edge = 1.-smoothstep(spread*.36,spread,abs(local.z));
    float drift = .68+.32*sin(p.x*1.35+p.z*1.2+uWave.x*4.);
    float fade = smoothstep(-.5,.36,local.x);
    if (key < 0.) {
      edge = max(0.,1.-abs(length(local.xz)-.37)*17.);
      fade = 1.;
    }
    outColor = vec4(vBase*abs(key)*edge*fade*drift*(1.-.90*haze(p))*mix(.36,.085,uSun.w),1.);
    return;
  }
  if (kind==M_lampReflection || kind==M_eventReflection) {
    float below = vReflectionTop-gl_FragCoord.y*uScreen.y;
    if (below <= 0.) discard;
    float water = landAt(p.xz).y;
    if (water < 3.) discard;
    float ripple = sin(p.z*.20+uWave.x*1.9+p.x*.23);
    float sideways = local.x*2. + .12*sin(p.z*.074-uWave.x+p.x*.06);
    float across = max(0.,1.-sideways*sideways);
    float down = (1.-smoothstep(.035,.50,local.z)) * smoothstep(-.50,-.41,local.z);
    float power = across*across * down * (.62+.38*ripple) * .77;
    if (kind==M_eventReflection) power *= .55*(1.-.76*haze(p));
    else power *= smoothstep(.48,.92,uSun.w) * smoothstep(3.,10.,water);
    power *= smoothstep(0., 2.*uScreen.y, below);
    outColor = vec4(vBase*(kind==M_eventReflection ? vec3(1.) : vec3(1.,.84,.42))*power,1.);
    return;
  }
  vec3 base = vBase;
  vec3 n = normalize(vNormal);
  float windowMask = 0., lamp = 0., wallPool = 0.;
  bool house = kind==M_house || kind==M_building;
  if (house) {
    float wall = (1.-step(-.455,local.z)) * (1.-step(.447,abs(local.y)));
    float floors = houseFloors(kind==M_building,vDetail.z);
    float row = (local.y+.5)*floors;
    float center = local.x < 0. ? -.225 : .225;
    float y = fract(row)-.5;
    float far = smoothstep(38.,135.,p.z);
    vec2 halfSize = vec2(.092,.17)+vec2(.034,.060)*far*uTownEvening;
    windowMask = wall*square(vec2(local.x,y),vec2(center,.08),halfSize);
    float home = houseLight(key,vDetail.z);
    lamp = home*windowOn(key,center,floor(row));
    if (uTownEvening>0. && abs(local.x)>.495 && abs(local.y)<.447) {
      float side = smoothstep(37.,72.,abs(vDetail.z))*uTownEvening;
      windowMask = side*square(vec2(local.z,y),vec2(-.14,.08),vec2(.19,.22));
      lamp = home;
    }
    if (uTownEvening>0. && lamp>0. && wall>0.) {
      vec2 below = vec2(local.x-center,y+.23)/vec2(.23,.41);
      wallPool = lamp*(1.-smoothstep(.04,1.,dot(below,below)));
    }
    base = mix(base, ${glColor(color.train[3])}, windowMask*.64);
  }
  if (kind==M_train || kind==M_head) {
    bool legacy = uTrainFace==${face.slanted};
    bool front = kind==M_head;
    bool endFace = abs(local.x)>.471 && (front && local.x>0. || key!=0. && !legacy);
    float wall = step(.414,abs(local.z));
    float roof = smoothstep(.271,.298,local.y);
    float trim = square(local.xy,vec2(0.,-.195),vec2(.503,.061));
    if (uTrainDesign.w==1.) trim = 1.-smoothstep(-.246,-.224,local.y);
    if (uTrainDesign.w==2.) trim = square(local.xy,vec2(0.,-.108),vec2(.503,.022));
    float spacing = .9/uTrainDesign.x;
    float column = windowColumn(local.x,spacing);
    float center = windowCenter(column,spacing);
    float windscreen = legacy && front ? step(.5,column-3.0) : 0.;
    vec2 q = vec2(local.x-center+(local.y-.05)*.13*windscreen,local.y-.068);
    float edge = roundedEdge(q,vec2(uTrainDesign.y,.119),uTrainDesign.z);
    windowMask = (1.-smoothstep(-.004,.009,edge))*wall;
    if (endFace) {
      float windshield = rounded(vec2(local.z,local.y-.065),vec2(.335,.118),.035);
      if (legacy) windowMask = max(windowMask,windshield);
      else if (uTrainFace!=${face.wedge}) windowMask = mix(windowMask,windshield,1.-wall);
    }
    lamp = trainWindow()*(1.-.81*windscreen);
    if (!legacy && endFace) {
      vec3 faceNormal = normalize(cross(dFdx(p),dFdy(p)));
      n = faceNormal * sign(dot(faceNormal,n));
    }
    float direct = lightStep(dot(n,uSun.xyz));
    // 電柱と同じ 40 m 間隔。太陽へ延ばした先が柱に重なる時だけ影になる。
    float toPole = max(0.,3.6-local.z*3.65)/max(.12,uSun.z);
    float pole = p.x+uPolePhase+uSun.x*toPole;
    float casts = smoothstep(.12,.24,uSun.z)*
      (1.-smoothstep(10.3,10.9,6.35+local.y*6.15+uSun.y*toPole));
    float stripe = 1.-smoothstep(.24,.66,abs(mod(pole+20.,40.)-20.));
    direct *= 1.-stripe*casts*(1.-uLegacyTrain);
    vec3 shading = mix(vec3(1.),lightMultiplier(direct),.29*uDaylight);
    vec3 body = (uPaint[0]+vBase-${glColor(color.train[0])}) * (1.+.065*smoothstep(.25,.77,n.y));
    vec3 bodyShade = max(body*shading+moonTint(n)*.067,uTrainFloor);
    vec3 accent = legacy ? uPaint[1] : mix(uTrainPaint[0],uTrainPaint[1],smoothstep(.25,1.,uSun.w));
    vec3 accentShade = max(accent*shading+moonTint(n)*.067,uTrainPaint[1]);
    vec3 top = mix(uTrainPaint[2],uTrainPaint[2]*vec3(.69,.72,.82),uSun.w);
    if (legacy) top = mix(uTrainPaint[2],vec3(.39,.43,.51),uSun.w);
    base = mix(mix(bodyShade,accentShade,trim),top*shading+moonTint(n)*.067,roof);
    base = mix(base,${glColor(color.train[3])}*shading+moonTint(n)*.067,windowMask);
    if (uLegacyTrain>0.) {
      vec3 oldPaint = mix(mix(body,uPaint[1],trim),top,roof);
      oldPaint = mix(oldPaint,${glColor(color.train[3])},windowMask);
      base = mix(base,oldPaint*shading+moonTint(n)*.067,uLegacyTrain);
    }
    if (uClock>.43 && uClock<.72 && local.y>.29)
      base = rimLight(base,p,local,n,false,false);
    vec3 glass = ${glColor(color.train[4])};
    float night = smoothstep(.32,.84,uSun.w);
    if (night>0.) {
      float ceiling = smoothstep(-.12,.12,q.y);
      float variation = sin(q.x*48.+column*2.1);
      glass *= 1.+night*(.11*ceiling-.075+.024*variation);
    }
    vec3 painted = mix(base,glass,windowMask*lamp);
    // 窓が収まる側面で、外側の数 CSS ピクセルにだけ光を足す。
    if (night>0. && uPass==0 && wall>0.) {
      float px = max(.00001,fwidth(edge))/(uScreen.y*uScreen.w);
      float blur = 1.-smoothstep(0.,2.6*px,edge);
      if (blur>0.) painted += glass*blur*blur*(1.-windowMask)*lamp*.15*night*(1.-haze(p));
    }
    if (front && endFace && uLegacyTrain<1.) {
      vec2 bulb = vec2(abs(local.z)-.245,local.y+.155);
      if (uTrainFace==${face.flat}) bulb = vec2(local.z,local.y-.216);
      if (uTrainFace==${face.wedge}) bulb = vec2(abs(local.z)-.18,local.y+.09);
      float beam = rounded(bulb,vec2(.065,.045),.046)*smoothstep(.09,.75,uSun.w);
      painted = mix(painted,${glColor(color.streetlight)},beam*(1.-uLegacyTrain));
    }
    if (uWeather.y>0.)
      painted = mix(painted,mist(gl_FragCoord.xy*uScreen.xy),haze(p)*uWeather.y*.48);
    painted = cloudShade(painted,p.xz);
    outColor = uPass==5 ? riverReflection(painted,p) : vec4(painted,1.);
    return;
  }
  if (uTrainFace==${face.round} && distance(base,${glColor(color.roofs[3])})<.0001)
    base = ${glColor(accentSafeTint(color.roofs[3], 2))};
  vec3 painted;
  bool canopy = kind==M_canopy;
  bool passingTrain = kind==M_eventPassingTrain;
  bool eventTrain = passingTrain || kind==M_eventTrain;
  bool leaves = kind==M_foliage || kind==M_shrub || canopy;
  if (uClimate.x!=0. && (leaves || kind==M_rice || kind==M_wetField))
    base = regionalGreen(base);
  float up = step(.28,n.y);
  if (kind==M_sidingBed) {
    float sleeper = abs(fract(p.x/1.6 + uWave.y)-.5);
    float feather = cssGradient(p.x/1.6)*.5;
    float ties = (1.-smoothstep(.16-feather,.16+feather,sleeper)) * up;
    base = mix(uPaint[4]*mix(.67,1.,up),${glColor(color.timber)}*.77,ties*.83);
  }
  float sunlit = lightStep(dot(n,uSun.xyz)+(leaves ? n.y*.28 : 0.));
  vec3 day = base*lightMultiplier(sunlit);
  vec3 night = base*mix(vec3(.25,.31,.39),vec3(.40,.49,.55),up*float(leaves))
    + moonTint(n)*.026;
  painted = mix(day,night,uSun.w*(leaves ? 1. : .86));
  if (canopy) {
    // 近い冠が重なる林では、葉の上と根元で空から受ける光の量が違う。
    painted *= mix(.68,1.,smoothstep(-.42,.22,local.y));
    painted = mix(painted,uPaint[2]*.72+uHills[0]*.22,.57*uSun.w);
  }
  if (kind==M_bore) painted = base*.58;
  if (uClock>.43 && uClock<.72 && (leaves || kind==M_roof))
    painted = rimLight(painted,p,local,n,leaves,kind==M_roof);
  if (kind==M_wetField) {
    vec2 ripple = p.xz*vec2(.031,.15);
    painted = mix(painted,mix(uColor[5],uColor[1],.5)*(.83+.027*sin(ripple.x+ripple.y+uWave.x))+rainRipples(p,.25),
      .64-uSun.w*.28);
  }
  if (kind==M_rice)
    painted *= 1.+.13*smoothstep(.12,.92,breeze(p.xz));
  float pool = 0.;
  if (kind==M_wetField || kind==M_rice || kind==M_road) {
    painted = groundLight(painted,p,1.,pool) * (kind==M_road ? 1. : farmlandShade(p));
    painted = max(painted,${glColor(color.nightGround)}*smoothstep(.48,.92,uSun.w));
  }
  bool townLamp = kind==M_lamp && vDetail.z>0.;
  if (uTownEvening>0. && (house || townLamp || pool>0.)) {
    vec2 uv = gl_FragCoord.xy*uScreen.xy;
    vec3 air = mist(uv);
    float fog = haze(p);
    vec3 lit = ${glColor(color.window)}*vec3(.94,.87,.77);
    if (house) {
      painted += uColor[3]*(.095+.045*sunlit)*uTownEvening;
      painted = mix(painted,${glColor(color.window)},windowMask*lamp*.98*(1.-uTownEvening));
    }
    if (townLamp) {
      lit = ${glColor(color.streetlight)}*vec3(.94,.88,.73);
      windowMask = 1.;
      lamp = smoothstep(.48,.8,uSun.w);
    }
    painted = highRidges(mix(cloudShade(painted,p.xz),air,fog),uv);
    vec3 warm = lit*vec3(1.,.64,.35)*.21*wallPool*uTownEvening;
    painted = townPool(painted,pool*(1.-fog)) + warm*(1.-.30*fog);
    painted = mix(painted,mix(lit,air,.25*fog),windowMask*lamp*uTownEvening);
    outColor = vec4(painted,1.);
    return;
  }
  painted = mix(painted,${glColor(color.window)},windowMask*lamp*.98);
  if (kind==M_lamp) painted=mix(painted,vBase,smoothstep(.48,.8,uSun.w));
  if (kind==M_bird) {
    painted = mix(vBase,${glColor(0x6f7a80)},1.-smoothstep(.04,.16,uClock));
    painted = mix(painted,${glColor(0x6b5566)},smoothstep(.42,.54,uClock));
  }
  if (kind==M_eventCab) {
    bool side = abs(n.z)>.48;
    float glass = side ? square(local.xy,vec2(key==1. ? .04 : 0.,.17),vec2(.36,.21)) :
      square(local.zy,vec2(0.,.17),vec2(.36,.22));
    painted = mix(painted,painted*.51,glass);
  }
  if (kind==M_eventWindows || eventTrain) {
    bool side = abs(n.z)>.45;
    float glass = square(local.xy,vec2(.13,.13),vec2(.28,.18))*float(side);
    if (eventTrain) {
      float door = 1.-smoothstep(.042,.050,abs(local.x+.253));
      glass = side
        ? rounded(vec2(fract((local.x+.5)*7.)-.5,local.y-.115),vec2(.32,.125),.065)
        : square(local.zy,vec2(0.,.17),vec2(.34,.12));
      glass *= float(abs(n.y)<.58)*(1.-.32*door*float(side));
      float stripe = 1.-smoothstep(.080,.098,abs(local.y+.08));
      vec3 blue = ${glColor(0x5f7c8a)};
      painted = mix(painted,blue*mix(1.,.83,uSun.w),stripe);
      painted *= 1.-.19*door*float(side)*float(abs(local.y)<.34);
      painted = max(painted,base*.53*uSun.w*(1.-stripe)*(1.-glass));
      if (passingTrain)
        painted = mix(painted,${glColor(0x8e9aa3)}*mix(.9,.57,uSun.w),smoothstep(.32,.48,local.y));
    }
    painted = mix(painted, mix(painted*.48,${glColor(color.window)}*.82,key), glass);
  }
  if (kind==M_eventBalloon)
    painted *= mix(.87,1.,smoothstep(-.12,.08,local.y));
  if (kind==M_eventSolid && uEventPools[2].w>0.) {
    float station = 0.;
    for (int i=2;i<6;i++) {
      vec4 lamp = uEventPools[i];
      vec3 d = p-vec3(lamp.x,lamp.z+4.2,lamp.y);
      station = max(station,lamp.w*max(0.,1.-dot(d,d)*.031));
    }
    painted += ${glColor(color.streetlight)}*station*.14;
  }
  if (kind==M_eventLamp) {
    vec2 uv = gl_FragCoord.xy*uScreen.xy;
    painted = mix(vBase*key,mist(uv),.64*haze(p));
    outColor = vec4(painted,1.);
    return;
  }
  if (kind==M_eventBoat || (kind==M_eventCab && key==2.)) {
    float backlit = facingDisk(gl_FragCoord.x*uScreen.x)*duskLight();
    painted = mix(painted,${glColor(0x5f5866)},backlit*.72);
  }
  if (vStretch>0. && (leaves || kind==M_trunk || kind==M_rice || kind==M_lampPost ||
      kind==M_eventSolid || kind==M_eventCab || eventTrain))
    painted = windowTint(painted,1.15*windowSpill(p,n,false));
  vec2 uv = gl_FragCoord.xy*uScreen.xy;
  painted = cloudShade(painted,p.xz);
  if (canopy) {
    painted = mix(painted,mist(uv),haze(p));
    painted = mix(painted,highRidges(painted,uv),smoothstep(210.,520.,p.z));
  } else if (kind==M_eventSolid && key<0.) {
    // 沖の背には、水面と同じ低いところの霞をかける。
    float backlit = duskLight()*facingDisk(uv.x);
    painted = mix(painted,vec3(.095,.096,.12),.73*backlit);
    painted = mix(painted,mist(uv),haze(p)*.59);
  } else painted = applyHaze(painted,p,uv);
  if (kind==M_eventBalloon)
    painted += ${glColor(color.window)}*key*.17*(1.-.76*haze(p))*(1.-smoothstep(-.44,.02,local.y));
  outColor = uPass==5 ? riverReflection(painted,p) : vec4(painted,1.);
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
    outColor=vec4(castStrength(vStretch),0,0,0);
    return;
  }
  if (uPass==3) {
    outColor=vec4(0.,.88*patchFalloff(vPatch),0.,0.);
    return;
  }
  float edge = 1.-smoothstep(.67,1.,abs(vSide));
  vec3 n = vec3(-.8*vSide,0.,-.72);
  float sunlit = step(-.035,dot(mix(vec3(0.,.76,-.65),n,vPole),uSun.xyz));
  vec3 light = vBase*mix(lightMultiplier(sunlit),vec3(.235,.294,.374),uSun.w*.86)
    + vec3(.105,.095,.08)*(1.-uSun.w*.76);
  if (vPole>0. && uSun.w>.32)
    light = windowTint(light,1.15*windowSpill(vPosition,n,false));
  outColor = vec4(applyHaze(cloudShade(light,vPosition.xz),vPosition,gl_FragCoord.xy*uScreen.xy), edge*vAlpha);
}
`
