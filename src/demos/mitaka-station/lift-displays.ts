import * as T from 'three'
import { blocks, height } from './layout'
import type { service } from './traffic'

type Row = ReturnType<typeof service>['row']

// 東の横通路で南から見える2面。主改札前と同じ列車から、発車の早い順に並べる。
export function liftDisplays(scene: T.Scene) {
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
        new T.PlaneGeometry(1.635, 0.568),
        new T.MeshBasicMaterial({ map }),
      )
      panel.position.set(x, height + 2.639, z + d / 2 + 0.158)
      scene.add(panel)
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
        const order = [first, first + 1].sort((a, b) => until[a] - until[b])
        const key = order.map((i) => rows[i].time).join('/') + order[0]
        if (previous === key) return
        previous = key
        c.fillStyle = '#242028'
        c.fillRect(0, 126, 960, 226)
        order.forEach((i, j) => {
          const row = rows[i]
          const center = 181 + j * 106
          text(row.type, 51, center, 78, 285, '#ffb84d')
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
