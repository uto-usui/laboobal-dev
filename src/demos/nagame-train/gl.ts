import { EventActors, partCapacity } from './event-actors'
import { geometry } from './geometry'
import { wrap } from './palette'
import * as shaders from './shaders'
import { face, MAX_CARS, trains } from './trains'
import type { View } from './view'
import {
  COLUMNS,
  HEIGHT_ROWS,
  instanceCapacities,
  INSTANCE_STRIDE,
  LINE_CAPACITY,
  LINE_STRIDE,
  RING,
  rows,
  SECTION,
  SectionGenerator,
  shape,
  TERRAIN_STRIDE,
  TERRAIN_VERTICES,
} from './world'
import type { Route } from './world'

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(error ?? 'シェーダーを作れませんでした')
  }
  return shader
}

const uniformNames = [
  'uView',
  'uScreen',
  'uFrame',
  'uColor[0]',
  'uSun',
  'uDaylight',
  'uClock',
  'uTownEvening',
  'uHills[0]',
  'uPaint[0]',
  'uRidge',
  'uWind',
  'uWeather',
  'uStorm',
  'uRainOrigin',
  'uRainLampHeight',
  'uClimate',
  'uCloud[0]',
  'uGusts[0]',
  'uWave',
  'uSea',
  'uSections[0]',
  'uHeights',
  'uGrid',
  'uShadow',
  'uCapacity',
  'uPass',
  'uEye',
  'uMiddle',
  'uFarShadows',
  'uReflections',
  'uGroundShadows',
  'uBore',
  'uTrainLights[0]',
  'uTrainRays[0]',
  'uLightBore',
  'uTrainFace',
  'uTrainDesign',
  'uTrainPaint[0]',
  'uTrainFloor',
  'uTrainVisibility',
  'uLegacyTrain',
  'uPolePhase',
  'uEventRoads[0]',
  'uEventPools[0]',
] as const

class Program {
  readonly id: WebGLProgram
  readonly u: Record<(typeof uniformNames)[number], WebGLUniformLocation | null>

  constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    const vs = compile(gl, gl.VERTEX_SHADER, vertex)
    const fs = compile(gl, gl.FRAGMENT_SHADER, fragment)
    const id = gl.createProgram()!
    gl.attachShader(id, vs)
    gl.attachShader(id, fs)
    gl.linkProgram(id)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(id)
      gl.deleteProgram(id)
      throw new Error(error ?? 'プログラムを連結できませんでした')
    }
    this.id = id
    this.u = Object.fromEntries(
      uniformNames.map((name) => [name, gl.getUniformLocation(id, name)]),
    ) as typeof this.u
  }
}

class Instances {
  readonly vao: WebGLVertexArrayObject
  readonly buffer: WebGLBuffer
  readonly vertices: number
  readonly length: number

  constructor(
    readonly gl: WebGL2RenderingContext,
    vertices: Float32Array | undefined,
    readonly count: number,
    readonly slots: number,
    readonly stride = INSTANCE_STRIDE,
    sharedBuffer?: WebGLBuffer,
  ) {
    this.vao = gl.createVertexArray()!
    this.buffer = sharedBuffer ?? gl.createBuffer()!
    this.vertices = vertices ? vertices.length / 6 : 6
    this.length = count * slots
    gl.bindVertexArray(this.vao)
    if (vertices) {
      const mesh = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh)
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
      gl.enableVertexAttribArray(0)
      gl.enableVertexAttribArray(1)
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0)
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    if (!sharedBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, this.length * stride * 4, gl.DYNAMIC_DRAW)
    for (let location = 2; location <= 5; location++) {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(
        location,
        location === 5 ? stride - 9 : 3,
        gl.FLOAT,
        false,
        stride * 4,
        (location - 2) * 12,
      )
      gl.vertexAttribDivisor(location, 1)
    }
  }

  update(slot: number, values: Float32Array) {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      slot * this.count * this.stride * 4,
      values,
    )
  }

  draw(program: Program, vertices = this.vertices, count = this.length) {
    const gl = this.gl
    gl.uniform1i(program.u.uCapacity, this.slots === 1 ? 0 : this.count)
    gl.bindVertexArray(this.vao)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, vertices, count)
  }
}

const MASK_WIDTH = 1024
const MASK_HEIGHT = 1024
const HALF_RING = RING / 2
const BUILD_MS = 1.5
const BUILD_MARGIN_MS = 0.25
const EMPTY = Infinity

