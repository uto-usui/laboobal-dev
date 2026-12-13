import * as T from 'three'
import { loop, onResize } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { onReducedMotion } from '../../shared/motion'
import { effects } from './sound'
import { controls } from './input'
import { models } from './models'
import { Walker } from './walker'
import { drawBlock, elevation, heading } from './street'
import { groundPlane } from './pavement'
import { Town } from './town'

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
  const town = new Town()
  const audio = effects(document.querySelector<HTMLButtonElement>('.audio')!)
  player.play = town.play = audio.play
  const input = controls(
    canvas,
    audio.unlock,
    () => {
      player.jump()
      dirty = true
    },
    () => player.release(),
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
  onResize(canvas, ({ width, height }) => {
    if (!width || !height) return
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
  loop((dt) => {
    if (!ready) return
    const goal = input()
    const alive = town.neighbors(p, dt, reduced)
    elapsedIdle += dt
    if (goal.lengthSq() || !player.landed) {
      settling = 1
      if (!hint.hidden) hint.hidden = true
    } else if (
      !dirty &&
      settling <= 0 &&
      !town.moving &&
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
      player.fall(tick, town.floor(p, player.height))
      town.update(p, player.height, tick, reduced)
      if (town.launch) {
        town.launch = false
        player.jump(true)
      }
    }
    motion.subVectors(p, motion)
    player.pose(dt, motion, reduced)
    town.rebase(p, focus)
    focus.lerp(p, reduced ? 1 : 1 - Math.exp(-dt * 12))
    if (reduced) lead.set(0, 0)
    else
      lead.lerp(motion.multiplyScalar(0.21 / (dt || 1)), 1 - Math.exp(-dt * 9))
    look.set(focus.x + lead.x, 1.24, focus.y + lead.y)
    camera.position
      .setFromSphericalCoords(55, Math.PI / 2 - elevation, heading)
      .add(look)
    camera.lookAt(look)
    light.target.position.set(Math.round(p.x), 0, Math.round(p.y))
    light.position.copy(light.target.position).add(sun)
    art.start()
    groundPlane(art, town.origin.x, town.origin.y)
    for (const block of town.blocks) {
      // 画面外の街区も、屋根と影が見える距離までは残す。
      const x = block.x - focus.x,
        z = block.z - focus.y
      const across = x * Math.cos(heading) - z * Math.sin(heading)
      const depth =
        (x * Math.sin(heading) + z * Math.cos(heading)) * Math.sin(elevation)
      if (
        Math.abs(across) > camera.right + 28 ||
        depth > camera.top + 28 ||
        depth < camera.bottom - 23
      )
        continue
      drawBlock(art, block, p, reduced, town.time)
    }
    for (const ball of town.balls) ball.draw(art)
    hero.start()
    hero.lift(town.level(p))
    player.draw(hero)
    hero.finish()
    art.finish()
    renderer.render(scene, camera)
  })
  if (import.meta.env.DEV && location.search.includes('walk-inspect')) {
    Object.assign(window, {
      townStats: () => ({
        ...renderer.info.memory,
        ...renderer.info.render,
        position: p.toArray(),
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
