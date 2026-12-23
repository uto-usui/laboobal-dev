// 画面の表示は canvas の外の DOM なので、canvas をそのまま書き出せば表示のない写真になる。
export function photo(
  stage: HTMLElement,
  canvas: HTMLCanvasElement,
  request: () => void,
) {
  const button = stage.querySelector<HTMLButtonElement>('.shot')!
  const notice = stage.querySelector<HTMLElement>('.saved')!
  let timer = 0
  button.addEventListener('click', request)
  // 描いた直後と同じタスクで呼ぶ。preserveDrawingBuffer なしでは、画面に出したあとの描画バッファは空になる。
  return () => {
    canvas.toBlob((blob) => {
      if (!blob) return
      const name = `mitaka-${stamp(new Date())}.png`
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      notice.lastElementChild!.textContent = name
      notice.hidden = false
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        notice.hidden = true
      }, 2000)
    }, 'image/png')
  }
}

const stamp = (d: Date) => {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`
}
