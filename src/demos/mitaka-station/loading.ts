export function loading(element: HTMLElement) {
  const total = Number(element.dataset.bytes)
  const label = element.querySelector('.loading-label')!
  const note = element.querySelector('.loading-note')!
  const percentage = element.querySelector('.loading-percent')!
  const amount = element.querySelector('.loading-amount')!
  const fill = element.querySelector<HTMLElement>('.loading-fill')!
  let bytes = 0
  let frame = 0
  function draw() {
    frame = 0
    const ratio = Math.min(1, bytes / total)
    const percent = ratio === 1 ? 100 : Math.min(99, Math.round(100 * ratio))
    percentage.textContent = `${percent}%`
    amount.textContent = `${Math.round(bytes / 1e6)} / ${Math.round(total / 1e6)} MB`
    fill.style.transform = `scaleX(${ratio})`
  }
  return {
    receive(delta: number) {
      bytes += delta
      if (bytes === total) {
        cancelAnimationFrame(frame)
        draw()
      } else if (!frame) frame = requestAnimationFrame(draw)
    },
    walk() {
      label.textContent = '店先の細部を読み込んでいます'
      note.textContent = '歩きながら待てます'
    },
    finish() {
      cancelAnimationFrame(frame)
      element.remove()
    },
  }
}
