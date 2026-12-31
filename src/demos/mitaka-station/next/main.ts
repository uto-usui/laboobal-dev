import * as T from 'three'
import { createGlStage } from '../../../shared/gl'
import { clamp } from '../../../shared/math'
import { onResize, pixelRatio } from '../../../shared/dom'
import { station } from '../station'
import { lighting, feet, type PlatformLight } from '../render'
import { stationCamera } from '../depth'
import { follow } from '../camera'
import { traffic } from '../traffic'
import { crowd } from '../crowd'
import { move, type Obstacle } from '../movement'
import { actors } from '../people/actor'
import { preparePeople, type Enqueue } from '../people/prepare'
import { configurePassengerTextures } from '../people/decoder'
import { loadStationPassengers } from '../people/station-passengers'
import { createHero, type HeroOptions } from './hero'
import { farBodies } from './far'
import { cafeHidden } from './hidden'
import { shadowSaving } from './shadow'
import { upperHidden } from './upper'
import { dt, playback, start } from '../../../../scripts/mitaka-lab/replay'
import {
  testInput,
  names,
  duration,
} from '../../../../scripts/mitaka-lab/inputs'
import {
  combineAppearance,
  type Appearance,
} from '../../../../scripts/mitaka-lab/appearance'
import { pairHair } from '../../../../scripts/mitaka-lab/features'
import { frameQueue, timing } from '../../../../scripts/mitaka-lab/timing'
import type { MotionFrame } from './types'

const params = new URLSearchParams(location.search)
pairHair(params)
function number(key: string, fallback: number) {
  const value = Number(params.get(key))
  return params.has(key) && Number.isFinite(value) ? value : fallback
}
type Setup<T> = { setup: () => Promise<T | undefined> | T | undefined }
async function options() {
  const modules = import.meta.glob<Setup<PlatformLight | HeroOptions>>(
    './*/index.ts',
  )
  const loaded: string[] = []
  async function load<T>(name: string) {
    const module = modules[`./${name}/index.ts`]
    if (!module || params.get(name) === 'old') return
    const result = await (await module()).setup()
    if (result === undefined) return
    loaded.push(name)
    return result as T
  }
  const light = await load<PlatformLight>('light')
  const motion =
    await load<Pick<HeroOptions, 'motion' | 'controller' | 'create'>>('motion')
  const cloth = await load<Appearance>('cloth')
  const hair = await load<Appearance>('hair')
  const skin = await load<Appearance>('skin')
  return {
    loaded,
    light,
    hero: { ...motion, ...combineAppearance(cloth, hair, skin) },
  }
}

