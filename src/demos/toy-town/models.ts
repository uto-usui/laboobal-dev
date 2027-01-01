import * as T from 'three'
import { ink, matter, scene as look, type Matter } from './look'
import { matters, shapes, type Shape } from './shapes'

type Corner = { x: number; z: number }

/** 一つの形を並べた行列と色。溢れたら倍に広げる。 */
class Pile {
  matrix = new Float32Array(16 * 16)
  color = new Float32Array(16 * 3)
  count = 0
  room(n: number) {
    let size = this.matrix.length / 16
    if (size >= n) return
    while (size < n) size *= 2
    const matrix = new Float32Array(size * 16),
      color = new Float32Array(size * 3)
    matrix.set(this.matrix.subarray(0, this.count * 16))
    color.set(this.color.subarray(0, this.count * 3))
    this.matrix = matrix
    this.color = color
  }
}
type Heap = Map<string, Pile>
/** 地面の三角形。位置、向き、色、模様の種類の 10 個で一つの頂点。 */
class Floor {
  data = new Float32Array(1200)
  used = 0
  add(...v: number[]) {
    if (this.used + 10 > this.data.length) {
      const next = new Float32Array(this.data.length * 2)
      next.set(this.data)
      this.data = next
    }
    this.data.set(v, this.used)
    this.used += 10
  }
}
/** 一度組み立てた部品の控え。置き場所だけを変えて何度でも写せる。 */
export type Cast = { heap: Heap; floor: Floor }

// 物の足元の影。縁のぼけ幅は物の大きさによらず一定にし、大きな家でも地面を広く汚さない。
const contactMaterial = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: look,
    vertexShader: `uniform float uRise; uniform vec4 uHero;
varying vec2 vAt,vHalf; varying float vAlpha;
void main(){
  vHalf=0.5*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
  float soft=min(0.75,0.4+0.25*min(vHalf.x,vHalf.y));
  vec2 k=(vHalf+soft)/vHalf;
  vAt=position.xz*2.0*(vHalf+soft);
  vec4 w=instanceMatrix*vec4(position*vec3(k.x,1.0,k.y),1.0);
  vAlpha=clamp((uRise-distance(instanceMatrix[3].xz,uHero.xz))/7.0,0.0,1.0);
  gl_Position=projectionMatrix*viewMatrix*w;
}`,
    fragmentShader: `varying vec2 vAt,vHalf; varying float vAlpha; uniform vec3 uSky;
void main(){
  float soft=min(0.75,0.4+0.25*min(vHalf.x,vHalf.y));
  float r=min(min(vHalf.x,vHalf.y),1.6)*0.8;
  vec2 q=abs(vAt)-vHalf+r;
  float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;
  float a=1.0-smoothstep(-soft*0.7,soft,d);
  gl_FragColor=vec4(vec3(0.05,0.065,0.13)+uSky*0.02,a*a*0.5*vAlpha);
  #include <colorspace_fragment>
}`,
  })

// 灯りのまわりのにじみ。昼は見えない。
const haloMaterial = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: look,
    vertexShader: `varying vec2 vAt; varying vec3 vTint; uniform float uTime;
void main(){ vAt=position.xz*2.0; vTint=instanceColor*(1.0+0.05*sin(uTime*7.0+instanceMatrix[3].x*9.0));
  gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vAt; varying vec3 vTint; uniform float uNight;
void main(){ float a=max(0.0,1.0-length(vAt));
  gl_FragColor=vec4(vTint*a*a*a*uNight,1.0); }`,
  })

const quad = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
type Sort = ReturnType<typeof matter>
const sorts = new Map<string, Sort>()
function sort(kind: Matter, baked: boolean, still: boolean) {
  const key = kind + baked + still
  if (!sorts.has(key)) sorts.set(key, matter(kind, baked, still))
  return sorts.get(key)!
}

