import { Vector3, type Camera } from 'three'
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
  const action = prompt.querySelector('span')!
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
  function mark(target: Target | undefined, camera: Camera) {
    if (!target) {
      current = undefined
      prompt.hidden = true
      return
    }
    if (current?.topic !== target.topic) {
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
    point.set(target.x, target.height, target.z).project(camera)
    prompt.style.left = `clamp(58px, ${50 + point.x * 50}%, 100% - 58px)`
    prompt.style.top = `clamp(56px, ${50 - point.y * 50}% - 12px, 100% - 72px)`
    prompt.hidden = false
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
  prompt.addEventListener('click', open)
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
    mark,
    tick(dt: number, reduce: boolean) {
      reduced = reduce
      if (!dialog.open) return false
      if (pages.length) write(reduced ? Infinity : shown + dt * 27)
      return true
    },
  }
}
