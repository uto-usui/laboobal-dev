import { configurePassengerTextures } from '../../src/demos/mitaka-station/people/decoder'
import * as T from 'three'
import {
  loadPassenger,
  loadPassengerRig,
} from '../../src/demos/mitaka-station/people/passenger'
const renderer = new T.WebGLRenderer({
  antialias: !location.search.includes('station'),
  preserveDrawingBuffer: true,
})
configurePassengerTextures(renderer)
renderer.setSize(innerWidth, innerHeight)
document.body.append(renderer.domElement)
const scene = new T.Scene()
scene.background = new T.Color(0xbbc2c7)
const fill = new T.HemisphereLight(0xfff1dc, 0x8297b7, 1.48)
scene.add(fill)
const rim = new T.DirectionalLight(0xffcd87, 2.5)
rim.position.set(-4, 0.68, 0.56)
scene.add(rim)
const key = new T.DirectionalLight(0xc5dbff, 1.36)
key.position.set(4, 3, 1.5)
scene.add(key)
const query = new URLSearchParams(location.search)
let shoe
async function selected() {
  const number = query.get('sheet')
  if (!number) return loadPassenger(query.has('base') ? 'base' : 'hero')
  const profiles = import.meta.glob('./study/profiles/*.json', {
    import: 'default',
  })
  const models = import.meta.glob(
    '../../src/demos/mitaka-station/people/*.glb',
    { query: '?url', import: 'default' },
  )
  const load = profiles[`./study/profiles/${number.padStart(2, '0')}.json`]
  if (!load) throw new Error('設定画の番号を確認してください')
  const { asset, heel } = await load()
  shoe = heel
  const url = models[`../../src/demos/mitaka-station/people/${asset}.glb`]
  if (!url) throw new Error('install で人物を配置してください')
  return loadPassengerRig(await url())
}
const library = await selected()
let person = library.create()
scene.add(person.root)
person.update(0, 0, 0, 0, 0)
const marks = new T.Group()
for (let i = -6; i < 90; i++) {
  const tick = new T.Mesh(
    new T.BoxGeometry(0.1, i % 5 === 0 ? 0.04 : 0.02, 0.004),
    new T.MeshBasicMaterial({ color: 0x555e64 }),
  )
  tick.position.set(0, -0.02, i * 0.1)
  marks.add(tick)
}
marks.visible = false
scene.add(marks)
window.view = (
  angle = 0,
  h = 1.92,
  y = 0.89,
  perspective = false,
  fixedZ = null,
) => {
  const w = (h * innerWidth) / innerHeight
  const camera = perspective
    ? new T.PerspectiveCamera(55, innerWidth / innerHeight, 0.02, 50)
    : new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.02, 50)
  const a = (angle * Math.PI) / 180
  camera.position.set(Math.sin(a) * 4, y, Math.cos(a) * 4)
  camera.lookAt(0, y, 0)
  camera.position.add(person.root.position)
  marks.visible = fixedZ !== null
  if (fixedZ !== null) camera.position.z = fixedZ
  renderer.render(scene, camera)
  return renderer.info.render
}
window.view()

