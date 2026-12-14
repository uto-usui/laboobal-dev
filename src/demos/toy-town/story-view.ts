import { Vector3, type OrthographicCamera, type Vector2 } from 'three'
import type { Target } from './encounters'
import type { visitor } from './interior'
import type { Models } from './models'
import type { Passage } from './rooms'
import type { Town } from './town'
import { Story } from './story'

export function startStory(town: Town, passage: Passage) {
  const story = new Story(town)
  const arrow = document.querySelector<HTMLElement>('.story-arrow')!
  const pin = document.querySelector<HTMLElement>('.story-pin')!
  const guide = document.querySelector<HTMLElement>('.story-guide')!
  const point = new Vector3(),
    foot = new Vector3()
  let goal: ReturnType<Story['destination']>
  return {
    story,
    update() {
      goal = story.destination(passage)
    },
    avoid(p: Vector2) {
      if (goal?.guest) town.push(p, p.x - goal.x, p.y - goal.z, 0.76)
    },
    draw(m: Models, inside: boolean, drawVisitor: typeof visitor) {
      if (!goal?.guest || inside !== passage.inside || passage.transitioning)
        return
      m.detailLayer(true)
      m.at(goal.x, 0, goal.z, goal.angle)
      m.contact(0, 0, 1, 0.8)
      drawVisitor(m, 0x324675, false, 18)
      m.place('box', 0xffe8bc, 0.16, 1.06, 0.323, 0.13, 0.075, 0.025)
      m.detailLayer(false)
    },
    guide(
      camera: OrthographicCamera,
      view: Vector2,
      actor: Vector2,
      base: number,
      target?: Target,
    ) {
      guide.hidden = arrow.hidden = pin.hidden = !goal
      if (!goal) return target
      const { x, z, height, seed, label, guest, kind } = goal
      const near = Math.hypot(actor.x - x, actor.y - z)
      let caption = '印のついた人と話す'
      if (kind === 'exit') caption = '外に出る'
      else if (kind === 'entrance') caption = '印のついた店に入る'
      else if (kind === 'cafe') caption = 'カフェに入る'
      else if (guest)
        caption =
          passage.inside || near < 8
            ? `${label}と話す`
            : 'カフェの前でもう一度会う'
      const text = story.guiding
        ? `${story.title}　${caption}`
        : `${story.title}　${story.progress}/${story.count}　${caption}`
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
      const person = kind === 'person'
      project(point, x, height, z)
      const pad = person ? 24 : 43
      const edge =
        point.x < pad ||
        point.x > view.x - pad ||
        point.y < 99 ||
        point.y > view.y - 70
      if (edge) {
        // 画面外の人も、足もとからその人へ引いた線と画面の縁の交点に印を出す。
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
      const mark = edge || person ? '!' : label
      if (pin.textContent !== mark) pin.textContent = mark
      pin.style.left = `${point.x}px`
      pin.style.top = `${point.y}px`
      if (guest && near < 2.5)
        return { x, z, seed, topic: 'cafe', height, guest: label } as const
      return target
    },
  }
}
