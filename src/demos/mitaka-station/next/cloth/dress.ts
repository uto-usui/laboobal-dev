import * as T from 'three'
import type { HeroOptions } from '../hero'
import type { Clip } from '../types'
import { decode, type Info, type Library } from './library'
import { clearShirt, reachIn } from './shirt'
import { wear } from './wear'

export type File = () => Promise<string>
const width = 256
// 布の無い動きへ移るとき、骨だけに付いた形へ戻すまでの秒数。
const fade = 0.4
const dt = 1 / 60

async function load(files: [File, File]) {
  const [data, info] = await Promise.all(
    files.map(async (url) => fetch(await url())),
  )
  if (!data.ok || !info.ok) throw Error('布の動きを読み込めませんでした')
  return decode(await unzip(data), (await info.json()) as Info)
}

// 配信側が Content-Encoding を付けると、ブラウザが先に展開する。先頭が 1f 8b のときだけ展開する。
async function unzip(response: Response) {
  const buffer = await response.arrayBuffer()
  const head = new Uint8Array(buffer, 0, 2)
  if (head[0] !== 0x1f || head[1] !== 0x8b) return buffer
  return new Response(
    new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
}

type Own = (o: T.Object3D) => o is T.SkinnedMesh
const named =
  (name: string): Own =>
  (o): o is T.SkinnedMesh =>
    o instanceof T.SkinnedMesh && o.name.split('__').at(-1) === name

// 表示用の頂点を、粗い布の三角形に結ぶ値。restThickness の服では、初期姿勢での三角形からの隔たりも持つ。
function bind(root: T.Object3D, library: Library, own: Own) {
  root.traverse((o) => {
    if (!own(o) || o.geometry.hasAttribute('clothAt')) return
    const at = o.geometry.getAttribute('position')
    if (at.count * 3 !== library.bind.length)
      throw Error(`${o.name} の頂点と布の対応が合いません`)
    if (library.restThickness)
      o.geometry.setAttribute('clothAway', thickness(at, library))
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

function thickness(
  at: T.BufferAttribute | T.InterleavedBufferAttribute,
  { bind, share, rest }: Library,
) {
  const away = new Float32Array(at.count * 3)
  for (let i = 0; i < at.count; i++) {
    const u = share[i * 2] / 65535,
      v = share[i * 2 + 1] / 65535
    for (let c = 0; c < 3; c++)
      away[i * 3 + c] =
        at.getComponent(i, c) -
        rest[bind[i * 3] * 3 + c] * (1 - u - v) -
        rest[bind[i * 3 + 1] * 3 + c] * u -
        rest[bind[i * 3 + 2] * 3 + c] * v
  }
  return new T.BufferAttribute(away, 3)
}

function surface(library: Library) {
  const { restThickness } = library
  const rows = Math.ceil(library.verts / width)
  // 上から順に、骨だけで動かした位置とその法線、布の位置とその法線。
  const texels = new Float32Array(width * rows * 4 * 4)
  const map = new T.DataTexture(
    texels,
    width,
    rows * 4,
    T.RGBAFormat,
    T.FloatType,
  )
  // 布が効いている間だけ 1。0 の間は、骨だけで動く今の上着のまま描く。
  const live = { value: 0 },
    share = { value: 0 }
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
  return {
    draw(
      coef: Float32Array,
      amount: number,
      clear: number,
      body: ReturnType<typeof wear>,
      clean?: (shape: Float32Array) => void,
    ) {
      live.value = amount > 0 || clear > 0 ? 1 : 0
      if (!live.value) return
      share.value = amount
      library.shape(coef, amount, shape)
      clean?.(shape)
      body.update(shape, amount, clear)
      write(body.plain, 0)
      library.normals(body.plain, normal)
      write(normal, 1)
      write(body.moved, 2)
      library.normals(body.moved, normal)
      write(normal, 3)
      map.needsUpdate = true
    },
    patch: {
      // 頂点の数がシェーダーの文字列に入るので、服ごとに分ける。
      key: `cloth-${rows}${restThickness ? '-rest' : ''}`,
      apply(program: T.WebGLProgramParametersWithUniforms) {
        program.uniforms.clothMap = { value: map }
        program.uniforms.clothLive = live
        program.uniforms.clothAmount = share
        program.vertexShader =
          `
          uniform highp sampler2D clothMap;
          uniform float clothLive,clothAmount;
          attribute vec3 clothAt${restThickness ? ',clothAway' : ''};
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
              '#include <skinnormal_vertex>',
              `
            #include <skinnormal_vertex>
            if(clothLive>0.){
              vec3 a=normalize(clothRead(1)),b=normalize(clothRead(3));
              objectNormal=clothTurn(objectNormal,a,b);
              #ifdef USE_TANGENT
                objectTangent=clothTurn(objectTangent,a,b);
              #endif
            }
          `,
            )
            // 骨だけで動かした形から厚みを取ると、上着では裾の折り返しの重なりまで写るので、布が効くほど初期姿勢から取る。
            // 布の厚みも面の向きに合わせて回す。袖口のリブのように粗い布の端より先にある頂点では、
            // 法線の小さな揺れが大きなずれになるので、離れるほど回さない。
            .replace(
              '#include <skinning_vertex>',
              `
            #include <skinning_vertex>
            if(clothLive>0.){
              vec3 a=normalize(clothRead(1)),b=normalize(clothRead(3));
              vec3 off=transformed-clothRead(0);
              ${
                restThickness
                  ? `
              vec4 away=bindMatrix*vec4(clothAway,0.);
              away=boneMatX*away*skinWeight.x+boneMatY*away*skinWeight.y
                +boneMatZ*away*skinWeight.z+boneMatW*away*skinWeight.w;
              off=mix(off,(bindMatrixInverse*away).xyz,clothAmount);`
                  : ''
              }
              float turned=1.-smoothstep(.012,.03,length(off));
              transformed=clothRead(2)+mix(off,clothTurn(off,a,b),turned);
            }
          `,
            )
        // 布が細かく折れた所では、頂点の法線が見えている面の裏を向き、日の当たらない側に明るい斑が出る。
        // 面の実際の向きで折り返して、表へ戻す。
        program.fragmentShader =
          'uniform float clothLive;\n' +
          program.fragmentShader.replace(
            '#include <normal_fragment_maps>',
            `
            #include <normal_fragment_maps>
            if(clothLive>0.){
              vec3 face=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
              face*=dot(face,vViewPosition)<0.?-1.:1.;
              normal-=2.*min(0.,dot(normal,face))*face;
            }
          `,
          )
      },
    },
  }
}

// 1 枚の服を、計算した布で動かす。name は hero.glb のメッシュの名前、files は pack.py が書き出した 2 つのファイル、
// under は中に着ている服のメッシュの名前。
export async function dress(
  name: string,
  files: [File, File],
  under?: string,
): Promise<
  Pick<HeroOptions, 'prepare' | 'cloth' | 'view' | 'vertex'> | undefined
> {
  const library = await load(files).catch((error: unknown) => {
    // 布が無くても、骨だけで動く服のまま歩ける。
    console.error(`${name} を布の動きを使わずに描きます`, error)
    return undefined
  })
  if (!library) return
  const own = named(name)
  const { components } = library
  const skin = surface(library)
  const target = new Float32Array(components)
  // 切り替わった瞬間に画面に出ていた形と、新しい収録の形の差。骨の差と同じ割合で消す。
  const rest = new Float32Array(components)
  let last = new Float32Array(components),
    now = new Float32Array(components)
  const mixed = new Float32Array(components)
  let amounts = [0, 0],
    clears = [0, 0]
  let shown: Clip | null = null
  let from = 0,
    mixing = 1
  // 今の足運びへ移り始めたときの、布と押し出しの割合。
  let leaving: [number, number] | null = null
  let body: ReturnType<typeof wear> | undefined
  let clean: ReturnType<typeof clearShirt> | undefined,
    arms: ReturnType<typeof reachIn> | undefined
  let drawn = -1,
    tick = 0,
    at = 1

  return {
    prepare(root) {
      bind(root, library, own)
      root.traverse((o) => {
        if (under && !clean && named(under)(o))
          clean = clearShirt(o.geometry.getAttribute('position'), library)
      })
    },
    cloth(frame, rig) {
      if (!body) {
        for (const mesh of rig.materials.keys())
          if (own(mesh)) {
            mesh.onBeforeRender = paint
            body = wear(library, mesh)
            if (clean) arms = reachIn(mesh)
          }
      }
      tick++
      ;[last, now] = [now, last]
      const clip = frame.fallback ? null : frame.current
      const ready =
        clip !== null && library.read(clip.id, clip.mirrored, clip.time, target)
      const step = dt / fade
      let amount = amounts[1] + (ready ? step : -step),
        clear = clears[1] + step * 3
      if (frame.fallback) {
        // 骨と同じ割合で戻す。走りと階段では腿が高く上がり、押し出すと前身頃が膨らむので、押し出しは早く弱める。
        leaving ??= [amounts[1], clears[1]]
        const left = 1 - frame.blend
        amount = Math.min(amounts[1], leaving[0] * left)
        clear = Math.min(clears[1], leaving[1] * left * left)
      } else leaving = null
      amounts = [amounts[1], Math.min(1, Math.max(0, amount))]
      clears = [clears[1], Math.min(1, clear)]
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
    vertex: (mesh) => (own(mesh) ? skin.patch : undefined),
  }

  function paint() {
    // 影、反射、画面で同じ形を使うので、1 回の描画では 1 度だけ求める。
    if (!body || drawn === tick + at) return
    drawn = tick + at
    for (let k = 0; k < components; k++)
      mixed[k] = last[k] + (now[k] - last[k]) * at
    const mix = ([a, b]: number[]) => a + (b - a) * at
    skin.draw(mixed, mix(amounts), mix(clears), body, (shape) => {
      if (clean && arms) clean(shape, arms())
    })
  }
}
