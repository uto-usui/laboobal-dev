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
  prompt: HTMLButtonElement,
  talk: () => void,
) {
  // 記事の中では、札と街のどちらを触っても同じ条件で縦スクロールを通す。
  const area = canvas.parentElement!
  touchGate(area)
  if (window === window.top) prompt.style.touchAction = 'pinch-zoom'
  const keys = new Set<string>()
  // 仮想キーボードなどで物理キーの位置が届かないときはキー名を使う。
  const keyCode = ({ code, key }: KeyboardEvent) =>
    code || (/^[wasd]$/i.test(key) ? `Key${key.toUpperCase()}` : key)
  const drag = new Vector2()
  const down = new Vector2()
  let id: number | undefined
  let tapUntil = 0
  const slop = 6
  function release() {
    tapUntil = 0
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
  function press(e: PointerEvent) {
    if (e.button !== 0 || id !== undefined) return
    if (e.currentTarget === prompt) {
      e.preventDefault()
      tapUntil = e.timeStamp + 400
    }
    unlock()
    canvas.focus({ preventScroll: true })
    id = e.pointerId
    canvas.setPointerCapture(id)
    down.set(e.clientX, e.clientY)
  }
  canvas.addEventListener('pointerdown', press)
  prompt.addEventListener('pointerdown', press)
  prompt.addEventListener('click', (e) => {
    if (!e.detail) talk()
  })
  // WebKit では canvas が捕捉中でも、タップの pointerup は札の文字に届く。
  // どちらに届いても同じ指の動きと指離しを拾えるよう、共通の親で受ける。
  area.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return
    drag.set(e.clientX, e.clientY).sub(down)
    // 一度歩き出したら、指を元の位置に戻しても話しかけない。
    if (drag.length() > slop) tapUntil = 0
  })
  for (const type of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const) {
    area.addEventListener(type, (e) => {
      if (e.pointerId !== id) return
      const tapped =
        type === 'pointerup' &&
        e.timeStamp < tapUntil &&
        Math.hypot(e.clientX - down.x, e.clientY - down.y) <= slop
      release()
      if (tapped) talk()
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
  /** 引いている間だけ、向きと強さ（0〜1）が入る。 */
  const pull = new Vector2()
  const read = () => {
    direction.set(
      held('Right', 'D') - held('Left', 'A'),
      held('Down', 'S') - held('Up', 'W'),
    )
    let speed = 1
    if (!direction.lengthSq()) {
      direction.copy(drag)
      speed = clamp((drag.length() - slop) / 66, 0, 1)
    }
    // 見下ろした分だけ奥行きが縮むので、画面上で指と同じ方向に進むよう戻す。
    direction.y /= Math.sin(elevation)
    direction.rotateAround(zero, -heading).setLength(4.8 * speed)
    if (id === undefined || !drag.lengthSq()) pull.set(0, 0)
    else pull.copy(direction).divideScalar(4.8)
    return direction
  }
  return { read, pull }
}
