import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
export function hash(data) {
  return createHash('sha256').update(data).digest('hex').slice(0, 20)
}
export function encodeImage(image, data, cache) {
  // 束番号は色ではない。1画素の差で別の束になるので原寸の整数を残す。
  if (image.name === 'Strands-ID') return data
  const strands = image.name.startsWith('Strands')
  // 顔の色と毛穴は UASTC、粗さだけ ETC1S にする。
  const color =
    strands || /^(Complexion|SkinGloss|Iris|TweedCloth)/.test(image.name)
  const options = [
    '-ktx2',
    // 毛流れのマップは色や透明度を含まない。流れが連続する領域を優先して圧縮する。
    ...(image.name === 'BundleFlow' ? ['-uastc_rdo_l', '0.38'] : []),
    ...(strands ? ['-uastc_rdo_l', '0.45'] : []),
    '-mipmap',
    '-mip_filter',
    'box',
    ...(color ? ['-mip_srgb'] : ['-linear', '-mip_linear']),
    ...(/Roughness/.test(image.name)
      ? ['-q', '212']
      : ['-uastc', '-uastc_level', '2', '-ktx2_zstandard_level', '15']),
  ]
  const prefix = join(cache, `${hash(data)}-${hash(options.join(' '))}`)
  const output = `${prefix}.ktx2`
  if (!existsSync(output)) {
    console.log('Basis', image.name)
    writeFileSync(`${prefix}.png`, data)
    execFileSync(process.env.BASISU ?? 'basisu', [
      ...options,
      '-file',
      `${prefix}.png`,
      '-output_file',
      output,
    ])
  }
  const bytes = readFileSync(output)
  assert.equal(bytes.toString('ascii', 1, 7), 'KTX 20')
  return bytes
}
export function pack() {
  const offsets = new Map(),
    buffers = []
  let length = 0
  return {
    append(bytes, id) {
      if (id && offsets.has(id)) return offsets.get(id)
      const start = length
      if (id) offsets.set(id, start)
      const pad = Buffer.alloc(-bytes.length & 3)
      buffers.push(bytes, pad)
      length += bytes.length + pad.length
      return start
    },
    finish: () => Buffer.concat(buffers),
  }
}
export function glb(doc, binary) {
  const json = Buffer.from(JSON.stringify(doc))
  const padded = (json.length + 3) & ~3
  const result = Buffer.alloc(28 + padded + binary.length, 32)
  result.write('glTF')
  result.writeUInt32LE(2, 4)
  result.writeUInt32LE(result.length, 8)
  result.writeUInt32LE(padded, 12)
  result.write('JSON', 16)
  json.copy(result, 20)
  result.writeUInt32LE(binary.length, 20 + padded)
  result.write('BIN\0', 24 + padded)
  binary.copy(result, 28 + padded)
  return result
}
