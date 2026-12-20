import * as T from 'three'
import { Spring } from '../control'

// 肩へ垂れる髪、ボブ、結び目より先の髪は、同じ首の振りでも動く長さが違う。
// 変形前の高さから重みを求め、毛根と顔に接するこめかみは固定する。
export function hairMotion(mesh: T.SkinnedMesh, mat: T.MeshStandardMaterial) {
  const long = mat.defines?.LONG_HAIR === 1
  const tied = mesh.name.includes('__ponytail__')
  if (!long && !tied && !mesh.name.includes('__bob__')) return
  const sway = new T.Vector3()
  const lateral = new Spring()
  const trailing = new Spring()
  const shader = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => `swing-${tied}-${long}-${key}`
  mat.onBeforeCompile = (program, renderer) => {
    shader.call(mat, program, renderer)
    program.uniforms.sway = { value: sway }
    program.vertexShader = `uniform vec3 sway;\n${program.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float freeEnd=${tied ? '(1.-smoothstep(1.37,1.555,position.y))*(1.-smoothstep(-.098,-.07,position.z))' : long ? '1.-smoothstep(1.14,1.535,position.y)' : '1.-smoothstep(1.441,1.572,position.y)'};
       float gather=.91+.09*sin(97.*position.x+41.*position.z);
       transformed+=sway*freeEnd*gather;`,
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
    // 歩行中に足が交互に着くたびに上下へ、曲がり始めには外側へ遅れて振れる。
    const x = weight * Math.sin(step - 0.4) + turn * 0.92
    const z = weight * (0.49 * Math.cos(2 * step) - 0.35) - 0.085 * acceleration
    const scale = tied ? 0.015 : long ? 0.006 : 0.0039
    const rate = tied ? 14 : 22
    sway.set(
      scale * lateral.follow(x, rate, dt),
      scale * weight * (0.12 + 0.16 * Math.sin(2 * step - 0.93)),
      scale * trailing.follow(z, rate, dt),
    )
  }
}
