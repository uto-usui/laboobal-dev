import * as T from 'three'
import { loop, onResize } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { onReducedMotion } from '../../shared/motion'
import { effects } from './sound'
import { controls } from './input'
import { models } from './models'
import { Passage } from './rooms'
import { doorway } from './doorway'
import { drawRoom, lightRoom } from './interior'
import { blink, Walker } from './walker'
import { drawLife, elevation, heading, scenery, View } from './street'
import { waterfront, size } from './lanes'
import { scene as air, shadeWith } from './look'
import { daylight, later, lamplight } from './daylight'
import { canal } from './water'
import { drawPull, Traces } from './traces'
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
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 130)
  camera.layers.enable(1)
  // 影の絵だけを借りる灯り。色と向きは look.ts の材質が受け取る。
  const light = new T.DirectionalLight()
  const span = 19
  light.castShadow = true
  light.shadow.mapSize.set(1536, 1536)
  Object.assign(light.shadow.camera, {
    left: -span,
    right: span,
    top: span,
    bottom: -span,
    near: 1,
    far: 80,
  })
  air.uShadowMatrix.value = light.shadow.matrix
  shadeWith(light)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  scene.add(light, light.target)
  const art = models(scene)
  const hero = models(scene, true)
  const water = canal(scene)
  const town3d = scenery(art, water.span)
  const view = new View()
  let hour = 15.4
  let wind = 8
  const player = new Walker()
  const passage = new Passage()
  const composite = doorway(renderer)
  const town = new Town()
  const audio = effects(document.querySelector<HTMLButtonElement>('.audio')!)
  const traces = new Traces()
  town.play = audio.play
  player.play = (cue) => {
    const ground = passage.inside ? 'wood' : town.footing(p)
    audio.play(cue === 'step' && ground === 'grass' ? 'rustle' : cue)
    if (reduced || passage.inside) return
    const y = player.height || town.level(p)
    if (cue === 'step')
      traces.step(p, y, player.angle, player.velocity.length(), ground)
    if (cue === 'land') traces.land(p, y, player.impact, ground)
  }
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
    () => {
      dirty = true
    },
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
    if (q.has('hour')) hour = Number(q.get('hour')) % 24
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
    view.resize(camera)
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
    art.outdoors(!inside)
    look.set(position.x, 1.24, position.y)
    camera.position
      .setFromSphericalCoords(55, Math.PI / 2 - elevation, heading)
      .add(look)
    camera.lookAt(look)
    const sun = inside ? lamplight(hour) : daylight(hour)
    // 影の絵の画素の幅に合わせて動かし、歩いても影の縁を震わせない。
    side.set(sun.z, 0, -sun.x).normalize()
    up.crossVectors(sun, side)
    const texel = (2 * span) / light.shadow.mapSize.x
    const target = light.target.position.set(position.x, 0, position.y)
    const u = target.dot(side),
      v = target.dot(up)
    target
      .addScaledVector(side, Math.round(u / texel) * texel - u)
      .addScaledVector(up, Math.round(v / texel) * texel - v)
    light.position.copy(target).addScaledVector(sun, 40)
    art.start()
    hero.start()
  }
  const side = new T.Vector3()
  const up = new T.Vector3()
  const interiorColor = new T.Color(0x304c54)
  const exteriorColor = new T.Color(0x93a6b9)
  const finish = (inside: boolean) => {
    air.uHero.value.set(actor.x, player.height, actor.y, 0)
    hero.finish()
    art.finish()
    if (inside) water.hide()
    else if (canalNear()) water.reflect(renderer, camera, look)
    renderer.render(scene, camera)
    renderer.shadowMap.autoUpdate = true
  }
  const canalNear = () =>
    Math.abs(
      waterfront(
        town.origin.x * size + exterior.x,
        town.origin.y * size + exterior.y,
      ).offset,
    ) <
    // 画面の隅が水に届く距離。水の幅の半分を足す。
    camera.right * Math.cos(heading) +
      (camera.top / Math.sin(elevation)) * Math.sin(heading) +
      6
  function drawOutside() {
    frame(exterior, false)
    view.center.copy(exterior)
    town3d.settle(town, view, passage, talk.route?.build)
    if (air.uNight.value > 0) {
      town3d.kindle(air.uLamps.value, exterior)
      air.uLamps.value[0].set(actor.x, 2.4, actor.y, 0.3)
    }
    drawLife(art, town, view, reduced, passage)
    for (const ball of town.balls) ball.draw(art)
    traces.draw(art)
    if (input.pull.lengthSq())
      drawPull(
        art,
        actor.copy(p),
        0.03,
        Math.atan2(input.pull.x, input.pull.y),
        input.pull.length(),
      )

    talk.route?.draw(art, view, reduced)
    actorBase = passage.inside ? 0 : town.level(p)
    hero.lift(actorBase)
    actor.copy(p)
    if (passage.inside) actor.sub(interior).add(exterior)
    player.draw(hero, actor)
    finish(false)
    return center
      .set(passage.boundary.x, 1.15, passage.boundary.y)
      .project(camera)
  }
  function drawInside() {
    const room = passage.room!
    frame(interior, true)
    lightRoom(room, air.uLamps.value)
    drawRoom(art, room)
    actorBase = passage.inside && room.seat ? 0.2 : 0
    hero.lift(0)
    actor.copy(p)
    if (!passage.inside) actor.sub(exterior).add(interior)
    else if (room.seat) room.toWorld(actor.set(room.seat.x, room.seat.z))
    player.draw(hero, actor, passage.inside && !!room.seat)
    finish(true)
  }
  // GPU がないなど、描くのが追いつかないときだけ解像度を下げる。一度の引っかかりでは下げない。
  let last = 0,
    slow = 0
  const ease = () => {
    const now = performance.now()
    slow = now - last > 100 ? slow + 1 : 0
    last = now
    const ratio = renderer.getPixelRatio()
    if (slow < 6 || ratio <= 0.6) return
    slow = 0
    renderer.setPixelRatio(Math.max(0.6, ratio * 0.6))
    dirty = true
  }
  loop((dt) => {
    if (!ready) return
    ease()
    if (talk.tick(dt, reduced)) {
      // 会話中に画面サイズが変わったときも、歩行や住人の時間を進めずに描き直す。
      if (dirty) {
        dirty = false
        if (passage.inside) drawInside()
        else drawOutside()
      }
      talk.pointAtSpeaker(camera, viewport)
      return
    }
    const goal = input.read()
    const alive = passage.inside
      ? false
      : town.neighbors(p, dt, reduced, player.landed && !goal.lengthSq())
    elapsedIdle += dt
    if (
      goal.lengthSq() ||
      !player.landed ||
      traces.active ||
      talk.route?.moving
    ) {
      settling = 1
      if (goal.lengthSq() && !hint.hidden) hint.hidden = true
    } else if (
      !dirty &&
      settling <= 0 &&
      !passage.transitioning &&
      !(passage.inside ? passage.room?.wobble : town.moving) &&
      // 風と水は止めない。動きを減らす設定のときだけ、描き直しを休む。
      (reduced ? !alive : elapsedIdle < 1 / 30)
    )
      return
    if (!reduced) wind += elapsedIdle
    air.uTime.value = wind
    player.blink = reduced ? 1 : blink(wind, 0)
    // 初めの一回だけ、足元から遠くへ街が立ち上がる。
    air.uRise.value = reduced ? 1e4 : (wind - 8) * 26 + 5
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
      if (passage.inside) {
        const room = passage.room!
        player.fall(tick, room.floor(p, player.height))
        room.update(player, goal, tick, audio.play)
        continue
      }
      player.fall(tick, town.floor(p, player.height))
      town.update(p, player.height, tick, reduced)
      talk.route?.avoid(p)
      if (town.launch) {
        town.launch = false
        player.jump(true)
      }
    }
    motion.subVectors(p, motion)
    player.pose(dt, motion, reduced)
    traces.update(dt)
    hour =
      talk.route?.time(hour, dt) ??
      (passage.inside ? hour : later(hour, motion.length()))
    if (!passage.inside) {
      // 出てすぐ原点をまたぐときは、再入室を判定する戸口も同じ距離だけ移す。
      passage.boundary.sub(p)
      const { x, y } = p
      town.rebase(p, focus)
      passage.boundary.add(p)
      if (x !== p.x || y !== p.y) traces.shift(p.x - x, p.y - y)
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
      traces.clear()
      settling = 1
    }
    passage.advance(dt, reduced)
    talk.route?.update(p, dt, reduced)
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
        ? (talk.route?.nearby ?? nearest(town, passage, p))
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
        hour,
        story: talk.route?.troupe,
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
