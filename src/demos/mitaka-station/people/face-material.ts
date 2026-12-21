import * as T from 'three'
import { eyes } from './hero-eyes'
import { hair } from './hero-hair'
import { diffusion, skin } from './hero-skin'

export function faceMaterial(textures: Set<T.Texture>) {
  const scatter = diffusion()
  textures.add(scatter)
  const response = new T.Vector3(1.96, 1.765, 1.57)
  const trim = new T.Vector2()
  return (
    mat: T.MeshStandardMaterial,
    gaze: T.Vector3,
    profile?: T.Vector4,
  ) => {
    if (mat.name === 'Skin') {
      mat.defines = { ...mat.defines, PASSENGER_SKIN: 1, CROWD_SKIN: 1 }
      mat.customProgramCacheKey = () => 'passenger-skin'
      mat.onBeforeCompile = (program) =>
        skin(program, scatter, undefined, response)
    } else if (mat.name === 'HairCards') {
      mat.defines = { ...mat.defines, COMBED_HAIR: 1 }
      mat.customProgramCacheKey = () => 'passenger-hair'
      mat.onBeforeCompile = (program) => hair(program, undefined, trim)
    } else if (['Eye', 'Cornea', 'Tear'].includes(mat.name)) {
      mat.defines = { ...mat.defines, PASSENGER_EYE: 1 }
      if (mat.name === 'Cornea') {
        mat.transparent = true
        mat.depthWrite = false
      }
      mat.customProgramCacheKey = () => `passenger-${mat.name}`
      mat.onBeforeCompile = (program) =>
        eyes(program, mat.name, 1, profile, gaze)
    }
  }
}
