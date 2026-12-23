import * as T from 'three'
import { Spring } from '../control.ts'

// 毛先の高さ、固定する高さ、歩行時の振れ幅、追従の速さ。高さと振れ幅は m、追従の速さは毎秒の値。
const cuts: Record<string, [number, number, number, number]> = {
  bob: [1.451, 1.568, 0.0049, 23],
  lob: [1.429, 1.57, 0.0081, 19],
  'half-up': [1.391, 1.559, 0.011, 17],
  long: [1.291, 1.56, 0.018, 15],
  ponytail: [1.388, 1.559, 0.016, 14],
  portrait: [1.14, 1.535, 0.006, 22],
}

export function hairMotion(mesh: T.SkinnedMesh, mat: T.MeshStandardMaterial) {
  const style =
    mat.defines?.LONG_HAIR === 1 ? 'portrait' : mesh.name.split('__')[1]
  const cut = cuts[style]
  if (!cut) return
  const [end, fixed, scale, rate] = cut
  const tied = style === 'ponytail'
  const limits = new T.Vector3(end, fixed, tied ? 1 : 0)
  const sway = new T.Vector3()
  const tail = new T.Vector3()
  const lag = new T.Vector3()
  const lateral = new Spring(),
    trailing = new Spring()
  const endX = new Spring(),
    endZ = new Spring()
  const lagX = new Spring(),
    lagZ = new Spring()
  // 同じ束の両端と、そこから枝分かれした細い毛は、同じ位相と振れ幅を使う。
  // 専用モデルにはこの属性がないため、従来どおり位置から振れ幅を決める。
  const locks = mesh.geometry.hasAttribute('_swing')
  const shader = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => `swing-${locks}-${key}`
  mat.onBeforeCompile = (program, renderer) => {
    shader.call(mat, program, renderer)
    program.uniforms.sway = { value: sway }
    program.uniforms.limits = { value: limits }
    program.uniforms.tail = { value: tail }
    if (locks) program.uniforms.lag = { value: lag }
    const move = locks
      ? `vec3 ends=mix(tail,lag,_swing.x)*_swing.y;
         transformed+=mix(sway,ends,freeEnd)*freeEnd*step(.01,_swing.y);`
      : `float gather=.91+.09*sin(97.*position.x+41.*position.z);
         transformed+=mix(sway,tail,freeEnd*gather)*freeEnd*gather;`
    program.vertexShader = `${locks ? 'attribute vec2 _swing; uniform vec3 lag;' : ''}
    uniform vec3 sway, tail, limits;\n${program.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float freeEnd=1.-smoothstep(limits.x,limits.y,position.y);
       freeEnd*=1.-limits.z*smoothstep(-.108,-.074,position.z);
       ${move}`,
    )}`
  }
  return (
    dt: number,
    phase: number,
    weight: number,
    turn: number,
    acceleration: number,
  ) => {
    const step = phase * Math.PI * 2
    // 着地や旋回の揺れを順に伝える。追いつく速さが違う二つの毛先を
    // 束ごとに混ぜれば、全ての束を毎フレーム CPU で動かす必要がない。
    const x = weight * Math.sin(step - 0.4) + turn * 0.92
    const z = weight * (0.49 * Math.cos(2 * step) - 0.35) - 0.085 * acceleration
    sway.set(
      scale * lateral.follow(x, rate, dt),
      scale * weight * (0.12 + 0.16 * Math.sin(2 * step - 0.93)),
      scale * trailing.follow(z, rate, dt),
    )
    if (style === 'portrait') {
      tail.copy(sway)
      return
    }
    tail.set(
      1.13 * endX.follow(sway.x, rate * 2.5, dt),
      sway.y + 0.16 * Math.abs(sway.x),
      Math.min(0.004, endZ.follow(sway.z, rate, dt)),
    )
    lag.set(
      1.18 * lagX.follow(tail.x, rate * 0.85, dt),
      0.6 * sway.y + 0.19 * Math.abs(tail.x),
      Math.min(0.003, lagZ.follow(tail.z, rate, dt)),
    )
  }
}
