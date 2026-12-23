import * as T from 'three'
import { height } from './layout'
import { onModel } from './equipment'
import type { service } from './traffic'

type Row = ReturnType<typeof service>['row']

// 3・4番線は通路の両側に発車標がある。番線と方向は見る側に合わせて入れ替える。
const faces = [
  { name: 'East56', first: 4, z: -19, side: 1 },
  { name: 'East34', first: 2, z: 0, side: 1 },
  { name: 'East43', first: 2, z: 0, side: -1 },
  { name: 'East12', first: 0, z: 19, side: -1 },
] as const

export function liftDisplays(scene: T.Scene) {
  const temporary = new T.Group()
  scene.add(temporary)
  const maps = new Map<string, T.Texture>()
  const signs = faces.map(({ name, first, z, side }) => {
    const local = first === 0
    const canvas = document.createElement('canvas')
    canvas.width = 2304
    canvas.height = 844
    const c = canvas.getContext('2d')!
    c.scale(canvas.width / 960, canvas.height / 352)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    maps.set(name, map)
    const panel = new T.Mesh(
      new T.PlaneGeometry(1.635, 0.568),
      new T.MeshBasicMaterial({ map }),
    )
    if (side < 0) {
      const frame = new T.Mesh(
        new T.BoxGeometry(1.726, 0.629, 0.104),
        new T.MeshBasicMaterial({ color: 0x282731 }),
      )
      frame.position.set(22.718, height + 2.639, z - 1.544)
      temporary.add(frame)
      panel.rotation.y = Math.PI
    }
    panel.position.set(
      side === 1 ? 23 : 22.718,
      height + 2.639,
      z + 1.598 * side,
    )
    temporary.add(panel)
    function text(
      value: string,
      x: number,
      y: number,
      size: number,
      w: number,
      color = '#f6f5ee',
    ) {
      c.fillStyle = color
      c.font = `500 ${size}px system-ui, sans-serif`
      c.fillText(value, x, y, w)
    }
    c.textBaseline = 'middle'
    c.fillStyle = '#36353a'
    c.fillRect(0, 0, 960, 126)
    const number = side > 0 ? 27 : 756
    const line = side > 0 ? 238 : 447
    const dest = side > 0 ? 567 : 19
    const bar = side > 0 ? 493 : 386
    text(`${first + 1}・${first + 2}`, number, 64, 91, 185)
    text(
      local ? '中央・総武線（各駅停車）' : '中央線（快速）',
      line,
      38,
      42,
      246,
    )
    text(
      local ? 'Chūō-Sōbu Line  (Local)' : 'Chūō Line (Rapid)',
      line,
      86,
      25,
      244,
    )
    c.fillStyle = local ? '#f0d33e' : '#e66638'
    c.fillRect(bar, 0, 45, 126)
    text(local ? 'JB' : 'JC', bar + 5, 33, 25, 35, local ? '#24212a' : '#fff')
    text(
      [
        '中野・新宿・千葉方面',
        '立川・八王子・高尾方面',
        '中野・新宿・東京方面',
      ][first / 2],
      dest,
      38,
      39,
      354,
    )
    text(
      [
        'for Nakano, Shinjuku & Chiba',
        'for Tachikawa, Hachiōji & Takao',
        'for Nakano, Shinjuku & Tōkyō',
      ][first / 2],
      dest,
      87,
      24,
      362,
    )
    let previous = ''
    return (rows: Row[], until: number[]) => {
      const order = [first, first + 1].sort((a, b) => until[a] - until[b])
      const key =
        order
          .map((i) => [rows[i].time, rows[i].destination, rows[i].type].join())
          .join('/') + order[0]
      if (previous === key) return
      previous = key
      c.fillStyle = '#242028'
      c.fillRect(0, 126, 960, 226)
      order.forEach((i, j) => {
        const row = rows[i]
        const center = 181 + j * 106
        text(row.type, 42, center, 74, 272, '#ffb84d')
        text([...row.destination].join('　'), 357, center, 79, 220, '#ffb84d')
        text(row.time, 608, center, 82, 226, '#57ef95')
        text(String(row.track), 860, center, 82, 65, '#ffb84d')
      })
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
  dial.position.set(21.44, height + 2.699, 1.59)
  temporary.add(dial)
  maps.set('EastClock', clock)
  onModel(scene, 'east', (root) => {
    root.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const map = maps.get(node.material.name)
      if (map) node.material.uniforms.live.value = map
    })
    // 時計と行先の描画面は新しい筐体でも使う。
    temporary.removeFromParent()
    temporary.traverse((node) => {
      if (node instanceof T.Mesh) {
        node.geometry.dispose()
        node.material.dispose()
      }
    })
    temporary.clear()
  })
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
