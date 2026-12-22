// 4 月中旬の服装の目安。分類は一番外に見える服で決める。
export const distribution = {
  light: 32,
  shirt: 21,
  suit: 18,
  knit: 14,
  coat: 9,
  blazer: 6,
} as const
export type Category = keyof typeof distribution
export const slots = [
  'shape',
  'face',
  'hair',
  'top',
  'bottom',
  'shoes',
  'bag',
] as const
export type Slot = (typeof slots)[number]
type Triple = [number, number, number]
export interface Grip {
  side: 'l' | 'r'
  upperarm: Triple
  lowerarm: Triple
  hand: Triple
}
export interface Grid {
  compression?: 'gzip'
  lower: Triple
  upper: Triple
  count: Triple
}
export type Posture = Partial<
  Record<'spine_01' | 'spine_02' | 'spine_03' | 'neck_01' | 'head', number>
>
export interface Part {
  posture?: Posture
  id: string
  slot: Slot
  file?: string
  fitFace?: string
  variantOf?: string
  category?: Category
  sex?: 'f' | 'm'
  age?: 'adult' | 'older'
  height?: number
  grid?: Grid
  grip?: Grip
  tint?: string[]
  exclude?: string[]
}
export type Outfit = Record<Slot, Part> & { color: number; pigment: number }
const stock: Part[] = [
  { slot: 'shape', id: 'shape/standard', sex: 'm', age: 'adult', height: 1.7 },
  { slot: 'face', id: 'face/base', sex: 'm', age: 'adult' },
  { slot: 'hair', id: 'hair/base', sex: 'm' },
  {
    slot: 'top',
    id: 'top/base',
    category: 'shirt',
    tint: ['Poplin', 'Cotton'],
  },
  { slot: 'bottom', id: 'bottom/base' },
  { slot: 'shoes', id: 'shoes/base' },
  { slot: 'bag', id: 'bag/none' },
]
export function catalog(extra: Part[]) {
  const result = new Map<string, Part>()
  for (const item of [...stock, ...extra]) {
    if (!slots.includes(item.slot) || !item.id.startsWith(`${item.slot}/`))
      throw new Error(`Unknown part: ${item.id}`)
    if (
      item.slot === 'top' &&
      (!item.category || !(item.category in distribution))
    )
      throw new Error(`Unknown category: ${item.id}`)
    result.set(`${item.id}@${item.fitFace ?? ''}`, item)
  }
  return [...result.values()]
}

const swatches: Record<Category, number[]> = {
  light: [0x516073, 0xa09882, 0x5d705f, 0x303d4b, 0xc2b9aa, 0x6d5261],
  shirt: [0xffffff, 0xc2d6e9, 0xf0e8dc, 0xdfdce9, 0xe0edef],
  suit: [0x252f43, 0x454753, 0x34313a, 0x27364b],
  knit: [0x647586, 0xd1c7b0, 0xbba0a0, 0x77604c, 0x55565a],
  coat: [0xb8ab91, 0x596667, 0x9da3ad, 0x2d3a4a],
  blazer: [0x202740, 0x3e404d, 0x313953],
}
function shuffle(seed: number) {
  let n = seed | 0
  return <T>(list: T[]) => {
    const pool = list.slice()
    for (let i = pool.length - 1; i > 0; i--) {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0
      const j = Math.floor((n / 4294967296) * (i + 1))
      const item = pool[j]
      pool[j] = pool[i]
      pool[i] = item
    }
    return pool
  }
}

function matches(a: Part, b: Part) {
  if (a.exclude?.includes(b.id) || b.exclude?.includes(a.id)) return false
  if (a.sex && b.sex && a.sex !== b.sex) return false
  if (a.age && b.age && a.age !== b.age) return false
  if (a.fitFace && b.slot === 'face' && a.fitFace !== b.id) return false
  if (b.fitFace && a.slot === 'face' && b.fitFace !== a.id) return false
  return true
}

export function signature(outfit: Outfit) {
  return [outfit.face, outfit.hair, outfit.top, outfit.bag]
    .map((p) => p.id)
    .join('|')
}

