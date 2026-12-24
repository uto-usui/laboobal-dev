import * as THREE from 'three'

/** 描く範囲に入りうるランプの数。枝道が並ぶ交差点で向きを変えるときにいちばん多い */
export const MAX_LAMPS = 40
/** 岩 1 つを照らすランプの数。近い順に選ぶ */
export const LAMPS_PER_ROCK = 4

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
  /** 岩でないもの（つるはし）を照らすランプの番号 */
  uLamps: { value: new THREE.Vector4(-1, -1, -1, -1) },
  /** 掘っている面の z */
  uFace: { value: 0 },
  uTime: { value: 0 },
}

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
#endif
#ifdef ROCK
  // 面の番号。稜線の面取りは -1
  attribute float aFace;
  flat varying float vTone;

  // 面ごとの明るさ。頭のランプはほぼ正面から当たるので、光だけだと傾きの違う面が同じ明るさに見える。
  // 壁の向きからの傾きを、左上から照らしたような濃淡にする。割れて回っても変えない
  float tone(vec3 n, float seed) {
    vec3 a = abs(n);
    vec3 wall = step(max(a.x, max(a.y, a.z)), a) * sign(n);
    float own = aFace < 0.0 ? 0.6 : fract(sin(aFace * 12.9898 + seed * 78.233) * 43758.5453);
    float lean = dot(n - wall, vec3(0.6, 0.9, 0.45));
    return clamp(1.0 + lean + sign(lean) * 0.1 + (own - 0.5) * 0.24, 0.5, 1.4);
  }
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
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
    vCell = aCell;
    vLamps = aLamps;
  #else
    vCell = vec3(0.0);
    vLamps = uLamps;
  #endif
  vLocal = position + aSeed.x * 61.0;
  vStone = int(aSeed.y + 0.5);
  vSeed = aSeed.x;
  #ifdef ROCK
    vTone = tone(normal, aSeed.x);
  #endif
  // 模様の座標（m）。壁の岩は坑道の座標でそろえ、縞が隣の岩へ続くようにする。
  // 打たれてずれたときに模様が動かないよう、升の真ん中から測る
  vGrain = position * size;
  #ifdef CHUNK
    // 割れる前の場所で模様を描く。いまの場所で描くと、回るかたまりの上を模様が流れる
    vGrain = position + vec3(aSeed.z, aHeight, -aSeed.w) + aSeed.x * 0.12;
  #elif defined(USE_INSTANCING)
    if (aSeed.w >= 0.0) {
      vGrain = uToMine * mat3(instanceMatrix) * position
        + vec3(aSeed.z, floor(instanceMatrix[3].y) + 0.5, -aSeed.w) + aSeed.x * 0.12;
      #ifdef ROCK
        vTone = tone(uToMine * mat3(instanceMatrix) * normal / size, aSeed.x);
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
uniform float uFace;
uniform float uTime;
varying vec3 vLocal;
varying vec3 vGrain;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
flat varying vec3 vCell;
flat varying vec4 vLamps;
flat varying int vStone;
flat varying float vSeed;
#ifdef ROCK
  flat varying float vTone;
#endif

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

#ifdef ROCK
// なめらかな乱数
float wave(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  vec4 x = mix(
    vec4(hash(i), hash(i + vec3(0, 1, 0)), hash(i + vec3(0, 0, 1)), hash(i + vec3(0, 1, 1))),
    vec4(hash(i + vec3(1, 0, 0)), hash(i + vec3(1, 1, 0)), hash(i + vec3(1, 0, 1)), hash(i + vec3(1, 1, 1))),
    f.x);
  vec2 y = mix(x.xz, x.yw, f.y);
  return mix(y.x, y.y, f.z);
}

float line(float x) {
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(vec3(i, 3.7, 1.3)), hash(vec3(i + 1.0, 3.7, 1.3)), f);
}

