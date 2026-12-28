import { combineAppearance } from '../../../../../scripts/mitaka-lab/appearance'
import { dress, type File } from './dress'

const files = import.meta.glob<string>(
  ['./**/cloth.bin.gzip', './**/cloth.json'],
  { query: '?url', import: 'default' },
)
// 服のメッシュの名前と、布のファイルを置くフォルダ。ファイルが無い服は、骨だけで動かす。
const garments = { Outer: '.', Jeans: './trousers' }

export async function setup() {
  const layers = await Promise.all(
    Object.entries(garments).map(([name, folder]) => {
      const pair: (File | undefined)[] = [
        files[`${folder}/cloth.bin.gzip`],
        files[`${folder}/cloth.json`],
      ]
      const [bin, json] = pair
      return bin && json ? dress(name, [bin, json]) : undefined
    }),
  )
  if (!layers.some(Boolean)) return
  return combineAppearance(...layers)
}
