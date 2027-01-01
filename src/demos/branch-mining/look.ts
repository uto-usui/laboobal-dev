import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/** 描く範囲に入りうるランプの数。枝道が並ぶ交差点で向きを変えるときにいちばん多い */
export const MAX_LAMPS = 40
/** 岩 1 つを照らすランプの数。近い順に選ぶ */
export const LAMPS_PER_ROCK = 4
/** 始まりの部屋の光の数。部屋が近いときは、ランプの先頭に入る */
export const ROOM_LAMPS = 4
/** 部屋の岩に影を落とす物の数 */
export const MAX_BOXES = 8

/** 一度に描く化石の数。本道の 89 m に 2 つと、奥まで見える枝道の 4 本に 1 つずつで足りる */
export const MAX_FOSSILS = 6

/** 全部の材質が同じ値を見る */
export const shared = {
  uHead: { value: new THREE.Vector3() },
  uHeadPower: { value: 1 },
  /** 頭のランプの丸い光の真ん中（x、z）と、向いている方から見た右 */
  uAim: { value: new THREE.Vector4(0, 0, 1, 0) },
  /** 描いている向きから、本道の向きへ回す。枝道では 90 度回して描いている */
  uToMine: { value: new THREE.Matrix3() },
  /** xyz が場所、w がゆらぎのずれ */
  uLampAt: {
    value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()),
  },
  /** 使っていないランプは黒 */
  uLampColor: {
    value: Array.from({ length: MAX_LAMPS }, () => new THREE.Color(0, 0, 0)),
  },
  /** 始まりの部屋の光（はじめの ROOM_LAMPS 個）の強さ。部屋の光がなければ 1 */
  uRoomGain: { value: 1 },
  /** 岩でないもの（つるはし）を照らすランプの番号 */
  uLamps: { value: new THREE.Vector4(-1, -1, -1, -1) },
  /** 掘っている面の z */
  uFace: { value: 0 },
  /** 部屋に置いた物を囲む箱の、真ん中と、真ん中から面まで */
  uBoxAt: {
    value: Array.from({ length: MAX_BOXES }, () => new THREE.Vector3()),
  },
  uBoxHalf: {
    value: Array.from({ length: MAX_BOXES }, () => new THREE.Vector3()),
  },
  uTime: { value: 0 },
  /** 化石。xyz が岩の面での真ん中、w が半径。左巻きは半径をマイナスにする */
  uFossilAt: {
    value: Array.from({ length: MAX_FOSSILS }, () => new THREE.Vector4()),
  },
  /** 化石の、道の奥へ向かう向き（xz）、回す角度、天井なら 1 */
  uFossilTo: {
    value: Array.from({ length: MAX_FOSSILS }, () => new THREE.Vector4()),
  },
  /** 化石の、1 周で広がる割合、1 周の筋の数、筋の強さ、岩に埋もれている向き */
  uFossilLook: {
    value: Array.from({ length: MAX_FOSSILS }, () => new THREE.Vector4()),
  },
}

/** 落ちたかたまりの大きさ。割れる前を 1 とする。もとの大きさのままだと足元に詰まる */
export const CHUNK_SCALE = 0.55
/** とがった角を丸め始める所と、いちばん遠い所。かたまりと同じ体積の球の半径を 1 とする。長い角は、転がるときに床へ刺さる */
const BLUNT = 1.08
const REACH = 1.3

