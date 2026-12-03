import { fieldSampling, sunlight, terrainLight } from './lighting'
import {
  groundLook,
  waterColor,
  waterFlowLook,
  waterHeight,
} from './water-surface'

const surfaceNoise = /* glsl */ `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y
  );
}
`

export const topVertex =
  fieldSampling +
  groundLook +
  /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;

void main() {
  vUv = uv;
  vec4 field = sampleGrid(uField, uv);
  vWorld = position;
  vWorld.y = groundHeight(field, uv);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vWorld, 1.0);
}
`

export const topFragment =
  fieldSampling +
  groundLook +
  surfaceNoise +
  terrainLight +
  waterFlowLook +
  /* glsl */ `
uniform sampler2D uMotion;
uniform int uView;
varying vec2 vUv;
varying vec3 vWorld;

void main() {
  vec4 field = sampleGrid(uField, vUv);
  vec4 slope = sampleGrid(uSlopeLook, vUv);
  vec4 ground = texture2D(uGroundLook, vUv);
  float height = field.r + field.g + slope.r;
  vec3 normal = normalize(vec3(-ground.r, 1.0, -ground.g));
  vec2 bluffGrain = vec2(noise(vWorld.xz * 0.63), noise(vWorld.zx * 0.46));
  float breakup = noise(vWorld.xz * 0.26) - 0.5;
  float outcrop = slope.g * smoothstep(0.87, 1.32,
    length(slope.ba) + 0.38 * breakup) * smoothstep(0.17, 0.28, 1.0 - normal.y);
  float shade = ground.a;
  float light = max(dot(normal, HILL_SUN), 0.0) * shade;
  vec3 bluffNormal = normalize(normal + vec3(bluffGrain.x - 0.5, 0.0, bluffGrain.y - 0.5) * 0.56);
  float bluffLight = max(dot(bluffNormal, HILL_SUN), 0.0) * shade;
  float skyLight = max(dot(bluffNormal, vec3(0.19, 0.76, 0.62)), 0.0);
  float plants = smoothstep(0.0, 1.0, ground.b);
  vec3 green = vec3(0.115, 0.195, 0.069);
  float foliage = noise(vWorld.xz * 0.055);
  green *= 0.865 + 0.12 * smoothstep(0.32, 0.39, foliage)
    + 0.13 * smoothstep(0.63, 0.7, foliage);
  float grain = (noise(vWorld.xz * 1.5) - 0.5) *
    (1.0 - smoothstep(0.4, 1.5, length(fwidth(vWorld.xz))));
  vec3 gravel = vec3(0.624, 0.565, 0.462) * (1.0 + 0.10 * grain);
  vec3 stone = vec3(0.405, 0.366, 0.312) * (1.0 + 0.28 * breakup + 0.22 * grain);
  vec3 color = mix(gravel, green, plants) * (0.54 + 0.67 * light);
  color = mix(color, stone * (0.27 + 0.21 * skyLight + 0.92 * bluffLight), outcrop);
  float valley = 1.0 - smoothstep(3.0, 14.0, height);
  color *= 1.0 - 0.10 * valley;
  if (uView == 0) {
    float wet = shoreCoverage(surfaceWetness(vUv));
    // 岸に乗った水だけ青緑に見えないよう、水の下では地面の色と明暗を控えめにする。
    if (wet > 0.0) {
      float bedLight = dot(color, vec3(0.2126, 0.7152, 0.0722));
      vec3 bed = mix(vec3(0.40), mix(color, vec3(bedLight), 0.75), 0.55);
      color = mix(color, mix(bed, waterTint(field.b, vUv), WATER_OPACITY), wet);
    }
  }
  if (uView == 1) color = mix(vec3(0.13, 0.15, 0.12), vec3(0.86, 0.80, 0.62), smoothstep(-3.0, 23.0, height));
  if (uView == 2) color = mix(vec3(0.78, 0.72, 0.64), vec3(0.015, 0.23, 0.34), smoothstep(0.0, 5.0, field.b));
  if (uView == 3) color = mix(vec3(0.78, 0.72, 0.64), vec3(0.018, 0.24, 0.22), smoothstep(0.0, 5.0, length(sampleGrid(uMotion, vUv).rg)));
  if (uView == 4) color = mix(vec3(0.70, 0.67, 0.62), vec3(0.30, 0.15, 0.06), smoothstep(0.0, 4.0, field.g));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`

export const surfaceFlowFragment =
  fieldSampling +
  surfaceNoise +
  waterColor +
  /* glsl */ `
uniform sampler2D uCover;
uniform sampler2D uMotion;
uniform sampler2D uSurfaceFlow;
uniform vec2 uModelSize;
uniform float uSurfaceStep;
uniform float uSurfaceTime;
varying vec2 vUv;

float streamCenter(float z) {
  return texture2D(uCover, vec2(0.5, z / uModelSize.y + 0.5)).g;
}

vec2 reachCoordinates(vec2 point, float z) {
  float start = streamCenter(z - 9.0);
  float end = streamCenter(z + 9.0);
  vec2 along = normalize(vec2(end - start, 18.0));
  vec2 across = vec2(along.y, -along.x);
  vec2 offset = point - vec2((start + end) * 0.5, z);
  return vec2(dot(offset, across) * 0.93 + z, dot(offset, along) * 0.15);
}

float streakSource(vec2 coordinates) {
  float cycle = uSurfaceTime / 2.4;
  float seed = floor(cycle) * 17.0;
  return mix(noise(coordinates + vec2(seed, 0.0)),
    noise(coordinates + vec2(seed + 17.0, 0.0)), smoothstep(0.0, 1.0, fract(cycle)));
}

void main() {
  // 向きが変わる場所では、前後の区間のまっすぐな筋を重ねてつなぐ。
  vec2 point = (vUv - 0.5) * uModelSize;
  float reach = point.y / 18.0;
  float z = floor(reach) * 18.0;
  float pattern = mix(streakSource(reachCoordinates(point, z)),
    streakSource(reachCoordinates(point, z + 18.0)),
    smoothstep(0.0, 1.0, fract(reach)));
  float depth = texture2D(uField, vUv).b;
  if (uSurfaceStep > 0.0 && depth > 0.018) {
    vec2 velocity = texture2D(uMotion, vUv).rg;
    vec2 previous = vUv - velocity * uSurfaceStep / uModelSize;
    if (all(greaterThanEqual(previous, vec2(0.0))) && all(lessThanEqual(previous, vec2(1.0)))) {
      // 同じ筋がその場に残らないよう、流れのあるところにだけ描き足す。
      float renewal = (1.0 - exp(-0.65 * uSurfaceStep)) * smoothstep(0.03, 0.3, length(velocity));
      pattern = mix(sampleGrid(uSurfaceFlow, previous).r, pattern, renewal);
    }
  }
  // 描画で使う岸の判定も、筋と同じ解像度で渡せる。
  gl_FragColor = vec4(pattern, wetness(depth), 0.0, 1.0);
}
`

export const sideVertex =
  fieldSampling +
  waterHeight +
  /* glsl */ `
uniform float uBaseY;
uniform bool uWaterCut;
varying vec3 vWorld;
varying float vLayer;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 field = sampleGrid(uField, uv);
  float ground = groundHeight(field, uv);
  float surface = waterSurfaceHeight(field, uv);
  vLayer = uWaterCut ? field.b : ground - field.g;
  vWorld = position;
  vWorld.y = uWaterCut
    ? mix(ground, surface, position.y)
    : mix(uBaseY, ground, position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vWorld, 1.0);
}
`

export const sideFragment =
  sunlight +
  surfaceNoise +
  waterColor +
  /* glsl */ `
uniform vec2 uModelSize;
uniform bool uWaterCut;
varying vec3 vWorld;
varying float vLayer;
varying vec2 vUv;

void main() {
  if (uWaterCut) {
    gl_FragColor = vec4(waterBase(vLayer), WATER_OPACITY * shoreCoverage(wetness(vLayer)));
    #include <colorspace_fragment>
    return;
  }
  float w = dot(vUv, uModelSize);
  float y = vWorld.y;
  vec3 face = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float grade = y + 0.042 * w + noise(vec2(w * 0.08, y * 0.21)) * 0.42;
  float bands = 0.5 + 0.5 * sin(grade * 0.76);
  vec3 stone = mix(vec3(0.35, 0.34, 0.315), vec3(0.374, 0.363, 0.332), bands);
  vec3 soil = vec3(0.50, 0.43, 0.33);
  vec3 color = mix(stone, soil, smoothstep(-0.14, 0.14, y - vLayer));
  color *= 0.78 + 0.25 * max(dot(face, SUN), 0.0);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`
