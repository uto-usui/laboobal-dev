import GUI from 'lil-gui'
import { MathUtils } from 'three'
import { loop, showFallback } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { onReducedMotion } from '../../shared/motion'
import { trackPointer } from '../../shared/pointer'
import {
  type Boulder,
  boulderStats,
  createBoulders,
  ROCK_STEP_SECONDS,
} from './boulders'
import {
  BASE_INFLOW,
  FAST_WATER_SECONDS,
  inflowAt,
  inflowPosition,
  INFLOW_RISE_PER_SECOND,
  largestRock,
  movableRockDiameter,
  QUIET_WATER_STEPS_PER_SECOND,
  FAST_WATER_STEPS_PER_SECOND,
} from './discharge'
import { createRiverSimulation } from './gpu'
import { boulderHistory } from './history'
import { rockButtonCenters } from './layout'
import { rockEdgeScale } from './rock-view'
import { createRiverScene } from './scene'
import { createTerrain } from './terrain'

const SAMPLE_EVERY_FRAMES = 3
const CLICK_TOLERANCE = 7
const NO_PATHS: Boulder[] = []

type RiverStats = Awaited<
  ReturnType<ReturnType<typeof createRiverSimulation>['measure']>
> & {
  stepsPerFrame: number
  frameMs: number
  simulationSeconds: number
  discharge: number
  movableDiameter: number
  boulders: ReturnType<typeof boulderStats>[]
  examples: ReturnType<typeof boulderStats>[]
  history: string | undefined
}

declare global {
  interface Window {
    __river?: RiverStats
  }
}

