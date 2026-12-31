import * as T from 'three'
import { standIn, transient } from '../reflection'

type Solid = T.Mesh<T.BufferGeometry, T.Material | T.Material[]>
type Bounds = Float32Array

// 動かない部品 1 つ。描いたあとに形か位置が変わったかを、保存した値と比べて調べる。
interface Still {
  node: Solid
  copies?: T.InstancedMesh
  matrix: T.Matrix4
  geometry: T.BufferGeometry
  shape: number
  poses: number
  count: number
  bounds?: Bounds
  near?: Solid
}

const isSolid = (node: T.Object3D): node is Solid =>
  'geometry' in node && 'material' in node
const drawn = ({ material }: Solid) =>
  Array.isArray(material) ? material.some((m) => m.visible) : material.visible
const versionOf = (
  data?: T.BufferAttribute | T.InterleavedBufferAttribute | null,
) => (data ? ('data' in data ? data.data.version : data.version) : 0)
const shapeOf = ({ attributes, index }: T.BufferGeometry) =>
  versionOf(attributes.position) + versionOf(index)

function record(node: Solid): Still {
  const copies = node instanceof T.InstancedMesh ? node : undefined
  return {
    node,
    copies,
    matrix: node.matrixWorld.clone(),
    geometry: node.geometry,
    shape: shapeOf(node.geometry),
    poses: copies?.instanceMatrix.version ?? 0,
    count: copies?.count ?? 1,
  }
}
const same = (s: Still) =>
  s.geometry === s.node.geometry &&
  s.shape === shapeOf(s.geometry) &&
  (!s.copies ||
    (s.poses === s.copies.instanceMatrix.version &&
      s.count === s.copies.count)) &&
  s.matrix.equals(s.node.matrixWorld)

// 影は 1 つの材質で描く。しわや複製の有無が違う部品を交互に描くと、そのたびにシェーダーを選び直す。
const kindOf = ({ object, geometry }: T.RenderItem) =>
  (geometry?.morphAttributes.position?.length ?? 0) * 4 +
  (object instanceof T.InstancedMesh
    ? object.instanceColor
      ? 3
      : 2
    : object instanceof T.SkinnedMesh
      ? 1
      : 0)
const byKind = (a: T.RenderItem, b: T.RenderItem) =>
  kindOf(a) - kindOf(b) || a.id - b.id

// 選んだ部品を使い回せる距離。主人公がこれだけ動いたら選び直す。
const slack = 0.3

// 西日の向きから見た範囲を、部品の複製ごとに [左右、上下、奥行き] の最小と最大で持つ。
function boundsOf({ node, copies, count }: Still, view: T.Matrix4): Bounds {
  const { geometry } = node
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const middle = box.getCenter(new T.Vector3())
  const half = box.getSize(new T.Vector3()).multiplyScalar(0.5)
  const bounds = new Float32Array(count * 6)
  const base = new T.Matrix4().multiplyMatrices(view, node.matrixWorld)
  const pose = new T.Matrix4()
  const center = new T.Vector3()
  for (let i = 0; i < count; i++) {
    if (copies) {
      copies.getMatrixAt(i, pose)
      pose.premultiply(base)
    } else pose.copy(base)
    const m = pose.elements
    center.copy(middle).applyMatrix4(pose)
    for (let axis = 0; axis < 3; axis++) {
      const reach =
        Math.abs(m[axis]) * half.x +
        Math.abs(m[axis + 4]) * half.y +
        Math.abs(m[axis + 8]) * half.z
      const at = center.getComponent(axis)
      bounds[i * 6 + axis] = at - reach
      bounds[i * 6 + axis + 3] = at + reach
    }
  }
  return bounds
}

