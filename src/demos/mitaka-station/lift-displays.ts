import * as T from 'three'
import { blocks, height } from './layout'
import type { service } from './traffic'

type Row = ReturnType<typeof service>['row']

// 掲示枠の色だけ現地の写真に合わせ、期間限定の広告の代わりに季節の絵を描く。
function prints() {
  return [0, 1].map((index) => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 320
    const c = canvas.getContext('2d')!
    const gradient = c.createLinearGradient(0, 0, 184, 320)
    gradient.addColorStop(0, index ? '#625888' : '#b4cf78')
    gradient.addColorStop(1, index ? '#a99cc9' : '#dbe7a8')
    c.fillStyle = gradient
    c.fillRect(0, 0, 256, 320)
    c.fillStyle = index ? '#ffedd3' : '#fff5df'
    c.beginPath()
    c.arc(128, 139, index ? 77 : 94, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = index ? '#8375a5' : '#679764'
    for (let i = 0; i < 13; i++) {
      c.beginPath()
      c.ellipse(
        128 + 54 * Math.sin(i * 2.4),
        139 + 54 * Math.cos(i * 2.4),
        21,
        8,
        -i * 2.4,
        0,
        Math.PI * 2,
      )
      c.fill()
    }
    c.fillStyle = '#fff9ec'
    c.fillRect(0, 252, 256, 68)
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i === 0 ? '#5c6860' : '#a49893'
      c.fillRect(18, 261 + 4 * i, 154 + 47 * Math.sin(i * 7), i ? 1.4 : 3)
    }
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    return new T.MeshBasicMaterial({ map })
  })
}

