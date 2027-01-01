import { configurePassengerTextures } from './people/decoder'
import * as T from 'three'
import { loop, onResize, pixelRatio, showFallback } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { controller } from './control'
import { clamp } from '../../shared/math'
import { autoplayLoop, onReducedMotion } from '../../shared/motion'
import { touchGate } from '../../shared/touch'
import { onRunningChange } from '../../shared/visibility'
import { crowd } from './crowd'
import { traffic } from './traffic'
import { hud } from './hud'
import { follow } from './camera'
import { board, carry, type Ride } from './rider'
import { height, ramps } from './layout'
import { move, type Walker, type Obstacle } from './movement'
import { preparePeople } from './people/prepare'
import { actors, type ActorFactory } from './people/actor'
import { loadStationPassengers as loadPassenger } from './people/station-passengers'
import { stationCamera } from './depth'
import { feet, lighting } from './render'
import { loading } from './loading'
import { photo } from './photo'
import { station } from './station'

const stage = document.querySelector<HTMLElement>('.mitaka')!
const canvas = stage.querySelector('canvas')!
let dirty = true
const gl = createGlStage(canvas, {
  antialias: false,
  reversedDepthBuffer: true,
  onRestore: () => {
    dirty = true
  },
})
const panel = stage.querySelector<HTMLElement>('.loading')!
if (gl) {
  const progress = loading(panel)
  configurePassengerTextures(
    gl,
    () => {
      dirty = true
    },
    progress.receive,
  )
  const ready = loadPassenger().catch(() => {
    showFallback(
      '人物のデータを読み込めませんでした。ページを再読み込みしてください。',
    )
    return null
  })
  start(gl, ready, progress.walk).finally(progress.finish)
} else panel.remove()

