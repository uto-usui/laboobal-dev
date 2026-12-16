import * as T from 'three'
import { configurePassengerTextures } from '../../../src/demos/mitaka-station/people/decoder'
import { loadPassengerRig } from '../../../src/demos/mitaka-station/people/passenger'

export async function verify(number) {
  const profile = await fetch(
    `/scripts/mitaka-passenger/study/profiles/${String(number).padStart(2, '0')}.json`,
  ).then((r) => r.json())
  const renderer = new T.WebGLRenderer()
  configurePassengerTextures(renderer)
  const rig = await loadPassengerRig(
    `/src/demos/mitaka-station/people/${profile.asset}.glb`,
  )
  const a = rig.create(0.125, { scale: 1 })
  const scene = new T.Scene()
  scene.add(a.root)
  const head = a.root.getObjectByName('head')
  const skin = a.root.getObjectByName('Skin')
  const eye = a.root.getObjectByName('Eye')
  const sandals = profile.heel ? a.root.getObjectByName('Uppers') : null
  if (profile.heel && !sandals)
    throw new Error('ヒールの靴型を確認してください')
  const sole = new T.Vector3()
  const ground = { min: Infinity, max: -Infinity, frames: 0 }
  const { ears, eye: focus } = profile.inspection ?? {}
  if (!ears && !focus) throw new Error('検査する耳か目の位置を設定してください')
  const hair = a.root.getObjectByName('HairCards')
  a.root.traverse((o) => {
    if (o.isMesh) o.visible = o === skin || o === hair
  })
  eye.material = new T.MeshBasicMaterial({ color: 0x00ff00 })
  // 顔や首を数えないよう、変形前の耳とすぐ周囲の肌だけを赤くする。
  skin.material = new T.MeshBasicMaterial()
  skin.material.onBeforeCompile = (program) => {
    const [x, y0, y1, z0, z1] = ears ?? [1, 0, 0, 0, 0]
    program.uniforms.earBounds = { value: new T.Vector4(y0, y1, z0, z1) }
    program.uniforms.earSide = { value: x }
    program.vertexShader =
      'varying vec3 rest;\n' +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrest=position;',
      )
    program.fragmentShader =
      'varying vec3 rest; uniform vec4 earBounds; uniform float earSide;\n' +
      program.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   bool ear=abs(rest.x)>earSide && rest.y>earBounds.x && rest.y<earBounds.y && rest.z>earBounds.z && rest.z<earBounds.w;
   outgoingLight=vec3(ear?1.:0.,0.,0.);
   #include <opaque_fragment>`,
      )
  }
  hair.material = new T.MeshBasicMaterial({
    color: 0,
    map: hair.material.map,
    alphaTest: hair.material.alphaTest,
    side: T.DoubleSide,
  })
  const size = 192
  const target = new T.WebGLRenderTarget(size, size)
  renderer.setRenderTarget(target)
  const camera = new T.OrthographicCamera(-0.06, 0.06, 0.06, -0.06, 0.01, 1)
  a.root.updateMatrixWorld(true)
  const bind = head.matrixWorld.clone().invert()
  const data = new Uint8Array(size * size * 4)
  function pixels(angle, side, eyes = false) {
    const m = new T.Matrix4().multiplyMatrices(head.matrixWorld, bind)
    const center = eyes
      ? new T.Vector3().fromArray(focus)
      : new T.Vector3(
          ears[0] + 0.012,
          (ears[1] + ears[2]) / 2,
          (ears[3] + ears[4]) / 2,
        )
    center.x *= side
    center.applyMatrix4(m)
    if (eye.visible !== eyes) {
      // 斜めの視点で、奥側の目の一部を手前の目の欠けとして数えない。
      camera.zoom = eyes ? 2 : 1
      camera.updateProjectionMatrix()
      eye.visible = eyes
    }
    const direction = new T.Vector3(
      Math.sin(angle),
      0,
      Math.cos(angle),
    ).transformDirection(m)
    camera.up.set(0, 1, 0).transformDirection(m)
    camera.position.copy(center).addScaledVector(direction, 0.5)
    camera.lookAt(center)
    renderer.render(scene, camera)
    renderer.readRenderTargetPixels(target, 0, 0, size, size, data)
    let count = 0
    for (let i = eyes ? 1 : 0; i < data.length; i += 4)
      if (data[i] > 127) count++
    return count
  }
  // 髪を隠して検査する範囲が映ることを先に確認し、空の描画を合格にしない。
  hair.visible = false
  // 横から隠れていても正面から耳垂が見える場合がある。左右別に正面も調べる。
  const views = (ears ? [-1, 1] : []).flatMap((side) =>
    [0, 15, 45, 90].map((angle) => ({
      side,
      angle,
      bare: pixels(T.MathUtils.degToRad(angle * side), side),
      exposed: 0,
      max: 0,
      frames: 0,
    })),
  )
  // 目の緑の画素を、同じ姿勢で髪を描く前後に数える。正面は両目、斜めは手前の目を見る。
  const gaze = (focus ? [-1, 1] : []).flatMap((side) =>
    [0, 30, 45].map((angle) => ({
      side,
      angle,
      bare: Infinity,
      covered: 0,
      max: 0,
      frames: 0,
    })),
  )
  let x = 0,
    z = 0
  for (let i = 0; i <= 175; i++) {
    const v = i < 10 || i > 153 ? 0 : 1.33
    const h = i < 85 ? 0 : (Math.min((i - 85) / 22, 1) * Math.PI) / 2
    x += (Math.sin(h) * v) / 60
    z += (Math.cos(h) * v) / 60
    a.update(x, 6, z, h, 1 / 60, undefined, v / 60, v)
    if (sandals) {
      // 足首だけで判定すると、前足部と踵の高さが違う靴で床へのめり込みを見落とす。
      a.root.updateMatrixWorld(true)
      let floor = Infinity
      for (let j = 0; j < sandals.geometry.attributes.position.count; j++) {
        sandals.getVertexPosition(j, sole)
        sole.applyMatrix4(sandals.matrixWorld)
        floor = Math.min(floor, sole.y - 6)
      }
      ground.min = Math.min(ground.min, floor)
      ground.max = Math.max(ground.max, floor)
      ground.frames++
    }
    hair.visible = true
    for (const row of views) {
      const n = pixels(T.MathUtils.degToRad(row.angle * row.side), row.side)
      row.frames++
      if (n) row.exposed++
      row.max = Math.max(row.max, n)
    }
    for (const row of gaze) {
      const angle = T.MathUtils.degToRad(row.angle * row.side)
      hair.visible = false
      const bare = pixels(angle, row.side, true)
      hair.visible = true
      const blocked = bare - pixels(angle, row.side, true)
      row.frames++
      row.bare = Math.min(row.bare, bare)
      if (blocked > 0) row.covered++
      row.max = Math.max(row.max, blocked)
    }
  }
  if (renderer.getContext().getError()) throw new Error('WebGL error')
  target.dispose()
  eye.material.dispose()
  skin.material.dispose()
  hair.material.dispose()
  a.dispose()
  rig.dispose()
  renderer.dispose()
  return { ears: views, eyes: gaze, ground: sandals ? ground : null }
}
