import type { MeshPhysicalMaterial, Texture } from 'three'
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'

type Detail = { uri: string; header: number }
const sources = new WeakMap<Texture, (distance: number) => Texture>()

// 低解像度の KTX2 は下位ミップをそのまま含む。元の索引と末尾だけを足して復元する。
export function restoreLevels(
  low: ArrayBuffer,
  top: ArrayBuffer,
  header: number,
) {
  const full = new Uint8Array(low.byteLength + top.byteLength - header)
  full.set(new Uint8Array(low))
  full.set(new Uint8Array(top, 0, header))
  full.set(new Uint8Array(top, header), low.byteLength)
  return full.buffer
}

export function deferSkin(
  low: Texture,
  levels: Detail[],
  base: ArrayBuffer,
  loader: KTX2Loader,
  redraw: () => void,
) {
  let current = low
  let step = 0
  let pending = false
  let retry = 0
  const controller = new AbortController()
  const signal = controller.signal
  const maps: Texture[] = []
  async function load({ uri, header }: Detail) {
    const response = await fetch(uri, { signal })
    if (!response.ok) throw new Error('Missing detail')
    const bytes = restoreLevels(base, await response.arrayBuffer(), header)
    signal.throwIfAborted()
    // デコーダーはバッファをワーカーへ移す。次の段をつなぐ間だけ控えを取る。
    const copy = step + 1 < levels.length ? bytes.slice(0) : new ArrayBuffer(0)
    const high = await new Promise<Texture>((resolve, reject) =>
      loader.parse(bytes, resolve, reject),
    )
    if (signal.aborted) {
      high.dispose()
      return
    }
    high.name = low.name
    high.flipY = low.flipY
    high.wrapS = low.wrapS
    high.wrapT = low.wrapT
    high.colorSpace = low.colorSpace
    high.minFilter = low.minFilter
    high.magFilter = low.magFilter
    maps.push(high)
    current = high
    base = copy
    step++
    redraw()
  }
  sources.set(low, (distance) => {
    // 全員が共有する部品は段ごとに一度だけ読む。失敗時も手元の解像度で描ける。
    const limit = levels.length - step === 1 ? 1.15 : 2.7
    if (
      !pending &&
      distance < limit &&
      step < levels.length &&
      performance.now() > retry
    ) {
      pending = true
      void load(levels[step])
        .catch(() => {
          retry = performance.now() + 30000
        })
        .finally(() => {
          pending = false
        })
    }
    return current
  })
  low.addEventListener('dispose', () => {
    controller.abort()
    sources.delete(low)
    for (const map of maps) map.dispose()
  })
}

// 骨、髪のマスク、服は同じものを使い続ける。遠ざかっても読み直さない。
export function skinDetail(material: MeshPhysicalMaterial) {
  const slots = (['map', 'normalMap', 'specularColorMap'] as const).flatMap(
    (key) => {
      const map = material[key]
      const source = map && sources.get(map)
      return source
        ? [
            (distance: number) => {
              material[key] = source(distance)
            },
          ]
        : []
    },
  )
  if (slots.length)
    return (distance: number) => {
      for (const apply of slots) apply(distance)
    }
}
