import type { Material } from 'three'
import { createFullscreenScene } from '../../shared/gl'

// 画面いっぱいの板のカメラには投影行列がないので、three に作り直させない。
export function fullscreen(material: Material) {
  const pass = createFullscreenScene(material)
  Object.assign(pass.camera, { _reversedDepth: true })
  return pass
}
