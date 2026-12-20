import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Block } from './layout'
import {
  openings,
  pitch,
  productX,
  shelfX,
  shelfY,
  vendingPositions,
} from './vending'

type Paint = (c: CanvasRenderingContext2D) => void

function texture(w: number, h: number, draw: Paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  draw(c)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// ラベル、内容液、ふた、見本の高さ（mm）。缶には肩と首がない。
const drinks: [string, string, string, string, number][] = [
  ['水', '#349bce', '#c2f1fc', '#f5faf8', 207],
  ['緑茶', '#479642', '#d7b149', '#82bb4a', 205],
  ['麦茶', '#d18c1c', '#98410e', '#f9cc42', 202],
  ['紅茶', '#e5cb98', '#a4501a', '#fff7ee', 194],
  ['炭酸', '#2258ab', '#c7e1f9', '#326ebf', 196],
  ['りんご', '#b02b2a', '#eeac46', '#db393b', 164],
  ['珈琲', '#3b2a26', '#5a3931', '#322721', 157],
  ['ラテ', '#c98d5c', '#e8c79d', '#dc8323', 161],
  ['BLACK', '#252639', '#d4cdbc', '#cdd1cc', 108],
  ['コーン', '#f1ac25', '#e6c389', '#dce0e0', 113],
  ['ぶどう', '#804268', '#813455', '#f6e6de', 151],
  ['ミルク', '#82b9cb', '#f3ecd9', '#f5fbff', 174],
]
const rows = [
  [4, 0, 10, 5, 8, 8, 7, 9, 9, 6],
  [1, 1, 4, 2, 11, 6, 6, 7, 3, 3],
  [0, 0, 4, 1, 2, 3, 3, 5, 7, 6],
]

function samples() {
  const map = texture(256 * drinks.length, 256, (c) => {
    for (const [i, [name, ink, liquid, lid, h]] of drinks.entries()) {
      c.save()
      c.translate(i * 256, 0)
      const can = h < 130
      c.fillStyle = liquid
      c.fillRect(0, 0, 256, 256)
      c.fillStyle = lid
      c.fillRect(0, 0, 256, can ? 12 : 24)
      c.fillStyle = '#ffffff99'
      c.fillRect(0, can ? 12 : 26, 256, 4)
      const top = can ? 18 : i === 0 ? 112 : i === 4 ? 90 : 72
      c.fillStyle = ink
      c.fillRect(0, top, 256, 225 - top)
      c.fillStyle = '#ffffff32'
      c.beginPath()
      c.moveTo(0, top)
      c.lineTo(229, top)
      c.lineTo(60, 222)
      c.lineTo(0, 222)
      c.fill()
      c.fillStyle = '#fef8dc'
      c.fillRect(0, top + 7, 256, 3)
      c.fillRect(0, 215, 256, 4)
      if (i === 0 || i === 4) {
        for (let j = 0; j < 32; j++) {
          c.beginPath()
          c.arc(
            69 + ((33 * j) % 127),
            top + 7 + ((j * 71) % 98),
            2 + (j % 5),
            0,
            Math.PI * 2,
          )
          c.fillStyle = '#eafcff69'
          c.fill()
        }
      } else if (i === 1 || i === 2 || i === 3) {
        c.fillStyle = '#fffde3db'
        c.fillRect(105, top + 9, 46, 133)
        c.fillStyle = '#ae2917'
        c.fillRect(85, 166, 15, 25)
      } else if (i === 5 || i === 10) {
        c.fillStyle = i === 5 ? '#ffb217' : '#be80d5'
        c.beginPath()
        c.arc(97, 192, 26, 0, Math.PI * 2)
        c.fill()
      } else {
        c.fillStyle = '#ffffffc0'
        c.fillRect(0, 194, 256, 10)
        c.fillStyle = lid
        c.fillRect(0, 190, 256, 6)
      }
      c.fillStyle =
        i === 1 || i === 2 || i === 3 || i === 9 ? '#562715' : '#ffffff'
      if (can || name === 'ラテ') {
        c.font = 'bold 32px serif'
        c.fillText(name, 128, 124, 80)
        c.fillRect(101, 154, 54, 4)
      } else {
        c.font = i % 2 ? 'bold 36px serif' : 'bold 35px sans-serif'
        Array.from(name).forEach((l, k) =>
          c.fillText(l, 128, 149 + (k - (name.length - 1) / 2) * 36, 43),
        )
      }
      c.restore()
    }
  })
  const shapes: T.LatheGeometry[] = []
  for (const [j, row] of rows.entries()) {
    for (const [i, id] of row.entries()) {
      const h = drinks[id][4]
      const profile =
        h < 130
          ? [
              [0, 0],
              [28, 0],
              [30, 4],
              [33, 10],
              [33, h - 10],
              [29, h - 5],
              [30, h - 2],
              [30, h],
              [0, h],
            ]
          : [
              [0, 0],
              [27, 0],
              [32, 4],
              [33, 11],
              [32, 18],
              [33, 22],
              [33, h * 0.7],
              [32, h * 0.74],
              [29, h * 0.78],
              [16, h - 25],
              [16, h - 20],
              [18, h - 19],
              [18, h - 16],
              [15, h - 15],
              [16, h - 14],
              [16, h - 2],
              [14, h],
              [0, h],
            ]
      const g = new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r / 1000, y / 1000)),
        24,
        -Math.PI,
      )
      const { uv, position, normal } = g.attributes
      const colors = []
      for (let k = 0; k < uv.count; k++) {
        const v = (position.getY(k) * 1000) / h
        uv.setXY(k, (id + 0.005 + uv.getX(k) * 0.99) / drinks.length, v)
        const shade = 0.62 + 0.62 * normal.getZ(k) + 0.52 * normal.getY(k)
        colors.push(shade, shade, shade)
      }
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      g.translate(productX(i), shelfY + j * pitch + 0.029, 0.327)
      shapes.push(g)
    }
  }
  // 上下の棚の光と、曲面に細長く映る左右のライト。
  return new T.Mesh(
    mergeGeometries(shapes),
    new T.ShaderMaterial({
      uniforms: { labels: { value: map } },
      vertexShader: `
      varying vec3 n, p, light;
      varying vec2 st;
      void main(){
        n=normalMatrix*normal;
        p=(modelViewMatrix*vec4(position,1.)).xyz;
        light=color;
        st=uv;
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
      vertexColors: true,
      fragmentShader: `
      uniform sampler2D labels;
      varying vec3 n, p, light;
      varying vec2 st;
      void main(){
        vec3 r=reflect(normalize(p),normalize(n));
        float strip=pow(max(0.,1.-abs(abs(r.x)-.78)),22.);
        vec3 col=texture2D(labels,st).rgb*light*1.32;
        col+=.034+.64*strip+pow(max(0.,r.y),8.)*.76;
        gl_FragColor=vec4(col,1.);
      }`,
    }),
  )
}

function tea(c: CanvasRenderingContext2D) {
  const bg = c.createLinearGradient(0, 0, 0, 860)
  bg.addColorStop(0, '#c0dade')
  bg.addColorStop(0.51, '#fffbee')
  bg.addColorStop(1, '#edece6')
  c.fillStyle = bg
  c.fillRect(0, 0, 400, 1100)
  // 側面広告は茶葉とボトルで構成し、人物や商標は描かない。
  for (let i = 0; i < 24; i++) {
    c.save()
    c.translate(172 + 164 * Math.cos(i * 7), 195 + 128 * Math.sin(i * 2.8))
    c.rotate(i * 0.79)
    c.fillStyle = ['#728d5499', '#eef8d8ab', '#52836b94'][i % 3]
    c.beginPath()
    c.moveTo(0, -74)
    c.bezierCurveTo(40, -29, 32, 30, 0, 76)
    c.bezierCurveTo(-34, 30, -32, -38, 0, -74)
    c.fill()
    c.fillStyle = '#f4ffd54d'
    c.fillRect(0, -71, 2, 145)
    c.restore()
  }
  c.fillStyle = '#30251b'
  c.font = 'bold 68px serif'
  c.fillText('午後の紅茶', 200, 460)
  c.font = '36px serif'
  c.fillText('おいしい無糖', 200, 532)
  for (const x of [136, 264]) {
    const g = c.createLinearGradient(x - 52, 0, x + 52, 0)
    g.addColorStop(0, '#622808')
    g.addColorStop(0.32, '#ecb440')
    g.addColorStop(0.72, '#a54e0a')
    g.addColorStop(1, '#562000')
    c.fillStyle = g
    c.beginPath()
    c.roundRect(x - 52, 689, 104, 307, 19)
    c.fill()
    c.fillRect(x - 24, 644, 48, 62)
    c.fillStyle = '#dedaca'
    c.fillRect(x - 28, 622, 56, 32)
    c.fillStyle = x < 200 ? '#fffbee' : '#f6d765'
    c.fillRect(x - 52, 734, 104, 199)
    c.fillStyle = '#4e3823'
    c.font = 'bold 39px serif'
    c.fillText('紅茶', x, 828)
    c.fillStyle = '#ffffff48'
    c.fillRect(x - 32, 695, 9, 289)
  }
}

function lower(c: CanvasRenderingContext2D, platform: boolean) {
  const g = c.createLinearGradient(0, 0, 0, 800)
  g.addColorStop(0, '#ecece9')
  g.addColorStop(0.55, '#d8dbd9')
  g.addColorStop(1, '#b9bcb9')
  c.fillStyle = g
  c.fillRect(0, 0, 1200, 800)
  c.fillStyle = '#269dab'
  c.beginPath()
  c.moveTo(47, 189)
  c.lineTo(692, 189)
  c.bezierCurveTo(558, 387, 527, 708, 463, 734)
  c.lineTo(47, 759)
  c.fill()
  c.fillStyle = '#343a3d'
  for (let i = -61; i < 62; i++) {
    c.fillRect(593 + i * 6, 748, 4, -5 - 21 * (1 - (i / 62) ** 2))
  }
  c.fillStyle = '#f7f8f8'
  c.fillRect(56, 628, 79, 104)
  c.fillStyle = '#7e929a'
  for (let i = 0; i < 9; i++) c.fillRect(63, 642 + i * 8, i % 3 ? 62 : 36, 3)
  c.fillStyle = '#373b40'
  c.font = 'bold 16px sans-serif'
  c.fillText('1000', 900, 180)
  c.fillStyle = '#f6d046'
  c.fillRect(978, 129, 93, 29)
  c.fillStyle = '#36383a'
  for (let i = 0; i < 3; i++) c.fillRect(979, 168 + i * 8, 81 - i * 8, 4)
  c.fillStyle = '#8f908d'
  c.fillRect(47, 29, 513, 314)
  c.fillStyle = '#ebe4d3'
  c.fillRect(52, 34, 503, 304)
  if (!platform) {
    // 3階は掲示枠の色だけを残し、別の場所で撮られた商品の広告を載せない。
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ['#c8c6c1', '#dedcd7', '#babeba'][i]
      c.fillRect(66 + 159 * i, 48, 146, 272)
    }
    return
  }
  c.save()
  c.beginPath()
  c.rect(60, 40, 181, 289)
  c.clip()
  c.translate(32, -287)
  c.scale(0.55, 0.58)
  tea(c)
  c.restore()
  c.fillStyle = '#623f33'
  c.font = 'bold 54px serif'
  c.fillText('午後の紅茶', 390, 155)
  c.font = '32px serif'
  c.fillText('おいしい無糖', 390, 230)
}

function panel(w: number, h: number, draw: Paint, brightness = 0.62) {
  const map = texture(w, h, draw)
  const material = new T.MeshBasicMaterial({
    map,
    color: new T.Color().setScalar(brightness),
  })
  return new T.Mesh(new T.PlaneGeometry(), material)
}

function panelsOn(group: T.Group) {
  return function mount(
    mesh: T.Mesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    turn = 0,
  ) {
    mesh.scale.set(w, h, 1)
    mesh.position.set(x, y, z)
    mesh.rotation.y = (turn * Math.PI) / 2
    group.add(mesh)
  }
}

function cabinet(platform: boolean) {
  const group = new T.Group()
  const mount = panelsOn(group)
  mount(
    panel(1200, 800, (c) => lower(c, platform)),
    0,
    0.505,
    0.373,
    1.18,
    0.788,
  )
  if (!platform) return group
  const ad = panel(400, 1100, tea, 0.45)
  for (const s of [-1, 1])
    mount(ad.clone(), s * 0.599, 1.01, -0.097, 0.507, 1.405, s)
  mount(
    panel(768, 80, (c) => {
      c.fillStyle = '#ebdcd4'
      c.fillRect(0, 0, 768, 80)
      c.fillStyle = '#6b422b'
      c.font = 'bold 46px serif'
      c.fillText('午後の紅茶　おいしい無糖', 384, 41)
    }),
    shelfX,
    1.789,
    0.41,
    0.84,
    0.083,
  )
  return group
}

function display() {
  const group = new T.Group()
  const mount = panelsOn(group)
  mount(
    panel(
      128,
      44,
      (c) => {
        c.fillStyle = '#101515'
        c.fillRect(0, 0, 128, 44)
        c.fillStyle = '#75eea8'
        c.font = 'bold 27px monospace'
        c.fillText('0 円', 91, 24)
      },
      1.4,
    ),
    0.09,
    0.861,
    0.391,
    0.134,
    0.041,
  )
  mount(
    panel(
      128,
      52,
      (c) => {
        c.fillStyle = '#d5fcff'
        c.fillRect(0, 0, 128, 52)
        c.fillStyle = '#117054'
        c.font = 'bold 33px sans-serif'
        c.fillText('IC', 64, 27)
      },
      2.2,
    ),
    0.09,
    0.782,
    0.433,
    0.124,
    0.048,
  )
  mount(
    panel(96, 96, (c) => {
      c.fillStyle = '#242f39'
      c.fillRect(0, 0, 96, 96)
      c.strokeStyle = '#d3e5eb'
      c.lineWidth = 4
      c.strokeRect(16, 30, 64, 38)
      c.fillStyle = '#8bdfc0'
      c.fillRect(18, 36, 60, 6)
    }),
    0.09,
    0.709,
    0.44,
    0.056,
    0.056,
  )
  // 展示窓の光が右の操作案内の縁にも回る。
  mount(
    panel(192, 830, (c) => {
      const g = c.createLinearGradient(0, 0, 192, 22)
      g.addColorStop(0, '#fbfffe')
      g.addColorStop(0.3, '#e2e5e4')
      g.addColorStop(0.94, '#d6d9d8')
      g.addColorStop(1, '#b2b4b1')
      c.fillStyle = g
      c.fillRect(0, 0, 192, 830)
      c.translate(39, 112)
      c.fillStyle = '#f2d577'
      c.fillRect(0, 0, 110, 220)
      c.fillStyle = '#3c3732'
      c.font = 'bold 19px sans-serif'
      c.fillText('IC', 55, 40)
      c.fillRect(13, 69, 84, 4)
      c.fillRect(13, 82, 84, 4)
      c.fillRect(13, 95, 70, 4)
      c.fillStyle = '#ffffff'
      c.fillRect(20, 120, 70, 76)
      c.fillStyle = '#56837a'
      c.fillRect(29, 138, 52, 39)
      c.fillStyle = '#e4e4d1'
      c.fillRect(29, 147, 52, 6)
    }),
    0.499,
    1.32,
    0.375,
    0.191,
    0.83,
  )
  const flap = panel(
    640,
    128,
    (c) => {
      const g = c.createLinearGradient(0, 0, 0, 128)
      g.addColorStop(0, '#313c48')
      g.addColorStop(0.36, '#859097')
      g.addColorStop(0.84, '#626e75')
      g.addColorStop(1, '#343940')
      c.fillStyle = g
      c.fillRect(0, 0, 640, 128)
      c.fillStyle = '#c2d2d637'
      c.beginPath()
      c.moveTo(33, 0)
      c.lineTo(204, 0)
      c.lineTo(139, 128)
      c.lineTo(0, 128)
      c.fill()
      c.fillStyle = '#f7f5ecaa'
      c.font = 'bold 44px sans-serif'
      c.fillText('↑', 320, 65)
    },
    0.52,
  )
  mount(flap, -0.133, 0.485, 0.405, 0.622, 0.121)
  flap.rotation.x = 0.105
  group.add(samples())
  const lamps: T.PlaneGeometry[] = []
  const light = new T.MeshBasicMaterial({ color: new T.Color(2.85, 3.05, 3.1) })
  for (const [j, row] of rows.entries()) {
    const y = shelfY + j * pitch
    const cold = j === 0 ? 4 : 5
    mount(
      panel(
        1000,
        256,
        (c) => {
          for (let i = 0; i < 2; i++) {
            const g = c.createLinearGradient(0, 0, 0, 252)
            g.addColorStop(0, '#f6ffff')
            g.addColorStop(0.35, i ? '#ffb192' : '#52c7db')
            g.addColorStop(1, i ? '#df7765' : '#328d9d')
            c.fillStyle = g
            c.fillRect(
              i ? cold * 100 : 0,
              0,
              i ? 1000 - cold * 100 : cold * 100,
              256,
            )
          }
        },
        1.76,
      ),
      shelfX,
      y + 0.14,
      0.274,
      0.91,
      0.233,
    )
    lamps.push(
      new T.PlaneGeometry(0.908, 0.009).translate(shelfX, y + 0.245, 0.377),
    )
    mount(
      panel(
        1200,
        32,
        (c) => {
          c.fillStyle = '#e3e8e8'
          c.fillRect(0, 0, 1200, 32)
          row.forEach((id, i) => {
            c.fillStyle = i < cold ? '#1359a2' : '#cf3322'
            c.fillRect(120 * i + 12, 1, 96, 30)
            c.fillStyle = '#ffffff'
            c.font = 'bold 25px sans-serif'
            c.fillText(
              `¥${id < 2 ? 130 : id === 8 ? 120 : 160}`,
              120 * i + 60,
              17,
            )
          })
        },
        1.5,
      ),
      shelfX,
      y + 0.035,
      0.392,
      0.91,
      0.024,
    )
    for (const i of row.keys())
      lamps.push(
        new T.PlaneGeometry(0.018, 0.003).translate(
          productX(i),
          y + 0.004,
          0.42,
        ),
      )
  }
  group.add(new T.Mesh(mergeGeometries(lamps), light))
  const glass = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 eye;
      varying vec2 st;
      void main(){
        st=uv;
        // 東向きの機体でも正面から見たときは反射を弱くする。
        eye=(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 eye;
      varying vec2 st;
      void main(){
        vec3 v=normalize(eye);
        float edge=pow(1.-abs(v.z),4.);
        float lamp=smoothstep(.975,.995,cos(24.*v.y+4.*v.x))*smoothstep(.25,.96,st.y);
        float rim=1.-smoothstep(.0,.028,min(st.x,1.-st.x));
        gl_FragColor=vec4(.83,.94,1.,.033+.38*edge+.31*lamp+.18*rim);
      }`,
  })
  for (let j = 0; j < 3; j++)
    mount(
      new T.Mesh(new T.PlaneGeometry(), glass),
      shelfX,
      shelfY + j * pitch + 0.14,
      0.385,
      0.91,
      0.222,
    )
  return group
}

