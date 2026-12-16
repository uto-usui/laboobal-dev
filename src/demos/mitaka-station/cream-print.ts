import { stock } from './merchandise'
import type { Face } from './store-materials'

type Canvas = CanvasRenderingContext2D
const navy = '#132f78'
const white = '#fffdf7'

function text(
  c: Canvas,
  s: string,
  x: number,
  y: number,
  size: number,
  w: number,
  color = navy,
) {
  c.font = `800 ${size}px system-ui,sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(s, x, y, w)
}

// 断面にクリームを描き、周囲の皮の焼き色は小さい粒で崩す。価格は架空の例。
function sample(
  c: Canvas,
  x: number,
  y: number,
  r: number,
  flavor: string,
  seed: number,
) {
  const random = stock(seed)
  c.save()
  c.translate(x, y)
  c.scale(r, r * 0.83)
  const crust = c.createRadialGradient(-0.2, -0.4, 0.16, 0, 0, 1)
  crust.addColorStop(0, '#fff5b0')
  crust.addColorStop(0.62, '#cc6c20')
  crust.addColorStop(1, '#763819')
  c.fillStyle = crust
  c.beginPath()
  for (let i = 0; i < 56; i++) {
    const a = (i * Math.PI) / 28,
      k = 0.92 + random() * 0.15
    c.lineTo(k * Math.cos(a), k * Math.sin(a))
  }
  c.fill()
  for (let i = 0; i < 190; i++) {
    const a = random() * 6.28,
      k = random()
    c.fillStyle = i % 3 ? '#ffce775f' : '#4815096c'
    c.fillRect(k * Math.cos(a), k * Math.sin(a), random() * 0.108, 0.063)
  }
  const cream = c.createLinearGradient(0, -0.4, 0, 0.85)
  cream.addColorStop(0, '#a45523')
  cream.addColorStop(0.32, flavor)
  cream.addColorStop(0.84, white)
  cream.addColorStop(1, flavor)
  c.fillStyle = cream
  c.strokeStyle = '#ffdb98'
  c.lineWidth = 0.085
  c.beginPath()
  c.ellipse(0.01, 0.23, 0.76, 0.56, 0.08, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.restore()
}

function menu(c: Canvas, i: number) {
  // 一枚を 480 × 270 の座標で描く。液晶とガラスに貼った小さい札で共用する。
  const dark = ['#08715a', '#b01629', '#213f78'][i]
  const colors = ['#f0c961', '#ff969a', '#996044']
  c.fillStyle = dark
  c.fillRect(0, 0, 480, 270)
  for (let j = 0; j < 27; j++) {
    c.fillStyle = j % 2 ? '#fff3c06e' : '#e9a96e'
    c.beginPath()
    c.arc((j * 103) % 480, (j * 71) % 270, 2 + (j % 4), 0, 7)
    c.fill()
  }
  text(c, 'SPRING    •    CHOUX COLLECTION', 240, 19, 15, 390, '#ffeec2')
  text(
    c,
    ['焼きたてカスタード', '春の食べくらべセット', 'ショコラと苺'][i],
    240,
    59,
    39,
    411,
    white,
  )
  c.fillStyle = '#fff4dc'
  c.beginPath()
  c.roundRect(30, 86, 420, 162, 18)
  c.fill()
  for (let j = 0; j < 5; j++)
    sample(c, 89 + 76 * j, 137 + (j % 2) * 8, 43, colors[(i * j) % 3], j + 3)
  text(c, '5 個入', 112, 214, 23, 96, dark)
  text(c, ['1,340 円', '1,490 円', '1,620 円'][i], 289, 214, 44, 226, dark)
}

export function displays(f: Face) {
  f.picture(
    0,
    2.174,
    -0.038,
    2.988,
    0.55,
    (c) => {
      c.scale(0.996 / 480, 0.55 / 270)
      for (let i = 0; i < 3; i++) {
        menu(c, 1)
        c.fillStyle = '#211e23'
        c.fillRect(0, 0, 7, 270)
        c.fillRect(474, 0, 6, 270)
        c.translate(480, 0)
      }
    },
    1.56,
    556,
  )
  f.picture(
    -0.066,
    0.966,
    0.016,
    2.416,
    0.303,
    (c) => {
      c.scale(0.403 / 480, 0.303 / 270)
      for (const i of [0, 0, 2, 1, 2, 1]) {
        menu(c, i)
        c.translate(483, 0)
      }
    },
    1.07,
    544,
  )
  // 左の縦長メニューは注文口から離して置く。
  f.picture(
    -1.56,
    1.268,
    0.019,
    0.482,
    0.87,
    (c) => {
      c.scale(0.482 / 480, 0.87 / 870)
      c.fillStyle = '#fff6e6'
      c.fillRect(0, 0, 480, 870)
      menu(c, 1)
      for (let i = 0; i < 4; i++) {
        sample(
          c,
          91,
          348 + i * 144,
          72,
          ['#f8dc71', '#985330', '#e77b83', '#fee8cc'][i],
          i + 8,
        )
        text(
          c,
          ['カスタード', 'ショコラ', 'いちご', 'ミルク'][i],
          308,
          323 + i * 144,
          45,
          243,
        )
        text(
          c,
          ['280円', '350円', '320円', '300円'][i],
          308,
          375 + i * 144,
          38,
          155,
          '#b1232b',
        )
      }
    },
    1.09,
  )
  f.picture(
    0,
    1.647,
    0.017,
    2.94,
    0.358,
    (c) => {
      c.scale(0.001, 0.001)
      for (const [x, label] of [
        [1050, 'ご注文口'],
        [2420, 'お会計口'],
      ] as const) {
        c.fillStyle = '#ffda20'
        c.fillRect(x - 102, 0, 204, 139)
        text(c, label, x, 58, 46, 184)
        text(c, 'ビアードパパ', x, 110, 17, 173)
      }
      c.fillStyle = '#fff6eb'
      c.fillRect(1214, 0, 719, 154)
      text(
        c,
        '① 種類を選ぶ　 →　 ② 個数を伝える　 →　 ③ お会計',
        1573,
        64,
        31,
        665,
        '#a53632',
      )
      text(c, 'ひとつずつクリームをお詰めします', 1573, 119, 21, 624)
      for (let j = 0; j < 8; j++) {
        const x = 395 + 239 * j
        c.fillStyle = j % 2 ? '#fff4dc' : '#f2d9bd'
        c.fillRect(x, 249, 224, 89)
        sample(c, x + 51, 291, 38, '#ffdf81', j + 2)
        text(
          c,
          ['カスタード', 'ショコラ', 'いちご'][j % 3],
          x + 155,
          278,
          22,
          119,
        )
        text(
          c,
          ['280円', '350円', '320円'][j % 3],
          x + 154,
          315,
          26,
          98,
          '#853732',
        )
      }
    },
    1.09,
    610,
  )
}

export function fascia(f: Face, w: number, title = false) {
  f.add(0, 2.747, -0.044, w, 0.573, 0.34, 0xe4e1d8)
  f.add(0, 2.47, 0.119, w, 0.026, 0.03, 0x8c8780, 'metal')
  f.picture(
    0,
    2.753,
    0.129,
    w,
    0.54,
    (c) => {
      const glow = c.createLinearGradient(0, 0, 0, 0.54)
      glow.addColorStop(0, '#fffef2')
      glow.addColorStop(0.44, '#edece6')
      glow.addColorStop(1, '#bdb6ab')
      c.fillStyle = glow
      c.fillRect(0, 0, w, 0.54)
      c.lineWidth = 0.009
      c.strokeStyle = '#aba698'
      c.shadowColor = white
      c.shadowOffsetY = -3
      c.shadowBlur = 2
      c.beginPath()
      for (let i = -0.11; i < w; i += 1.17) {
        c.moveTo(i, 0.54)
        c.lineTo(i + 0.11 + 0.078 * Math.cos(i * 7), 0)
        c.lineTo(i + 0.77, 0.54)
        c.lineTo(i + 0.84, 0)
        c.moveTo(i + 0.77, 0.54)
        c.lineTo(i + 1.29, 0)
        c.moveTo(i, 0.426)
        c.bezierCurveTo(i + 0.44, 0.454, i + 0.66, 0.299, i + 1.17, 0.426)
      }
      c.stroke()
    },
    1.37,
  )
  if (title)
    f.picture(
      0,
      2.691,
      0.166,
      2.79,
      0.289,
      (c) => {
        c.scale(0.001, 0.001)
        text(c, 'ビアードパパの作りたて工房', 1395, 140, 212, 2680, '#0c297a')
      },
      1.22,
      613,
      0.039,
    )
}

export function yellowPanel(f: Face, w: number, front = false) {
  f.add(0, 0.391, -0.105, w, 0.762, 0.201, 0xffc609)
  f.add(0, 0.043, -0.007, w, 0.084, 0.031, 0xdfddda)
  f.add(0, 0.791, -0.27, w, 0.055, 0.62, 0xfff6dd)
  f.add(0, 0.756, 0.027, w, 0.015, 0.024, 0xfff497, 'light')
  f.picture(
    0,
    0.419,
    0.011,
    w,
    0.673,
    (c) => {
      const glow = c.createLinearGradient(0, 0, 0, 0.673)
      glow.addColorStop(0, '#ffffb1')
      glow.addColorStop(0.09, '#fff300')
      glow.addColorStop(0.42, '#ffce00')
      glow.addColorStop(0.92, '#f6b800')
      glow.addColorStop(1, '#f8c30e')
      c.fillStyle = glow
      c.fillRect(0, 0, w, 0.673)
      if (!front) return
      c.scale(0.001, 0.001)
      c.strokeStyle = white
      c.lineWidth = 14
      // ひげの顔の代わりに、ふくらむ泡と泡立て器を白い線で描く。
      c.save()
      c.translate(1240, 298)
      c.rotate(0.65)
      for (const r of [67, 145, 223]) {
        c.beginPath()
        c.ellipse(0, 0, r, 311, 0, 0, Math.PI * 2)
        c.stroke()
      }
      c.strokeRect(-34, 311, 68, 475)
      c.restore()
      for (const [x, y, r] of [
        [830, 313, 65],
        [922, 88, 33],
        [1567, 109, 48],
        [1590, 383, 24],
      ]) {
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        c.stroke()
      }
      c.font = '800 143px system-ui,sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.strokeStyle = white
      c.lineWidth = 18
      c.strokeText('beard papa', 2090, 241, 802)
      text(c, 'beard papa', 2090, 241, 143, 802)
    },
    1.6,
    365,
  )
}

export function cornerDisplay(f: Face, round: boolean) {
  f.picture(
    0,
    1.365,
    -0.018,
    0.876,
    1.038,
    (c) => {
      c.scale(0.876 / 480, 1.038 / 570)
      c.fillStyle = '#fff7d7'
      c.fillRect(0, 0, 480, 570)
      menu(c, round ? 1 : 2)
      c.translate(0, 283)
      menu(c, round ? 0 : 1)
    },
    1.15,
  )
  if (!round) return
  f.add(
    0.053,
    1.963,
    0.054,
    0.651,
    0.118,
    0.651,
    0xb8b9bd,
    'metal',
    'drum',
    Math.PI / 2,
  )
  f.picture(
    0.053,
    1.963,
    0.119,
    0.641,
    0.641,
    (c) => {
      c.scale(0.001, 0.001)
      c.fillStyle = '#fff8b0'
      c.beginPath()
      c.arc(320, 320, 320, 0, Math.PI * 2)
      c.fill()
      text(c, 'beard papa', 320, 289, 101, 560)
      text(c, 'ビアードパパ', 320, 394, 48, 438)
    },
    2.1,
  )
}
