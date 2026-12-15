import * as T from 'three'
import { configurePassengerTextures } from '../../../src/demos/mitaka-station/people/decoder'
import { loadPassengerRig } from '../../../src/demos/mitaka-station/people/passenger'

export async function verify(number) {
  const profile = await fetch(
    `/scripts/mitaka-passenger/study/profiles/${number}.json`,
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
  const hair = a.root.getObjectByName('HairCards')
  a.root.traverse((o) => {
    if (o.isMesh) o.visible = o === skin || o === hair
  })
  // 顔や首を数えないよう、変形前の耳とすぐ周囲の肌だけを赤くする。
  skin.material = new T.MeshBasicMaterial()
  skin.material.onBeforeCompile = (program) => {
    program.vertexShader =
      'varying vec3 rest;\n' +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrest=position;',
      )
    program.fragmentShader =
      'varying vec3 rest;\n' +
      program.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   bool ear=abs(rest.x)>.064 && rest.y>1.531 && rest.y<1.604 && rest.z>.006 && rest.z<.066;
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
  function pixels(angle, side) {
    const m = new T.Matrix4().multiplyMatrices(head.matrixWorld, bind)
    const center = new T.Vector3(side * 0.076, 1.567, 0.036).applyMatrix4(m)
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
    for (let i = 0; i < data.length; i += 4) if (data[i] > 127) count++
    return count
  }
  // 髪を隠して検査する範囲が映ることを先に確認し、空の描画を合格にしない。
  hair.visible = false
  // 横から隠れていても正面から耳垂が見える場合がある。左右別に正面も調べる。
  const views = [-1, 1].flatMap((side) =>
    [0, 15, 45, 90].map((angle) => ({
      side,
      angle,
      bare: pixels(T.MathUtils.degToRad(angle * side), side),
      exposed: 0,
      max: 0,
      frames: 0,
    })),
  )
  hair.visible = true
  let x = 0,
    z = 0
  for (let i = 0; i <= 175; i++) {
    const v = i < 10 || i > 153 ? 0 : 1.33
    const h = i < 85 ? 0 : (Math.min((i - 85) / 22, 1) * Math.PI) / 2
    x += (Math.sin(h) * v) / 60
    z += (Math.cos(h) * v) / 60
    a.update(x, 6, z, h, 1 / 60, undefined, v / 60, v)
    for (const row of views) {
      const n = pixels(T.MathUtils.degToRad(row.angle * row.side), row.side)
      row.frames++
      if (n) row.exposed++
      row.max = Math.max(row.max, n)
    }
  }
  if (renderer.getContext().getError()) throw new Error('WebGL error')
  target.dispose()
  skin.material.dispose()
  hair.material.dispose()
  a.dispose()
  rig.dispose()
  renderer.dispose()
  return views
}
