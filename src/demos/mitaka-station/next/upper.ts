import type * as T from 'three'
import { standIn } from '../reflection'
import names from './upper.json'

// ホームからは床に隠れて写らない、上の階の部品を描かない。
// 一覧は scripts/mitaka-light/upper.mjs で作る。一覧に無い部品は、いつも描く。
export function upperHidden(
  scene: T.Scene,
  ready: Promise<unknown>,
  onPlatform: () => boolean,
) {
  const parts: T.Object3D[] = []
  const collect = () => {
    const found: T.Object3D[] = []
    // 簡易表示は、すべての区画を読み込めると外れる。残っていれば、遮る物の形が一覧を作ったときと違う。
    let changed = false
    scene.traverse((node) => {
      if (standIn.has(node)) changed = true
    })
    for (const [site, leaves] of Object.entries(names)) {
      const nodes = new Map<string, T.Object3D[]>(
        leaves.map((leaf) => [leaf, []]),
      )
      for (const root of scene.children)
        if (root.name === site)
          root.traverse((node) => {
            nodes.get(node.name)?.push(node)
          })
      for (const same of nodes.values()) {
        if (same.length !== 1) changed = true
        found.push(...same)
      }
    }
    if (changed)
      console.warn('上の階の部品が一覧と合わないので、すべて描きます')
    else parts.push(...found)
  }
  ready.then(collect, () => {})
  // 影と反射には要るので、画面の絵を描く間だけ外す。
  return (camera: T.Camera, draw: () => void) => {
    if (!onPlatform() || camera.position.y > 4) return draw()
    const masks = parts.map((node) => node.layers.mask)
    for (const node of parts) node.layers.mask = 0
    try {
      draw()
    } finally {
      parts.forEach((node, i) => {
        node.layers.mask = masks[i]
      })
    }
  }
}
