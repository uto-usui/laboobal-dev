import * as T from 'three'

// 体型を合わせた衣服の外面までの距離を、高さ・左右の位置ごとに測る。
// 袖の動きで胸元が膨らまないよう、腕に追従する頂点は採らない。
export function luggageFits() {
  const cache = new Map<string, Map<T.BufferGeometry, T.BufferGeometry>>()
  function fit(root: T.Object3D, key: string, coat: boolean) {
    const bags: T.SkinnedMesh[] = []
    const clothes: T.SkinnedMesh[] = []
    root.traverse((m) => {
      if (!(m instanceof T.SkinnedMesh)) return
      if (m.name.startsWith('bag__')) bags.push(m)
      else if (
        /Outer|Shirt|Slacks|Skirt|Jeans|Tapered|Waistband|Bindings|Belt|Inset|Collar/.test(
          m.name,
        )
      )
        clothes.push(m)
    })
    const saved = cache.get(key)
    if (saved) {
      for (const m of bags) m.geometry = saved.get(m.geometry) ?? m.geometry
      return
    }
    const fitted = new Map<T.BufferGeometry, T.BufferGeometry>()
    cache.set(key, fitted)
    const rows = 55,
      columns = 38,
      step = 0.013
    const row = (y: number) => Math.round((y - 0.75) / step)
    // 胴の中心からの半径だと、肩にかかる紐の内側に袖山の厚みまで足される。
    // 紐を動かす前後方向に測り、背中と胸を別々に扱う。
    const column = (x: number) =>
      T.MathUtils.clamp(Math.round(Math.abs(x) / 0.006), 0, columns - 1)
    const chest = new Float32Array(rows * columns)
    const spine = new Float32Array(rows * columns)
    for (const m of clothes) {
      const { position, skinIndex } = m.geometry.attributes
      const arm = m.skeleton.bones.map((b) => /arm|hand/.test(b.name))
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i)
        if (y < 0.76 || y > 1.437 || arm[skinIndex.getX(i)]) continue
        const k = row(y) * columns + column(x)
        const envelope = z > 0 ? chest : spine
        envelope[k] = Math.max(envelope[k], Math.abs(z))
      }
    }
    // 表地、玉縁、留め金には同じ変位を使い、袋の厚さと縫い目を保つ。
    const shoulder = key.startsWith('bag/shoulder')
    const front = new Float32Array(rows).fill(-0.035),
      back = new Float32Array(rows).fill(-0.035)
    const cloth = bags.find((m) => m.name.endsWith('__BagCloth'))
    if (!cloth) return
    const pos = cloth.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      if (y < 0.8 || Math.abs(z) < 0.049 || y > 1.397) continue
      // リュックの脇ポケットと側面の細い紐を、荷物を背中から離す量に含めない。
      if (!shoulder && z < 0 && Math.abs(x) > 0.075) continue
      const r = row(y),
        c = column(x)
      const side = z > 0 ? front : back
      const envelope = z > 0 ? chest : spine
      const margin = shoulder && y < 1.04 ? 0.013 : 0.0035
      let depth = 0
      for (let k = Math.max(0, c - 1); k <= Math.min(columns - 1, c + 1); k++)
        depth = Math.max(depth, envelope[r * columns + k])
      if (!depth) continue
      side[r] = Math.max(side[r], Math.min(0.06, depth - Math.abs(z) + margin))
    }
    // 袋は一体で離し、肩に寄るにつれ補正を滑らかに弱める。
    if (shoulder) {
      const end = row(1.04)
      front.fill(Math.max(0, ...front.subarray(row(0.823), end)), 0, end)
    }
    for (const shifts of [front, back]) {
      for (let i = 1; i < rows; i++)
        shifts[i] = Math.max(shifts[i], shifts[i - 1] - 0.0065)
      for (let i = rows - 2; i >= 0; i--)
        shifts[i] = Math.max(shifts[i], shifts[i + 1] - 0.0065)
      const raw = shifts.slice()
      for (let i = 1; i < rows - 1; i++)
        shifts[i] = (raw[i - 1] + 2 * raw[i] + raw[i + 1]) * 0.25
    }
    const smooth = T.MathUtils.smoothstep
    for (const mesh of bags) {
      const copy = mesh.geometry.clone()
      const points = copy.attributes.position
      for (let i = 0; i < points.count; i++) {
        const y = points.getY(i),
          z = points.getZ(i)
        const r = T.MathUtils.clamp((y - 0.75) / step, 0, rows - 2)
        const j = Math.floor(r),
          shifts = z > 0 ? front : back
        const offset = T.MathUtils.lerp(shifts[j], shifts[j + 1], r - j)
        // コートの肩山を越す部分は上へ、脚が前に出るときに当たる袋の底は前へ逃がす。
        const hem =
          coat && shoulder && z > 0 ? 0.013 * (1 - smooth(y, 0.896, 1.06)) : 0
        if (coat) points.setY(i, y + 0.017 * smooth(y, 1.316, 1.416))
        points.setZ(
          i,
          z +
            Math.sign(z) *
              (offset + hem) *
              smooth(Math.abs(z), 0.004, 0.085) *
              (1 - smooth(y, 1.364, 1.426)),
        )
      }
      copy.computeBoundingBox()
      copy.computeBoundingSphere()
      fitted.set(mesh.geometry, copy)
      mesh.geometry = copy
    }
  }
  return {
    fit,
    dispose() {
      for (const parts of cache.values())
        for (const g of parts.values()) g.dispose()
      cache.clear()
    },
  }
}