async function start(
  renderer: T.WebGLRenderer,
  ready: Promise<Awaited<ReturnType<typeof loadPassenger>> | null>,
  walk: () => void,
) {
  // 売り場や乗客を読んでいる間も、記事側の縦スクロールとタップを区別する。
  const releaseTouch = touchGate(stage)
  const scene = new T.Scene()
  // ソフトウェア描画では反射用の2回目の描画が操作を数秒止めてしまう。
  const context = renderer.getContext()
  const info = context.getExtension('WEBGL_debug_renderer_info')
  const software =
    !!info &&
    /SwiftShader|llvmpipe|software rasterizer/i.test(
      context.getParameter(info.UNMASKED_RENDERER_WEBGL),
    )
  const maxPixels = software ? 125000 : 3200000
  const queue = !software && 'fenceSync' in context ? context : undefined
  let pending: WebGLSync | null = null
  canvas.addEventListener('webglcontextlost', () => {
    pending = null
  })
  let presented = false
  let nextDraw = 0
  const playable = Promise.withResolvers<{ visible: Promise<void> } | null>()
  let changed = false
  const {
    updateBelts,
    below,
    material,
    ready: stationReady,
  } = station(scene, software ? undefined : renderer, {
    start: playable.promise,
    changed() {
      changed = true
      dirty = true
    },
  })
  const camera = stationCamera()
  const render = lighting(renderer, scene, camera, material, software)
  const updateCamera = follow(camera)
  const updateTrains = traffic(scene, material.uniforms.bridgeMap)
  const p: Walker = { x: -23, y: height, z: -5 }
  let yaw = 0.065,
    pitch = 0.12
  let resized: { width: number; height: number } | undefined
  onResize(stage, ({ width, height }) => {
    if (!width || !height) return
    camera.aspect = width / height
    camera.fov = 55 + Math.max(0, 1 - camera.aspect) * 26
    camera.updateProjectionMatrix()
    resized = { width, height }
    dirty = true
  })
  let player: ReturnType<ActorFactory> | undefined
  let time = 0
  autoplayLoop((dt) => {
    if (!player) return
    time += dt
    updateBelts(time)
  })
  const waiting: Obstacle[] = []
  let updateCrowd: ReturnType<typeof crowd> | undefined
  let riding: Ride | undefined
  const drive = controller(Math.PI / 2 - yaw)
  for (const foot of feet) foot.set(0, -100, 0)
  const updateHud = hud(stage, () => {
    dirty = true
  })
  let shoot = false
  const capture = photo(stage, canvas, () => {
    shoot = true
    dirty = true
  })
  let reduced = false
  const keys = new Set<string>()
  let drag: PointerEvent | undefined
  const reset = () => {
    keys.clear()
    drag = undefined
    drive.stop()
    dirty = true
  }
  window.addEventListener('blur', reset)
  document.querySelector('.info-toggle')?.addEventListener('click', reset)
  if (window.self !== window.top)
    stage.querySelector('.demo-hint')!.prepend('クリックして操作　')
  onRunningChange(reset)
  window.addEventListener('keydown', (e) => {
    if (
      e.code === 'KeyP' &&
      !e.repeat &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      document.hasFocus() &&
      !document.querySelector('.info-panel:not([hidden])')
    ) {
      shoot = true
      dirty = true
      return
    }
    if (
      !player ||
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
  if (software && window.self !== window.top) {
    // 記事の慣性スクロール中に重い描画を始めると、親ページのスクロールまで止まる。
    // 別ドメインの親でも、デモが画面に入っている割合の変化は検知できる。
    const scrolling = () => {
      nextDraw = performance.now() + 260
    }
    stage.addEventListener('pointercancel', scrolling)
    let previous: number | undefined
    new IntersectionObserver(
      ([entry]) => {
        if (previous !== undefined && previous !== entry.intersectionRatio)
          scrolling()
        previous = entry.intersectionRatio
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    ).observe(stage)
  }
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag || e.target !== canvas) return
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
  const pressed = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
  loop((dt) => {
    if (!player && !dirty) return
    const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown')
    const right = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')
    if (reduced && !dirty && !forward && !right && !drive.x && !drive.z) return
    const speed =
      (pressed('ShiftLeft', 'ShiftRight') ? 4.6 : 1.7) /
      Math.max(1, Math.hypot(forward, right))
    const dx = (forward * Math.cos(yaw) - right * Math.sin(yaw)) * speed
    const dz = (forward * Math.sin(yaw) + right * Math.cos(yaw)) * speed
    const { x, z } = p
    let travel = 0
    if (reduced) riding = undefined
    if (!reduced && p.ramp?.belt) {
      const ride = (riding ??= board(p.ramp, time, p))
      const { done, walking } = carry(p, ride, time)
      drive.face(-ride.r.sign, 0, dt, false)
      if (walking) travel = Math.abs(p.x - x)
      if (done) riding = undefined
    } else {
      drive.steer(dx, dz, dt, reduced)
      if (Math.hypot(drive.x, drive.z) > 0.001)
        move(p, drive.x * dt, drive.z * dt, waiting)
      travel = Math.hypot(p.x - x, p.z - z)
      if (travel > 0.0001) drive.face(p.x - x, p.z - z, dt, reduced)
      if (!reduced && p.ramp?.belt) {
        drive.stop()
        riding = board(p.ramp, time, p)
      }
    }
    const distance = updateCamera(p, yaw, pitch, dt, reduced)
    const footing = p.ramp
    if (player) {
      player.update(p.x, p.y, p.z, drive.heading, dt, footing, travel)
      // 階段の壁際で案内を見上げると、カメラが背中に寄って文字と重なる。
      const close =
        0.42 + 0.68 * (1 - T.MathUtils.smoothstep(pitch, -0.2, -0.035))
      player.show(distance, clamp((distance - close) / (1.56 - close), 0, 1))
      player.feet.forEach((foot, i) => foot.getWorldPosition(feet[i]))
    }
    // 3階で開口から離れたとき、足元のホームや車両は床に隠れている。
    const lower =
      !software ||
      p.y < height ||
      ramps.some(
        (r) =>
          Math.abs(r.z - p.z) < 4 && Math.abs(r.top + r.sign * 6 - p.x) < 10,
      )
    below.visible = lower
    const { passing, chime, door } = updateTrains(time, p, lower)
    updateCrowd?.(
      reduced ? 0 : dt,
      time,
      p,
      lower,
      dt ? (p.x - x) / dt : 0,
      dt ? (p.z - z) / dt : 0,
    )
    updateHud(
      p,
      -camera.rotation.y - Math.PI / 2,
      time,
      reduced,
      dt,
      passing,
      chime,
      door,
    )
    // ソフトウェア描画では前のコマを表示した直後に、入力とスクロールを扱う時間を確保する。
    if (software) {
      const now = performance.now()
      if (presented) {
        nextDraw = Math.max(nextDraw, now + 85)
        presented = false
      }
      if (now < nextDraw) {
        dirty = true
        return
      }
      presented = true
    }
    // 描画中のフレームを重ねて送ると、売り場を読み込んだ直後に WebGL が切れることがある。
    if (queue && pending) {
      if (queue.clientWaitSync(pending, 0, 0) === queue.TIMEOUT_EXPIRED) {
        dirty = true
        return
      }
      queue.deleteSync(pending)
      pending = null
    }
    // canvas の寸法を変えると絵も消える。次の画面を描ける時点まで前の絵を残す。
    if (resized) {
      const { width, height } = resized
      renderer.setDrawingBufferSize(
        width,
        height,
        Math.min(pixelRatio(), Math.sqrt(maxPixels / (width * height))),
      )
      resized = undefined
    }
    render(reduced, changed)
    changed = false
    if (shoot) {
      capture()
      shoot = false
    }
    if (queue && !queue.isContextLost()) {
      pending = queue.fenceSync(queue.SYNC_GPU_COMMANDS_COMPLETE, 0)
      queue.flush()
    }
    dirty = false
  })

  const library = await ready
  if (!library) {
    releaseTouch()
    playable.resolve(null)
    return
  }
  const create = actors(library, material, software)
  let initial = true
  const { enqueue, ready: visible } = preparePeople(
    renderer,
    scene,
    () => {
      // 静止画では、駅と主人公を出した後は視野内の乗客がそろった時点で更新する。
      if (!initial || !reduced) dirty = true
    },
    software,
  )
  enqueue({
    distance: 3,
    build: () => create(),
    accept(person) {
      player = person
      stage.toggleAttribute('data-playable', true)
      walk()
      playable.resolve({ visible })
      dirty = true
      scene.add(player.root)
      updateCrowd = crowd(scene, waiting, camera, create, enqueue)
    },
  })
  await visible
  initial = false
  dirty = true
  if (!player) playable.resolve(null)
  await stationReady
}
