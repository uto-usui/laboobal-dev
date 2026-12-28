import * as T from 'three'

// grow.py と合わせる値。
const origin = [0, 1.606, 0.036]
const reach = 0.18
const maxWidth = 0.012
const maxFlex = 1.1
// これより細い板は、丸みを付けても見えないので横に分けない。
const flat = 0.0048
const wisp = 6
// 今の髪の、頭皮に沿う下毛。束の番号が 8 の倍数で、144 枚ある。
const underCount = 144

const ease = (v: number) => {
  const t = Math.min(1, Math.max(0, v))
  return t * t * (3 - 2 * t)
}

/** 途中で切れたファイルを、組み立てる前に見つける。 */
export function checkCurves(buffer: ArrayBuffer) {
  const [count = 0, steps = 0] =
    buffer.byteLength < 8 ? [] : new Uint32Array(buffer, 0, 2)
  if (!count || steps < 2 || buffer.byteLength !== 8 + count * (steps * 6 + 12))
    throw new Error('髪のファイルが壊れています')
  return buffer
}

function unpack(buffer: ArrayBuffer) {
  const [count, steps] = new Uint32Array(buffer, 0, 2)
  let offset = 8
  const take = (length: number) => {
    const part = new Uint8Array(buffer, offset, length)
    offset += length
    return part
  }
  const deltas = new Int16Array(buffer, offset, count * steps * 3)
  offset += deltas.byteLength
  const paths = new Float32Array(count * steps * 3)
  for (let axis = 0; axis < 3; axis++)
    for (let i = 0; i < count; i++) {
      let sum = 0
      for (let s = 0; s < steps; s++) {
        sum += deltas[(s * 3 + axis) * count + i]
        paths[(i * steps + s) * 3 + axis] = (sum / 32767) * reach + origin[axis]
      }
    }
  const faces = new Int8Array(buffer, offset, count * 6)
  offset += faces.byteLength
  return {
    count,
    steps,
    paths,
    // 根元、中ほど、毛先の面の向き。
    up(i: number, key: number, target: T.Vector3) {
      const x = faces[key * 2 * count + i] / 127
      const y = faces[(key * 2 + 1) * count + i] / 127
      const z = 1 - Math.abs(x) - Math.abs(y)
      if (z >= 0) return target.set(x, y, z).normalize()
      return target
        .set(
          (1 - Math.abs(y)) * (x < 0 ? -1 : 1),
          (1 - Math.abs(x)) * (y < 0 ? -1 : 1),
          z,
        )
        .normalize()
    },
    width: take(count),
    tile: take(count),
    arch: take(count),
    flex: take(count),
    phase: take(count),
    neck: take(count),
  }
}

