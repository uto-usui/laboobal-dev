import * as T from 'three'
import { loadBuffer } from './decoder'
import { hairShadow } from './face-material'
import { loadPassengerRig } from './passenger'
import { catalog, slots, type Outfit, type Part, type Slot } from './outfit'
import { luggageFits } from './luggage'
import { bodyShape } from './shape'

function baseSlot(name: string): Slot {
  switch (name) {
    case 'HairCards':
      return 'hair'
    case 'Shirt':
    case 'Collar':
    case 'Pearl':
    case 'Buttonholes':
      return 'top'
    case 'Buckle':
    case 'Slacks':
    case 'Belt':
      return 'bottom'
    case 'Oxfords':
    case 'Soles':
    case 'Laces':
      return 'shoes'
    default:
      return 'face'
  }
}

async function get(url: URL) {
  const result = await fetch(url)
  if (!result.ok) throw new Error(`${result.status} ${url.pathname}`)
  return result
}

// GLB 内の骨番号が違っても、頂点に記録した順番でこの人の骨を参照させる。
function attachPart(root: T.Object3D, scene: T.Group) {
  const bindings = new Map<T.Skeleton, T.Skeleton>()
  scene.traverse((source) => {
    if (!(source instanceof T.SkinnedMesh)) return
    const mesh = source.clone()
    let skeleton = bindings.get(source.skeleton)
    if (!skeleton) {
      const bones = source.skeleton.bones.map((bone: T.Bone) => {
        const target = root.getObjectByName(bone.name)
        if (!(target instanceof T.Bone))
          throw new Error(`Missing joint ${bone.name}`)
        return target
      })
      skeleton = new T.Skeleton(bones, source.skeleton.boneInverses)
      bindings.set(source.skeleton, skeleton)
    }
    mesh.bind(skeleton, source.bindMatrix)
    root.add(mesh)
  })
}

