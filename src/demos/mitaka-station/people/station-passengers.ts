import manifest from '../assets/passengers/index.json'
import { passengers } from '../passengers'
import { planOutfits, type Part } from './outfit'
import { loadWardrobe } from './wardrobe-loader'

// ビルド後も部品名からハッシュ付きの URL を引く。ここでは URL だけを集める。
const urls = import.meta.glob<string>('../assets/passengers/*/*.{glb,bin}', {
  eager: true,
  query: '?url',
  import: 'default',
})

export async function loadStationPassengers(count = passengers().length) {
  const library = await loadWardrobe(manifest as Part[], (path) => {
    const url = urls[`../assets/passengers/${path}`]
    if (!url) throw new Error(`Missing part: ${path}`)
    return new URL(url, document.baseURI)
  })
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
          ? library.base()
          : library.create(outfits[id], seed, fitting)
      },
      dispose: library.dispose,
    }
  } catch (error) {
    await library.dispose()
    throw error
  }
}
