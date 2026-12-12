import * as T from 'three'
import { loop, onResize } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { onReducedMotion } from '../../shared/motion'
import { controls } from './input'
import { models } from './models'
import { Walker } from './walker'
import { drawBlock, elevation, heading } from './street'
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
  const light = new T.DirectionalLight(0xffedce, 2.04)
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
  light.shadow.bias = -0.00018
  light.shadow.radius = 3
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  scene.add(
    new T.HemisphereLight(0xfffaff, 0xffc7bf, 1.96),
    light,
    light.target,
  )
  const art = models(scene)
  const input = controls(canvas)
  const player = new Walker()
  const town = new Town()
  const p = player.position
  const focus = p.clone()
  const look = new T.Vector3()
  const motion = new T.Vector2()
  const hint = document.querySelector<HTMLElement>('.demo-hint')!
  let reduced = false
  let settling = 0
  let ready = false
  onReducedMotion((value) => {
    reduced = value
    dirty = true
  })
  onResize(canvas, ({ width, height }) => {
    if (!width || !height) return
    const aspect = width / height
    const h = Math.min(21, Math.max(14.3, 10 / aspect), 27 / aspect)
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
    if (goal.lengthSq()) {
      settling = 1
      if (!hint.hidden) hint.hidden = true
    } else if (
      !dirty &&
      settling <= 0 &&
      !town.balls.some((b) => b.velocity.lengthSq() || b.rise)
    )
      return
    dirty = false
    settling -= dt
    const velocity = player.velocity
    velocity.lerp(
      goal,
      reduced ? 1 : 1 - Math.exp(-dt * (goal.lengthSq() ? 14 : 21)),
    )
    if (velocity.lengthSq() < 0.0001) velocity.set(0, 0)
    motion.copy(p)
    const steps = Math.max(1, Math.ceil(dt * 60))
    for (let i = 0; i < steps; i++) {
      p.addScaledVector(velocity, dt / steps)
      town.move(p, 0.39)
      for (const ball of town.balls) ball.update(dt / steps, town, p)
    }
    motion.subVectors(p, motion)
    player.pose(dt, motion, reduced)
    town.rebase(p, focus)
    focus.lerp(p, reduced ? 1 : 1 - Math.exp(-dt * 8))
    look.set(focus.x, 0.85, focus.y)
    camera.position
      .setFromSphericalCoords(55, Math.PI / 2 - elevation, heading)
      .add(look)
    camera.lookAt(look)
    light.target.position.set(Math.round(p.x), 0, Math.round(p.y))
    light.position.copy(light.target.position).add(sun)
    art.start()
    art.at(0, 0, 0)
    art.place('box', 0xa5afc2, 0, -0.27, 0, 75, 0.4, 75)
    for (const block of town.blocks) drawBlock(art, block, p, dt, reduced)
    for (const ball of town.balls) ball.draw(art)
    player.draw(art)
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
      }),
    })
  }
}
