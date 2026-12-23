import { createReadStream, globSync, statSync } from 'node:fs'
import { createGunzip } from 'node:zlib'

// 圧縮した区画も、先頭の JSON チャンクを読み終えたところで止める。
// 大きな頂点バッファをビルドのたびに展開せず、外部ファイルの参照だけを拾う。
async function modelBuffers(path: string): Promise<{ uri?: string }[]> {
  const file = createReadStream(path)
  const stream = path.endsWith('.gzip') ? file.pipe(createGunzip()) : file
  const parts: Buffer[] = []
  let size = 0
  let end = 0
  try {
    for await (const part of stream) {
      parts.push(part)
      size += part.length
      if (!end && size >= 20) end = 20 + Buffer.concat(parts).readUInt32LE(12)
      if (end && size >= end)
        return JSON.parse(Buffer.concat(parts).toString('utf8', 20, end))
          .buffers
    }
    throw new Error(`Missing GLB header: ${path}`)
  } finally {
    file.destroy()
  }
}

// 地肌や乗客が共有する外部バッファは一度だけ数え、近づいたときだけ取得する
// 肌の画像（images[].extras）は含めない。
export async function loadingSize() {
  const files = globSync(
    'src/demos/mitaka-station/{people/*.glb,assets/*.{glb.gzip,ktx2},assets/passengers/*/*.{glb,bin}}',
  )
  const buffers = new Set<string>()
  let total = 0
  for (const path of files) {
    total += statSync(path).size
    if (!/\.glb(?:\.gzip)?$/.test(path)) continue
    for (const { uri } of await modelBuffers(path)) if (uri) buffers.add(uri)
  }
  for (const uri of buffers) total += statSync(`public${uri}`).size
  return total
}
