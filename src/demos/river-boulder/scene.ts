import * as THREE from 'three'
import type { Boulder } from './boulders'
import { createBoardFraming } from './camera'
import type { createRiverSimulation } from './gpu'
import { createGroundLook } from './ground-look'
import { createTerrainPicker, pickGround } from './picking'
import { createPathView } from './path-view'
import { createRockView } from './rock-view'
import {
  sideFragment,
  sideVertex,
  topFragment,
  topVertex,
} from './shaders/surface'
import { createSurfaceFlow } from './surface-flow'
import {
  BASE_Y,
  CELL_SIZE,
  GRID_WIDTH,
  GRID_LENGTH,
  gridSample,
  MODEL_WIDTH,
  MODEL_LENGTH,
  type createTerrain,
} from './terrain'

// 長くなった板も、描画は 1 m 間隔で川底と断面の縁をそろえる。
const MESH_STRIDE = 2

const walls = () => {
  const points: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]
  for (let side = 0; side < corners.length; side++) {
    const [startX, startZ] = corners[side]
    const [endX, endZ] = corners[(side + 1) % corners.length]
    const segments = (startX === endX ? GRID_LENGTH : GRID_WIDTH) / MESH_STRIDE
    for (let col = 0; col <= segments; col++) {
      const t = col / segments
      const x = THREE.MathUtils.lerp(startX, endX, t)
      const z = THREE.MathUtils.lerp(startZ, endZ, t)
      const i = points.length / 3
      points.push((x - 0.5) * MODEL_WIDTH, 0, (z - 0.5) * MODEL_LENGTH)
      points.push((x - 0.5) * MODEL_WIDTH, 1, (z - 0.5) * MODEL_LENGTH)
      uvs.push(x, z, x, z)
      if (col > 0) indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

const groundShadow = () => {
  const half = new THREE.Vector2(MODEL_WIDTH / 2, MODEL_LENGTH / 2)
  const size = half
    .clone()
    .multiplyScalar(2)
    .addScalar(MODEL_WIDTH * 0.7)
  const material = new THREE.ShaderMaterial({
    uniforms: { uSize: { value: size }, uHalf: { value: half } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec2 uSize;
      uniform vec2 uHalf;
      float box(vec2 point) {
        vec2 q = abs(point) - uHalf;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      }
      void main() {
        vec2 p = (vUv - 0.5) * uSize;
        float soft = exp(-max(0.0, box(p - vec2(10.0, -8.0))) * 0.063);
        float contact = exp(-max(0.0, box(p)) * 0.28);
        float opacity = (0.19 * soft + 0.25 * contact) *
          (1.0 - smoothstep(0.44, 0.5, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5))));
        gl_FragColor = vec4(0.20, 0.17, 0.13, opacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.y), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = BASE_Y - 0.08
  mesh.renderOrder = -1
  return mesh
}

export const createRiverScene = (
  renderer: THREE.WebGLRenderer,
  simulation: ReturnType<typeof createRiverSimulation>,
  terrain: ReturnType<typeof createTerrain>,
  rocks: Boulder[],
) => {
  const { height, maxGround } = terrain
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 5000)
  const slopeLook = new THREE.DataTexture(
    terrain.slopeLook,
    GRID_WIDTH,
    GRID_LENGTH,
    THREE.RGBAFormat,
    THREE.FloatType,
  )
  slopeLook.needsUpdate = true
  const cover = new THREE.DataTexture(
    terrain.cover,
    GRID_WIDTH,
    GRID_LENGTH,
    THREE.RGFormat,
    THREE.FloatType,
  )
  cover.needsUpdate = true
  const uniforms = {
    uField: simulation.uniforms.uField,
    uMotion: simulation.uniforms.uMotion,
    uCover: { value: cover },
    uGroundLook: { value: createGroundLook(terrain) },
    uSlopeLook: { value: slopeLook },
    uHighlightedRock: { value: 0 },
    uModelSize: { value: new THREE.Vector2(MODEL_WIDTH, MODEL_LENGTH) },
    uBaseY: { value: BASE_Y },
    uView: { value: 0 },
  }
  const surfaceFlow = createSurfaceFlow(renderer, uniforms)
  const wetUniforms = { ...uniforms, uSurfaceFlow: surfaceFlow.uSurfaceFlow }

  const surface = new THREE.PlaneGeometry(
    MODEL_WIDTH,
    MODEL_LENGTH,
    GRID_WIDTH / MESH_STRIDE,
    GRID_LENGTH / MESH_STRIDE,
  )
  surface.rotateX(-Math.PI / 2)
  const uvs = surface.getAttribute('uv')
  for (let i = 0; i < uvs.count; i++) uvs.setY(i, 1 - uvs.getY(i))
  const top = new THREE.Mesh(
    surface,
    new THREE.ShaderMaterial({
      uniforms: wetUniforms,
      vertexShader: topVertex,
      fragmentShader: topFragment,
    }),
  )
  const wallGeometry = walls()
  const rock = new THREE.Mesh(
    wallGeometry,
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uWaterCut: { value: false } },
      vertexShader: sideVertex,
      fragmentShader: sideFragment,
    }),
  )
  const waterCut = new THREE.Mesh(
    wallGeometry,
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uWaterCut: { value: true } },
      vertexShader: sideVertex,
      fragmentShader: sideFragment,
      transparent: true,
      depthWrite: false,
    }),
  )
  // 頂点を GPU で持ち上げるため、CPU 側の平らな境界では判定できない。
  top.frustumCulled = rock.frustumCulled = waterCut.frustumCulled = false
  waterCut.renderOrder = 2
  scene.add(top, rock, waterCut, groundShadow())

  const slopeOffset = (x: number, z: number) =>
    gridSample(terrain.slopeLook, GRID_WIDTH, GRID_LENGTH, x, z, 0, 4)
  const rockView = createRockView(scene, wetUniforms, rocks, slopeOffset)
  const viewport = new THREE.Vector2(1, 1)
  const drawPaths = createPathView(scene, uniforms, viewport)
  const framing = createBoardFraming(camera, terrain)
  const resize = (
    width: number,
    height: number,
    panelRight: number,
    panelTop: number,
  ) => {
    if (viewport.x !== width || viewport.y !== height) {
      viewport.set(width, height)
      renderer.setSize(width, height, false)
    }
    framing.resize(width, height, panelRight, panelTop)
  }
  const background = new THREE.Color('#e8e5df')

  const draw = (
    view: number,
    x: number,
    y: number,
    hover?: { x: number; y: number },
  ) => {
    framing.place(x, y)
    camera.updateMatrixWorld()
    uniforms.uView.value = view
    waterCut.visible = view === 0
    rockView.draw(view === 0)
    scene.updateMatrixWorld()
    const hovered = hover && pickRock(rayAt(hover.x, hover.y))
    uniforms.uHighlightedRock.value = hovered ? hovered.id + 1 : 0
    renderer.setClearColor(background)
    renderer.clear()
    renderer.render(scene, camera)
    return hovered
  }

  const raycaster = new THREE.Raycaster()
  const rayAt = (x: number, y: number) => {
    camera.updateMatrixWorld()
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera)
    return raycaster.ray.clone()
  }

  const ground = (x: number, z: number) =>
    gridSample(height, GRID_WIDTH, GRID_LENGTH, x, z, 0, 1) + slopeOffset(x, z)
  const pickRock = (ray: THREE.Ray) => {
    const hit = rockView.pick(ray)
    if (hit && !pickGround(ray, ground, maxGround, hit.distance - 0.06))
      return hit.rock
  }
  return {
    resize,
    draw,
    advanceSurface: surfaceFlow.advance,
    drawPaths,
    rayAt,
    pickRock,
    pickTerrain: createTerrainPicker(surface, ground, MESH_STRIDE * CELL_SIZE),
    reset: () => surfaceFlow.advance(0),
  }
}
