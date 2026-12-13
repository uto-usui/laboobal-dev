import * as T from 'three'
import { loop, onResize, pixelRatio } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { clamp, damp } from '../../shared/math'
import { autoplayLoop, onReducedMotion } from '../../shared/motion'
import { touchGate } from '../../shared/touch'
import { onRunningChange } from '../../shared/visibility'
import { follow } from './camera'
import { height } from './layout'
import { move, type Walker } from './movement'
import { character } from './people'
import { station } from './station'

const stage = document.querySelector<HTMLElement>('.mitaka')!
const canvas = stage.querySelector('canvas')!
let dirty = true
const gl = createGlStage(canvas, {
  antialias: true,
  onRestore: () => {
    dirty = true
  },
})
if (gl) start(gl)

function start(renderer: T.WebGLRenderer) {
  const scene = new T.Scene()
  scene.background = new T.Color(0xffe3c5)
  scene.fog = new T.FogExp2(0xffe3c5, 0.012)
  scene.add(new T.HemisphereLight(0xe2efff, 0xb4a699, 2))
  const light = new T.DirectionalLight(0xffdca6, 2.1)
  light.position.set(-5, 6, -3)
  scene.add(light)
  const updateBelts = station(scene)
  let time = 0
  autoplayLoop((dt) => {
    time += dt
    updateBelts(time)
  })
  const camera = new T.PerspectiveCamera(55, 1, 0.045, 220)
  const updateCamera = follow(camera)
  const player = character()
  scene.add(player.root)
  player.root.rotation.y = Math.PI / 2 - 0.065
  const p: Walker = { x: -23, y: height, z: -5 }
  let yaw = 0.065,
    pitch = 0.12,
    phase = 0,
    vx = 0,
    vz = 0
  let reduced = false
  const keys = new Set<string>()
  let drag: PointerEvent | undefined
  const reset = () => {
    keys.clear()
    drag = undefined
    vx = vz = 0
    dirty = true
  }
  window.addEventListener('blur', reset)
  document.querySelector('.info-toggle')?.addEventListener('click', reset)
  if (window.self !== window.top)
    stage.querySelector('.demo-hint')!.prepend('クリックして操作　')
  onRunningChange(reset)
  window.addEventListener('keydown', (e) => {
    if (
      !document.hasFocus() ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      !/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)
    )
      return
    if (document.querySelector('.info-panel:not([hidden])')) return
    e.preventDefault()
    keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  touchGate(stage)
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return
    stage.setPointerCapture(e.pointerId)
    drag = e
  })
  stage.addEventListener('pointermove', (e) => {
    if (drag?.pointerId !== e.pointerId) return
    yaw += (e.clientX - drag.clientX) * 0.006
    pitch = clamp(pitch + (e.clientY - drag.clientY) * 0.004, -0.45, 0.8)
    drag = e
    dirty = true
  })
  stage.addEventListener('lostpointercapture', (e) => {
    if (e.pointerId === drag?.pointerId) drag = undefined
  })
  onReducedMotion((value) => {
    reduced = value
    dirty = true
  })
  onResize(stage, ({ width, height }) => {
    if (!width || !height) return
    camera.aspect = width / height
    camera.fov = 55 + Math.max(0, 1 - camera.aspect) * 26
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(pixelRatio(), Math.sqrt(1800000 / (width * height))),
    )
    renderer.setSize(width, height, false)
    dirty = true
  })
  const pressed = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
  loop((dt) => {
    const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown')
    const right = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')
    if (reduced && !dirty && !forward && !right && !vx && !vz) return
    const speed =
      (pressed('ShiftLeft', 'ShiftRight') ? 4.6 : 1.7) /
      Math.max(1, Math.hypot(forward, right))
    const dx = (forward * Math.cos(yaw) - right * Math.sin(yaw)) * speed
    const dz = (forward * Math.sin(yaw) + right * Math.cos(yaw)) * speed
    vx = reduced ? dx : damp(vx, dx, 16, dt)
    vz = reduced ? dz : damp(vz, dz, 16, dt)
    const { x, z } = p
    if (Math.hypot(vx, vz) > 0.001) move(p, vx * dt, vz * dt)
    const travel = Math.hypot(p.x - x, p.z - z)
    if (!reduced && p.ramp?.belt) move(p, -p.ramp.sign * 0.55 * dt, 0)
    const actor = player.root
    if (travel > 0.0001) {
      const turn = Math.atan2(p.x - x, p.z - z) - actor.rotation.y
      actor.rotation.y += damp(
        0,
        Math.atan2(Math.sin(turn), Math.cos(turn)),
        18,
        dt,
      )
      phase += travel * 4.4
    }
    actor.position.set(p.x, p.y, p.z)
    player.pose(phase, Math.min(0.7, (travel / Math.max(0.001, dt)) * 0.24))
    actor.visible = updateCamera(p, yaw, pitch, dt, reduced) > 0.55
    renderer.render(scene, camera)
    dirty = false
  })
}
