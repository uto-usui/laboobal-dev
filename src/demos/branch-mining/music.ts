import felt from './assets/felt.mp3'
import glow from './assets/glow.mp3'

const tracks = { glow, felt }
type Track = keyof typeof tracks
const preload = 20
const resumeDelay = 3

export const createMusicSchedule = (
  now: () => number,
  random: () => number,
) => {
  let last: Track | undefined
  let repeats = 0

  return (played?: Track) => {
    if (played) {
      repeats = played === last ? repeats + 1 : 1
      last = played
    }
    let track: Track = random() < 0.5 ? 'glow' : 'felt'
    if (repeats === 2) track = last === 'glow' ? 'felt' : 'glow'
    const wait = last ? 180 : 90
    return { track, at: now() + wait * (1 + random()) }
  }
}

const load = async (ctx: AudioContext, track: Track, signal: AbortSignal) => {
  const response = await fetch(tracks[track], { signal })
  if (!response.ok) return
  return ctx.decodeAudioData(await response.arrayBuffer())
}

export const createMusic = (ctx: AudioContext) => {
  // 打つたびに曲の音量が下がらないように、効果音のコンプレッサーを通さない。
  const volume = ctx.createGain()
  volume.connect(ctx.destination)
  let mutedAt: number | undefined
  let mutedTime = 0
  const now = () => (mutedAt ?? ctx.currentTime) - mutedTime
  const next = createMusicSchedule(now, Math.random)
  let plan = next()
  let lead = preload
  if (import.meta.env.DEV) {
    const track = new URLSearchParams(location.search).get('music')
    if (track === 'glow' || track === 'felt') {
      plan = { track, at: now() + 3 }
      lead = 2
    }
  }

  let timer: number | undefined
  let request: AbortController | undefined
  let buffer: AudioBuffer | undefined
  let playing = false

  const schedule = () => {
    window.clearTimeout(timer)
    if (playing || mutedAt !== undefined || ctx.state !== 'running') return
    const remaining = plan.at - now()
    if (remaining <= lead && !request) {
      const controller = new AbortController()
      request = controller
      load(ctx, plan.track, controller.signal)
        .then((audio) => {
          if (request === controller) buffer = audio
        })
        .catch(() => {})
    }
    const delay = request ? remaining : remaining - lead
    if (delay > 0) {
      timer = window.setTimeout(schedule, Math.ceil(delay * 1000))
      return
    }
    lead = preload
    request?.abort()
    request = undefined
    if (!buffer) {
      plan = next()
      schedule()
      return
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    buffer = undefined
    source.connect(volume)
    playing = true
    source.onended = () => {
      source.onended = null
      source.disconnect()
      playing = false
      plan = next(plan.track)
      schedule()
    }
    source.start()
  }

  const resume = () => {
    if (!playing) plan.at = Math.max(plan.at, now() + resumeDelay)
    schedule()
  }
  ctx.addEventListener('statechange', resume)
  schedule()

  return (muted: boolean) => {
    volume.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04)
    if (muted && mutedAt === undefined) {
      mutedAt = ctx.currentTime
      schedule()
    } else if (!muted && mutedAt !== undefined) {
      mutedTime += ctx.currentTime - mutedAt
      mutedAt = undefined
      resume()
    }
  }
}
