import * as T from 'three'

// 窓の手前で反射した視線に合わせて店外の駅を描く。
// 平面の法線は北向き。鏡の奥には店の壁、客席、グラスがあるので、窓を近クリップ面にする。
export function windowReflection(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  type: T.TextureDataType,
  uniforms: T.ShaderMaterial['uniforms'],
) {
  const pane = 24.833
  const target = new T.WebGLRenderTarget(1, 1, {
    type,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const reflected = new T.PerspectiveCamera()
  const frame = new T.Box3(
    new T.Vector3(-10.375, 6.13, pane - 0.012),
    new T.Vector3(-2.366, 9.228, pane + 0.012),
  )
  const frustum = new T.Frustum()
  const direction = new T.Vector3()
  const plane = new T.Plane()
  const clip = new T.Vector4(),
    far = new T.Vector4()
  const matrix = uniforms.cafeProjection.value as T.Matrix4
  return () => {
    uniforms.cafeMirror.value = null
    uniforms.cafeVisible.value = false
    if (camera.position.z >= pane - 0.04) return
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (!frustum.setFromProjectionMatrix(matrix).intersectsBox(frame)) return
    const { width, height } = renderer.domElement
    target.setSize(width, height)
    reflected.position.copy(camera.position)
    reflected.position.z = pane * 2 - camera.position.z
    camera.getWorldDirection(direction)
    direction.z *= -1
    reflected.lookAt(direction.add(reflected.position))
    reflected.updateMatrixWorld()
    plane.normal.set(0, 0, -1)
    plane.constant = pane - 0.022
    plane.applyMatrix4(reflected.matrixWorldInverse)
    const { x, y, z } = plane.normal
    clip.set(x, y, z, plane.constant)
    far
      .set(Math.sign(x), Math.sign(y), 1, 1)
      .applyMatrix4(camera.projectionMatrixInverse)
    clip.multiplyScalar(2 / clip.dot(far))
    const m = reflected.projectionMatrix.copy(camera.projectionMatrix).elements
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z + 1
    m[14] = clip.w
    reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert()
    matrix.multiplyMatrices(
      reflected.projectionMatrix,
      reflected.matrixWorldInverse,
    )
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, reflected)
    } finally {
      renderer.setRenderTarget(previous)
    }
    uniforms.cafeMirror.value = target.texture
    uniforms.cafeVisible.value = true
  }
}
