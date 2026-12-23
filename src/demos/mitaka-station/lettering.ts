import * as T from 'three'
import { drinkDisplays } from './drink-display'

// 小さな表示を一枚のシートにまとめる。縦長の柱札は、横長の表示を回して描く。
export function lettering(scene: T.Object3D, rows = 16) {
  const atlas = document.createElement('canvas')
  const w = 512,
    h = 160,
    cols = 8
  atlas.width = w * cols
  atlas.height = h * rows
  const c = atlas.getContext('2d')!
  const cells = new Map<string, number>()
  const vertices: number[] = [],
    indices: number[] = [],
    uv: number[] = []
  const charcoal = '#222a2d',
    white = '#f0efe8'
  function rect(x: number, y: number, w: number, h: number, tint: string) {
    c.fillStyle = tint
    c.fillRect(x, y, w, h)
  }
  function type(
    label: string,
    x: number,
    y: number,
    size: number,
    width: number,
    tint = white,
  ) {
    c.fillStyle = tint
    c.font = `bold ${size}px system-ui,sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(label, x, y, width)
  }
  function paint(id: string, value: number) {
    rect(0, 0, w, h, white)
    if (id === 'car') {
      const n = value % 100
      const local = value >= 100
      rect(0, 0, 123, h, local ? '#edbf28' : '#d85b20')
      rect(123, 0, 389, h, charcoal)
      type(String(n), 62, 79, 92, 105, local ? charcoal : white)
      type(local ? '各駅停車　乗車口' : '中央線　乗車口', 315, 51, 43, 360)
      type(
        local ? 'Local   /   10 cars' : 'Rapid   /   12 cars',
        313,
        115,
        31,
        333,
        '#c4d4d7',
      )
    } else if (id === 'pillar') {
      rect(0, 0, w, h, '#26363b')
      type('三 鷹', 115, 74, 65, 189)
      rect(233, 15, 5, 130, white)
      type(String(value).padStart(2, '0'), 375, 77, 120, 197)
    } else if (id === 'name') {
      rect(0, 0, 50, h, '#23745b')
      for (const [i, l] of [...'みたか'].entries()) {
        c.save()
        c.translate(136 + i * 139, 77)
        c.rotate(-Math.PI / 2)
        type(l, 0, 0, 105, 130, charcoal)
        c.restore()
      }
    } else if (id === 'way') {
      rect(0, 0, w, h, '#172b34')
      type('↑', 70, 68, 100, 100, '#ffd345')
      type('改札口', 318, 49, 58, 313)
      type('Ticket Gates', 321, 119, 31, 323)
    } else if (id === 'warn') {
      rect(0, 0, w, 21, '#ebbd23')
      for (let i = 0; i < 14; i++) rect(i * 40, 0, 16, 21, charcoal)
      type('足もとにご注意ください', 256, 65, 44, 471, charcoal)
      type('WATCH YOUR STEP', 256, 125, 28, 410, '#a13b22')
    } else if (id === 'queue') {
      rect(0, 0, w, h, '#395866')
      type('▲', 61, 78, 68, 85)
      type('ここからお並びください', 308, 54, 38, 385)
      type('Please line up here', 308, 114, 29, 370)
    } else if (id === 'fire') {
      rect(0, 0, w, h, '#a31820')
      type('消  火  器', 256, 57, 70, 431)
      type('FIRE EXTINGUISHER', 256, 124, 27, 438)
    } else if (id === 'waste') {
      rect(0, 0, w, h, ['#3c7779', '#805638', '#416891'][value])
      type(['ペットボトル', 'もえるごみ', '缶・びん'][value], 256, 54, 52, 430)
      type(
        ['Plastic bottles', 'Burnable', 'Cans and bottles'][value],
        256,
        117,
        30,
        450,
      )
    } else if (id === 'ticket') {
      rect(0, 0, w, h, '#bed5d5')
      rect(0, 0, w, 31, '#185852')
      type('きっぷをお選びください', 256, 16, 19, 472)
      for (let i = 0; i < 8; i++) {
        const x = 16 + (i % 4) * 122,
          y = 40 + Math.floor(i / 4) * 56
        rect(x, y, 115, 49, '#f4f3dc')
        type(
          [
            'おとな',
            'こども',
            '乗車券',
            '入場券',
            '回数券',
            '精算',
            'のりこし',
            '案内',
          ][i],
          x + 57,
          y + 24,
          21,
          109,
          charcoal,
        )
      }
    } else if (id === 'network') {
      type('中央線　　各駅停車・快速', 256, 24, 25, 466, charcoal)
      for (const [i, label] of [
        '立川',
        '国分寺',
        '武蔵境',
        '三鷹',
        '吉祥寺',
        '中野',
        '新宿',
        '東京',
      ].entries()) {
        const x = 34 + i * 63
        if (i < 7) rect(x, 78, 63, 6, '#dd6328')
        if (i >= 3 && i < 6) rect(x, 96, 63, 6, '#e4b526')
        rect(x - 5, 70, 10, 39, charcoal)
        rect(x - 2, 73, 4, 33, white)
        type(label, x, i % 2 ? 52 : 130, 17, 63, i === 3 ? '#c42d16' : charcoal)
      }
    } else if (id === 'notice') {
      rect(0, 0, w, h, '#ebe8de')
      rect(5, 8, 12, 144, '#cc422a')
      type(
        'ホームでは黄色い線の内側でお待ちください',
        265,
        53,
        32,
        476,
        charcoal,
      )
      type('Please stand behind the yellow line', 265, 114, 24, 461, '#4b5558')
    }
  }
  function put(
    id: string,
    value: number,
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    turn: number,
    floor = false,
    vertical = false,
  ) {
    const key = `${id}:${value}`
    const index = cells.get(key) ?? cells.size
    const col = index % cols,
      row = Math.floor(index / cols)
    if (!cells.has(key)) {
      if (row >= rows) throw new Error('案内のテクスチャが不足しています')
      cells.set(key, index)
      c.setTransform(1, 0, 0, 1, col * w, row * h)
      paint(id, value)
    }
    const angle = (turn * Math.PI) / 2
    const base = vertices.length / 3
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const a = (u - 0.5) * width,
        b = (v - 0.5) * depth
      vertices.push(
        x + a * Math.cos(angle) - (floor ? b * Math.sin(angle) : 0),
        y + (floor ? 0 : b),
        z - a * Math.sin(angle) - (floor ? b * Math.cos(angle) : 0),
      )
      uv.push(
        (col + 0.006 + (vertical ? 1 - v : u) * 0.988) / cols,
        1 - (row + 0.016 + (vertical ? 1 - u : 1 - v) * 0.968) / rows,
      )
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  function finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(indices)
    const map = new T.CanvasTexture(atlas)
    map.anisotropy = 8
    map.colorSpace = T.SRGBColorSpace
    scene.add(new T.Mesh(g, new T.MeshBasicMaterial({ map, color: 0xc6c5bd })))
  }
  let add: ReturnType<typeof drinkDisplays> | undefined
  const drinks = (block: Parameters<ReturnType<typeof drinkDisplays>>[0]) => {
    add ??= drinkDisplays(scene)
    add(block)
  }
  return { put: Object.assign(put, { drinks }), finish }
}
export type Label = ReturnType<typeof lettering>['put']
