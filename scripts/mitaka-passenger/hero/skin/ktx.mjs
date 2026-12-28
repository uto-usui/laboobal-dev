// 主人公の KTX2 の画像を PPM に直す。node ktx.mjs <画像.ktx2...>
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, parse } from 'node:path'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const path = require.resolve(
  'three/examples/jsm/libs/basis/basis_transcoder.js',
)
// three は ES モジュールとして配られているので、このファイルだけ CommonJS として読む。
const module = { exports: {} }
vm.runInThisContext(
  `(function(module,exports,require,__dirname,__filename){${readFileSync(path, 'utf8')}\n})`,
)(module, module.exports, require, '', path)
const basis = await module.exports({
  wasmBinary: readFileSync(path.replace('.js', '.wasm')),
})
basis.initializeBasis()
const rgba32 = 13

for (const input of process.argv.slice(2)) {
  const file = new basis.KTX2File(new Uint8Array(readFileSync(input)))
  if (!file.isValid() || !file.startTranscoding())
    throw new Error(`KTX2 として読めません（${input}）`)
  const width = file.getWidth()
  const height = file.getHeight()
  const pixels = new Uint8Array(
    file.getImageTranscodedSizeInBytes(0, 0, 0, rgba32),
  )
  if (!file.transcodeImage(pixels, 0, 0, 0, rgba32, 0, -1, -1))
    throw new Error(`画素に直せません（${input}）`)
  const { dir, name } = parse(input)
  const output = join(dir, `${name}.ppm`)
  const rgb = pixels.filter((_, i) => i % 4 < 3)
  writeFileSync(
    output,
    Buffer.concat([Buffer.from(`P6 ${width} ${height} 255\n`), rgb]),
  )
  console.log(output, width, height)
  file.close()
  file.delete()
}
