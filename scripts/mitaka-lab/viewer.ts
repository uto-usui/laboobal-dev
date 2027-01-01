import { current } from './features'
import {
  chapters,
  preview,
  versions,
  speed as speedScene,
  type Scene,
  type Still,
} from './scenes'
import { player } from './player'
import './viewer.css'

const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
const walk = get('#walk')
const frame = get<HTMLIFrameElement>('iframe')
const compare = get('#compare')
const choices = get('#choices')
const pair = get('.pair')
const credit = get('#credit')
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
const menu = get<HTMLSelectElement>('#chapters')
for (const chapter of chapters)
  menu.add(new Option(chapter.title, chapter.scenes[0].id))
const speedOption = new Option(speedScene.title, speedScene.id)
speedOption.hidden = true
menu.add(speedOption)
menu.onchange = () => {
  location.hash = menu.value
}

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
  const remembered = history.state?.mitaka
  const speed = scene.kind === 'speed'
  let pace: 1.4 | 1.7 = 1.4
  const applySpeed = () => {
    const target = frame.contentWindow as
      | (Window & { lab?: { setSpeed: (speed: number) => void } })
      | null
    target?.lab?.setSpeed(pace)
  }
  const ready = () => {
    if (walk.hidden) return
    if (speed) applySpeed()
    frame.contentWindow?.focus()
  }
  frame.addEventListener('mitaka-ready', ready)
  release = () => frame.removeEventListener('mitaka-ready', ready)
  select(
    choices,
    speed ? ['ゆっくり歩く', '速めに歩く'] : versions,
    remembered?.id === scene.id ? remembered.index : speed ? 0 : 1,
    (i) => {
      history.replaceState(
        { ...history.state, mitaka: { id: scene.id, index: i } },
        '',
      )
      if (speed) pace = i ? 1.7 : 1.4
      if (
        speed &&
        frame.hasAttribute('src') &&
        frame.dataset.scene === scene.id
      ) {
        applySpeed()
        frame.contentWindow?.focus()
        return
      }
      const params = new URLSearchParams({
        mode: 'live',
        present: '1',
        speed: String(pace),
        ...preview,
      })
      if (!speed && !i) current(params)
      frame.dataset.scene = scene.id
      frame.title = `三鷹駅を歩く　${speed ? scene.title : versions[i]}`
      frame.src = `/lab/mitaka-platform/?${params}`
    },
  )
}
// 操作中に説明文をクリックすると、キー入力は iframe の外に届く。
function forwardKey(event: KeyboardEvent) {
  if (
    walk.hidden ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    !/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(
      event.code,
    )
  )
    return
  if (
    event.target instanceof Element &&
    event.target.closest('select,input,textarea')
  )
    return
  event.preventDefault()
  frame.contentWindow?.dispatchEvent(
    new KeyboardEvent(event.type, { code: event.code }),
  )
}
window.addEventListener('keydown', forwardKey)
window.addEventListener('keyup', forwardKey)
window.addEventListener('blur', () => {
  if (!walk.hidden && document.activeElement !== frame)
    frame.contentWindow?.dispatchEvent(new Event('blur'))
})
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
function showCredit(source: Still['source']) {
  credit.hidden = !source
  credit.replaceChildren()
  if (!source) return
  const { title, href, author, time, license, file } = source
  function external(text: string, url: string) {
    const a = document.createElement('a')
    a.href = url
    a.textContent = text
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    return a
  }
  credit.append(external(title, href), '　', author, '　', time)
  if (license)
    credit.append(
      '　',
      external(license.name, license.href),
      '　',
      license.changes,
    )
  credit.append(document.createElement('br'), file)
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
  const speed = location.hash === '#speed'
  const { scene, chapter } = speed
    ? {
        scene: speedScene,
        chapter: {
          title: '歩く速さ',
          question: '',
          scenes: [speedScene],
          extra: true,
        },
      }
    : pages[index]
  const candidate = pages[(index + 1) % pages.length]
  const following = speed
    ? pages.find((p) => p.scene.kind === 'notes')!
    : !chapter.extra && candidate.chapter.extra
      ? pages[0]
      : candidate
  const notes = scene.kind === 'notes'
  showCredit(scene.kind === 'still' ? scene.source : undefined)
  pair.classList.toggle('portrait', scene.id === 'daylight')
  const walking = !notes && !('pictures' in scene)
  get('#notes-list').hidden = !notes
  get('#focus').hidden = notes
  walk.hidden = !walking
  compare.hidden = walking
  controls.hidden = true
  get('#hint').hidden = !walking
  get('#feedback').hidden = scene.kind !== 'walk'
  get('#optional').hidden = !notes
  const name = get('#scene-name')
  name.hidden = scene.kind !== 'clip' && scene.kind !== 'still'
  name.textContent = scene.title
  document.title = `${scene.title} ｜ 三鷹駅`
  if (speed) menu.value = speedScene.id
  nav.forEach((item, i) => {
    if (chapters[i] === chapter) {
      item.setAttribute('aria-current', 'page')
      menu.selectedIndex = i
    } else item.removeAttribute('aria-current')
  })
  next.href = `#${following.scene.id}`
  get('#continue span').textContent =
    following.chapter === chapter
      ? following.scene.title
      : following.scene.kind === 'walk'
        ? 'もう一度歩く'
        : following.chapter.title
  choices.replaceChildren()
  pair.replaceChildren()
  const pace = get('#pace')
  pace.hidden = !walking
  if (!pace.hidden) get('#pace p').textContent = scene.focus || chapter.question
  choices.append(
    ...chapter.scenes.map((s) => {
      const a = link(s.title, s.id)
      if (s === scene) a.setAttribute('aria-current', 'step')
      return a
    }),
  )
  if (walking) {
    live(scene)
    window.scrollTo(0, 0)
    return
  }
  frame.removeAttribute('src')
  title.textContent = chapter.question || scene.title
  get('#focus').textContent = scene.focus
  title.focus({ preventScroll: true })
  window.scrollTo(0, 0)
  if (notes) return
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
      const zoomHint = document.createElement('span')
      zoomHint.textContent = '拡大'
      b.append(img, zoomHint)
      frames[i].append(b)
    })
  } else {
    controls.hidden = false
    release = player(controls, frames, scene)
  }
}
window.addEventListener('hashchange', show)
show()
get('#viewer').toggleAttribute('data-ready', true)
