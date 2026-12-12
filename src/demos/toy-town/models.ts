import * as T from 'three'

// どの形も幅・高さ・奥行きが 1。置くときに仕上がりの大きさを渡す。
const shapes = {
  box: new T.BoxGeometry(),
  egg: new T.SphereGeometry(0.5, 12, 8),
  leaf: new T.DodecahedronGeometry(0.5, 0),
  tube: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  panel: new T.SphereGeometry(0.5, 3, 10, 0, Math.PI / 3),
  cone: new T.CylinderGeometry(0.47, 0.18, 1, 10),
  shade: new T.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2),
}
type Shape = keyof typeof shapes

export function models(scene: T.Scene) {
  const surface = new T.MeshLambertMaterial()
  const shade = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  })
  const batches = new Map<Shape, T.InstancedMesh>()
  for (const [name, geometry] of Object.entries(shapes)) {
    const shadow = name === 'shade'
    const mesh = new T.InstancedMesh(
      geometry,
      shadow ? shade : surface,
      name === 'box' ? 2600 : 500,
    )
    mesh.frustumCulled = false
    mesh.castShadow = !shadow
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
  function rotate(q: T.Quaternion) {
    root.multiply(turn.makeRotationFromQuaternion(q))
  }
  function contact(x: number, z: number, w: number, d: number) {
    place('shade', 0x514060, x, 0.012, z, w, 1, d)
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
  return { at, rotate, place, contact, start, finish }
}
export type Models = ReturnType<typeof models>
