import { current } from './features'
import { chapters, preview, versions, type Scene, type Still } from './scenes'
import { player } from './player'
import './viewer.css'

const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
const walk = get('#walk')
const frame = get<HTMLIFrameElement>('iframe')
const compare = get('#compare')
const choices = get('#choices')
const pair = get('.pair')
const title = get('h1')
const next = get<HTMLAnchorElement>('#continue')
const dialog = get<HTMLDialogElement>('dialog')
const zoom = get('#zoom-choices')
const controls = get('#playback')
const pages = chapters.flatMap((chapter) =>
  chapter.scenes.map((scene) => ({ scene, chapter })),
)
let release = () => {}

function link(label: string, id: string) {
  const a = document.createElement('a')
  a.href = `#${id}`
  a.textContent = label
  return a
}
const nav = chapters.map((c) => link(c.title, c.scenes[0].id))
get('nav').append(...nav)

function select(
  container: HTMLElement,
  labels: string[],
  selected: number,
  change: (i: number) => void,
) {
  const buttons = labels.map((label, i) => {
    const b = document.createElement('button')
    b.textContent = label
    b.onclick = () => {
      if (b.getAttribute('aria-pressed') !== 'true') choose(i)
      else if (!walk.hidden) frame.contentWindow?.focus()
    }
    return b
  })
  function choose(i: number) {
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
    change(i)
  }
  container.replaceChildren(...buttons)
  choose(selected)
}

function live(scene: Scene) {
  const speed = scene.kind === 'speed'
  select(
    choices,
    speed ? ['ゆっくり歩く', '速めに歩く'] : versions,
    speed ? 0 : 1,
    (i) => {
      const params = new URLSearchParams({
        mode: 'live',
        present: '1',
        ...preview,
      })
      if (speed) params.set('speed', i ? '1.7' : '1.4')
      else if (!i) current(params)
      frame.title = `三鷹駅を歩く　${speed ? scene.title : versions[i]}`
      frame.src = `/lab/mitaka-platform/?${params}`
    },
  )
  frame.onload = () => {
    if (!walk.hidden) frame.contentWindow?.focus()
  }
}
for (const button of document.querySelectorAll<HTMLButtonElement>(
  '[data-key]',
)) {
  const key = (type: string) =>
    frame.contentWindow?.dispatchEvent(
      new KeyboardEvent(type, { code: button.dataset.key }),
    )
  button.onpointerdown = (e) => {
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    key('keydown')
  }
  button.onlostpointercapture = () => key('keyup')
}

function enlarge(scene: Still, index: number) {
  const img = get<HTMLImageElement>('dialog img')
  select(
    zoom,
    scene.pictures.map((p) => p.label),
    index,
    (i) => {
      img.src = scene.pictures[i].src
      img.alt = `${scene.title}　${scene.pictures[i].label}`
    },
  )
  dialog.showModal()
}
get('#close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}

function show() {
  release()
  if (dialog.open) dialog.close()
  const index = Math.max(
    0,
    pages.findIndex((p) => p.scene.id === location.hash.slice(1)),
  )
  const { scene, chapter } = pages[index]
  const following = pages[(index + 1) % pages.length]
  const walking = !('pictures' in scene)
  walk.hidden = !walking
  compare.hidden = walking
  controls.hidden = true
  get('#hint').hidden = !walking
  document.title = `${scene.title} ｜ 三鷹駅`
  nav.forEach((item, i) => {
    if (chapters[i] === chapter) {
      item.setAttribute('aria-current', 'page')
      item.parentElement!.scrollLeft =
        item.offsetLeft - item.parentElement!.offsetLeft
    } else item.removeAttribute('aria-current')
  })
  next.href = `#${following.scene.id}`
  get('#continue span').textContent =
    following.chapter === chapter
      ? '次の場面'
      : following.scene.kind === 'walk'
        ? 'もう一度歩く'
        : following.chapter.title
  choices.replaceChildren()
  pair.replaceChildren()
  const pace = get('#pace')
  pace.hidden = scene.kind !== 'speed'
  if (!pace.hidden) pace.textContent = scene.focus || chapter.question
  if (walking) {
    live(scene)
    return
  }
  frame.removeAttribute('src')
  title.textContent = chapter.question || scene.title
  get('#focus').textContent = scene.focus
  choices.append(
    ...chapter.scenes.map((s) => {
      const a = link(s.title, s.id)
      if (s === scene) a.setAttribute('aria-current', 'step')
      return a
    }),
  )
  pair.style.setProperty('--columns', String(scene.pictures.length))
  const frames = scene.pictures.map(({ label }) => {
    const figure = document.createElement('figure')
    const caption = document.createElement('figcaption')
    caption.textContent = label
    figure.append(caption)
    pair.append(figure)
    return figure
  })
  if (scene.kind === 'still') {
    scene.pictures.forEach(({ label, src }, i) => {
      const b = document.createElement('button')
      const img = new Image()
      img.src = src
      img.alt = `${scene.title}　${label}`
      b.setAttribute('aria-label', `${label}を拡大`)
      b.onclick = () => enlarge(scene, i)
      b.append(img)
      frames[i].append(b)
    })
  } else {
    controls.hidden = false
    release = player(controls, frames, scene)
  }
  title.focus({ preventScroll: true })
  window.scrollTo(0, 0)
}
window.addEventListener('hashchange', show)
show()
get('#viewer').toggleAttribute('data-ready', true)
