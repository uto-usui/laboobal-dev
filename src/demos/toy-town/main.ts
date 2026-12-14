import * as T from 'three'
import { loop, onResize } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { onReducedMotion } from '../../shared/motion'
import { effects } from './sound'
import { controls } from './input'
import { models } from './models'
import { Passage } from './rooms'
import { doorway } from './doorway'
import { drawRoom, visitor } from './interior'
import { Walker } from './walker'
import { drawBlock, elevation, heading } from './street'
import { groundPlane } from './pavement'
import { Town } from './town'
import { nearest } from './encounters'
import { conversation } from './talk'

const canvas = document.querySelector<HTMLCanvasElement>('canvas.stage')!
let dirty = true
const renderer = createGlStage(canvas, {
  antialias: true,
  onRestore: () => {
    dirty = true
  },
})
if (renderer) run(renderer)

function run(renderer: T.WebGLRenderer) {
  const scene = new T.Scene()
  scene.background = new T.Color(0x93a6b9)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 110)
  const light = new T.DirectionalLight(0xffefd9, 2.12)
  const sun = new T.Vector3(-7, 12, 5)
  light.castShadow = true
  light.shadow.mapSize.set(1024, 1024)
  Object.assign(light.shadow.camera, {
    left: -14,
    right: 14,
    top: 14,
    bottom: -14,
    near: 0.1,
    far: 40,
  })
  light.shadow.normalBias = 0.025
  light.shadow.bias = -0.00055
  light.shadow.radius = 4
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  scene.add(
    new T.HemisphereLight(0xe0eaff, 0xffddbd, 1.84),
    light,
    light.target,
  )
  const art = models(scene)
  const hero = models(scene, true)
  const player = new Walker()
  const passage = new Passage()
  const composite = doorway(renderer)
  const town = new Town()
  const audio = effects(document.querySelector<HTMLButtonElement>('.audio')!)
  player.play = town.play = audio.play
  const talk = conversation(
    canvas,
    audio.play,
    audio.unlock,
    () => {
      player.velocity.set(0, 0)
      dirty = true
    },
    town,
    passage,
  )
  const input = controls(
    canvas,
    audio.unlock,
    () => {
      player.jump()
      dirty = true
    },
    () => player.release(),
    talk.prompt,
    talk.open,
  )
  const p = player.position
  if (import.meta.env.DEV && location.search.includes('walk-inspect')) {
    const q = new URLSearchParams(location.search)
    if (q.has('x') && q.has('z')) {
      const x = Number(q.get('x')),
        z = Number(q.get('z'))
      if (Math.abs(x) < 1e8 && Math.abs(z) < 1e8) p.set(x, z)
    }
  }
  const focus = p.clone()
  const lead = new T.Vector2()
  const look = new T.Vector3()
  const motion = new T.Vector2()
  town.rebase(p, focus)
  const hint = document.querySelector<HTMLElement>('.demo-hint')!
  let reduced = false
  let elapsedIdle = 0
  let settling = 0
  let ready = false
  onReducedMotion((value) => {
    reduced = player.reduced = value
    dirty = true
  })
  const viewport = new T.Vector2()
  onResize(canvas, ({ width, height }) => {
    if (!width || !height) return
    viewport.set(width, height)
    const aspect = width / height
    const h = Math.min(26, Math.max(15, 12 / aspect), 27 / aspect)
    camera.top = h / 2
    camera.bottom = -h / 2
    camera.right = (h * aspect) / 2
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    ready = dirty = true
  })
  const outsideFocus = new T.Vector2()
  const insideFocus = new T.Vector2()
  const center = new T.Vector3()
  const exterior = new T.Vector2()
  const interior = new T.Vector2()
  const actor = new T.Vector2()
  let actorBase = 0
  const pull = new T.Vector2()
  const frame = (position: T.Vector2, inside: boolean) => {
    scene.background = inside ? interiorColor : exteriorColor
    look.set(position.x, 1.24, position.y)
    camera.position
      .setFromSphericalCoords(55, Math.PI / 2 - elevation, heading)
      .add(look)
    camera.lookAt(look)
    light.target.position.set(Math.round(position.x), 0, Math.round(position.y))
    light.position.copy(light.target.position).add(sun)
    art.start()
    hero.start()
  }
  const interiorColor = new T.Color(0x304c54)
  const exteriorColor = new T.Color(0x93a6b9)
  const finish = () => {
    hero.finish()
    art.finish()
    renderer.render(scene, camera)
  }
  function drawOutside() {
    frame(exterior, false)
    groundPlane(art, town.origin.x, town.origin.y)
    for (const block of town.blocks) {
      // 画面外の街区も、屋根と影が見える距離までは残す。
      const x = block.x - exterior.x,
        z = block.z - exterior.y
      const across = x * Math.cos(heading) - z * Math.sin(heading)
      const depth =
        (x * Math.sin(heading) + z * Math.cos(heading)) * Math.sin(elevation)
      if (
        Math.abs(across) > camera.right + 28 ||
        depth > camera.top + 28 ||
        depth < camera.bottom - 23
      )
        continue
      drawBlock(art, block, exterior, reduced, town.time, passage)
    }
    for (const ball of town.balls) ball.draw(art)

    talk.route?.draw(art, false, visitor)
    actorBase = passage.inside ? 0 : town.level(p)
    hero.lift(actorBase)
    actor.copy(p)
    if (passage.inside) actor.sub(interior).add(exterior)
    player.draw(hero, actor)
    finish()
    return center
      .set(passage.boundary.x, 1.15, passage.boundary.y)
      .project(camera)
  }
  function drawInside() {
    const room = passage.room!
    frame(interior, true)
    drawRoom(art, room)
    talk.route?.draw(art, true, visitor)
    actorBase = passage.inside && room.seat ? 0.2 : 0
    hero.lift(0)
    actor.copy(p)
    if (!passage.inside) actor.sub(exterior).add(interior)
    else if (room.seat) room.toWorld(actor.set(room.seat.x, room.seat.z))
    player.draw(hero, actor, passage.inside && !!room.seat)
    finish()
  }
  loop((dt) => {
    if (!ready) return
    if (talk.tick(dt, reduced)) {
      // 会話中に画面サイズが変わったときも、歩行や住人の時間を進めずに描き直す。
      if (dirty) {
        dirty = false
        if (passage.inside) drawInside()
        else drawOutside()
        talk.pointAtSpeaker(camera, viewport)
      }
      return
    }
    const goal = input()
    const alive = passage.inside
      ? false
      : town.neighbors(p, dt, reduced, player.landed && !goal.lengthSq())
    elapsedIdle += dt
    if (goal.lengthSq() || !player.landed) {
      settling = 1
      if (!hint.hidden) hint.hidden = true
    } else if (
      !dirty &&
      settling <= 0 &&
      !passage.transitioning &&
      !(passage.inside ? passage.room?.wobble : town.moving) &&
      (!alive || elapsedIdle < 1 / 24)
    )
      return
    elapsedIdle = 0
    dirty = false
    settling -= dt
    const velocity = player.velocity
    player.steer(goal, dt)
    motion.copy(p)
    const steps = Math.max(1, Math.ceil(dt * 60))
    for (let i = 0; i < steps; i++) {
      p.addScaledVector(velocity, dt / steps)
      const tick = dt / steps
      talk.route?.avoid(p)
      if (passage.inside) {
        const room = passage.room!
        player.fall(tick, room.floor(p, player.height))
        room.update(player, goal, tick, audio.play)
        continue
      }
      player.fall(tick, town.floor(p, player.height))
      town.update(p, player.height, tick, reduced)
      if (town.launch) {
        town.launch = false
        player.jump(true)
      }
    }
    motion.subVectors(p, motion)
    player.pose(dt, motion, reduced)
    if (!passage.inside) {
      // 出てすぐ原点をまたぐときは、再入室を判定する戸口も同じ距離だけ移す。
      passage.boundary.sub(p)
      town.rebase(p, focus)
      passage.boundary.add(p)
    }
    focus.lerp(p, reduced ? 1 : 1 - Math.exp(-dt * 12))
    if (reduced) lead.set(0, 0)
    else
      lead.lerp(motion.multiplyScalar(0.21 / (dt || 1)), 1 - Math.exp(-dt * 9))
    motion.copy(p)
    if (passage.cross(town, player, goal)) {
      // 戸口の両側で足元の画面座標をそろえ、歩いている向きへの先読みも保つ。
      if (passage.inside) outsideFocus.copy(focus).add(lead)
      else insideFocus.copy(focus).add(lead)
      focus.add(p).sub(motion)
      audio.play('door')
      audio.muffle(passage.inside)
      settling = 1
    }
    passage.advance(dt, reduced)
    talk.route?.update()
    // 窓の縁が人を横切る間も、両方の絵で同じ画素に人を描く。
    exterior.copy(outsideFocus)
    interior.copy(insideFocus)
    const view = passage.inside ? interior : exterior
    view.copy(focus).add(lead)
    if (passage.progress > 0) {
      pull.copy(interior).multiplyScalar(0.57).clampScalar(-2.3, 2.3)
      pull.multiplyScalar(passage.progress)
      interior.sub(pull)
      if (!passage.inside) exterior.sub(pull)
    }
    if (passage.transitioning)
      composite(passage.progress, reduced, drawOutside, drawInside)
    else if (passage.inside) drawInside()
    else drawOutside()
    talk.mark(
      player.landed
        ? nearest(town, passage, p, talk.route?.story.marked)
        : undefined,
      camera,
      viewport,
      actor,
      actorBase + player.height + 1.93,
    )
  })
  if (import.meta.env.DEV && location.search.includes('walk-inspect')) {
    Object.assign(window, {
      townStats: () => ({
        ...renderer.info.memory,
        ...renderer.info.render,
        position: p.toArray(),
        room: passage.inside ? passage.room?.door.kind : null,
        roomPosition: passage.inside
          ? passage.room?.toLocal(p).toArray()
          : null,
        progress: passage.progress,
        programs: renderer.info.programs?.length,
        doors: town.blocks.flatMap((b) =>
          b.doors.map((d) => ({ ...d, x: d.x + b.x, z: d.z + b.z })),
        ),
        origin: town.origin.toArray(),
        height: player.height,
        landed: player.landed,
        angle: player.angle,
        step: player.stride,
        speed: player.speed,
        squash: player.squash,
        focus: [look.x, look.z],
        population: town.blocks.flatMap((b) =>
          b.population.map((a) => [a.role, b.x + a.x, b.z + a.z]),
        ),
        blocks: town.blocks.map((b) => [b.x, b.z, b.parks]),
        toys: town.blocks.flatMap((b) =>
          b.toys.map((t) => [t.kind, b.x + t.x, b.z + t.z, t.angle]),
        ),
        balls: town.balls
          .filter((b) => b.enabled)
          .map((b) => b.position.toArray()),
      }),
    })
  }
}
