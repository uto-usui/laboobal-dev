import * as T from 'three'
import atlas from './assets/west-print.ktx2?url'
import cells from './assets/west-print.json'
import { passengerDecoder } from './people/decoder'
import { height } from './layout'

// 店名、献立、階段と北の掲示を同じ KTX2 と一つの描画命令で扱う。文字は普通の書体。
export function westPrint(scene: T.Scene) {
  const size = 1536
  const vertices: number[] = [],
    uv: number[] = [],
    tones: number[] = [],
    indices: number[] = []
  function face(x: number, z: number, dir: -1 | 1) {
    return (
      key: keyof typeof cells,
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      brightness = 1,
      depth = 0,
      pitch = 0,
      spin = 0,
      rows: readonly [number, number] = [0, 1],
    ) => {
      const [left, top, width, tall] = cells[key]
      const layers = depth ? 8 : 1
      for (let i = 0; i < layers; i++) {
        const at = vertices.length / 3
        const tone = i ? brightness * 0.18 : brightness
        // 紙はラックに差した下端と上端の間を手前へ反らせる。
        const sheet = key.startsWith('flyer')
        const segments = sheet ? 6 : 1
        for (let row = 0; row <= segments; row++) {
          const b = row / segments
          const bow = sheet ? 0.008 * Math.sin(Math.PI * b) : 0
          for (const a of [0, 1]) {
            const dx = w * (a - 0.5),
              dy = h * (b - 0.5)
            const dz = v - (i * depth) / layers
            const normal = dy * Math.sin(pitch) + bow
            vertices.push(
              x + dir * (u + dx * Math.cos(spin) + normal * Math.sin(spin)),
              height + y + dy * Math.cos(pitch),
              z + dir * (dz + normal * Math.cos(spin) - dx * Math.sin(spin)),
            )
            uv.push(
              (left + 2 + a * (width - 4)) / size,
              (top + 2 + (rows[1] + b * (rows[0] - rows[1])) * (tall - 4)) /
                size,
            )
            tones.push(tone, tone, tone)
          }
          if (row) {
            const k = at + 2 * row
            indices.push(k - 2, k - 1, k + 1, k - 2, k + 1, k)
          }
        }
      }
    }
  }
  function finish() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(tones, 3))
    geo.setIndex(indices)
    const decoder = passengerDecoder()
    decoder
      .texture(atlas)
      .then((map) => {
        map.anisotropy = 4
        scene.add(
          new T.Mesh(
            geo,
            new T.MeshBasicMaterial({
              map,
              vertexColors: true,
              alphaTest: 0.45,
            }),
          ),
        )
      })
      .catch(() => geo.dispose())
      .finally(decoder.dispose)
  }
  return { face, finish }
}
export type Prints = ReturnType<typeof westPrint>
export type Print = ReturnType<Prints['face']>
