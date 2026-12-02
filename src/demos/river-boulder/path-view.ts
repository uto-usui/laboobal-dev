import * as THREE from 'three'
import type { Boulder } from './boulders'
import { boulderTrack } from './history'
import { fieldSampling } from './shaders/lighting'
import { groundLook } from './shaders/water-surface'
import { CELL_SIZE } from './terrain'

type Point = Pick<Boulder, 'x' | 'z'>

const vertexShader =
  fieldSampling +
  groundLook +
  /* glsl */ `
uniform vec2 uModelSize;
uniform vec2 uViewport;
uniform float uHalfWidth;
attribute vec2 aBefore;
attribute vec2 aAfter;
varying float vEdge;

vec4 projectPoint(vec2 p) {
  vec2 uv = p / uModelSize + 0.5;
  return projectionMatrix * modelViewMatrix * vec4(p.x, groundHeight(sampleGrid(uField, uv), uv) + 0.6, p.y, 1.0);
}

vec2 screenPoint(vec4 clip) {
  return clip.xy / clip.w * uViewport * 0.5;
}

vec2 unit(vec2 v) {
  return v / max(length(v), 0.0001);
}

void main() {
  vec4 clip = projectPoint(position.xz);
  vec2 pixel = screenPoint(clip);
  vec2 incoming = unit(pixel - screenPoint(projectPoint(aBefore)));
  vec2 outgoing = unit(screenPoint(projectPoint(aAfter)) - pixel);
  vec2 tangent = incoming + outgoing;
  tangent = length(tangent) < 0.05 ? outgoing : unit(tangent);
  vec2 normal = vec2(-tangent.y, tangent.x);
  vec2 edge = unit(length(outgoing) > 0.01 ? outgoing : incoming);
  float join = max(0.5, dot(tangent, edge));
  vEdge = position.y;
  clip.xy += vEdge * normal * (2.0 * (uHalfWidth + 0.8) / uViewport) * clip.w / join;
  gl_Position = clip;
}
`

const fragmentShader = /* glsl */ `
uniform float uAlpha;
uniform float uHalfWidth;
varying float vEdge;
void main() {
  float d = abs(vEdge) * (uHalfWidth + 0.8);
  float fill = 1.0 - smoothstep(uHalfWidth - 0.35, uHalfWidth + 0.35, d);
  float outline = 1.0 - smoothstep(uHalfWidth + 0.28, uHalfWidth + 0.8, d);
  vec3 warmWhite = vec3(1.0, 0.965, 0.90);
  gl_FragColor = vec4(mix(vec3(0.065, 0.052, 0.042), warmWhite, fill),
    uAlpha * mix(outline * 0.53, 1.0, fill));
}
`

const onGrid = (points: Point[]) =>
  points.flatMap((point, i) => {
    if (i === 0) return [point]
    const before = points[i - 1]
    const steps = Math.ceil(
      Math.hypot(point.x - before.x, point.z - before.z) / CELL_SIZE,
    )
    return Array.from({ length: steps }, (_, step) => {
      const t = (step + 1) / steps
      return {
        x: THREE.MathUtils.lerp(before.x, point.x, t),
        z: THREE.MathUtils.lerp(before.z, point.z, t),
      }
    })
  })

const ribbon = (paths: Point[][]) => {
  const positions: number[] = []
  const before: number[] = []
  const after: number[] = []
  const indices: number[] = []
  const add = (points: Point[]) => {
    if (points.length < 2) return
    const start = positions.length / 3
    const last = points.length - 1
    points.forEach((point, i) => {
      const previous = points[Math.max(0, i - 1)]
      const next = points[Math.min(last, i + 1)]
      for (const side of [-1, 1]) {
        positions.push(point.x, side, point.z)
        before.push(previous.x, previous.z)
        after.push(next.x, next.z)
      }
      if (i === last) return
      const a = start + i * 2
      const b = start + ((i + 1) % points.length) * 2
      indices.push(a, a + 1, b, b, a + 1, b + 1)
    })
  }
  for (const path of paths) add(onGrid(path))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  )
  geometry.setAttribute('aBefore', new THREE.Float32BufferAttribute(before, 2))
  geometry.setAttribute('aAfter', new THREE.Float32BufferAttribute(after, 2))
  geometry.setIndex(indices)
  return geometry
}

export const createPathView = (
  scene: THREE.Scene,
  uniforms: THREE.ShaderMaterial['uniforms'],
  viewport: THREE.Vector2,
) => {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uField: uniforms.uField,
      uSlopeLook: uniforms.uSlopeLook,
      uModelSize: uniforms.uModelSize,
      uViewport: { value: viewport },
      uHalfWidth: { value: 0.5 },
      uAlpha: { value: 0.34 },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
  })
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.visible = false
  scene.add(mesh)
  let previous = ''
  return (rocks: Boulder[]) => {
    const paths = rocks.filter((rock) => rock.moved > 0)
    const stamp = paths
      .map((rock) => `${rock.id}:${rock.origin.time}:${rock.moved}`)
      .join(';')
    if (stamp === previous) return
    previous = stamp
    mesh.geometry.dispose()
    mesh.geometry = ribbon(paths.map(boulderTrack))
    mesh.visible = Boolean(mesh.geometry.index?.count)
  }
}
