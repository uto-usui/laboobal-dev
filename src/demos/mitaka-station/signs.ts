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
    h = 156
  canvas.width = w * 4
  canvas.height = h * 12
  const ctx = canvas.getContext('2d')!
  const cells = new Map<string, number>()
  const vertices: number[] = [],
    uv: number[] = [],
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
    if (id === 'route') {
      rect(0, 0, 13, h, l.color)
      text(l.pair, 141, 74, 103, 220)
      rect(274, 20, 2, 116, '#8494a1')
      text(l.heading, 474, 56, 47, 340)
      text(l.english, 474, 115, 26, 340, '#bed3e1', 500)
      text('↓', 695, 74, 96, 120, l.color)
    } else if (id === 'landing') {
      text(`← ${l.first + 1}`, 109, 76, 89, 188, l.color)
      text(l.type, 384, 47, 40, 310)
      text(l.heading, 384, 109, 37, 321)
      text(`${l.first} →`, 660, 76, 89, 188, l.color)
    } else if (id === 'guide') {
      for (const [i, n] of islands.entries()) {
        const a = line(n)
        const x = i * 256
        rect(x + 1, 0, 254, 9, a.color)
        text(['↖', '↑', '↗'][i], x + 43, 58, 54, 72, a.color)
        text(a.pair, x + 160, 55, 66, 158)
        text(a.heading, x + 128, 122, 28, 240)
        rect(x, 22, 1, 112, '#738490')
      }
    } else if (id === 'station') {
      rect(0, 0, w, h, white)
      text('三　鷹', 384, 46, 59, 300, ink)
      text('M I T A K A', 384, 111, 26, 300, ink)
      rect(0, 139, w, 17, l.color)
      text(z === 19 ? '始発' : '武蔵境', 110, 91, 34, 205, ink)
      text('吉祥寺', 658, 91, 34, 205, ink)
    } else if (id === 'exit' || id === 'ic' || id === 'up') {
      rect(0, 0, w, h, yellow)
      text(
        id === 'ic'
          ? 'IC 専用改札'
          : id === 'exit'
            ? '南口   ←     改札口     →   北口'
            : '↑   改札口',
        w / 2,
        53,
        57,
        720,
        ink,
      )
      text(
        id === 'ic'
          ? 'IC cards only'
          : id === 'exit'
            ? 'South Exit            Ticket Gates            North Exit'
            : 'Ticket Gates',
        w / 2,
        119,
        29,
        710,
        ink,
      )
    } else if (id === 'elevator') {
      text('↕   エレベーター    Elevator', 384, 78, 46, 708)
    } else if (id === 'book' || id === 'coffee') {
      const cafe = id === 'coffee'
      rect(0, 0, w, h, cafe ? '#743d29' : '#254757')
      text(cafe ? '焙 煎 珈 琲' : '書　店', 384, 55, 57, 580)
      text(cafe ? 'C O F F E E' : 'B O O K S', 384, 121, 22, 640, '#f5d6a3')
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
  ) {
    const key = `${id}/${zLine}`
    const cell = cells.get(key) ?? cells.size
    const col = cell % 4,
      row = Math.floor(cell / 4)
    if (!cells.has(key)) {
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
      vertices.push(
        x + side * Math.cos(angle),
        y + (v - 0.5) * height,
        z - side * Math.sin(angle),
      )
      uv.push(
        (col + 0.005 + u * 0.99) / 4,
        1 - (row + 0.015 + (1 - v) * 0.97) / 12,
      )
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setIndex(indices)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    scene.add(new T.Mesh(geometry, new T.MeshBasicMaterial({ map })))
  }
  return { sign, finish }
}
export type Sign = ReturnType<typeof createSigns>['sign']
