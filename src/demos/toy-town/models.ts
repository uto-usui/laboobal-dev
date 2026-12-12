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
const shapes = {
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
  canopy: new T.DodecahedronGeometry(0.5, 0),
  leaf: new T.DodecahedronGeometry(0.5, 0),
  tube: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  panel: new T.SphereGeometry(0.5, 3, 10, 0, Math.PI / 3),
  cone: new T.CylinderGeometry(0.47, 0.18, 1, 10),
  shade: new T.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2),
}
type Shape = keyof typeof shapes

export function models(scene: T.Scene) {
  const surface = new T.MeshLambertMaterial()
  const tinted = new T.MeshLambertMaterial({ vertexColors: true })
  const shade = new T.MeshBasicMaterial({
    transparent: true,
    map: softShadow(),
    opacity: 0.41,
    depthWrite: false,
  })
  const batches = new Map<Shape, T.InstancedMesh>()
  for (const [name, geometry] of Object.entries(shapes)) {
    const shadow = name === 'shade'
    const faded = name === 'canopy'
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
      faded
        ? new T.MeshLambertMaterial({
            opacity: 0.21,
            transparent: true,
            depthWrite: false,
          })
        : shadow
          ? shade
          : gradient
            ? tinted
            : surface,
      name === 'box' ? 4400 : 1200,
    )
    mesh.frustumCulled = false
    mesh.castShadow = !shadow && !faded
    mesh.receiveShadow = !shadow
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batches.set(name as Shape, mesh)
    scene.add(mesh)
  }
  const part = new T.Object3D()
  const tint = new T.Color()
  const root = new T.Matrix4()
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
    const mesh = batches.get(shape)!
    const index = mesh.count++
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.set(rx, ry, rz)
    part.updateMatrix()
    mesh.setMatrixAt(index, part.matrix.premultiply(root))
    mesh.setColorAt(index, tint.setHex(color))
  }
  function at(x: number, y: number, z: number, angle = 0, height = 1) {
    root.makeRotationY(angle).setPosition(x, y, z)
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
  function start() {
    for (const mesh of batches.values()) mesh.count = 0
  }
  function finish() {
    for (const mesh of batches.values()) {
      if (!mesh.count) continue
      if (mesh.count > mesh.instanceMatrix.count)
        throw new Error('Too many town parts')
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, mesh.count * attribute.itemSize)
        attribute.needsUpdate = true
      }
    }
  }
  return { at, stretch, rotate, place, contact, start, finish }
}
export type Models = ReturnType<typeof models>
