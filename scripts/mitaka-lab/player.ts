import type { Clip } from './scenes'

export function player(
  controls: HTMLElement,
  frames: HTMLElement[],
  scene: Clip,
) {
  const seek = controls.querySelector('input')!
  const clock = controls.querySelector<HTMLElement>('#time')!
  const play = controls.querySelector<HTMLButtonElement>('#play')!
  const detail = controls.querySelector<HTMLButtonElement>('#detail')!
  const feet = scene.id === 'half'
  detail.hidden = !feet && scene.id !== 'face'
  detail.textContent = feet ? '足元をスローで見る' : '顔を拡大'
  detail.setAttribute('aria-pressed', 'false')
  const slow = controls.querySelector<HTMLButtonElement>('#slow')!
  const silhouette = controls.querySelector<HTMLButtonElement>('#silhouette')!
  const videos = frames.map((frame, i) => {
    const video = document.createElement('video')
    video.muted = video.playsInline = true
    video.setAttribute('aria-label', scene.pictures[i].label)
    video.preload = 'auto'
    const viewport = document.createElement('div')
    viewport.className = 'video-frame'
    viewport.append(video)
    frame.append(viewport)
    return video
  })
  let raf = 0
  let time = 0
  let start = 0
  let end = 0
  let duration = 0
  let playing = false
  let generation = 0
  slow.setAttribute('aria-pressed', 'false')
  silhouette.hidden = !scene.pictures.every((p) => p.silhouette)
  silhouette.setAttribute('aria-pressed', 'false')
  seek.value = '0'
  clock.textContent = ''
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
  function progress(t: number) {
    time = t
    seek.value = String((t - start) / (end - start))
    const label = `${t.toFixed(1)} 秒`
    if (clock.textContent !== label) {
      clock.textContent = label
      seek.setAttribute('aria-valuetext', label)
    }
  }
  function position(t: number) {
    progress(t)
    for (const v of videos) if (v.currentTime !== t) v.currentTime = t
  }
  function sync() {
    const [first, ...rest] = videos
    if (!playing) return
    if (first.currentTime >= end) {
      pause()
      position(end)
      return
    }
    progress(first.currentTime)
    for (const v of rest)
      if (!v.seeking && Math.abs(v.currentTime - time) > 1 / 30)
        v.currentTime = time
    raf = requestAnimationFrame(sync)
  }
  async function resume() {
    if (time >= end) position(start)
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
    play.disabled = seek.disabled = detail.disabled = silhouette.disabled = true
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
        duration = end = Math.min(...videos.map((v) => v.duration))
        if (
          !Number.isFinite(end) ||
          end <= 0 ||
          videos.some((v) => v.duration > 10.001)
        ) {
          play.textContent = '動画の長さを確認してください'
          return
        }
        position(Math.min(time, end))
        play.disabled =
          seek.disabled =
          detail.disabled =
          silhouette.disabled =
            false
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
    position(start + seek.valueAsNumber * (end - start))
  }
  function rateFor(slowly: boolean) {
    const rate = slowly ? 0.25 : 1
    for (const v of videos) v.defaultPlaybackRate = v.playbackRate = rate
  }
  slow.onclick = () => rateFor(toggle(slow))
  detail.onclick = () => {
    const active = toggle(detail)
    for (const v of videos) v.className = active ? (feet ? 'feet' : 'face') : ''
    if (!feet) return
    pause()
    start = active ? 1.25 : 0
    end = active ? 2.15 : duration
    slow.hidden = active
    rateFor(active || slow.getAttribute('aria-pressed') === 'true')
    detail.textContent = active ? '全体に戻す' : '足元をスローで見る'
    position(start)
    if (active) void resume()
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
    slow.hidden = false
    play.onclick =
      slow.onclick =
      detail.onclick =
      silhouette.onclick =
      seek.oninput =
        null
  }
}
