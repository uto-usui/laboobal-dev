import './dialog.css'
import { storybook } from './storybook'
import type { Target, Pages, Topic } from './encounters'
import { startStory } from './story-view'
import type { Scene } from './story'
import type { Play } from './sound'
import type { Town } from './town'
import type { Passage } from './rooms'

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
  town: Town,
  passage: Passage,
  play: Play,
  close: () => void,
) {
  const label = dialog.querySelector('strong')!
  const line = dialog.querySelector('p')!
  const next = dialog.querySelector<HTMLButtonElement>('.advance')!
  const cancel = dialog.querySelector<HTMLButtonElement>('.dismiss')!
  const pocket = document.querySelector<HTMLButtonElement>('.pocket')!
  const options = dialog.querySelector<HTMLElement>('.options')!
  const title = dialog.querySelector<HTMLElement>('.chapter')!
  const receipt = dialog.querySelector<HTMLElement>('.received')!
  const route = startStory(town, passage)
  let scene: Scene | undefined
  const choose = storybook()
  let page = 0,
    shown = 0
  let pages: string[] = []
  let letters: string[] = []
  let reduced = false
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
        const reading = scene
        if (reading?.choices) {
          for (const choice of reading.choices) {
            const button = document.createElement('button')
            button.textContent = choice.label
            button.onclick = () => {
              reading.finish(choice)
              close()
            }
            options.append(button)
          }
        } else if (reading) {
          reading.finish()
          const item = route.story.item
          if (item) {
            pocket.classList.add('filled')
            receipt.textContent = `${item.name}をポケットに入れた`
            receipt.hidden = false
          }
        }
      }
      line.setAttribute('aria-label', pages[page])
    }
  }
  function start() {
    shown = 0
    letters = Array.from(pages[page])
    next.hidden = false
    next.textContent = '全文を表示'
    line.removeAttribute('aria-label')
    write(reduced ? Infinity : 1)
  }
  function advance(byKey = false) {
    if (!pages.length) return
    if (shown < letters.length) write(Infinity)
    else if (page < pages.length - 1) {
      page++
      start()
    } else if (byKey && !scene?.choices) close()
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
    route,
    clear() {
      scene = undefined
      pages = []
      options.replaceChildren()
      title.hidden = receipt.hidden = true
    },
    tick(dt: number, reduce: boolean) {
      reduced = reduce
      if (pages.length) write(reduced ? Infinity : shown + dt * 27)
    },
    async show(
      target: Target | undefined,
      active: () => boolean,
      reduce: boolean,
    ) {
      reduced = reduce
      page = 0
      if (!target) {
        const item = route.story.item
        label.textContent = item?.name ?? 'ポケット'
        line.textContent = item?.desc ?? 'まだ何も入っていない。'
        next.hidden = true
        return
      }
      scene = route.story.scene(target)
      if (scene) {
        pages = scene.pages
        title.textContent = route.story.title
        title.hidden = false
      } else {
        const data = await load(target.topic)
        if (!active()) return
        pages = choose(target, data)
      }
      start()
    },
  }
}