export class Renderer {
  readonly screen = new Float32Array(4)
  readonly sky = new Float32Array(21)
  readonly sun = new Float32Array(5)
  readonly hills = new Float32Array(9)
  readonly paint = new Float32Array(15)
  readonly ridges = new Float32Array(4)
  readonly wind = new Float32Array(4)
  readonly air = [this.sky, this.hills]
  readonly weather = new Float32Array(7)
  // 雨、雨雲、虹の濃さと、雨粒の時刻。
  readonly storm = new Float32Array(4)
  readonly weatherSeed: number
  cloudPhase = 0
  raindrops = 0
  // 緑の色相、山の映り込み、雲の影。
  readonly climate = new Float32Array(3)
  readonly cloud = new Float32Array(12)
  readonly wave = new Float32Array(4)
  seaTime = 0
  seaCloudPhase = 0
  seaCloudShade = 0
  readonly gusts = new Float32Array(12)
  phase = 0
  townEvening = 0
  reflection = false
  reflections = true
  farShadows = true
  readonly bore = new Float32Array(2)
  private groundShadows = false

  trainStyle = 0
  trainCount = 0
  trainVisibility = 1
  legacyTrain = 0
  readonly trainFloor = new Float32Array(3)
  polePhase = 0
  readonly train = new Float32Array(MAX_CARS * INSTANCE_STRIDE)
  readonly trainDetails = new Float32Array(MAX_CARS * 3 * INSTANCE_STRIDE)
  readonly roofGear = new Float32Array(MAX_CARS * INSTANCE_STRIDE)
  readonly pantographs = new Float32Array(MAX_CARS * INSTANCE_STRIDE)
  readonly wheels = new Float32Array(MAX_CARS * 4 * INSTANCE_STRIDE)
  readonly trainLights = new Float32Array(MAX_CARS * 4)
  readonly trainRays = new Float32Array(MAX_CARS * 4)
  readonly events: EventActors
  readonly eventRoads = new Float32Array(16)

  private readonly skyProgram: Program
  private readonly rainProgram: Program
  private readonly terrainProgram: Program
  private readonly objectProgram: Program
  private readonly lineProgram: Program
  private readonly chunks: Instances[]
  private readonly lines: Instances
  private readonly trainBatch: Instances
  private readonly trainShadowBatch: Instances
  private readonly trainEndsBatch: Instances
  private readonly trainEndsShadowBatch: Instances
  private readonly ventBatch: Instances
  private readonly coolerBatch: Instances
  private readonly pantographBatch: Instances
  private readonly trainDetailBatch: Instances
  private readonly wheelBatch: Instances
  private readonly eventBatches: Instances[]

  private readonly terrainVao: WebGLVertexArrayObject
  private readonly terrainBuffer: WebGLBuffer
  private readonly terrainIndexCount: number
  private readonly skyVao: WebGLVertexArrayObject
  private readonly shadowMap: WebGLTexture
  private readonly shadowTarget: WebGLFramebuffer
  private readonly heightMap: WebGLTexture
  private readonly indices = new Float64Array(RING).fill(EMPTY)
  private readonly water = new Uint8Array(RING)
  private readonly origins = new Float32Array(RING)
  private readonly generator: SectionGenerator
  private portrait = false
  private pending = EMPTY
  private builtColumns = 0

