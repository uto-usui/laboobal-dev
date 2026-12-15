import manifest from '../assets/passengers/index.json'
import { passengers } from '../passengers'
import { planOutfits, type Part } from './outfit'
import { loadPassenger, loadPassengerRig } from './passenger'
import blue from './sheet18.glb?url'
import dress from './sheet33.glb?url'
import knit from './sheet35.glb?url'
import { loadWardrobe } from './wardrobe-loader'

// ビルド後も部品名からハッシュ付きの URL を引く。ここでは URL だけを集める。
const urls = import.meta.glob<string>('../assets/passengers/*/*.{glb,bin}', {
  eager: true,
  query: '?url',
  import: 'default',
})

// 番号を保ったまま通常の配役を先に決め、選ばれた経路だけ専用モデルにする。
const order = passengers().map((p) => p.sheet)
const cast = {
  18: { url: blue, scale: 1 },
  33: { url: dress, scale: 0.96 },
  35: { url: knit, scale: 0.955 },
}

export async function loadStationPassengers(count = order.length) {
  const wardrobe = loadWardrobe(manifest as Part[], (path) => {
    const url = urls[`../assets/passengers/${path}`]
    if (!url) throw new Error(`Missing part: ${path}`)
    return new URL(url, document.baseURI)
  })
  // 専用のモデルが取得できない場合だけ、同じ経路を通常の乗客に任せる。
  const assigned = [
    ...new Set(order.slice(0, count).filter((id) => id !== undefined)),
  ]
  const [base, player, ...models] = await Promise.allSettled([
    wardrobe,
    loadPassenger(),
    ...assigned.map((id) => loadPassengerRig(cast[id].url)),
  ] as const)
  const rigs = new Map<number, Awaited<ReturnType<typeof loadPassengerRig>>>()
  models.forEach((result, i) => {
    if (result.status === 'fulfilled') rigs.set(assigned[i], result.value)
  })
  const release = () => {
    for (const rig of rigs.values()) rig.dispose()
  }
  if (base.status === 'rejected') {
    release()
    if (player.status === 'fulfilled') player.value.dispose()
    throw base.reason
  }
  const library = base.value
  if (player.status === 'rejected') {
    release()
    await library.dispose()
    throw player.reason
  }
  const hero = player.value
  const dispose = () => {
    release()
    hero.dispose()
    return library.dispose()
  }
  try {
    const outfits = Array.from({ length: Math.ceil(count / 100) }, (_, block) =>
      planOutfits(library.parts, block),
    )
      .flat()
      .slice(0, count)
    await library.prepare(outfits.filter((_, i) => !rigs.has(order[i] ?? -1)))
    return {
      outfits,
      create(seed = 0, id?: number, fitting?: (() => void)[]) {
        const role = id === undefined ? undefined : order[id]
        if (role) {
          const rig = rigs.get(role)
          if (rig) return rig.create(seed, { scale: cast[role].scale })
        }
        return id === undefined
          ? hero.create(seed)
          : library.create(outfits[id], seed, fitting)
      },
      dispose,
    }
  } catch (error) {
    await dispose()
    throw error
  }
}
