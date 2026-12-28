import * as T from 'three'
import type { HeroOptions } from '../hero'
import type { Clip } from '../types'
import { decode, type Info, type Library } from './library'
import { push } from './push'

const files = import.meta.glob<string>(['./cloth.bin', './cloth.json'], {
  query: '?url',
  import: 'default',
})
const width = 256
// 布の無い動きへ移るとき、骨だけに付いた形へ戻すまでの秒数。
const fade = 0.4
const dt = 1 / 60

const isJacket = (o: T.Object3D): o is T.SkinnedMesh =>
  o instanceof T.SkinnedMesh && o.name.split('__').at(-1) === 'Outer'

async function load() {
  const [bin, json] = [files['./cloth.bin'], files['./cloth.json']]
  if (!bin || !json) return
  const [data, info] = await Promise.all(
    [bin, json].map(async (url) => fetch(await url())),
  )
  if (!data.ok || !info.ok) throw Error('布の動きを読み込めませんでした')
  return decode(await data.arrayBuffer(), (await info.json()) as Info)
}

// 表示用の頂点を、粗い布の三角形に結ぶ値。
function bind(root: T.Object3D, library: Library) {
  root.traverse((o) => {
    if (!isJacket(o) || o.geometry.hasAttribute('clothAt')) return
    if (o.geometry.getAttribute('position').count * 3 !== library.bind.length)
      throw Error('上着の頂点と布の対応が合いません')
    o.geometry.setAttribute(
      'clothAt',
      new T.BufferAttribute(library.bind, 3, false),
    )
    o.geometry.setAttribute(
      'clothShare',
      new T.BufferAttribute(library.share, 2, true),
    )
  })
}

function surface(library: Library) {
  const rows = Math.ceil(library.verts / width)
  // 上から順に、差、動いたあとの法線、初期姿勢の法線。
  const texels = new Float32Array(width * rows * 3 * 4)
  const map = new T.DataTexture(
    texels,
    width,
    rows * 3,
    T.RGBAFormat,
    T.FloatType,
  )
  const shape = new Float32Array(library.verts * 3)
  const normal = new Float32Array(library.verts * 3)
  const write = (values: Float32Array, block: number) => {
    const at = block * width * rows * 4
    for (let i = 0, j = at; i < values.length; i += 3, j += 4) {
      texels[j] = values[i]
      texels[j + 1] = values[i + 1]
      texels[j + 2] = values[i + 2]
    }
  }
  library.normals(null, normal)
  write(normal, 1)
  write(normal, 2)
  map.needsUpdate = true
  return {
    draw(
      coef: Float32Array,
      amount: number,
      fix?: (shape: Float32Array, amount: number) => void,
    ) {
      library.shape(coef, amount, shape)
      if (amount > 0) fix?.(shape, amount)
      library.normals(shape, normal)
      write(shape, 0)
      write(normal, 1)
      map.needsUpdate = true
    },
    patch: {
      key: 'cloth',
      apply(program: T.WebGLProgramParametersWithUniforms) {
        program.uniforms.clothMap = { value: map }
        program.vertexShader =
          `
          uniform highp sampler2D clothMap;
          attribute vec3 clothAt;
          attribute vec2 clothShare;
          vec3 clothRead(int block){
            vec3 w=vec3(1.-clothShare.x-clothShare.y,clothShare);
            ivec3 i=ivec3(clothAt+.5);
            int y=block*${rows};
            return texelFetch(clothMap,ivec2(i.x%${width},y+i.x/${width}),0).xyz*w.x
              +texelFetch(clothMap,ivec2(i.y%${width},y+i.y/${width}),0).xyz*w.y
              +texelFetch(clothMap,ivec2(i.z%${width},y+i.z/${width}),0).xyz*w.z;
          }
          vec3 clothTurn(vec3 v,vec3 a,vec3 b){
            vec3 c=cross(a,b);
            float d=dot(a,b);
            return v*d+cross(c,v)+c*dot(c,v)/max(1.+d,.05);
          }
        ` +
          program.vertexShader
            .replace(
              '#include <beginnormal_vertex>',
              `
            #include <beginnormal_vertex>
            {
              vec3 a=normalize(clothRead(2)),b=normalize(clothRead(1));
              objectNormal=clothTurn(objectNormal,a,b);
              #ifdef USE_TANGENT
                objectTangent=clothTurn(objectTangent,a,b);
              #endif
            }
          `,
            )
            .replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\ntransformed+=clothRead(0);',
            )
      },
    },
  }
}

