import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

function paver() {
  const outline = new T.Shape()
  outline.moveTo(-0.4, -0.5)
  outline.lineTo(0.4, -0.5)
  outline.quadraticCurveTo(0.5, -0.5, 0.5, -0.4)
  outline.lineTo(0.5, 0.4)
  outline.quadraticCurveTo(0.5, 0.5, 0.4, 0.5)
  outline.lineTo(-0.4, 0.5)
  outline.quadraticCurveTo(-0.5, 0.5, -0.5, 0.4)
  outline.lineTo(-0.5, -0.4)
  outline.quadraticCurveTo(-0.5, -0.5, -0.4, -0.5)
  return new T.ExtrudeGeometry(outline, {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 4,
  })
    .center()
    .rotateX(-Math.PI / 2)
}

function softShadow() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const falloff = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  falloff.addColorStop(0, '#fff')
  falloff.addColorStop(0.48, '#ffffffac')
  falloff.addColorStop(1, '#ffffff00')
  ctx.fillStyle = falloff
  ctx.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(canvas)
}

// どの形も幅・高さ・奥行きが 1。置くときに仕上がりの大きさを渡す。
function bridgeArch() {
  const shape = new T.Shape()
  shape.moveTo(-0.5, 0)
  shape.lineTo(-0.5, -1)
  shape.lineTo(-0.431, -1)
  shape.bezierCurveTo(-0.406, 0, 0.406, 0, 0.431, -1)
  shape.lineTo(0.5, -1)
  shape.lineTo(0.5, 0)
  shape.closePath()
  return new T.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 14,
  }).center()
}

const shapes = {
  arch: bridgeArch(),
  spoke: new T.TorusGeometry(0.47, 0.03, 6, 18),

  gable: new T.ExtrudeGeometry(
    new T.Shape([
      new T.Vector2(-0.5, 0),
      new T.Vector2(0, 1),
      new T.Vector2(0.5, 0),
    ]),
    { depth: 1, bevelEnabled: false },
  ).center(),
  bevel: new RoundedBoxGeometry(1, 1, 1, 1, 0.1),
  slab: paver(),
  ring: new T.TorusGeometry(0.34, 0.16, 8, 24),
  rim: new T.TorusGeometry(0.465, 0.035, 6, 24),
  point: new T.ConeGeometry(0.5, 1, 12),
  box: new T.BoxGeometry(),
  egg: new T.SphereGeometry(0.5, 12, 8),

  leaf: new T.DodecahedronGeometry(0.5, 0),
  tube: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  panel: new T.SphereGeometry(0.5, 3, 10, 0, Math.PI / 3),
  cone: new T.CylinderGeometry(0.47, 0.18, 1, 10),
  shade: new T.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2),
}
type Shape = keyof typeof shapes