  constructor(
    readonly gl: WebGL2RenderingContext,
    route: Route,
  ) {
    this.generator = new SectionGenerator(route)
    this.weatherSeed = ((route.seed >>> 0) % 997) / 997
    this.skyProgram = new Program(gl, shaders.skyVertex, shaders.skyFragment)
    this.rainProgram = new Program(gl, shaders.rainVertex, shaders.rainFragment)
    this.terrainProgram = new Program(
      gl,
      shaders.terrainVertex,
      shaders.terrainFragment,
    )
    this.objectProgram = new Program(
      gl,
      shaders.objectVertex,
      shaders.objectFragment,
    )
    this.lineProgram = new Program(gl, shaders.lineVertex, shaders.lineFragment)

    const meshes = [
      geometry.box,
      geometry.round,
      geometry.pointed,
      geometry.roof,
      geometry.hip,
      geometry.field,
      geometry.glow,
      geometry.canopy,
    ]
    this.chunks = meshes.map(
      (mesh, i) => new Instances(gl, mesh, instanceCapacities[i], RING),
    )
    this.lines = new Instances(gl, undefined, LINE_CAPACITY, RING, LINE_STRIDE)
    this.trainBatch = new Instances(gl, geometry.train, MAX_CARS, 1)
    const trainMesh = (mesh: Float32Array) =>
      new Instances(
        gl,
        mesh,
        MAX_CARS,
        1,
        INSTANCE_STRIDE,
        this.trainBatch.buffer,
      )
    this.trainShadowBatch = trainMesh(geometry.trainShadow)
    this.trainEndsBatch = trainMesh(geometry.trainEnds)
    this.trainEndsShadowBatch = trainMesh(geometry.trainEndsShadow)
    this.trainDetailBatch = new Instances(gl, geometry.box, MAX_CARS * 3, 1)
    this.ventBatch = new Instances(gl, geometry.vents, MAX_CARS, 1)
    this.coolerBatch = new Instances(
      gl,
      geometry.coolers,
      MAX_CARS,
      1,
      INSTANCE_STRIDE,
      this.ventBatch.buffer,
    )
    this.pantographBatch = new Instances(gl, geometry.pantograph, MAX_CARS, 1)
    this.wheelBatch = new Instances(gl, geometry.wheel, MAX_CARS * 4, 1)
    this.events = new EventActors(route)
    this.eventBatches = [
      geometry.box,
      geometry.wheel,
      geometry.round,
      geometry.capsule,
      geometry.hull,
      geometry.bird,
      geometry.glow,
      geometry.pointed,
      geometry.balloon,
      geometry.train,
    ].map((mesh, i) => new Instances(gl, mesh, partCapacity[i], 1))
    this.skyVao = gl.createVertexArray()!

    this.terrainVao = gl.createVertexArray()!
    this.terrainBuffer = gl.createBuffer()!
    gl.bindVertexArray(this.terrainVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainBuffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      RING * TERRAIN_VERTICES * TERRAIN_STRIDE * 4,
      gl.DYNAMIC_DRAW,
    )
    gl.enableVertexAttribArray(0)
    gl.enableVertexAttribArray(1)
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, TERRAIN_STRIDE * 4, 0)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, TERRAIN_STRIDE * 4, 12)
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, TERRAIN_STRIDE * 4, 28)

    const elements = new Uint16Array(
      RING * (COLUMNS - 1) * (rows.length - 1) * 6,
    )
    let k = 0
    for (let slot = 0; slot < RING; slot++) {
      for (let col = 0; col < COLUMNS - 1; col++) {
        for (let row = 0; row < rows.length - 1; row++) {
          const a = slot * TERRAIN_VERTICES + col * rows.length + row
          const b = a + rows.length
          elements[k++] = a
          elements[k++] = a + 1
          elements[k++] = b
          elements[k++] = b
          elements[k++] = a + 1
          elements[k++] = b + 1
        }
      }
    }
    this.terrainIndexCount = elements.length
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, elements, gl.STATIC_DRAW)

    this.shadowMap = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      MASK_WIDTH,
      MASK_HEIGHT,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.shadowTarget = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.shadowMap,
      0,
    )
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error('影を重ねる領域を作れませんでした')
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    this.heightMap = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.heightMap)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RG32F,
      RING * COLUMNS,
      HEIGHT_ROWS,
      0,
      gl.RG,
      gl.FLOAT,
      null,
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.clearDepth(1)
    gl.depthFunc(gl.LEQUAL)
  }

  private upload(index: number) {
    const gl = this.gl
    const slot = wrap(index, RING)
    const data = this.generator.data
    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainBuffer)
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      slot * data.terrain.byteLength,
      data.terrain,
    )
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.heightMap)
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      slot * COLUMNS,
      0,
      COLUMNS,
      HEIGHT_ROWS,
      gl.RG,
      gl.FLOAT,
      data.heights,
    )
    for (let i = 0; i < this.chunks.length; i++)
      this.chunks[i].update(slot, data.objects[i])
    this.lines.update(slot, data.lines)
    this.water[slot] = Number(data.water)
    this.indices[slot] = index
  }

  prepare(center: number, now: boolean, portrait: boolean) {
    if (this.portrait !== portrait) {
      this.portrait = portrait
      this.indices.fill(EMPTY)
      now = true
    }
    const index = Math.floor(center / SECTION)
    if (now) {
      this.pending = EMPTY
      for (let i = index - HALF_RING; i < index + HALF_RING; i++) {
        if (this.indices[wrap(i, RING)] === i) continue
        this.generator.fill(i, portrait)
        this.upload(i)
      }
      return
    }

    const deadline = performance.now() + BUILD_MS
    if (this.pending < index - HALF_RING || this.pending >= index + HALF_RING) {
      this.pending = EMPTY
      // 画面外の輪を進行方向から埋める。手で送った後も同じ優先順になる。
      for (let step = 0; step < HALF_RING && this.pending === EMPTY; step++) {
        const ahead = index + step
        const behind = index - step - 1
        if (this.indices[wrap(ahead, RING)] !== ahead) this.pending = ahead
        else if (this.indices[wrap(behind, RING)] !== behind)
          this.pending = behind
      }
      if (this.pending === EMPTY) return
      this.builtColumns = 0
      this.generator.data.water = false
    }
    // 途中の区間は作業用の配列に置き、完成してからまとめて送る。
    for (; this.builtColumns < COLUMNS; this.builtColumns++) {
      if (performance.now() + BUILD_MARGIN_MS >= deadline) return
      this.generator.terrain(
        this.pending * SECTION,
        this.builtColumns,
        this.builtColumns + 1,
      )
    }
    if (this.builtColumns === COLUMNS) {
      if (performance.now() + BUILD_MARGIN_MS >= deadline) return
      this.generator.populate(this.pending, portrait)
      this.builtColumns++
    }
    if (performance.now() + BUILD_MARGIN_MS >= deadline) return
    this.upload(this.pending)
    this.pending = EMPTY
  }

  private uniforms(program: Program, view: View, pass: number) {
    const gl = this.gl
    const u = program.u
    gl.useProgram(program.id)
    gl.uniformMatrix4fv(u.uView, false, view.matrix)
    gl.uniform4fv(u.uScreen, this.screen)
    gl.uniform4fv(u.uFrame, view.frame)
    gl.uniform3fv(u['uColor[0]'], this.sky)
    gl.uniform4f(u.uSun, this.sun[0], this.sun[1], this.sun[2], this.sun[3])
    gl.uniform1f(u.uDaylight, this.sun[4])
    gl.uniform1f(u.uClock, this.phase)
    gl.uniform1f(u.uTownEvening, this.townEvening)
    gl.uniform3fv(u['uHills[0]'], this.hills)
    gl.uniform3fv(u['uPaint[0]'], this.paint)
    gl.uniform4fv(u.uRidge, this.ridges)
    gl.uniform4fv(u['uEventRoads[0]'], this.eventRoads)
    gl.uniform4fv(u['uEventPools[0]'], this.events.pools)
    gl.uniform4fv(u.uWind, this.wind)
    gl.uniform4f(
      u.uWeather,
      this.weather[0],
      this.weather[1],
      this.weatherSeed,
      this.cloudPhase,
    )
    gl.uniform4fv(u.uStorm, this.storm)
    if (this.storm[0] > 0) gl.uniform1f(u.uRainOrigin, wrap(view.x, 4096))
    gl.uniform3fv(u.uClimate, this.climate)
    gl.uniform4fv(u['uCloud[0]'], this.cloud)
    gl.uniform4fv(u['uGusts[0]'], this.gusts)
    gl.uniform4fv(u.uWave, this.wave)
    gl.uniform1fv(u['uSections[0]'], this.origins)
    const index = Math.floor(view.x / SECTION)
    gl.uniform2f(u.uGrid, index * SECTION - view.x, wrap(index, RING))
    gl.uniform1i(u.uShadow, 0)
    gl.uniform1i(u.uHeights, 1)
    gl.uniform1i(u.uPass, pass)
    gl.uniform3fv(u.uEye, view.eye)
    gl.uniform1f(u.uMiddle, view.middle)
    gl.uniform1f(u.uFarShadows, Number(!this.farShadows))
    gl.uniform1f(u.uReflections, Number(this.reflections))
    gl.uniform1f(u.uGroundShadows, Number(this.groundShadows))
    gl.uniform4fv(u['uTrainLights[0]'], this.trainLights)
    gl.uniform4fv(u['uTrainRays[0]'], this.trainRays)
    gl.uniform2fv(u.uLightBore, this.bore)
    gl.uniform1f(
      u.uTrainVisibility,
      program === this.objectProgram && pass === 3 ? 1 : this.trainVisibility,
    )
    const train = trains[this.trainStyle]
    gl.uniform1i(u.uTrainFace, train.face)
    gl.uniform4fv(u.uTrainDesign, train.design)
    gl.uniform3fv(u['uTrainPaint[0]'], train.paint)
    gl.uniform3fv(u.uTrainFloor, this.trainFloor)
    gl.uniform1f(u.uLegacyTrain, this.legacyTrain)
    gl.uniform1f(u.uPolePhase, this.polePhase)
  }

  private drawTrain(pass: number) {
    const count = this.trainCount
    if (count === 0) return
    const gl = this.gl
    const program = this.objectProgram
    gl.uniform2fv(program.u.uBore, this.bore)
    gl.uniform1f(program.u.uTrainVisibility, this.trainVisibility)
    const train = trains[this.trainStyle]
    const ends = train.face === face.round || train.face === face.wedge
    const ground = pass === 1 && this.groundShadows
    const body = ends
      ? ground
        ? this.trainEndsShadowBatch
        : this.trainEndsBatch
      : ground
        ? this.trainShadowBatch
        : this.trainBatch
    body.draw(program, pass === 3 ? 6 : body.vertices, count)
    if (pass === 0 || pass === 5) {
      this.trainDetailBatch.draw(
        program,
        this.trainDetailBatch.vertices,
        count * 3,
      )
      this.wheelBatch.draw(program, this.wheelBatch.vertices, count * 4)
    }
    if (pass !== 3) {
      if (train.roofGear === 'vents')
        this.ventBatch.draw(program, this.ventBatch.vertices, count)
      if (train.roofGear === 'coolers')
        this.coolerBatch.draw(program, this.coolerBatch.vertices, count)
      if (train.pantographs !== 0 && this.legacyTrain < 1)
        this.pantographBatch.draw(program, this.pantographBatch.vertices, count)
    }
    gl.uniform2f(program.u.uBore, 0, 0)
    gl.uniform1f(program.u.uTrainVisibility, 1)
  }

  private markWater() {
    const gl = this.gl
    gl.enable(gl.STENCIL_TEST)
    gl.stencilMask(0xff)
    gl.clear(gl.STENCIL_BUFFER_BIT)
    gl.stencilFunc(gl.ALWAYS, 1, 0xff)
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
  }

  private drawSeaReflection(view: View) {
    const gl = this.gl
    this.markWater()
    // 地形に含まれる海のうち、実際に見えている水面だけを印す。
    gl.depthMask(false)
    gl.colorMask(false, false, false, false)
    gl.uniform1i(this.terrainProgram.u.uPass, 6)
    gl.drawElements(gl.TRIANGLES, this.terrainIndexCount, gl.UNSIGNED_SHORT, 0)
    gl.colorMask(true, true, true, true)

    gl.stencilFunc(gl.EQUAL, 1, 0xff)
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA)
    this.uniforms(this.skyProgram, view, 6)
    gl.bindVertexArray(this.skyVao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.BLEND)
    gl.disable(gl.STENCIL_TEST)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.bindVertexArray(this.terrainVao)
  }

  private drawWater(view: View) {
    const gl = this.gl
    if (this.reflection) this.markWater()
    this.uniforms(this.terrainProgram, view, 4)
    const count = this.terrainIndexCount / RING
    for (let slot = 0; slot < RING; slot++) {
      if (this.water[slot] && this.origins[slot] !== -4000)
        gl.drawElements(
          gl.TRIANGLES,
          count,
          gl.UNSIGNED_SHORT,
          slot * count * 2,
        )
    }
    if (!this.reflection) return
    gl.stencilFunc(gl.EQUAL, 1, 0xff)
    // 像の裏面や車輪で色を何度も重ねない。水面の深さはそのまま残す。
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.FRONT)
    this.uniforms(this.objectProgram, view, 5)
    this.drawTrain(5)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.BLEND)
    gl.disable(gl.STENCIL_TEST)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
  }

  private drawEvents(pass: number) {
    for (let i = 0; i < this.eventBatches.length; i++) {
      const count = this.events.count[i]
      if (!count || (i === 6) !== (pass === 2)) continue
      this.eventBatches[i].draw(this.objectProgram, undefined, count)
    }
  }

  draw(view: View) {
    const gl = this.gl
    this.groundShadows = this.generator.route.opening(view.x) < 1
    const width = gl.drawingBufferWidth
    const height = gl.drawingBufferHeight
    this.screen[0] = 1 / width
    this.screen[1] = 1 / height
    this.screen[2] = view.width
    this.screen[3] = view.height
    for (let slot = 0; slot < RING; slot++) {
      const index = this.indices[slot]
      const offset = index * SECTION - view.x
      this.origins[slot] =
        index === EMPTY || Math.abs(offset) > RING * SECTION * 0.55
          ? -4000
          : offset
    }
    if (this.trainCount > 0) {
      this.trainBatch.update(0, this.train)
      this.trainDetailBatch.update(0, this.trainDetails)
      this.wheelBatch.update(0, this.wheels)
      const train = trains[this.trainStyle]
      if (train.roofGear) this.ventBatch.update(0, this.roofGear)
      if (train.pantographs !== 0 && this.legacyTrain < 1)
        this.pantographBatch.update(0, this.pantographs)
    }

    for (let i = 0; i < this.eventBatches.length; i++) {
      const count = this.events.count[i]
      if (count) this.eventBatches[i].update(0, this.events.uploads[i][count])
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.heightMap)
    gl.viewport(0, 0, MASK_WIDTH, MASK_HEIGHT)
    gl.disable(gl.DEPTH_TEST)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.MAX)
    gl.blendFunc(gl.ONE, gl.ONE)
    if (this.sun[4] > 0.002 && this.storm[1] < 0.96) {
      this.uniforms(this.objectProgram, view, 1)
      for (let i = 0; i < shape.field; i++)
        this.chunks[i].draw(this.objectProgram)
      this.chunks[shape.canopy].draw(this.objectProgram)
      this.drawTrain(1)
      this.drawEvents(1)
      this.uniforms(this.lineProgram, view, 1)
      this.lines.draw(this.lineProgram)
    }
    // 接地の暗がりと灯りは、土地の座標で影と同じマスクへ描く。
    this.uniforms(this.objectProgram, view, 3)
    this.chunks[shape.box].draw(this.objectProgram, this.sun[3] > 0.3 ? 12 : 6)
    this.chunks[shape.round].draw(this.objectProgram, 6)
    this.drawTrain(3)
    this.uniforms(this.lineProgram, view, 3)
    this.lines.draw(this.lineProgram)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    this.uniforms(this.terrainProgram, view, 0)
    gl.uniform4f(
      this.terrainProgram.u.uSea,
      wrap(view.x, 4096),
      this.seaTime,
      this.seaCloudPhase,
      this.seaCloudShade,
    )
    gl.bindVertexArray(this.terrainVao)
    gl.drawElements(gl.TRIANGLES, this.terrainIndexCount, gl.UNSIGNED_SHORT, 0)
    if (this.climate[1] > 0) this.drawSeaReflection(view)
    if (this.water.includes(1)) this.drawWater(view)

    this.uniforms(this.objectProgram, view, 0)
    for (let i = 0; i < shape.glow; i++) this.chunks[i].draw(this.objectProgram)
    this.chunks[shape.canopy].draw(this.objectProgram)
    this.drawTrain(0)
    this.drawEvents(0)
    // 奥の深度に空を描き、地形や建物に隠れる画素の計算を省く。
    this.uniforms(this.skyProgram, view, 0)
    gl.bindVertexArray(this.skyVao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.depthMask(false)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    this.uniforms(this.lineProgram, view, 0)
    this.lines.draw(this.lineProgram)

    if (this.sun[3] > 0.3) {
      gl.blendFunc(gl.ONE, gl.ONE)
      this.uniforms(this.objectProgram, view, 2)
      this.chunks[shape.glow].draw(this.objectProgram)
    }
    if (this.events.count[6]) {
      gl.blendFunc(gl.ONE, gl.ONE)
      this.uniforms(this.objectProgram, view, 2)
      this.drawEvents(2)
    }
    if (this.storm[0] > 0) {
      const { id, u } = this.rainProgram
      gl.useProgram(id)
      gl.uniformMatrix4fv(u.uView, false, view.matrix)
      gl.uniform4fv(u.uScreen, this.screen)
      gl.uniform4fv(u.uStorm, this.storm)
      gl.uniform4f(u.uWeather, 0, 0, this.weatherSeed, 0)
      gl.uniform4f(u.uSun, 0, 0, 0, this.sun[3])
      gl.uniform3fv(u['uColor[0]'], this.sky)
      gl.uniform4fv(u['uTrainLights[0]'], this.trainLights)
      gl.uniform1f(u.uTrainVisibility, this.trainVisibility)
      gl.uniform1f(u.uRainLampHeight, this.train[1])
      gl.uniform1i(u.uShadow, 0)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.bindVertexArray(this.skyVao)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.raindrops)
    }
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }
}
