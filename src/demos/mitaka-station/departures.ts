import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { onModel } from './equipment'
import { localBoards } from './layout'
import { localDirection } from './wayfinding'

interface Row {
  track: number
  time: string
  destination: string
  type: string
  status: string
}

// 西の改札から見て、左から快速上り、快速下り、各駅停車。
const boards = [
  {
    z: -2.85,
    width: 2.3,
    first: 5,
    heading: '中野・新宿・東京方面',
    english: 'for Nakano, Shinjuku & Tokyo',
    stops: '三鷹 吉祥寺 荻窪 中野 新宿 四ツ谷 御茶ノ水 神田 東京',
  },
  {
    z: -0.37,
    width: 2.3,
    first: 3,
    heading: '立川・八王子・高尾方面',
    english: 'for Tachikawa, Hachioji & Takao',
    stops:
      '三鷹 武蔵境 東小金井 武蔵小金井 国分寺 西国分寺 国立 立川 日野 豊田 八王子 西八王子 高尾',
  },
  {
    z: 2.7,
    width: 2.6,
    first: 1,
    heading: '中野・新宿・千葉方面',
    english: 'for Nakano, Shinjuku & Chiba',
    stops:
      '三鷹 吉祥寺 荻窪 中野 新宿 四ツ谷 御茶ノ水 秋葉原 錦糸町 新小岩 市川 西船橋 船橋 津田沼 千葉',
  },
]

const width = 1536
const white = '#f6f3ff'
const amber = '#ff8122'
const green = '#3ee84b'