// 石の種類ごとの模様。色に掛ける値を返す。
// 1 つの岩に 1〜3 個のむらか、幅の広い帯だけにする。細かい点や粒は、離れると汚れに見える
vec3 stone(float cloud, float pixel) {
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
  if (vStone == 1) return vec3(1.0 + soft * 0.1);
  // 花崗岩: 大きくぼけた白っぽい濃淡
  if (vStone == 2)
    return mix(vec3(0.86, 0.86, 0.88), vec3(1.1, 1.08, 1.05), smoothstep(0.28, 0.66, cloud));
  // 玄武岩: むらのない暗い灰色
  if (vStone == 3) return vec3(1.0);
  if (vStone == 4) {
    // 凝灰岩: 幅の広い、ぼけた帯
    float layer = line(dot(p, vec3(-0.3, 0.85, 0.42)) * 3.4 + soft * 0.9);
    return mix(vec3(0.74, 0.8, 0.78), vec3(1.12, 1.09, 1.02), smoothstep(0.2, 0.8, layer));
  }
  // 粘板岩: 斜めに重なる層。1 枚ごとに明るさを変える
  float leaf = dot(p, vec3(0.42, 0.74, 0.52)) * 4.2 + soft * 0.3;
  float edge = clamp(pixel * 4.2, 0.08, 0.5);
  float sheet = mix(hash(vec3(floor(leaf) - 1.0, 5.1, 2.3)), hash(vec3(floor(leaf), 5.1, 2.3)), smoothstep(0.0, edge, fract(leaf)));
  return vec3(0.82 + sheet * 0.36);
}
#endif

// 坑道の内側の面から、岩のすき間へどれだけ引っ込んでいるか。
// vCell は升の真ん中（x、z）と、まわりの 9 升のうち道になっている所（1 升 1 ビット）
float occlusion() {
  int open = int(vCell.z + 0.5);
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
  float ao = mix(1.0, 0.07, smoothstep(0.15, 0.2, side));
  float ahead = uFace - vWorld.z;
  ao *= mix(1.0, 0.24, smoothstep(0.13, 0.2, ahead));
  ao *= mix(1.0, 0.55, smoothstep(0.3, 1.1, ahead));
  return ao;
}

vec3 lampLight(vec3 n) {
  vec3 sum = vec3(0.0);
  for (int j = 0; j < ${LAMPS_PER_ROCK}; j++) {
    int i = int(vLamps[j]);
    if (i < 0) break;
    vec3 to = uLampAt[i].xyz - vWorld;
    float d2 = dot(to, to);
    if (d2 > 90.0) continue;
    float k = uLampAt[i].w;
    float flick = 1.0 + 0.05 * sin(uTime * 7.0 + k * 9.0) * sin(uTime * 3.1 + k);
    float wrap = max(0.0, dot(n, to) / sqrt(d2) * 0.75 + 0.25);
    sum += uLampColor[i] * flick * wrap / (0.12 + d2);
  }
  // 白い灯りは 3 色とも明るく、すぐ横の壁が白く飛ぶ。白さの分だけ、強いところを抑える
  float white = min(sum.r, min(sum.g, sum.b));
  sum /= 1.0 + white * 3.4;
  // 色の付いた灯りも、すぐ横では岩の模様が飛ぶ。ある明るさから先だけを、色合いを変えずに抑える
  float peak = dot(sum, vec3(0.45, 0.75, 0.2));
  float over = max(0.0, peak - 0.45);
  return sum * (min(peak, 0.45) + over / (1.0 + over / 0.45)) / max(peak, 1e-4);
}

void main() {
  vec3 n = normalize(vNormalW);
  vec3 view = normalize(cameraPosition - vWorld);
  vec3 albedo = vTint * uTint;
  float ao = 1.0;
  #ifndef TOOL
    ao = occlusion();
  #endif

  #ifdef CRYSTAL
    n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  #elif defined(ROCK)
    // すき間の奥はほとんど黒いので、模様は省く。fwidth は if の外で取る
    float pixel = length(fwidth(vGrain));
    if (ao > 0.12) {
      // 岩ごとに場所をずらして、隣の岩とは別のむらにする
      albedo *= vTone * stone(wave(vGrain * 1.9 + vSeed * 61.0), pixel);
    }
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
  kind: 'ROCK' | 'CHUNK' | 'CRYSTAL' | 'TOOL',
  tint: THREE.ColorRepresentation = '#fff',
) =>
  new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    // かたまりは、岩と同じ石の模様で描く
    defines: kind === 'CHUNK' ? { ROCK: '', CHUNK: '' } : { [kind]: '' },
    uniforms: { ...shared, uTint: { value: new THREE.Color(tint) } },
  })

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