// 禁止された組み合わせを避けられなければ、一つ前の部品まで戻って選び直す。
export function assemble(
  parts: Part[],
  seed: number,
  forced: Partial<Record<Slot, string>> = {},
  category?: Category,
  previous?: Outfit,
): Outfit {
  const randomize = shuffle(seed)
  const groups = slots.map((slot) =>
    randomize(
      parts.filter(
        (p) =>
          p.slot === slot &&
          (!forced[slot] || forced[slot] === p.id) &&
          (!category || slot !== 'top' || p.category === category),
      ),
    ),
  )
  const chosen: Part[] = []
  const current = {} as Outfit
  function choose(index: number, avoidRepeat: boolean): boolean {
    if (index === slots.length)
      return (
        !avoidRepeat || !previous || signature(previous) !== signature(current)
      )
    const slot = slots[index]
    // 自動配役では隣の人と同じ頭や持ち物を避ける。指定した部品はそのまま通す。
    const rank = (p: Part) => {
      let penalty = 0
      if (previous?.[slot].id === p.id) penalty += 2
      if (
        slot === 'shape' &&
        previous?.shape.age === 'older' &&
        p.age === 'older'
      )
        penalty += 3
      if (slot === 'shape' && forced.top === 'top/blouse' && p.sex === 'm')
        penalty += 4
      if (slot === 'shape' && p.age === 'older' && category === 'blazer')
        penalty += 4
      if (
        slot === 'hair' &&
        p.id === 'hair/salt-pepper' &&
        current.shape.age === 'adult'
      )
        penalty += 1
      if (slot === 'bottom') {
        if (
          p.id === 'bottom/denim' &&
          (current.top.category === 'suit' || current.top.category === 'blazer')
        )
          penalty += 4
        if (p.id.startsWith('bottom/skirt') && current.shape.sex === 'm')
          penalty += 4
      }
      if (
        slot === 'shoes' &&
        p.id === 'shoes/pumps' &&
        current.shape.sex === 'm'
      )
        penalty += 4
      if (
        slot === 'shoes' &&
        p.id === 'shoes/sneakers' &&
        current.top.category === 'suit'
      )
        penalty += 2
      return penalty
    }
    const candidates = category
      ? [...groups[index]].sort((a, b) => rank(a) - rank(b))
      : groups[index]
    for (const p of candidates) {
      if (!chosen.every((b) => matches(p, b))) continue
      if (
        slot === 'hair' &&
        !p.fitFace &&
        groups[index].some(
          (h) => h.id === p.id && h.fitFace === current.face.id,
        )
      )
        continue
      current[slot] = p
      chosen.push(p)
      if (choose(index + 1, avoidRepeat)) return true
      chosen.pop()
    }
    return false
  }
  if (!choose(0, true) && !choose(0, false))
    throw new Error(
      `No compatible parts: ${category ?? ''} ${JSON.stringify(forced)}`,
    )
  current.color = randomize(swatches[current.top.category!])[0]
  // 服を選んだ後に決めておくと、カメラに近づき直しても肌や髪の色が変わらない。
  current.pigment = randomize([-1, -0.5, 0, 0.5, 1])[0]
  return current
}

// ID の並びを 100 人ずつ均等に散らす。位相、カメラ、非表示期間を選択に使わない。
function dressBlock(parts: Part[], block: number) {
  // 顔を増やしても服、髪、鞄の乱数列を変えない。同じ顔と髪型が続くときに、
  // 同じ年代・性別の別の顔を順に割り当てる。
  const variants = parts.filter((p) => p.slot === 'face' && p.variantOf)
  const primary = parts.filter((p) => !p.variantOf)
  const tops = parts.filter((p) => p.slot === 'top')
  const categories = Object.keys(distribution) as Category[]
  const missing = categories.filter((c) => !tops.some((t) => t.category === c))
  if (missing.length)
    throw new Error(`Missing categories: ${missing.join(', ')}`)
  const counts = categories.flatMap((c) =>
    Array<Category>(distribution[c]).fill(c),
  )
  const shirts = tops.filter(
    (p) => p.category === 'shirt' && p.id !== 'top/tee',
  )
  const tee = tops.find((p) => p.id === 'top/tee')
  const result: Outfit[] = []
  let shirt = 0
  for (let i = 0; i < 100; i++) {
    const category = counts[(i * 37 + 17 + block * 19) % 100]
    const forced: Partial<Record<Slot, string>> = {}
    if (category === 'shirt' && tee && shirts.length) {
      forced.top = shirt % 5 === 1 ? tee.id : shirts[shirt % shirts.length].id
      shirt++
    }
    result.push(
      assemble(
        primary,
        Math.imul(block * 100 + i + 1, 0x9e3779b1),
        forced,
        category,
        result.at(-1),
      ),
    )
  }
  const visits = new Map<string, number>()
  for (const outfit of result) {
    const choices = variants.filter(
      (face) =>
        face.variantOf === outfit.face.id &&
        slots.every((slot) => slot === 'face' || matches(outfit[slot], face)),
    )
    if (!choices.length) continue
    const key = `${outfit.face.id}|${outfit.hair.id}`
    const count = visits.get(key) ?? block
    visits.set(key, count + 1)
    outfit.face = [outfit.face, ...choices][count % (1 + choices.length)]
  }
  return result
}