function surface(height: number, scale = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    limit: number,
    color = white,
  ) {
    ctx.font = `500 ${size}px "Helvetica Neue", "Hiragino Sans", "Yu Gothic", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(value, x, y, limit)
  }
  function row(y: number) {
    ctx.setTransform(scale, 0, 0, scale, 0, y * scale)
  }
  return { ctx, map, text, rect, scale, row }
}

type Surface = ReturnType<typeof surface>

function labels({ ctx, rect, text }: Surface, board: (typeof boards)[number]) {
  const local = board.first === 1
  const stripe = local ? '#e7be13' : '#ef6128'
  const name = local ? '中央・総武線（各駅停車）' : '中央線（快速）'
  const fascia = ctx.createLinearGradient(0, 0, 0, 128)
  fascia.addColorStop(0, '#25262b')
  fascia.addColorStop(0.15, '#42444a')
  fascia.addColorStop(1, '#303137')
  ctx.fillStyle = fascia
  ctx.fillRect(0, 0, width, 128)
  text(name, 380, 45, 54, 660)
  text(
    local ? 'Chuo-Sobu Line (Local)' : 'Chuo Line (Rapid)',
    380,
    96,
    29,
    645,
    '#d9dadd',
  )
  rect(748, 0, 40, 128, stripe)
  text(board.heading, 1142, 45, 50, 650)
  text(board.english, 1142, 96, 29, 650, '#d9dadd')

  const ink = '#19293c'
  rect(0, 128, width, 192, '#dee1df')
  text(`${name}　主要駅のご案内`, width / 2, 150, 26, 1120, ink)
  rect(42, 176, 1450, 15, stripe)
  const stops = board.stops.split(' ')
  stops.forEach((stop, i) => {
    const x = 72 + (i * 1380) / (stops.length - 1)
    rect(x - 9, 174, 18, 19, ink)
    rect(x - 6, 177, 12, 13, '#ffffff')
    const major = board.heading.includes(stop)
    if (!i || major) rect(x - 24, 193, 48, 120, i ? '#276494' : '#bf2435')
    const step = Math.min(38, 115 / stop.length)
    for (const [j, c] of [...stop].entries())
      text(
        c,
        x,
        199 + (j + 0.5) * step,
        Math.min(32, step),
        36,
        i && !major ? ink : white,
      )
  })
  const shade = ctx.createLinearGradient(0, 128, 0, 174)
  shade.addColorStop(0, '#11182464')
  shade.addColorStop(1, '#11182400')
  ctx.fillStyle = shade
  ctx.fillRect(0, 128, width, 39)
  for (const x of [18, width - 18]) {
    for (const y of [18, 110, 148, 302]) {
      ctx.beginPath()
      ctx.arc(x, y, 5, 0, 2 * Math.PI)
      ctx.fillStyle = '#858686'
      ctx.fill()
      rect(x - 3, y - 1, 6, 2, '#242728')
    }
  }
}

function dial({ ctx, rect, text }: Surface, minute: number) {
  const ink = '#222418'
  ctx.translate(160, 160)
  rect(-160, -160, 320, 320, '#bac438')
  const shade = ctx.createRadialGradient(0, 0, 91, 0, 0, 214)
  shade.addColorStop(0, '#24250900')
  shade.addColorStop(1, '#242509a0')
  ctx.fillStyle = shade
  ctx.fillRect(-160, -160, 320, 320)
  for (let i = 1; i <= 60; i++) {
    const a = (i * Math.PI) / 30
    ctx.save()
    ctx.rotate(a)
    rect(-2, -153, 4, i % 5 ? 6 : 14, ink)
    ctx.restore()
    if (i % 5 === 0)
      text(String(i / 5), 115 * Math.sin(a), -115 * Math.cos(a), 30, 52, ink)
  }
  for (const [minutes, length, w] of [
    [(minute % 720) / 12, 85, 12],
    [minute % 60, 128, 7],
  ]) {
    ctx.save()
    ctx.rotate((minutes * Math.PI) / 30)
    rect(-w / 2, -length, w, length + 19, ink)
    ctx.restore()
  }
}

function display({ rect, text }: Surface, rows: Row[], local: boolean) {
  rect(0, 0, width, 320, '#101116')
  rows.forEach(({ track, time, destination, type, status }, i) => {
    const y = local ? 91 + i * 136 : 66 + i * 95
    const dest =
      destination.length === 2 ? [...destination].join('　') : destination
    if (local) {
      text('総武線', 145, y, 80, 215, amber)
      text(type, 402, y, 80, 248, green)
      text(dest, 684, y, 90, 265, amber)
      text(status, 933, y, 50, 188, amber)
    } else {
      rect(42, y - 42, 286, 86, type.includes('特快') ? '#1957b8' : '#c92a1f')
      text(type, 185, y, 70, 261)
      text(dest, 555, y, 82, 410)
      if (status)
        text(`${track}番線　${status}`, 393 + i * 746, 261, 58, 706, amber)
    }
    text(time, local ? 1174 : 1086, y, 93, 252, local ? green : white)
    text(String(track), 1370, y, 93, 97, local ? amber : white)
    text('番線', 1470, y, 40, 96, '#949494')
  })
}

function ledMaterial(map: T.Texture) {
  return new T.ShaderMaterial({
    uniforms: { display: { value: map } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 world;
      void main() {
        vUv = uv;
        world = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D display;
      varying vec2 vUv;
      varying vec3 world;
      void main() {
        // 文字の輪郭を保ち、粒が画素より細かくなる前に平均輝度へ戻す。
        vec2 grid = vUv * vec2(320.,204.);
        vec2 footprint = fwidth(grid);
        float detail = 1. - smoothstep(.24,.62,max(footprint.x,footprint.y));
        float r = length(fract(grid) - .5);
        float dotLight = 1. - smoothstep(.29,.49,r);
        vec3 light = texture2D(display,vUv).rgb;
        light *= mix(1.8,.06 + 3.55 * dotLight,detail);
        // アクリルの表面に、通路に沿って5mごとに並ぶ天井灯が映る。
        vec3 view = normalize(cameraPosition - world);
        float hit = world.z - view.z * (10.2 - world.y) / max(.05,-view.y);
        float lane = abs(mod(hit,5.) - 2.5);
        float strip = 1. - smoothstep(.06,.19 + fwidth(hit),lane);
        float glare = pow(1. - abs(view.x), 3.);
        light += vec3(.08,.1,.14) * glare;
        light += vec3(.019,.017,.014) * strip * smoothstep(.06,.24,-view.y);
        gl_FragColor = vec4(light,1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

// 面ごとに同じ範囲を切り出し、裏側は板を回して文字を正立させる。
function faces(
  parts: T.BufferGeometry[],
  sheet: Surface,
  z: number,
  y: number,
  w: number,
  h: number,
  depth: number,
  top: number,
  pixels: number,
  span = width,
  reverseTop = top,
) {
  for (const side of [-1, 1]) {
    const face = new T.PlaneGeometry(w, h)
    const uv = face.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (2 + uv.getX(i) * (span - 4)) / width,
        1 -
          ((side > 0 ? reverseTop : top) +
            2 +
            (1 - uv.getY(i)) * (pixels - 4)) /
            (sheet.ctx.canvas.height / sheet.scale),
      )
    }
    face.rotateY((side * Math.PI) / 2)
    face.translate(side * depth, y, z)
    parts.push(face)
  }
}

// 1・2番線の西階段。時計は広場の文字盤を共有し、番線ごとに次の2本を出す。
function localDisplays(scene: T.Scene, clock: Surface) {
  const { x, y, z, offset, width: w } = localBoards
  const group = new T.Group()
  group.position.set(x, y, z)
  scene.add(group)
  const dialParts: T.BufferGeometry[] = [],
    titles: T.BufferGeometry[] = [],
    screens: T.BufferGeometry[] = []
  faces(dialParts, clock, 0, 0, 0.504, 0.504, 0.112, 960, 320, 320)
  const fixed = surface(4 * 180)
  const led = surface(2 * 288)
  for (const i of [0, 1]) {
    const at = i ? -offset : offset
    const top = i * 360
    for (const side of [0, 1]) {
      const left = side !== i
      fixed.row(top + side * 180)
      fixed.rect(0, 0, width, 180, '#444648')
      fixed.text(String(i + 1), left ? 107 : 1429, 90, 158, 144)
      const line = left ? 468 : 1068
      const destination = left ? 1152 : 384
      fixed.text('中央・総武線', line, 37, 57, 425)
      fixed.text('（各駅停車）', line, 97, 54, 425)
      fixed.text('Chūō・Sōbu Line (Local)', line, 150, 33, 430)
      fixed.rect(left ? 695 : 790, 0, 51, 180, '#edc630')
      fixed.text(localDirection[0], destination, 36, 48, 692)
      fixed.text(localDirection[1], destination, 85, 29, 692)
      fixed.text('地下鉄東西線　Subway Tōzai Line', destination, 140, 38, 674)
    }
    faces(
      titles,
      fixed,
      at,
      0.23,
      w - 0.065,
      0.28,
      0.123,
      top,
      180,
      width,
      top + 180,
    )
    faces(screens, led, at, -0.134, w - 0.092, 0.416, 0.123, i * 288, 288)
  }
  group.add(
    new T.Mesh(
      mergeGeometries(dialParts),
      new T.MeshBasicMaterial({ map: clock.map }),
    ),
    new T.Mesh(
      mergeGeometries(titles),
      new T.MeshBasicMaterial({ map: fixed.map }),
    ),
    new T.Mesh(mergeGeometries(screens), ledMaterial(led.map)),
  )
  let previous = ''
  return (rows: Row[], following: Row[]) => {
    const key = rows
      .slice(0, 2)
      .map((r) => r.time)
      .join()
    if (key === previous) return
    previous = key
    led.rect(0, 0, width, 576, '#101116')
    for (const i of [0, 1]) {
      for (const [j, row] of [rows[i], following[i]].entries()) {
        const y = i * 288 + 76 + j * 137
        led.text('総武線', 204, y, 97, 300, amber)
        led.text('各駅停車', 566, y, 99, 398, green)
        led.text(row.destination, 955, y, 111, 340, amber)
        led.text(row.time, 1320, y, 117, 336, green)
      }
    }
    led.map.needsUpdate = true
  }
}

export function departures(scene: T.Scene) {
  const group = new T.Group()
  group.position.set(-24, 9.1, 0)
  scene.add(group)
  const metal: T.BufferGeometry[] = []
  const print: T.BufferGeometry[] = []
  const screens: T.BufferGeometry[] = []
  const fixed = surface(1280, 2)
  const led = surface(960, 2)
  onModel(scene, 'gates', (root) => {
    // 区画が届いた後も、時刻・方面・番線は運行中の列車から更新する。
    root.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const mat = node.material
      if (mat.name.startsWith('Times') || mat.name === 'LiveClock') {
        mat.uniforms.live.value = mat.name === 'LiveClock' ? fixed.map : led.map
      }
    })
    group.visible = false
  })

  function box(
    z: number,
    y: number,
    w: number,
    h: number,
    d: number,
    color: number,
    x = 0,
  ) {
    const part = new RoundedBoxGeometry(d, h, w, 1, 0.008)
    part.translate(x, y, z)
    const tint = new T.Color(color)
    const colors = new T.BufferAttribute(
      new Float32Array(part.getAttribute('position').count * 3),
      3,
    )
    for (let i = 0; i < colors.count; i++)
      colors.setXYZ(i, tint.r, tint.g, tint.b)
    part.setAttribute('color', colors)
    metal.push(part)
  }
  function hanger(z: number, bottom: number) {
    box(z, (bottom + 1.4) / 2, 0.04, 1.4 - bottom, 0.048, 0x35383a)
    box(z, bottom + 0.026, 0.084, 0.052, 0.104, 0x444849)
    box(z, 1.37, 0.13, 0.06, 0.14, 0x48494b)
  }

  boards.forEach((board, i) => {
    const { z, width: w } = board
    const top = i * 320
    fixed.row(top)
    labels(fixed, board)
    box(z, 0.155, w - 0.006, 0.79, 0.24, 0x393b3d)
    box(z, -0.402, w - 0.046, 0.296, 0.078, 0x848989)
    box(z, -0.245, w - 0.1, 0.03, 0.192, 0x545555)
    for (const side of [-1, 1]) {
      hanger(z + side * w * 0.38, 0.55)
      box(z + side * (w / 2 - 0.013), 0.155, 0.024, 0.786, 0.257, 0x6e7072)
      for (let j = 0; j < 5; j++)
        box(
          z + side * (w / 2 - 0.003),
          0.32 + j * 0.031,
          0.006,
          0.014,
          0.155,
          0x16191c,
        )
      box(z, 0.526, w - 0.04, 0.018, 0.02, 0x57595c, side * 0.124)
      box(z, -0.216, w - 0.04, 0.028, 0.023, 0x535558, side * 0.124)
    }
    faces(print, fixed, z, 0.417, w - 0.06, 0.194, 0.122, top, 128)
    faces(print, fixed, z, -0.402, w - 0.068, 0.272, 0.041, top + 128, 192)
    faces(screens, led, z, 0.058, w - 0.057, 0.51, 0.122, top, 320)
  })
  fixed.row(960)
  const showLocal = localDisplays(scene, fixed)
  let shownMinute = -1
  hanger(1.09, 0.414)
  box(1.09, 0.144, 0.54, 0.54, 0.22, 0x393b3d)
  faces(print, fixed, 1.09, 0.144, 0.453, 0.453, 0.112, 960, 320, 320)
  group.add(
    new T.Mesh(
      mergeGeometries(metal),
      new T.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.46,
        roughness: 0.36,
      }),
    ),
    new T.Mesh(
      mergeGeometries(print),
      new T.MeshBasicMaterial({ map: fixed.map }),
    ),
    new T.Mesh(mergeGeometries(screens), ledMaterial(led.map)),
  )

  // 呼び出し元が同じ配列を使い回しても表示の変更を拾う。
  let previous = ''
  return (rows: Row[], minute: number, following: Row[]) => {
    showLocal(rows, following)
    if (minute !== shownMinute) {
      shownMinute = minute
      fixed.row(960)
      dial(fixed, minute)
      fixed.map.needsUpdate = true
    }
    const key = JSON.stringify(rows)
    if (previous === key) return
    previous = key
    boards.forEach(({ first }, i) => {
      led.row(i * 320)
      display(led, rows.slice(first - 1, first + 1), first === 1)
    })
    led.map.needsUpdate = true
  }
}
