import * as T from 'three'

// 発光体そのものを外し、受け側だけに当たる光を同じ露出で測る。
export function bounced({ gl, group, camera, shoot }, view) {
  shoot(view)
  const previous = gl.getRenderTarget()
  const old = gl.getClearColor(new T.Color()),
    alpha = gl.getClearAlpha()
  const target = new T.WebGLRenderTarget(960, 540, { type: T.HalfFloatType })
  const pixels = new Uint16Array(960 * 540 * 4)
  const skip = []
  let energy
  group.traverseVisible((o) => {
    if (!o.isMesh) return
    const { lit, emission } = o.material.uniforms
    energy = lit
    if (
      emission.value.r + emission.value.g + emission.value.b > 0 ||
      o.material.transparent
    )
      skip.push(o)
  })
  function brightness(strength) {
    energy.value = strength
    gl.setClearColor(0, 0)
    gl.setRenderTarget(target)
    gl.render(group, camera)
    gl.readRenderTargetPixels(target, 0, 0, 960, 540, pixels)
    let sum = 0,
      count = 0
    const f = T.DataUtils.fromHalfFloat
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i + 3]) {
        sum +=
          0.2126 * f(pixels[i]) +
          0.7152 * f(pixels[i + 1]) +
          0.0722 * f(pixels[i + 2])
        count++
      }
    return [sum / count, count]
  }
  try {
    for (const o of skip) o.visible = false
    const [on, count] = brightness(1)
    const [off, check] = brightness(0)
    if (!count || count !== check || on <= off) throw Error('Lighting test')
    return { on, off, count, increase: 100 * (on / off - 1) }
  } finally {
    energy.value = 1
    for (const o of skip) o.visible = true
    gl.setClearColor(old, alpha)
    gl.setRenderTarget(previous)
    target.dispose()
  }
}
