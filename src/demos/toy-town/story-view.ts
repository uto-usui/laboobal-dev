import './dialog.css'
import type { Vector3, OrthographicCamera, Vector2 } from 'three'
import type { Models } from './models'
import type { Passage } from './rooms'
import type { Town } from './town'
import type { View } from './street'
import { damp } from '../../shared/math'
import { Story, type Scene } from './story'
import { Festival } from './story-festival'
import {
  station,
  archPosts,
  footpaths,
  locationsFor,
  streets,
  type Tools,
} from './story-places'
import {
  drawPerson,
  redFlower,
  cleaner,
  newcomer,
  ticket,
  tall,
} from './story-people'
import { passing, Troupe, type Phases } from './story-walk'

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
  tools: Tools,
) {
  const story = new Story()
  const festival = new Festival()
  const arrow = document.querySelector<HTMLElement>('.story-arrow')!
  const pin = document.querySelector<HTMLElement>('.story-pin')!
  const guide = document.querySelector<HTMLElement>('.story-guide')!
  const foot = point.clone()
  const exit = town.origin.clone()
  const spot = town.origin.clone()
  const places = streets(town, tools.bicycle)
  const troupe = new Troupe(
    story.scenes,
    footpaths(town.size, tools, places.clear),
  )
  const phases: Phases = new WeakMap()
  const heights = new Map<unknown, number>()
  let view: View | undefined
  let stage: Listening | undefined
  let nearby: Listening | undefined
  let reading = -1
  let flower = 0
  let still = false
  // 「！」は相手が替わるときだけ、前の位置から滑らせて移す。
  const flag = { x: 0, z: 0, height: 0, on: undefined as unknown }
  const slip = { x: 0, z: 0, height: 0 }
  const localX = (x: number) => x - town.origin.x * town.size
  const localZ = (z: number) => z - town.origin.y * town.size

  const level = (o: { x: number; z: number }) =>
    town.level(spot.set(localX(o.x), localZ(o.z)))
  const settle = (key: unknown, o: { x: number; z: number }, dt: number) => {
    const y = level(o)
    heights.set(key, damp(heights.get(key) ?? y, y, 16, dt))
  }

  function step(dt: number, p?: Vector2) {
    const outdoors = !passage.inside || passage.transitioning
    const moved = troupe.step(
      dt,
      p && !passage.inside
        ? {
            x: p.x + town.origin.x * town.size,
            z: p.y + town.origin.y * town.size,
          }
        : undefined,
      passing(town.blocks, town.size, troupe.people, phases),
      (o) => outdoors && !!view && view.sees(localX(o.x), localZ(o.z), 4, 2, 4),
    )
    for (const a of troupe.people) settle(a, a, dt)
    const x = slip.x,
      z = slip.z
    for (const key of ['x', 'z', 'height'] as const) {
      slip[key] = damp(slip[key], 0, 7, dt)
      if (Math.abs(slip[key]) < 0.005) slip[key] = 0
    }
    const before = flower
    const handoff = troupe.scene.flower
    if (handoff) {
      const page =
        !story.next && reading < 0 ? troupe.scene.lines.length - 1 : reading
      const target = page >= handoff.return ? 2 : page >= handoff.give ? 1 : 0
      flower =
        target === 0 || troupe.reduced
          ? target
          : Math.min(target, flower + dt * 3.4)
    }
    still = before === flower && !moved && x === slip.x && z === slip.z
    return !still
  }

  return {
    story,
    troupe,
    build: places.build,
    time(hour: number, dt: number) {
      return festival.time(story.next?.id, hour, dt)
    },
    get nearby() {
      return nearby
    },
    /** 誰かが歩いていて、描き続ける必要がある。 */
    get moving() {
      return !still || festival.preparing
    },
    turn(page: number) {
      if (!stage) return false
      reading = page
      troupe.turn(page, story.read(stage.scene))
      return true
    },
    speaker(who: string | null | undefined) {
      const a = troupe.person(who)
      return (
        a &&
        !a.hidden && {
          x: localX(a.x),
          z: localZ(a.z),
          height: tall(a.who) + (heights.get(a) ?? 0),
        }
      )
    },
    /** 会話を開いている間。読んでいる場面の人だけが動く。 */
    talk(dt: number) {
      return reading >= 0 && step(dt)
    },
    update(p: Vector2, dt: number, reduced: boolean) {
      places.prepare(festival.visible)
      nearby = undefined
      const last = story.history.at(-1)
      const scene = story.next ?? last
      if (!scene) return
      // 最後のページが出た時点で次の場面に進んでいるので、会話を閉じてから歩き出させる。
      troupe.reduced = reduced
      if (story.next && (reading >= 0 || scene !== troupe.scene))
        troupe.aim(scene, last)
      reading = -1
      step(dt, p)
      const site = locationsFor(scene)
      if (stage?.scene !== scene)
        stage = { topic: 'story', scene, x: 0, z: 0, height: 0 }
      stage.x = localX(site.x)
      stage.z = localZ(site.z)
      // 終幕後も人をよけるため、立ち位置は原点に合わせて更新する。
      if (!story.next) return
      stage.height = scene.cast.length === 3 ? 3.43 : 2.58
      const leader = troupe.leader
      const on = leader ?? scene.place
      const at = leader
        ? { x: leader.x, z: leader.z, height: tall(leader.who) }
        : { x: site.x, z: site.z, height: stage.height }
      if (flag.on && flag.on !== on) {
        slip.x += flag.x - at.x
        slip.z += flag.z - at.z
        slip.height += flag.height - at.height
      }
      Object.assign(flag, at, { on })
      if (
        !passage.inside &&
        !passage.transitioning &&
        troupe.arrived &&
        !festival.preparing &&
        Math.hypot(stage.x - p.x, stage.z - p.y) < 2.65
      )
        nearby = stage
    },
    avoid(p: Vector2) {
      for (const a of troupe.people)
        if (!a.hidden)
          town.push(p, p.x - localX(a.x), p.y - localZ(a.z), 0.39 + 0.3)
      if (stage && troupe.ready) {
        // 店と話し手の隙間には入れず、横から来た人も通りへ逃がす。
        const front = -Math.sign(locationsFor(stage.scene).z)
        const depth = (p.y - stage.z) * front
        if (depth >= -1.6)
          // そろったときに円を広げ、先に来て待っていた人を一度に弾かない。
          town.push(
            p,
            p.x - stage.x,
            Math.max(depth, 0.48) * front,
            (stage.scene.cast.length === 3 ? 2.33 : 2.02) * troupe.ready,
          )
      }
      if (festival.visible)
        for (const post of archPosts)
          town.push(
            p,
            p.x - localX(post.x),
            p.y - localZ(post.z),
            post.r + 0.39,
          )
    },
    draw(m: Models, shown: View, reduced: boolean) {
      view = shown
      festival.draw(m, view, localX(station.x), localZ(station.z), reduced)
      const scene = troupe.stage
      const site = locationsFor(scene)
      for (const a of troupe.people) {
        const x = localX(a.x),
          z = localZ(a.z)
        if (a.hidden || !view.sees(x, z, 2, 2, 2)) continue
        drawPerson(
          m,
          a,
          { x, y: heights.get(a) ?? level(a), z },
          {
            flowers: scene.flower ? troupe.ready : 0,
            reduced,
          },
        )
      }
      if (!troupe.ready || !view.sees(localX(site.x), localZ(site.z), 4)) return
      if (scene.ticket !== undefined && reading >= scene.ticket)
        ticket(m, localX(site.x), localZ(site.z))
      if (scene.flower) {
        const actor = (who: string) => {
          const a = troupe.person(who)!
          return { x: localX(a.x), z: localZ(a.z), angle: a.angle }
        }
        redFlower(m, actor(newcomer), actor(cleaner), flower, troupe.ready)
      }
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
      let x = localX(flag.x + slip.x),
        z = localZ(flag.z + slip.z),
        height = flag.height + slip.height
      let caption = next.place
      if (passage.inside) {
        const room = passage.room!
        room.toWorld(exit.set(0, room.exit))
        x = exit.x
        z = exit.y
        height = 0.5
        caption = '外に出る'
      }
      // その場で少し待てばよいときは、どこにも案内しない。
      const waiting =
        !passage.inside &&
        troupe.returning &&
        Math.hypot(x - actor.x, z - actor.y) < 6
      arrow.hidden = waiting || nearby?.scene === next
      pin.hidden = waiting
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
