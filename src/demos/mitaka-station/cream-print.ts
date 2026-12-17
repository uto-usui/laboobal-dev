import pastryUrl from './assets/choux.webp?url'

type Canvas = CanvasRenderingContext2D
const navy = '#142d79'
const white = '#fffdf7'

// 北側の踊り場の掲示には、これまでの季節の原画を使う。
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