/** 板 1 枚ごとの曲線を頂点に広げ、今の髪の下毛とつなげる。 */
export function hairGeometry(buffer: ArrayBuffer, mesh: T.SkinnedMesh) {
  const cards = unpack(buffer)
  const { count, steps, paths } = cards
  const old = mesh.geometry
  const { position, normal, tangent, uv, skinIndex, skinWeight } =
    old.attributes
  const bundle = old.getAttribute('_bundle')
  const under: number[] = []
  const place = new Map<number, number>()
  for (let i = 0; i < bundle.count; i++) {
    const id = bundle.getX(i)
    if (id % 8 || id >= underCount * 8) continue
    place.set(i, under.length)
    under.push(i)
  }
  const columns = Array.from(cards.width, (w) =>
    (w / 255) * maxWidth < flat ? 2 : 3,
  )
  const total = under.length + steps * columns.reduce((sum, n) => sum + n, 0)
  const data = {
    position: new Float32Array(total * 3),
    normal: new Float32Array(total * 3),
    tangent: new Float32Array(total * 4),
    uv: new Float32Array(total * 2),
    skinIndex: new Uint8Array(total * 4),
    skinWeight: new Float32Array(total * 4),
    _bundle: new Float32Array(total),
    // 根元から見た位置。曲げても長さを保つために使う。
    _stem: new Float32Array(total * 3),
    // 曲がりやすさ、束ごとの位相、1〜3 本の毛かどうか。
    _bend: new Float32Array(total * 3),
  }
  const index: number[] = []
  under.forEach((from, to) => {
    for (let k = 0; k < 4; k++) {
      if (k < 3) {
        data.position[to * 3 + k] = position.getComponent(from, k)
        data.normal[to * 3 + k] = normal.getComponent(from, k)
      }
      if (k < 2) data.uv[to * 2 + k] = uv.getComponent(from, k)
      data.tangent[to * 4 + k] = tangent.getComponent(from, k)
      data.skinIndex[to * 4 + k] = skinIndex.getComponent(from, k)
      data.skinWeight[to * 4 + k] = skinWeight.getComponent(from, k)
    }
    data._bundle[to] = bundle.getX(from)
  })
  const triangles = old.index!
  for (let i = 0; i < triangles.count; i += 3) {
    const a = place.get(triangles.getX(i))
    if (a === undefined) continue
    index.push(
      a,
      place.get(triangles.getX(i + 1))!,
      place.get(triangles.getX(i + 2))!,
    )
  }
  const bone = (name: string) =>
    mesh.skeleton.bones.findIndex((b) => b.name === name)
  const head = bone('head'),
    neck = bone('neck_01')
  const points = Array.from({ length: steps }, () => new T.Vector3())
  const keys = [0, 1, 2].map(() => new T.Vector3())
  const forward = new T.Vector3(),
    side = new T.Vector3(),
    up = new T.Vector3(),
    face = new T.Vector3(),
    n = new T.Vector3(),
    t = new T.Vector3(),
    turned = new T.Vector3(),
    p = new T.Vector3()
  // 下毛の番号と重ならないように、8 の倍数を飛ばして振る。
  let id = 0,
    base = under.length
  for (let i = 0; i < count; i++) {
    if (id < underCount * 8 && id % 8 === 0) id++
    points.forEach((v, s) => v.fromArray(paths, (i * steps + s) * 3))
    keys.forEach((v, k) => cards.up(i, k, v))
    const tile = cards.tile[i] >> 2,
      quarter = cards.tile[i] & 3
    const fly = tile === wisp
    const width = (cards.width[i] / 255) * maxWidth
    const arch = cards.arch[i] / 255
    const flex = (cards.flex[i] / 255) * maxFlex
    const across = columns[i]
    for (let s = 0; s < steps; s++) {
      const along = s / (steps - 1)
      forward
        .subVectors(
          points[Math.min(steps - 1, s + 1)],
          points[Math.max(0, s - 1)],
        )
        .normalize()
      const half = along * 2
      up.lerpVectors(
        keys[Math.min(1, Math.floor(half))],
        keys[Math.min(2, Math.floor(half) + 1)],
        half >= 2 ? 1 : half % 1,
      ).normalize()
      side.crossVectors(forward, up).normalize()
      face.crossVectors(side, forward)
      // 太い板の毛先の形は画像で決める。板まで細くすると、どの束の先も同じようにとがる。
      // 細い板は前から先端が見えるので、板も絞る。
      const w =
        (width *
          (1 - (across < 3 && !fly ? 0.62 : 0.16) * along ** 1.5) *
          (fly ? 1 : 0.3 + 0.7 * ease(along / 0.3))) /
        2
      for (let c = 0; c < across; c++) {
        const lean = (c / (across - 1)) * 2 - 1
        const v = base + s * across + c
        p.copy(points[s])
          .addScaledVector(side, lean * w)
          .addScaledVector(face, -lean * lean * w * arch)
        n.copy(up)
          .addScaledVector(face, 0.35)
          .addScaledVector(side, lean * 0.38)
          .normalize()
        t.copy(side).addScaledVector(n, -side.dot(n)).normalize()
        p.toArray(data.position, v * 3)
        n.toArray(data.normal, v * 3)
        t.toArray(data.tangent, v * 4)
        // つやの計算は、従法線の逆を根元から毛先への向きとして読む。
        data.tangent[v * 4 + 3] = -Math.sign(
          turned.crossVectors(n, t).dot(forward),
        )
        const inTile = (lean + 1) / 2
        data.uv[v * 2] =
          (tile +
            (fly
              ? (quarter + 0.06 + 0.88 * inTile) / 4
              : 0.012 + 0.976 * inTile)) /
          8
        data.uv[v * 2 + 1] = 1 - (0.004 + 0.981 * along)
        const lower = cards.neck[i] / 255
        data.skinIndex[v * 4] = head
        data.skinIndex[v * 4 + 1] = neck
        data.skinWeight[v * 4] = 1 - lower
        data.skinWeight[v * 4 + 1] = lower
        data._bundle[v] = id
        p.sub(points[0]).toArray(data._stem, v * 3)
        data._bend[v * 3] = flex * along ** 1.6
        data._bend[v * 3 + 1] = cards.phase[i] / 255
        data._bend[v * 3 + 2] = Number(fly)
      }
      if (!s) continue
      for (let c = 0; c < across - 1; c++) {
        const b = base + s * across + c,
          a = b - across
        index.push(a, a + 1, b + 1, a, b + 1, b)
      }
    }
    base += steps * across
    id++
  }
  const geometry = new T.BufferGeometry()
  const sizes = { uv: 2, tangent: 4, skinIndex: 4, skinWeight: 4, _bundle: 1 }
  for (const [name, values] of Object.entries(data))
    geometry.setAttribute(
      name,
      new T.BufferAttribute(values, sizes[name as keyof typeof sizes] ?? 3),
    )
  geometry.setIndex(index)
  return geometry
}
