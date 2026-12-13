import { type Face, steel } from './store-materials'

const ink = '#211c20'
const brush = '"YuMincho", "Hiragino Mincho ProN", serif'
const script = '"Snell Roundhand", "Brush Script MT", cursive'
const sans = '"Hiragino Kaku Gothic ProN",sans-serif'

// 店名は通常のフォントで組む。幅は正面から見た文字の列全体の長さ。
function text(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  font = sans,
  style = 'bold',
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  ctx.font = `${style} 100px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const metrics = ctx.measureText(name)
  ctx.scale(w / metrics.width, h / 100)
  ctx.shadowColor = '#3d281ba8'
  ctx.shadowBlur = 5
  ctx.shadowOffsetY = 6
  ctx.shadowOffsetX = 2
  ctx.fillText(name, 0, 0)
  ctx.shadowColor = 'transparent'
  ctx.fillText(name, 0, -2)
  ctx.restore()
}

type Label =
  | 'mini'
  | 'potato'
  | 'market'
  | 'donut'
  | 'koto'
  | 'gimbap'
  | 'papa'
  | 'rice'
  | 'sushi'
  | 'green'
function title(ctx: CanvasRenderingContext2D, label: Label, x: number) {
  switch (label) {
    case 'mini':
      text(
        ctx,
        'Mini One',
        x,
        0.29,
        1.65,
        0.36,
        '#b0172f',
        script,
        'italic bold',
      )
      break
    case 'potato':
      text(ctx, '松蔵ポテト', x, 0.3, 1.29, 0.21, '#42312d', brush)
      break
    case 'market':
      text(
        ctx,
        'QUEEN’S ISETAN',
        x,
        0.31,
        1.95,
        0.26,
        ink,
        'Impact, "Arial Narrow",sans-serif',
      )
      break
    case 'donut':
      text(
        ctx,
        'Krispy Kreme',
        x,
        0.29,
        2,
        0.34,
        '#b51225',
        script,
        'italic bold',
      )
      break
    case 'koto':
      text(ctx, 'コ ト イ チ', x, 0.29, 1.29, 0.23, ink)
      break
    case 'gimbap':
      for (const [i, word] of ['angnam', 'imbap'].entries()) {
        const left = x - 0.94 + i * 1.04
        text(ctx, 'G', left, 0.24, 0.195, 0.28, '#b18430')
        text(ctx, word, left + 0.48, 0.27, 0.76, 0.205, ink)
      }
      text(ctx, 'カンナムキンパ', x + 0.48, 0.43, 0.7, 0.079, ink)
      break
    case 'papa':
      text(ctx, 'ビアードパパの作りたて工房', x, 0.3, 3.02, 0.225, '#162951')
      break
    case 'rice':
      text(ctx, 'ほんのり屋', x, 0.287, 1.34, 0.29, ink, brush)
      break
    case 'sushi':
      text(
        ctx,
        'C H I Y O D A    S U S H I',
        x,
        0.3,
        2.26,
        0.26,
        '#55504b',
        'sans-serif',
        '400',
      )
      break
    case 'green':
      text(
        ctx,
        'Green',
        x - 0.69,
        0.286,
        1.04,
        0.27,
        '#2d5526',
        'Georgia,serif',
      )
      text(
        ctx,
        'gourmet',
        x + 0.58,
        0.286,
        1.34,
        0.27,
        '#84a92e',
        'Georgia,serif',
      )
  }
}

export function eave(
  { add, picture }: Face,
  w: number,
  label?: Label,
  offset = 0,
  louvers = false,
) {
  add(0, 2.78, -0.097, w, 0.56, 0.19, 0xdacbaa)
  add(0, 2.508, -0.075, w, 0.032, 0.19, 0xa89777, 'metal')
  add(0, 3.08, -0.05, w, 0.046, 0.087, 0xffebc7, 'light')
  picture(
    0,
    2.79,
    0,
    w,
    0.54,
    (ctx) => {
      const glow = ctx.createLinearGradient(0, 0, 0, 0.54)
      glow.addColorStop(0, '#fffbf0')
      glow.addColorStop(0.45, '#f4e8cc')
      glow.addColorStop(1, '#c8bba2')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, w, 0.54)
      ctx.lineWidth = 0.008
      ctx.strokeStyle = '#9c886c90'
      ctx.shadowColor = '#fff'
      ctx.shadowOffsetY = -3
      for (let i = -0.2; i < w; i += 1.22) {
        ctx.beginPath()
        ctx.moveTo(i, 0.54)
        ctx.lineTo(i + 0.46, 0)
        ctx.lineTo(i + 0.92, 0.54)
        ctx.lineTo(i + 1.1, 0)
        ctx.moveTo(i, 0.4)
        ctx.bezierCurveTo(i + 0.5, 0.44, i + 0.48, 0.27, i + 1.22, 0.4)
        ctx.stroke()
      }
      if (label) title(ctx, label, w / 2 + offset)
    },
    1.46,
  )
  if (louvers) {
    add(0, 3.67, -0.156, w, 1.24, 0.03, 0xefbd82)
    add(0, 3.33, -0.147, w, 0.499, 0.032, 0xffd699, 'light')
    for (let i = 0; i < 10; i++)
      add(0, 3.16 + i * 0.12, -0.064, w, 0.061, 0.13, 0x533b2c, 'wood')
    for (let i = 0.34; i < w; i += 1.48)
      add(i - w / 2, 3.66, -0.145, 0.028, 1.14, 0.035, 0x392b22)
  }
}

export function board(
  { add, picture }: Face,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  name: string,
  bg: string,
  fg = ink,
  vertical = false,
) {
  if (!vertical) add(x, y, z - 0.032, w + 0.044, h + 0.044, 0.061, 0x493a32)
  picture(
    x,
    y,
    z,
    w,
    h,
    (ctx) => {
      ctx.fillStyle = bg
      if (!vertical) ctx.fillRect(0, 0, w, h)
      if (vertical) {
        ctx.translate(w, 0)
        ctx.rotate(Math.PI / 2)
        text(
          ctx,
          name,
          h / 2,
          w / 2,
          h * 0.91,
          w * 0.59,
          ink,
          'Impact,"Arial Narrow",sans-serif',
        )
      } else text(ctx, name, w / 2, h * 0.53, w * 0.75, h * 0.69, fg, brush)
    },
    1.3,
  )
}

// 店頭のパンの写真とシューの液晶メニューは、焼き色とクリームを描いて代える。
export function foodPanel(
  { add, picture }: Face,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  bread = false,
) {
  add(x, y, z - 0.022, w + 0.033, h + 0.033, 0.041, bread ? steel : 0x14171a)
  picture(
    x,
    y,
    z,
    w,
    h,
    (ctx) => {
      ctx.scale(w, h)
      ctx.fillStyle = bread ? '#ffdfa1' : '#69c89f'
      ctx.fillRect(0, 0, 1, 1)
      if (!bread) {
        ctx.fillStyle = '#80503a'
        ctx.beginPath()
        ctx.ellipse(0.736, 0.646, 0.462, 0.189, -0.08, 0, Math.PI * 2)
        ctx.fill()
      }
      for (let i = 0; i < (bread ? 9 : 1); i++) {
        ctx.save()
        ctx.translate(
          bread ? 0.14 + 0.34 * (i % 3) : 0.696,
          bread ? 0.136 + 0.291 * Math.floor(i / 3) : 0.404,
        )
        ctx.rotate(bread ? i * 2 : -0.213)
        ctx.scale(bread ? 1.16 : 1, bread ? 0.53 : 1.25)
        const pastry = ctx.createRadialGradient(
          -0.087,
          -0.13,
          0.003,
          0,
          0.02,
          0.255,
        )
        pastry.addColorStop(0, '#ffeca1')
        pastry.addColorStop(0.48, '#ca7329')
        pastry.addColorStop(0.76, '#873e1e')
        pastry.addColorStop(1, '#48231b')
        ctx.fillStyle = pastry
        ctx.beginPath()
        for (let j = 0; j < 100; j++) {
          const a = (j * Math.PI) / 50
          const r = 0.246 + 0.012 * Math.sin(a * 19) + 0.009 * Math.sin(a * 37)
          ctx.lineTo(r * Math.cos(a), r * Math.sin(a))
        }
        ctx.fill()
        if (!bread) {
          ctx.fillStyle = '#ffecbc'
          ctx.beginPath()
          ctx.ellipse(0, 0.037, 0.203, 0.153, 0, 0, 2 * Math.PI)
          ctx.fill()
          ctx.fillStyle = '#ffce67'
          ctx.beginPath()
          ctx.ellipse(-0.04, 0.046, 0.127, 0.123, 0, 0, 2 * Math.PI)
          ctx.fill()
        } else {
          for (let j = -2; j <= 2; j++) {
            ctx.strokeStyle = '#853a19'
            ctx.lineWidth = 0.014
            ctx.beginPath()
            ctx.ellipse(
              0.084 * j,
              0,
              0.063,
              0.224 - 0.048 * Math.abs(j),
              0,
              -1.8,
              1.8,
            )
            ctx.stroke()
          }
        }
        ctx.restore()
      }
      if (!bread) {
        ctx.fillStyle = '#14368c'
        ctx.fillRect(0, 0.697, 1, 0.303)
        text(ctx, 'パイシュークリーム', 0.54, 0.812, 0.71, 0.147, 'white')
        ctx.fillStyle = '#ffda4b'
        ctx.fillRect(0.38, 0.894, 0.34, 0.095)
        text(ctx, 'カスタードクリーム', 0.55, 0.947, 0.296, 0.067, ink)
      }
    },
    1.53,
  )
}

// 島棚の上にある横長の札。日付と写真の下の細かい文字は読めないので省く。
export function fairPoster(c: CanvasRenderingContext2D) {
  const wash = c.createLinearGradient(0, 0, 0, 0.36)
  wash.addColorStop(0, '#fce3d6')
  wash.addColorStop(0.56, '#fff7da')
  wash.addColorStop(1, '#909dc6')
  c.fillStyle = wash
  c.fillRect(0, 0, 0.91, 0.36)
  for (const [i, x] of [0.21, 0.4].entries()) {
    c.fillStyle = i ? '#efce56' : '#cc4035'
    c.beginPath()
    c.arc(x, 0.128, i ? 0.068 : 0.1, 0, 2 * Math.PI)
    c.fill()
  }
  text(c, '高知', 0.258, 0.151, 0.275, 0.144, ink, brush)
  text(c, '＆', 0.458, 0.165, 0.071, 0.081, ink, brush)
  text(c, '四国', 0.62, 0.11, 0.239, 0.119, ink, brush)
  text(c, 'フェア', 0.595, 0.213, 0.173, 0.061, ink)
  text(c, 'QUEEN’S ISETAN', 0.45, 0.304, 0.24, 0.028, ink)
}

export function deliPoster(c: CanvasRenderingContext2D) {
  const yellow = c.createLinearGradient(0, 0, 0.18, 0.34)
  yellow.addColorStop(0, '#f3c434')
  yellow.addColorStop(0.55, '#fff0be')
  yellow.addColorStop(1, '#db9624')
  c.fillStyle = yellow
  c.fillRect(0, 0, 1.07, 0.34)
  for (let i = 0; i < 38; i++) {
    const x = (i % 2 === 0 ? 0.09 : 0.98) + 0.066 * Math.sin(i * 2.1)
    const y = 0.227 + 0.067 * Math.cos(i * 1.34)
    c.fillStyle = ['#93481f', '#ab6024', '#d98e38', '#e9ad4b'][i % 4]
    c.beginPath()
    c.ellipse(x, y, 0.067, 0.042, i, 0, 2 * Math.PI)
    c.fill()
  }
  text(c, '第14回', 0.535, 0.083, 0.176, 0.053, ink)
  text(c, 'からあげグランプリ', 0.535, 0.19, 0.723, 0.092, ink)
}