export function models(scene: T.Scene, hero = false) {
  const surface = new T.MeshLambertMaterial()
  const tinted = new T.MeshLambertMaterial({ vertexColors: true })
  const shade = new T.MeshBasicMaterial({
    transparent: true,
    map: softShadow(),
    opacity: 0.41,
    depthWrite: false,
  })
  const outlines = new Map<Shape, T.InstancedMesh>()
  const ink = new T.MeshBasicMaterial({
    color: 0x613653,
    depthFunc: T.GreaterDepth,
    depthWrite: false,
  })
  const batches = new Map<Shape, T.InstancedMesh>()
  const foreground = new Map<Shape, T.InstancedMesh>()
  let details = false
  function detailLayer(enabled: boolean) {
    details = enabled
  }
  for (const [name, geometry] of Object.entries(shapes)) {
    const shadow = name === 'shade'
    if (hero && !['shade', 'tube', 'box', 'egg'].includes(name)) continue
    const gradient = name === 'bevel' || name === 'leaf' || name === 'tube'
    if (gradient) {
      // 下端だけわずかに青い陰を含ませ、同じ色の面が重なっても輪郭を読めるようにする。
      const pos = geometry.getAttribute('position')
      const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
      for (let i = 0; i < pos.count; i++) {
        const low = 0.5 - pos.getY(i)
        colors.setXYZ(i, 1 - low * 0.18, 1 - low * 0.16, 1 - low * 0.08)
      }
      geometry.setAttribute('color', colors)
    }
    const mesh = new T.InstancedMesh(
      geometry,
      shadow ? shade : gradient ? tinted : surface,
      hero ? 64 : name === 'box' ? 4400 : 1400,
    )
    mesh.frustumCulled = false
    mesh.castShadow = !shadow
    mesh.receiveShadow = !shadow
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batches.set(name as Shape, mesh)
    scene.add(mesh)
    if (hero && !shadow) {
      // 街の奥行きが確定した後、人が隠れた画素だけを先に塗り、見えている部分を通常の色で上書きする。
      const outline = new T.InstancedMesh(geometry, ink, 64)
      outline.instanceMatrix = mesh.instanceMatrix
      outline.frustumCulled = false
      outline.renderOrder = 1
      mesh.renderOrder = 2
      scene.add(outline)
      outlines.set(name as Shape, outline)
    }
  }
  // 街灯や住人をシルエットの後に描けば、重なる位置は本来の奥行きで決まる。
  // 部品の形と材質は通常の描画と共有し、使った形ごとに一つだけ持つ。
  function detailBatch(shape: Shape) {
    let mesh = foreground.get(shape)
    if (!mesh) {
      const source = batches.get(shape)!
      mesh = new T.InstancedMesh(
        source.geometry,
        source.material,
        source.instanceMatrix.count,
      )
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.count = 0
      mesh.renderOrder = 3
      foreground.set(shape, mesh)
      scene.add(mesh)
    }
    return mesh
  }
  const part = new T.Object3D()
  const tint = new T.Color()
  const root = new T.Matrix4()
  let floorY = 0,
    rotation = 0,
    sin = 0,
    cos = 1
  function frame(angle: number) {
    rotation = angle
    sin = Math.sin(angle)
    cos = Math.cos(angle)
  }
  function lift(y: number) {
    floorY = y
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
    const mesh =
      details && shape !== 'shade' ? detailBatch(shape) : batches.get(shape)!
    const index = mesh.count++
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.set(rx, ry, rz)
    part.updateMatrix()
    mesh.setMatrixAt(index, part.matrix.premultiply(root))
    mesh.setColorAt(index, tint.setHex(color))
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
  function rotate(q: T.Quaternion) {
    root.multiply(turn.makeRotationFromQuaternion(q))
  }
  function contact(x: number, z: number, w: number, d: number, y = 0.012) {
    place('shade', 0x514060, x, y, z, w * 1.5, 1, d * 1.5)
  }
  // 地面の多角形を同じ頂点バッファに扇状に分けて詰める。
  let used = 0
  const ground = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(hero ? 0 : 48000 * 3), 3)
  const colors = new T.BufferAttribute(
    new Float32Array(hero ? 0 : 48000 * 3),
    3,
  )
  const normal = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  if (!hero) {
    ground.setAttribute('position', pos)
    ground.setAttribute('color', colors)
    ground.setAttribute('normal', normal)
    const floor = new T.Mesh(
      ground,
      new T.MeshLambertMaterial({
        vertexColors: true,
      }),
    )
    floor.frustumCulled = false
    floor.receiveShadow = true

    scene.add(floor)
  }
  function patch(
    poly: { x: number; z: number }[],
    x: number,
    z: number,
    y: number,
    color: number,
  ) {
    tint.setHex(color)
    for (let k = 2; k < poly.length; k++)
      for (const idx of [0, k, k - 1]) {
        const p = poly[idx]
        pos.setXYZ(used, x + p.x, y, z + p.z)
        normal.setXYZ(used, 0, 1, 0)
        colors.setXYZ(used++, tint.r, tint.g, tint.b)
      }
  }
  function skirt(
    poly: { x: number; z: number }[],
    x: number,
    z: number,
    top: number,
    bottom: number,
    color: number,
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
        pos.setXYZ(used, x + p.x, i < 2 ? top : bottom, z + p.z)
        normal.setXYZ(used, dz / len, 0, -dx / len)
        colors.setXYZ(used++, tint.r, tint.g, tint.b)
      }
    }
  }
  function start() {
    used = 0
    details = false
    for (const mesh of batches.values()) mesh.count = 0
    for (const mesh of foreground.values()) mesh.count = 0
  }
  function finish() {
    for (const [name, mesh] of outlines) mesh.count = batches.get(name)!.count
    if (used > pos.count) throw new Error('Too many ground vertices')
    ground.setDrawRange(0, used)
    for (const attr of [pos, colors, normal])
      if (used) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, used * 3)
        attr.needsUpdate = true
      }
    for (const mesh of batches.values()) upload(mesh)
    for (const mesh of foreground.values()) upload(mesh)
  }
  function upload(mesh: T.InstancedMesh) {
    if (!mesh.count) return
    if (mesh.count > mesh.instanceMatrix.count)
      throw new Error('Too many town parts')
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, mesh.count * attribute.itemSize)
      attribute.needsUpdate = true
    }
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
    place,
    contact,
    start,
    finish,
  }
}
export type Models = ReturnType<typeof models>