// 検証は時間を固定して進める。各フレームに描画落ちを持ち込まない。
window.testWalk = (fps = 60, mode = 'walk', end = 5.25) => {
  person.dispose()
  person = library.create()
  scene.add(person.root)
  const dt = 1 / fps
  let x = 0,
    z = 0,
    yaw = 0,
    dy = 0,
    previous,
    contacts = 0
  const slip = { heel: 0, sole: 0, toe: 0 }
  const anchors = [null, null]
  const samples = []
  for (let i = 0; i <= Math.round(fps * end); i++) {
    const time = i * dt
    let speed = 1.3
    if (mode === 'turn') {
      speed *=
        T.MathUtils.smoothstep(time, 0.4, 1.05) *
        (1 - T.MathUtils.smoothstep(time, 3.7, 4.4))
      yaw = (T.MathUtils.smoothstep(time, 1.65, 2.95) * Math.PI) / 2
    }
    if (i) {
      x += speed * dt * Math.sin(yaw)
      z += speed * dt * Math.cos(yaw)
    }
    person.update(x, 0, z, yaw, dt, undefined, speed * dt * (i ? 1 : 0), speed)
    const data = person.state
    const waist = person.root.getObjectByName('pelvis').position.y
    if (previous !== undefined) dy = Math.max(dy, Math.abs(waist - previous))
    previous = waist
    for (const [j, foot] of person.feet.entries()) {
      const f = data.legs[j]
      if (!f.planted) {
        anchors[j] = null
        continue
      }
      const section = f.pitch < 0 ? 'heel' : f.pitch > 0 ? 'toe' : 'sole'
      // ヒールの高さと初期の傾きを除き、駅で固定している靴底の位置を測る。
      const point = new T.Vector3(
        0,
        -0.078 - (shoe?.rise ?? 0),
        section === 'heel'
          ? (shoe?.heel ?? -0.064)
          : section === 'toe'
            ? (shoe?.ball ?? 0.12)
            : 0,
      )
      if (shoe) point.applyAxisAngle(new T.Vector3(1, 0, 0), -shoe.pitch)
      const pivot = foot.localToWorld(point)
      const last = anchors[j]
      if (!last && i) contacts++
      if (last?.section === section)
        slip[section] = Math.max(slip[section], pivot.distanceTo(last.pivot))
      else anchors[j] = { section, pivot }
    }
    if (i % Math.max(1, Math.round(fps * 0.25)) === 0) {
      const angles = ['pelvis', 'spine_03', 'head'].map((name) => {
        const q = person.root
          .getObjectByName(name)
          .getWorldQuaternion(new T.Quaternion())
        return Math.round(
          (new T.Euler().setFromQuaternion(q, 'YXZ').y * 180) / Math.PI,
        )
      })
      samples.push([time, ...angles, waist])
    }
  }
  window.view(90)
  return { contacts, slip, dy, samples }
}
window.feet = (t, fixedZ) => {
  window.testWalk(60, 'walk', t)
  window.view(90, 0.65, 0.245, false, fixedZ)
}
window.step = (t, mode = 'walk', angle = 90, h = 1.92, y = 0.89) => {
  window.testWalk(60, mode, t)
  window.view(angle, h, y)
}
window.twins = () => {
  const other = library.create(0.51)
  other.update(0.65, 0, 0, 0, 0, undefined, 0, 1.3)
  // 基準体はシャツ、主人公はパーカ。ワンピースのように肘のモーフがない場合も骨を比べる。
  const garment = (o) =>
    o.root.getObjectByName('Shirt') ??
    o.root.getObjectByName('Outer') ??
    o.root.getObjectByName('Skin')
  const a = garment(person),
    b = garment(other)
  const ok =
    a.material !== b.material &&
    a.geometry === b.geometry &&
    a.skeleton !== b.skeleton &&
    a.skeleton.bones[0] !== b.skeleton.bones[0] &&
    (!a.morphTargetInfluences ||
      a.morphTargetInfluences !== b.morphTargetInfluences)
  other.dispose()
  return ok
}

window.measure = () => {
  const extents = {}
  person.root.updateMatrixWorld(true)
  person.root.traverse((o) => {
    if (!o.isSkinnedMesh) return
    o.skeleton.update()
    const bounds = new T.Box3()
    const v = new T.Vector3()
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      o.getVertexPosition(i, v)
      if (o.name === 'Shirt' && v.y < 1.29) continue
      if (o.name === 'Skin' && v.y < 1.48) continue
      bounds.expandByPoint(v)
    }
    extents[o.name] = [...bounds.min.toArray(), ...bounds.max.toArray()].map(
      (n) => Math.round(n * 1000),
    )
  })
  return extents
}

// 駅舎や反射用の画像は単体の測定には不要。
if (new URLSearchParams(location.search).has('location')) {
  const { stationPreview } = await import('./station-preview.js')
  window.atStation = stationPreview(renderer, library)
  window.atStation()
}

// 人物とカメラは固定し、正面の照明だけを左右に振って髪の反射を比べる。
window.hairLight = (angle) => {
  const a = (angle * Math.PI) / 180
  const saved = key.position.clone()
  const intensity = key.intensity
  const back = rim.intensity
  key.position.set(Math.sin(a), 0.55, Math.cos(a))
  key.intensity = 3.1
  rim.intensity = 0.22
  window.view(0, 0.25, 1.61)
  key.position.copy(saved)
  key.intensity = intensity
  rim.intensity = back
}

// 投影のずれと面の起伏を分けて見る。色だけの表示では眉と眼球を隠す。
window.faceStudy = (mode = 'clay', angle = 0, light = 1) => {
  const saved = []
  const clay = new T.MeshStandardMaterial({
    color: 0xbebcba,
    roughness: 0.8,
    side: T.DoubleSide,
  })
  const uv = new T.MeshBasicMaterial({
    map: person.root.getObjectByName('Skin').material.map,
    side: T.DoubleSide,
  })
  const direction = key.position.clone()
  const power = key.intensity
  const back = rim.intensity
  const ambient = fill.intensity
  person.root.traverse((obj) => {
    if (!obj.isSkinnedMesh) return
    saved.push([obj, obj.material, obj.visible])
    obj.visible =
      mode === 'uv'
        ? ['Skin', 'Lid'].includes(obj.name)
        : !['Brow', 'Lash', 'HairCards'].includes(obj.name)
    obj.material = mode === 'uv' ? uv : clay
  })
  try {
    key.position.set(3 * light, 1.4, 2)
    key.intensity = 3.35
    rim.intensity = 0
    fill.intensity = 0.95
    window.view(angle, 0.34, 1.549)
  } finally {
    for (const [obj, material, visible] of saved) {
      obj.material = material
      obj.visible = visible
    }
    key.position.copy(direction)
    key.intensity = power
    rim.intensity = back
    fill.intensity = ambient
    clay.dispose()
    uv.dispose()
  }
}
