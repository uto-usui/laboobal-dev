import manifest from '../assets/passengers/index.json'
import { passengers } from '../passengers'
import { planOutfits, type Part } from './outfit'
import { loadPassenger, loadPassengerRig } from './passenger'
import sheetUrl from './sheet18.glb?url'
import { loadWardrobe } from './wardrobe-loader'

// ビルド後も部品名からハッシュ付きの URL を引く。ここでは URL だけを集める。
const urls = import.meta.glob<string>('../assets/passengers/*/*.{glb,bin}', {
  eager: true,
  query: '?url',
  import: 'default',
})

// 主改札から入る先頭の一人。配役を決めてから差し替え、後続の組み合わせをずらさない。
const sheetIndex = 0

export async function loadStationPassengers(count = passengers().length) {
  const wardrobe = loadWardrobe(manifest as Part[], (path) => {
    const url = urls[`../assets/passengers/${path}`]
    if (!url) throw new Error(`Missing part: ${path}`)
    return new URL(url, document.baseURI)
  })
  // 専用のモデルが取得できない場合だけ、同じ経路を通常の乗客に任せる。
  const [base, player, portrait] = await Promise.allSettled([
    wardrobe,
    loadPassenger(),
    count > sheetIndex ? loadPassengerRig(sheetUrl) : undefined,
  ])
  const sheet = portrait.status === 'fulfilled' ? portrait.value : undefined
  if (base.status === 'rejected') {
    sheet?.dispose()
    if (player.status === 'fulfilled') player.value.dispose()
    throw base.reason
  }
  const library = base.value
  if (player.status === 'rejected') {
    sheet?.dispose()
    await library.dispose()
    throw player.reason
  }
  const hero = player.value
  const dispose = () => {
    sheet?.dispose()
    hero.dispose()
    return library.dispose()
  }
  try {
    const outfits = Array.from({ length: Math.ceil(count / 100) }, (_, block) =>
      planOutfits(library.parts, block),
    )
      .flat()
      .slice(0, count)
    await library.prepare(
      sheet ? outfits.filter((_, i) => i !== sheetIndex) : outfits,
    )
    return {
      outfits,
      create(seed = 0, id?: number, fitting?: (() => void)[]) {
        if (id === sheetIndex && sheet) return sheet.create(seed, { scale: 1 })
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
