import { geometry } from './geometry'
import { wrap } from './palette'
import * as shaders from './shaders'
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
  'uGusts[0]',
  'uWave',
  'uSections[0]',
  'uHeights',
  'uGrid',
  'uShadow',
  'uCapacity',
  'uPass',
  'uEye',
  'uTrainLights[0]',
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
  ) {
    this.vao = gl.createVertexArray()!
    this.buffer = gl.createBuffer()!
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

  draw(program: Program, vertices = this.vertices) {
    const gl = this.gl
    gl.uniform1i(program.u.uCapacity, this.slots === 1 ? 0 : this.count)
    gl.bindVertexArray(this.vao)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, vertices, this.length)
  }
}

const MASK_WIDTH = 1024
const MASK_HEIGHT = 1024
const HALF_RING = RING / 2
const BUILD_MS = 1.5
const EMPTY = -100_000

export class Renderer {
  readonly screen = new Float32Array(4)
  readonly sky = new Float32Array(21)
  readonly sun = new Float32Array(5)
  readonly hills = new Float32Array(9)
  readonly paint = new Float32Array(15)
  readonly ridges = new Float32Array(4)
  readonly wind = new Float32Array(4)
  readonly wave = new Float32Array(4)
  readonly gusts = new Float32Array(12)
  phase = 0
  townEvening = 0

  readonly train = new Float32Array(3 * INSTANCE_STRIDE)
  readonly trainDetails = new Float32Array(6 * INSTANCE_STRIDE)
  readonly wheels = new Float32Array(12 * INSTANCE_STRIDE)
  readonly trainLights = new Float32Array(9)
  readonly birds = new Float32Array(9 * INSTANCE_STRIDE)

  private readonly skyProgram: Program
  private readonly terrainProgram: Program
  private readonly objectProgram: Program
  private readonly lineProgram: Program
  private readonly chunks: Instances[]
  private readonly lines: Instances
  private readonly trainBatch: Instances
  private readonly trainDetailBatch: Instances
  private readonly wheelBatch: Instances
  private readonly birdBatch: Instances

  private readonly terrainVao: WebGLVertexArrayObject
  private readonly terrainBuffer: WebGLBuffer
  private readonly terrainIndexCount: number
  private readonly skyVao: WebGLVertexArrayObject
  private readonly shadowMap: WebGLTexture
  private readonly shadowTarget: WebGLFramebuffer
  private readonly heightMap: WebGLTexture
  private readonly indices = new Float64Array(RING).fill(EMPTY)
  private readonly origins = new Float32Array(RING)
  private readonly generator: SectionGenerator
  private portrait = false

  constructor(
    readonly gl: WebGL2RenderingContext,
    route: Route,
  ) {
    this.generator = new SectionGenerator(route)
    this.skyProgram = new Program(gl, shaders.skyVertex, shaders.skyFragment)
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
    ]
    this.chunks = meshes.map(
      (mesh, i) => new Instances(gl, mesh, instanceCapacities[i], RING),
    )
    this.lines = new Instances(gl, undefined, LINE_CAPACITY, RING, LINE_STRIDE)
    this.trainBatch = new Instances(gl, geometry.train, 3, 1)
    this.trainDetailBatch = new Instances(gl, geometry.box, 6, 1)
    this.wheelBatch = new Instances(gl, geometry.wheel, 12, 1)
    this.birdBatch = new Instances(gl, geometry.bird, 9, 1)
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
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, TERRAIN_STRIDE * 4, 0)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, TERRAIN_STRIDE * 4, 12)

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
    this.generator.fill(index, this.portrait)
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
      for (let i = index - HALF_RING; i < index + HALF_RING; i++)
        if (this.indices[wrap(i, RING)] !== i) this.upload(i)
      return
    }
    const deadline = performance.now() + BUILD_MS
    let uploaded = false
    for (let step = 0; step < HALF_RING; step++) {
      const next = index + step
      const before = index - step - 1
      if (this.indices[wrap(next, RING)] !== next) {
        if (uploaded || performance.now() >= deadline) return
        this.upload(next)
        uploaded = true
      }
      if (this.indices[wrap(before, RING)] !== before) {
        if (uploaded || performance.now() >= deadline) return
        this.upload(before)
        uploaded = true
      }
    }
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
    gl.uniform4fv(u.uWind, this.wind)
    gl.uniform4fv(u['uGusts[0]'], this.gusts)
    gl.uniform4fv(u.uWave, this.wave)
    gl.uniform1fv(u['uSections[0]'], this.origins)
    const index = Math.floor(view.x / SECTION)
    gl.uniform2f(u.uGrid, index * SECTION - view.x, wrap(index, RING))
    gl.uniform1i(u.uShadow, 0)
    gl.uniform1i(u.uHeights, 1)
    gl.uniform1i(u.uPass, pass)
    gl.uniform3fv(u.uEye, view.eye)
    gl.uniform3fv(u['uTrainLights[0]'], this.trainLights)
  }

  draw(view: View) {
    const gl = this.gl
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
    this.trainBatch.update(0, this.train)
    this.trainDetailBatch.update(0, this.trainDetails)
    this.wheelBatch.update(0, this.wheels)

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
    if (this.sun[4] > 0.002) {
      this.uniforms(this.objectProgram, view, 1)
      for (let i = 0; i < shape.field; i++)
        this.chunks[i].draw(this.objectProgram)
      this.trainBatch.draw(this.objectProgram)
      this.uniforms(this.lineProgram, view, 1)
      this.lines.draw(this.lineProgram)
    }
    // 影と同じマスクに、接地の暗がり、地面の灯り、画面から見える足もとの灯りを置く。
    this.uniforms(this.objectProgram, view, 3)
    const patchVertices =
      this.townEvening > 0 && view.frame[0] < 1
        ? 18
        : this.sun[3] > 0.3
          ? 12
          : 6
    this.chunks[shape.box].draw(this.objectProgram, patchVertices)
    this.chunks[shape.round].draw(this.objectProgram, 6)
    this.trainBatch.draw(this.objectProgram, 6)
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
    gl.bindVertexArray(this.terrainVao)
    gl.drawElements(gl.TRIANGLES, this.terrainIndexCount, gl.UNSIGNED_SHORT, 0)

    this.uniforms(this.objectProgram, view, 0)
    for (let i = 0; i < shape.glow; i++) this.chunks[i].draw(this.objectProgram)
    this.trainBatch.draw(this.objectProgram)
    this.trainDetailBatch.draw(this.objectProgram)
    this.wheelBatch.draw(this.objectProgram)
    if (this.birds[3] > 0) {
      this.birdBatch.update(0, this.birds)
      this.birdBatch.draw(this.objectProgram)
    }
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
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }
}
