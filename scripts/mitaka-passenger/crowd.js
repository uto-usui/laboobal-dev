import { configurePassengerTextures } from '../../src/demos/mitaka-station/people/decoder'
import * as T from 'three'
import { height, ramps, run } from '../../src/demos/mitaka-station/layout'
import {
  assemble,
  distribution,
  planOutfits,
  signature,
  slots,
} from '../../src/demos/mitaka-station/people/outfit'
import { passengerPaths } from '../../src/demos/mitaka-station/people/passenger-paths'
import { loadWardrobe } from '../../src/demos/mitaka-station/people/wardrobe-loader'

const query = new URLSearchParams(location.search)
const directory = query.get('source')
if (directory && !/^[a-z0-9_-]+$/.test(directory))
  throw new Error('Invalid source directory')
const renderer = new T.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
})
configurePassengerTextures(renderer)
renderer.setSize(innerWidth, innerHeight)
document.body.append(renderer.domElement)
const library = await loadWardrobe(
  new URL(
    directory
      ? `/.work/${directory}/index.json`
      : '/src/demos/mitaka-station/assets/passengers/index.json',
    location.href,
  ),
)
const scene = new T.Scene()
scene.background = new T.Color(0xbec4ca)
scene.add(new T.HemisphereLight(0xfff1dc, 0x8297b7, 1.55))
for (const [color, power, x, y, z] of [
  [0xffcd87, 1.45, -4, 1, 1],
  [0xc5dbff, 1.46, 4, 3, 1.5],
]) {
  const lamp = new T.DirectionalLight(color, power)
  lamp.position.set(x, y, z)
  scene.add(lamp)
}

const available = library.parts
const complete = Object.keys(distribution).every((category) =>
  available.some((p) => p.category === category),
)
const plan = complete ? planOutfits(available, 0, passengerPaths()) : []
let people = []
function select(value) {
  if (typeof value === 'number') {
    if (!plan[value]) throw new Error('Missing outfit or incomplete catalog')
    return plan[value]
  }
  const { color = 0xffffff, ...ids } = value
  const forced = Object.fromEntries(
    Object.entries(ids).map(([slot, id]) => [slot, `${slot}/${id}`]),
  )
  return { ...assemble(available, 7, forced), color }
}

function advance(person, mode, time, dt) {
  if (mode === 'quarter') {
    const angle = 1.57 * T.MathUtils.clamp(time - 1, 0, 1)
    person.update(
      0.828 * (1 - Math.cos(angle)) + Math.max(0, time - 2) * 1.3,
      0,
      Math.min(time, 1) * 1.3 + 0.828 * Math.sin(angle),
      angle,
      dt,
      undefined,
      undefined,
      1.3,
    )
  } else if (mode === 'stairs' || mode === 'up') {
    const stair = ramps.find((r) => r.sign === 1 && r.z === 0 && !r.belt)
    const direction = mode === 'up' ? -1 : 1
    const distance = (direction === 1 ? 2 : run - 2) + direction * time * 0.82
    person.update(
      stair.top + distance,
      height * (1 - distance / run),
      stair.z,
      (direction * Math.PI) / 2,
      dt,
      stair,
      dt * 0.82,
      0.82,
    )
  } else {
    const speed = mode === 'idle' ? 0 : 1.3
    const yaw =
      mode === 'turn'
        ? (T.MathUtils.smoothstep(time, 0.6, 1.8) * Math.PI) / 2
        : 0
    const pos = person.root.position
    person.update(
      pos.x + dt * speed * Math.sin(yaw),
      0,
      pos.z + dt * speed * Math.cos(yaw),
      yaw,
      dt,
      undefined,
      dt * speed,
      speed,
    )
  }
}

