import { wayfinding } from './wayfinding'
import * as T from 'three'
import { islands } from './layout'

const ink = '#122334'
const white = '#fffcf1'
const yellow = '#ffcd45'
const orange = '#fa7129'

export function line(z: number) {
  const i = islands.indexOf(z)
  const first = 5 - 2 * i
  return {
    first,
    pair: `${first}・${first + 1}`,
    heading: ['新宿・東京方面', '立川・高尾方面', '新宿・千葉方面'][i],
    english: [
      'Shinjuku  /  Tokyo',
      'Tachikawa  /  Takao',
      'Shinjuku  /  Chiba',
    ][i],
    type: i === 2 ? '各駅停車' : '快速',
    color: i === 2 ? yellow : orange,
  }
}

// 案内板の面はすべて同じテクスチャから切り出し、まとめて描く。
export function createSigns(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  const w = 768,
    h = 156,
    rows = 14
  canvas.width = w * 4
  canvas.height = h * rows
  const ctx = canvas.getContext('2d')!
  const cells = new Map<string, number>()
  const vertices: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  function rect(
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
  ) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, width, height)
  }
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = white,
    weight = 600,
  ) {
    ctx.fillStyle = color
    ctx.font = `${weight} ${size}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(value, x, y, width)
  }
  function draw(id: string, z: number) {
    const l = line(z)
    rect(0, 0, w, h, ink)
    if (wayfinding(ctx, id, z)) return
    if (id === 'season') {
      const night = z < 0
      const gradient = ctx.createLinearGradient(0, 0, 0, h)
      gradient.addColorStop(0, night ? '#113056' : '#cd5933')
      gradient.addColorStop(1, night ? '#74abb5' : '#efb06f')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#ffedba'
      ctx.beginPath()
      ctx.ellipse(445, 60, 138, 25, 0, 0, Math.PI * 2)
      ctx.fill()
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#b89483', '#4f7381', '#122f41'][i]
        ctx.beginPath()
        ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += 8) {
          const q = x * 0.014 + i * 7 + z * 4.7
          ctx.lineTo(
            x,
            92 +
              i * 22 +
              Math.sin(q) * 10 +
              Math.cos(q * 2.35) * 3 +
              Math.sin(q * 9) * 1.22,
          )
        }
        ctx.lineTo(w, h)
        ctx.fill()
      }
      for (let i = 0; i < 12; i++) {
        const x = 100 + ((i * 149 + Math.abs(z) * 89) % 510)
        const y = 14 + ((i * 31) % 58)
        ctx.strokeStyle = night ? '#eedbbc' : '#452f3d'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(x - 25, y - 2)
        ctx.quadraticCurveTo(x - 12, y - 2, x, y + 3)
        ctx.quadraticCurveTo(x + 10, y - 3, x + 23, y - 4)
        ctx.stroke()
      }
    } else if (id === 'odd' || id === 'even') {
      const left = id === 'even'
      rect(0, 0, w, h, '#424649')
      rect(left ? 234 : 515, 6, 27, 145, l.color)
      text(String(l.first + (left ? 1 : 0)), left ? 114 : 654, 75, 122, 169)
      text(l.heading, left ? 507 : 259, 48, 54, 446)
      text(l.english, left ? 507 : 259, 111, 32, 441, white, 400)
    } else if (id === 'landing') {
      text(`← ${l.first + 1}`, 109, 76, 89, 188, l.color)
      text(l.type, 384, 47, 40, 310)
      text(l.heading, 384, 109, 37, 321)
      text(`${l.first} →`, 660, 76, 89, 188, l.color)
    } else if (id === 'station') {
      rect(0, 0, w, h, white)
      text('三　鷹', 384, 46, 59, 300, ink)
      text('M I T A K A', 384, 111, 26, 300, ink)
      rect(0, 139, w, 17, '#15753b')
      text(z === 19 ? '始発' : '武蔵境', 110, 91, 34, 205, ink)
      text('吉祥寺', 658, 91, 34, 205, ink)
    } else if (id === 'up') {
      rect(0, 0, w, h, yellow)
      text('↑　出口', 384, 52, 56, 480, ink)
      text('Exit', 384, 116, 34, 280, ink)
    } else {
      text(id, 384, 74, 74, 700)
    }
  }
  // 向きは +z を基準にした90度単位。東向きに歩いて読む面は -1。
  function sign(
    id: string,
    zLine: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    turn: number,
    gain = 1,
    ceiling = false,
  ) {
    const key = `${id}/${id === 'up' ? 0 : zLine}`
    const cell = cells.get(key) ?? cells.size
    const col = cell % 4,
      row = Math.floor(cell / 4)
    if (!cells.has(key)) {
      if (row >= rows) throw new Error('案内板のテクスチャが不足しています')
      cells.set(key, cell)
      ctx.setTransform(1, 0, 0, 1, w * col, h * row)
      draw(id, zLine)
    }
    const base = vertices.length / 3
    const angle = (turn * Math.PI) / 2
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const side = (u - 0.5) * width
      const rise = (v - 0.5) * height
      vertices.push(
        x + side * Math.cos(angle),
        y + (ceiling ? 0 : rise),
        z - side * Math.sin(angle) + (ceiling ? rise : 0),
      )
      colors.push(gain, gain, gain)
      // 縦看板も長辺に768画素を使い、縦書きの文字がつぶれないようにする。
      const [across, down] = id === 'tempura' ? [1 - v, 1 - u] : [u, 1 - v]
      uv.push(
        (col + 0.005 + across * 0.99) / 4,
        1 - (row + 0.015 + down * 0.97) / rows,
      )
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indices)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    scene.add(
      new T.Mesh(
        geometry,
        new T.MeshBasicMaterial({ map, vertexColors: true }),
      ),
    )
  }
  return { sign, finish }
}
export type Sign = ReturnType<typeof createSigns>['sign']