// 列車が一巡する間の立ち位置。専用モデルの人は配役を変えない。
type Place = { path: Float32Array; sheet?: number }

function meet(a: Float32Array, b: Float32Array) {
  for (let i = 0; i < a.length; i += 3) {
    const dx = a[i] - b[i]
    const dz = a[i + 2] - b[i + 2]
    if (dx * dx + dz * dz + (a[i + 1] - b[i + 1]) ** 2 < 3.5 ** 2) return true
  }
  return false
}

// 既存の顔と服の抽選を済ませてから、同じ顔の人どうしで髪型を分ける。
// 画面に入る順は使わず、経路上で並ぶ ID とすれ違う位置を使う。
export function planOutfits(
  parts: Part[],
  block = 0,
  places?: readonly Place[],
) {
  const count = places?.length ?? 100
  const people = Array.from({ length: Math.ceil(count / 100) }, (_, i) =>
    dressBlock(parts, block + i),
  )
    .flat()
    .slice(0, count)
  const cuts = parts.filter((p) => p.slot === 'hair')
  if (!cuts.some((h) => h.variantOf)) return people

  // リュックの持ち手より下に落ちる毛は、歩くたびに背中で重なる。
  const belowCollar = new Set([
    'hair/ponytail',
    'hair/lob',
    'hair/long',
    'hair/half-up',
  ])
  const worn = new Map(cuts.map((cut) => [cut.id, new Set<number>()]))
  const choices = people.map((person, i) => {
    if (places?.[i].sheet) return []
    const randomize = shuffle(Math.imul(block * 100 + i + 1, 7919))
    const compatible = cuts.filter((hair) => {
      if (person.bag.id === 'bag/backpack' && belowCollar.has(hair.id))
        return false
      if (person.face.age === 'adult' && hair.id === 'hair/salt-pepper')
        return false
      return slots.every(
        (slot) => slot === 'hair' || matches(hair, person[slot]),
      )
    })
    return randomize(
      compatible.filter(
        (cut) =>
          cut.fitFace || !compatible.some((h) => h.id === cut.id && h.fitFace),
      ),
    )
  })
  // 同じ顔の人と何度もすれ違う経路から決めておくと、候補が尽きにくい。
  const conflicts = people.map(() => new Set<number>())
  for (let i = 0; i < count; i++) {
    if (!choices[i].length) continue
    for (let j = 0; j < i; j++) {
      if (!choices[j].length || people[i].face.id !== people[j].face.id)
        continue
      if (i - j < 7 || (places && meet(places[i].path, places[j].path))) {
        conflicts[i].add(j)
        conflicts[j].add(i)
      }
    }
  }
  const order = Array.from(people.keys()).sort(
    (a, b) => conflicts[b].size - conflicts[a].size,
  )
  // 二巡目は後から並んだ人も含め、すれ違う組み合わせを解消する。
  for (let pass = 0; pass < 2; pass++) {
    for (const i of order) {
      const person = people[i]
      if (!choices[i].length) continue
      worn.get(person.hair.id)?.delete(i)
      let best = Infinity
      for (const hair of choices[i]) {
        const gray =
          hair.id === 'hair/salt-pepper' || hair.id === 'hair/thinning'
        const preferred =
          person.face.age === 'older' &&
          (gray || hair.id === 'hair/pixie' || hair.id === 'hair/low-bun')
        const used = worn.get(hair.id)!
        let cost = (preferred ? 0.3 : 1) * used.size
        for (const j of used) {
          const delta = Math.abs(i - j)
          if (delta < 3) cost += delta === 1 ? 58 : 16
          if (person.face.id !== people[j].face.id) continue
          cost += conflicts[i].has(j) ? 500 : 5
        }
        if (cost < best) {
          person.hair = hair
          best = cost
        }
      }
      worn.get(person.hair.id)!.add(i)
    }
  }
  return people
}
