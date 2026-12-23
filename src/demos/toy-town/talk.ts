import { Vector3, type OrthographicCamera, type Vector2 } from 'three'
import { clamp } from '../../shared/math'
import {
  names,
  storybook,
  type Target,
  type Pages,
  type Topic,
} from './encounters'
import type { Play } from './sound'

// 本文は初めてその種類の相手と話すときにだけ取得する。
const files = import.meta.glob<string>('./assets/talk/*.json', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
})
const cache = new Map<Topic, Promise<Pages>>()
function load(topic: Topic) {
  let data = cache.get(topic)
  if (!data) {
    data = fetch(files[`./assets/talk/${topic}.json`]).then((response) => {
      if (!response.ok) throw new Error(String(response.status))
      return response.json() as Promise<Pages>
    })
    cache.set(topic, data)
    data.catch(() => cache.delete(topic))
  }
  return data
}

export function conversation(
  canvas: HTMLCanvasElement,
  play: Play,
  unlock: () => void,
  resume: () => void,
) {
  const prompt = document.querySelector<HTMLButtonElement>('.talk-prompt')!
  const marker = document.querySelector<HTMLElement>('.speaker-mark')!
  const action = prompt.querySelector('span')!
  const tail = prompt.querySelector('path')!
  const dialog = document.querySelector<HTMLDialogElement>('.conversation')!
  const label = dialog.querySelector('strong')!
  const line = dialog.querySelector('p')!
  const next = dialog.querySelector<HTMLButtonElement>('.advance')!
  const cancel = dialog.querySelector<HTMLButtonElement>('.dismiss')!
  const choose = storybook()
  const point = new Vector3()
  let current: Target | undefined
  let request = 0,
    page = 0,
    shown = 0
  let pages: string[] = []
  let letters: string[] = []
  let reduced = false
  function pointAtSpeaker(camera: OrthographicCamera, view: Vector2) {
    if (!current) return
    point.set(current.x, current.height, current.z).project(camera)
    point.x = ((1 + point.x) * view.x) / 2
    point.y = ((1 - point.y) * view.y) / 2
    marker.style.left = `${clamp(point.x, 12, view.x - 12)}px`
    marker.style.top = `${clamp(point.y - 3, 16, view.y - 16)}px`
  }
  let side = 1
  let flat = 0
  function mark(
    target: Target | undefined,
    camera: OrthographicCamera,
    view: Vector2,
    actor: Vector2,
    hat: number,
  ) {
    if (!target) {
      current = undefined
      prompt.hidden = true
      return
    }
    const renamed = current?.topic !== target.topic
    if (renamed) {
      const inspect = [
        'sign',
        'post',
        'fountain',
        'shelf',
        'lamp',
        'parcel',
      ].includes(target.topic)
      action.textContent = inspect ? '調べる' : '話す'
      prompt.setAttribute(
        'aria-label',
        names[target.topic] + (inspect ? 'を調べる' : 'と話す'),
      )
    }
    current = target
    pointAtSpeaker(camera, view)
    const x = point.x
    const y = clamp(point.y - 12, 56, view.y - 72)
    // 帽子と札が重なるときだけ横に逃がす。真上を通るときの左右の振れを抑える。
    point.set(actor.x, hat, actor.y).project(camera)
    const headX = ((1 + point.x) * view.x) / 2
    const headY = ((1 - point.y) * view.y) / 2
    const radius = (0.68 * view.y) / (2 * camera.top)
    let left = clamp(x, 58, view.x - 58)
    if (
      Math.abs(left - headX) < radius + 54 &&
      y + 8 > headY - radius &&
      y - 44 < headY + radius
    ) {
      if (Math.abs(x - headX) > 10) side = Math.sign(x - headX)
      const gap = radius + 54
      if (Math.abs(headX + side * gap - view.x / 2) > view.x / 2 - 58)
        side *= -1
      left = clamp(headX + side * gap, 58, view.x - 58)
    }
    prompt.style.left = `${left}px`
    prompt.style.top = `${y}px`
    prompt.hidden = false
    // 下の辺の平らなところ。両端の丸みは高さの半分、しっぽの根元は片側 9px。
    if (renamed)
      flat = Math.max(0, (prompt.offsetWidth - prompt.offsetHeight) / 2 - 9)
    // 根元は平らなところに留め、先だけを相手のほうへ傾ける。
    const root = clamp(x - left, -flat, flat)
    const tip = clamp(x - left, root - 13, root + 13)
    tail.setAttribute('d', `M${root - 8} 0L${tip} 12L${root + 8} 0`)
  }
  function write(count: number) {
    const text = letters
    const before = Math.floor(shown)
    shown = Math.min(count, text.length)
    if (before === Math.floor(shown)) return
    line.textContent = text.slice(0, Math.floor(shown)).join('')
    if (!reduced) play('talk')
    if (shown === text.length) {
      if (page < pages.length - 1) next.textContent = '次へ ▸'
      else {
        // 最後のページでもキー操作は会話の箱で受け取る。
        if (document.activeElement === next)
          dialog.focus({ preventScroll: true })
        next.hidden = true
      }
      line.setAttribute('aria-label', pages[page])
    }
  }
  function start() {
    shown = 0
    letters = Array.from(pages[page])
    next.textContent = '全文を表示'
    line.removeAttribute('aria-label')
    write(reduced ? Infinity : 1)
  }
  function close() {
    request++
    dialog.close()
    canvas.focus({ preventScroll: true })
    resume()
  }
  function advance(byKey = false) {
    if (!pages.length) return
    if (shown < letters.length) write(Infinity)
    else if (page < pages.length - 1) {
      page++
      start()
    } else if (byKey) close()
  }
  async function open() {
    if (!current || dialog.open || !prompt.getClientRects().length) return
    const target = current,
      id = ++request
    unlock()
    play('talk')
    label.textContent = names[target.topic]
    line.removeAttribute('aria-label')
    line.textContent = '…'
    next.hidden = false
    next.textContent = '読み込み中'
    page = 0
    pages = []
    dialog.showModal()
    try {
      const data = await load(target.topic)
      // 通信中に閉じたときは、次の人の会話を上書きしない。
      if (id !== request) return
      pages = choose(target, data)
      start()
    } catch {
      if (id !== request) return
      pages = ['読み込めませんでした。もう一度お試しください。']
      start()
      write(Infinity)
    }
  }
  next.addEventListener('click', () => advance())
  line.addEventListener('click', () => advance())
  cancel.addEventListener('click', close)
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    close()
  })
  window.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
    const talk = e.code === 'KeyE' || e.key.toLowerCase() === 'e'
    if (dialog.open) {
      if (!talk && (e.target === cancel || !['Enter', ' '].includes(e.key)))
        return
      e.preventDefault()
      if (!e.repeat) advance(true)
    } else if (
      current &&
      (talk || e.key === 'Enter') &&
      (e.target === canvas ||
        (window === window.top && e.target === document.body))
    ) {
      e.preventDefault()
      if (!e.repeat) void open()
    }
  })
  return {
    prompt,
    open,
    mark,
    pointAtSpeaker,
    tick(dt: number, reduce: boolean) {
      reduced = reduce
      if (!dialog.open) return false
      if (pages.length) write(reduced ? Infinity : shown + dt * 27)
      return true
    },
  }
}
