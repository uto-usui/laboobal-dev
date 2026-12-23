import { fitCanvas, onResize } from '../../shared/dom'
import { isRunning, onRunningChange } from '../../shared/visibility'
import {
  blocks,
  hall,
  bays,
  halfWidth,
  halfLength,
  height,
  islands,
  nearestIsland,
  openingLength,
  ramps,
  rampSpan,
} from './layout'
import type { Walker } from './movement'
import { line } from './signs'
import { stationClock } from './traffic'

export function hud(stage: HTMLElement, redraw: () => void) {
  const map = stage.querySelector<HTMLCanvasElement>('.map')!
  const ctx = map.getContext('2d')!
  const name = stage.querySelector<HTMLElement>('.place')!
  const clock = stage.querySelector<HTMLElement>('time')!
  const floor = stage.querySelector<HTMLElement>('.level')!
  const hint = stage.querySelector<HTMLElement>('.demo-hint')!
  const sound = stage.querySelector<HTMLButtonElement>('.sound')!
  let audio: ReturnType<typeof import('./sound').createSound> | undefined
  let on = false
  sound.addEventListener('click', async () => {
    on = !on
    sound.setAttribute('aria-pressed', String(on))
    if (on && !audio) {
      sound.disabled = true
      try {
        audio = (await import('./sound')).createSound()
      } catch {
        sound.textContent = '音声を利用できません'
        return
      }
      sound.disabled = false
    }
    audio?.mute(!on || !isRunning())
    redraw()
  })
  onRunningChange((running) => audio?.mute(!on || !running))
  let size = 0,
    old = '',
    entered = 0,
    previous = ''
  onResize(map, () => {
    size = fitCanvas(map, ctx).width
    previous = ''
    redraw()
  })
  function draw(p: Walker, yaw: number) {
    const upper = p.y >= height / 2
    const scale = size / (upper ? 69 : 83)
    const cx = size / 2
    const focus = upper ? 0 : p.x
    const x = (a: number) => cx + (a - focus) * scale
    const z = (a: number) => cx + a * scale
    ctx.clearRect(0, 0, size, size)
    const block = (a: number, b: number, w: number, d: number, c: string) => {
      ctx.fillStyle = c
      ctx.fillRect(x(a - w / 2), z(b - d / 2), w * scale, d * scale)
    }
    if (upper) {
      for (const bay of bays) block(bay.x, bay.z, bay.w, bay.d, '#718284')
      block(
        (hall.east + hall.west) / 2,
        0,
        hall.east - hall.west,
        hall.south * 2,
        '#718284',
      )
    }
    for (const [i, center] of islands.entries()) {
      if (!upper) {
        block(
          0,
          center,
          2 * halfLength(center),
          2 * halfWidth,
          nearestIsland(p.z) === center ? '#829596' : '#445452',
        )
        for (const side of [-1, 1])
          block(
            0,
            center + side * (halfWidth - 0.7),
            2 * halfLength(center),
            0.5,
            i === 2 ? '#f8d768' : '#ffa567',
          )
      }
      for (const r of ramps) {
        if (r.z !== center) continue
        const length = upper ? openingLength(r) : rampSpan(r)
        const mid = r.top + (r.sign * length) / 2
        if (!upper || !r.belt) block(mid, center, length, r.width, '#283538')
        block(
          upper ? r.top : r.top + r.sign * rampSpan(r),
          center,
          1.4,
          r.width + 1,
          i === 2 ? '#ffda54' : '#ff984e',
        )
      }
    }
    for (const b of blocks) {
      if (b.kind === 'gate') block(b.x, b.z, b.w, b.d, '#ffe196')
      else if (
        (upper ? height : 0) >= b.bottom &&
        (upper ? height : 0) < b.bottom + b.h
      )
        block(b.x, b.z, b.w, b.d, '#283538')
    }
    ctx.font = `600 ${Math.max(9, size * 0.075)}px system-ui`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff'
    for (const a of islands)
      ctx.fillText(line(a).pair, upper ? x(-14) : size * 0.21, z(a))
    ctx.save()
    ctx.translate(x(p.x), z(p.z))
    ctx.rotate(yaw)
    ctx.beginPath()
    ctx.moveTo(9, 0)
    ctx.lineTo(-6, -6)
    ctx.lineTo(-3, 0)
    ctx.lineTo(-6, 6)
    ctx.closePath()
    ctx.strokeStyle = '#132a32'
    ctx.lineWidth = 2.6
    ctx.stroke()
    ctx.fillStyle = '#affff2'
    ctx.fill()
    ctx.restore()
  }
  return (
    p: Walker,
    yaw: number,
    time: number,
    reduced: boolean,
    dt: number,
    passing: number,
    chime: boolean,
    door?: boolean,
  ) => {
    audio?.update(dt, p.y, passing, chime, door)
    const title =
      p.y === height
        ? '改札内コンコース'
        : `${line(nearestIsland(p.z)).pair}番線`
    if (title !== old) {
      name.textContent = title
      entered = time
      old = title
    }
    const elapsed = time - entered
    name.style.opacity = String(
      reduced
        ? 1
        : Math.max(
            0,
            Math.min(0.97, 0.35 + elapsed * 2, (4.5 - elapsed) * 1.1),
          ),
    )
    hint.hidden = !reduced && time > 8
    const current = stationClock(time)
    if (clock.textContent !== current) clock.textContent = current
    const key = [
      p.x.toFixed(2),
      p.z.toFixed(2),
      p.y.toFixed(1),
      yaw.toFixed(3),
    ].join('/')
    if (key !== previous && size) {
      floor.textContent = p.ramp
        ? p.ramp.belt
          ? '上り'
          : '階段'
        : p.y === height
          ? '3F'
          : '1F'
      draw(p, yaw)
      previous = key
    }
  }
}