/** 同じ形をまとめて描く組。動かない街と、毎フレーム置き直す人や物で一つずつ持つ。 */
function batches(scene: T.Scene, hero: boolean) {
  const meshes = new Map<string, T.InstancedMesh>()
  function build(slot: string, pile: Pile) {
    const name = slot.slice(1) as Shape
    const front = slot[0] === '1'
    let mesh: T.InstancedMesh
    const size = pile.matrix.length / 16
    if (name === 'shade' || name === 'halo') {
      mesh = new T.InstancedMesh(
        quad,
        name === 'shade' ? contactMaterial() : haloMaterial(),
        size,
      )
      mesh.renderOrder = name === 'halo' ? 5 : 0
    } else {
      const geometry = shapes[name]
      const m = sort(
        matters[name] ?? 'plain',
        geometry.hasAttribute('color'),
        hero,
      )
      mesh = new T.InstancedMesh(geometry, m.surface, size)
      mesh.customDepthMaterial = m.depth
      // 路面に貼った薄い板と草は影を落とさない。自分の影で網目が出るため。
      mesh.castShadow = !['mark', 'sheen', 'tuft', 'bloom', 'puff'].includes(
        name,
      )
      // 街の奥行きが決まったあと、人が隠れた画素だけを先に塗り、見えている部分を通常の色で上書きする。
      // 街灯や住人はその後に描き、重なる位置を本来の奥行きで決める。
      mesh.renderOrder = hero ? 2 : front ? 3 : 0
      if (hero) {
        const outline = new T.InstancedMesh(geometry, ghost, size)
        outline.instanceMatrix = mesh.instanceMatrix
        // 水面の映り込みには網点を出さない。
        outline.layers.set(1)
        outline.renderOrder = 1
        outline.frustumCulled = false
        mesh.userData.outline = outline
        scene.add(outline)
      }
    }
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  }
  const ghost = hero ? ink() : undefined
  const show = (heap: Heap) => {
    for (const [slot, pile] of heap) {
      let mesh = meshes.get(slot)
      if (!mesh) {
        if (!pile.count) continue
        mesh = build(slot, pile)
        meshes.set(slot, mesh)
      }
      mesh.count = pile.count
      const outline = mesh.userData.outline as T.InstancedMesh | undefined
      if (outline) outline.count = pile.count
      if (!pile.count) continue
      if (mesh.instanceMatrix.array !== pile.matrix) {
        mesh.dispose()
        mesh.instanceMatrix = new T.InstancedBufferAttribute(pile.matrix, 16)
        mesh.instanceColor = new T.InstancedBufferAttribute(pile.color, 3)
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.instanceColor.setUsage(T.DynamicDrawUsage)
        if (outline) {
          outline.instanceMatrix = mesh.instanceMatrix
          outline.instanceColor = mesh.instanceColor
        }
      }
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, pile.count * attribute.itemSize)
        attribute.needsUpdate = true
      }
    }
  }
  const reveal = (visible: boolean) => {
    for (const mesh of meshes.values()) mesh.visible = visible
  }
  return { show, reveal }
}

