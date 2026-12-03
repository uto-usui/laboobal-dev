import * as THREE from 'three'
import { createFullscreenScene, FULLSCREEN_VERTEX } from '../../shared/gl'
import { FLOW_SAMPLE_WIDTH, FLOW_SAMPLE_LENGTH } from './boulders'
import { BASE_INFLOW } from './discharge'
import * as shader from './shaders/simulation'
import {
  channelWeight,
  CELL_SIZE,
  GRID_WIDTH,
  GRID_LENGTH,
  inletWeight,
  HALF_WIDTH,
  HALF_LENGTH,
  OUTLET_GRADE,
} from './terrain'

// 1 秒に進む水の計算上の時間は、増水時 12 秒、平水時 3 秒。
const WATER_STEP_SECONDS = 1 / 25
const CELL_AREA = CELL_SIZE ** 2

const makeTarget = (width = GRID_WIDTH, length = GRID_LENGTH) =>
  new THREE.WebGLRenderTarget(width, length, {
    type: THREE.FloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
  })

export const createRiverSimulation = (
  renderer: THREE.WebGLRenderer,
  seed: { field: Float32Array },
) => {
  const field = [makeTarget(), makeTarget()]
  const flux = [makeTarget(), makeTarget()]
  const motion = makeTarget()
  const flowTarget = makeTarget(FLOW_SAMPLE_WIDTH, FLOW_SAMPLE_LENGTH)
  const fieldSeed = new THREE.DataTexture(
    seed.field,
    GRID_WIDTH,
    GRID_LENGTH,
    THREE.RGBAFormat,
    THREE.FloatType,
  )
  fieldSeed.needsUpdate = true
  const reduction: THREE.WebGLRenderTarget[] = []
  let width = GRID_WIDTH
  let length = GRID_LENGTH
  while (width > 1 || length > 1) {
    width = Math.max(1, width / 2)
    length = Math.max(1, length / 2)
    reduction.push(makeTarget(width, length))
  }
  let current = 0
  let inletTotal = 0
  const inlet = new Float32Array(GRID_WIDTH * GRID_LENGTH * 2)
  for (let row = 0; row < GRID_LENGTH; row++) {
    const z = (row + 0.5) * CELL_SIZE - HALF_LENGTH
    for (let col = 0; col < GRID_WIDTH; col++) {
      const x = (col + 0.5) * CELL_SIZE - HALF_WIDTH
      const i = (row * GRID_WIDTH + col) * 2
      inlet[i] = inletWeight(x, row)
      inlet[i + 1] = channelWeight(x, z)
      inletTotal += inlet[i]
    }
  }
  const inletTexture = new THREE.DataTexture(
    inlet,
    GRID_WIDTH,
    GRID_LENGTH,
    THREE.RGFormat,
    THREE.FloatType,
  )
  inletTexture.needsUpdate = true

  const uniforms = {
    uField: { value: field[0].texture },
    uInitialField: { value: fieldSeed },
    uPreviousField: { value: field[0].texture },
    uFlux: { value: flux[0].texture },
    uMotion: { value: motion.texture },
    uCell: { value: CELL_SIZE },
    uSource: { value: fieldSeed as THREE.Texture },
    uStep: { value: WATER_STEP_SECONDS },
    uOutletDrop: { value: OUTLET_GRADE * CELL_SIZE },
    uInlet: { value: inletTexture },
    uDischarge: { value: BASE_INFLOW },
    uInletRate: { value: 0 },
  }
  const pass = (fragmentShader: string) =>
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader,
      glslVersion: THREE.GLSL3,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
  const passes = {
    flux: pass(shader.flux),
    water: pass(shader.water),
    velocity: pass(shader.velocity),
    copy: pass(shader.copy),
    measure: pass(shader.measure),
    reduce: pass(shader.reduce),
    sampleFlow: pass(shader.sampleFlow),
  }
  const { scene, camera } = createFullscreenScene(passes.flux)
  const quad = scene.children[0] as THREE.Mesh
  const draw = (target: THREE.WebGLRenderTarget, material: THREE.Material) => {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
  }

  const clearColor = new THREE.Color()
  const clear = (target: THREE.WebGLRenderTarget) => {
    renderer.getClearColor(clearColor)
    const alpha = renderer.getClearAlpha()
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.clear(true, false, false)
    renderer.setClearColor(clearColor, alpha)
  }
  const emptySample = () =>
    new Float32Array(FLOW_SAMPLE_WIDTH * FLOW_SAMPLE_LENGTH * 4)
  const emptyFlow = emptySample()
  const samples = Array.from({ length: 3 }, emptySample)
  let latest: Float32Array | undefined
  let pending: Float32Array | undefined
  let sampleVersion = 0
  let revision = 0

  const sample = (synchronous = false) => {
    if (renderer.getContext().isContextLost() || (!synchronous && pending))
      return
    const buffer = samples.find(
      (value) => value !== latest && value !== pending,
    )!
    const oldTarget = renderer.getRenderTarget()
    draw(flowTarget, passes.sampleFlow)
    renderer.setRenderTarget(oldTarget)
    const version = ++sampleVersion
    if (synchronous) {
      renderer.readRenderTargetPixels(
        flowTarget,
        0,
        0,
        FLOW_SAMPLE_WIDTH,
        FLOW_SAMPLE_LENGTH,
        buffer,
      )
      latest = buffer
      return
    }
    pending = buffer
    void renderer
      .readRenderTargetPixelsAsync(
        flowTarget,
        0,
        0,
        FLOW_SAMPLE_WIDTH,
        FLOW_SAMPLE_LENGTH,
        buffer,
      )
      .then((data) => {
        if (data && version === sampleVersion) latest = buffer
      })
      .catch(() => {
        // WebGL の復帰後に読み直す。
      })
      .finally(() => {
        pending = undefined
      })
  }

  const reset = () => {
    const oldTarget = renderer.getRenderTarget()
    current = 0
    uniforms.uSource.value = fieldSeed
    draw(field[0], passes.copy)
    clear(motion)
    clear(flux[0])
    revision++
    sampleVersion++
    latest = undefined
    uniforms.uField.value = field[0].texture
    renderer.setRenderTarget(oldTarget)
    uniforms.uFlux.value = flux[0].texture
  }

  const advance = (steps: number, discharge: number) => {
    const oldTarget = renderer.getRenderTarget()
    uniforms.uDischarge.value = discharge
    uniforms.uInletRate.value = discharge / (inletTotal * CELL_AREA)
    for (let i = 0; i < steps; i++) {
      const next = 1 - current
      const previous = field[current].texture
      draw(flux[next], passes.flux)
      uniforms.uFlux.value = flux[next].texture
      draw(field[next], passes.water)
      uniforms.uPreviousField.value = previous
      uniforms.uField.value = field[next].texture
      current = next
    }
    // 流速は水深の更新には使わない。描画と岩が読む最後の時点だけ求める。
    draw(motion, passes.velocity)
    renderer.setRenderTarget(oldTarget)
  }

  const measure = async () => {
    const water = new Float32Array(4)
    const oldTarget = renderer.getRenderTarget()
    draw(reduction[0], passes.measure)
    for (let i = 1; i < reduction.length; i++) {
      uniforms.uSource.value = reduction[i - 1].texture
      draw(reduction[i], passes.reduce)
    }
    renderer.setRenderTarget(oldTarget)
    await renderer.readRenderTargetPixelsAsync(
      reduction[reduction.length - 1],
      0,
      0,
      1,
      1,
      water,
    )
    return {
      waterVolumeM3: water[0] * CELL_AREA,
      maxDepthM: water[1],
      maxSpeedMps: water[2],
      hasNonFinite: water[3] > 0 || !water.every(Number.isFinite),
    }
  }
  const readField = async () => {
    const requestedRevision = revision
    const data = new Float32Array(GRID_WIDTH * GRID_LENGTH * 4)
    await renderer.readRenderTargetPixelsAsync(
      field[current],
      0,
      0,
      GRID_WIDTH,
      GRID_LENGTH,
      data,
    )
    return requestedRevision === revision ? data : undefined
  }

  return {
    reset,
    advance,
    measure,
    readField,
    uniforms,
    sample,
    get flow() {
      return latest ?? emptyFlow
    },
  }
}