export async function setup(): Promise<
  Pick<HeroOptions, 'prepare' | 'cloth' | 'view' | 'vertex'>
> {
  const library = await load()
  if (!library) return {}
  const { components } = library
  const skin = surface(library)
  const target = new Float32Array(components)
  // 切り替わった瞬間に画面に出ていた形と、新しい収録の形の差。骨の差と同じ割合で消す。
  const rest = new Float32Array(components)
  let last = new Float32Array(components),
    now = new Float32Array(components)
  const mixed = new Float32Array(components)
  let amounts = [0, 0]
  let shown: Clip | null = null
  let from = 0,
    mixing = 1,
    leaving = 0
  let fix: ReturnType<typeof push> | undefined
  let drawn = -1,
    tick = 0,
    at = 1

  return {
    prepare: (root) => bind(root, library),
    cloth(frame, rig) {
      if (!fix) {
        for (const mesh of rig.materials.keys())
          if (isJacket(mesh)) {
            mesh.onBeforeRender = paint
            fix = push(library, mesh)
          }
      }
      tick++
      ;[last, now] = [now, last]
      const clip = frame.fallback ? null : frame.current
      const ready =
        clip !== null && library.read(clip.id, clip.mirrored, clip.time, target)
      const step = dt / fade
      let amount = Math.min(1, amounts[1] + step)
      if (!ready) {
        if (shown) leaving = amounts[1]
        // 今の足運びへ移る間は、骨と同じ割合で戻す。
        amount = frame.fallback
          ? Math.min(amounts[1], leaving * (1 - frame.blend))
          : Math.max(0, amounts[1] - step)
      }
      amounts = [amounts[1], amount]
      const again = frame.blend < mixing
      mixing = frame.blend
      if (!clip || !ready) {
        now.set(last)
        shown = null
        return
      }
      // 混ぜ終わる前に次へ切り替わると、blend が小さい値に戻る。
      const same =
        !again &&
        shown?.id === clip.id &&
        shown.mirrored === clip.mirrored &&
        Math.abs(clip.time - shown.time - clip.rate * dt) < 0.05
      if (!same) {
        // 骨だけの形から戻るときは、amount が 0 から増えるので差を持たなくてよい。
        const start = amounts[0] > 0
        for (let k = 0; k < components; k++)
          rest[k] = start ? last[k] - target[k] : 0
        from = Math.min(frame.blend, 0.99)
      }
      shown = { ...clip }
      const left = Math.max(0, (1 - frame.blend) / (1 - from))
      for (let k = 0; k < components; k++)
        now[k] = target[k] + rest[k] * Math.min(1, left)
    },
    // 形を求めるのは描くときだけにし、ここでは時刻を受け取る。
    view(t) {
      at = t
    },
    vertex: (mesh) => (isJacket(mesh) ? skin.patch : undefined),
  }

  function paint() {
    // 影、反射、画面で同じ形を使うので、1 回の描画では 1 度だけ求める。
    if (drawn === tick + at) return
    drawn = tick + at
    for (let k = 0; k < components; k++)
      mixed[k] = last[k] + (now[k] - last[k]) * at
    skin.draw(mixed, amounts[0] + (amounts[1] - amounts[0]) * at, fix)
  }
}