async function pose(entry, mode = 'idle', time = 0, angle = 0, focus = 'full') {
  const outfit = select(entry)
  await library.prepare([outfit])
  for (const current of people) current.dispose()
  const person = library.create(outfit)
  scene.add(person.root)
  people = [person]
  for (let n = 0; n <= Math.round(time * 60); n++)
    advance(person, mode, n / 60, n ? 1 / 60 : 0)
  const target = person.root.position.clone()
  const scale = person.root.scale.x
  let half = 1.05
  if (focus === 'feet') {
    target.y += 0.145 * scale
    half = 0.28
  } else if (focus === 'face') {
    target.y += 1.56 * scale
    half = 0.19
  } else if (focus === 'hand') {
    person.root.getObjectByName('hand_l').getWorldPosition(target)
    target.y -= 0.095 * scale
    half = 0.156
  } else if (focus === 'strap') {
    target.y += 1.17 * scale
    half = 0.365
  } else target.y += 0.91 * scale
  const width = (half * innerWidth) / innerHeight
  const camera = new T.OrthographicCamera(-width, width, half, -half, 0.02, 50)
  const a = (angle * Math.PI) / 180
  camera.position
    .copy(target)
    .add(new T.Vector3(Math.sin(a) * 3, 0, Math.cos(a) * 3))
  camera.lookAt(target)
  renderer.render(scene, camera)
  return person.root.getObjectByName('index_02_l').rotation.z
}

async function lineup(entries, angle = 0, time = 0, perspective = false) {
  const outfits = entries.map(select)
  await library.prepare(outfits)
  for (const person of people) person.dispose()
  const yaw = (angle * Math.PI) / 180
  const spacing = 0.74
  people = outfits.map((outfit, i) => {
    const person = library.create(outfit, time ? (i * 0.169) % 1 : 0)
    scene.add(person.root)
    const x = (i - (outfits.length - 1) / 2) * spacing
    const frames = Math.round(time * 60)
    for (let j = 0; j <= frames; j++) {
      const distance = ((j - frames) * 1.3) / 60
      person.update(
        x + distance * Math.sin(yaw),
        0,
        distance * Math.cos(yaw),
        yaw,
        1 / 60,
        undefined,
        j ? 1.3 / 60 : 0,
        time ? 1.3 : 0,
      )
    }
    return person
  })
  const half = Math.max(
    1.01,
    (spacing * outfits.length * innerHeight) / (2 * innerWidth),
  )
  const w = (half * innerWidth) / innerHeight
  const camera = perspective
    ? new T.PerspectiveCamera(55, innerWidth / innerHeight, 0.04, 50)
    : new T.OrthographicCamera(-w, w, half, -half, 0.04, 50)
  camera.position.set(0, perspective ? 1.55 : 0.93, 3)
  camera.lookAt(0, 0.93, 0)
  renderer.render(scene, camera)
  return {
    outfits: outfits.map((o) => slots.map((k) => o[k].id)),
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  }
}

async function inspect(entry, fps = 60, mode = 'walk') {
  const outfit = select(entry)
  await library.prepare([outfit])
  const person = library.create(outfit, 0)
  const twin = library.create(outfit, 0.5)
  const anchors = [null, null]
  let worst = 0,
    count = 0
  const scale = person.root.scale.x
  const bindings = new Set()
  let meshes = 0
  person.root.traverse((o) => {
    if (!o.isSkinnedMesh) return
    meshes++
    const other = twin.root.getObjectByName(o.name)
    if (
      !other ||
      other.material === o.material ||
      other.geometry !== o.geometry ||
      other.skeleton === o.skeleton
    )
      throw new Error(o.name)
    for (const bone of o.skeleton.bones) {
      if (person.root.getObjectByName(bone.name) !== bone)
        throw new Error(bone.name)
      bindings.add(bone)
    }
  })
  for (let i = 0; i <= Math.round(5.25 * fps); i++) {
    advance(person, mode, i / fps, i ? 1 / fps : 0)
    for (const [j, foot] of person.feet.entries()) {
      const leg = person.state.legs[j]
      if (!leg.planted) {
        anchors[j] = null
        continue
      }
      const z = leg.pitch < 0 ? -0.064 : leg.pitch > 0 ? 0.12 : 0
      const p = foot.localToWorld(new T.Vector3(0, -0.078, z))
      const last = anchors[j]
      if (!last && i) count++
      if (last?.z === z) worst = Math.max(worst, p.distanceTo(last.p))
      else anchors[j] = { z, p }
    }
  }
  person.dispose()
  twin.dispose()
  return { scale, meshes, bones: bindings.size, worst, count }
}

const group = plan.length ? [0, 1, 2, 3, 4] : [{}]
await lineup(group)
window.passengers = {
  lineup,
  inspect,
  pose,
  available,
  plan,
  signature,
  get active() {
    return people[0]
  },
}
