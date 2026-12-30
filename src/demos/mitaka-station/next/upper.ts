import type * as T from 'three'
import names from './upper.json'

// ホームからは床に隠れて 1 画素も写らない、上の階の部品を描かない。
// 一覧は scripts/mitaka-light/upper.mjs で作る。一覧に無い部品は、いつも描く。
export function upperHidden(
  scene: T.Scene,
  ready: Promise<unknown>,
  onPlatform: () => boolean,
) {
  const parts: T.Object3D[] = []
  const collect = () => {
    const found: T.Object3D[] = []
    let expected = 0
    for (const [site, leaves] of Object.entries(names)) {
      expected += leaves.length
      const wanted = new Set(leaves)
      for (const root of scene.children)
        if (root.name === site)
          root.traverse((node) => {
            if (wanted.has(node.name)) found.push(node)
          })
    }
    // 読み込めなかった区画や、同じ名前の部品があると、写る物が一覧を作ったときと変わる。
    if (found.length === expected && scene.getObjectByName('platform'))
      parts.push(...found)
    else
      console.warn(
        `上の階の部品が一覧と合わないので、すべて描きます（${found.length}/${expected}）`,
      )
  }
  ready.then(collect, () => {})
  // 階段を降りた直後のコマは、階段の上の位置との間を描いている。
  let settled = 0
  // 影と反射には要るので、画面の絵を描く間だけ外す。
  return (camera: T.Camera, draw: () => void) => {
    settled = onPlatform() ? settled + 1 : 0
    if (settled < 8 || camera.position.y > 4) return draw()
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
