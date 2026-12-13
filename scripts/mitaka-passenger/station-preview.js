import * as T from 'three'
import { height } from '../../src/demos/mitaka-station/layout'
import { feet, lighting } from '../../src/demos/mitaka-station/render'
import { station } from '../../src/demos/mitaka-station/station'

import { westLight } from '../../src/demos/mitaka-station/people/light'
export function stationPreview(renderer, library) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(
    55,
    innerWidth / innerHeight,
    0.045,
    365,
  )
  const { material } = station(scene)
  const render = lighting(renderer, scene, camera, material, false)
  const person = library.create()
  scene.add(person.root)
  person.root.traverse((obj) => {
    if (!obj.isSkinnedMesh) return
    const mat = obj.material
    const previous = mat.onBeforeCompile.bind(mat)
    const key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => `westLight-${key}`
    mat.onBeforeCompile = (program, context) => {
      previous(program, context)
      westLight(program, material.uniforms)
    }
  })
  return (place = 'gate', angle = 0, distance = 1.12, look = 1.32) => {
    const platform = place === 'platform'
    const x = platform ? -54 : -21,
      y = platform ? 0 : height,
      z = platform ? 3 : -4.8
    const yaw = platform ? -0.69 : Math.PI / 2
    // 濡れた角膜と涙の縁に、駅舎の照明が映り込む。
    for (const name of ['Eye', 'Tear']) {
      const surface = person.root.getObjectByName(name).material
      surface.envMap =
        material.uniforms[platform ? 'outsideMap' : 'insideMap'].value
      surface.envMapIntensity = 0.62
    }
    person.update(x, y, z, yaw, 0)
    person.feet.forEach((foot, i) => foot.getWorldPosition(feet[i]))
    const a = yaw + (angle * Math.PI) / 180
    camera.position.set(
      x + Math.sin(a) * distance,
      y + look + 0.035,
      z + Math.cos(a) * distance,
    )
    camera.lookAt(x, y + look, z)
    camera.updateMatrixWorld()
    render(true)
  }
}
