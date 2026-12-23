import * as T from 'three'

export type Ring = [
  y: number,
  halfWidth: number,
  halfDepth: number,
  forward?: number,
  side?: number,
]

// 群衆は全員が同じ頂点を使う。色を差し替える部分と、金具のように色が固定の部分を分ける。
export const kinds = {
  plain: 0,
  skin: 1,
  face: 2,
  hair: 3,
  coat: 4,
  sleeve: 5,
  hood: 6,
  lapel: 7,
  shirt: 8,
  tie: 9,
  scarf: 10,
  longHair: 11,
  pants: 12,
  shoe: 13,
  strap: 14,
  bag: 15,
  placket: 16,
  skirt: 17,
  thigh: 18,
  button: 19,
  collar: 20,
  lace: 21,
  glasses: 22,
  cord: 23,
}
export type Kind = keyof typeof kinds
type Vertex = {
  x: number
  y: number
  z: number
  u: number
  v: number
  shade: number
}
type Warp = (p: Vertex, angle: number, t: number) => void

const shape = (n: number, power: number) => Math.sign(n) * Math.abs(n) ** power

// 人物の正面は +z。各関節の断面をつなぎ、縫い目や髪の流れに沿って座標を振る。
export class Model {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private details: number[] = []
  private coords: number[] = []
  private kind: Kind = 'plain'
  private roughness = 0.8
  private tint = 1

  surface(kind: Kind, roughness: number, tint = 1) {
    this.kind = kind
    this.roughness = roughness
    this.tint = tint
  }

  loft(color: number, rings: Ring[], power = 1, segments = 16, warp?: Warp) {
    const base = new T.Color(color)
    const start = this.positions.length / 3
    const last = rings.length - 1
    for (const [j, [y, w, d, z = 0, x = 0]] of rings.entries()) {
      for (let i = 0; i < segments; i++) {
        const a = (i * 2 * Math.PI) / segments
        const p = {
          x: x + w * shape(Math.sin(a), power),
          y,
          z: z + d * shape(Math.cos(a), power),
          u: i / segments,
          v: j / last,
          shade: 0.86 + (0.14 * j) / last,
        }
        warp?.(p, a, j / last)
        this.positions.push(p.x, p.y, p.z)
        this.coords.push(p.u, p.v)
        this.colors.push(base.r * p.shade, base.g * p.shade, base.b * p.shade)
        this.details.push(kinds[this.kind], this.roughness, this.tint)
        const k = start + j * segments + i
        const next = start + j * segments + ((i + 1) % segments)
        if (j > 0)
          this.indices.push(
            k - segments,
            next - segments,
            k,
            next - segments,
            next,
            k,
          )
        if (i > 0 && i < segments - 1) {
          // 生え際は水平でないため、底をふさぐと額を横切る面ができる。
          if (!j && this.kind !== 'hair' && this.kind !== 'longHair')
            this.indices.push(start, k + 1, k)
          if (j === last) this.indices.push(k - i, k, k + 1)
        }
      }
    }
  }

  oval(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    power = 1,
    segments = 12,
    steps = 8,
    warp?: Warp,
  ) {
    const rings: Ring[] = []
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI * (i / steps - 0.5)
      const r = Math.max(0.002, Math.cos(a)) ** power
      rings.push([y + h * shape(Math.sin(a), power), w * r, d * r, z, x])
    }
    this.loft(color, rings, power, segments, warp)
  }

  // 斜めの張力じわは関節近くに寄せ、平らな所には縦に落ちる緩いひだを残す。
  fabric(
    color: number,
    rings: Ring[],
    hero: boolean,
    kind: Kind,
    roughness = 0.86,
  ) {
    const torso = kind === 'coat'
    const rows: Ring[] = []
    for (let j = 1; j < rings.length; j++) {
      const from = rings[j - 1],
        to = rings[j]
      const count = Math.ceil(
        (to[0] - from[0]) / (hero ? 0.009 : torso ? 0.032 : 0.044),
      )
      for (let k = 0; k < count; k++) {
        const mix = (i: number) =>
          (from[i] ?? 0) * (1 - k / count) + ((to[i] ?? 0) * k) / count
        rows.push([mix(0), mix(1), mix(2), mix(3), mix(4)])
      }
    }
    rows.push(rings[rings.length - 1])
    this.surface(kind, roughness)
    this.loft(
      color,
      rows,
      torso ? 0.94 : 0.93,
      hero ? (torso ? 48 : 28) : torso ? 20 : 12,
      (p, a) => {
        const y = p.y
        const bend = torso ? 0.115 : kind === 'pants' ? -0.37 : -0.27
        const tension =
          Math.exp(-((y - bend) ** 2) * 105) + 0.65 * Math.exp(-(y ** 2) * 210)
        const bias =
          2.3 * Math.sin(2 * a + 7 * y) + 1.7 * Math.cos(3 * a - 9 * y)
        const diagonal = Math.sin(y * 85 + bias) * Math.sin(y * 26 + 3 * a) ** 2
        const crease = Math.sin(7 * a + 5 * y) + 0.5 * Math.sin(12 * a - 7 * y)
        const volume =
          (torso ? 0.003 : 0.002) * crease + 0.006 * diagonal * (0.24 + tension)
        p.x += Math.sin(a) * volume
        p.z += Math.cos(a) * volume
        if (torso) {
          // 腕の下は暗く、肩甲骨の上は布が左右に張る。
          const side = Math.abs(Math.sin(a))
          p.shade *=
            1 - 0.31 * side ** 5 * Math.exp(-(((y - 0.32) / 0.17) ** 2))
          p.z +=
            Math.cos(a) *
            0.012 *
            Math.sin(2 * a) ** 2 *
            Math.exp(-(((y - 0.334) / 0.085) ** 2))
        }
        p.shade *= 1 + volume * 17 - 0.18 * Math.abs(Math.sin(a)) ** 12
      },
    )
  }

  // 上着を絞ったときに、前立てやポケットだけが宙に浮かないよう一緒に動かす。
  fitJacket() {
    for (let i = 0; i < this.positions.length; i += 3) {
      const x = this.positions[i],
        y = this.positions[i + 1],
        z = this.positions[i + 2]
      const waist = Math.exp(-(((y - 0.145) / 0.129) ** 2))
      const shoulder = T.MathUtils.smoothstep(y, 0.35, 0.51)
      const chest = Math.exp(-(((y - 0.342) / 0.145) ** 2))
      const side = T.MathUtils.smoothstep(Math.abs(x), 0.045, 0.19)
      this.positions[i] *=
        0.89 -
        0.081 * waist -
        0.062 * chest +
        0.03 * (1 - T.MathUtils.smoothstep(y, -0.03, 0.095))
      // みぞおちから腰にかけて背中を反らし、肩先は胸よりも薄く、低くする。
      this.positions[i + 1] -= 0.028 * shoulder * side
      this.positions[i + 2] =
        z * (0.865 - 0.065 * waist - 0.16 * side * shoulder + 0.091 * chest) +
        0.016 * waist -
        0.016 * shoulder +
        0.004 * chest * (1 - side)
    }
  }

  finish(geometry: T.BufferGeometry) {
    for (const [name, values, size] of [
      ['position', this.positions, 3],
      ['color', this.colors, 3],
      ['detail', this.details, 3],
      ['uv', this.coords, 2],
    ] as const)
      geometry.setAttribute(name, new T.Float32BufferAttribute(values, size))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
  }
}
