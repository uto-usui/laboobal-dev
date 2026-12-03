import { loop } from '../../shared/dom'
import { isRunning, onRunningChange } from '../../shared/visibility'
import { createEngine, type SoundState } from './sound'

type Cue = {
  readonly soundCue: 'meteor' | 'birds' | undefined
  readonly soundCueStart: number
}

export function mountSound(
  ctx: AudioContext,
  button: HTMLButtonElement,
  sample: (state: SoundState) => Cue | undefined,
) {
  const state: SoundState = {
    phase: 0.54,
    tunnel: 0,
    bridge: 0,
    cloud: 0,
    rain: 0,
    speed: 15,
    scene: 0,
  }
  let engine: ReturnType<typeof createEngine> | undefined
  let stopLoop: (() => void) | undefined
  let pauseTimer = 0
  let nextUpdate = 0
  let lastCue = NaN

  const suspend = () => {
    void ctx.suspend().catch(() => {})
  }

  const sync = () => {
    if (button.ariaPressed === 'true' && isRunning()) {
      if (stopLoop) return
      clearTimeout(pauseTimer)
      if (!engine) {
        // 対応する Safari では、消音スイッチが入っていても音楽を鳴らす。
        const session = (
          navigator as Navigator & { audioSession?: { type: string } }
        ).audioSession
        if (session) {
          try {
            session.type = 'playback'
          } catch {
            // 埋め込み先で変更を許可されていなくても再生は試す。
          }
        }
        try {
          const music = createEngine(ctx, Math.floor(Math.random() * 1e9))
          music.output.connect(ctx.destination)
          engine = music
        } catch {
          button.ariaPressed = 'false'
          button.disabled = true
          void ctx.close().catch(() => {})
          return
        }
      }
      const music = engine
      const now = ctx.currentTime
      const cue = sample(state)
      // 再開時にすでに見えている出来事は、さかのぼって鳴らさない。
      lastCue = cue?.soundCue ? cue.soundCueStart : NaN
      music.update(state, now)
      music.start(now)
      nextUpdate = now
      const stop = loop(() => {
        const now = ctx.currentTime
        if (now < nextUpdate) return
        nextUpdate = now + 0.1
        const cue = sample(state)
        music.update(state, now)
        if (cue?.soundCue && cue.soundCueStart !== lastCue) {
          lastCue = cue.soundCueStart
          music.act(cue.soundCue, now)
        }
        music.schedule(now + 0.3, now)
      })
      stopLoop = stop
      void ctx.resume().catch(() => {
        if (stopLoop !== stop) return
        button.ariaPressed = 'false'
        sync()
      })
    } else if (stopLoop) {
      stopLoop()
      stopLoop = undefined
      engine?.stop(ctx.currentTime)
      pauseTimer = window.setTimeout(suspend, 1500)
    } else if (!engine) suspend()
  }

  button.onclick = () => {
    button.ariaPressed = String(button.ariaPressed !== 'true')
    sync()
  }
  onRunningChange((running) => {
    // 表示の通知中に loop を登録すると、同じ通知で二度 rAF が始まる。
    if (running) queueMicrotask(sync)
    else sync()
  })
  sync()
}