// 東の横通路で南から見える2面。主改札前と同じ列車から、先に発車する1本を選ぶ。
export function liftDisplays(scene: T.Scene) {
  const posters = prints()
  const signs = blocks
    .filter((b) => b.kind === 'lift' && b.z <= 0)
    .map(({ x, z, d }) => {
      const up = z < 0
      const canvas = document.createElement('canvas')
      canvas.width = 960
      canvas.height = 352
      const c = canvas.getContext('2d')!
      const map = new T.CanvasTexture(canvas)
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 4
      const panel = new T.Mesh(
        new T.PlaneGeometry(1.71, 0.598),
        new T.MeshBasicMaterial({ map }),
      )
      panel.position.set(x, height + 2.53, z + d / 2 + 0.099)
      scene.add(panel)
      for (const [i, material] of posters.entries()) {
        const poster = new T.Mesh(new T.PlaneGeometry(0.739, 0.945), material)
        poster.position.set(
          x + (i - 0.5) * 0.834,
          height + 1.653,
          z + d / 2 + 0.094,
        )
        scene.add(poster)
      }
      function text(
        s: string,
        x: number,
        y: number,
        size: number,
        w: number,
        color = '#f6f5ee',
      ) {
        c.fillStyle = color
        c.font = `500 ${size}px system-ui,sans-serif`
        c.fillText(s, x, y, w)
      }
      c.textBaseline = 'middle'
      c.fillStyle = '#373238'
      c.fillRect(0, 0, 960, 126)
      text(up ? '5・6' : '3・4', 26, 60, 91, 186)
      text('中央線（快速）', 244, 37, 42, 237)
      text('Chūō Line (Rapid)', 244, 86, 26, 237)
      c.fillStyle = '#eb5527'
      c.fillRect(495, 0, 49, 126)
      text('JC', 503, 32, 26, 34)
      text(
        up ? '中野・新宿・東京方面' : '立川・八王子・高尾方面',
        565,
        39,
        40,
        367,
      )
      text(
        up ? 'for Nakano, Shinjuku & Tōkyō' : 'for Tachikawa, Hachiōji & Takao',
        565,
        88,
        25,
        367,
      )
      let previous = ''
      return (rows: Row[], until: number[]) => {
        const first = up ? 4 : 2
        const row = rows[first + Number(until[first + 1] < until[first])]
        const key = `${row.track}/${row.time}`
        if (previous === key) return
        previous = key
        const rapid = row.type === '快速'
        const stations = up
          ? rapid
            ? '吉祥寺、西荻窪、荻窪、阿佐ケ谷'
            : '中野、新宿、四ツ谷、御茶ノ水'
          : rapid
            ? '武蔵境、東小金井、武蔵小金井'
            : '国分寺、立川、日野、豊田'
        c.fillStyle = '#151319'
        c.fillRect(0, 126, 960, 226)
        const green = '#59f55b',
          orange = '#ff9c37'
        text(row.type, 49, 188, 82, 287, rapid ? green : orange)
        text([...row.destination].join('　'), 352, 188, 83, 237, orange)
        text(row.time, 614, 188, 90, 217, green)
        text(String(row.track), 853, 188, 88, 77, orange)
        text(stations, 48, 291, 77, 857, orange)
        c.fillStyle = '#120b1744'
        for (let y = 130; y < 352; y += 5) c.fillRect(0, y, 960, 1)
        for (let x = 0; x < 960; x += 5) c.fillRect(x, 126, 1, 226)
        map.needsUpdate = true
      }
    })

  const face = document.createElement('canvas')
  face.width = face.height = 256
  const ctx = face.getContext('2d')!
  const clock = new T.CanvasTexture(face)
  clock.colorSpace = T.SRGBColorSpace
  const dial = new T.Mesh(
    new T.CircleGeometry(0.254, 48),
    new T.MeshBasicMaterial({ map: clock }),
  )
  dial.position.set(21.63, height + 2.94, 1.373)
  scene.add(dial)
  let lastMinute = -1
  return (rows: Row[], until: number[], minute: number) => {
    for (const paint of signs) paint(rows, until)
    if (lastMinute === minute) return
    lastMinute = minute
    ctx.save()
    ctx.translate(128, 128)
    ctx.fillStyle = '#f8e4b7'
    ctx.fillRect(-128, -128, 256, 256)
    ctx.fillStyle = '#363026'
    ctx.font = '600 28px system-ui,sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let i = 0; i < 60; i++) {
      const angle = (Math.PI * i) / 30
      const x = Math.sin(angle),
        y = -Math.cos(angle)
      if (i % 15 === 0) ctx.fillText(String(i / 5 || 12), x * 98, y * 98)
      else
        ctx.fillRect(
          x * 113 - 2,
          y * 113 - 2,
          i % 5 === 0 ? 6 : 2,
          i % 5 === 0 ? 6 : 2,
        )
    }
    for (const [a, length, width] of [
      [minute / 12, 62, 9],
      [minute % 60, 99, 5],
    ]) {
      ctx.save()
      ctx.rotate((a * Math.PI) / 30)
      ctx.fillRect(-width / 2, -length, width, length + 17)
      ctx.restore()
    }
    ctx.restore()
    clock.needsUpdate = true
  }
}

// 東のエスカレーターを上がると、ガラスの腰のすりガラス越しに昇降路の枠が見える。
export function liftGlass(scene: T.Scene, room: T.IUniform) {
  const shape = new T.PlaneGeometry(2.28, 2.95)
  const mat = new T.ShaderMaterial({
    uniforms: { room },
    vertexShader: `
      varying vec3 world;
      varying vec2 st;
      void main(){
        st=uv;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      varying vec2 st;
      uniform samplerCube room;
      void main(){
        vec3 eye=normalize(cameraPosition-world);
        float clear=smoothstep(.31,.53,st.y+.023*st.x);
        vec3 r=reflect(-eye,vec3(1.,0.,0.));
        float post=1.-smoothstep(.012,.022,abs(fract(st.x*4.+.09)-.5));
        vec3 shaft=mix(vec3(.058,.068,.075),vec3(.014,.023,.026),post);
        vec3 color=mix(vec3(.284,.336,.277),shaft,clear);
        color+=textureLod(room,r,mix(4.,1.3,clear)).rgb*(.12+.39*clear);
        color+=.035*smoothstep(.95,1.,cos(24.*r.y+3.*r.z));
        gl_FragColor=vec4(color,1.);
      }`,
  })
  for (const b of blocks) {
    if (b.kind !== 'lift' || b.z < 0) continue
    const glass = new T.Mesh(shape, mat)
    glass.rotation.y = Math.PI / 2
    glass.position.set(b.x + b.w / 2 + 0.044, height + 1.595, b.z)
    scene.add(glass)
  }
}
