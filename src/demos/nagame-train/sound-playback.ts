import { loop } from '../../shared/dom'
import { isRunning, onRunningChange } from '../../shared/visibility'
import { createEngine, type SoundState } from './sound'

type Cue = {
  readonly soundCue: 'meteor' | 'birds' | undefined
  readonly soundCueStart: number
}

export function mountSound(
  ctx: AudioContext,
  buttons: NodeListOf<HTMLButtonElement>,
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
  const [musicButton, effectsButton] = buttons
  const resetButtons = () => {
    for (const button of buttons) button.ariaPressed = 'false'
  }

  const suspend = () => {
    void ctx.suspend().catch(() => {})
  }

  const sync = (resumePlaying = false) => {
    const musicOn = musicButton.ariaPressed === 'true'
    const effectsOn = effectsButton.ariaPressed === 'true'
    const visible = isRunning()
    if ((musicOn || effectsOn) && visible) {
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
          engine = createEngine(ctx, Math.floor(Math.random() * 1e9))
          engine.output.connect(ctx.destination)
        } catch {
          resetButtons()
          for (const button of buttons) button.disabled = true
          engine = undefined
          void ctx.close().catch(() => {})
          return
        }
      }
      const sound = engine
      const now = ctx.currentTime
      sound.setMix(musicOn, effectsOn, now)
      if (stopLoop) {
        if (resumePlaying) void ctx.resume().catch(() => {})
        return
      }
      const cue = sample(state)
      // 再開時にすでに見えている出来事は、さかのぼって鳴らさない。
      lastCue = cue?.soundCue ? cue.soundCueStart : NaN
      sound.update(state, now)
      sound.start(now)
      nextUpdate = now
      const stop = loop(() => {
        const now = ctx.currentTime
        if (now < nextUpdate) return
        nextUpdate = now + 0.1
        const cue = sample(state)
        sound.update(state, now)
        if (cue?.soundCue && cue.soundCueStart !== lastCue) {
          lastCue = cue.soundCueStart
          sound.act(cue.soundCue, now)
        }
        sound.schedule(now + 0.3, now)
      })
      stopLoop = stop
      void ctx.resume().catch(() => {
        if (stopLoop !== stop) return
        resetButtons()
        sync()
      })
    } else {
      const now = ctx.currentTime
      engine?.setMix(musicOn, effectsOn, now)
      if (stopLoop) {
        stopLoop()
        stopLoop = undefined
        // 両方切ったときは、それぞれの音量がすでに下がり始めている。
        engine?.stop(now, !visible)
        pauseTimer = window.setTimeout(suspend, 1500)
      } else if (!engine) suspend()
    }
  }

  const toggle = (event: MouseEvent) => {
    const button = event.currentTarget as HTMLButtonElement
    const enabled = button.ariaPressed !== 'true'
    button.ariaPressed = String(enabled)
    sync(enabled)
  }
  for (const button of buttons) button.onclick = toggle
  onRunningChange((running) => {
    // 表示の通知中に loop を登録すると、同じ通知で二度 rAF が始まる。
    if (running) queueMicrotask(sync)
    else sync()
  })
  sync()
}
