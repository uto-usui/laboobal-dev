import * as THREE from 'three'
import { createFullscreenScene, FULLSCREEN_VERTEX } from '../../shared/gl'
import { surfaceFlowFragment } from './shaders/surface'
import { GRID_LENGTH, GRID_WIDTH } from './terrain'

export const createSurfaceFlow = (
  renderer: THREE.WebGLRenderer,
  uniforms: THREE.ShaderMaterial['uniforms'],
) => {
  const targets = Array.from(
    { length: 2 },
    () =>
      new THREE.WebGLRenderTarget(GRID_WIDTH, GRID_LENGTH, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      }),
  )
  const uSurfaceFlow = { value: targets[0].texture }
  const uSurfaceStep = { value: 0 }
  const uSurfaceTime = { value: 0 }
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uSurfaceFlow, uSurfaceStep, uSurfaceTime },
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: surfaceFlowFragment,
    toneMapped: false,
  })
  const { scene, camera } = createFullscreenScene(material)
  let current = 0

  const advance = (dt: number) => {
    const oldTarget = renderer.getRenderTarget()
    current = 1 - current
    const target = targets[current]
    uSurfaceStep.value = dt
    uSurfaceTime.value = dt === 0 ? 0 : uSurfaceTime.value + dt
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(oldTarget)
    uSurfaceFlow.value = target.texture
  }
  return { uSurfaceFlow, advance }
}
