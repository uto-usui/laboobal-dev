import pastryUrl from './assets/choux.webp?url'
import type { Face } from './store-materials'

type Canvas = CanvasRenderingContext2D
const navy = '#142d79'
const white = '#fffdf7'
const green = '#064a35'

// 原画には文字を入れず、4つの味の写真を液晶と紙のメニューで使い回す。
let sheet: Promise<HTMLImageElement | null> | undefined
function loadPastry() {
  if (!sheet) {
    const image = new Image()
    image.src = pastryUrl
    sheet = image
      .decode()
      .then(() => image)
      .catch(() => null)
  }
  return sheet
}

function text(
  c: Canvas,
  s: string,
  x: number,
  y: number,
  size: number,
  w: number,
  color = navy,
  weight = 800,
) {
  c.font = `${weight} ${size}px system-ui,sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(s, x, y, w)
}

function sample(
  c: Canvas,
  photo: HTMLImageElement | null,
  x: number,
  y: number,
  r: number,
  flavor: number,
) {
  if (!photo) return
  c.save()
  c.globalCompositeOperation = 'multiply'
  const side = photo.naturalWidth / 2
  c.drawImage(
    photo,
    (flavor % 2) * side,
    Math.floor(flavor / 2) * side,
    side,
    side,
    x - r,
    y - r,
    r * 2,
    r * 2,
  )
  c.restore()
}

function rosette(c: Canvas, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  for (let j = 0; j < 5; j++) {
    const a = j * Math.PI * 0.4
    c.beginPath()
    c.ellipse(
      x + r * 0.49 * Math.cos(a),
      y + r * 0.49 * Math.sin(a),
      r * 0.53,
      r * 0.29,
      a,
      0,
      Math.PI * 2,
    )
    c.fill()
  }
  c.fillStyle = '#ffcd3e'
  c.beginPath()
  c.arc(x, y, r * 0.225, 0, Math.PI * 2)
  c.fill()
}

function menu(
  c: Canvas,
  photo: HTMLImageElement | null,
  i: number,
  screen = false,
) {
  c.save()
  const shade = ['#07503b', '#ca121e', '#32659a'][i]
  c.fillStyle = shade
  c.fillRect(0, 0, 480, 270)
  for (let j = 0; j < 12; j++) {
    rosette(
      c,
      17 + j * 40,
      12 + 6 * Math.sin(j),
      5 + (j % 4),
      j % 2 ? '#ffe8c6' : '#ffc7da',
    )
  }
  text(c, 'SPRING   •   CHOUX SELECTION', 240, 20, 14, 286, white)
  text(
    c,
    ['焼きたてカスタード', '春の食べくらべセット', 'ショコラと苺'][i],
    240,
    55,
    35,
    402,
    white,
  )
  const paper = screen ? '#299dfb' : '#fffcf3'
  c.fillStyle = paper
  c.beginPath()
  c.roundRect(34, 81, 412, 175, 11)
  c.fill()
  for (let j = 0; j < 5; j++) {
    const flavor = [
      [0, 3, 0, 3, 0],
      [0, 3, 1, 2, 0],
      [2, 1, 2, 1, 2],
    ][i][j]
    // 商品写真が青に沈まないように、生地の下に白を敷く。
    if (screen) {
      c.fillStyle = '#cee8ff'
      c.beginPath()
      c.arc(88 + 76 * j, 126, 39, 0, Math.PI * 2)
      c.fill()
    }
    sample(c, photo, 88 + 76 * j, 126, 40, flavor)
    text(
      c,
      ['ミルク', 'ショコラ', 'いちご', 'カスタード'][flavor],
      88 + 76 * j,
      175,
      12,
      70,
      navy,
      600,
    )
  }
  const color = screen ? green : shade
  text(c, '５ 個 入', 98, 214, 21, 96, color)
  text(c, '税込', 172, 218, 15, 41, color)
  text(c, ['1,340', '1,490', '1,620'][i], 293, 210, 55, 177, color)
  text(c, '円', 402, 220, 24, 38, color)
  text(
    c,
    '本日分がなくなり次第終了　　写真はイメージです',
    240,
    245,
    10,
    365,
    navy,
    500,
  )
  for (const x of [14, 465]) {
    for (let j = 0; j < 6; j++) {
      rosette(c, x, 50 + j * 38, 10, j % 2 ? '#f4be87' : '#fdd5ec')
      c.fillStyle = '#fff5d6'
      c.fillRect(x - 1, 64 + j * 38, 3, 8)
    }
  }
  c.restore()
}

// 実在の人物のマークを使わず、クリームを挟んだシューと麦の穂を描く。
function pastryMark(
  c: Canvas,
  x: number,
  y: number,
  size: number,
  crustColor = white,
) {
  c.save()
  c.translate(x, y)
  c.scale(size / 440, size / 440)
  c.lineWidth = 10
  c.strokeStyle = navy
  c.fillStyle = crustColor
  c.lineJoin = 'round'
  const crust = new Path2D(
    'M-163 7 Q-204 -33 -155 -61 Q-154 -119 -99 -116 Q-68 -159 -27 -136 Q21 -172 58 -134 Q116 -140 129 -94 Q178 -90 173 -42 Q203 -19 165 7 L148 69 Q127 125 0 129 Q-128 125 -148 69 Z',
  )
  c.fill(crust)
  c.stroke(crust)
  for (const s of [-1, 1]) {
    c.save()
    c.scale(s, 1)
    c.beginPath()
    c.moveTo(0, 177)
    c.quadraticCurveTo(157, 171, 199, 52)
    c.stroke()
    for (let j = 0; j < 6; j++) {
      const a = 0.31 + j * 0.188
      c.beginPath()
      c.ellipse(203 * Math.cos(a), 185 * Math.sin(a), 8, 20, a - 0.29, 0, 7)
      c.fill()
      c.stroke()
    }
    c.restore()
  }
  c.beginPath()
  c.moveTo(-167, 1)
  for (let j = 0; j < 5; j++)
    c.quadraticCurveTo(-134 + j * 67, -38, -100 + j * 67, 1)
  c.lineTo(154, 54)
  for (let j = 0; j < 5; j++)
    c.quadraticCurveTo(123 - j * 62, 84, 92 - j * 62, 54)
  c.closePath()
  c.fill()
  c.stroke()
  c.lineWidth = 7
  for (const [u, v] of [
    [-126, -55],
    [-77, -104],
    [-32, -64],
    [26, -112],
    [62, -64],
    [106, -96],
    [-99, 87],
    [-44, 96],
    [58, 89],
  ]) {
    c.beginPath()
    c.moveTo(u, v)
    c.quadraticCurveTo(u + 14, v - 12, u + 33, v - 3)
    c.stroke()
  }
  c.restore()
}

// 左右の液晶は春の単品、中央は詰め合わせ。小さい画面でも生地の断面を大きく残す。
function seasonal(c: Canvas, photo: HTMLImageElement | null, berry: boolean) {
  c.save()
  c.beginPath()
  c.rect(0, 0, 480, 270)
  c.clip()
  c.fillStyle = berry ? '#db3e68' : '#e64a70'
  c.fillRect(0, 0, 480, 270)
  for (let i = 0; i < 9; i++) {
    rosette(c, 22 + i * 54, 14 + (i % 3) * 9, 8 + (i % 4), '#ffe9e8')
    rosette(c, 41 + i * 55, 250 - (i % 2) * 13, 8 + (i % 5), '#fff5cd')
  }
  c.translate(240, 135)
  c.rotate(berry ? -0.081 : 0.078)
  c.fillStyle = '#ffdf6f'
  c.fillRect(-279, -79, 558, 158)
  const x = berry ? -119 : 119
  c.beginPath()
  c.arc(x, 0, 108, 0, 2 * Math.PI)
  c.fillStyle = '#eaf9ff'
  c.fill()
  sample(c, photo, x, 0, 112, berry ? 2 : 3)
  text(c, '春 季 限 定', -x, -100, 22, 154, white)
  text(
    c,
    berry ? 'いちごミルク' : '春のカスタード',
    -x,
    -36,
    42,
    220,
    berry ? '#861037' : navy,
  )
  c.fillStyle = green
  c.beginPath()
  c.roundRect(-x - 100, 2, 200, 62, 30)
  c.fill()
  text(c, '１個  税込', -x - 50, 34, 15, 78, white)
  text(c, berry ? '350円' : '290円', -x + 40, 32, 38, 100, white)
  text(c, 'SAKURA   •   SPRING', -x, 98, 19, 194, white)
  c.restore()
}

export function displays(f: Face) {
  f.picture(
    0,
    2.174,
    -0.038,
    2.988,
    0.55,
    async (c) => {
      const photo = await loadPastry()
      c.scale(0.996 / 480, 0.55 / 270)
      for (let i = 0; i < 3; i++) {
        if (i === 1) menu(c, photo, 1, true)
        else seasonal(c, photo, i === 0)
        c.fillStyle = '#211e23'
        c.fillRect(0, 0, 7, 270)
        c.fillRect(474, 0, 6, 270)
        c.translate(480, 0)
      }
    },
    1.34,
    588,
  )
  f.picture(
    -0.066,
    0.966,
    0.016,
    2.416,
    0.303,
    async (c) => {
      const photo = await loadPastry()
      c.scale(0.403 / 480, 0.303 / 270)
      for (const i of [0, 0, 2, 1, 2, 1]) {
        menu(c, photo, i)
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
    async (c) => {
      const photo = await loadPastry()
      c.scale(0.482 / 480, 0.87 / 870)
      c.fillStyle = '#fff6e6'
      c.fillRect(0, 0, 480, 870)
      menu(c, photo, 1)
      for (let i = 0; i < 4; i++) {
        sample(c, photo, 91, 348 + i * 144, 67, [3, 1, 2, 0][i])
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
    async (c) => {
      const photo = await loadPastry()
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
        sample(c, photo, x + 51, 291, 38, [3, 1, 2][j % 3])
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
      glow.addColorStop(0.42, '#ffca00')
      glow.addColorStop(0.92, '#edb000')
      glow.addColorStop(1, '#f8c30e')
      c.fillStyle = glow
      c.fillRect(0, 0, w, 0.673)
      if (!front) return
      c.scale(0.001, 0.001)
      pastryMark(c, 1289, 302, 794, '#d3e6ff')
      // 文字の下で麦の穂を左右に開く。中央の茎から穂先へ少しずつ細くする。
      for (const side of [-1, 1]) {
        c.save()
        c.translate(2090, 487)
        c.scale(side, 1)
        c.fillStyle = white
        c.strokeStyle = white
        c.lineWidth = 8
        c.beginPath()
        c.moveTo(30, 0)
        c.quadraticCurveTo(284, 106, 549, -12)
        c.stroke()
        for (let k = 0; k < 9; k++) {
          const t = (k + 1) / 10
          const x = 31 + 519 * t,
            y = 212 * t * (1 - t) - 12 * t * t
          for (const s of [-1, 1]) {
            c.beginPath()
            c.ellipse(
              x,
              y + s * 24,
              31 - 7 * t,
              13 - 4 * t,
              s * 0.71 + 0.43 - 0.86 * t,
              0,
              Math.PI * 2,
            )
            c.fill()
          }
        }
        c.restore()
      }
      for (const [x, y] of [
        [870, 121],
        [900, 449],
        [1660, 399],
        [1720, 94],
      ]) {
        rosette(c, x, y, 41, white)
      }
      c.font = '800 143px system-ui,sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.strokeStyle = white
      c.lineWidth = 18
      c.strokeText('beard papa', 2090, 241, 802)
      text(c, 'beard papa', 2090, 241, 143, 802)
      text(
        c,
        '焼きたての皮に、できたてのクリーム',
        2090,
        395,
        37,
        729,
        navy,
        650,
      )
    },
    1.17,
    507,
  )
}

export function cornerDisplay(f: Face, round: boolean) {
  f.picture(
    0,
    1.365,
    -0.018,
    0.876,
    1.038,
    async (c) => {
      const photo = await loadPastry()
      c.scale(0.876 / 600, 1.038 / 713)
      c.fillStyle = '#eee7d5'
      c.fillRect(0, 0, 600, 713)
      for (let j = 0; j < 2; j++) {
        c.save()
        c.translate(j * 300, 0)
        c.fillStyle = j ? '#a81422' : '#fae6e0'
        c.fillRect(1, 0, 298, 711)
        const col = j ? white : '#842539'
        for (let k = 0; k < 4; k++) rosette(c, 34 + k * 73, 66, 20, '#ffb3b5')
        text(c, j ? '春の贈りもの' : '苺の季節', 150, 168, 42, 266, col)
        text(
          c,
          j ? 'よくばり３種セット' : '甘酸っぱい苺クリーム',
          150,
          219,
          23,
          244,
          col,
        )
        c.fillStyle = white
        c.beginPath()
        c.arc(150, 386, 138, 0, 7)
        c.fill()
        sample(c, photo, 151, 343, 74, j ? 0 : 2)
        sample(c, photo, 89, 430, 66, j ? 1 : 3)
        sample(c, photo, 205, 430, 66, 2)
        text(c, j ? '３個入  930円' : '１個  320円', 150, 566, 33, 261, col)
        text(c, '数量限定　｜　税込価格', 150, 614, 20, 233, col)
        text(c, 'SPRING COLLECTION', 150, 677, 17, 239, col)
        c.restore()
      }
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
      for (const [r, color] of [
        [319, navy],
        [312, '#57c3ff'],
        [238, navy],
        [226, '#ffe800'],
      ] as const) {
        c.fillStyle = color
        c.beginPath()
        c.arc(320, 320, r, 0, 7)
        c.fill()
      }
      for (const [name, s] of [
        ['CHOUX   ATELIER', 1],
        ['ビアードパパ', -1],
      ] as const) {
        Array.from(name).forEach((letter, i) => {
          c.save()
          c.translate(320, 320)
          c.rotate(s * (i - (name.length - 1) / 2) * (s === 1 ? 0.169 : 0.342))
          text(c, letter, 0, -271 * s, s === 1 ? 51 : 53, 54, navy)
          c.restore()
        })
      }
      for (const side of [-1, 1]) rosette(c, 320 + side * 273, 320, 23, navy)
      pastryMark(c, 320, 307, 423)
    },
    1.34,
  )
}

export function pastryFlag(c: Canvas) {
  c.scale(0.001, 0.001)
  c.fillStyle = '#bd4e63'
  c.fillRect(0, 0, 321, 452)
  for (let i = 0; i < 16; i++)
    rosette(
      c,
      14 + ((i * 91) % 296),
      29 + ((i * 123) % 399),
      18 + (i % 3) * 7,
      i % 3 ? '#fdbbce' : white,
    )
  c.fillStyle = '#ac1338'
  c.fillRect(7, 34, 307, 66)
  c.lineWidth = 5
  c.strokeStyle = white
  c.strokeRect(8, 14, 305, 427)
  text(c, 'SPRING FAIR', 160, 66, 45, 289, white)
  pastryMark(c, 160, 219, 218)
  c.fillStyle = white
  c.fillRect(9, 333, 303, 84)
  text(c, '春の限定セット', 160, 356, 31, 278, navy)
  text(c, '３個入  930円', 160, 393, 28, 233, '#a81338')
}

// 北側の踊り場の掲示には、これまでの季節の原画を使う。
export async function wallPoster(c: Canvas, red: boolean) {
  const photo = await loadPastry()
  c.scale(0.001, 0.001)
  const color = red ? '#bc1730' : '#087943'
  c.fillStyle = red ? '#bb1836' : '#f7e829'
  c.fillRect(0, 0, 758, 1056)
  for (let i = 0; i < 19; i++)
    rosette(
      c,
      44 + ((i * 137) % 679),
      39 + ((i * 89) % 348),
      23 + (i % 5) * 5,
      i % 3 ? '#fff4cf' : '#ee8493',
    )
  c.fillStyle = red ? white : color
  c.beginPath()
  c.roundRect(73, 48, 612, 137, 44)
  c.fill()
  text(
    c,
    red ? '春のおやつ市' : '花と暮らす',
    379,
    118,
    89,
    575,
    red ? color : white,
  )
  if (red) {
    c.fillStyle = '#fff7ef'
    c.fillRect(31, 208, 696, 797)
    c.strokeStyle = color
    c.lineWidth = 16
    c.strokeRect(41, 220, 676, 777)
    c.fillStyle = color
    c.fillRect(46, 835, 666, 65)
    text(c, '春の限定セットもご用意しています', 379, 867, 38, 651, white)
    for (let j = 0; j < 6; j++) {
      const x = 157 + (j % 3) * 220,
        y = 348 + Math.floor(j / 3) * 287
      sample(c, photo, x, y, 99, j % 4)
      c.strokeStyle = color
      c.lineWidth = 9
      c.strokeRect(x - 104, y - 108, 208, 277)
      text(
        c,
        [
          'ミルク',
          'ショコラ',
          'いちご',
          'カスタード',
          'ペアセット',
          '３種セット',
        ][j],
        x,
        y + 116,
        32,
        194,
      )
      text(
        c,
        ['300円', '350円', '320円', '280円', '580円', '930円'][j],
        x,
        y + 155,
        31,
        194,
        color,
      )
    }
  } else {
    // 春の花市。見出しの周囲から花束を立ち上げ、下段に開催日をまとめる。
    for (let i = 0; i < 17; i++) {
      const x = 104 + ((i * 97) % 556),
        y = 233 + ((i * 49) % 191)
      c.strokeStyle = '#167455'
      c.lineWidth = 8
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(379, 521)
      c.stroke()
      rosette(
        c,
        x,
        y,
        37 + (i % 4) * 8,
        ['#ed5b87', white, '#7f56a5', '#48af9d'][i % 4],
      )
    }
    c.fillStyle = white
    c.fillRect(59, 470, 640, 122)
    text(c, '週末の花の市', 379, 516, 63, 603, '#dc3966')
    text(c, '４月 土曜・日曜  ｜  駅前広場', 379, 580, 38, 592, color)
    c.fillStyle = color
    c.fillRect(49, 639, 660, 116)
    text(c, '午前10時から   全８回', 379, 697, 56, 621, white)
    for (let i = 0; i < 8; i++) {
      const x = 115 + (i % 4) * 177,
        y = i < 4 ? 802 : 879
      text(
        c,
        ['４日', '５日', '11日', '12日', '18日', '19日', '25日', '26日'][i],
        x,
        y,
        40,
        132,
        navy,
      )
      text(c, i % 2 ? '花束の実演' : '鉢植え相談', x, y + 36, 22, 148, color)
    }
  }
  text(
    c,
    red ? '数量限定  ｜  表示価格は税込です' : '雨天時は屋内の会場に変更します',
    379,
    964,
    31,
    619,
    color,
  )
}
