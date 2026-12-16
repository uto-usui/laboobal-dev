// 服や光を変えずに、実際に描かれた面だけを束と層ごとに切り分ける。
export function inspectHair(hair, profile) {
  const { material, geometry } = hair
  const bundle = geometry.getAttribute('_bundle')
  const groups = []
  let offset = 0
  for (let layer = 0; layer < 3; layer++) {
    for (const [name, counts] of Object.entries(profile.hair.cards)) {
      const count = counts[layer]
      if (count)
        groups.push({ name, layer, start: offset, end: offset + count })
      offset += count
    }
  }
  if (!material.defines?.LONG_HAIR)
    throw Error('長い髪のモデルを指定してください')
  // 重なっている全ての板のうち、画面から見て手前の層を色で表示する。
  const palette = [
    '1.,0.,0.',
    '1.,.55,0.',
    '.06,.9,0.',
    '0.,.8,1.',
    '.14,.04,1.',
    '1.,0.,.75',
  ]
  const colors = groups
    .map(
      ({ start, end }, i) =>
        `if(idLayer>=${start}. && idLayer<${end}.)outgoingLight=vec3(${palette[i % palette.length]});`,
    )
    .join('\n')
  const info = { groups, defines: material.defines, cutoff: material.alphaTest }
  const shaders = material.onBeforeCompile.bind(material)
  const debug = { value: 0 }
  material.onBeforeCompile = (program, gl) => {
    shaders(program, gl)
    const image = (t) => [
      t.image.width,
      t.image.height,
      t.mipmaps.length,
      t.anisotropy,
    ]
    info.color = image(material.map)
    info.flow = image(program.uniforms.bundleFlow.value)
    info.shader =
      program.fragmentShader.includes('scatterHair(directLight.direction') &&
      program.fragmentShader.includes('texture2D(bundleFlow,vMapUv)')
    if (
      !info.shader ||
      !info.color.slice(0, 2).every((n, i) => n === info.flow[i])
    )
      throw new Error('アトラスの大きさと毛流れの反射を確認してください')
    program.uniforms.modeLayer = debug
    program.vertexShader = `attribute float _bundle; varying float idLayer;\n${program.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nidLayer=_bundle;')}`
    program.fragmentShader = `uniform float modeLayer; varying float idLayer;\n${program.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      if(modeLayer==1.){
        outgoingLight=vec3(.052,.031,.023);
      }else if(modeLayer==2.){
        outgoingLight=texture2D(map,vMapUv).rgb;
      }else if(modeLayer==3.){
        outgoingLight=vec3(texture2D(map,vMapUv).a*.36);
      }else if(modeLayer==4.){
        outgoingLight=fract(sin(idLayer*vec3(11.8,18.2,73.3))*16345.)*.35;
      }else if(modeLayer==5.){
        vec2 d=vMapUv*vec2(textureSize(map,0));
        float lod=log2(max(length(dFdx(d)),length(dFdy(d))));
        outgoingLight=lod<.5?vec3(.04,.8,.06):lod<1.5?vec3(.02,.08,.84):vec3(.85,.07,.02);
      }else if(modeLayer==6.){
        ${colors}
      }
      #include <opaque_fragment>`,
    )}`
  }
  return (shot, label) => {
    shot(`${label}-all`)
    hair.visible = false
    shot(`${label}-skin`)
    hair.visible = true
    const index = geometry.index.array
    const ids = new Set()
    for (let i = 0; i < index.length; i += 3) ids.add(bundle.getX(index[i]))
    if (ids.size !== offset)
      throw Error('設定した枚数と表示中の枚数が一致しません')
    for (const group of groups) {
      const part = geometry.clone()
      const selected = []
      for (let i = 0; i < index.length; i += 3) {
        const id = bundle.getX(index[i])
        if (id >= group.start && id < group.end)
          selected.push(index[i], index[i + 1], index[i + 2])
      }
      part.setIndex(selected)
      hair.geometry = part
      shot(`${label}-${group.name}${group.layer}`)
      hair.geometry = geometry
      part.dispose()
    }
    for (const [i, tag] of [
      'flat',
      'albedo',
      'alpha',
      'ids',
      'lod',
      'groups',
    ].entries()) {
      debug.value = i + 1
      shot(`${label}-${tag}`)
    }
    debug.value = 0
    console.log('HairCards', JSON.stringify(info))
  }
}
