import * as T from 'three'

// 同じ広告でも壁と自立看板では縦横比が違う。文字と絵を面の大きさに合わせて配置し直す。
export function posterBatch(scene: T.Object3D) {
  const draw = (style: number, portrait: boolean) => {
    const canvas = document.createElement('canvas')
    const w = (canvas.width = portrait ? 360 : 640)
    const h = (canvas.height = portrait ? 720 : 320)
    const ctx = canvas.getContext('2d')!
    let seed = 927 + style
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const circle = (
      x: number,
      y: number,
      r: number,
      color: string | CanvasGradient,
    ) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    function title(
      text: string,
      x: number,
      y: number,
      size: number,
      color: string,
      width: number,
    ) {
      ctx.fillStyle = color
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `700 ${size}px system-ui, sans-serif`
      ctx.fillText(text, x, y, width)
    }
    const backgrounds = [
      ['#126b57', '#bae188'],
      ['#f9a228', '#e25225'],
      ['#152029', '#955f39'],
      ['#141e42', '#aa6a65'],
      ['#357392', '#d9e8d0'],
      ['#405741', '#112620'],
    ]
    const gradient = ctx.createLinearGradient(0, 0, 0, h)
    const [from, to] = backgrounds[style]
    gradient.addColorStop(0, from)
    gradient.addColorStop(1, to)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    const x = w * (portrait ? 0.5 : 0.73)
    const y = h * (portrait ? 0.62 : 0.52)
    const r = portrait ? 131 : 114
    if (style === 0 || style === 1) {
      for (let i = 0; i < 380; i++)
        circle(rand() * w, rand() * h, rand() ** 4 * 22 + 0.75, '#ffffff31')
      for (const side of [-1, 1]) {
        const cx = x + side * r * 0.67,
          cy = y + r * 0.57
        circle(cx, cy, r * 0.69, '#f9bc22')
        circle(cx, cy, r * 0.644, '#fff8b8')
        for (let j = 0; j < 11; j++) {
          const a = j * 0.571
          ctx.beginPath()
          ctx.moveTo(cx, cy)
          ctx.arc(cx, cy, r * 0.59, a + 0.02, a + 0.55)
          ctx.fillStyle = style ? '#ff8321' : '#ffde22'
          ctx.fill()
        }
        for (let j = 0; j < 480; j++) {
          const a = rand() * 6.28,
            d = rand() * r * 0.56
          circle(
            cx + Math.cos(a) * d,
            cy + Math.sin(a) * d,
            rand() * 1.8,
            '#ffffff88',
          )
        }
      }
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(0.153)
      const tall = portrait ? 380 : 233
      const g = ctx.createLinearGradient(-r * 0.42, 0, r * 0.42, 0)
      for (const [i, c] of [
        '#7b440e',
        '#f88d12',
        '#f9c850',
        '#fffaad',
        '#dd7a18',
        '#9b3d08',
      ].entries())
        g.addColorStop(i / 5, c)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.roundRect(-r * 0.42, -tall * 0.45, r * 0.84, tall * 0.91, 20)
      ctx.fill()
      ctx.fillStyle = '#f4efdf'
      ctx.fillRect(-r * 0.39, -tall * 0.48, r * 0.78, 13)
      ctx.fillStyle = style ? '#b62821' : '#116048'
      ctx.fillRect(-r * 0.42, -tall * 0.17, r * 0.84, tall * 0.36)
      title(style ? 'みかん' : '檸檬', 0, 0, 30, '#fffdea', r * 0.72)
      for (let i = 0; i < 180; i++)
        circle(
          (rand() - 0.5) * r * 0.79,
          (rand() - 0.5) * tall * 0.84,
          rand() * 1.81,
          '#ffffff6f',
        )
      ctx.restore()
      if (style === 0) {
        for (let i = 0; i < 34; i++) {
          ctx.fillStyle = i % 3 ? '#ffe0e7d9' : '#fffafae3'
          ctx.beginPath()
          ctx.ellipse(
            rand() * w,
            rand() * h,
            3 + rand() * 5,
            7 + rand() * 6,
            rand() * Math.PI,
            0,
            2 * Math.PI,
          )
          ctx.fill()
        }
      }
    } else if (style === 2) {
      circle(x, y, r, '#cfb092')
      circle(x, y, r * 0.93, '#fff3db')
      circle(x, y, r * 0.78, '#3f1808')
      for (let i = 0; i < 880; i++) {
        const a = rand() * 6.28,
          d = r * (0.62 + 0.14 * rand())
        circle(x + d * Math.cos(a), y + d * Math.sin(a), 2 * rand(), '#d49a56')
      }
      for (let j = 0; j < 7; j++) {
        ctx.strokeStyle = '#fce2bc'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.arc(x, y + 31 - j * 10, 30 - j * 3, 0.23, Math.PI - 0.23)
        ctx.stroke()
      }
    } else if (style === 3) {
      for (let i = 0; i < 280; i++)
        circle(rand() * w, rand() * h, 0.4 + rand() * 1.2, '#eef4ff9d')
      circle(x, y - 39, 48, '#f3efb9')
      for (let i = 0; i < w; i += 18) {
        const top = h * (0.62 + 0.23 * rand())
        ctx.fillStyle = '#141b32'
        ctx.fillRect(i, top, 19, h - top)
        ctx.fillStyle = '#eec180'
        for (let j = top + 6; j < h; j += 8)
          if (rand() < 0.47) ctx.fillRect(i + 3, j, 11, 3)
      }
    } else if (style === 4) {
      // 奥の山は空に近い色にし、手前には新緑と山桜が混じる斜面を描く。
      for (const [i, color] of [
        '#9fbabd',
        '#659699',
        '#477971',
        '#29584b',
      ].entries()) {
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(0, h)
        for (let j = 0; j <= w; j += 3) {
          const ridge =
            0.48 +
            i * 0.119 +
            Math.sin(j * 0.015 + i * 1.38) * 0.075 +
            Math.cos(j * 0.038 + i) * 0.023
          ctx.lineTo(j, h * ridge + rand() * 6)
        }
        ctx.lineTo(w, h)
        ctx.fill()
      }
      for (let i = 0; i < 68; i++) {
        const u = w * rand(),
          v = h * (0.94 - (0.35 * u) / w + 0.27 * rand())
        const petals =
          i % 4 === 0
            ? ['#f1abb3', '#ffd6dc', '#ffecee']
            : ['#629346', '#96b54d', '#c0d764']
        for (let j = 0; j < 34; j++) {
          const a = rand() * 6.28,
            radius = rand() * 29
          circle(
            u + radius * Math.sin(a),
            v + radius * 0.63 * Math.cos(a),
            3 + rand() * 7,
            `${petals[j % 3]}ba`,
          )
        }
      }
      for (let i = 0; i < 85; i++) {
        const u = rand(),
          v = 0.075 + u * 0.31 + 0.083 * Math.sin(8 * u)
        const px = w * (1 - u * 0.46) + rand() * 55,
          py = h * v - 44 * rand()
        const size = 1.9 + rand() * 6
        for (let j = 0; j < 5; j++)
          circle(
            px + size * Math.cos(j * 1.257),
            py + size * Math.sin(j * 1.257),
            size * 0.79,
            i % 3 ? '#ffd7e4e1' : '#fff4ef',
          )
        circle(px, py, size * 0.34, '#cb6475')
      }
    } else {
      for (let i = 0; i < 27; i++) {
        const x = rand() * w
        ctx.fillStyle = '#192d20'
        ctx.fillRect(x, 0, rand() * 8 + 1, h)
      }
      const leaf = ['#70905b', '#32533a', '#538455', '#c4ce78']
      for (let i = 0; i < 3000; i++) {
        const size = 2 + rand() ** 3 * 18
        circle(
          rand() * w,
          rand() * h,
          size,
          leaf[i % 4] + (i % 2 ? 'ac' : '78'),
        )
      }
    }
    const label = [
      '春のレモン',
      'ひとくちの太陽',
      '珈琲の時間',
      '星空を見に',
      '春を歩く',
      '森の休日',
    ][style]
    const cx = portrait ? w / 2 : w * 0.27
    const cy = portrait ? h * 0.161 : h * 0.392
    ctx.shadowBlur = 14
    ctx.shadowColor = '#1c171eaa'
    ctx.shadowOffsetY = 3
    title(
      label,
      cx,
      cy,
      portrait ? 46 : 44,
      '#fffbeb',
      portrait ? w * 0.89 : w * 0.48,
    )
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    const en = [
      'LEMON SODA',
      'ORANGE',
      'COFFEE',
      'NIGHT SKY',
      'SPRING',
      'WEEKEND',
    ][style]
    title(en, cx, cy + 51, 23, '#fff8e4', w * 0.68)
    ctx.fillStyle = '#fdf7ed'
    ctx.fillRect(0, h * 0.939, w, h * 0.061)
    title(
      [
        '炭酸飲料',
        '果汁飲料',
        'カフェ',
        '天体観望会',
        '高尾の山桜',
        '武蔵野散歩',
      ][style],
      w * 0.5,
      h * 0.969,
      portrait ? 21 : 14,
      '#2a2e38',
      w * 0.72,
    )
    const pixels = ctx.getImageData(0, 0, w, h)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const noise = (rand() - 0.5) * 23
      for (let c = 0; c < 3; c++) pixels.data[i + c] += noise
    }
    ctx.putImageData(pixels, 0, 0)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    return new T.MeshBasicMaterial({
      map,
      color: portrait ? 0xffffff : 0xb3b4b4,
    })
  }
  const faces = new Map<number, T.MeshBasicMaterial>()
  const geometry = new T.PlaneGeometry()
  function add(
    style: number,
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    angle: number,
  ) {
    const i = style + (width < depth ? 6 : 0)
    if (!faces.has(i)) faces.set(i, draw(style, width < depth))
    const mesh = new T.Mesh(geometry, faces.get(i))
    mesh.position.set(x, y, z)
    mesh.scale.set(width, depth, 1)
    mesh.rotation.y = (angle * Math.PI) / 2
    scene.add(mesh)
  }
  return add
}
export function posters(scene: T.Scene) {
  const add = posterBatch(scene)
  for (const z of [-19, 0, 19]) {
    add(0, 0.018, 1.11, z - 0.545, 0.882, 1.896, -1)
    add(1, 0.018, 1.11, z + 0.545, 0.882, 1.896, -1)
  }
  for (const side of [-1, 1]) {
    for (const [i, x] of [-15, -10, -5, 6, 11, 16].entries()) {
      if (x === -5 || x === -10) continue
      add(
        (i + (side + 1) * 2) % 6,
        x,
        7.61,
        side * 24.672,
        3.09,
        1.72,
        side > 0 ? 2 : 0,
      )
    }
  }
  return add
}
