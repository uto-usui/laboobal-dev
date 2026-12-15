import * as T from 'three'
import atlas from './assets/west-print.ktx2?url'
import cells from './assets/west-print.json'
import { passengerDecoder } from './people/decoder'
import { height } from './layout'

// 店名、献立、北の掲示を同じ KTX2 と一つの描画命令で扱う。文字は普通の書体。
export function westPrint(scene: T.Scene) {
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
        for (const [a, b] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]) {
          const dx = w * (a - 0.5),
            dy = h * (b - 0.5)
          const dz = v - (i * depth) / layers
          vertices.push(
            x +
              dir *
                (u +
                  dx * Math.cos(spin) +
                  dy * Math.sin(pitch) * Math.sin(spin)),
            height + y + dy * Math.cos(pitch),
            z +
              dir *
                (dz +
                  dy * Math.sin(pitch) * Math.cos(spin) -
                  dx * Math.sin(spin)),
          )
          uv.push(
            (left + 2 + a * (width - 4)) / 1536,
            (top + 2 + rows[1 - b] * (tall - 4)) / 1024,
          )
          tones.push(tone, tone, tone)
        }
        indices.push(at, at + 1, at + 2, at, at + 2, at + 3)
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
