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
  entering: () => boolean,
) {
  const label = dialog.querySelector('strong')!
  const controls = dialog.querySelector<HTMLElement>('#controls')!
  const line = dialog.querySelector('p')!
  const turnButton = dialog.querySelector<HTMLButtonElement>('.turn')!
  const cue = dialog.querySelector<HTMLElement>('.cue')!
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
  let queued = false
  let canCloseAt = 0

  function button(text: string, click: () => void) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = text
    b.onclick = (event) => {
      event.stopPropagation()
      click()
    }
    options.append(b)
  }

  function clear() {
    queued = false
    scene = undefined
    pages = []
    options.replaceChildren()
    options.classList.remove('history')
    title.hidden = receipt.hidden = true
    label.hidden = false
    cue.hidden = turnButton.hidden = true
    canCloseAt = 0
    turnButton.disabled = false
    line.removeAttribute('aria-busy')
    line.removeAttribute('aria-label')
    dialog.scrollTop = 0
  }

  function contents() {
    clear()
    label.textContent = 'ポケット'
    controls.textContent =
      '外側を押すか、ポケットをもう一度押すと閉じます。Escでも閉じられます。'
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
    line.removeAttribute('aria-busy')
    if (page < pages.length - 1) {
      cue.hidden = false
      turnButton.setAttribute('aria-label', '次のページを読む')
      return
    }
    turnButton.setAttribute(
      'aria-label',
      inPocket ? 'ポケットの一覧に戻る' : '会話を閉じる',
    )
    if (!scene || !story) return
    const reading = scene
    const book = story
    const choices = book.options(reading)
    if (choices) {
      turnButton.hidden = true
      for (const choice of choices)
        button(choice.label, () => {
          book.choose(reading, choice)
          options.replaceChildren()
          pages = book.read(reading)
          page++
          dialog.focus({ preventScroll: true })
          start()
        })
    } else if (!inPocket) {
      const item = book.complete(reading)
      if (item) {
        pocket.classList.add('filled')
        receipt.textContent = `${item.name}を${item.quantity}本、ポケットに入れた`
        receipt.hidden = false
        // 最後の台詞を送った指で、受け取りの知らせまで閉じないようにする。
        turnButton.disabled = true
        canCloseAt = performance.now() + 650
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
    cue.hidden = true
    turnButton.hidden = false
    turnButton.setAttribute('aria-label', '今のページを最後まで読む')
    line.setAttribute('aria-busy', 'true')
    line.removeAttribute('aria-label')
    write(reduced ? Infinity : 1)
  }

  function read(s: Scene) {
    clear()
    scene = s
    if (inPocket)
      controls.textContent =
        '画面を押すか、E、Enter、スペースで進みます。最後にもう一度押すと一覧に戻ります。Escで閉じられます。'
    title.textContent = s.when
    page = 0
    pages = story!.read(s)
    dialog.focus({ preventScroll: true })
    start()
  }

  function advance() {
    if (!pages.length || options.childElementCount || turnButton.disabled)
      return
    if (shown < letters.length) write(Infinity)
    else if (scene && !inPocket && entering()) queued = true
    else if (page < pages.length - 1) {
      queued = false
      page++
      start()
    } else if (inPocket) contents()
    else close()
  }
  dialog.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
    if (!pages.length || options.contains(e.target as Node)) return
    if (
      e.code !== 'KeyE' &&
      e.key.toLowerCase() !== 'e' &&
      !['Enter', ' '].includes(e.key)
    )
      return
    e.preventDefault()
    if (!e.repeat) advance()
  })
  return {
    clear,
    advance,
    get reading() {
      return pages.length > 0
    },
    get who() {
      return pages[page]?.who
    },
    tick(dt: number, reduce: boolean) {
      reduced = reduce
      if (turnButton.disabled && performance.now() >= canCloseAt)
        turnButton.disabled = false
      if (queued && !entering()) advance()
      else if (pages.length) write(reduced ? Infinity : shown + dt * 27)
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
