import { configurePassengerTextures } from '../../src/demos/mitaka-station/people/decoder'
import * as T from 'three'
import { follow } from '../../src/demos/mitaka-station/camera'
import { crowd } from '../../src/demos/mitaka-station/crowd'
import { height } from '../../src/demos/mitaka-station/layout'
import { move } from '../../src/demos/mitaka-station/movement'
import { actors } from '../../src/demos/mitaka-station/people/actor'
import { loadPassenger } from '../../src/demos/mitaka-station/people/passenger'
import { loadStationPassengers } from '../../src/demos/mitaka-station/people/station-passengers'
import { feet, lighting } from '../../src/demos/mitaka-station/render'
import { station } from '../../src/demos/mitaka-station/station'
import { traffic } from '../../src/demos/mitaka-station/traffic'

performance.setResourceTimingBufferSize(2000)
const params = new URLSearchParams(location.search)
const renderer = new T.WebGLRenderer({
  antialias: false,
  preserveDrawingBuffer: true,
})
configurePassengerTextures(renderer)
renderer.setSize(innerWidth, innerHeight)
document.body.append(renderer.domElement)
const gl = renderer.getContext()
const info = gl.getExtension('WEBGL_debug_renderer_info')
const software =
  !!info &&
  /SwiftShader|llvmpipe|software rasterizer/i.test(
    gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
  )
const start = performance.now()
const library = params.has('base')
  ? await loadPassenger('base')
  : await loadStationPassengers()
const loaded = performance.now()
const scene = new T.Scene()
const { material, updateBelts } = station(scene)
const camera = new T.PerspectiveCamera(55, innerWidth / innerHeight, 0.045, 365)
const render = lighting(renderer, scene, camera, material, software)
const track = follow(camera)
const trains = traffic(scene, material.uniforms.bridgeMap)
const waiting = []
const create = actors(library, material, software)
const passengers = crowd(scene, waiting, camera, create)
const player = create()
scene.add(player.root)
const p = { x: -23, y: height, z: params.has('cross') ? 3.27 : -5 }
const yaw = params.has('cross') ? 0 : 0.065
let time = 0,
  distance = 3
renderer.info.autoReset = false

function frame(dt, draw = true) {
  const x = p.x,
    z = p.z
  time += dt
  updateBelts(time)
  move(p, 1.7 * dt * Math.cos(yaw), 1.7 * dt * Math.sin(yaw), waiting)
  distance = track(p, yaw, 0.12, dt, false)
  player.update(
    p.x,
    p.y,
    p.z,
    Math.PI / 2 - yaw,
    dt,
    undefined,
    Math.hypot(p.x - x, p.z - z),
    1.7,
  )
  player.show(distance, 1)
  player.feet.forEach((foot, i) => foot.getWorldPosition(feet[i]))
  trains(time, p, true)
  passengers(
    dt,
    time,
    p,
    true,
    dt ? (p.x - x) / dt : 0,
    dt ? (p.z - z) / dt : 0,
  )
  if (draw) {
    renderer.info.reset()
    render(false)
  }
}

frame(0)
const first = performance.now()
const resources = performance
  .getEntriesByType('resource')
  .filter(
    (r) =>
      /\.(bin|glb|wasm|js)(\?|$)/.test(r.name) &&
      !new URL(r.name).searchParams.has('url') &&
      (!r.name.includes('.js') || r.name.includes('basis_transcoder')),
  )
const timings = {
  width: innerWidth,
  height: innerHeight,
  software,
  loadMs: loaded - start,
  firstMs: first - start,
  count: resources.length,
  bodyBytes: resources.reduce((a, b) => a + b.decodedBodySize, 0),
  transferBytes: resources.reduce((a, b) => a + b.transferSize, 0),
}
function step(seconds) {
  if (seconds < time - 0.0001) throw new Error('Reload before going back')
  while (time + 1 / 60 < seconds - 0.0001) frame(1 / 60, seconds - time < 0.05)
  frame(Math.max(0, seconds - time))
  return { time, x: p.x, z: p.z, distance, ...renderer.info.render }
}
function bench(count = 180) {
  // 同一の経路を1コマ1/60秒で進める。フレーム間隔と描画命令を渡すまでの時間を分けて測る。
  return new Promise((resolve) => {
    const samples = [],
      intervals = [],
      calls = [],
      triangles = []
    let last
    function run(now) {
      const before = performance.now()
      frame(1 / 60)
      if (last !== undefined) {
        samples.push(performance.now() - before)
        intervals.push(now - last)
        calls.push(renderer.info.render.calls)
        triangles.push(renderer.info.render.triangles)
      }
      last = now
      if (samples.length < count) {
        requestAnimationFrame(run)
        return
      }
      function stats(values) {
        const sorted = values.slice().sort((a, b) => a - b)
        return {
          mean: values.reduce((a, b) => a + b, 0) / values.length,
          p95: sorted[Math.floor(0.95 * values.length)],
          max: sorted.at(-1),
        }
      }
      resolve({
        ...timings,
        frames: count,
        interval: stats(intervals),
        cpu: stats(samples),
        draws: stats(calls),
        triangles: stats(triangles),
        time,
        distance,
      })
    }
    requestAnimationFrame(run)
  })
}
window.stationWalk = { step, bench, timings, plan: library.outfits }