const start = () => {
  const root = document.querySelector<HTMLElement>('.river-boulder')!
  const canvas = root.querySelector<HTMLCanvasElement>('.river-stage')!
  const controls = root.querySelector<HTMLElement>('.river-controls')!
  const waterControl = root.querySelector<HTMLElement>('.river-water')!
  const sizeScale = root.querySelector<HTMLFieldSetElement>('.river-sizes')!
  const slider = root.querySelector<HTMLInputElement>('#river-discharge')!
  const value = root.querySelector<HTMLElement>('.river-value')!
  const movable = root.querySelector<HTMLElement>('.river-movable')!
  const resetButton =
    root.querySelector<HTMLButtonElement>('.river-reset-rocks')!
  const ticks = sizeScale.querySelectorAll<HTMLElement>('.river-tick')
  const sizes = root.querySelectorAll<HTMLButtonElement>('[data-diameter]')
  const hint = root.querySelector<HTMLElement>('.demo-hint')!
  const history = root.querySelector<HTMLElement>('.river-history')!
  let restore = () => {}
  const renderer = createGlStage(canvas, {
    antialias: true,
    onRestore: () => restore(),
  })
  if (!renderer) return
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    showFallback('この端末では水の計算に必要な WebGL の機能を使えません')
    renderer.dispose()
    return
  }

  renderer.autoClear = false
  const terrain = createTerrain()
  const boulders = createBoulders(terrain.height, rockEdgeScale)
  const simulation = createRiverSimulation(renderer, terrain)
  const scene = createRiverScene(renderer, simulation, terrain, boulders.rocks)
  const pointer = trackPointer(root, {
    units: 'unit',
    touch: 'ignore',
    leave: 'center',
  })
  const settings = { speed: 1, view: 0, allPaths: false }

  let ready = false
  let reduced = false
  let discharge = BASE_INFLOW
  let flowDischarge = BASE_INFLOW
  let diameter = 4
  let cameraX = 0
  let cameraY = 0
  let waterSteps = 0
  let fastWaterSeconds = 0
  let rockSteps = 0
  let rockTime = 0
  let sampleFrames = 0
  let measuring = false
  let revision = 0
  let lastMeasure = -Infinity
  let stopLoop: (() => void) | undefined
  let actionSeconds = 0
  let selected: Boulder | undefined
  let selectionSeconds = 0
  let hover: { x: number; y: number } | undefined

  const stats: RiverStats = {
    waterVolumeM3: 0,
    maxDepthM: 0,
    maxSpeedMps: 0,
    hasNonFinite: false,
    stepsPerFrame: 0,
    frameMs: 0,
    movableDiameter: 0,
    get discharge() {
      return discharge
    },
    get simulationSeconds() {
      return rockTime
    },
    get boulders() {
      return boulders.rocks.map(boulderStats)
    },
    get examples() {
      return boulders.examples.map(boulderStats)
    },
    get history() {
      return selected && boulderHistory(selected)
    },
  }
  window.__river = stats

  const setText = (element: HTMLElement, text: string) => {
    if (element.textContent !== text) element.textContent = text
  }
  const setDischarge = (next: number, fromSlider = false) => {
    if (next !== discharge) fastWaterSeconds = FAST_WATER_SECONDS
    discharge = next
    if (!fromSlider) slider.value = String(inflowPosition(next))
    waterControl.style.setProperty('--thumb', `${100 * inflowPosition(next)}%`)
    const rounded = Math.round(next)
    setText(value, `毎秒 ${rounded} m³`)
    if (
      slider.getAttribute('aria-valuetext') !== `毎秒 ${rounded} 立方メートル`
    )
      slider.setAttribute('aria-valuetext', `毎秒 ${rounded} 立方メートル`)
  }
  const updateMovable = () => {
    const estimate = movableRockDiameter(flowDischarge)
    stats.movableDiameter = estimate
    setText(
      movable,
      flowDischarge > largestRock.discharge
        ? `いま動ける岩: 直径 ${largestRock.diameter} m 以上`
        : estimate > 0
          ? `いま動ける岩: 直径 ${(Math.floor(estimate * 10) / 10).toFixed(1)} m まで`
          : 'いま動ける岩: なし',
    )
  }
  const select = (rock?: Boulder) => {
    selected = rock
    selectionSeconds = rock ? 5 : 0
    history.hidden = !rock
    setText(history, rock ? boulderHistory(rock) : '')
  }
  const chooseDiameter = (next: number) => {
    diameter = next
    for (const button of sizes)
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.diameter) === next),
      )
  }

  const updateMovingTicks = () => {
    const moving = new Set<number>()
    for (const rock of boulders.rocks) {
      if (rock.vx !== 0 || rock.vz !== 0) moving.add(rock.radius * 2)
    }
    sizes.forEach((button, index) => {
      const active = moving.has(Number(button.dataset.diameter))
      button.toggleAttribute('data-moving', active)
      ticks[index].toggleAttribute('data-moving', active)
    })
  }

  const draw = () => {
    if (!ready || renderer.getContext().isContextLost()) return
    if (selected) {
      if (boulders.rocks[selected.id] !== selected || settings.view !== 0)
        select()
      else setText(history, boulderHistory(selected))
    }
    scene.drawPaths(
      settings.view === 0 && settings.allPaths ? boulders.rocks : NO_PATHS,
    )
    const hovered = scene.draw(settings.view, cameraX, cameraY, hover)
    canvas.style.cursor = hovered ? 'pointer' : ''
  }

  const measure = (stepsPerFrame: number, frameMs: number) => {
    if (measuring || renderer.getContext().isContextLost()) return
    measuring = true
    lastMeasure = performance.now()
    const requestedRevision = revision
    void simulation
      .measure()
      .then((water) => {
        if (requestedRevision === revision)
          Object.assign(stats, water, { stepsPerFrame, frameMs })
      })
      .catch(() => {
        // WebGL の復帰後に読み直す。
      })
      .finally(() => {
        measuring = false
      })
  }

  const updateFrame = (dt: number) => {
    if (!ready || renderer.getContext().isContextLost()) return
    const time = dt * settings.speed
    // つまみを大きく動かしても、流入量は順に増える。
    const nextFlow = Math.min(
      discharge,
      flowDischarge + INFLOW_RISE_PER_SECOND * time,
    )
    if (nextFlow !== flowDischarge) {
      flowDischarge = nextFlow
      updateMovable()
    }
    rockSteps = Math.min(6, rockSteps + time / ROCK_STEP_SECONDS)
    const count = Math.floor(rockSteps)
    rockSteps -= count
    const waterRate =
      fastWaterSeconds > 0
        ? FAST_WATER_STEPS_PER_SECOND
        : QUIET_WATER_STEPS_PER_SECOND
    fastWaterSeconds -= dt
    waterSteps = Math.min(24, waterSteps + time * waterRate)
    const steps = Math.floor(waterSteps)
    waterSteps -= steps
    if (steps > 0) simulation.advance(steps, flowDischarge)
    const flow = simulation.flow
    for (let i = 0; i < count; i++) {
      boulders.step(ROCK_STEP_SECONDS, flow, flowDischarge)
      rockTime += ROCK_STEP_SECONDS
    }
    if (++sampleFrames >= SAMPLE_EVERY_FRAMES) {
      simulation.sample()
      sampleFrames = 0
    }
    updateMovingTicks()
    const follow = pointer.inside ? 4.5 : 2.4
    cameraX = reduced ? 0 : MathUtils.damp(cameraX, pointer.x, follow, dt)
    cameraY = reduced ? 0 : MathUtils.damp(cameraY, pointer.y, follow, dt)
    if (selected && !reduced && (selectionSeconds -= dt) <= 0) select()
    if (time > 0) scene.advanceSurface(time)
    draw()
    if (performance.now() - lastMeasure >= 1000) measure(steps, dt * 1000)
    if (reduced && (actionSeconds -= dt) <= 0) {
      const moving = boulders.rocks.some(
        (rock) => rock.vx !== 0 || rock.vz !== 0,
      )
      if (moving) actionSeconds = 0.5
      else queueMicrotask(syncLoop)
    }
  }

  const syncLoop = () => {
    if (!reduced || actionSeconds > 0) {
      delete root.dataset.still
      stopLoop ??= loop(updateFrame)
    } else {
      stopLoop?.()
      stopLoop = undefined
      root.dataset.still = 'true'
      draw()
    }
  }
  const runAction = () => {
    if (reduced) actionSeconds = 12
    syncLoop()
  }
  const gui = new GUI({ container: controls, title: '設定' })
  gui.add(settings, 'speed', 0.25, 2, 0.05).name('時間の速さ')
  gui
    .add(settings, 'view', {
      ふつう: 0,
      高さ: 1,
      水深: 2,
      流速: 3,
      土砂の厚さ: 4,
    })
    .name('表示')
    .onChange(() => draw())
  gui
    .add(settings, 'allPaths')
    .name('全部の岩の道')
    .onChange(() => draw())
  gui.add({ reset: () => restore() }, 'reset').name('最初に戻す')
  gui.close()

  const resetRocks = () => {
    revision++ // 並べ直す前に押した場所への岩の追加を取り消す。
    boulders.reset()
    updateMovingTicks()
    select()
  }
  restore = () => {
    actionSeconds = 0
    simulation.reset()
    simulation.sample(true)
    resetRocks()
    scene.reset()
    rockTime = waterSteps = rockSteps = 0
    lastMeasure = -Infinity
    flowDischarge = BASE_INFLOW
    setDischarge(BASE_INFLOW)
    updateMovable()
    fastWaterSeconds = 0
    chooseDiameter(4)
    syncLoop()
    draw()
  }

  resetButton.addEventListener('click', () => {
    resetRocks()
    draw()
    runAction()
  })
  slider.addEventListener('input', () => {
    setDischarge(inflowAt(slider.valueAsNumber), true)
    runAction()
  })
  for (const button of sizes) {
    button.addEventListener('click', () =>
      chooseDiameter(Number(button.dataset.diameter)),
    )
  }
  const pointerPosition = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: 1 - ((event.clientY - rect.top) / rect.height) * 2,
    }
  }
  let tap: { id: number; x: number; y: number } | undefined
  canvas.addEventListener('pointerdown', (event) => {
    if (event.isPrimary && event.button === 0)
      tap = { id: event.pointerId, x: event.clientX, y: event.clientY }
  })
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'touch') hover = pointerPosition(event)
    if (
      tap?.id === event.pointerId &&
      Math.hypot(tap.x - event.clientX, tap.y - event.clientY) > CLICK_TOLERANCE
    )
      tap = undefined
  })
  const cancelTap = () => {
    tap = hover = undefined
    canvas.style.cursor = ''
  }
  canvas.addEventListener('pointercancel', cancelTap)
  canvas.addEventListener('pointerleave', cancelTap)
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerId !== tap?.id) return
    const moved = Math.hypot(tap.x - event.clientX, tap.y - event.clientY)
    tap = undefined
    if (
      moved > CLICK_TOLERANCE ||
      !ready ||
      renderer.getContext().isContextLost()
    )
      return
    const { x, y } = pointerPosition(event)
    const ray = scene.rayAt(x, y)
    const rock = scene.pickRock(ray)
    select(rock)
    if (rock) return
    const clickedDiameter = diameter
    const includeWater = settings.view === 0
    const requestedRevision = revision
    void simulation
      .readField()
      .then((field) => {
        if (
          !field ||
          requestedRevision !== revision ||
          renderer.getContext().isContextLost()
        )
          return
        const point = scene.pickTerrain(ray, field, includeWater)
        if (!point) return
        boulders.place(point.x, point.z, clickedDiameter, rockTime)
        draw()
        runAction()
      })
      .catch(() => {
        // WebGL の復帰後に次の入力を受け付ける。
      })
  })

  const resize = new ResizeObserver(() => {
    const { left, top, width, height } = root.getBoundingClientRect()
    if (width <= 0 || height <= 0) return
    const panel = waterControl.getBoundingClientRect()
    if (panel.height > 0) {
      const centers = rockButtonCenters(sizeScale.getBoundingClientRect().width)
      sizes.forEach((button, index) => {
        button.style.setProperty('--position', `${centers[index]}px`)
      })
    }
    scene.resize(
      width,
      height,
      panel.height > 0 ? panel.right - left : 0,
      panel.top - top,
    )
    ready = true
    draw()
  })
  resize.observe(root)
  resize.observe(waterControl)
  onReducedMotion((matches) => {
    reduced = matches
    if (reduced) {
      cameraX = cameraY = 0
    } else {
      actionSeconds = 0
    }
    syncLoop()
  })
  restore()
  hint.hidden = waterControl.hidden = false
}

start()
