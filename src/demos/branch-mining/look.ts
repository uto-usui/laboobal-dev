import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/** 描く範囲（前後あわせて 90 m ほど）に入りうるランプの数 */
export const MAX_LAMPS = 16
/** 岩 1 つを照らすランプの数。近い順に選ぶ */
export const LAMPS_PER_ROCK = 4

/** 全部の材質が同じ値を見る */
export const shared = {
  uHead: { value: new THREE.Vector3() },
  uHeadPower: { value: 1 },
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
// x が模様のずれ、y が石の種類、z が奥行きの番号（転がるかけらは -1）
attribute vec3 aSeed;
#ifdef USE_INSTANCING
  attribute vec3 aCell;
  attribute vec4 aLamps;
#else
  uniform vec4 uLamps;
#endif
varying vec3 vLocal;
varying vec3 vGrain;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
varying float vScale;
flat varying vec3 vCell;
flat varying vec4 vLamps;
flat varying int vStone;

void main() {
  vScale = 1.0;
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    vScale = length(instanceMatrix[0].xyz);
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
  // 模様の座標（m）。壁の岩は坑道の座標でそろえ、縞が隣の岩へ続くようにする。
  // 打たれてずれたときに模様が動かないよう、升の真ん中から測る
  vGrain = position * vScale + aSeed.x * 61.0;
  #ifdef USE_INSTANCING
    if (aSeed.z >= 0.0) {
      vec3 center = floor(instanceMatrix[3].xyz) + 0.5;
      vGrain = mat3(instanceMatrix) * position + vec3(center.xy, -aSeed.z) + aSeed.x * 0.12;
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
uniform vec4 uLampAt[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
uniform float uFace;
uniform float uTime;
varying vec3 vLocal;
varying vec3 vGrain;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
varying float vScale;
flat varying vec3 vCell;
flat varying vec4 vLamps;
flat varying int vStone;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

vec3 bump(vec3 n, float h, float amount) {
  vec3 dx = dFdx(vWorld);
  vec3 dy = dFdy(vWorld);
  vec3 r1 = cross(dy, n);
  vec3 r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 slope = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - amount * slope);
}

#ifdef ROCK
float line(float x) {
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(vec3(i, 3.7, 1.3)), hash(vec3(i + 1.0, 3.7, 1.3)), f);
}

// 細かい粒。升目に沿った並びが見えないよう、傾けてから取る。
// 1 画素より細かくなるとちらつくので、平均の 0.5 に寄せる
float grain(vec3 p, float size, float pixel) {
  float seen = 1.0 - smoothstep(0.25, 0.9, pixel * size);
  if (seen <= 0.0) return 0.5;
  vec3 q = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * p * size + size;
  return mix(0.5, noise(q), seen);
}

// 石の種類ごとの模様。xyz を色に掛け、w を凹凸に足す。
// 重いので、3 次元の乱数は 1 画素に 2 つまでにする。big と mid は岩の凹凸に使ったもの
vec4 stone(float big, float mid, float pixel) {
  vec3 p = vGrain;
  float cloud = mid - 0.5;
  if (vStone == 0) {
    // 砂岩: うねる薄い縞と、細かい砂粒
    float bed = dot(p, vec3(0.13, 0.96, 0.2)) + (big - 0.5) * 0.09;
    float broad = line(bed * 6.0) - 0.5;
    float thin = (line(bed * 34.0 + 50.0) - 0.5) * (1.0 - smoothstep(0.25, 0.9, pixel * 34.0));
    float sand = grain(p, 90.0, pixel) - 0.5;
    return vec4(mix(vec3(1.0, 0.93, 0.85), vec3(1.03, 1.03, 1.02), 0.5 + broad)
      * (1.0 + broad * 0.26 + thin * 0.18 + sand * 0.42), thin * 0.006);
  }
  if (vStone == 1) {
    // 安山岩: 緻密な灰色に、白っぽい結晶がまばらに入る
    float speck = grain(p, 52.0, pixel);
    float pale = smoothstep(0.74, 0.84, speck);
    float dark = smoothstep(0.24, 0.14, speck);
    return vec4(vec3(1.0 + cloud * 0.2) + pale * vec3(0.72, 0.7, 0.64) - dark * 0.35, pale * 0.004);
  }
  if (vStone == 2) {
    // 花崗岩: 白、灰、黒の粒
    vec3 c = mix(vec3(0.8, 0.8, 0.82), vec3(1.16, 1.14, 1.1), smoothstep(0.38, 0.6, grain(p, 64.0, pixel)));
    c = mix(c, vec3(0.3, 0.3, 0.31), smoothstep(0.66, 0.78, grain(p + 3.7, 78.0, pixel)));
    return vec4(c, 0.0);
  }
  if (vStone == 3) {
    // 玄武岩: 暗い地に、泡の抜けた細かい穴
    float hole = smoothstep(0.7, 0.84, grain(p, 58.0, pixel)) * smoothstep(0.3, 0.7, big);
    return vec4(vec3(1.0 + cloud * 0.2) * (1.0 - hole * 0.62), -hole * 0.01);
  }
  if (vStone == 4) {
    // 凝灰岩: 火山灰の中に、大きさのそろわない石のかけら
    float large = grain(p, 15.0, pixel);
    float small = grain(p + 1.3, 38.0, pixel);
    float dark = smoothstep(0.7, 0.8, large) + smoothstep(0.74, 0.84, small);
    float pale = smoothstep(0.28, 0.18, large) + smoothstep(0.24, 0.14, small);
    vec3 c = mix(vec3(0.98 + small * 0.04), vec3(0.66, 0.67, 0.64), min(1.0, dark) * 0.7);
    return vec4(mix(c, vec3(1.22, 1.19, 1.1), min(1.0, pale) * 0.6), (dark + pale) * 0.004);
  }
  // 粘板岩: 斜めに薄く割れた層
  float leaf = dot(p, vec3(0.5, 0.62, 0.6)) + (big - 0.5) * 0.05;
  float sheet = line(leaf * 13.0) - 0.5;
  float crack = smoothstep(0.34, 0.14, line(leaf * 58.0 + 50.0) + (mid - 0.4) * 0.5)
    * (1.0 - smoothstep(0.25, 0.9, pixel * 58.0));
  return vec4(vec3(1.0 + sheet * 0.4) * (1.0 - crack * 0.34), sheet * 0.03);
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
  float ao = mix(1.0, 0.07, smoothstep(0.0, 0.3, side));
  float ahead = uFace - vWorld.z;
  ao *= mix(1.0, 0.24, smoothstep(0.02, 0.26, ahead));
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
    float big = noise(vLocal * 2.6);
    float mid = noise(vLocal * 7.0 + 4.0);
    // すき間の奥はほとんど黒いので、重い模様は省く。fwidth は if の外で取る
    float pixel = length(fwidth(vGrain));
    vec4 look = vec4(1.0, 1.0, 1.0, 0.0);
    if (ao > 0.12) look = stone(big, mid, pixel);
    n = bump(n, big * 0.10 + mid * 0.055 + look.w, vScale);
    albedo *= 0.8 + 0.26 * big + 0.14 * mid;
    albedo *= max(look.xyz, 0.05);
  #endif

  vec3 to = uHead - vWorld;
  float d2 = dot(to, to);
  vec3 l = to / sqrt(d2);
  float head = max(0.0, dot(n, l) * 0.85 + 0.15) * uHeadPower * 9.0 / (4.0 + d2);
  // 頭のランプは正面だけを丸く照らす
  vec2 off = vWorld.xy - uHead.xy + vec2(0.2, 0.55);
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
  kind: 'ROCK' | 'CRYSTAL' | 'TOOL',
  tint: THREE.ColorRepresentation = '#fff',
) =>
  new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines: { [kind]: '' },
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

/** aSeed は岩ごとの模様のずれと石の種類と奥行きの番号、aCell はまわりの升、aLamps は照らすランプの番号 */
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
    new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3),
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

/** つるはし。柄の下の端が原点で、上へ伸び、刃は奥（-z）を向く */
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
      new THREE.CylinderGeometry(0.026, 0.034, 1, 10).translate(0, 0.5, 0),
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
