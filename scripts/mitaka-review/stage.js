import * as T from 'three'
import { follow } from '../../src/demos/mitaka-station/camera'
import { controller } from '../../src/demos/mitaka-station/control'
import { crowd } from '../../src/demos/mitaka-station/crowd'
import { stationCamera } from '../../src/demos/mitaka-station/depth'
import { move } from '../../src/demos/mitaka-station/movement'
import { actors } from '../../src/demos/mitaka-station/people/actor'
import { configurePassengerTextures } from '../../src/demos/mitaka-station/people/decoder'
import { loadStationPassengers } from '../../src/demos/mitaka-station/people/station-passengers'
import { feet, lighting } from '../../src/demos/mitaka-station/render'
import { station } from '../../src/demos/mitaka-station/station'
import { traffic } from '../../src/demos/mitaka-station/traffic'

const canvas = document.querySelector('canvas')
const renderer = new T.WebGLRenderer({
  canvas,
  preserveDrawingBuffer: true,
  antialias: false,
  reversedDepthBuffer: true,
})
renderer.setSize(innerWidth, innerHeight)
configurePassengerTextures(renderer)

const scene = new T.Scene()
const camera = stationCamera()
const passengers = loadStationPassengers()
const view = station(scene, renderer)
for (const foot of feet) foot.set(0, -100, 0)
const render = lighting(renderer, scene, camera, view.material, false)
const updateTrains = traffic(scene, view.material.uniforms.bridgeMap)
const followCamera = follow(camera)
await view.ready
const create = actors(await passengers, view.material, false)
const player = create()
scene.add(player.root)
const waiting = []
const updateCrowd = crowd(scene, waiting, camera, create)

let position
let drive
let yaw
let pitch
let time

// 露出は performance.now() の間隔で変わる。撮影の速さに左右されないよう、時刻を合わせる
let clock = performance.now()
performance.now = () => clock

function start(from) {
  position = { x: from.x, y: from.y ?? 0, z: from.z }
  yaw = from.yaw ?? 0
  pitch = from.pitch ?? 0.12
  drive = controller(Math.PI / 2 - yaw)
  time = from.time ?? 0
  camera.aspect = innerWidth / innerHeight
}

function place(shot) {
  camera.fov = shot.fov ?? 55
  if (!shot.follow) {
    const sin = Math.sin(drive.heading)
    const cos = Math.cos(drive.heading)
    const at = ([left, up, front]) =>
      shot.world
        ? new T.Vector3(left, up, front)
        : new T.Vector3(
            position.x + front * sin + left * cos,
            position.y + up,
            position.z + front * cos - left * sin,
          )
    camera.position.copy(at(shot.from))
    camera.up.set(0, 1, 0)
    camera.lookAt(at(shot.to))
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

function step(dt, key, shot, draw) {
  time += dt
  clock += dt * 1000
  view.updateBelts(time)
  const { x, z } = position
  drive.steer(
    key ? Math.cos(key.dir) * key.speed : 0,
    key ? Math.sin(key.dir) * key.speed : 0,
    dt,
    false,
  )
  if (Math.hypot(drive.x, drive.z) > 0.001)
    move(position, drive.x * dt, drive.z * dt, waiting)
  const dx = position.x - x
  const dz = position.z - z
  const travel = Math.hypot(dx, dz)
  if (travel > 1e-4) drive.face(dx, dz, dt, false)
  const distance = followCamera(position, yaw, pitch, dt, false)
  player.update(
    position.x,
    position.y,
    position.z,
    drive.heading,
    dt,
    position.ramp,
    travel,
  )
  const close = 0.42 + 0.68 * (1 - T.MathUtils.smoothstep(pitch, -0.2, -0.035))
  const opacity = T.MathUtils.clamp((distance - close) / (1.56 - close), 0, 1)
  if (shot.follow) player.show(distance, opacity)
  else player.show(3, 1)
  player.feet.forEach((foot, i) => foot.getWorldPosition(feet[i]))
  if (shot.hero === false) {
    player.root.visible = false
    // 位置は人の影を描く範囲にも使うので、足元の影だけが消える深さに下げる
    for (const foot of feet) foot.y -= 1.5
  }
  place(shot)
  updateTrains(time, position, true)
  updateCrowd(dt, time, position, true, dx / dt, dz / dt)
  if (draw) render(false)
  return { x: position.x, z: position.z, heading: drive.heading }
}

window.stage = {
  start,
  step,
  image: () => canvas.toDataURL('image/jpeg', 0.93),
  gpu() {
    const gl = renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  },
}
