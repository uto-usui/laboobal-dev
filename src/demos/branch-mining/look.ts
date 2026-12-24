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
attribute float aSeed;
#ifdef USE_INSTANCING
  attribute vec3 aCell;
  attribute vec4 aLamps;
#else
  uniform vec4 uLamps;
#endif
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
varying float vScale;
flat varying vec3 vCell;
flat varying vec4 vLamps;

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
  vLocal = position + aSeed * 61.0;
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
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
varying float vScale;
flat varying vec3 vCell;
flat varying vec4 vLamps;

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
  return sum / (1.0 + white * 1.6);
}

void main() {
  vec3 n = normalize(vNormalW);
  vec3 view = normalize(cameraPosition - vWorld);
  vec3 albedo = vTint * uTint;
  vec3 glow = vec3(0.0);

  #ifdef CRYSTAL
    n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  #elif defined(ROCK)
    float big = noise(vLocal * 2.6);
    float mid = noise(vLocal * 7.0 + 4.0);
    float fine = noise(vLocal * 23.0);
    n = bump(n, big * 0.10 + mid * 0.055 + fine * 0.007, vScale);
    albedo *= 0.72 + 0.36 * big + 0.2 * mid;
    albedo *= 0.93 + 0.14 * fine;
  #endif

  vec3 to = uHead - vWorld;
  float d2 = dot(to, to);
  vec3 l = to / sqrt(d2);
  float head = max(0.0, dot(n, l) * 0.85 + 0.15) * uHeadPower * 9.0 / (4.0 + d2);
  // 頭のランプは正面だけを丸く照らす
  vec2 off = vWorld.xy - uHead.xy + vec2(0.2, 0.55);
  head *= mix(1.0, 0.1, smoothstep(0.3, 1.75, length(off)));
  vec3 light = vec3(1.0, 0.68, 0.38) * head;
  // ランプの届かない所は、暗い青に沈める
  light += vec3(0.04, 0.065, 0.15) * (0.65 + 0.35 * n.y);

  float ao = 1.0;
  #ifndef TOOL
    ao = occlusion();
  #endif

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

/** aSeed は岩ごとの模様のずれ、aCell はまわりの升、aLamps は照らすランプの番号 */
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
    new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1),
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
  const blade = new THREE.Mesh(seeded(head), material('TOOL', '#56617a'))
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
