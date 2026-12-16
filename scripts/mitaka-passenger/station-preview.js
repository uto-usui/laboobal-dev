import * as T from 'three'
import { height } from '../../src/demos/mitaka-station/layout'
import { feet, lighting } from '../../src/demos/mitaka-station/render'
import { station } from '../../src/demos/mitaka-station/station'

import { actors } from '../../src/demos/mitaka-station/people/actor'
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
  // 駅と同じ処理で距離別の髪の間引き、環境反射と透過を設定する。
  const person = actors(library, material, false)()
  scene.add(person.root)
  return (
    place = 'gate',
    angle = 0,
    distance = 1.12,
    look = 1.32,
    portraitElevation,
  ) => {
    const platform = place === 'platform'
    const x = platform ? -54 : -21,
      y = platform ? 0 : height,
      z = platform ? 3 : -4.8
    const yaw = platform ? -0.69 : Math.PI / 2
    person.update(x, y, z, yaw, 0)
    person.show(distance, 1)
    person.feet.forEach((foot, i) => foot.getWorldPosition(feet[i]))
    const a = yaw + (angle * Math.PI) / 180
    camera.position.set(
      x + Math.sin(a) * distance,
      y +
        look +
        (portraitElevation == null
          ? 0.035
          : 0.127 + Math.tan(portraitElevation) * (distance - 0.12)),
      z + Math.cos(a) * distance,
    )
    // 同じ範囲を写すときもカメラの高さで顎の見える幅が変わる。
    // 顔の正面を比べる場合だけ、設定画から求めた見下ろし角を使う。
    camera.fov =
      portraitElevation == null
        ? 55
        : 2 * T.MathUtils.radToDeg(Math.atan(0.326 / distance))
    camera.updateProjectionMatrix()
    camera.lookAt(x, y + look, z)
    camera.updateMatrixWorld()
    render(true)
  }
}
