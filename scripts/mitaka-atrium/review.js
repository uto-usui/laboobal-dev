import * as T from 'three'
import { crowd } from '../../src/demos/mitaka-station/crowd'
import { actors } from '../../src/demos/mitaka-station/people/actor'
import { loadStationPassengers } from '../../src/demos/mitaka-station/people/station-passengers'
import { drawScope, measureTextures } from './measure'
import { follow } from '../../src/demos/mitaka-station/camera'
import { feet, lighting } from '../../src/demos/mitaka-station/render'
import { station } from '../../src/demos/mitaka-station/station'
import { configurePassengerTextures } from '../../src/demos/mitaka-station/people/decoder'

// 写真を幅1200、高さ1600に正規化した座標。左右へ画角を広げ、縦は構造物の見える範囲で切る。
// 順にカメラの座標、方位角、仰角、焦点距離（px）、縦方向の切り出し位置。
import views from './views.json'
const renderer = new T.WebGLRenderer({
  canvas: document.querySelector('canvas'),
  preserveDrawingBuffer: true,
})
renderer.setSize(1920, 1080)
configurePassengerTextures(renderer)
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(55, 1920 / 1080, 0.045, 365)
const people = new URLSearchParams(location.search).has('people')
const passengers = people ? loadStationPassengers() : null
const stationView = station(scene, renderer)
for (const foot of feet) foot.set(0, -100, 0)
stationView.updateBelts(0)
const render = lighting(renderer, scene, camera, stationView.material, false)
await stationView.ready
const clock = people ? 6 : 0
const player = { x: -23, y: 6, z: -5 }
let animate
window.measureGeometry = async () => {
  const group =
    stationView.upper ?? (await (await import('./baseline.js')).previous(scene))
  return drawScope(renderer, group, camera)
}
window.materialReport = () => measureTextures(renderer, stationView.upper)
window.stationView = stationView
window.context = { camera, renderer, scene, T }
window.shoot = (key) => {
  if (key === 'start') {
    camera.clearViewOffset()
    camera.fov = 55
    camera.aspect = 1920 / 1080
    follow(camera)({ x: -23, y: 6, z: -5 }, 0.065, 0.12, 0, true)
  } else {
    const [x, y, z, yaw, pitch, f, top] = Array.isArray(key) ? key : views[key]
    camera.position.set(x, y, z)
    camera.rotation.set(pitch, -yaw - Math.PI / 2, 0, 'YXZ')
    camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(800 / f))
    camera.setViewOffset(1200, 1600, -360, top, 1920, 1080)
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  animate?.(0, clock, player, true, 0, 0)
  renderer.info.autoReset = false
  renderer.info.reset()
  render(true)
  return {
    position: camera.position.toArray(),
    rotation: camera.rotation.toArray(),
    ...renderer.info.render,
  }
}
if (passengers) {
  const create = actors(await passengers, stationView.material, false)
  window.shoot('07')
  animate = crowd(scene, [], camera, create)
  // 駅と同じ初期配置、経路、歩行速度で時刻をそろえる。撮影のために人を動かさない。
  for (let tick = 0; tick < clock * 30; tick++) {
    animate(1 / 30, (tick + 1) / 30, player, true, 0, 0)
  }
  stationView.updateBelts(clock)
}
window.shoot('03')
window.loaded = true
