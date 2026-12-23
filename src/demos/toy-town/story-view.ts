import './dialog.css'
import type { Vector3, OrthographicCamera, Vector2 } from 'three'
import type { Models } from './models'
import type { Passage } from './rooms'
import type { Town } from './town'
import type { View } from './street'
import type { bicycle } from './storefront'
import { Story, type Scene } from './story'
import { locationsFor, streets } from './story-places'
import { group, drawGroup } from './story-people'

export type Listening = {
  topic: 'story'
  scene: Scene
  x: number
  z: number
  height: number
}

export function startStory(
  town: Town,
  passage: Passage,
  point: Vector3,
  bike: typeof bicycle,
) {
  const story = new Story()
  const arrow = document.querySelector<HTMLElement>('.story-arrow')!
  const pin = document.querySelector<HTMLElement>('.story-pin')!
  const guide = document.querySelector<HTMLElement>('.story-guide')!
  const foot = point.clone()
  const exit = town.origin.clone()
  const places = streets(town, bike)
  let stage: Listening | undefined
  let cast: ReturnType<typeof group> = []
  let nearby: Listening | undefined
  let waiting: ReturnType<typeof group> = []
  const local = (scene: Scene): Listening => {
    const site = locationsFor(scene)
    return {
      topic: 'story',
      scene,
      x: site.x - town.origin.x * town.size,
      z: site.z - town.origin.y * town.size,
      height: scene.cast.length === 3 ? 3.43 : 2.58,
    }
  }
  return {
    story,
    build: places.build,
    get nearby() {
      return nearby
    },
    turn(page: number) {
      if (
        !stage ||
        (stage.scene.id !== 'festival' && stage.scene.id !== 'welcome')
      )
        return false
      cast = group(stage, page)
      return true
    },
    speaker(who: string | null | undefined) {
      return cast.find((p) => p.who === who)
    },
    update(p: Vector2) {
      places.prepare()
      nearby = undefined
      if (passage.inside || passage.transitioning) return
      const next = story.next
      const last = story.history.at(-1)
      if (!next && !last) return

      const distance = (a: Listening) => Math.hypot(a.x - p.x, a.z - p.y)
      // 同じ人を二か所に立たせない。前の場所に戻れば、そこでもう一度聞ける。
      const destination = next && local(next)
      let here = destination
      if (last && (!next || locationsFor(last) !== locationsFor(next))) {
        const previous = local(last)
        if (!next || distance(previous) < 3.2) here = previous
      }
      if (!here) return
      const present = here.scene.cast
      if (
        !stage ||
        stage.scene !== here.scene ||
        stage.x !== here.x ||
        stage.z !== here.z ||
        cast[0].page !== 0
      ) {
        stage = here
        cast = group(stage)
      }
      waiting =
        destination && destination.scene !== stage.scene
          ? group(destination).filter((a) => !present.includes(a.who))
          : []
      if (distance(stage) < 2.65) nearby = stage
    },
    avoid(p: Vector2) {
      if (!stage) return
      // 店と話し手の隙間には入れず、横から来た人も通りへ逃がす。
      const front = -Math.sign(locationsFor(stage.scene).z)
      const depth = (p.y - stage.z) * front
      if (depth < -1.6) return
      town.push(
        p,
        p.x - stage.x,
        Math.max(depth, 0.48) * front,
        cast.length === 3 ? 2.33 : 2.02,
      )
    },
    draw(m: Models, view: View) {
      if (!stage || !view.sees(stage.x, stage.z, 4)) return
      drawGroup(m, stage, cast, bike)
      if (waiting.length) drawGroup(m, stage, waiting, bike, true)
    },
    guide(
      camera: OrthographicCamera,
      view: Vector2,
      actor: Vector2,
      base: number,
    ) {
      const next = story.next
      guide.hidden = arrow.hidden = pin.hidden = !next || passage.transitioning
      if (!next || passage.transitioning) return
      let { x, z, height } = local(next)
      let caption = next.place
      if (passage.inside) {
        const room = passage.room!
        room.toWorld(exit.set(0, room.exit))
        x = exit.x
        z = exit.y
        height = 0.5
        caption = '外に出る'
      }
      arrow.hidden = nearby?.scene === next
      const text = `この駅で降りる　${story.history.length + 1}/${story.count}　${caption}`
      if (guide.textContent !== text) guide.textContent = text
      const project = (v: Vector3, x: number, y: number, z: number) => {
        v.set(x, y, z).project(camera)
        v.x = ((v.x + 1) * view.x) / 2
        v.y = ((1 - v.y) * view.y) / 2
      }
      project(foot, actor.x, base, actor.y)
      project(point, x, 0, z)
      const dir = Math.atan2(point.y - foot.y, point.x - foot.x)
      // 奥を指すときにも、矢印は靴の手前に残す。
      const length = Math.max(35, (view.y / camera.top) * 0.66)
      arrow.style.transform = `translate(${foot.x + length * Math.cos(dir)}px,${foot.y + length * 0.65 * Math.abs(Math.sin(dir))}px) rotate(${dir}rad)`
      const person = !passage.inside
      project(point, x, height, z)
      const pad = person ? 24 : 43
      const edge =
        point.x < pad ||
        point.x > view.x - pad ||
        point.y < 99 ||
        point.y > view.y - 70
      if (edge) {
        // 画面外の人も、足もとからその人へ引いた線と画面の縁の交点に「！」を出す。
        const u = Math.cos(dir),
          v = Math.sin(dir)
        const tx = ((u < 0 ? 28 : view.x - 28) - foot.x) / u
        const ty = ((v < 0 ? 86 : view.y - 89) - foot.y) / v
        const dist = Math.max(0, Math.min(tx, ty))
        point.x = foot.x + dist * u
        point.y = foot.y + dist * v
        pin.style.setProperty('--dir', `${dir}rad`)
      }
      pin.classList.toggle('edge', edge)
      pin.classList.toggle('flag', edge || person)
      const mark = edge || person ? '!' : '出口'
      if (pin.textContent !== mark) pin.textContent = mark
      pin.style.left = `${point.x}px`
      pin.style.top = `${point.y}px`
    },
  }
}