// 胸側の帯から両縁の頂点を選ぶ。LOD は索引だけを替えるので頂点番号は維持される。
export function strapGrip(
  root: T.Object3D,
  pack: boolean,
  upper: T.Bone,
  lower: T.Bone,
  wrist: T.Bone,
) {
  const strap = root.getObjectByName(
    pack ? 'bag__backpack__BagCloth' : 'bag__shoulder__BagCloth',
  )
  if (!(strap instanceof T.SkinnedMesh)) return
  const anchor = new T.Vector3(),
    temp = new T.Vector3(),
    shoulder = new T.Vector3()
  const direction = new T.Vector3(),
    elbow = new T.Vector3(),
    pole = new T.Vector3()
  const current = new T.Vector3(),
    desired = new T.Vector3()
  const delta = new T.Quaternion(),
    base = new T.Quaternion(),
    frame = new T.Quaternion(),
    palm = new T.Quaternion()
  const handAngle = pack ? 0.93 : 0.48
  const bend = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(
      new T.Vector3(0, 0, -1),
      new T.Vector3(-Math.cos(handAngle), -Math.sin(handAngle), 0),
      new T.Vector3(-Math.sin(handAngle), Math.cos(handAngle), 0),
    ),
  )
  const a = lower.position.length(),
    b = wrist.position.length()
  let anchors: number[] | undefined
  const choose = () => {
    const pos = strap.geometry.attributes.position
    return [-1, 1].map((side) => {
      let best = Infinity,
        index = 0
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i)
        if (z < 0.07) continue
        const score =
          (pos.getX(i) -
            (pack ? -0.104 : 0.041) -
            side * (pack ? 0.022 : 0.016)) **
            2 +
          (pos.getY(i) - 1.248) ** 2
        if (score < best) {
          best = score
          index = i
        }
      }
      return index
    })
  }
  function point(
    bone: T.Bone,
    axis: T.Vector3,
    goal: T.Vector3,
    amount: number,
  ) {
    bone.getWorldQuaternion(frame)
    current.copy(axis).applyQuaternion(frame).normalize()
    delta.setFromUnitVectors(current, goal.normalize())
    bone.parent!.getWorldQuaternion(base)
    frame.premultiply(delta).premultiply(base.invert())
    bone.quaternion.slerp(frame, amount)
    bone.updateWorldMatrix(false, false)
  }
  return (amount: number) => {
    if (amount < 0.005) return
    anchors ??= choose()
    strap.getVertexPosition(anchors[0], anchor)
    strap.getVertexPosition(anchors[1], temp)
    anchor.lerp(temp, 0.5).applyMatrix4(strap.matrixWorld)
    root.getWorldQuaternion(base)
    palm.copy(base).multiply(bend)
    const scale = root.scale.x
    // 手首から曲げた指の内側までの距離を引き、肘は外側かつ下に残す。
    anchor.sub(
      temp
        .set(0.044, -0.133, 0.017)
        .applyQuaternion(palm)
        .multiplyScalar(scale),
    )
    upper.getWorldPosition(shoulder)
    direction.subVectors(anchor, shoulder).divideScalar(scale)
    const d = T.MathUtils.clamp(
      direction.length(),
      Math.abs(a - b) + 0.001,
      a + b - 0.001,
    )
    direction.normalize()
    pole.set(pack ? -0.39 : -0.54, -1, 0.24).applyQuaternion(base)
    pole.addScaledVector(direction, -pole.dot(direction)).normalize()
    const along = (a * a - b * b + d * d) / (2 * d)
    elbow
      .copy(direction)
      .multiplyScalar(along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
    point(upper, lower.position, elbow, amount)
    lower.getWorldPosition(temp)
    point(lower, wrist.position, desired.subVectors(anchor, temp), amount)
    lower.getWorldQuaternion(frame)
    wrist.quaternion.slerp(palm.premultiply(frame.invert()), amount)
    upper.updateWorldMatrix(false, true)
  }
}

// 持ち手と袋は手首に固定されている。袋だけをずらさず、腕を裾の外へ出す。
export function toteClearance(root: T.Object3D, arm: T.Bone, wrist: T.Bone) {
  let skirt = false
  root.traverse((m) => {
    if (m.name.endsWith('Skirt')) skirt = true
  })
  const offset = new T.Vector3(),
    parent = new T.Quaternion(),
    hand = new T.Quaternion(),
    local = new T.Euler()
  return () => {
    wrist.getWorldPosition(offset)
    root.worldToLocal(offset)
    // 裾の半幅に、袋の半幅と前後に振ったときの余裕を加えた値。
    const reach = skirt ? 0.303 : 0.261
    const extra = T.MathUtils.clamp((reach - offset.x) / 0.49, 0, 0.21)
    arm.rotateZ(extra)
    arm.updateWorldMatrix(false, true)
    // 腕を上げた分を手首で戻し、底が膝下へ振り込むのを抑える。
    root.getWorldQuaternion(parent).invert()
    local.setFromQuaternion(
      wrist.getWorldQuaternion(hand).premultiply(parent),
      'YXZ',
    )
    local.z = 0.068 + 0.16 * local.z
    local.x *= 0.46
    local.y = 0.31 + 0.39 * (local.y - 0.31)
    hand.setFromEuler(local).premultiply(parent.invert())
    wrist.parent!.getWorldQuaternion(parent).invert()
    wrist.quaternion.copy(hand.premultiply(parent))
    wrist.updateWorldMatrix(false, true)
  }
}
