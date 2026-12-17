import * as T from 'three'
import { roughnessOnSurface } from './roughness'
import { drawScope, measureTextures } from '../measure'
import { traffic } from '../../../src/demos/mitaka-station/traffic'
import { station } from '../../../src/demos/mitaka-station/station'
import { configurePassengerTextures } from '../../../src/demos/mitaka-station/people/decoder'
import { feet, lighting } from '../../../src/demos/mitaka-station/render'
const name = new URLSearchParams(location.search).get('site')
if (!/^[a-z-]+$/.test(name)) throw Error('site')
const views = await (await fetch(`/scripts/mitaka-${name}/views.json`)).json()
const gl = new T.WebGLRenderer({
  canvas: document.querySelector('canvas'),
  preserveDrawingBuffer: true,
})
gl.setSize(1920, 1080)
configurePassengerTextures(gl)
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(55, 1920 / 1080, 0.045, 365)
const building = station(scene, gl)
const render = lighting(gl, scene, camera, building.material, false)
for (const foot of feet) foot.set(0, -100, 0)
await building.ready
const trains = traffic(scene, building.material.uniforms.bridgeMap)
gl.info.autoReset = false
const group = scene.getObjectByName(name)
function shoot(key, time = 0) {
  const [x, y, z, az, el, f, top] = Array.isArray(key) ? key : views[key]
  // 比較する両側で、列車が停まっている番線とドアの状態をそろえる。
  trains(time, { x, y, z }, true)
  building.updateBelts(time)
  camera.position.set(x, y, z)
  camera.rotation.set(el, -az - Math.PI / 2, 0, 'YXZ')
  camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(800 / f))
  camera.setViewOffset(1200, 1600, -360, top, 1920, 1080)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  gl.info.reset()
  render(true)
  return { ...gl.info.render, x, y, z, az, el, f, top }
}
function stats() {
  const all = drawScope(gl, scene, camera)
  return {
    calls: all.calls,
    triangles: all.triangles,
    part: group ? drawScope(gl, group, camera) : null,
  }
}
window.review = {
  scene,
  group,
  building,
  gl,
  camera,
  shoot,
  views,
  stats,
  T,
  maps: () => measureTextures(gl, group, roughnessOnSurface(group)),
}
shoot(Object.keys(views)[0])
window.completed = true