export function models(scene: T.Scene, hero = false) {
  const part = new T.Object3D()
  const tint = new T.Color()
  const root = new T.Matrix4()
  const live: Cast = { heap: new Map(), floor: new Floor() }
  const town: Cast = { heap: new Map(), floor: new Floor() }
  const moving = batches(scene, hero)
  const still = batches(scene, false)
  let sink = live
  let details = '0'
  let floorY = 0,
    rotation = 0,
    sin = 0,
    cos = 1
  function detailLayer(enabled: boolean) {
    details = enabled ? '1' : '0'
  }
  function frame(angle: number) {
    rotation = angle
    sin = Math.sin(angle)
    cos = Math.cos(angle)
  }
  function lift(y: number) {
    floorY = y
  }
  function pile(slot: string, more: number) {
    let p = sink.heap.get(slot)
    if (!p) {
      p = new Pile()
      sink.heap.set(slot, p)
    }
    p.room(p.count + more)
    return p
  }
  function place(
    shape: Shape,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const p = pile(
      (shape === 'shade' || shape === 'halo' ? '0' : details) + shape,
      1,
    )
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.set(rx, ry, rz)
    part.updateMatrix()
    part.matrix.premultiply(root).toArray(p.matrix, p.count * 16)
    tint.setHex(color).toArray(p.color, p.count++ * 3)
  }
  function at(x: number, y: number, z: number, angle = 0, height = 1) {
    root
      .makeRotationY(angle + rotation)
      .setPosition(x * cos + z * sin, y + floorY, z * cos - x * sin)
    root.elements[5] = height
  }
  const turn = new T.Matrix4()
  const factor = new T.Vector3()
  function stretch(x: number, y: number, z: number) {
    root.scale(factor.set(x, y, z))
  }
  function rotateX(angle: number) {
    root.multiply(turn.makeRotationX(angle))
  }
  function rotate(q: T.Quaternion) {
    root.multiply(turn.makeRotationFromQuaternion(q))
  }
  /** 棟から下る屋根。奥行きの正の向きが軒になる。 */
  function slope(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    tilt: number,
    yaw: number,
  ) {
    part.rotation.order = 'YXZ'
    place('tile', color, x, y, z, w, 0.18, d, tilt, yaw)
    part.rotation.order = 'XYZ'
  }
  function contact(x: number, z: number, w: number, d: number, y = 0.012) {
    place('shade', 0, x, y, z, w * 0.62, 1, d * 0.62)
  }

  // 地面の多角形を扇状に分けて詰める。
  const ground = new T.BufferGeometry()
  let buffer = new T.InterleavedBuffer(new Float32Array(0), 10)
  const floorMesh = new T.Mesh(ground, matter('ground').surface)
  // 家に隠れるところを塗らずに済むよう、街のあとに描く。
  floorMesh.renderOrder = 0.5
  floorMesh.frustumCulled = false
  if (!hero) scene.add(floorMesh)
  /** 部屋の中を描く間は、街を隠す。 */
  function outdoors(visible: boolean) {
    still.reveal(visible)
    floorMesh.visible = visible
  }
  function patch(
    poly: Corner[],
    x: number,
    z: number,
    y: number,
    color: number,
    kind = 0,
  ) {
    tint.setHex(color)
    for (let k = 2; k < poly.length; k++)
      for (const i of [0, k, k - 1])
        sink.floor.add(
          x + poly[i].x,
          y,
          z + poly[i].z,
          0,
          1,
          0,
          tint.r,
          tint.g,
          tint.b,
          kind,
        )
  }
  function skirt(
    poly: Corner[],
    x: number,
    z: number,
    top: number,
    bottom: number,
    color: number,
    kind = 5,
  ) {
    tint.setHex(color)
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k],
        b = poly[(k + 1) % poly.length]
      const dx = b.x - a.x,
        dz = b.z - a.z,
        len = Math.hypot(dx, dz)
      if (len < 1e-6) continue
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const p = i === 0 || i === 3 ? a : b
        sink.floor.add(
          x + p.x,
          i < 2 ? top : bottom,
          z + p.z,
          dz / len,
          0,
          -dx / len,
          tint.r,
          tint.g,
          tint.b,
          kind,
        )
      }
    }
  }
  function start() {
    details = '0'
    for (const p of live.heap.values()) p.count = 0
  }
  function finish() {
    moving.show(live.heap)
  }
  /** draw が置いた部品を控えに取る。同じ家や木を組み立て直さずに済む。 */
  function cast(draw: () => void): Cast {
    const before = sink
    sink = { heap: new Map(), floor: new Floor() }
    draw()
    const made = sink
    sink = before
    return made
  }
  function stamp({ heap, floor }: Cast, x: number, z: number) {
    for (const [slot, from] of heap) {
      const to = pile(slot, from.count)
      const base = to.count * 16
      to.matrix.set(from.matrix.subarray(0, from.count * 16), base)
      to.color.set(from.color.subarray(0, from.count * 3), to.count * 3)
      for (let i = 0; i < from.count; i++) {
        to.matrix[base + i * 16 + 12] += x
        to.matrix[base + i * 16 + 14] += z
      }
      to.count += from.count
    }
    const target = sink.floor,
      base = target.used,
      end = base + floor.used
    if (end > target.data.length) {
      const next = new Float32Array(end * 2)
      next.set(target.data.subarray(0, base))
      target.data = next
    }
    target.data.set(floor.data.subarray(0, floor.used), base)
    for (let i = base; i < end; i += 10) {
      target.data[i] += x
      target.data[i + 2] += z
    }
    target.used = end
  }
  /** 動かない街を組み直す。見える範囲が変わったときだけ呼ぶ。 */
  function settle(draw: () => void) {
    sink = town
    for (const p of town.heap.values()) p.count = 0
    town.floor.used = 0
    draw()
    sink = live
    details = '0'
    still.show(town.heap)
    const { data, used } = town.floor
    if (buffer.array !== data) {
      ground.dispose()
      buffer = new T.InterleavedBuffer(data, 10).setUsage(T.DynamicDrawUsage)
      for (const [name, size, offset] of [
        ['position', 3, 0],
        ['normal', 3, 3],
        ['tint', 3, 6],
        ['kind', 1, 9],
      ] as const)
        ground.setAttribute(
          name,
          new T.InterleavedBufferAttribute(buffer, size, offset),
        )
    }
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0, used)
    buffer.needsUpdate = true
    ground.setDrawRange(0, used / 10)
  }
  return {
    detailLayer,
    frame,
    lift,
    skirt,
    patch,
    at,
    stretch,
    rotate,
    rotateX,
    place,
    slope,
    contact,
    start,
    finish,
    cast,
    stamp,
    settle,
    outdoors,
  }
}
export type Models = ReturnType<typeof models>
