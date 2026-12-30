import * as T from 'three'
import { standIn, transient } from '../reflection'

type Solid = T.Mesh<T.BufferGeometry, T.Material | T.Material[]>

// 動かない部品 1 つ。描いたあとに形か位置が変わったかを、保存した値と比べて調べる。
interface Still {
  node: Solid
  copies?: T.InstancedMesh
  matrix: T.Matrix4
  geometry: T.BufferGeometry
  shape: number
  poses: number
  count: number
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

// 影の絵を変えずに、毎コマ描き直す部品を減らす。奥行きだけを描くので、描く順番は結果に影響しない。
export function shadowSaving(renderer: T.WebGLRenderer, scene: T.Scene) {
  const moving = new WeakSet<T.Object3D>()
  const seen = new WeakSet<T.Object3D>()
  let stills: Still[] = []
  let movers: T.Object3D[] = []
  let lights: T.Object3D[] = []
  let saved: T.WebGLRenderTarget | undefined
  let stale = true

  renderer.domElement.addEventListener('webglcontextrestored', () => {
    saved = undefined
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
    stills = next
    stale = true
  }

  // 照明を外すと、three は照明の数が変わったとみなし、人の材質の準備を毎コマやり直す。
  function render(parts: T.Object3D[], light: T.Camera) {
    const { children, matrixWorldAutoUpdate } = scene
    try {
      scene.children = [...lights, ...parts]
      scene.matrixWorldAutoUpdate = false
      renderer.render(scene, light)
    } finally {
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

  return { sun }
}
export type ShadowSaving = ReturnType<typeof shadowSaving>