// 影の絵を変えずに、毎コマ描き直す部品を減らす。奥行きだけを描くので、描く順番は結果に影響しない。
export function shadowSaving(renderer: T.WebGLRenderer, scene: T.Scene) {
  const moving = new WeakSet<T.Object3D>()
  const seen = new WeakSet<T.Object3D>()
  let stills: Still[] = []
  let movers: T.Object3D[] = []
  let lights: T.Object3D[] = []
  let saved: T.WebGLRenderTarget | undefined
  let stale = true
  let picked: T.Object3D[] | undefined
  const pickedAt = new T.Vector3()
  const view = new T.Matrix4()
  const center = new T.Vector3()

  renderer.domElement.addEventListener('webglcontextrestored', () => {
    saved = undefined
    picked = undefined
    for (const s of stills) s.near = undefined
    stale = true
  })

  // 動くものの一覧は持たず、前のコマから変わった部品を動くものに移す。
  // 扉、エスカレーター、足元の影のように、材質や行列だけを書き換えるものも漏れない。
  function sort() {
    scene.updateMatrixWorld()
    const next: Still[] = []
    movers = []
    lights = []
    let changed = false
    const visit = (node: T.Object3D) => {
      if (!node.visible) return
      if (moving.has(node) || (transient.has(node) && !standIn.has(node))) {
        movers.push(node)
        return
      }
      if (isSolid(node) && drawn(node)) {
        const last = stills[next.length]
        if (last?.node === node && same(last)) next.push(last)
        else {
          changed = true
          const before = last?.node === node ? last : find(node)
          if (before ? !same(before) : seen.has(node)) {
            moving.add(node)
            movers.push(node)
            return
          }
          seen.add(node)
          next.push(before ?? record(node))
        }
      } else if (node instanceof T.Light) lights.push(node)
      for (const child of node.children) visit(child)
    }
    let index: Map<T.Object3D, Still> | undefined
    const find = (node: T.Object3D) => {
      index ??= new Map(stills.map((s) => [s.node, s]))
      return index.get(node)
    }
    visit(scene)
    if (!changed && next.length === stills.length) return
    const kept = new Set(next)
    for (const s of stills)
      if (!kept.has(s) && s.near instanceof T.InstancedMesh) {
        // 元の部品と共有している色のバッファまで消さない。
        s.near.instanceColor = null
        s.near.dispose()
      }
    stills = next
    stale = true
    picked = undefined
  }

  // 照明を外すと、three は照明の数が変わったとみなし、人の材質の準備を毎コマやり直す。
  function render(parts: T.Object3D[], light: T.Camera) {
    const { children, matrixWorldAutoUpdate } = scene
    try {
      scene.children = [...lights, ...parts]
      scene.matrixWorldAutoUpdate = false
      renderer.setOpaqueSort(byKind)
      renderer.render(scene, light)
    } finally {
      renderer.setOpaqueSort(null)
      scene.children = children
      scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate
    }
  }

  function drawStills(light: T.Camera, size: T.WebGLRenderTarget) {
    saved ??= new T.WebGLRenderTarget(size.width, size.height, {
      format: T.RedFormat,
      depthTexture: new T.DepthTexture(size.width, size.height),
    })
    renderer.setRenderTarget(saved)
    for (const node of movers) node.visible = false
    try {
      renderer.render(scene, light)
    } finally {
      for (const node of movers) node.visible = true
    }
    stale = false
  }

  function sun(light: T.Camera, target: T.WebGLRenderTarget) {
    sort()
    if (stale) drawStills(light, target)
    renderer.copyTextureToTexture(saved!.depthTexture!, target.depthTexture!)
    renderer.setRenderTarget(target)
    const { autoClear } = renderer
    try {
      renderer.autoClear = false
      render(movers, light)
    } finally {
      renderer.autoClear = autoClear
    }
  }

  // 同じ形をまとめて描く部品は、1 つでも範囲に入ると駅じゅうの分が描かれる。範囲に入る分だけを写す。
  function near(light: T.OrthographicCamera) {
    center.setFromMatrixPosition(light.matrixWorld)
    if (!picked || center.distanceTo(pickedAt) > slack) {
      view.extractRotation(light.matrixWorld).transpose()
      pickedAt.copy(center)
      center.applyMatrix4(view)
      picked = pick(light)
    }
    render([...picked, ...movers], light)
  }

  function pick(light: T.OrthographicCamera) {
    const low = [light.left, light.bottom, -light.far]
    const high = [light.right, light.top, -light.near]
    for (let axis = 0; axis < 3; axis++) {
      const at = center.getComponent(axis)
      // 単精度の丸めで、縁に接する部品を落とさない。
      low[axis] += at - slack - 0.01
      high[axis] += at + slack + 0.01
    }
    const [x0, y0, z0] = low,
      [x1, y1, z1] = high
    const parts: T.Object3D[] = []
    for (const still of stills) {
      const b = (still.bounds ??= boundsOf(still, view))
      let count = 0
      for (let i = 0; i < still.count; i++) {
        const k = i * 6
        if (
          b[k] > x1 ||
          b[k + 3] < x0 ||
          b[k + 1] > y1 ||
          b[k + 4] < y0 ||
          b[k + 2] > z1 ||
          b[k + 5] < z0
        )
          continue
        const { copies } = still
        if (copies) {
          const copy = (still.near ??= copyOf(copies)) as T.InstancedMesh
          const from = copies.instanceMatrix.array
          const to = copy.instanceMatrix.array
          for (let n = 0; n < 16; n++) to[count * 16 + n] = from[i * 16 + n]
        }
        count++
      }
      if (!count) continue
      const { node, near } = still
      if (near instanceof T.InstancedMesh) {
        near.count = count
        near.instanceMatrix.clearUpdateRanges()
        near.instanceMatrix.addUpdateRange(0, count * 16)
        near.instanceMatrix.needsUpdate = true
        parts.push(near)
      } else parts.push((still.near ??= plain(node)))
    }
    return parts
  }

  return { sun, near }
}
export type ShadowSaving = ReturnType<typeof shadowSaving>

function plain(node: Solid) {
  if (!(node instanceof T.Mesh)) return node
  const copy = new T.Mesh(node.geometry, node.material)
  copy.matrixWorld = node.matrixWorld
  copy.frustumCulled = false
  return copy
}

function copyOf(node: T.InstancedMesh) {
  const copy = new T.InstancedMesh(node.geometry, node.material, node.count)
  copy.instanceMatrix.setUsage(T.DynamicDrawUsage)
  // 同じ頂点シェーダーになるように、色の有無もそろえる。奥行きだけを描くので、色は使われない。
  copy.instanceColor = node.instanceColor
  copy.matrixWorld = node.matrixWorld
  copy.frustumCulled = false
  return copy
}
