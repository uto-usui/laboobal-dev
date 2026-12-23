import * as T from 'three'

// KTX2 の元画像ではなく、この GPU が実際に読むレベル 0 を等倍で取り出す。
export function measureTextures(renderer, root, onSurface = null) {
  const scene = new T.Scene(),
    camera = new T.Camera()
  const geometry = new T.PlaneGeometry(2, 2)
  const material = new T.ShaderMaterial({
    uniforms: {
      channel: { value: null },
      tint: { value: new T.Color() },
      srgb: { value: false },
    },
    vertexShader: 'void main(){gl_Position=vec4(position,1.);}',
    fragmentShader: `
      uniform bool srgb;
      uniform vec3 tint;
      uniform sampler2D channel;
      void main(){
        vec3 t=texelFetch(channel,ivec2(gl_FragCoord.xy),0).rgb*tint;
        if(srgb)t=sRGBTransferOETF(vec4(t,1.)).rgb;
        gl_FragColor=vec4(t,1.);
      }
    `,
    depthTest: false,
    depthWrite: false,
  })
  scene.add(new T.Mesh(geometry, material))
  const target = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const cache = new Map()
  const grab = (texture, tint, keep = false) => {
    const key = [texture.uuid, tint?.getHex(), keep].join('/')
    if (cache.has(key)) return cache.get(key)
    const { width, height } = texture.image
    const length = width * height
    target.setSize(width, height)
    material.uniforms.channel.value = texture
    material.uniforms.tint.value.set(tint ?? 0xffffff)
    material.uniforms.srgb.value = Boolean(tint)
    const buffer = new Uint8Array(length * 4)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.readRenderTargetPixels(target, 0, 0, width, height, buffer)
    let low = 255,
      high = 0,
      sum = 0,
      square = 0
    for (let i = 0; i < buffer.length; i += 4) {
      const green = buffer[i + 1]
      const roughness = T.MathUtils.clamp(green / 255, 0.116, 0.94)
      low = Math.min(low, buffer[i], green, buffer[i + 2])
      high = Math.max(high, buffer[i], green, buffer[i + 2])
      sum += roughness
      square += roughness * roughness
    }
    const result = {
      width,
      height,
      low,
      high,
      sd: Math.sqrt(square / length - (sum / length) ** 2),
      pixels: keep ? buffer : null,
    }
    cache.set(key, result)
    return result
  }
  const previous = renderer.getRenderTarget()
  const list = {}
  try {
    root.traverse((o) => {
      if (!o.isMesh || list[o.material.name]) return
      const { albedo, tint, orm, detail, metalness } = o.material.uniforms
      const base = grab(albedo.value, tint.value)
      const grain = grab(detail.value)
      const mr = grab(orm.value, undefined, Boolean(onSurface))
      list[o.material.name] = {
        base: [base.low, base.high],
        roughnessSD: mr.sd,
        surfaceSD: onSurface?.(o.material, mr),
        normalSD: grain.sd,
        metal: metalness.value,
        format: orm.value.format,
        width: base.width,
        height: base.height,
      }
    })
  } finally {
    renderer.setRenderTarget(previous)
    target.dispose()
    material.dispose()
    geometry.dispose()
  }
  return list
}

// 視錐台の外にある分も含め、各部品を一度ずつ送る。床の反射と全画面処理は含めない。
export function drawScope(renderer, root, camera) {
  const previous = renderer.getRenderTarget()
  const target = new T.WebGLRenderTarget(64, 36)
  const list = []
  const states = []
  try {
    root.traverseVisible((o) => {
      if (!o.isMesh) return
      states.push([o, o.frustumCulled])
      o.frustumCulled = false
      const triangles =
        (o.geometry.index || o.geometry.attributes.position).count / 3
      const count = o.isInstancedMesh ? o.count : 1
      list.push([
        o.name || o.geometry.type,
        triangles,
        count,
        count * triangles,
      ])
    })
    renderer.setRenderTarget(target)
    renderer.info.reset()
    renderer.render(root, camera)
    const { calls, triangles } = renderer.info.render
    return { calls, triangles, list }
  } finally {
    for (const [o, cull] of states) o.frustumCulled = cull
    renderer.setRenderTarget(previous)
    target.dispose()
  }
}