export async function loadWardrobe(
  index: URL | Part[],
  resolve?: (path: string) => URL,
) {
  const parts = catalog(
    index instanceof URL
      ? ((await (await get(index)).json()) as Part[])
      : index,
  )
  function resource(file: string) {
    if (index instanceof URL) return new URL(file, index)
    if (!resolve) throw new Error('Missing asset resolver')
    return resolve(file)
  }
  const rig = await loadPassengerRig()
  const scenes = new Map<string, T.Group>()
  const shapes = new Map<string, ReturnType<typeof bodyShape>>()
  const bags = luggageFits()
  const pending = new Map<string, Promise<void>>()
  let disposed = false
  async function load(part: Part, file: string) {
    if (part.slot === 'shape') {
      if (!part.grid) throw new Error(`Missing grid: ${part.id}`)
      const buffer = await loadBuffer(resource(file).href)
      // Blender の確認画面は未圧縮の格子も読む。
      const data = !part.grid.compression
        ? buffer
        : await new Response(
            new Blob([buffer])
              .stream()
              .pipeThrough(new DecompressionStream('gzip')),
          ).arrayBuffer()
      if (!disposed)
        shapes.set(file, bodyShape(part.grid, new Float32Array(data)))
    } else {
      const { scene } = await rig.model(resource(file).href)
      rig.register(scene)
      scenes.set(file, scene)
    }
  }
  // 使う組み合わせが決まった時点で読み込む。描画ループ内では通信しない。
  async function prepare(outfits: Outfit[]) {
    if (disposed) throw new Error('Wardrobe disposed')
    const requests = new Set<Promise<void>>()
    for (const outfit of outfits)
      for (const slot of slots) {
        const part = outfit[slot],
          file = part.file
        if (!file) continue
        if (!pending.has(file))
          pending.set(
            file,
            load(part, file).catch((error) => {
              pending.delete(file)
              throw error
            }),
          )
        requests.add(pending.get(file)!)
      }
    await Promise.all(requests)
  }
  function create(outfit: Outfit, seed = 0, fitting?: (() => void)[]) {
    if (disposed) throw new Error('Wardrobe disposed')
    const scale = (outfit.shape.height ?? 1.7) / 1.7
    const shape = outfit.shape.file ? shapes.get(outfit.shape.file) : undefined
    for (const slot of slots) {
      const file = outfit[slot].file
      if (file && !(slot === 'shape' ? shape : scenes.has(file)))
        throw new Error(`Call prepare before creating ${file}`)
    }
    const person = rig.create(seed, {
      scale,
      grip: outfit.bag.grip,
      posture: outfit.shape.posture,
      coat: outfit.top.category === 'coat',
      strap:
        outfit.bag.id === 'bag/backpack'
          ? 'both'
          : outfit.bag.id === 'bag/shoulder'
            ? 'r'
            : undefined,
      attach(root) {
        // 顎を下げた分だけ襟に近づかないよう、首を伸ばす。頭の骨を動かすと、
        // 顔と着せ替えた髪が一緒に上がり、肩から下は元の位置に残る。
        const rise =
          outfit.face.id === 'face/round'
            ? 0.016
            : outfit.face.id === 'face/base'
              ? 0.008
              : 0
        if (rise) root.getObjectByName('head')!.position.y += rise
        const remove: T.SkinnedMesh[] = []
        root.traverse((obj) => {
          if (obj instanceof T.SkinnedMesh && outfit[baseSlot(obj.name)].file)
            remove.push(obj)
        })
        for (const obj of remove) obj.removeFromParent()
        for (const slot of slots) {
          const file = outfit[slot].file
          if (slot !== 'shape' && file) attachPart(root, scenes.get(file)!)
        }
        // 顔部品の Skin が手も含む。半袖・ブラウスの腕も同じ画像と肌色を使う。
        const skin =
          root.getObjectByProperty('name', 'Skin') ??
          root.getObjectByName(`${outfit.face.id.replace('/', '__')}__Skin`)
        if (skin instanceof T.SkinnedMesh) {
          root.traverse((obj) => {
            if (obj instanceof T.SkinnedMesh && obj.name.endsWith('__Forearms'))
              obj.material = skin.material
          })
        }
        if (shape)
          root.traverse((obj) => {
            if (!(obj instanceof T.SkinnedMesh)) return
            const fit = () => {
              obj.geometry = shape.apply(obj.geometry)
            }
            // 単体の確認画面ではすぐに着せ、駅では受け取った部品を順に変形する。
            if (fitting) fitting.push(fit)
            else fit()
          })
        if (
          outfit.bag.id === 'bag/shoulder' ||
          outfit.bag.id === 'bag/backpack'
        ) {
          const key = [
            outfit.bag.id,
            outfit.shape.id,
            outfit.top.id,
            outfit.bottom.id,
          ].join(':')
          const fit = () => bags.fit(root, key, outfit.top.category === 'coat')
          if (fitting) fitting.push(fit)
          else fit()
        }
      },
    })
    // 各人の材質が複製されるのは rig.create の中。色を決めるのはその後。
    const tint = new Set(outfit.top.tint)
    const color = new T.Color(outfit.color)
    const variation = outfit.pigment
    const skin = new T.Color(
      1 + 0.073 * variation,
      1 + 0.1 * variation,
      1 + 0.12 * variation,
    )
    const gray =
      outfit.hair.id === 'hair/salt-pepper' ||
      outfit.hair.id === 'hair/thinning'
    const age = outfit.face.age === 'older'
    const hair = age
      ? new T.Color(0.98, 1.05, 1.16).multiplyScalar(1 + 0.24 * variation)
      : new T.Color(
          1.12 + 0.43 * variation,
          0.93 + 0.22 * variation,
          0.88 + 0.13 * variation,
        )
    const silver = gray
      ? 1.14 + 0.21 * variation
      : age
        ? 0.42 + 0.21 * variation
        : 0
    let fringe: Float32Array | undefined
    const skinMaterials = new Set<T.MeshStandardMaterial>()
    person.root.traverse((obj) => {
      if (!(obj instanceof T.SkinnedMesh)) return
      const mat = obj.material
      if (tint.has(mat.name)) mat.color.multiply(color)
      // 首、腕と指も顔と同じ肌色。白髪の分量は、髪色とは別に決める。
      if (mat.name === 'Skin') skinMaterials.add(mat)
      if (mat.name === 'HairCards') {
        mat.color.multiply(hair)
        mat.userData.silver = silver
        fringe = hairShadow(obj.geometry)
      }
    })
    for (const mat of skinMaterials) {
      mat.color.multiply(skin)
      mat.userData.fringe = fringe
    }
    return person
  }
  return {
    base: () => rig.create(),
    parts,
    prepare,
    create,
    async dispose() {
      disposed = true
      await Promise.allSettled(pending.values())
      for (const field of shapes.values()) field.dispose()
      bags.dispose()
      rig.dispose()
      shapes.clear()
      scenes.clear()
      pending.clear()
    },
  }
}