function binFace() {
  const group = new T.Group()
  const door = panel(256, 1024, (c) => {
    const g = c.createLinearGradient(0, 0, 166, 800)
    g.addColorStop(0, '#525460')
    g.addColorStop(0.2, '#363942')
    g.addColorStop(0.24, '#454954')
    g.addColorStop(0.27, '#3c3e47')
    g.addColorStop(1, '#25272e')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 1024)
    c.fillStyle = '#b8bfc561'
    c.fillRect(8, 3, 3, 1015)
  })
  door.position.set(0.82, 0.943, 0.379)
  door.scale.set(0.379, 1.67, 1)
  group.add(door)
  for (const [i, y] of openings.entries()) {
    const mark = panel(64, 128, (c) => {
      c.fillStyle = '#292933'
      c.fillRect(0, 0, 64, 128)
      c.fillStyle = '#dedfd9'
      if (i === 0) c.fillRect(20, 9, 24, 27)
      c.beginPath()
      c.roundRect(10, i ? 43 : 26, 44, i ? 78 : 95, i ? 4 : 14)
      c.fill()
    })
    mark.position.set(0.944, y, 0.38)
    mark.scale.set(0.046, 0.092, 1)
    group.add(mark)
  }
  const binWindow = panel(
    128,
    512,
    (c) => {
      c.fillStyle = '#292b30'
      c.fillRect(0, 0, 128, 512)
      for (let i = 0; i < 15; i++) {
        c.save()
        c.translate(58 + 34 * Math.sin(i * 2.3), 478 - i * 21)
        c.rotate(1.57 * Math.cos(i))
        c.fillStyle = ['#a8c4c68a', '#bbc2c27a', '#72859177'][i % 3]
        c.fillRect(-20, -52, 40, 104)
        c.fillStyle = '#d5e0e486'
        c.fillRect(-12, -64, 24, 14)
        c.fillRect(-16, -52, 7, 102)
        c.restore()
      }
      c.fillStyle = '#e5f9ff33'
      c.fillRect(9, 1, 18, 510)
    },
    0.35,
  )
  binWindow.scale.set(0.126, 0.569, 1)
  binWindow.position.set(0.82, 0.443, 0.388)
  group.add(binWindow)
  return group
}

