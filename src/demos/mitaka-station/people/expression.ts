import * as T from 'three'

const { smoothstep, lerp } = T.MathUtils
const profiles = new WeakMap<T.BufferGeometry, T.Vector4>()

// 角膜の UV は全員、目頭から目尻へ U が増え、まぶたに接する縁で V が 0 と 1 になる。
// 書き出し時の頂点順や顔の横幅に依存せず、一人ずつその曲線から閉じ目を作る。
function aperture(cornea: T.BufferGeometry, sign: number) {
  const { position, uv } = cornea.attributes
  function edge(v: number) {
    const points: T.Vector3[] = []
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) * sign <= 0 || Math.abs(uv.getY(i) - v) > 0.001)
        continue
      const p = new T.Vector3().fromBufferAttribute(position, i)
      p.x *= sign
      points.push(p)
    }
    points.sort((a, b) => a.x - b.x)
    return (x: number, point: T.Vector3) => {
      let i = 1
      while (i < points.length - 1 && points[i].x < x) i++
      const a = points[i - 1],
        b = points[i]
      point.lerpVectors(
        a,
        b,
        T.MathUtils.clamp((x - a.x) / Math.max(1e-7, b.x - a.x), 0, 1),
      )
    }
  }
  const upper = edge(0),
    lower = edge(1)
  const top = new T.Vector3(),
    bottom = new T.Vector3()
  upper(0, top)
  upper(1, bottom)
  const x = lerp(top.x, bottom.x, 0.48)
  upper(x, top)
  lower(x, bottom)
  return {
    x,
    y: lerp(bottom.y, top.y, 0.56),
    closure(p: T.Vector3, part: string) {
      upper(Math.abs(p.x), top)
      lower(Math.abs(p.x), bottom)
      const height = Math.max(0, top.y - bottom.y)
      const seam = bottom.y + height * 0.21
      if (part === 'Eye' || part === 'Cornea') {
        // 瞳を上下につぶさず、上下のまぶたがその点を覆う時刻を記録する。
        const t = (p.y - bottom.y) / Math.max(height, 0.00001)
        p.set(Math.min(t / 0.21, (1 - t) / 0.79), 0, 0)
      } else {
        // 上下の縁とまつ毛を一緒に寄せる。眉下と頬に続く側は元の面を保つ。
        // 目頭の涙の粒まで上下に分けると、閉じた瞬間に三角に伸びる。
        // 涙の膜は下まぶたに沿ったまま、閉じるにつれて縁の裏へ収める。
        const isUpper = part !== 'Tear' && p.y > bottom.y + height * 0.5
        const rim = isUpper ? top : bottom
        const feather =
          part === 'Lid'
            ? 1 -
              smoothstep(
                Math.abs(p.y - rim.y),
                0.00085,
                isUpper ? 0.008 : 0.0055,
              )
            : 1
        p.set(
          1,
          (seam - rim.y) * feather,
          part === 'Tear'
            ? -0.002
            : (bottom.z - rim.z + height * 0.105) * feather,
        )
      }
    },
  }
}

export function eyelids(scene: T.Group) {
  const parts = new Map<string, T.SkinnedMesh>()
  scene.traverse((mesh) => {
    if (mesh instanceof T.SkinnedMesh)
      parts.set(mesh.name.split('__').at(-1)!, mesh)
  })
  const cornea = parts.get('Cornea')
  if (!cornea) return
  const right = aperture(cornea.geometry, -1)
  const left = aperture(cornea.geometry, 1)
  const profile = new T.Vector4(1, right.x, left.x, (right.y + left.y) / 2)
  const p = new T.Vector3()
  for (const name of ['Eye', 'Cornea', 'Tear', 'Lash', 'Lid']) {
    const mesh = parts.get(name)
    if (!mesh) continue
    const geometry = mesh.geometry
    const { position } = geometry.attributes
    const delta = new T.Float32BufferAttribute(
      new Float32Array(position.count * 3),
      3,
    )
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      const eye = p.x < 0 ? right : left
      eye.closure(p, name)
      delta.setXYZ(i, p.x, p.y, p.z)
    }
    geometry.setAttribute('lidPose', delta)
    profiles.set(geometry, profile)
  }
}

