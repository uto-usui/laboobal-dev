import { Vector3, type OrthographicCamera, type Vector2 } from 'three'
import { clamp } from '../../shared/math'
import { names, type Target } from './encounters'
import type { Listening, startStory } from './story-view'
import type { createPanel } from './dialog'
import type { Play } from './sound'
import { bicycle } from './storefront'
import { plan } from './district'
import { contains, waterfront } from './lanes'
import type { Town } from './town'
import type { Passage } from './rooms'

export function conversation(
  canvas: HTMLCanvasElement,
  play: Play,
  unlock: () => void,
  resume: () => void,
  town: Town,
  passage: Passage,
  redraw: () => void,
) {
  const prompt = document.querySelector<HTMLButtonElement>('.talk-prompt')!
  const marker = document.querySelector<HTMLElement>('.speaker-mark')!
  const action = prompt.querySelector('span')!
  const tail = prompt.querySelector('path')!
  const dialog = document.querySelector<HTMLDialogElement>('.conversation')!
  const label = dialog.querySelector('strong')!
  const line = dialog.querySelector('p')!
  const turn = dialog.querySelector<HTMLButtonElement>('.turn')!
  const controls = dialog.querySelector<HTMLElement>('#controls')!
  const pocket = document.querySelector<HTMLButtonElement>('.pocket')!
  let panel: ReturnType<typeof createPanel> | undefined
  const point = new Vector3()
  let current: Target | Listening | undefined
  let route: ReturnType<typeof startStory> | undefined
  let requested = false
  let request = 0
  let reduced = false
  function pointAtSpeaker(camera: OrthographicCamera, view: Vector2) {
    if (!current) return
    const speaker =
      dialog.open && current.topic === 'story'
        ? route?.speaker(panel?.who)
        : current
    marker.hidden = !speaker
    if (!speaker) return
    point.set(speaker.x, speaker.height, speaker.z).project(camera)
    point.x = ((1 + point.x) * view.x) / 2
    point.y = ((1 - point.y) * view.y) / 2
    marker.style.left = `${clamp(point.x, 12, view.x - 12)}px`
    marker.style.top = `${clamp(point.y - 3, 16, view.y - 16)}px`
  }
  let side = 1
  let flat = 0
  function mark(
    target: Target | Listening | undefined,
    camera: OrthographicCamera,
    view: Vector2,
    actor: Vector2,
    hat: number,
  ) {
    // 初回の街を描いたあとに読む。失敗しても住人との会話は独立して開ける。
    if (!requested) {
      requested = true
      import('./story-view')
        .then(({ startStory }) => {
          route = startStory(town, passage, point.clone(), {
            bicycle,
            plan,
            contains,
            waterfront,
          })
          redraw()
        })
        .catch(() => {})
    }
    route?.guide(camera, view, actor, hat - 1.93)
    if (!target) {
      current = undefined
      prompt.hidden = true
      return
    }
    const renamed = current?.topic !== target.topic
    const marked = target.topic === 'story'
    if (renamed && marked) {
      action.textContent = '聞く'
      prompt.setAttribute('aria-label', '会話を聞く')
    } else if (renamed && !marked) {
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
    prompt.classList.toggle('guest', marked)
    current = target
    pointAtSpeaker(camera, view)
    const x = point.x
    const y = clamp(point.y - (marked ? 46 : 12), 56, view.y - 72)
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
  function close() {
    request++
    panel?.clear()
    // 次の描画までにキーを続けて押しても、直前の場面を開き直さない。
    if (current?.topic === 'story') prompt.hidden = true
    dialog.close()
    if (dialog.contains(pocket)) dialog.before(pocket)
    pocket.setAttribute('aria-expanded', 'false')
    canvas.focus({ preventScroll: true })
    resume()
  }
  async function show(target?: Target | Listening) {
    if (dialog.open) return
    const id = ++request
    const active = () => id === request
    unlock()
    if (target) play('talk')
    dialog.classList.toggle('contents', !target)
    dialog.setAttribute('aria-label', target ? '会話' : 'ポケット')
    controls.textContent = target
      ? '画面を押すか、E、Enter、スペースで進みます。最後のページでもう一度押すと閉じます。Escで途中でも閉じられます。'
      : ''
    if (!target) {
      // モーダルの外にあるボタンは操作できないため、一覧を開いている間だけ中に移す。
      dialog.append(pocket)
      pocket.setAttribute('aria-expanded', 'true')
    }
    label.textContent = target
      ? target.topic === 'story'
        ? ''
        : names[target.topic]
      : 'ポケット'
    label.hidden = marker.hidden = target?.topic === 'story'
    line.removeAttribute('aria-label')
    line.textContent = ''
    turn.hidden = true
    dialog.setAttribute('aria-busy', 'true')
    dialog.showModal()
    dialog.focus({ preventScroll: true })
    try {
      if (!panel) {
        const { createPanel } = await import('./dialog')
        if (!active()) return
        panel = createPanel(
          dialog,
          play,
          close,
          (page) => {
            if (route?.turn(page)) redraw()
          },
          () => !!route?.troupe.entering,
        )
      }
      await panel.show(target, active, reduced, route?.story)
    } catch {
      if (!active()) return
      line.textContent = '読み込めませんでした。もう一度お試しください。'
      turn.hidden = false
      turn.setAttribute('aria-label', '閉じる')
    } finally {
      if (active()) dialog.removeAttribute('aria-busy')
    }
  }
  function open() {
    if (current && prompt.getClientRects().length) void show(current)
  }
  pocket.addEventListener('click', (event) => {
    event.stopPropagation()
    if (dialog.open) close()
    else void show()
  })
  dialog.addEventListener('click', (event) => {
    if (dialog.hasAttribute('aria-busy')) return
    if (panel?.reading) panel.advance()
    else if (!turn.hidden || !panel) close()
    else {
      // dialog は背景を押したときも dialog 自身に click を送る。
      const r = dialog.getBoundingClientRect()
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        close()
    }
  })
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    close()
  })
  window.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
    const talk = e.code === 'KeyE' || e.key.toLowerCase() === 'e'
    if (
      !dialog.open &&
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
    get route() {
      return route
    },
    prompt,
    open,
    mark,
    pointAtSpeaker,
    tick(dt: number, reduce: boolean) {
      reduced = reduce
      if (!dialog.open) return false
      panel?.tick(dt, reduce)
      if (route?.talk(dt)) redraw()
      return true
    },
  }
}