// 東の2台は掲示の色と飲料のシルエットだけを描く。
function drinkCard(wide: boolean) {
  const card = panel(
    320,
    192,
    (c) => {
      c.fillStyle = wide ? '#baca5d' : '#f7ebbd'
      c.fillRect(0, 0, 320, 192)
      for (let i = 0; i < (wide ? 1 : 5); i++) {
        const x = wide ? 235 : 21 + i * 59
        const h = wide ? 134 : 96 + (i % 3) * 10
        c.fillStyle = ['#ebf0dd', '#f3bf90', '#eedbcd', '#f7c8c6', '#e8dda6'][i]
        c.fillRect(x, 173 - h, wide ? 57 : 41, h)
        c.fillRect(x + 9, 150 - h, 22, 24)
        c.fillStyle = wide ? '#76913f' : '#c47555'
        c.fillRect(x, 112, wide ? 57 : 41, 35)
      }
    },
    0.85,
  )
  card.position.set(-0.296, 0.72, 0.375)
  card.scale.set(0.486, 0.287, 1)
  return card
}

export function drinkDisplays(scene: T.Object3D) {
  const machine = display()
  const panels = [cabinet(false), cabinet(true)]
  const bin = binFace()
  const cards = [drinkCard(true), drinkCard(false)]
  return (b: Block) => {
    for (const pos of vendingPositions(b)) {
      const model = machine.clone()
      model.add(panels[Number(b.bottom === 0 && !pos.east)].clone())
      if (pos.east) model.add(cards[Number(pos.z < b.z)])
      if (pos.bin) model.add(bin.clone())
      model.position.set(pos.x, b.bottom, pos.z)
      model.scale.x = pos.scale
      model.rotation.y = pos.east ? Math.PI / 2 : pos.side < 0 ? Math.PI : 0
      scene.add(model)
    }
  }
}
