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
      const canHear =
        !story.item && !story.guiding && target && story.eligible(target)
      const near = goal
        ? Math.hypot(actor.x - goal.x, actor.y - goal.z)
        : Infinity
      let caption = canHear ? 'この人に話を聞く' : story.caption
      if (goal && passage.inside) caption = '外に出る'
      if (goal?.guest && (passage.inside || near < 8))
        caption = `${goal.label}と話す`
      guide.hidden = !caption || passage.transitioning
      if (caption) {
        const text = story.guiding
          ? `${story.title}　${caption}`
          : `${story.title}　${story.progress}/${story.count}　${caption}`
        if (guide.textContent !== text) guide.textContent = text
      }
      arrow.hidden = pin.hidden = true
      if (!goal || passage.transitioning) return target
      const { x, z, seed, label, guest } = goal
      if (guest && near < 2.5) {
        return {
          x,
          z,
          seed,
          topic: 'cafe',
          height: 2.32,
          guest: label,
        } as const
      }
      const project = (v: Vector3, x: number, y: number, z: number) => {
        v.set(x, y, z).project(camera)
        v.x = ((v.x + 1) * view.x) / 2
        v.y = ((1 - v.y) * view.y) / 2
      }
      project(foot, actor.x, base, actor.y)
      project(point, x, 0, z)
      const dir = Math.atan2(point.y - foot.y, point.x - foot.x)
      if (near > 1.1) {
        arrow.hidden = false
        // 奥を指すときにも、矢印は靴の手前に残す。
        const length = Math.max(35, (view.y / camera.top) * 0.66)
        arrow.style.transform = `translate(${foot.x + length * Math.cos(dir)}px,${foot.y + length * 0.65 * Math.abs(Math.sin(dir))}px) rotate(${dir}rad)`
      }
      project(point, x, guest ? 2.6 : passage.inside ? 0.5 : 3.35, z)
      if (
        point.x >= 18 &&
        point.x <= view.x - 18 &&
        point.y > 52 &&
        point.y < view.y - 50
      ) {
        pin.hidden = false
        pin.style.left = `${Math.min(view.x - 75, Math.max(75, point.x))}px`
        pin.style.top = `${point.y}px`
        if (pin.textContent !== label) pin.textContent = label
      }
      return target
    },
  }
}
