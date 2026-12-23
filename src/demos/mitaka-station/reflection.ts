import * as T from 'three'
import { height } from './layout'

// シーン直下の人物と列車に、床の反射を描く間だけ使う表示を登録する。
export const inMirror = new WeakMap<T.Object3D, (active: boolean) => void>()

// 一度撮った環境マップに、差し替える部材や通り過ぎる人・車両を残さない。
export const transient = new WeakSet<T.Object3D>()

export function captureBuilding(
  scene: T.Scene,
  material: T.ShaderMaterial,
  capture: () => void,
) {
  // ホームの仮の形は地下階のグループの下にある。
  const hidden: T.Object3D[] = []
  scene.traverseVisible((node) => {
    if (transient.has(node)) hidden.push(node)
  })
  const { mirror, cafeVisible } = material.uniforms
  const floor = mirror.value
  const window = cafeVisible.value
  for (const node of hidden) node.visible = false
  mirror.value = null
  cafeVisible.value = false
  try {
    capture()
  } finally {
    for (const node of hidden) node.visible = true
    mirror.value = floor
    cafeVisible.value = window
  }
}

// 一つずつの部品が画面で何画素になるかを求める。売り場の総菜や葉、ねじは数が多く、
// 遠くの店先だけで一億を超える三角形になるが、ぼけた床の映り込みでは見分けられない。
function partSize() {
  const radius = new WeakMap<T.InstancedMesh, number>()
  const matrix = new T.Matrix4()
  const ball = new T.Sphere()
  return (mesh: T.InstancedMesh, eye: T.Vector3) => {
    let size = radius.get(mesh)
    if (size === undefined) {
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
      let scale = 0
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        scale = Math.max(scale, matrix.getMaxScaleOnAxis())
      }
      size = (mesh.geometry.boundingSphere?.radius ?? 0) * scale
      radius.set(mesh, size)
    }
    if (!mesh.boundingSphere) mesh.computeBoundingSphere()
    if (!mesh.boundingSphere) return Infinity
    ball.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld)
    const near = Math.max(0.1, ball.center.distanceTo(eye) - ball.radius)
    return (size * mesh.matrixWorld.getMaxScaleOnAxis()) / near
  }
}

// コンコースの床を基準に、上下を反転したカメラでもう一度描く。
// 建物の下から見上げるので、手前のホームと床を斜めの近クリップ面で除く。
export function reflection(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  type: T.TextureDataType,
  uniforms?: Record<string, T.IUniform>,
) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type,
    depthTexture: new T.DepthTexture(1, 1),
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const reflected = new T.PerspectiveCamera()
  const plane = new T.Plane()
  const clip = new T.Vector4(),
    far = new T.Vector4()
  const eye = new T.Vector3()
  const corner = new T.Vector3()
  const changed: ((active: boolean) => void)[] = []
  const small: T.Object3D[] = []
  const angle = partSize()
  return () => {
    if (camera.position.y <= height + 0.05) return null
    // 見上げて画面の四隅の遠端がすべて床より上なら、床の反射を読む画素はない。
    camera.getWorldDirection(eye)
    if (
      eye.y > 0 &&
      corner.set(-1, -1, 1).unproject(camera).y > height + 0.01 &&
      corner.set(1, -1, 1).unproject(camera).y > height + 0.01 &&
      corner.set(-1, 1, 1).unproject(camera).y > height + 0.01 &&
      corner.set(1, 1, 1).unproject(camera).y > height + 0.01
    )
      return null
    const { width, height: h } = renderer.domElement
    target.setSize(Math.ceil(width * 0.36), Math.ceil(h * 0.36))
    reflected.position.copy(camera.position)
    reflected.position.y = height * 2 - camera.position.y
    eye.y *= -1
    reflected.lookAt(eye.add(reflected.position))
    reflected.updateMatrixWorld()
    plane.normal.set(0, 1, 0)
    plane.constant = -height - 0.009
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
    if (uniforms) {
      // 書き込み先の奥行きを読んだまま描くと、その描画は WebGL に捨てられる。
      uniforms.mirrorDepth.value = null
      uniforms.mirrorInverse.value
        .multiplyMatrices(
          reflected.projectionMatrix,
          reflected.matrixWorldInverse,
        )
        .invert()
    }
    renderer.setRenderTarget(target)
    try {
      for (const group of scene.children) {
        if (!group.visible) continue
        const toggle = inMirror.get(group)
        if (!toggle) continue
        changed.push(toggle)
        toggle(true)
      }
      const least = 5 / (target.height * reflected.projectionMatrix.elements[5])
      scene.traverseVisible((node) => {
        if (
          node instanceof T.InstancedMesh &&
          !transient.has(node) &&
          angle(node, reflected.position) < least
        )
          small.push(node)
      })
      for (const node of small) node.visible = false
      renderer.render(scene, reflected)
    } finally {
      for (const node of small) node.visible = true
      small.length = 0
      for (const toggle of changed) toggle(false)
      changed.length = 0
    }
    if (uniforms) uniforms.mirrorDepth.value = target.depthTexture
    return target.texture
  }
}

// 西日から見える最初の面までの深度。屋根、柱、車体の影を同じ座標で判定する。
export function sunDepth(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  software = false,
) {
  const light = new T.OrthographicCamera(-60, 60, 37, -37, 1, 470)
  light.position.set(-230, 39, 32)
  light.lookAt(0, 0, 0)
  light.updateMatrixWorld()
  const matrix = new T.Matrix4().multiplyMatrices(
    light.projectionMatrix,
    light.matrixWorldInverse,
  )
  const w = software ? 768 : 3072,
    h = software ? 512 : 2048
  const target = new T.WebGLRenderTarget(w, h, {
    depthTexture: new T.DepthTexture(w, h),
  })
  const depth = new T.MeshBasicMaterial({ colorWrite: false })
  function draw() {
    const previous = renderer.getRenderTarget()
    const material = scene.overrideMaterial
    try {
      scene.overrideMaterial = depth
      renderer.setRenderTarget(target)
      renderer.render(scene, light)
    } finally {
      renderer.setRenderTarget(previous)
      scene.overrideMaterial = material
    }
  }
  return { texture: target.depthTexture, matrix, draw }
}

// 建築の映り込みだけを環境ごとに保存する。反射同士の循環を避ける。
export function captureSurroundings(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  material: T.ShaderMaterial,
  type: T.TextureDataType,
) {
  const locations: [string, number, number, number][] = [
    ['insideMap', -19, 7.56, -4.8],
    ['outsideMap', -54, 1.6, 3],
    ['bridgeMap', -10, 1.67, -3.45],
  ]
  const maps = locations.map(([slot, x, y, z]) => {
    const target = new T.WebGLCubeRenderTarget(256, {
      type,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
    const camera = new T.CubeCamera(0.08, 365, target)
    camera.position.set(x, y, z)
    return { slot, camera, target }
  })
  function draw() {
    for (const { slot } of maps) material.uniforms[slot].value = null
    captureBuilding(scene, material, () => {
      for (const { camera } of maps) camera.update(renderer, scene)
    })
    for (const { slot, target } of maps)
      material.uniforms[slot].value = target.texture
  }
  draw()
  renderer.domElement.addEventListener('webglcontextrestored', draw)
}
