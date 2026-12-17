import { globSync, openAsBlob } from 'node:fs'

// GLB の JSON だけを開く。乗客が共有する外部バッファは一度だけ数え、
// 近づいたときだけ取得する肌の画像（images[].extras）は含めない。
export async function loadingSize() {
  const files = globSync(
    'src/demos/mitaka-station/{people/*.glb,assets/*.{glb,ktx2},assets/passengers/*/*.{glb,bin}}',
  )
  const buffers = new Set<string>()
  let total = 0
  for (const path of files) {
    const file = await openAsBlob(path)
    total += file.size
    if (!path.endsWith('.glb')) continue
    const header = new DataView(await file.slice(0, 20).arrayBuffer())
    const length = header.getUint32(12, true)
    const json = JSON.parse(await file.slice(20, 20 + length).text())
    for (const { uri } of json.buffers) if (uri) buffers.add(uri)
  }
  for (const uri of buffers) total += (await openAsBlob(`public${uri}`)).size
  return total
}
