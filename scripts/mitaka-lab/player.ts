import type { Clip } from './scenes'

export function player(
  controls: HTMLElement,
  frames: HTMLElement[],
  scene: Clip,
) {
  const seek = controls.querySelector('input')!
  const play = controls.querySelector<HTMLButtonElement>('#play')!
  const slow = controls.querySelector<HTMLButtonElement>('#slow')!
  const silhouette = controls.querySelector<HTMLButtonElement>('#silhouette')!
  const videos = frames.map((frame, i) => {
    const video = document.createElement('video')
    video.muted = video.playsInline = true
    video.setAttribute('aria-label', scene.pictures[i].label)
    video.preload = 'auto'
    frame.append(video)
    return video
  })
  let raf = 0
  let time = 0
  let end = 0
  let playing = false
  let generation = 0
  slow.setAttribute('aria-pressed', 'false')
  silhouette.hidden = !scene.pictures.every((p) => p.silhouette)
  silhouette.setAttribute('aria-pressed', 'false')
  seek.value = '0'
  function toggle(button: HTMLButtonElement) {
    const active = button.getAttribute('aria-pressed') !== 'true'
    button.setAttribute('aria-pressed', String(active))
    return active
  }
  function pause() {
    cancelAnimationFrame(raf)
    playing = false
    for (const v of videos) v.pause()
    play.textContent = '再生'
  }
  function position(t: number) {
    time = t
    seek.value = String(t / end)
    for (const v of videos) if (v.currentTime !== t) v.currentTime = t
  }
  function sync() {
    const [first, ...rest] = videos
    if (!playing) return
    time = first.currentTime
    if (time >= end) {
      pause()
      position(end)
      return
    }
    for (const v of rest)
      if (!v.seeking && Math.abs(v.currentTime - time) > 1 / 30)
        v.currentTime = time
    seek.value = String(time / end)
    raf = requestAnimationFrame(sync)
  }
  async function resume() {
    if (time >= end) position(0)
    play.textContent = '一時停止'
    playing = true
    const id = generation
    try {
      await Promise.all(videos.map((v) => v.play()))
      if (id === generation && playing) sync()
    } catch {
      if (id === generation) pause()
    }
  }
  function sources(outline: boolean) {
    generation++
    const wasPlaying = playing
    pause()
    play.disabled = seek.disabled = silhouette.disabled = true
    let ready = 0
    for (const [i, v] of videos.entries()) {
      v.onended = () => {
        if (!playing) return
        pause()
        position(end)
      }
      v.onerror = () => {
        play.textContent = '動画を読み込めませんでした'
      }
      v.onloadeddata = () => {
        if (++ready !== videos.length) return
        end = Math.min(...videos.map((v) => v.duration))
        if (
          !Number.isFinite(end) ||
          end <= 0 ||
          videos.some((v) => v.duration > 10.001)
        ) {
          play.textContent = '動画の長さを確認してください'
          return
        }
        position(Math.min(time, end))
        play.disabled = seek.disabled = silhouette.disabled = false
        if (wasPlaying) void resume()
      }
      const part = scene.pictures[i]
      v.src = outline ? part.silhouette! : part.src
    }
  }
  play.onclick = () => {
    if (playing) {
      pause()
      position(time)
    } else void resume()
  }
  seek.oninput = () => {
    pause()
    position(seek.valueAsNumber * end)
  }
  slow.onclick = () => {
    const rate = toggle(slow) ? 0.25 : 1
    for (const v of videos) v.defaultPlaybackRate = v.playbackRate = rate
  }
  silhouette.onclick = () => sources(toggle(silhouette))
  sources(false)
  return () => {
    generation++
    pause()
    for (const v of videos) {
      v.onloadeddata = v.onended = v.onerror = null
      v.removeAttribute('src')
      v.load()
    }
    play.onclick = slow.onclick = silhouette.onclick = seek.oninput = null
  }
}
