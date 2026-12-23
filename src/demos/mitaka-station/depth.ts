import * as T from 'three'
import { createFullscreenScene } from '../../shared/gl'

const near = 0.045
const far = 365

// 手前を 1、奥を 0 とする浮動小数点の奥行きを使う。手前が 0 の奥行きは 30 m 先で刻みが
// 数 mm になり、貼り紙、床の線、梁の化粧板が、下地とコマごとに入れ替わって点滅する。
export const reversedDepth = (renderer: T.WebGLRenderer) =>
  renderer.capabilities.reversedDepthBuffer

export const depthType = (renderer: T.WebGLRenderer) =>
  reversedDepth(renderer) ? T.FloatType : T.UnsignedIntType

// three は最初に描くときに投影行列を作り直す。その前に行列を読む処理と、行列を自分で
// 書き換えるカメラのために、先にそろえておく。
export function prepareCamera(
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
) {
  Object.assign(camera, { _reversedDepth: reversedDepth(renderer) })
  camera.updateProjectionMatrix()
}

export const stationCamera = () => new T.PerspectiveCamera(55, 1, near, far)

// 影の判定は、手前が 0 の奥行きと比べる式のまま使う。
export function withPlainDepth(renderer: T.WebGLRenderer, draw: () => void) {
  if (!reversedDepth(renderer)) {
    draw()
    return
  }
  const { depth } = renderer.state.buffers
  depth.setReversed(false)
  try {
    draw()
  } finally {
    depth.setReversed(true)
  }
}

// 画面いっぱいの板のカメラには投影行列がないので、three に作り直させない。
export function fullscreen(material: T.Material) {
  const pass = createFullscreenScene(material)
  Object.assign(pass.camera, { _reversedDepth: true })
  return pass
}

const clip = new T.Vector4()
const corner = new T.Vector4()

// 鏡の面を近クリップ面にした投影行列を作る。plane は鏡に映したカメラから見た面。
export function clipAtMirror(
  reflected: T.PerspectiveCamera,
  camera: T.PerspectiveCamera,
  plane: T.Plane,
) {
  const { x, y, z } = plane.normal
  clip.set(x, y, z, plane.constant)
  corner
    .set(Math.sign(x), Math.sign(y), camera.reversedDepth ? 0 : 1, 1)
    .applyMatrix4(camera.projectionMatrixInverse)
  const m = reflected.projectionMatrix.copy(camera.projectionMatrix).elements
  if (camera.reversedDepth) {
    clip.multiplyScalar(-corner.z / clip.dot(corner))
    m[2] = -clip.x
    m[6] = -clip.y
    m[10] = -clip.z - 1
    m[14] = -clip.w
  } else {
    clip.multiplyScalar(2 / clip.dot(corner))
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z + 1
    m[14] = clip.w
  }
  reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert()
}

export const depthGLSL = /* glsl */ `
#ifdef USE_REVERSED_DEPTH_BUFFER
  float eyeDistance(float raw){return ${near}/(raw*(1.-${near}/${far}.)+${near}/${far}.);}
  float clipDepth(float raw){return raw;}
  bool isEmpty(float raw){return raw<=0.;}
#else
  float eyeDistance(float raw){return ${near}/(1.-raw*(1.-${near}/${far}.));}
  float clipDepth(float raw){return raw*2.-1.;}
  bool isEmpty(float raw){return raw>=1.;}
#endif
`
