import { fieldSampling, sunlight } from './lighting'
import { waterFlowLook, waterHeight } from './water-surface'

export const boulderVertex = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying float vRock;

void main() {
  vec4 world = instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(instanceMatrix) * normal);
  vRock = float(gl_InstanceID + 1);
  gl_Position = projectionMatrix * modelViewMatrix * world;
}
`

export const boulderFragment =
  fieldSampling +
  sunlight +
  waterHeight +
  waterFlowLook +
  /* glsl */ `
uniform float uHighlightedRock;
uniform vec2 uModelSize;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vRock;

void main() {
  vec3 normal = normalize(vNormal);
  float light = 0.61 + 0.43 * max(dot(normal, SUN), 0.0) + 0.18 * max(normal.y, 0.0);
  vec3 color = vec3(0.178, 0.161, 0.141) * light;
  if (vRock == uHighlightedRock) color *= 1.14;
  vec2 uv = vWorld.xz / uModelSize + 0.5;
  vec4 field = sampleGrid(uField, uv);
  float depth = clamp(waterSurfaceHeight(field, uv) - vWorld.y, 0.0, field.b);
  float submerged = shoreCoverage(surfaceWetness(uv)) * smoothstep(0.0, 0.14, depth);
  // 小さな岩も追えるよう、水の色を控えめに重ねて暗い輪郭を残す。
  color = mix(color, 0.68 * mix(color, waterTint(depth, uv), 0.25), submerged);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`
