import type { Vector4 } from 'three'
import { outsideGlass } from './daylight'
import type { Models } from './models'
import { width, depth, exitMat, type Room, type Piece } from './rooms'
import { pot, bicycle, produce, threshold, fishTray } from './storefront'
import { heading } from './street'

const wood = 0xb47148,
  light = 0xffdb91,
  cream = 0xffefce,
  dark = 0x385969,
  teal = 0x388e89
const colors = [0xdb7349, 0x469485, 0xeeb442, 0x567ea6, 0xfff3d7]

export function visitor(
  { place }: Models,
  c: number,
  apron: boolean,
  seed: number,
) {
  const hair = [0x5c3830, 0xa75433, 0x3a3440, 0x895132][seed % 4]
  const skin = [0xffbe86, 0xd39263, 0xffcc97][(seed >>> 8) % 3]
  for (const s of [-1, 1]) {
    place('tube', dark, s * 0.15, 0.37, 0, 0.22, 0.62, 0.22)
    place('egg', 0x50353a, s * 0.15, 0.127, 0.061, 0.32, 0.26, 0.44)
    place('egg', skin, s * 0.394, 0.92, 0.074, 0.24, 0.41, 0.24)
  }
  place('egg', c, 0, 0.91, 0, 0.82, 0.92, 0.69)
  if (apron) place('bevel', cream, 0, 0.91, 0.31, 0.56, 0.61, 0.12)
  place('egg', hair, 0, 1.55, -0.066, 1.02, 0.97, 0.98)
  place('egg', skin, 0, 1.46, 0.115, 0.92, 0.85, 0.87)
  for (const s of [-1, 1])
    place('egg', 0x352834, 0.18 * s, 1.49, 0.515, 0.077, 0.116, 0.055)
  if (apron || (seed >>> 4) % 2) {
    place('tube', c, 0, 1.89, 0, 1.07, 0.173, 1.06)
    place('egg', c, 0, 1.99, 0, 0.96, 0.34, 0.96)
  } else place('egg', hair, 0.22, 1.91, -0.32, 0.48, 0.48, 0.48)
}
function furniture(m: Models, o: Piece, room: Room) {
  const { place, contact } = m
  const { w, d, h, color: c } = o
  m.at(o.x, 0, o.z, o.a)
  contact(0, 0, w * 1.35, d * 1.35, 0.033)
  switch (o.kind) {
    case 'clerk':
      visitor(m, c, room.door.kind !== 'house', room.door.seed)
      break
    case 'mat':
      place('slab', c, 0, 0.012, 0, w, 0.043, d)
      for (const s of [-1, 1])
        place(
          'box',
          cream,
          0,
          0.037,
          s * (d / 2 - 0.21),
          w - 0.32,
          0.008,
          0.059,
        )
      break
    case 'plant':
      pot(m, 0, 0, 0, c, w)
      break
    case 'seat':
      place('tube', wood, 0, 0.29, 0, 0.26, 0.55, 0.26)
      place('tube', c, 0, 0.54, 0, w, 0.15, w)
      break
    case 'lamp': {
      const glow = room.lit.has(o)
      place('tube', dark, 0, 0.078, 0, 0.62, 0.153, 0.62)
      place('tube', wood, 0, 1.23, 0, 0.089, 2.32, 0.089)
      place('cone', glow ? 0xffdc84 : c, 0, 2.19, 0, 1.18, 0.76, 1.18, Math.PI)
      place(
        glow ? 'glow' : 'egg',
        glow ? 0xffd27a : light,
        0,
        1.87,
        0,
        0.42,
        0.38,
        0.42,
      )
      if (glow) place('halo', 0xffa850, 0, 0.05, 0, 5, 1, 5)
      break
    }
    case 'barrel':
      place('tube', wood, 0, h * 0.5, 0, w, h, w)
      for (const s of [-1, 1])
        place(
          'tube',
          dark,
          0,
          h * 0.5 + s * h * 0.29,
          0,
          w + 0.042,
          0.112,
          w + 0.042,
        )
      place('rim', cream, 0, h, 0, w, w, 0.84, Math.PI / 2)
      break
    case 'box':
      place('bevel', 0xca8651, 0, h / 2, 0, w, h, d)
      for (const s of [-1, 1])
        place('box', light, 0.31 * s * w, h / 2, 0, 0.12, h + 0.02, d + 0.01)
      place('box', cream, 0, h + 0.018, 0, 0.39, 0.025, 0.3)
      break
    case 'sofa':
      place('bevel', c, 0, 0.44, 0, w, 0.82, d)
      place('bevel', c, 0, 1.04, -0.5, w, 1.05, 0.46)
      for (const s of [-1, 1]) {
        place('bevel', c, s * (w * 0.5 - 0.19), 0.9, 0, 0.43, 0.64, d)
        place(
          'bevel',
          s > 0 ? cream : light,
          1.04 * s,
          1.15,
          -0.094,
          0.77,
          0.77,
          0.34,
          -0.2,
          0.13,
          s * 0.13,
        )
      }
      break
    case 'bed':
      place('bevel', wood, 0, 0.35, 0, w, 0.65, d)
      place('bevel', cream, 0, 0.73, 0, w, 0.31, d)
      place('bevel', c, 0, 0.88, 0.67, w + 0.022, 0.145, d - 0.93)
      place('bevel', cream, 0, 0.993, -1.31, 1.83, 0.3, 0.94)
      break
    case 'flowers':
      for (const k of [-1, 0, 1])
        pot(m, k * 0.91, 0, 0, k ? c : cream, 1.02 + 0.12 * k)
      break
    case 'cycle':
      bicycle(m, 0, 0, c)
      break
    case 'fish':
      fishTray(m)
      break
    case 'fruit':
      produce(m, -0.64, 0, 0, 0xf29345)
      produce(m, 0.64, 0, 0, 0x9aca42)
      break
    case 'shelf': {
      // 背板の小口を側板の内側に収め、側面に二色の面が重なるのを防ぐ。
      const side = 0.16
      place('box', 0x956044, 0, h / 2, -d / 2 + 0.08, w - 2 * side, h, 0.13)
      for (const k of [-1, 1])
        place('box', wood, (k * (w - side)) / 2, h / 2, 0, side, h, d)
      for (let row = 0; row <= 3; row++) {
        const y = (row * h) / 3
        place('box', wood, 0, y, 0, w, 0.122, d)
        if (row === 3) continue
        for (let i = -4; i <= 4; i++) {
          const tilt =
            room.active === o
              ? room.wobble * 0.28 * Math.sin(room.wobble * 16 + i)
              : 0
          const tone = colors[(i + 4 + row + room.door.seed) % colors.length]
          if (room.door.kind === 'cafe') {
            place(
              'tube',
              tone,
              i * w * 0.099,
              y + 0.263,
              0,
              0.315,
              0.399,
              0.32,
              tilt,
            )
            place(
              'tube',
              cream,
              i * w * 0.099,
              y + 0.483,
              0,
              0.337,
              0.058,
              0.337,
            )
          } else if (room.door.kind === 'shop') {
            const x = i * w * 0.1 + tilt * 0.42
            if (room.door.shop === 'fish') {
              place(
                'tube',
                row % 2 ? teal : dark,
                x,
                y + 0.26,
                0,
                0.31,
                0.38,
                0.31,
              )
              place('tube', light, x, y + 0.47, 0, 0.33, 0.055, 0.33)
            } else if (room.door.shop === 'flowers') {
              if (i % 2 === 0) pot(m, x, y + 0.059, 0, tone, 0.49)
            } else if (room.door.shop === 'cycle') {
              if (i % 2 === 0)
                place('spoke', dark, x, y + 0.4, 0, 0.62, 0.62, 1.36)
            } else {
              place(
                'leaf',
                [0xeea435, 0xe96b43, 0x9ebf53][row],
                x,
                y + 0.29,
                0,
                0.45,
                0.45,
                0.45,
              )
              place(
                'box',
                light,
                i * w * 0.108,
                y + 0.12,
                0.31,
                w * 0.108,
                0.16,
                0.06,
              )
            }
          } else
            place(
              'box',
              tone,
              i * w * 0.099,
              y + 0.37,
              0,
              w * 0.078,
              0.6,
              0.43,
              0,
              0,
              tilt,
            )
        }
      }
      break
    }
    case 'table':
    case 'desk':
    case 'bar':
    case 'counter':
      if (o.kind === 'bar' || o.kind === 'counter') {
        place('bevel', wood, 0, h / 2, 0, w, h, d)
        place('box', c, 0, h * 0.5, d * 0.49, w - 0.21, h * 0.67, 0.091)
      } else
        for (const i of [-1, 1])
          for (const j of [-1, 1])
            place(
              'tube',
              wood,
              i * (w / 2 - 0.18),
              h / 2,
              j * (d / 2 - 0.18),
              0.143,
              h,
              0.143,
            )
      place('bevel', 0xe6a66c, 0, h - 0.04, 0, w + 0.12, 0.14, d + 0.1)
      if (room.door.kind === 'cafe') {
        for (const s of [-1, 1]) {
          place('tube', cream, s * w * 0.26, h + 0.07, 0.07, 0.59, 0.061, 0.59)
          place('tube', cream, s * w * 0.26, h + 0.24, 0.07, 0.36, 0.32, 0.36)
          place(
            'tube',
            0x643829,
            s * w * 0.26,
            h + 0.405,
            0.07,
            0.3,
            0.012,
            0.3,
          )
          place(
            'rim',
            cream,
            s * w * 0.26 + 0.184,
            h + 0.27,
            0.07,
            0.207,
            0.2,
            0.58,
          )
        }
        if (o.kind === 'bar') {
          place('bevel', 0x577a79, 2.6, h + 0.51, -0.11, 1.08, 0.95, 0.8)
          place('box', dark, 2.6, h + 0.45, 0.31, 0.87, 0.59, 0.12)
          pot(m, -2.86, h + 0.05, 0, 0xf19566, 0.73)
        }
      } else {
        place('box', cream, -0.36, h + 0.082, 0.08, 0.82, 0.081, 0.62, 0, 0.21)
        place('box', c, -0.33, h + 0.141, 0.08, 0.84, 0.05, 0.66, 0, 0.21)
        place('tube', dark, 1, h + 0.22, -0.18, 0.33, 0.42, 0.33)
      }
      break
  }
}

