// 案内板一枚の座標は signs.ts のアトラスの一区画（768×156）。
const ink = '#24252b',
  white = '#fffef8',
  orange = '#ed5914',
  yellow = '#ffcd23',
  blue = '#0874b4'
export const localDirection = [
  '中野・新宿・西船橋・千葉方面',
  'for Nakano, Shinjuku, Nishi-Funabashi & Chiba',
]
const destinations = [
  ['中野・新宿・東京方面', 'for Nakano, Shinjuku & Tōkyō'],
  ['立川・八王子・高尾方面', 'for Tachikawa, Hachiōji & Takao'],
  localDirection,
]

export function wayfinding(c: CanvasRenderingContext2D, id: string, z: number) {
  const line = z === -19 ? 0 : z === 0 ? 1 : 2
  function box(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function text(
    label: string,
    x: number,
    y: number,
    size: number,
    max: number,
    color = ink,
    weight = 550,
  ) {
    c.font = `${weight} ${size}px system-ui, sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(label, x, y, max)
  }
  function arrow(
    x: number,
    y: number,
    direction: number,
    scale = 1,
    color = ink,
  ) {
    c.save()
    c.translate(x, y)
    c.rotate((direction * Math.PI) / 2)
    c.scale(scale, scale)
    c.strokeStyle = color
    c.lineWidth = 13
    c.beginPath()
    c.moveTo(0, 46)
    c.lineTo(0, -42)
    c.moveTo(-37, -5)
    c.lineTo(0, -42)
    c.lineTo(37, -5)
    c.stroke()
    c.restore()
  }
  function facilities(x: number, y: number, scale: number, mono = false) {
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    for (const s of [-1, 1]) {
      const col = mono ? white : s < 0 ? '#c42b42' : '#1582c0'
      box(40 * s - 9, -22, 18, 42, col)
      c.fillStyle = col
      c.beginPath()
      c.arc(40 * s, -35, 9, 0, 2 * Math.PI)
      c.fill()
      for (const k of [-1, 1]) {
        box(40 * s + k * 6 - 4, 15, 8, 32, col)
        box(40 * s + k * 14 - 3, -19, 6, 32, col)
      }
    }
    c.fillStyle = mono ? white : '#c42b42'
    c.beginPath()
    c.moveTo(-40, -21)
    c.lineTo(-60, 24)
    c.lineTo(-20, 24)
    c.fill()
    c.strokeStyle = mono ? white : '#288468'
    c.lineWidth = 7
    c.beginPath()
    c.arc(118, 16, 26, 0.06 * Math.PI, 1.4 * Math.PI)
    c.stroke()
    c.beginPath()
    c.moveTo(112, -22)
    c.lineTo(118, 6)
    c.lineTo(143, 6)
    c.lineTo(154, 30)
    c.lineTo(164, 26)
    c.moveTo(116, -7)
    c.lineTo(137, -7)
    c.stroke()
    c.fillStyle = c.strokeStyle
    c.beginPath()
    c.arc(111, -35, 9, 0, 2 * Math.PI)
    c.fill()
    c.restore()
  }
  function transport(x: number, y: number, es: boolean, scale: number) {
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    c.strokeStyle = white
    c.lineWidth = 6
    if (es) {
      c.beginPath()
      c.moveTo(-29, 16)
      c.lineTo(-13, 16)
      c.lineTo(12, -13)
      c.lineTo(28, -13)
      c.stroke()
      c.fillStyle = white
      c.beginPath()
      c.arc(-8, -13, 6, 0, 2 * Math.PI)
      c.fill()
    } else {
      c.strokeRect(-16, -4, 32, 25)
      arrow(-9, -14, 0, 0.16, white)
      arrow(9, -14, 2, 0.16, white)
      box(-5, 1, 10, 17, white)
    }
    c.restore()
  }
  function exit(x: number, w: number) {
    box(x, 0, w, 156, yellow)
    arrow(x + w * 0.2, 78, 0, 0.71)
    text('出口', x + w * 0.63, 51, 43, w * 0.54)
    text('Exit', x + w * 0.63, 92, 26, w * 0.52, ink, 450)
    text('出口  나가는 곳', x + w * 0.63, 124, 16, w * 0.59, ink, 400)
  }
  const [heading] = destinations[line]
  if (line === 2 && ['odd', 'even', 'odd-back', 'even-back'].includes(id)) {
    const even = id.startsWith('even')
    const left = even !== id.endsWith('-back')
    const paint = c.createLinearGradient(0, 0, 0, 156)
    paint.addColorStop(0, '#414244')
    paint.addColorStop(0.25, '#555657')
    paint.addColorStop(1, '#45474a')
    c.fillStyle = paint
    c.fillRect(0, 0, 768, 156)
    // 数字は線路側に寄せ、反対から見たときも路線名が島の内側にくる。
    box(left ? 187 : 507, 14, 74, 142, '#f4cb35')
    text(even ? '2' : '1', left ? 93 : 675, 63, 107, 161, white, 450)
    c.save()
    c.translate(left ? 282 : 486, 0)
    c.scale(2.16, 1)
    c.textAlign = left ? 'left' : 'right'
    c.fillStyle = white
    for (const [i, value] of [
      '中央・総武線（各駅停車）',
      'Chūō・Sōbu Line (Local)',
      ...localDirection,
      '地下鉄東西線',
      'Subway Tōzai Line',
    ].entries()) {
      c.font =
        i % 2
          ? '450 14px system-ui,sans-serif'
          : '500 21px system-ui,sans-serif'
      c.fillText(value, 0, [26, 45, 67, 84, 111, 129][i], 211)
    }
    c.restore()
    box(0, 141, 768, 15, '#dfe4e046')
    box(left ? 680 : 24, 130, 64, 9, '#d4ceba')
  } else if (id === 'stairs-east' || id === 'stairs-west') {
    const local = line === 2
    box(0, 0, 768, 156, local ? white : orange)
    box(330, 0, 108, 156, white)
    arrow(384, 78, 2)
    for (const side of [-1, 1]) {
      const n = 5 - 2 * line + Number(side < 0 === (id === 'stairs-east'))
      const x = side < 0 ? 0 : 438
      const mid = x + (side < 0 ? 202 : 128)
      const code = x + (side < 0 ? 113 : 217)
      const color = local ? ink : white
      text(String(n), x + (side < 0 ? 39 : 291), 78, 131, 69, color, 500)
      if (local) {
        box(mid - 122, 0, 244, 82, '#f5dc21')
        box(mid - 122, 82, 244, 74, blue)
        text('中央・総武線（各駅停車）', mid - side * 22, 24, 19, 190)
        text(heading, mid - side * 22, 56, 18, 190)
        text('地下鉄東西線', mid, 102, 20, 226, white)
        text('飯田橋・大手町・西船橋方面', mid, 133, 17, 229, white)
      } else {
        text('中央線（快速）', mid - side * 29, 35, 29, 171, white, 680)
        text('Chūō Line (Rapid)', mid - side * 29, 68, 18, 168, white, 450)
        text(heading, mid, 105, 23, 225, white, 600)
        text(destinations[line][1], mid, 132, 16, 224, white, 430)
      }
      box(code - 23, 22, 46, 51, white)
      box(code - 20, 25, 40, 45, local ? '#e3be16' : orange)
      box(code - 17, 28, 34, 39, white)
      text(local ? 'JB' : 'JC', code, 48, 22, 32)
    }
  } else if (id === 'up-down') {
    for (const i of [0, 1]) {
      const x = i * 384
      box(x, 0, 384, 156, i ? '#c51640' : '#2764a2')
      arrow(x + 67, 78, 2 * i, 1, yellow)
      text(i ? 'おり口' : 'のぼり口', x + 225, 49, 59, 232, white)
      text(i ? 'Down' : 'Up', x + 225, 114, 39, 210, white, 400)
    }
  } else if (id === 'junction') {
    // 改札から東を向いて読む面。3・4番線の入口はこの板の向こう側にある。
    for (const [x, w] of [
      [0, 190],
      [196, 174],
      [523, 245],
    ])
      box(x, 0, w, 156, white)
    arrow(33, 77, -1, 0.52)
    box(68, 55, 14, 79, orange)
    text('JC', 75, 38, 16, 23)
    text('6・5', 126, 47, 40, 92)
    text('中央線（快速）', 135, 94, 22, 98)
    text('Chūō Line (Rapid)', 135, 124, 14, 100)
    arrow(225, 78, -1.5, 0.48)
    facilities(278, 44, 0.48)
    text('化粧室', 299, 99, 24, 118)
    text('Restrooms', 299, 127, 16, 119)
    box(376, 0, 141, 156, yellow)
    text('↶', 402, 81, 57, 42)
    text('出口', 465, 45, 32, 73)
    text('Exit', 465, 86, 23, 70)
    text('出口  나가는 곳', 465, 122, 15, 86)
    text('2・1', 637, 35, 35, 100)
    text('中央・総武線（各駅停車）', 608, 77, 19, 159)
    text('Chūō・Sōbu Line (Local)', 608, 101, 13, 162)
    text('地下鉄東西線', 608, 128, 17, 151)
    text('JB', 703, 25, 17, 23)
    box(694, 46, 18, 43, '#eac727')
    box(694, 91, 18, 43, blue)
    arrow(740, 78, 1, 0.49)
  } else if (id === 'south-exit' || id === 'north-exit') {
    const south = id === 'south-exit'
    box(0, 0, 768, 156, '#f5c02a')
    arrow(south ? 46 : 721, 77, south ? -1 : 1, 0.86)
    const x = south ? 153 : 616
    text(south ? '南口' : '北口', x, 45, 48, 110)
    text(south ? 'South Exit' : 'North Exit', x, 92, 27, 126)
    text(south ? '南出口  남쪽 출구' : '北出口  북쪽 출구', x, 125, 17, 121)
    const groups = south
      ? [
          ['三鷹市', '杏林大学病院', '神代植物公園'],
          [
            '三鷹の森ジブリ美術館',
            '三鷹公共職業安定所',
            '三鷹市美術ギャラリー',
          ],
          ['深大寺', '三鷹警察署', '三鷹市芸術文化センター'],
          ['禅林寺', '杏林大学'],
        ]
      : [['中央市政センター'], ['武蔵野市立中央図書館'], ['武蔵野市']]
    groups.forEach((col, i) =>
      col.forEach((label, j) =>
        text(
          label,
          (south ? 275 : 188) + i * (south ? 116 : 142),
          32 + j * 46,
          18,
          south ? 107 : 134,
        ),
      ),
    )
    for (const [i, label] of ['バス', 'タクシー', 'コインロッカー'].entries())
      text(label, south ? 720 : 55, 32 + 46 * i, 23, 88)
  } else if (id === 'wc-light') {
    box(0, 0, 768, 156, '#fffaff')
  } else if (id === 'wc-screen') {
    const shade = c.createLinearGradient(0, 0, 0, 156)
    shade.addColorStop(0, '#fff9f5')
    shade.addColorStop(0.6, '#c9c3bd')
    shade.addColorStop(1, '#9e9086')
    c.fillStyle = shade
    c.fillRect(0, 0, 768, 156)
    // 白い部分にも目地が続き、奥へ回り込む側だけ色が変わる。
    for (let j = 0; j < 38; j++) {
      for (let i = 0; i < 38; i++) {
        const palette =
          i < 6
            ? ['#ec9b9f', '#e697a6', '#df8594']
            : i >= 32
              ? ['#92bad9', '#7faccb', '#9bc0ce']
              : ['#ffffff88', '#fff8fa42', '#fffaf767']
        box(
          i * 20 + 4,
          j * 4 + 2,
          17,
          3.35,
          palette[(i * 3 + j * 17 + i * j + Math.floor(i / 4)) % 3],
        )
      }
    }
  } else if (id === 'wc-wall' || id === 'wc-arrow') {
    const wall = id === 'wc-wall'
    box(0, 0, 768, 156, wall ? '#684135' : white)
    if (wall) {
      for (let i = 0; i < 768; i += 9) box(i, 0, 1, 156, '#60392e')
      facilities(459, 76, 1.33)
    } else {
      facilities(411, 78, 1.04)
      arrow(680, 78, 1, 0.94)
    }
    text(wall ? '化 粧 室' : '化粧室', 199, 53, 59, 276, wall ? '#f5ebd6' : ink)
    text(
      wall ? 'Restroom' : 'Restrooms',
      199,
      111,
      36,
      265,
      wall ? '#f5ebd6' : ink,
      410,
    )
  } else if (id === 'exit-restroom') {
    exit(0, 389)
    box(399, 0, 369, 156, white)
    box(438, 9, 156, 59, ink)
    facilities(484, 40, 0.59, true)
    text('化粧室', 508, 93, 35, 184)
    text('Restrooms', 508, 130, 23, 184)
    arrow(680, 78, 0.5, 0.91)
  } else if (id === 'to-platforms') {
    const south = z > 0
    box(0, 0, 768, 156, white)
    arrow(south ? 79 : 689, 78, 0, 1.02)
    for (const i of [0, 1]) {
      const x = south ? 176 : 23
      box(x, 11 + 71 * i, 88, 64, ink)
      transport(x + 44, 43 + 71 * i, !!i, 1)
      text(i ? 'エスカレーター' : 'エレベーター', x + 260, 31 + 71 * i, 32, 300)
      text(
        i ? 'Escalator' : 'Elevator',
        x + 260,
        60 + 71 * i,
        18,
        200,
        ink,
        400,
      )
      text('各ホーム階行', x + 473, 45 + i * 71, 24, 156)
    }
  } else if (id === 'end-passage' && z < 0) {
    box(0, 0, 768, 156, '#f3fbff')
    box(269, 0, 6, 156, ink)
    for (const side of [-1, 1]) {
      arrow(side < 0 ? 46 : 722, 78, side, 0.692)
      const x = side < 0 ? 104 : 665
      for (const i of [0, 1]) {
        box(x - 19, 19 + i * 64, 38, 52, ink)
        transport(x, 45 + i * 64, i === 1, 0.61)
      }
    }
    // 左へ曲がる快速だけを縦線で分ける。右の二路線は色帯を右端に置く。
    for (const [i, x] of [139, 415, 611].entries()) {
      const local = i === 2
      const color = local ? '#f5cc19' : orange
      box(x, 17, 21, 33, color)
      box(x + 1.5, 19, 18, 29, white)
      text(local ? 'JB' : 'JC', x + 10.5, 34, 15, 17, ink, 450)
      box(x, 55, 21, local ? 39 : 78, color)
      if (local) box(x, 94, 21, 39, blue)
      const center = [213, 354, 529][i],
        w = [99, 111, 148][i]
      text(['6・5', '4・3', '2・1'][i], center, 37, 37, 64, ink, 450)
      text(
        local ? '中央・総武線（各駅停車）' : '中央線（快速）',
        center,
        75,
        17,
        w,
      )
      text(
        local ? 'Chūō-Sōbu Line (Local)' : 'Chūō Line (Rapid)',
        center,
        93,
        12,
        w,
        ink,
        400,
      )
      text(local ? '地下鉄東西線' : destinations[i][0], center, 117, 14, w)
      text(
        local ? 'Subway Tōzai Line' : destinations[i][1],
        center,
        133,
        11,
        w,
        ink,
        400,
      )
    }
  } else if (id === 'end-passage') {
    const divider = z > 0 ? 462 : 292
    box(0, 0, 768, 156, white)
    box(divider, 0, 5, 156, ink)
    for (const s of [-1, 1]) {
      const pos = s < 0 ? 90 : 675
      arrow(s < 0 ? 35 : 733, 78, s, 0.59)
      for (const i of [0, 1]) {
        box(pos - 24, 16 + i * 65, 48, 57, ink)
        transport(pos, 44 + i * 65, !!i, 0.66)
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = [121, 300, 475][i]
      box(x, 22, 13, i === 2 ? 54 : 111, i === 2 ? '#f5dc21' : orange)
      if (i === 2) box(x, 78, 13, 55, blue)
      text(['6・5', '4・3', '2・1'][i], x + 72, 38, 39, 104)
      text(
        i === 2 ? '中央・総武線（各駅停車）' : '中央線（快速）',
        x + 85,
        78,
        18,
        134,
      )
      text(destinations[i][0], x + 85, 108, 14, 133)
      text(i === 2 ? '地下鉄東西線' : destinations[i][1], x + 85, 132, 12, 131)
    }
  } else if (id === 'cross-passage') {
    exit(0, 172)
    box(177, 0, 303, 156, white)
    facilities(221, 73, 0.45)
    text('化粧室', 349, 64, 31, 115)
    text('Restrooms', 349, 104, 17, 119)
    arrow(437, 78, 0, 0.51)
    box(486, 0, 282, 156, white)
    text('中央線（快速）', 578, 58, 23, 162)
    text('Chūō Line (Rapid)', 578, 101, 15, 160)
    box(673, 53, 19, 73, orange)
    text('JC', 681, 34, 18, 29)
    arrow(730, 78, 1, 0.53)
  } else if (id === 'north-corner') {
    box(0, 0, 768, 156, white)
    arrow(44, 78, -1, 0.65)
    box(85, 47, 18, 41, '#f5dc21')
    box(85, 89, 18, 41, blue)
    text('1・2', 150, 38, 36, 89)
    text('中央・総武線（各駅停車）', 215, 83, 18, 196)
    text('地下鉄東西線', 170, 120, 18, 114)
    exit(329, 177)
    arrow(550, 78, 0, 0.61)
    facilities(611, 73, 0.42)
    text('化粧室', 707, 62, 28, 103)
    text('Restrooms', 707, 106, 17, 109)
  } else if (id === 'adjustment') {
    box(0, 0, 768, 156, '#f6f1e8')
    box(36, 18, 144, 122, ink)
    box(58, 62, 25, 57, white)
    box(80, 63, 56, 9, white)
    box(112, 50, 43, 69, white)
    c.fillStyle = white
    c.beginPath()
    c.arc(71, 43, 13, 0, Math.PI * 2)
    c.fill()
    text('精算機', 315, 47, 58, 238)
    text('Fare Adjustment Machine', 460, 109, 34, 529, ink, 470)
  } else if (id === 'soba') {
    c.save()
    const light = c.createLinearGradient(0, 0, 0, 156)
    light.addColorStop(0, '#b29d82')
    light.addColorStop(0.3, '#fff6dc')
    light.addColorStop(0.77, '#efe2ce')
    light.addColorStop(1, '#baa991')
    c.fillStyle = light
    c.fillRect(0, 0, 768, 156)
    box(48, 28, 672, 101, '#775746')
    box(51, 31, 666, 95, '#c6b299')
    c.shadowColor = '#543224'
    c.shadowBlur = 9
    c.shadowOffsetY = 5
    c.font = '600 85px "Hiragino Mincho ProN",serif'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.fillStyle = '#fffcf6'
    c.fillText('いろり庵きらく', 384, 78, 636)
    c.restore()
  } else if (id === 'tempura') {
    box(0, 0, 768, 156, '#e6c28a')
    const label = '自家製かき揚げ'
    for (let i = 0; i < label.length; i++) {
      c.save()
      c.translate(83 + 100 * i, 78)
      c.rotate(-Math.PI / 2)
      c.font = '550 81px "Hiragino Mincho ProN", serif'
      c.fillStyle = '#442b20'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(label[i], 0, 0)
      c.restore()
    }
  } else if (id === 'muji') {
    box(0, 0, 768, 156, '#781f34')
    text('無印良品   500', 384, 78, 87, 527, white, 700)
  } else if (id === 'level4') {
    box(0, 0, 768, 156, white)
    c.save()
    c.scale(1, 0.17)
    arrow(58, 86, 0, 0.79)
    text('4F 店舗のご案内', 438, 83, 67, 614)
    for (const [i, name] of [
      'PRONTO',
      'Soup Stock Tokyo',
      'JINS',
      'SUBWAY',
      '無印良品 500',
      'RelaXE',
      'QB HOUSE',
    ].entries()) {
      const px = 20 + (i % 3) * 246,
        py = 160 + Math.floor(i / 3) * 241
      box(px, py, 231, 223, '#dddeda')
      box(px + 4, py + 4, 223, 215, white)
      const color = [
        '#332b22',
        '#6d5d48',
        '#ba182e',
        '#076640',
        '#882536',
        '#603f40',
        '#505e69',
      ][i]
      text(name, px + 116, py + 111, 43, 212, color, 690)
    }
    c.restore()
  } else if (id === 'lift-rapid') {
    box(0, 0, 768, 156, '#51414d')
    transport(80, 51, false, 1.32)
    text('エレベーター', 80, 108, 22, 139, white)
    text('Elevator', 80, 135, 17, 94, white)
    text(line ? '3・4' : '5・6', 264, 79, 93, 201, white)
    box(382, 0, 31, 156, orange)
    text('中央線（快速）', 585, 31, 31, 311, white)
    text('Chūō Line (Rapid)', 585, 59, 19, 308, white)
    text(destinations[line][0], 585, 102, 27, 310, white)
    text(destinations[line][1], 585, 132, 19, 307, white)
  } else if (id === 'es-glass' && z < 0) {
    box(0, 0, 768, 156, white)
    arrow(53, 78, 3, 0.74)
    box(105, 22, 13, 119, yellow)
    text('1・2', 180, 49, 55, 110)
    text('中央・総武線（各駅停車）', 191, 89, 14, 139)
    text('地下鉄東西線', 191, 123, 16, 120)
    box(274, 18, 14, 125, orange)
    text('3・4', 351, 50, 56, 114)
    text('中央線（快速）', 352, 94, 22, 120)
    text('Chūō Line (Rapid)', 352, 123, 16, 118)
    box(432, 0, 7, 156, ink)
    arrow(487, 78, 0, 0.76)
    box(534, 0, 113, 156, yellow)
    text('出口', 590, 56, 37, 88)
    text('Exit', 590, 94, 22, 67)
    text('出口　나가는 곳', 590, 134, 15, 99)
    facilities(688, 37, 0.55)
    text('化粧室', 704, 95, 22, 107)
    text('Restrooms', 704, 125, 15, 108)
  } else if (id === 'es-glass') {
    box(0, 0, 768, 156, white)
    text('1・2', 119, 52, 48, 135)
    text('中央・総武線（各駅停車）', 119, 97, 18, 199)
    text('地下鉄東西線', 119, 127, 15, 152)
    box(236, 0, 4, 156, ink)
    arrow(291, 78, 0, 0.68)
    box(342, 0, 75, 156, yellow)
    text('出口', 379, 58, 31, 66)
    text('Exit', 379, 101, 21, 58)
    text('化粧室', 471, 65, 23, 94)
    text('Restrooms', 471, 101, 15, 89)
    box(527, 0, 4, 156, ink)
    box(539, 23, 14, 110, orange)
    text(z === 0 ? '5・6' : '3・4・5・6', 624, 49, 39, 128)
    text('中央線（快速）', 624, 91, 17, 133)
    text('Chūō Line (Rapid)', 624, 118, 14, 123)
    arrow(728, 78, 1, 0.61)
  } else if (id === 'lockers') {
    box(0, 0, 768, 156, white)
    text('コインロッカー', 305, 78, 59, 494)
    arrow(653, 78, 1, 0.81)
  } else if (id === 'lift-local') {
    box(0, 0, 768, 156, '#493344')
    box(373, 5, 16, 146, yellow)
    transport(58, 54, false, 1.35)
    text('エレベーター', 110, 102, 27, 191, white)
    text('Elevator', 110, 131, 16, 160, white)
    text('1・2', 288, 78, 68, 138, white)
    text('中央・総武線（各駅停車）', 567, 46, 24, 294, white)
    text('中野・新宿・西船橋・千葉方面', 567, 78, 20, 309, white)
    text('東西線　Tōzai Line', 566, 120, 24, 251, white)
  } else if (id === 'atre-gate') {
    box(0, 0, 768, 156, '#b40015')
    text('交通系 IC カード専用の改札口', 257, 53, 41, 474, white)
    text('IC cards only', 137, 111, 36, 213, white)
    text('ICカードをご用意ください', 392, 110, 26, 261, white)
    box(546, 28, 195, 98, '#fff4df')
    text('アトレ口', 645, 77, 43, 166, '#7d1523')
  } else return false
  return true
}
