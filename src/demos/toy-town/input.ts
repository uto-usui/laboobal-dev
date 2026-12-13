import { Vector2 } from 'three'
import { clamp } from '../../shared/math'
import { touchGate } from '../../shared/touch'
import { onRunningChange } from '../../shared/visibility'
import { heading, elevation } from './street'

export function controls(
  canvas: HTMLCanvasElement,
  unlock: () => void,
  jump: () => void,
  releaseJump: () => void,
) {
  touchGate(canvas)
  const keys = new Set<string>()
  // 仮想キーボードなどで物理キーの位置が届かないときはキー名を使う。
  const keyCode = ({ code, key }: KeyboardEvent) =>
    code || (/^[wasd]$/i.test(key) ? `Key${key.toUpperCase()}` : key)
  const drag = new Vector2()
  const down = new Vector2()
  let id: number | undefined
  function release() {
    id = undefined
    drag.set(0, 0)
  }
  function reset() {
    keys.clear()
    releaseJump()
    release()
  }
  onRunningChange((running) => {
    if (!running) reset()
  })
  window.addEventListener('blur', reset)
  canvas.addEventListener('blur', reset)
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || id !== undefined) return
    unlock()
    canvas.focus({ preventScroll: true })
    id = e.pointerId
    canvas.setPointerCapture(id)
    down.set(e.clientX, e.clientY)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === id) drag.set(e.clientX, e.clientY).sub(down)
  })
  for (const type of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const) {
    canvas.addEventListener(type, (e) => {
      if (e.pointerId === id) release()
    })
  }
  const jumpButton = document.querySelector<HTMLButtonElement>('.jump')!
  jumpButton.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    jumpButton.setPointerCapture(e.pointerId)
    unlock()
    jump()
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    jumpButton.addEventListener(type, releaseJump)
  jumpButton.addEventListener('click', (e) => {
    if (!e.detail) {
      unlock()
      jump()
      releaseJump()
    }
    canvas.focus({ preventScroll: true })
  })
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
    if (
      e.target !== canvas &&
      !(window === window.top && e.target === document.body)
    )
      return
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault()
      if (!e.repeat) {
        unlock()
        jump()
      }
      return
    }
    const code = keyCode(e)
    if (!/^(Arrow(Up|Left|Down|Right)|Key[WASD])$/.test(code)) return
    e.preventDefault()
    if (!e.repeat) unlock()
    keys.add(code)
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.key === ' ') releaseJump()
    keys.delete(keyCode(e))
  })
  const held = (arrow: string, key: string) =>
    Number(keys.has(`Arrow${arrow}`) || keys.has(`Key${key}`))
  const direction = new Vector2()
  const zero = new Vector2()
  return () => {
    direction.set(
      held('Right', 'D') - held('Left', 'A'),
      held('Down', 'S') - held('Up', 'W'),
    )
    let speed = 1
    if (!direction.lengthSq()) {
      direction.copy(drag)
      speed = clamp((drag.length() - 6) / 66, 0, 1)
    }
    // 見下ろした分だけ奥行きが縮むので、画面上で指と同じ方向に進むよう戻す。
    direction.y /= Math.sin(elevation)
    return direction.rotateAround(zero, -heading).setLength(4.8 * speed)
  }
}