export async function launch() {
  performance.setResourceTimingBufferSize(5000)
  const canvas = document.querySelector('canvas')!
  const status = document.querySelector('p')!
  const mode = params.get('mode') ?? 'live'
  const manual = mode === 'manual'
  const bench = mode === 'bench'
  const renderer = createGlStage(canvas, {
    antialias: false,
    reversedDepthBuffer: true,
    preserveDrawingBuffer: manual,
  })
  if (!renderer) throw Error('WebGL 2 を利用できません')
  const gl = renderer.getContext() as WebGL2RenderingContext
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const device = info
    ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    : ''
  const software = /SwiftShader|llvmpipe|software rasterizer/i.test(device)
  let bytes = 0
  configurePassengerTextures(
    renderer,
    () => {},
    (delta) => {
      bytes += delta
      if (!params.has('present'))
        status.textContent = `三鷹駅を読み込んでいます　${Math.round(bytes / 1e6)} MB`
    },
  )
  const settings = await options()
  const scene = new T.Scene()
  for (const foot of feet) foot.set(0, -100, 0)
  const ready = loadStationPassengers()
  const {
    material,
    updateBelts,
    ready: stationReady,
  } = station(scene, software ? undefined : renderer, undefined, settings.light)
  const camera = stationCamera()
  const full = params.get('shadow') === 'full'
  const render = lighting(
    renderer,
    scene,
    camera,
    material,
    software,
    settings.light,
    full ? undefined : shadowSaving(renderer, scene),
    full ? undefined : cafeHidden,
    // 決まった位置から撮るときは、主人公のいない場所にもカメラを置く。
    full || params.has('camera')
      ? undefined
      : upperHidden(scene, stationReady, () =>
          eyes.every((eye) => eye.platform),
        ),
  )
  const updateCamera = follow(camera)
  const updateTrains = traffic(scene, material.uniforms.bridgeMap)
  const origin = {
    x: number('x', start.x),
    y: number('y', start.y),
    z: number('z', start.z),
    heading: number('heading', start.heading),
    time: number('time', start.time),
  }
  let speed = number('speed', 1.4) === 1.7 ? 1.7 : 1.4
  let yaw = number('yaw', Math.PI / 2 - origin.heading),
    pitch = number('pitch', 0.12)
  const waiting: Obstacle[] = []
  const test = params.get('test') ?? 'platform'
  if (!names.includes(test)) throw Error('未知の操作です')
  const length = bench && params.has('smoke') ? 12 : duration(test)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const game = playback(
    origin,
    move,
    settings.hero.controller,
    waiting,
    () => reduced.matches,
  )
  const { p } = game
  const [library] = await Promise.all([ready, stationReady])
  const create = actors(
    library,
    material,
    software,
    settings.light,
    settings.hero.prepare,
    !full,
    full || software ? undefined : farBodies(),
  )
  const hero = createHero(create, scene, settings.hero, test)
  scene.add(hero.root)
  // 乗客が一人もいないと ready は完了しないので、最初の依頼で準備を始める。
  let people: ReturnType<typeof preparePeople> | undefined
  const enqueue: Enqueue = (entry) => {
    people ??= preparePeople(renderer, scene, () => {}, software)
    people.enqueue(entry)
  }
  // 1 コマ描く間に何回か更新しても、乗客の骨は描く直前に 1 回だけ書く。
  const later = full ? undefined : new Set<() => void>()
  const updateCrowd = params.has('solo')
    ? undefined
    : crowd(
        scene,
        waiting,
        camera,
        create,
        mode === 'live' ? enqueue : undefined,
        later,
      )
  const keys = new Set<string>()
  let automatic = mode !== 'live'
  let drag: PointerEvent | undefined
  window.addEventListener('keydown', (e) => {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      !/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)
    )
      return
    e.preventDefault()
    automatic = false
    keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => {
    keys.clear()
    drag = undefined
    if (!automatic) game.stop()
  })
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = e
  })
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.pointerId !== e.pointerId) return
    yaw += (e.clientX - drag.clientX) * 0.006
    pitch = clamp(pitch + (e.clientY - drag.clientY) * 0.004, -0.45, 0.8)
    drag = e
  })
  canvas.addEventListener('lostpointercapture', () => {
    drag = undefined
  })
  const pressed = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
  let tick = 0
  function target() {
    if (automatic) return testInput(test, tick, speed)
    const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown')
    const right = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')
    const pace =
      (pressed('ShiftLeft', 'ShiftRight') ? 4.6 : speed) /
      Math.max(1, Math.hypot(forward, right))
    return {
      x: (forward * Math.cos(yaw) - right * Math.sin(yaw)) * pace,
      z: (forward * Math.sin(yaw) + right * Math.cos(yaw)) * pace,
    }
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    camera.aspect = w / h
    camera.fov = number('fov', 55 + Math.max(0, 1 - camera.aspect) * 26)
    camera.updateProjectionMatrix()
    renderer!.setDrawingBufferSize(
      w,
      h,
      Math.min(
        pixelRatio(),
        Math.sqrt((software ? 125000 : 3200000) / (w * h)),
      ),
    )
  }
  resize()
  let resized = false
  onResize(canvas, () => {
    if (!manual) {
      resized = true
      return
    }
    gl.finish()
    resize()
    if (tick) paint()
  })
  const eyes = [0, 1].map(() => ({
    position: new T.Vector3(),
    rotation: new T.Quaternion(),
    platform: false,
  }))
  function updateFeet() {
    hero.feet.forEach((foot, i) => foot.getWorldPosition(feet[i]))
    // 足の水平位置は乗客の影を描く範囲にも使う。
    if (params.has('hide')) for (const foot of feet) foot.y -= 1.5
  }
  const fixed = params.get('camera')?.split(',').map(Number)
  function world(
    {
      time,
      heading,
      vx,
      vz,
    }: Pick<MotionFrame, 'time' | 'heading' | 'vx' | 'vz'>,
    delta: number,
  ) {
    updateBelts(time)
    let distance = updateCamera(p, yaw, pitch, delta, reduced.matches)
    if (fixed?.length === 6 && fixed.every(Number.isFinite)) {
      camera.position.set(fixed[0], fixed[1], fixed[2])
      camera.lookAt(fixed[3], fixed[4], fixed[5])
      distance = camera.position.distanceTo(hero.root.position)
    }
    if (params.has('relative') && fixed?.length === 6) {
      const c = Math.cos(heading),
        s = Math.sin(heading)
      const point = (i: number) =>
        new T.Vector3(
          p.x + fixed[i] * c + fixed[i + 2] * s,
          p.y + fixed[i + 1],
          p.z + fixed[i + 2] * c - fixed[i] * s,
        )
      camera.position.copy(point(0))
      camera.lookAt(point(3))
    }
    if (params.has('shot')) distance = 3
    const close =
      0.42 + 0.68 * (1 - T.MathUtils.smoothstep(pitch, -0.2, -0.035))
    hero.show(distance, clamp((distance - close) / (1.56 - close), 0, 1))
    if (params.has('hide')) hero.root.visible = false
    updateFeet()
    eyes.reverse()
    eyes[1].position.copy(camera.position)
    eyes[1].rotation.copy(camera.quaternion)
    eyes[1].platform = p.y === 0 && !p.ramp
    if (!tick) {
      eyes[0].position.copy(camera.position)
      eyes[0].rotation.copy(camera.quaternion)
      eyes[0].platform = eyes[1].platform
    }
    updateCrowd?.(delta, time, p, true, vx, vz)
  }
  let fraction = 1
  function view(t: number) {
    // 最初の更新までは主人公の補間用の骨が初期位置にある。
    if (!tick) return
    fraction = clamp(t, 0, 1)
    hero.view(fraction)
    camera.position.lerpVectors(eyes[0].position, eyes[1].position, fraction)
    camera.quaternion.slerpQuaternions(
      eyes[0].rotation,
      eyes[1].rotation,
      fraction,
    )
    camera.updateMatrixWorld()
    updateFeet()
  }
  const frames: MotionFrame[] = []
  function step(input = target()) {
    if (fraction !== 1) view(1)
    const f = game.step(input)
    tick = f.tick
    const pose = hero.advance(f)
    if (mode !== 'live' && tick <= length) frames.push(pose)
    world(f, dt)
    if (tick === length) automatic = false
  }
  const silhouette = new T.MeshBasicMaterial({ color: 0 })
  function paint() {
    for (const settle of later ?? []) settle()
    later?.clear()
    // 列車の更新はドアと発車案内も進めるため、表示する時刻で一度だけ呼ぶ。
    updateTrains(origin.time + (tick - 1 + fraction) * dt, p, true)
    if (!params.has('silhouette')) {
      return render(false, false, manual ? dt : undefined)
    }
    const hidden = scene.children.filter((c) => c !== hero.root && c.visible)
    for (const obj of hidden) obj.visible = false
    scene.overrideMaterial = silhouette
    const background = scene.background
    scene.background = new T.Color(0xffffff)
    renderer!.setRenderTarget(null)
    renderer!.render(scene, camera)
    scene.background = background
    scene.overrideMaterial = null
    for (const obj of hidden) obj.visible = true
  }
  hero.update(p.x, p.y, p.z, origin.heading, 0)
  const initial = { ...origin, vx: 0, vz: 0 }
  world(initial, 0)
  if (people) {
    await people.ready
    // 準備用の姿勢から、時刻を進めずにホーム上の位置へ戻す。
    world(initial, 0)
  }
  paint()
  status.remove()
  const stats = timing(gl)
  const queue = frameQueue(gl, params.get('wait') === '1')
  const done = Promise.withResolvers<void>()
  function report() {
    const resources = performance.getEntriesByType(
      'resource',
    ) as PerformanceResourceTiming[]
    return {
      origin,
      speed,
      device,
      width: canvas.width,
      height: canvas.height,
      loaded: settings.loaded,
      queue: queue.report(),
      decoderBytes: bytes,
      bytes: resources
        .filter((r) => /\.(glb|bin|gzip|ktx2|json|webp)$/i.test(r.name))
        .reduce((sum, r) => sum + r.encodedBodySize, 0),
      encodedBytes: resources.reduce((sum, r) => sum + r.encodedBodySize, 0),
      slip: hero.slip(),
      frames,
    }
  }
  const lab = {
    hero,
    camera,
    scene,
    view,
    report,
    setSpeed(value: number) {
      if (mode === 'live' && (value === 1.4 || value === 1.7)) speed = value
    },
    get tick() {
      return tick
    },
    get queue() {
      return queue.report()
    },
    settle(count = 120) {
      if (!manual) throw Error('mode=manual が必要です')
      for (let i = 0; i < count; i++) paint()
    },
    step(count = 1, input?: { x: number; z: number }) {
      if (!manual) throw Error('mode=manual が必要です')
      if (!Number.isInteger(count) || count < 1 || count > 600)
        throw Error('1〜600 コマを指定してください')
      for (let i = 0; i < count; i++) {
        step(input)
        paint()
      }
    },
    async finish() {
      await done.promise
      return { ...report(), ...(await stats.finish()) }
    },
  }
  Object.assign(window, { lab })
  if (params.has('present'))
    window.frameElement?.dispatchEvent(new Event('mitaka-ready'))
  if (!bench) done.resolve()
  if (manual) {
    return
  }
  let last = 0,
    remaining = 0
  let ending = false
  canvas.addEventListener('webglcontextlost', () => {
    queue.lost()
    last = 0
    resized = true
  })
  function loop(now: number) {
    if (gl.isContextLost()) {
      requestAnimationFrame(loop)
      return
    }
    if (ending) {
      if (queue.available(true)) done.resolve()
      else requestAnimationFrame(loop)
      return
    }
    if (last) remaining += Math.min(0.25, (now - last) / 1000)
    last = now
    while (remaining >= dt && (!bench || tick < length)) {
      step()
      remaining -= dt
    }
    // canvas の寸法を変えると前の絵が消えるので、最後のコマが終わるまで待つ。
    if (!queue.available(resized)) {
      if (bench) stats.skip()
      requestAnimationFrame(loop)
      return
    }
    if (resized) {
      resize()
      resized = false
    }
    const interpolate =
      tick > 0 && !reduced.matches && !(bench && tick === length)
    if (interpolate) view(remaining / dt)
    try {
      if (bench) stats.draw(paint)
      else paint()
    } finally {
      if (interpolate) view(1)
    }
    queue.submit()
    ending = bench && tick === length
    requestAnimationFrame(loop)
  }
  gl.finish()
  requestAnimationFrame(loop)
}
