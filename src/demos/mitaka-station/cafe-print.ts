import type { Face } from './store-materials'
import { steel } from './store-materials'
import { cafeStands } from './layout'
import drink from './assets/cafe-cacao.webp?url'

type Paper = CanvasRenderingContext2D
const green = '#004e2d',
  ivory = '#fffee9',
  ink = '#242635'
const charcoal = 0x201e21
function line(
  c: Paper,
  text: string,
  x: number,
  y: number,
  px: number,
  width: number,
  color = ink,
  weight = 600,
) {
  c.fillStyle = color
  c.font = `${weight} ${px}px system-ui,sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, x, y, width)
}

function disk(c: Paper, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.fill()
}

// 架空の店のマーク。二重の輪の内側を飛ぶ燕と、下から伸びるコーヒーの枝。
function swallow(c: Paper) {
  c.save()
  c.translate(300, 300)
  const ivory = '#9bdaff'
  for (const [r, col] of [
    [299, green],
    [286, ivory],
    [276, green],
    [209, ivory],
    [201, green],
  ] as const)
    disk(c, 0, 0, r, col)
  for (const [phrase, side] of [
    ['KOGANE TSUBAME', 1],
    ['COFFEE  ROASTERY', -1],
  ] as const) {
    for (let j = 0; j < phrase.length; j++) {
      c.save()
      c.rotate(side * (j - (phrase.length - 1) / 2) * 0.177)
      line(c, phrase[j], 0, -241 * side, 44, 41, ivory, 840)
      c.restore()
    }
  }
  for (const s of [-1, 1]) {
    disk(c, 241 * s, 0, 11, ivory)
    c.save()
    c.scale(s, 1)
    c.strokeStyle = ivory
    c.lineWidth = 7
    c.beginPath()
    c.moveTo(6, 168)
    c.quadraticCurveTo(141, 153, 175, 7)
    c.stroke()
    for (let i = 0; i < 6; i++) {
      const a = i * 0.239 + 0.15
      c.save()
      c.translate(164 * Math.cos(a), 164 * Math.sin(a))
      c.rotate(a)
      for (const t of [-1, 1]) {
        c.fillStyle = ivory
        c.beginPath()
        c.ellipse(13 * t, 0, 8.5, 22, 0.54 * t, 0, Math.PI * 2)
        c.fill()
      }
      c.restore()
    }
    c.restore()
  }
  disk(c, 89, -119, 35, '#f6cd69')
  c.fillStyle = ivory
  const bird = new Path2D(
    'M -155 52 Q -61 29 -45 -6 Q -64 -63 -153 -98 Q -71 -123 9 -40 Q 57 -122 -13 -187 Q 95 -147 59 -45 Q 100 -68 119 -43 L 157 -25 L 113 -20 Q 41 44 -35 28 L -103 104 L -79 42 Z',
  )
  c.fill(bird)
  disk(c, 100, -40, 5, green)
  c.lineWidth = 6
  c.strokeStyle = green
  for (let j = 0; j < 3; j++) {
    c.beginPath()
    c.moveTo(-16 + j * 11, -12)
    c.quadraticCurveTo(-62, -74 - j * 11, -133 + j * 31, -93 - j * 3)
    c.stroke()
  }
  line(c, 'こがね燕', 15, 77, 34, 132, ivory, 740)
  c.restore()
}

function medallion({ add, picture }: Face) {
  const x = 3.493,
    y = 2.534
  for (const s of [-1, 1]) {
    add(x + 0.167 * s, 3.092, -0.214, 0.025, 0.533, 0.036, charcoal)
    add(x + 0.167 * s, 3.335, -0.214, 0.082, 0.036, 0.095, steel)
  }
  for (const [r, h, v, col] of [
    [0.687, 0.137, -0.209, 0x262220],
    [0.671, 0.031, -0.137, 0x776652],
    [0.656, 0.019, -0.112, 0x05724a],
  ]) {
    add(x, y, v, r, h, r, col, 'metal', 'drum', Math.PI / 2)
  }
  picture(
    x,
    y,
    -0.097,
    0.652,
    0.652,
    (c) => {
      c.scale(0.652 / 600, 0.652 / 600)
      swallow(c)
    },
    1.59,
    850,
  )
}

function directory({ add, picture, glass }: Face) {
  const u = 2.173
  add(u, 1.332, 0.127, 0.686, 1.673, 0.132, charcoal)
  for (const side of [-1, 1])
    add(u + side * 0.337, 1.332, 0.171, 0.019, 1.677, 0.064, steel)
  picture(
    u,
    1.511,
    0.197,
    0.618,
    1.186,
    (c) => {
      c.scale(0.001, 0.001)
      c.scale(1, 1186 / 1344)
      c.fillStyle = '#3868a4'
      c.fillRect(0, 0, 618, 1344)
      c.fillStyle = '#285080'
      c.fillRect(0, 0, 618, 79)
      line(c, 'FLOOR GUIDE    /    館内のご案内', 309, 42, 33, 459, '#f7fbff')
      const names = [
        'うつわ 紺',
        'こもれび',
        '文具 日々',
        '花と庭',
        'HUT',
        '森の工房',
        'KITO',
        'くらし舎',
        '書房 青空',
        '洋菓子 梢',
        'いと',
        'パンの庭',
        '甘味処 夕月',
        'こがね燕',
        '木の実',
        '絵本店',
        'パン工房',
        '青果 日和',
        '胡桃亭',
        'はるの台所',
        '小麦の家',
        '米の花',
        '茶葉 常盤',
        '千代の庭',
        '花屋 小径',
        'バス案内',
      ]
      for (let k = 0; k < 5; k++) {
        const y = 92 + k * 244
        c.fillStyle = '#6aa6f4'
        c.fillRect(12, y, 594, 230)
        line(c, `${5 - k}F`, 58, y + 34, 52, 74, '#0c2a57', 800)
        line(
          c,
          [
            '暮らしと雑貨',
            '本と文具・カフェ',
            '改札口とお食事',
            '食品・お惣菜',
            '西口・バスのりば',
          ][k],
          290,
          y + 34,
          27,
          369,
          '#123669',
        )
        for (let j = 0; j < (k === 4 ? 2 : 6); j++) {
          const x = 22 + 97 * j
          c.fillStyle = ['#7fb6fb', '#8ac2fd', '#76aaef'][j % 3]
          c.fillRect(x, y + 69, 91, 141)
          c.strokeStyle = '#3b6f9b'
          c.lineWidth = 3
          c.strokeRect(x, y + 69, 91, 141)
          const col = ['#2076a3', '#132652', '#72536f', '#196862', '#a34850'][
            (j + 2 * k) % 5
          ]
          c.fillStyle = col
          c.fillRect(x + 5, y + 84, 81, 55)
          line(c, names[k * 6 + j], x + 45, y + 112, 22, 75, ivory)
          line(
            c,
            ['10:00 – 21:00', '8:00 – 22:00'][j % 2],
            x + 45,
            y + 159,
            14,
            79,
          )
          line(c, '店舗のご案内', x + 45, y + 186, 13, 79)
        }
      }
      line(
        c,
        '●  営業時間は各店舗で異なります  ●',
        306,
        1318,
        20,
        520,
        '#132d52',
      )
    },
    1.02,
    832,
  )
  for (const h of [0.938, 2.087]) {
    for (let i = -9; i <= 9; i++) {
      if (h > 2 && Math.abs(i) < 8) continue
      for (const s of [-1, 1])
        add(
          u + i * 0.032,
          h,
          0.201,
          0.004,
          0.052,
          0.006,
          0x263f58,
          'paint',
          'slab',
          0,
          0.62 * s,
        )
    }
  }
  glass(u, 1.511, 0.208, 0.623, 1.186)
  // 紙の上端を少しずつずらし、ポケットの透明板と金属の線を手前に出す。
  for (let i = 0; i < 5; i++) {
    const x = u + (i - 2) * 0.13
    const h = 0.673 + 0.023 * Math.sin(i * 4.9)
    add(x, h, 0.23, 0.117, 0.218, 0.044, 0xf4edd9)
    picture(
      x,
      h,
      0.253,
      0.115,
      0.219,
      (c) => {
        c.scale(0.001, 0.219 / 260)
        const color = ['#a59715', '#285e97', '#9d3554', '#267758', '#25405b'][i]
        c.fillStyle = ['#f8eb3c', '#f8f6ef', '#afcae9', '#f9f4f1', '#fffbf7'][i]
        c.fillRect(0, 0, 115, 260)
        line(
          c,
          ['春の市', '散歩帖', '便り', '暮らし', 'ご案内'][i],
          57,
          24,
          21,
          102,
          color,
        )
        c.fillStyle = color
        c.fillRect(1, 0, 113, 6)
        c.fillRect(1, 39, 113, 5)
        c.strokeStyle = ink
        c.lineWidth = 3
        c.strokeRect(3, 5, 109, 250)
        c.strokeStyle = color
        c.lineWidth = 5
        if (i === 1 || i === 4) {
          // 地図には通りと橋、目的地の印を入れる。
          c.beginPath()
          for (let j = 0; j < 4; j++) {
            c.moveTo(6, 59 + 19 * j)
            c.lineTo(102, 55 + 20 * j)
            c.moveTo(15 + 25 * j, 48)
            c.lineTo(8 + 25 * j, 127)
          }
          c.stroke()
          disk(c, 34, 69, 14, '#c73134')
          disk(c, 34, 69, 5, '#ffecce')
        } else if (i === 2) {
          c.fillRect(11, 51, 93, 77)
          c.save()
          c.translate(17, 50)
          c.scale(0.13, 0.13)
          swallow(c)
          c.restore()
        } else {
          for (let j = 0; j < 7; j++) {
            const a = (j * Math.PI * 2) / 7
            c.beginPath()
            c.ellipse(
              57 + Math.cos(a) * 23,
              84 + Math.sin(a) * 23,
              18,
              8,
              a,
              0,
              Math.PI * 2,
            )
            c.fill()
          }
          disk(c, 57, 84, 12, '#bc4525')
        }
        for (let k = 0; k < 6; k++) {
          c.fillStyle = k % 2 ? ink : color
          c.fillRect(7, 138 + 17 * k, 99 - (k % 3) * 11, 7)
        }
        line(c, '4 / 1  —  4 / 30', 57, 244, 14, 98)
      },
      0.95,
      1230,
      0,
      0.009,
    )
  }
  // 左右に傾けた細い線材を重ね、紙の見える隙間を残す。
  for (let j = 0; j < 11; j++) {
    for (const side of [-1, 1])
      add(
        u + (j - 5) * 0.061,
        0.614,
        0.291,
        0.009,
        0.174,
        0.009,
        charcoal,
        'paint',
        'slab',
        0,
        side * 0.34,
      )
  }
  for (const y of [0.53, 0.697]) add(u, y, 0.293, 0.684, 0.012, 0.015, charcoal)
  glass(u, 0.608, 0.284, 0.652, 0.159)
}

async function banner(c: Paper) {
  c.scale(0.52 / 584, 1.2 / 1320)
  c.fillStyle = '#89242c'
  c.fillRect(0, 0, 584, 1320)
  const image = new Image()
  image.src = drink
  try {
    await image.decode()
    c.filter = 'saturate(31%) brightness(1.19) contrast(1.17)'
    c.drawImage(image, 0, 0, 584, 1015)
    c.filter = 'none'
    c.fillStyle = '#f3f4f72c'
    c.fillRect(0, 0, 584, 1015)
  } catch {
    // 画像を読み込めない間も、地色と商品名は残す。
  }
  const wash = c.createLinearGradient(0, 870, 0, 1320)
  wash.addColorStop(0, '#86242b00')
  wash.addColorStop(0.32, '#b25c52')
  wash.addColorStop(1, '#a64e45')
  c.fillStyle = wash
  c.fillRect(0, 870, 584, 450)
  c.save()
  c.translate(199, 446)
  c.scale(0.305, 0.305)
  swallow(c)
  c.restore()
  line(c, '春 限 定　・　KOGANE TSUBAME', 292, 1008, 26, 542, '#ffecba')
  line(c, 'BERRY CACAO', 292, 1080, 79, 537, ivory, 900)
  line(c, '木苺とカカオのラテ', 292, 1154, 41, 501, ivory)
  line(c, 'ICE  /  HOT     ¥ 680', 292, 1223, 39, 509, '#ffdfaf')
  line(
    c,
    '店内価格・税込　　数量限定　　写真はイメージです',
    292,
    1286,
    19,
    535,
    ivory,
  )
}

function signs(f: Face) {
  const { add, picture } = f
  const [{ u: x, v: post }, { u, v: rack }] = cafeStands
  add(x, 0.012, post, 0.71, 1, 0.58, 0x332118, 'paint', 'contact')
  add(x, 0.021, post, 0.362, 0.018, 0.362, charcoal, 'metal', 'drum')
  add(x, 0.798, post, 0.035, 1.566, 0.035, charcoal, 'metal', 'drum')
  for (const y of [0.41, 1.622])
    add(x, y, post + 0.002, 0.56, 0.024, 0.093, charcoal)
  add(x, 1.016, post - 0.02, 0.525, 1.204, 0.012, 0x291a1b)
  picture(x, 1.016, post + 0.049, 0.52, 1.2, banner, 1.13, 658, 0, 0.019)
  add(x, 1.016, post + 0.07, 0.52, 1.2, 1, 0xe7f1f7, 'film', 'pane')
  for (const s of [-1, 1]) {
    const a = u + 0.344 * s
    add(a, 0.049, rack, 0.029, 0.051, 0.51, steel)
    add(a, 0.915, rack, 0.026, 1.736, 0.026, steel)
    for (const j of [-1, 1])
      add(
        a,
        0.038,
        rack + j * 0.207,
        0.079,
        0.042,
        0.079,
        charcoal,
        'paint',
        'drum',
        0,
        Math.PI / 2,
      )
  }
  add(u, 1.134, rack - 0.001, 0.701, 1.242, 0.04, steel)
  picture(
    u,
    1.134,
    rack + 0.021,
    0.665,
    1.202,
    (c) => {
      c.scale(0.001, 0.001)
      c.fillStyle = green
      c.fillRect(0, 0, 665, 1202)
      line(c, 'KOGANE TSUBAME', 333, 64, 53, 589, ivory)
      line(c, '店内でお過ごしのお客さまへ', 333, 151, 37, 568, ivory)
      for (let i = 0; i < 4; i++) {
        const y = 212 + i * 226
        c.fillStyle = '#b9e4d5'
        c.fillRect(18, y, 629, 212)
        disk(c, 91, y + 94, 48, green)
        line(c, String(i + 1), 91, y + 94, 58, 70, ivory)
        line(
          c,
          [
            'まずお席をお選びください',
            'ご注文はカウンターで',
            'お水はセルフサービスです',
            'お帰りの際は返却台へ',
          ][i],
          390,
          y + 49,
          33,
          447,
          green,
        )
        line(
          c,
          [
            'Please find a seat first',
            'Order at the counter',
            'Help yourself to water',
            'Return trays here',
          ][i],
          390,
          y + 102,
          26,
          428,
        )
        line(
          c,
          'ご不明な点はスタッフにお声がけください。',
          390,
          y + 157,
          21,
          448,
        )
      }
      line(c, 'OPEN    7:00  —  21:30', 333, 1155, 34, 587, ivory)
    },
    1.14,
  )
  f.glass(u, 1.134, rack + 0.028, 0.67, 1.207)
}

export function cafePrints(f: Face) {
  medallion(f)
  directory(f)
  signs(f)
}

export function coffeeMenu(f: Face) {
  f.picture(
    6.044,
    2.116,
    -6.378,
    4.814,
    0.955,
    (c) => {
      c.scale(0.001, 0.001)
      c.fillStyle = '#25201e'
      c.fillRect(0, 0, 4814, 955)
      for (let i = 0; i < 3; i++) {
        const x = 795 + i * 1605
        line(
          c,
          ['COFFEE', 'TEA & MILK', 'BAKERY'][i],
          x,
          146,
          121,
          1330,
          '#f3ce9c',
          500,
        )
        c.fillStyle = '#f8dda4'
        c.fillRect(x - 661, 234, 1322, 4)
        for (let j = 0; j < 4; j++) {
          line(
            c,
            [
              ['本日のブレンド', '深煎りコーヒー', 'カフェラテ', 'カプチーノ'],
              ['和紅茶', 'ほうじ茶ラテ', '木苺とカカオ', 'ホットミルク'],
              ['クロワッサン', 'バタートースト', 'レモンケーキ', '苺のタルト'],
            ][i][j],
            x - 171,
            353 + 148 * j,
            71,
            939,
            ivory,
          )
          line(
            c,
            `¥ ${380 + 50 * i + 70 * j}`,
            x + 468,
            353 + 148 * j,
            72,
            302,
            ivory,
          )
        }
      }
    },
    1.35,
    239,
  )
}
