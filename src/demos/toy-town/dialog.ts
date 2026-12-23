import './dialog.css'
import { storybook } from './storybook'
import type { Target, Pages, Topic } from './encounters'
import type { Listening } from './story-view'
import type { Scene, Line, Story } from './story'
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

export function createPanel(
  dialog: HTMLDialogElement,
  play: Play,
  close: () => void,
  turn: (page: number) => void,
) {
  const label = dialog.querySelector('strong')!
  const line = dialog.querySelector('p')!
  const next = dialog.querySelector<HTMLButtonElement>('.advance')!
  const cancel = dialog.querySelector<HTMLButtonElement>('.dismiss')!
  const pocket = document.querySelector<HTMLButtonElement>('.pocket')!
  const options = dialog.querySelector<HTMLElement>('.options')!
  const title = dialog.querySelector<HTMLElement>('.chapter')!
  const receipt = dialog.querySelector<HTMLElement>('.received')!
  const choose = storybook()
  let story: Story | undefined
  let scene: Scene | undefined
  let page = 0,
    shown = 0
  let pages: Line[] = []
  let letters: string[] = []
  let reduced = false
  let inPocket = false

  function button(text: string, click: () => void) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = text
    b.onclick = click
    options.append(b)
  }

  function clear() {
    scene = undefined
    pages = []
    options.replaceChildren()
    options.classList.remove('history')
    title.hidden = receipt.hidden = true
    label.hidden = false
    next.hidden = true
    line.removeAttribute('aria-label')
    dialog.scrollTop = 0
  }

  function contents() {
    clear()
    label.textContent = 'ポケット'
    const item = story?.item
    line.textContent = item
      ? `${item.from}からもらった${item.name}　${item.quantity}本`
      : story?.history.length
        ? '聞いた話を読み返す'
        : 'まだ何も入っていない。'
    options.classList.add('history')
    story?.history.forEach((s, i) => {
      button(`${i + 1}　${s.when}`, () => read(s))
    })
    dialog.focus({ preventScroll: true })
  }

  function write(count: number) {
    const before = Math.floor(shown)
    shown = Math.min(count, letters.length)
    if (before === Math.floor(shown)) return
    line.textContent = letters.slice(0, Math.floor(shown)).join('')
    if (!reduced) play('talk')
    if (shown !== letters.length) return
    line.setAttribute('aria-label', pages[page].text)
    if (page < pages.length - 1) {
      next.textContent = '次へ ▸'
      return
    }
    if (document.activeElement === next) dialog.focus({ preventScroll: true })
    next.hidden = true
    if (!scene || !story) return
    const reading = scene
    const book = story
    const choices = book.options(reading)
    if (choices) {
      for (const choice of choices)
        button(choice.label, () => {
          book.choose(reading, choice)
          options.replaceChildren()
          pages = book.read(reading)
          page++
          dialog.focus({ preventScroll: true })
          start()
        })
    } else if (inPocket) {
      next.textContent = '一覧へ'
      next.hidden = false
    } else {
      const item = book.complete(reading)
      if (item) {
        pocket.classList.add('filled')
        receipt.textContent = `${item.name}を${item.quantity}本、ポケットに入れた`
        receipt.hidden = false
      }
    }
  }
  function start() {
    shown = 0
    if (scene && !inPocket) turn(page)
    const { who, text } = pages[page]
    label.hidden = !who
    label.textContent = who ?? ''
    title.hidden = !scene || page !== 0
    letters = Array.from(text)
    next.hidden = false
    next.textContent = '全文を表示'
    line.removeAttribute('aria-label')
    write(reduced ? Infinity : 1)
  }

  function read(s: Scene) {
    clear()
    scene = s
    title.textContent = s.when
    page = 0
    pages = story!.read(s)
    dialog.focus({ preventScroll: true })
    start()
  }

  function advance(byKey = false) {
    if (!pages.length) return
    if (shown < letters.length) write(Infinity)
    else if (page < pages.length - 1) {
      page++
      start()
    } else if (inPocket) contents()
    else if (byKey && !options.childElementCount) close()
  }
  next.addEventListener('click', () => advance())
  line.addEventListener('click', () => advance())
  dialog.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
    if (!pages.length || options.contains(e.target as Node)) return
    if (
      e.code !== 'KeyE' &&
      e.key.toLowerCase() !== 'e' &&
      (e.target === cancel || !['Enter', ' '].includes(e.key))
    )
      return
    e.preventDefault()
    if (!e.repeat) advance(true)
  })
  return {
    clear,
    get who() {
      return pages[page]?.who
    },
    tick(dt: number, reduce: boolean) {
      reduced = reduce
      if (pages.length) write(reduced ? Infinity : shown + dt * 27)
    },
    async show(
      target: Target | Listening | undefined,
      active: () => boolean,
      reduce: boolean,
      book?: Story,
    ) {
      reduced = reduce
      story = book
      inPocket = !target
      if (!target) return contents()
      if (target.topic === 'story') return read(target.scene)
      const data = await load(target.topic)
      if (!active()) return
      page = 0
      pages = choose(target, data).map((text) => ({
        who: label.textContent,
        text,
      }))
      start()
    },
  }
}