export function drawRoom(m: Models, room: Room) {
  const { place, at } = m
  m.frame(room.door.angle)
  const span = room.maxX - room.minX,
    center = (room.maxX + room.minX) / 2
  const stock = room.door.kind === 'warehouse'
  const shade = stock ? 0x8f6549 : 0xca8a59
  const { seed } = room.door
  const plaster = [0xf9d8bc, 0xffe8bd, 0xbadbd0, 0xeadde3, 0xf6d999][
    (seed >>> 12) % 5
  ]
  const boards = [
    [0xe7b984, 0xeac28b],
    [0xc68d68, 0xcf9871],
    [0xedcdac, 0xf6d4ad],
    [0xdca875, 0xe5b27a],
  ][(seed >>> 10) % 4]
  at(center, 0, 0)
  place('bevel', 0x704b40, 0, -0.42, 0, span + 0.48, 0.83, depth * 2 + 0.52)
  for (let k = 0; k < 18; k++)
    place(
      'box',
      boards[k % 3 ? 0 : 1],
      0,
      -0.041,
      ((k - 8.5) * depth) / 9,
      span,
      0.085,
      depth / 9 - 0.014,
    )
  const view = heading - room.door.angle
  const glass = outsideGlass()
  function wall(
    x: number,
    z: number,
    length: number,
    rotation: number,
    showWindow: boolean,
    low = false,
  ) {
    at(x, 0, z, rotation)
    const high = !low && Math.cos(view - rotation) < 0.04
    const h = high ? 3.36 : 0.41
    const paint = stock ? 0xc9986e : plaster
    place('box', shade, 0, h, 0, length + 0.07, 0.14, 0.32)
    if (!high) {
      place('box', paint, 0, h / 2, 0, length, h, 0.24)
      return
    }
    // 幅木の端を壁より少し出し、端から見たときも面を分ける。
    place('box', shade, 0, 0.22, 0, length + 0.02, 0.36, 0.32)
    // 窓のところは本当に抜いておく。日が差し込み、桟の影ごと床に落ちる。
    const sill = 1.12,
      lintel = 2.9
    let from = -length / 2
    const fill = (a: number, b: number, low: number, top: number) =>
      place(
        'box',
        paint,
        (a + b) / 2,
        (low + top) / 2,
        0,
        b - a,
        top - low,
        0.24,
      )
    for (const s of showWindow ? [-1, 1] : []) {
      const u = length * 0.26 * s
      const along = x + u * Math.cos(rotation)
      const across = z - u * Math.sin(rotation)
      if (
        room.furniture.some(
          (o) =>
            o.kind === 'shelf' &&
            Math.abs(along - o.x) < (o.a ? 0.92 : o.w / 2 + 1.16) &&
            Math.abs(across - o.z) < (o.a ? o.w / 2 + 1.16 : 0.92),
        )
      )
        continue
      fill(from, u - 1.02, 0, h)
      fill(u - 1.02, u + 1.02, 0, sill)
      fill(u - 1.02, u + 1.02, lintel, h)
      from = u + 1.02
      for (const t of [-1, 1]) {
        place('box', teal, u + t * 1.03, 2.01, -0.08, 0.12, 1.86, 0.2)
        place('box', teal, u, 2.01 + t * 0.88, -0.08, 2.14, 0.12, 0.2)
      }
      place('sheen', glass, u, 2.01, 0.02, 2.04, 1.76, 0.03)
      place('box', cream, u, 2.01, -0.05, 0.084, 1.7, 0.07)
      place('box', cream, u, 2.04, -0.05, 1.95, 0.09, 0.07)
      place('box', wood, u, 1.08, -0.2, 2.32, 0.12, 0.42)
    }
    fill(from, length / 2, 0, h)
  }
  wall(center, -depth, span, Math.PI, true)
  wall(room.minX, 0, depth * 2, -Math.PI / 2, true)
  wall(room.maxX, 0, depth * 2, Math.PI / 2, true)
  for (const side of [-1, 1]) {
    const edge = side < 0 ? room.minX : room.maxX
    wall((edge + side) * 0.5, depth, Math.abs(edge) - 1, 0, false, true)
    if (side < 0 ? !room.left : !room.right) continue
    for (const n of [-1, 1])
      wall(
        side * width,
        (n * (depth + 1.42)) / 2,
        depth - 1.42,
        (side * Math.PI) / 2,
        false,
        true,
      )
  }
  at(0, 0, exitMat.center)
  threshold(m, 0, 0, false)
  for (const o of room.furniture) {
    m.detailLayer(o.kind === 'clerk' || o.kind === 'lamp' || o.kind === 'table')
    furniture(m, o, room)
  }
  m.detailLayer(false)
  m.frame(0)
}

/** 天井の灯り一つと、近づいて点けたランプ。 */
export function lightRoom(room: Room, slots: Vector4[]) {
  const lamps = [...room.lit]
  for (let i = 0; i < slots.length; i++) {
    const o = lamps[i - 1]
    if (i && !o) {
      slots[i].w = 0
      continue
    }
    const spot = room.spot(o?.x ?? 0, o?.z ?? 0)
    slots[i].set(spot.x, o ? 2.1 : 3.6, spot.y, o ? 1.5 : 1.7)
  }
}
