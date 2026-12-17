import * as T from 'three'

// 同じ部材を同じ露出で 2 回描く。駅全体の照度格子と環境反射は両方に残し、
// 乳白板から直接届く光とその映り込みだけを引いたときの輝度差を比べる。
export function checkBounce({ renderer, camera }, root, shoot) {
  const width = 960,
    height = 540
  const pixels = new Uint16Array(width * height * 4)
  const target = new T.WebGLRenderTarget(width, height, {
    type: T.HalfFloatType,
  })
  const previous = renderer.getRenderTarget()
  const oldColor = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha()
  function luminance(group) {
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.render(group, camera)
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
    let light = 0,
      area = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue
      const decode = T.DataUtils.fromHalfFloat
      light +=
        0.2126 * decode(pixels[i]) +
        0.7152 * decode(pixels[i + 1]) +
        0.0722 * decode(pixels[i + 2])
      area++
    }
    return { mean: light / area, area }
  }
  const result = {}
  try {
    for (const [label, view, match] of [
      ['truss', '03', /^(Cross|Frame)-(Joint|Enamel)$/],
      ['leaves', '06', /^Hedera/],
      ['rail', '03', /^(Balustrade|Gallery)-(Steel|Aluminium|Satin)$/],
    ]) {
      renderer.setRenderTarget(previous)
      renderer.setClearColor(oldColor, alpha)
      shoot(view)
      const subset = new T.Group()
      root.traverse((source) => {
        if (!source.isMesh || !match.test(source.name)) return
        const mesh = source.clone()
        const { vertexShader, fragmentShader, uniforms } = source.material
        mesh.material = new T.ShaderMaterial({
          uniforms,
          vertexColors: true,
          vertexShader,
          fragmentShader: fragmentShader.replace(
            'void main(){',
            label === 'truss'
              ? 'void main(){ if(face.y>-.75)discard;'
              : 'void main(){',
          ),
        })
        subset.add(mesh)
      })
      const on = luminance(subset)
      for (const mesh of subset.children) {
        const material = mesh.material
        material.fragmentShader = material.fragmentShader.replace(
          /const vec3 rose=vec3\([^;]+;/,
          'const vec3 rose=vec3(0.);',
        )
        material.needsUpdate = true
      }
      const off = luminance(subset)
      for (const mesh of subset.children) mesh.material.dispose()
      if (!on.area || on.area !== off.area || on.mean <= off.mean)
        throw new Error(label)
      result[label] = {
        on: on.mean,
        off: off.mean,
        increase: 100 * (on.mean / off.mean - 1),
        pixels: on.area,
      }
    }
  } finally {
    renderer.setClearColor(oldColor, alpha)
    renderer.setRenderTarget(previous)
    target.dispose()
  }
  return result
}
