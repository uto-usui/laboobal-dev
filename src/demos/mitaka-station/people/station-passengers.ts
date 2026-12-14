import manifest from '../assets/passengers/index.json'
import { passengers } from '../passengers'
import { planOutfits, type Part } from './outfit'
import { loadPassenger } from './passenger'
import { loadWardrobe } from './wardrobe-loader'

// ビルド後も部品名からハッシュ付きの URL を引く。ここでは URL だけを集める。
const urls = import.meta.glob<string>('../assets/passengers/*/*.{glb,bin}', {
  eager: true,
  query: '?url',
  import: 'default',
})

export async function loadStationPassengers(count = passengers().length) {
  const wardrobe = loadWardrobe(manifest as Part[], (path) => {
    const url = urls[`../assets/passengers/${path}`]
    if (!url) throw new Error(`Missing part: ${path}`)
    return new URL(url, document.baseURI)
  })
  // 乗客の基準体と主人公を並行で読み、どちらかの失敗時にも他方のGPU資源を残さない。
  const [base, player] = await Promise.allSettled([wardrobe, loadPassenger()])
  if (base.status === 'rejected') {
    if (player.status === 'fulfilled') player.value.dispose()
    throw base.reason
  }
  const library = base.value
  if (player.status === 'rejected') {
    await library.dispose()
    throw player.reason
  }
  const hero = player.value
  const dispose = () => {
    hero.dispose()
    return library.dispose()
  }
  try {
    const outfits = Array.from({ length: Math.ceil(count / 100) }, (_, block) =>
      planOutfits(library.parts, block),
    )
      .flat()
      .slice(0, count)
    await library.prepare(outfits)
    return {
      outfits,
      create(seed = 0, id?: number, fitting?: (() => void)[]) {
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
