import * as T from 'three'

const width = 2048,
  height = 1024
// strands.py が濃淡を割った値と、毛の色。
const tone = 1.35
const base = [0.018, 0.0163, 0.0165]

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const srgb = (v: number) =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055

/** 縦に 4 枚積んだ白黒画像から、色と不透明度、毛の向きと重なりの 2 枚を作る。 */
export async function strandTextures(blob: Blob) {
  const image = await createImageBitmap(blob, { colorSpaceConversion: 'none' })
  const canvas = new OffscreenCanvas(width, height * 4)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(image, 0, 0)
  image.close()
  const source = context.getImageData(0, 0, width, height * 4).data
  const size = width * height
  const color = new Uint8Array(size * 4),
    flow = new Uint8Array(size * 4)
  const levels = Array.from({ length: 256 }, (_, i) => srgb(i / 255))
  const encode = (v: number) => {
    const i = Math.min(1, v) * 255
    const low = Math.floor(i)
    const high = Math.min(255, low + 1)
    return levels[low] + (levels[high] - levels[low]) * (i - low)
  }
  for (let y = 0; y < height; y++) {
    const along = 1 - y / (height - 1)
    const shade =
      (0.36 + 0.64 * smooth(0, 0.5, along)) *
      (1 + 0.35 * smooth(0.55, 1, along)) *
      tone
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const light = source[i * 4] / 255,
        alpha = source[(i + size) * 4] / 255,
        turn = source[(i + size * 2) * 4] / 255,
        over = source[(i + size * 3) * 4] / 255
      for (let c = 0; c < 3; c++)
        color[i * 4 + c] = encode(base[c] * light * shade) * 255 + 0.5
      color[i * 4 + 3] = alpha * 255
      const across = turn * 2 - 1
      flow[i * 4] = turn * 255
      flow[i * 4 + 1] =
        (Math.sqrt(Math.max(0, 1 - across * across)) * 0.5 + 0.5) * 255
      flow[i * 4 + 2] = over * 255
      flow[i * 4 + 3] = (0.18 + 0.82 * along) * (0.65 + 0.35 * over) * 255
    }
  }
  return [color, flow].map((data, i) => {
    const map = new T.DataTexture(data, width, height)
    map.colorSpace = i ? T.NoColorSpace : T.SRGBColorSpace
    map.minFilter = T.LinearMipmapLinearFilter
    map.magFilter = T.LinearFilter
    map.generateMipmaps = true
    map.anisotropy = 8
    map.needsUpdate = true
    return map
  })
}