const VERTEX = /* glsl */ `
// x が模様のずれ、y が石の種類、z と w が本道から見た升の横と奥行き（転がるかけらは w が -1）
attribute vec4 aSeed;
uniform mat3 uToMine;
#ifdef USE_INSTANCING
  attribute vec3 aCell;
  attribute vec4 aLamps;
#else
  uniform vec4 uLamps;
#endif
#ifdef CHUNK
  // 割れる前の升の高さ
  attribute float aHeight;
  // 割れ口なら 1
  attribute float aCut;
  // かたまりの真ん中と、同じ体積の球の半径
  attribute vec4 aHeart;
#endif
#ifdef ROCK
  // 模様の向きから、いま描いている向きへ回す
  flat varying mat3 vTurn;
  varying float vCut;
#endif
#ifdef ROOM
  // x と y が、まわりの 27 升のうち空いている所（13 升と 14 升）、z が升の高さ
  attribute vec3 aRoom;
  flat varying vec3 vRoom;
#endif
#ifdef WOOD
  flat varying mat3 vTurn;
#endif
varying vec3 vLocal;
varying vec3 vGrain;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
flat varying vec3 vCell;
flat varying vec4 vLamps;
flat varying int vStone;
flat varying float vSeed;

void main() {
  float size = 1.0;
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    size = length(instanceMatrix[0].xyz);
    #ifdef CHUNK
      // 割れた瞬間は元の岩の形のままにし、縮みながら角を丸める
      vec3 arm = position - aHeart.xyz;
      float far = length(arm) / aHeart.w;
      float spike = max(0.0, far - ${BLUNT.toFixed(2)});
      float room = ${(REACH - BLUNT).toFixed(2)};
      float cutOff = spike - room * (1.0 - exp(-spike / room));
      float loose = clamp((1.0 - size) / ${(1 - CHUNK_SCALE).toFixed(2)}, 0.0, 1.0);
      p.xyz -= arm * loose * cutOff / max(far, 0.01);
    #endif
    #if defined(WOOD) || defined(TOOL)
      // 長さと太さで倍率が違うので、面の向きは逆の倍率で直す
      vec3 spread = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      n /= spread * spread;
    #endif
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
    vCell = aCell;
    vLamps = aLamps;
  #else
    vCell = vec3(0.0);
    vLamps = uLamps;
  #endif
  vLocal = position + aSeed.x * 61.0;
  #ifdef ROOM
    vRoom = aRoom;
  #endif
  #ifdef WOOD
    vLocal = position * spread + aSeed.x * 61.0;
    vTurn = mat3(instanceMatrix[0].xyz / spread.x, instanceMatrix[1].xyz / spread.y, instanceMatrix[2].xyz / spread.z);
  #endif
  vStone = int(aSeed.y + 0.5);
  vSeed = aSeed.x;
  // 模様の座標（m）。壁の岩は坑道の座標でそろえ、縞が隣の岩へ続くようにする。
  // 打たれてずれたときに模様が動かないよう、升の真ん中から測る
  // 小石は実寸だと起伏が 1 つも入らないので、大きさによらず 45 cm 分を描く
  vGrain = position * 0.45;
  #ifdef ROCK
    vCut = 0.0;
    vTurn = mat3(1.0);
    #ifdef USE_INSTANCING
      vTurn = mat3(instanceMatrix) / size;
    #endif
  #endif
  #ifdef CHUNK
    // 割れる前の場所で模様を描く。いまの場所で描くと、回るかたまりの上を模様が流れる
    vGrain = position + vec3(aSeed.z, aHeight, -aSeed.w) + aSeed.x * 0.12;
    vCut = aCut;
  #elif defined(USE_INSTANCING)
    if (aSeed.w >= 0.0) {
      vGrain = uToMine * mat3(instanceMatrix) * position
        + vec3(aSeed.z, floor(instanceMatrix[3].y) + 0.5, -aSeed.w) + aSeed.x * 0.12;
      #ifdef ROCK
        vTurn = transpose(uToMine);
      #endif
    }
  #endif
  vTint = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
    vTint = instanceColor;
  #endif
  vec4 world = modelMatrix * p;
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform vec3 uHead;
uniform float uHeadPower;
uniform vec4 uAim;
uniform vec4 uLampAt[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
uniform float uRoomGain;
uniform float uFace;
uniform float uTime;
uniform vec4 uFossilAt[${MAX_FOSSILS}];
uniform vec4 uFossilTo[${MAX_FOSSILS}];
uniform vec4 uFossilLook[${MAX_FOSSILS}];
varying vec3 vLocal;
varying vec3 vGrain;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
flat varying vec3 vCell;
flat varying vec4 vLamps;
flat varying int vStone;
flat varying float vSeed;
#if defined(ROCK) || defined(WOOD)
  flat varying mat3 vTurn;
#endif
#ifdef ROCK
  varying float vCut;
#endif
#ifdef ROOM
  flat varying vec3 vRoom;
  uniform vec3 uBoxAt[${MAX_BOXES}];
  uniform vec3 uBoxHalf[${MAX_BOXES}];
#endif

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

#if defined(ROCK) || defined(WOOD)
// なめらかな乱数。xyz が傾き、w が値。画素どうしの差から傾きを求めると、面がざらついて見える
vec4 wave(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec3 du = 30.0 * f * f * (f - 1.0) * (f - 1.0);
  float a = hash(i);
  float b = hash(i + vec3(1, 0, 0));
  float c = hash(i + vec3(0, 1, 0));
  float d = hash(i + vec3(1, 1, 0));
  float e = hash(i + vec3(0, 0, 1));
  float g = hash(i + vec3(1, 0, 1));
  float h = hash(i + vec3(0, 1, 1));
  float k = hash(i + vec3(1, 1, 1));
  vec4 x = mix(vec4(a, c, e, h), vec4(b, d, g, k), u.x);
  vec2 y = mix(x.xz, x.yw, u.y);
  vec4 dx = vec4(b - a, d - c, g - e, k - h);
  vec2 dxy = mix(dx.xz, dx.yw, u.y);
  vec2 dy = x.yw - x.xz;
  return vec4(du * vec3(mix(dxy.x, dxy.y, u.z), mix(dy.x, dy.y, u.z), y.y - y.x), mix(y.x, y.y, u.z));
}

#endif

#ifdef ROCK
float line(float x) {
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(vec3(i, 3.7, 1.3)), hash(vec3(i + 1.0, 3.7, 1.3)), f);
}

// 石の種類ごとの模様。色に掛ける値を返す。
// 1 つの岩に 1〜3 個のむらか、幅の広い帯だけにする。細かい点や粒は、離れると汚れに見える
vec3 stone(float cloud, float pixel, inout vec3 tilt) {
  vec3 p = vGrain;
  float soft = cloud - 0.5;
  if (vStone == 0) {
    // 砂岩: うねる太い縞
    float bed = dot(p, vec3(0.13, 0.96, 0.2)) + soft * 0.22;
    float band = smoothstep(0.15, 0.85, line(bed * 7.0)) - 0.5;
    float inner = (line(bed * 17.0 + 50.0) - 0.5) * (1.0 - smoothstep(0.2, 0.7, pixel * 17.0));
    return mix(vec3(0.98, 0.88, 0.78), vec3(1.05, 1.05, 1.04), 0.5 + band)
      * (1.0 + band * 0.34 + inner * 0.16);
  }
  // 安山岩: むらの少ない灰色
  if (vStone == 1) return vec3(1.0 + soft * 0.2);
  // 花崗岩: 大きくぼけた白っぽい濃淡
  if (vStone == 2)
    return mix(vec3(0.84, 0.84, 0.86), vec3(1.12, 1.1, 1.06), smoothstep(0.2, 0.8, cloud));
  if (vStone == 3) {
    // 玄武岩: 色のむらが少ないので、起伏を少し強める
    tilt *= 1.35;
    return vec3(1.0 + soft * 0.14);
  }
  if (vStone == 4) {
    // 凝灰岩: 幅の広い、ぼけた帯
    float layer = line(dot(p, vec3(-0.3, 0.85, 0.42)) * 3.4 + soft * 0.9);
    return mix(vec3(0.74, 0.8, 0.78), vec3(1.12, 1.09, 1.02), smoothstep(0.2, 0.8, layer));
  }
  // 粘板岩: 広い面が斜めに重なる。1 枚ごとに明るさを変え、重なりの下をぼかして暗くする
  vec3 across = vec3(0.42, 0.74, 0.52);
  float leaf = dot(p, across) * 4.2 + soft * 0.5;
  float at = fract(leaf);
  float edge = clamp(pixel * 4.2, 0.12, 0.5);
  float sheet = mix(hash(vec3(floor(leaf) - 1.0, 5.1, 2.3)), hash(vec3(floor(leaf), 5.1, 2.3)), smoothstep(0.0, edge, at));
  float under = smoothstep(edge, 0.75, at) + 1.0 - smoothstep(0.0, edge, at);
  tilt += across * (under - 0.5) * 0.3;
  return vec3(0.82 + sheet * 0.3 + (under - 0.5) * 0.16);
}
#endif

#if defined(ROCK) && !defined(ROOM) && !defined(CHUNK)
#define FOSSIL

// 巻き貝。x が高さ、y が巻きの間の溝、z が貝の中かどうか。p は貝の面の座標で、口の先までの長さを 1 とする
vec3 shell(vec2 p, float pixel, vec4 look) {
  float r = max(length(p), 0.012);
  // atan(0, 0) は結果が決まっていない
  float turn = atan(p.y, abs(p.x) < 1e-6 ? 1e-6 : p.x) / 6.2831853;
  float grow = log(look.x);
  // 口から中心へ向かって、何回り目か
  float outer = turn <= 0.0 ? turn : turn - 1.0;
  float s = log(r) / grow - outer;
  float q = outer + floor(s);
  float edge = exp(grow * (q + 1.0));
  float inner = edge / look.x;
  float width = edge - inner;
  float c = (r - inner) / width * 2.0 - 1.0;
  float inside = 1.0 - step(0.0, s);
  float bulge = pow(max(0.0, 1.0 - c * c), 0.62);
  // 中心へ行くほど筋が細かくなるので、2 回り目から消す
  float ribs = smoothstep(-2.2, -1.2, q + 1.0) * (1.0 - smoothstep(0.1, 0.35, pixel * look.y / (6.28 * r)));
  float rib = cos(6.2831853 * (look.y * q + 0.25 * c * c));
  float mouth = smoothstep(0.0, 0.05, -q - 1.0);
  float h = width * 0.4 * bulge * (1.0 + look.z * ribs * rib * (0.35 + 0.65 * smoothstep(-0.9, 0.5, c)));
  float groove = smoothstep(0.62, 1.0, abs(c)) * smoothstep(0.02, 0.09, width);
  // 1 画素に近い細さの巻きは、動くとちらつくので消す
  float fine = smoothstep(1.5, 5.0, width / pixel);
  return vec3(h * mouth * fine, groove * fine, mouth) * inside;
}

const vec2 AROUND[5] = vec2[](vec2(1, 0), vec2(-1, 0), vec2(0, 1), vec2(0, -1), vec2(0));
// 岩に付いた巻き貝。x がもとの起伏を消す割合、y が明るさの変化。press に面の傾きを返す
vec2 fossil(int id, float pixel, float worn, float broad, out vec3 press) {
  vec4 at = uFossilAt[id];
  vec4 to = uFossilTo[id];
  vec4 look = uFossilLook[id];
  float radius = abs(at.w);
  bool roof = to.w > 0.5;
  vec3 off = vWorld - at.xyz;
  vec3 u = vec3(to.x, 0.0, to.y);
  vec3 v = roof ? vec3(-to.y, 0.0, to.x) : vec3(0.0, 1.0, 0.0);
  mat2 spin = mat2(cos(to.z), -sin(to.z), sin(to.z), cos(to.z));
  vec2 p = spin * vec2(dot(off, u), dot(off, v) * sign(at.w)) / radius;
  // 岩の丸みで奥へ回り込んだ所には彫らない。外の巻きは、丸みに沿って垂れて見える前に岩へ沈める
  float keep = (1.0 - smoothstep(0.2, 0.34, abs(dot(off, cross(u, v))))) * (1.0 - smoothstep(0.24, 0.4, length(p) * radius));
  press = vec3(0.0);
  if (keep <= 0.0) return vec2(0.0);
  pixel = max(pixel / radius, 1e-5);
  float e = max(0.006, pixel * 0.35);
  // まわりの 4 点から傾きを、最後に真ん中を求める。GPU のない環境では、5 回並べて書くより 1 コマが軽い
  vec3 here;
  vec2 slope = vec2(0.0);
  for (int i = 0; i < 5; i++) {
    here = shell(p + AROUND[i] * e, pixel, look);
    slope += AROUND[i] * here.x;
  }
  slope /= 2.0 * e;
  // 急なふちは黒くつぶれるので、傾きを抑える
  slope = slope / (1.0 + length(slope) / 1.2) * spin;
  slope.y *= sign(at.w);
  // 1 つの向きの外側を、岩の起伏に沿って埋もれさせる。中心は残す
  float uneven = (broad * 0.7 + worn * 0.3 - 0.5) * 0.9 * smoothstep(0.1, 0.6, length(p));
  float bury = 0.62 - 0.55 * dot(p, vec2(cos(look.w), sin(look.w))) + uneven;
  keep *= smoothstep(0.3, 0.5, bury);
  // 天井は頭の灯りが浅く当たり、同じ彫りでも明暗が強く出る
  press = (u * slope.x + v * slope.y) * keep * (roof ? 0.4 : 1.0);
  return vec2(here.z, 0.04 * here.z - 0.22 * here.y) * keep;
}
#endif

#ifdef ROOM
// 部屋は場所ごとに天井の高さが違うので、縦も含めたまわりの 27 升から求める
float occlusion() {
  int low = int(vRoom.x + 0.5);
  int high = int(vRoom.y + 0.5);
  float toOpen = 1.0;
  float toRock = 1.0;
  // 暗さは 0.3 m で頭打ちなので、点が寄っている側の 8 升だけを見ればよい
  vec3 middle = vec3(vCell.x, vRoom.z, vCell.y);
  ivec3 toward = ivec3(mix(vec3(-1.0), vec3(1.0), step(middle, vWorld)));
  for (int k = 0; k < 8; k++) {
    ivec3 beside = toward * ivec3(k & 1, k >> 1 & 1, k >> 2);
    vec3 beyond = abs(vWorld - middle - vec3(beside)) - 0.5;
    float d = max(0.0, max(beyond.x, max(beyond.y, beyond.z)));
    int i = beside.x + 1 + (beside.z + 1) * 3 + (beside.y + 1) * 9;
    if (((i < 13 ? low >> i : high >> (i - 13)) & 1) == 1) toOpen = min(toOpen, d);
    else toRock = min(toRock, d);
  }
  float ao = mix(1.0, 0.07, smoothstep(0.0, 0.3, toOpen - toRock + 0.07));
  if (ao < 0.12) return ao;
  // 影の代わりに、置いた物のまわりを暗くする。ないと、物が浮いて見える
  for (int i = 0; i < ${MAX_BOXES}; i++)
    ao *= mix(0.35, 1.0, smoothstep(0.0, 0.32, length(max(abs(vWorld - uBoxAt[i]) - uBoxHalf[i], 0.0))));
  return ao;
}
#else
// 坑道の内側の面から、岩のすき間へどれだけ引っ込んでいるか。
// vCell は升の真ん中（x、z）と、まわりの 9 升のうち道になっている所（1 升 1 ビット）。その上の桁は化石の番号
float occlusion() {
  int open = int(vCell.z + 0.5) & 511;
  float toOpen = 1.0;
  float toRock = 1.0;
  for (int i = 0; i < 9; i++) {
    vec2 center = vCell.xy + vec2(i % 3 - 1, i / 3 - 1);
    vec2 beyond = abs(vWorld.xz - center) - 0.5;
    float d = max(0.0, max(beyond.x, beyond.y));
    if ((open >> i & 1) == 1) toOpen = min(toOpen, d);
    else toRock = min(toRock, d);
  }
  float side = toOpen - toRock + 0.07;
  side = max(side, max(0.05 - vWorld.y, vWorld.y - 1.93));
  float ao = mix(1.0, 0.07, smoothstep(0.0, 0.3, side));
  float ahead = uFace - vWorld.z;
  ao *= mix(1.0, 0.24, smoothstep(0.02, 0.26, ahead));
  ao *= mix(1.0, 0.55, smoothstep(0.3, 1.1, ahead));
  return ao;
}
#endif

vec3 lampLight(vec3 n) {
  vec3 sum = vec3(0.0);
  float room = 0.0;
  for (int j = 0; j < ${LAMPS_PER_ROCK}; j++) {
    int i = int(vLamps[j]);
    if (i < 0) break;
    vec3 to = uLampAt[i].xyz - vWorld;
    float d2 = dot(to, to);
    if (d2 > 90.0) continue;
    float k = uLampAt[i].w;
    // 炉と外の光はゆらさない
    float flick = 1.0 + (k < 0.0 ? 0.0 : 0.05) * sin(uTime * 7.0 + k * 9.0) * sin(uTime * 3.1 + k);
    float wrap = max(0.0, dot(n, to) / sqrt(d2) * 0.75 + 0.25);
    vec3 add = uLampColor[i] * flick * wrap / (0.12 + d2);
    sum += add;
    if (i < ${ROOM_LAMPS}) room += dot(add, vec3(0.45, 0.75, 0.2));
  }
  // 石の暗い部屋では光を強める。下の 2 つの抑えも同じだけ緩めないと、強めた分が消える
  float lift = 1.0 + (uRoomGain - 1.0) * room / max(dot(sum, vec3(0.45, 0.75, 0.2)), 1e-4);
  sum *= lift;
  // 白い灯りは 3 色とも明るく、すぐ横の壁が白く飛ぶ。白さの分だけ、強いところを抑える
  float white = min(sum.r, min(sum.g, sum.b));
  sum /= 1.0 + white * 3.4 / lift;
  // 色の付いた灯りも、すぐ横では岩の模様が飛ぶ。ある明るさから先だけを、色合いを変えずに抑える
  float peak = dot(sum, vec3(0.45, 0.75, 0.2));
  float limit = 0.45 * lift;
  float over = max(0.0, peak - limit);
  return sum * (min(peak, limit) + over / (1.0 + over / limit)) / max(peak, 1e-4);
}

void main() {
  vec3 n = normalize(vNormalW);
  vec3 view = normalize(cameraPosition - vWorld);
  vec3 albedo = vTint * uTint;
  float ao = 1.0;
  #ifdef WOOD
    ao = mix(0.35, 1.0, smoothstep(0.0, 0.35, vWorld.y));
  #elif !defined(TOOL)
    ao = occlusion();
  #endif

  #ifdef CRYSTAL
    n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  #elif defined(ROCK)
    // すき間の奥はほとんど黒いので、模様は省く。fwidth は if の外で取る
    float pixel = length(fwidth(vGrain));
    if (ao > 0.12) {
      // 大きさの違う 3 段の浅い起伏。ランプの光が起伏ごとに変わり、硬い石の手ざわりに見える。
      // 岩ごとに場所をずらして、隣の岩とは別の起伏にする
      vec4 big = wave(vGrain * 2.6 + vSeed * 61.0);
      // 1 画素に近い細かさの段は、遠くでちらつくので消す
      vec2 seen = 1.0 - smoothstep(0.15, 0.45, pixel * vec2(7.0, 17.0));
      vec4 mid = mix(vec4(0.0, 0.0, 0.0, 0.5), wave(vGrain * 7.0 + vSeed * 61.0 + 4.0), seen.x);
      // 割れ口は、大きな起伏を弱めて外側より平らにし、細かい段だけを少し強める
      vec3 tilt = big.xyz * mix(0.26, 0.1, vCut) + mid.xyz * 0.385;
      if (seen.y > 0.0) tilt += wave(vGrain * 17.0 + vSeed * 61.0).xyz * mix(0.12, 0.2, vCut) * seen.y;
      albedo *= (0.74 + 0.34 * big.w + 0.18 * mid.w) * stone(big.w, pixel, tilt);
      #ifdef FOSSIL
        int mark = int(vCell.z + 0.5) >> 9;
        vec3 press = vec3(0.0);
        if (mark > 0) {
          float facing = smoothstep(0.12, 0.42, dot(n, view));
          vec2 worn = fossil(mark - 1, pixel, mid.w, big.w, press) * facing;
          press *= facing;
          tilt *= 1.0 - 0.7 * worn.x;
          albedo *= 1.0 + worn.y;
        }
      #endif
      // 斜めから見る所では、小さな傾きでも光が大きく変わり、黒いすじに見える
      tilt = vTurn * tilt * mix(0.55, 1.0, smoothstep(0.1, 0.7, dot(n, view)));
      #ifdef FOSSIL
        tilt += press;
      #endif
      n = normalize(n - (tilt - n * dot(tilt, n)));
    }
  #elif defined(WOOD)
    // 木目は長い向きにだけ伸ばし、手おのの跡は幅の広い浅い起伏にする。節や傷は描かない
    vec4 hew = wave(vLocal * vec3(5.0, 2.6, 5.0));
    vec4 grain = wave(vLocal * vec3(26.0, 0.9, 26.0));
    albedo *= 0.72 + 0.34 * grain.w + 0.2 * hew.w;
    vec3 tilt = vTurn * (hew.xyz * 0.3 + vec3(grain.x, 0.0, grain.z) * 0.1);
    n = normalize(n - (tilt - n * dot(tilt, n)));
  #endif

  vec3 to = uHead - vWorld;
  float d2 = dot(to, to);
  vec3 l = to / sqrt(d2);
  float head = max(0.0, dot(n, l) * 0.85 + 0.15) * uHeadPower * 9.0 / (4.0 + d2);
  // 頭のランプは向いている方だけを丸く照らす
  vec2 off = vec2(dot(vWorld.xz - uAim.xy, uAim.zw), vWorld.y - uHead.y + 0.55);
  head *= mix(1.0, 0.1, smoothstep(0.3, 1.75, length(off)));
  vec3 light = vec3(1.0, 0.79, 0.57) * head;
  // ランプの届かない所は、わずかに青い暗がりにする
  light += vec3(0.055, 0.068, 0.1) * (0.65 + 0.35 * n.y);

  // 岩の色をそのまま掛けると、青い岩に赤い灯りが沈む。半分は明るさだけで受ける
  vec3 receive = mix(albedo, vec3(dot(albedo, vec3(0.2, 0.7, 0.1))), 0.5);
  vec3 color = (albedo * light + receive * lampLight(n)) * ao;
  #ifdef CRYSTAL
    float rim = pow(1.0 - abs(dot(n, view)), 2.0);
    float spark = pow(max(0.0, dot(reflect(-l, n), view)), 24.0);
    float inner = 0.5 + 0.5 * sin(dot(vLocal, vec3(5.0, 3.0, 4.0)) + uTime * 0.7);
    color = albedo * (0.16 + 0.12 * inner + head * 0.55) + albedo * rim * 0.45
      + mix(albedo, vec3(1.0), 0.6) * spark * head * 1.3;
    if (vStone == 1) {
      // 炉に積んだ石。山の芯から光が漏れるように、下のほうと、石のふちを明るくする。色は、何の石かがかすかに分かるだけ残す
      float luma = dot(albedo, vec3(0.3, 0.6, 0.1));
      vec3 ember = mix(luma * vec3(1.2, 0.95, 0.72), albedo, 0.2) * 0.5 / (0.15 + luma);
      float core = 1.0 - smoothstep(0.05, 0.5, vWorld.y);
      float leak = 1.0 - abs(dot(n, view));
      float heat = clamp(core * 0.75 + leak * (0.25 + core), 0.0, 1.0);
      color = ember * mix(vec3(0.44, 0.31, 0.21), vec3(1.25, 0.76, 0.42), heat * heat)
        * (0.8 + 0.25 * n.y) * (0.75 + 0.5 * vSeed);
    }
  #elif defined(TOOL)
    color += light * pow(max(0.0, dot(reflect(-l, n), view)), 18.0) * 0.25;
  #endif

  float far = length(cameraPosition - vWorld);
  color = mix(vec3(0.006, 0.007, 0.015), color, exp(-far * far * 0.0016));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export const material = (
  kind: 'ROCK' | 'ROOM' | 'CHUNK' | 'CRYSTAL' | 'TOOL' | 'WOOD',
  tint: THREE.ColorRepresentation = '#fff',
) =>
  new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    // かたまりと部屋の岩は、坑道の岩と同じ石の模様で描く
    defines: {
      [kind]: '',
      ...((kind === 'CHUNK' || kind === 'ROOM') && { ROCK: '' }),
    },
    uniforms: { ...shared, uTint: { value: new THREE.Color(tint) } },
  })

/** 角の丸さ。大きいほど箱に近い */
export const ROCK_POWER = 4.2

/** 角の丸い箱の表面にある点を、いびつにするための倍率 */
export const rockRadius = (seed: number, x: number, y: number, z: number) =>
  0.55 *
  (1 +
    0.055 *
      (Math.sin(x * 2.3 + seed * 5.1) * Math.sin(y * 2.9 + seed * 3.7) +
        Math.sin(z * 3.1 + seed * 1.3) * Math.sin(x * 3.7 - seed * 2.9)))

/** 角の丸い、少しいびつな岩。1 辺がほぼ 1 で、並べると少しめり込む */
export const rockGeometry = (seed: number, segments: number) => {
  const box = new THREE.BoxGeometry(2, 2, 2, segments, segments, segments)
  box.deleteAttribute('uv')
  box.deleteAttribute('normal')
  const geometry = mergeVertices(box)
  const at = geometry.getAttribute('position')
  const p = new THREE.Vector3()
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i)
    p.multiplyScalar(
      (Math.abs(p.x) ** ROCK_POWER +
        Math.abs(p.y) ** ROCK_POWER +
        Math.abs(p.z) ** ROCK_POWER) **
        (-1 / ROCK_POWER),
    )
    p.multiplyScalar(rockRadius(seed, p.x, p.y, p.z))
    at.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** 崩れたかけら。球を平らな面で何度か切り落とした、角のある形。大きさ 1 で、中心から面までがほぼ 0.5 */
export const chipGeometry = () => {
  const box = new THREE.BoxGeometry(2, 2, 2, 4, 4, 4)
  box.deleteAttribute('uv')
  box.deleteAttribute('normal')
  const geometry = mergeVertices(box)
  const CUTS = 15
  const cuts = Array.from({ length: CUTS }, (_, i) => {
    // 球の上にほぼ等間隔に散らした向き
    const y = 1 - (2 * i + 1) / CUTS
    const angle = i * 2.4 + Math.sin(i * 7.3) * 0.5
    const side = Math.sqrt(1 - y * y)
    return {
      to: new THREE.Vector3(Math.cos(angle) * side, y, Math.sin(angle) * side),
      depth: 0.5 + Math.sin(i * 4.7) * 0.05,
    }
  })
  const at = geometry.getAttribute('position')
  const p = new THREE.Vector3()
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i).normalize()
    p.multiplyScalar(
      Math.min(
        0.6,
        ...cuts.map(({ to, depth }) => {
          const along = to.dot(p)
          return along > 0 ? depth / along : 1
        }),
      ),
    )
    at.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** 炉に積む石。角ばったかたまりにする。とがった水晶のまま積むと、花びらに見える */
export const emberGeometry = () => {
  const geometry = new THREE.DodecahedronGeometry(0.5)
  const at = geometry.getAttribute('position')
  const p = new THREE.Vector3()
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i)
    // 角ごとに出っ張りを変えて、正五角形の面を崩す
    p.multiplyScalar(
      1 + 0.14 * Math.sin(p.x * 9 + 1) * Math.sin(p.y * 11 + p.z * 7),
    )
    at.setXYZ(i, p.x, p.y, p.z)
  }
  return geometry
}

/** 手おので角を落とした角材。太さも長さも 1 で、長さは y の向き */
export const beamGeometry = () => {
  const box = new THREE.BoxGeometry(2, 2, 2, 6, 14, 6)
  box.deleteAttribute('uv')
  box.deleteAttribute('normal')
  const geometry = mergeVertices(box)
  const at = geometry.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i)
    const y = at.getY(i)
    const z = at.getZ(i)
    const edge = Math.max(Math.abs(x), Math.abs(z), 1e-6)
    const round = edge / ((Math.abs(x) ** 9 + Math.abs(z) ** 9) ** (1 / 9) || 1)
    const angle = Math.atan2(z, x)
    const girth =
      (1 +
        0.035 * Math.sin(y * 6.3 + angle) +
        0.02 * Math.sin(y * 14.7 - 2 * angle)) *
      (Math.abs(y) > 0.999 ? 0.93 : 1)
    at.setXYZ(
      i,
      (x * round * girth) / 2 + Math.sin(y * 1.7 + 1.2) * 0.1,
      y / 2,
      (z * round * girth) / 2,
    )
  }
  geometry.computeVertexNormals()
  return geometry
}

/** 部屋の口から見える、外の空と重なる山。原点は 0 m の床で、手前（外の側）が +z */
export const createSky = () => {
  const uniforms = {
    /** 空の下、中、上、遠い山、近い山 */
    uSky: { value: Array.from({ length: 5 }, () => new THREE.Color()) },
    uNight: { value: 0 },
    /** 坑道の奥から見たときに、暗がりへ溶かす */
    uSeen: { value: 1 },
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 50).rotateY(Math.PI),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = vec2(-position.x, position.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSky[5];
        uniform float uNight;
        uniform float uSeen;
        varying vec2 vAt;
        float hash(float n) { return fract(sin(n * 127.1) * 43758.5); }
        float line(float x) {
          float f = fract(x);
          return mix(hash(floor(x)), hash(floor(x) + 1.0), f * f * (3.0 - 2.0 * f));
        }
        void main() {
          float high = clamp((vAt.y + 3.0) / 20.0, 0.0, 1.0);
          vec3 color = mix(mix(uSky[0], uSky[1], smoothstep(0.0, 0.4, high)), uSky[2], smoothstep(0.25, 1.0, high));
          vec2 cell = floor(vAt * 1.1);
          float star = hash(cell.x * 3.7 + cell.y * 91.3);
          vec2 off = fract(vAt * 1.1) - 0.5 - (vec2(hash(star * 31.0), hash(star * 77.0)) - 0.5) * 0.7;
          color += step(0.8, star) * (1.0 - smoothstep(0.0, 0.075, length(off))) * (0.35 + 0.65 * hash(star * 13.0))
            * uNight * smoothstep(0.05, 0.4, high);
          for (float i = 0.0; i < 4.0; i++) {
            float x = vAt.x + i * 31.0;
            float s = i * 11.0 + 2.0;
            float ridge = line(x * 0.11 + s) * 4.2 + line(x * 0.31 + s * 3.0) * 1.3 + line(x * 0.9 + s * 7.0) * 0.3;
            color = mix(color, mix(uSky[3], uSky[4], (i + 0.4) / 3.6), 1.0 - smoothstep(-0.05, 0.05, vAt.y + 0.6 + i * 1.7 - ridge));
          }
          gl_FragColor = vec4(mix(vec3(0.006, 0.007, 0.015), color, uSeen), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  )
  mesh.position.set(0, 1, 34)
  // 木枠のまわりの岩のすき間から空が漏れないよう、口の形に抜いた暗い板を立てる。穴は床の下まで開ける
  const outline = [
    [-2.4, -1],
    [-1, -1],
    [-1, 1.98],
    [1, 1.98],
    [1, -1],
    [2.4, -1],
    [2.4, 3.4],
    [-2.4, 3.4],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const surround = new THREE.Mesh(
    new THREE.ShapeGeometry(new THREE.Shape(outline)),
    new THREE.MeshBasicMaterial({ color: '#050506', side: THREE.BackSide }),
  )
  surround.position.z = 7.75
  const group = new THREE.Group().add(mesh, surround)
  return { group, uniforms }
}

/** aSeed は岩ごとの模様のずれと石の種類と升の場所、aCell はまわりの升、aLamps は照らすランプの番号 */
export const instanced = (
  geometry: THREE.BufferGeometry,
  mat: THREE.Material,
  capacity: number,
) => {
  const mesh = new THREE.InstancedMesh(geometry, mat, capacity)
  mesh.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity * 3),
    3,
  )
  geometry.setAttribute(
    'aSeed',
    new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4),
  )
  geometry.setAttribute(
    'aCell',
    new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3),
  )
  geometry.setAttribute(
    'aLamps',
    new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4),
  )
  if ((mat as THREE.ShaderMaterial).defines.ROOM === '')
    geometry.setAttribute(
      'aRoom',
      new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3),
    )
  mesh.frustumCulled = false
  mesh.count = 0
  return mesh
}

/** 刃の先の位置。つるはしの座標 */
export const BLADE_TIP = new THREE.Vector3(0, 0.8, -0.46)

/** つるはし。握る所が原点で、柄は上へ伸び、刃は奥（-z）を向く */
export const createPickaxe = () => {
  const group = new THREE.Group()
  const seeded = (geometry: THREE.BufferGeometry) => {
    geometry.setAttribute(
      'aSeed',
      new THREE.BufferAttribute(
        new Float32Array(geometry.getAttribute('position').count),
        1,
      ),
    )
    return geometry
  }
  const handle = new THREE.Mesh(
    seeded(
      // 上の段を打つときも、下の端が画面に出ない長さにする
      new THREE.CylinderGeometry(0.026, 0.042, 2.3, 10).translate(0, -0.15, 0),
    ),
    material('TOOL', '#5c4134'),
  )
  // 先へ細くなる弓なりの刃
  const head = new THREE.BoxGeometry(0.075, 0.09, 0.92, 2, 2, 20)
  const at = head.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const t = at.getZ(i) / 0.46
    const thin = 1 - 0.8 * Math.abs(t) ** 1.6
    at.setXYZ(
      i,
      at.getX(i) * thin,
      at.getY(i) * thin - 0.15 * t * t,
      at.getZ(i),
    )
  }
  head.computeVertexNormals()
  const blade = new THREE.Mesh(seeded(head), material('TOOL', '#5a6170'))
  blade.position.y = 0.95
  group.add(handle, blade)
  return group
}

/** 光のにじみと土ぼこり。加算で重ねる丸い点 */
export const createSpecks = (capacity: number) => {
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3)
  const color = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3)
  const size = new THREE.BufferAttribute(new Float32Array(capacity), 1)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  geometry.setAttribute('size', size)
  const uScale = { value: 1 }
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { uScale },
      vertexShader: /* glsl */ `
        attribute float size;
        attribute vec3 color;
        uniform float uScale;
        varying vec3 vColor;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vColor = color * smoothstep(0.15, 0.6, -p.z);
          gl_PointSize = size * uScale / max(0.1, -p.z);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = max(0.0, 1.0 - d);
          gl_FragColor = vec4(vColor * a * a, 1.0);
          #include <colorspace_fragment>
        }`,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  )
  points.frustumCulled = false
  let count = 0
  return {
    points,
    uScale,
    begin: () => {
      count = 0
    },
    add: (p: THREE.Vector3, c: THREE.Color, power: number, s: number) => {
      if (count >= capacity) return
      position.setXYZ(count, p.x, p.y, p.z)
      color.setXYZ(count, c.r * power, c.g * power, c.b * power)
      size.setX(count, s)
      count++
    },
    end: () => {
      geometry.setDrawRange(0, count)
      position.needsUpdate = color.needsUpdate = size.needsUpdate = true
    },
  }
}