export function blinkMaterial(mat: T.MeshStandardMaterial, gaze: T.Vector3) {
  const original = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => `eyelids-${mat.name}-${key}`
  mat.onBeforeCompile = (program, renderer) => {
    original.call(mat, program, renderer)
    program.uniforms.motionEye = { value: gaze }
    const vary = 'uniform vec3 motionEye; varying float openUntil;\n'
    program.vertexShader = `${vary}attribute vec3 lidPose;\n${program.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
        openUntil=lidPose.x;
        transformed.yz+=motionEye.z*lidPose.yz;`,
    )}`
    if (mat.name === 'Eye' || mat.name === 'Cornea') {
      program.fragmentShader =
        vary +
        program.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if(motionEye.z>0. && openUntil < motionEye.z-.045*(1.-motionEye.z)) discard;`,
        )
    }
  }
}

// 口角だけを動かすと唇に隙間が開く。口の奥も含め同じ量を動かし、頬でなだらかに戻す。
export function expressionMaterial(
  mat: T.MeshStandardMaterial,
  movement: T.Vector3,
) {
  const shade = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => `expression-${key}`
  mat.onBeforeCompile = (program, renderer) => {
    shade.call(mat, program, renderer)
    program.uniforms.expression = { value: movement }
    program.vertexShader = `uniform vec3 expression;\n${program.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
        if (position.y>1.46 && position.z>.08) {
          vec2 at=vec2(abs(position.x),position.y);
          float front=smoothstep(.08,.125,position.z);
          vec2 lip=(at-vec2(.023,1.515))/vec2(.012,.014);
          vec2 cheek=(at-vec2(.039,1.546))/vec2(.019,.023);
          vec2 arch=(at-vec2(.033,1.601))/vec2(.028,.008);
          float mouth=exp(-dot(lip,lip));
          float smile=exp(-dot(cheek,cheek));
          transformed.y+=front*((mouth+.55*smile)*expression.x+
            exp(-dot(arch,arch))*expression.y);
          transformed.x+=front*mouth*sign(position.x)*expression.z;
          transformed.z+=front*(.39*smile-.27*mouth)*expression.x;
        }`,
    )}`
  }
}

export function eyeProfile(geometry: T.BufferGeometry) {
  return profiles.get(geometry)
}

// 瞬きは閉じる方を速くする。回数と間隔は歩行周期から切り離し、並んで歩く人とずらす。
export function attention(seed: number) {
  const gaze = new T.Vector3(),
    movement = new T.Vector3()
  const offset = seed * 31.7
  const period = 4.2 + Math.sin(17.7 * seed + 0.62)
  const rest = 0.059 + 0.023 * Math.cos(13.7 * seed)
  const blink = (t: number) =>
    smoothstep(t, 0, 0.074) * (1 - smoothstep(t, 0.101, 0.229))
  function look(time: number, yaw: number, pitch: number, speaking = 0) {
    const clock = time + offset
    const cycle = (clock + 1.32) / period
    const t =
      clock +
      1.32 -
      (Math.floor(cycle) +
        0.32 +
        0.19 * Math.cos(Math.floor(cycle) * 3.7 + offset)) *
        period
    const closed = Math.max(
      blink(t),
      Math.floor(cycle) % 5 === 3 ? blink(t - 0.32) : 0,
    )
    // 案内を見上げるときは広く、手元を見るときは狭く開く。
    const opening =
      rest + 0.12 * Math.max(0, pitch) - 0.036 * Math.max(0, -pitch)
    // 虹彩の位置は角膜と共通のメートル単位。首の動きより先に視線を送る。
    const step = Math.floor(clock / 1.54)
    const jump = smoothstep(clock - step * 1.54, 0, 0.085)
    const drift = (f: number) =>
      lerp(Math.sin((step - 1) * f + offset), Math.sin(step * f + offset), jump)
    gaze.set(
      0.0017 * yaw + 0.00062 * drift(2.62) + 0.00015 * Math.sin(2.33 * clock),
      -0.0016 * pitch + 0.00034 * drift(4.43),
      lerp(opening, 1, closed),
    )
    const ease =
      0.5 + 0.5 * Math.sin(clock * 1.28 + 0.4 * Math.cos(clock * 0.76))
    movement.set(
      0.00078 * ease + 0.0011 * speaking + 0.00033 * closed,
      0.00041 * drift(1.49) - 0.00071 * closed - 0.00117 * pitch,
      0.00054 * ease + 0.00065 * speaking * Math.sin(time * 8),
    )
  }
  return { gaze, movement, look }
}
