import * as T from 'three'
import { station } from '../../../src/demos/mitaka-station/station'
import { lighting } from '../../../src/demos/mitaka-station/render'
import { actors } from '../../../src/demos/mitaka-station/people/actor'
import { configurePassengerTextures } from '../../../src/demos/mitaka-station/people/decoder'
import { loadPassengerRig } from '../../../src/demos/mitaka-station/people/passenger'

function calibrated(camera, origin, lens) {
  const rotation = new T.Matrix4().set(
    ...lens.rotation[0],
    0,
    ...lens.rotation[1],
    0,
    ...lens.rotation[2],
    0,
    0,
    0,
    0,
    1,
  )
  camera.position.fromArray(lens.position).add(origin)
  camera.quaternion.setFromRotationMatrix(rotation.transpose())
  // 焦点距離と主点は切り出し後の 1024 角の画素座標。Y の正方向を上に戻す。
  camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(512 / lens.focal[1]))
  camera.updateProjectionMatrix()
  const m = camera.projectionMatrix.elements
  m[0] = lens.focal[0] / 512
  m[8] = 1 - lens.center[0] / 512
  m[9] = lens.center[1] / 512 - 1
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

export async function compare(lens, layers = false) {
  const { number } = lens
  const profile = await fetch(
    `/scripts/mitaka-passenger/study/profiles/${String(number).padStart(2, '0')}.json`,
  ).then((r) => r.json())
  const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true })
  renderer.setSize(1024, 1024)
  configurePassengerTextures(renderer)
  const camera = new T.PerspectiveCamera(55, 1, 0.045, 365)
  const scene = new T.Scene()
  const { material } = station(scene)
  const render = lighting(renderer, scene, camera, material, false)
  const rig = await loadPassengerRig(
    `/src/demos/mitaka-station/people/${profile.asset}.glb`,
  )
  const actor = actors(rig, material, false)()
  const origin = actor.root.position.set(number === 11 ? -6 : -21, 6, -4.8)
  const skin = actor.root.getObjectByName('Skin').material
  const hair = actor.root.getObjectByName('HairCards')
  // 距離に応じた画質の差を比較に持ち込まない。
  for (let i = 0; i < 200; i++) {
    actor.show(0.8, 1)
    if (skin.map.image.width === 3072 && skin.normalMap.image.width === 3072)
      break
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  if (skin.map.image.width !== 3072 || skin.normalMap.image.width !== 3072)
    throw new Error('高精細の肌を取得できませんでした')
  const study = layers
    ? (await import('./hair-layers.js')).inspectHair(hair, profile)
    : null
  const fill = scene.children.find((obj) => obj.isHemisphereLight)
  const dirs = scene.children.filter((obj) => obj.isDirectionalLight)
  const snapshots = dirs.map((o) => o.clone())
  const sky = fill.color.clone(),
    ground = fill.groundColor.clone()
  const stationObjects = scene.children.filter((o) => !o.isLight && o.visible)
  scene.add(actor.root)
  const output = {}
  function shoot(label) {
    camera.updateMatrixWorld(true)
    render(true)
    render(true)
    output[label] = renderer.domElement.toDataURL('image/png').split(',')[1]
  }
  function hairFrame(label) {
    // 設定画の切り出しから毛先がはみ出すとき、投影倍率を保って四辺を256 pxずつ広げる。
    renderer.setSize(1536, 1536)
    const previous = camera.projectionMatrix.clone()
    for (const i of [0, 5, 8, 9]) camera.projectionMatrix.elements[i] *= 2 / 3
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    shoot(label)
    camera.projectionMatrix.copy(previous)
    camera.projectionMatrixInverse.copy(previous).invert()
    renderer.setSize(1024, 1024)
  }
  const { span = 0.335, target = 1.58 } = profile.inspection ?? {}
  camera.position.copy(origin).add(new T.Vector3(0, target, 2.594))
  camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(span / 5.1))
  camera.updateProjectionMatrix()
  shoot('station')
  // 以下は背景・姿勢・測光の差を除く。実際の駅の描画には影響させない。
  for (const o of stationObjects) o.visible = false
  scene.background = new T.Color(0xbebaba)
  const draw = renderer.render.bind(renderer)
  renderer.render = (s, c) => {
    const target = renderer.getRenderTarget()
    if (target?.width === 1 && target.height === 1) {
      const old = renderer.getClearColor(new T.Color())
      renderer.setClearColor(new T.Color(0.54 / 1.46, 0, 0))
      renderer.clear()
      renderer.setClearColor(old)
    } else draw(s, c)
  }
  let mode = 'soft'
  scene.onBeforeRender = () => {
    const soft = mode === 'soft'
    fill.color.copy(sky)
    fill.groundColor.copy(ground)
    if (soft) {
      fill.color.set(0xfffaf5)
      fill.groundColor.set(0xc9c4c2)
    }
    fill.intensity = soft ? 1.03 : mode === 'shadow' ? 0.82 : 1.63
    dirs.forEach((o, i) => {
      o.copy(snapshots[i])
      o.intensity = i === 0 ? 1.32 : 1.36
      if (soft) {
        o.position.set(i === 0 ? -1 : 1, 1, 2.5)
        o.color.set(0xfffaf7)
        o.intensity = i === 0 ? 0.75 : 0.55
      } else if (mode === 'shadow') o.intensity *= 1.57
    })
  }
  shoot('soft')
  mode = 'gate'
  shoot('gate')
  const lash = actor.root.getObjectByName('Lash')
  lash.visible = false
  shoot('noLash')
  lash.visible = true
  hair.visible = false
  shoot('uncovered')
  hair.visible = true
  mode = 'shadow'
  shoot('shadow')
  calibrated(camera, origin, lens)
  mode = 'soft'
  study?.(shoot, 'front')
  shoot('flame')
  hairFrame('hair-front')
  mode = 'gate'
  shoot('flameGate')
  mode = 'shadow'
  shoot('flameSide')
  if (lens.angle) {
    calibrated(camera, origin, lens.angle)
    mode = 'soft'
    study?.(shoot, 'slant')
    shoot('angle')
    hairFrame('hair-angle')
  }
  // 同じ画面上の顔の大きさでレンズだけを比較するため、頬の奥行きを基準に引く。
  mode = 'soft'
  camera.quaternion.identity()
  camera.position
    .copy(origin)
    .add(
      new T.Vector3(
        0,
        target,
        0.12 + ((2.594 - 0.12) * span * 75) / (24 * 2.55),
      ),
    )
  camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(12 / 75))
  camera.updateProjectionMatrix()
  shoot('portrait')
  // 瞳を中心に元のカメラの高さと左右の角度を保ち、距離だけを75 mm相当に調整。
  const eye = new T.Vector3(0, 1.586, 0.1375)
  const ray = new T.Vector3().fromArray(lens.position).sub(eye).normalize()
  const viewDistance = ((2.594 - eye.z) * span * 75) / (24 * 2.55)
  camera.position.copy(origin).add(eye).addScaledVector(ray, viewDistance)
  camera.lookAt(eye.clone().add(origin))
  camera.updateProjectionMatrix()
  // レンズを傾けず、旧比較と同じ高さに瞳を配置する。
  camera.projectionMatrix.elements[9] =
    (-2 * (eye.y - target) * 2.55) / ((2.594 - eye.z) * span)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  shoot('matched')
  mode = 'gate'
  shoot('matchedGate')
  if (renderer.getContext().getError()) throw new Error('WebGL error')
  actor.dispose()
  rig.dispose()
  renderer.dispose()
  return output
}
