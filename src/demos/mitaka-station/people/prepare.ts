import * as T from 'three'
import { showFallback } from '../../../shared/dom'
import { height } from '../layout'
import type { ActorFactory } from './actor'

type Actor = ReturnType<ActorFactory>
interface Entry {
  distance: number
  build: (fitting: (() => void)[]) => Actor
  accept: (actor: Actor) => void
}

// 体型の変形、遠景の索引作り、コンパイル、初回転送を一度の描画に集中させない。
export function preparePeople(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  redraw: () => void,
  software: boolean,
) {
  const queue: Entry[] = []
  const preview = new T.Scene()
  preview.fog = scene.fog
  for (const child of scene.children)
    if (child instanceof T.Light) preview.add(child.clone())
  const camera = new T.PerspectiveCamera(55, 1, 0.045, 10)
  camera.position.set(0, height + 0.9, 2.5)
  const target = new T.WebGLRenderTarget(4, 4, {
    type: renderer.extensions.has('EXT_color_buffer_float')
      ? T.HalfFloatType
      : T.UnsignedByteType,
  })
  const transferred = new WeakSet<T.Texture>()
  const nextFrame = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  let start = 0
  function pause() {
    if (performance.now() - start < 6) return
    return nextFrame().then(() => {
      start = performance.now()
    })
  }
  // await 中にも駅は描き続ける。転送用の描画先を次のフレームへ持ち越さない。
  function offscreen<TValue>(draw: () => TValue) {
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    try {
      return draw()
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  async function warm({ distance, build, accept }: Entry) {
    const fitting: (() => void)[] = []
    const actor = build(fitting)
    for (const fit of fitting) {
      fit()
      await pause()
    }
    actor.update(0, height, 0, 0, 0)
    await pause()
    if (actor.mergeParts) {
      actor.mergeParts()
      await pause()
    }
    actor.show(distance, 1)
    const maps = new Set<T.Texture>()
    actor.root.traverseVisible((obj) => {
      if (!(obj instanceof T.SkinnedMesh)) return
      for (const value of Object.values(obj.material)) {
        if (
          value instanceof T.Texture &&
          !value.isRenderTargetTexture &&
          !transferred.has(value)
        )
          maps.add(value)
      }
    })
    await pause()
    // 画面に出すときと同じライト、霧、描画先の形式でプログラムを用意する。
    const compile = () =>
      offscreen(() => renderer.compileAsync(actor.root, camera, preview))
    const pending = compile()
    for (const map of maps) {
      await pause()
      renderer.initTexture(map)
      transferred.add(map)
    }
    await pending
    await pause()
    if (!software) {
      preview.add(actor.root)
      try {
        offscreen(() => renderer.render(preview, camera))
        if (distance < 4.4) {
          // 目の前を人が横切る瞬間に、半透明用のプログラムを初めて作ると一拍止まる。
          await pause()
          actor.show(distance, 0.5)
          await compile()
          await pause()
          offscreen(() => renderer.render(preview, camera))
          actor.show(distance, 1)
        }
      } finally {
        preview.remove(actor.root)
      }
    }
    accept(actor)
    redraw()
  }
  let running = false
  let initial = true
  let complete: () => void
  const ready = new Promise<void>((resolve) => {
    complete = resolve
  })
  async function pump() {
    running = true
    await nextFrame()
    start = performance.now()
    while (queue.length) {
      queue.sort((a, b) => b.distance - a.distance)
      await warm(queue.pop()!)
      await pause()
      if (initial) {
        // 主人公を加えた次の駅の描画で、視野内の乗客が登録される。
        initial = false
        await nextFrame()
      }
    }
    running = false
    complete()
  }
  function enqueue(entry: Entry) {
    queue.push(entry)
    if (!running)
      void pump().catch(() => {
        queue.length = 0
        showFallback(
          '人物を描画できませんでした。ページを再読み込みしてください。',
        )
        complete()
      })
  }
  return { enqueue, ready }
}
export type Enqueue = ReturnType<typeof preparePeople>['enqueue']
