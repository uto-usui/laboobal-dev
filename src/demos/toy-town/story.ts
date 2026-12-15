import { Vector2 } from 'three'
import script from './assets/nido-tooru.json' with { type: 'json' }
import type { Target, Topic, Speaker } from './encounters'
import type { Passage, Entrance } from './rooms'
import type { Town } from './town'

type Choice = (typeof script.choices)[number]
type Beat = { any: string[][] } & Partial<Record<Topic, string[][]>>
type District = { i: number; j: number }

export type Scene = {
  pages: string[]
  choices?: Choice[]
  finish: (choice?: Choice) => void
}

function findCafe(town: Town, { i, j }: District) {
  const { size } = town
  // 表示中の16区画の外も同じ平面図から探す。
  const candidates = []
  for (const r of [1, 2, 3]) {
    for (let x = i - r; x <= i + r; x++)
      for (let z = j - r; z <= j + r; z++) {
        if (Math.max(Math.abs(i - x), Math.abs(j - z)) !== r) continue
        const { doors } = town.districtAt(x, z)
        for (const d of doors) {
          if (d.shop !== script.spot && d.kind !== 'house') continue
          const distance = Math.hypot(
            (x - i) * size + d.x,
            (z - j) * size + d.z,
          )
          candidates.push({ i: x, j: z, door: { ...d }, distance })
        }
      }
    const cafe = candidates
      .filter((c) => c.door.kind === script.spot)
      .sort((a, b) => a.distance - b.distance)[0]
    if (cafe) return cafe
  }
  // カフェのない郊外では、出入りできる家の一軒を店にする。
  return candidates[0]
}

type Stop = {
  who: Speaker
  x: number
  z: number
  height: number
  entrance?: Entrance
}
type Reading = { who: Speaker; pages: string[] }
function sameSpeaker(a: Speaker, b: Speaker) {
  if (a.i !== b.i || a.j !== b.j) return false
  return 'slot' in a
    ? 'slot' in b && a.slot === b.slot
    : 'door' in b && a.door === b.door
}

function findSpeaker(
  town: Town,
  from: District,
  x: number,
  z: number,
  history: Reading[],
) {
  let street: Stop | undefined, shop: Stop | undefined
  let outside = Infinity,
    inside = Infinity
  for (let di = -2; di <= 2; di++)
    for (let dj = -2; dj <= 2; dj++) {
      if (!di && !dj) continue
      const i = from.i + di,
        j = from.j + dj
      const b = town.districtAt(i, j)
      // すぐ前に通った区画へ引き返すより、少し歩いて別の通りへ出るほうを優先する。
      const penalty = history.some(({ who }) => who.i === i && who.j === j)
        ? town.size
        : 0
      const distance = (point: { x: number; z: number }) =>
        Math.hypot(di * town.size + point.x - x, dj * town.size + point.z - z) +
        penalty
      for (const [slot, a] of b.population.entries()) {
        // 舟には岸から届かない時間がある。歩く人は遠くまで動いた場合の距離も含める。
        if (a.role === 'boat') continue
        const who = { i, j, slot }
        if (history.some((r) => sameSpeaker(r.who, who))) continue
        const score = distance(a.base) + a.range
        if (score >= outside) continue
        outside = score
        street = {
          who,
          ...a.base,
          height: a.role === 'child' ? 1.77 : 2.43,
        }
      }
      if (street) continue
      for (const door of b.doors) {
        const who = { i, j, door: door.seed }
        if (history.some((r) => sameSpeaker(r.who, who))) continue
        const score = distance(door)
        if (score >= inside) continue
        inside = score
        shop = {
          who,
          x: door.x,
          z: door.z,
          height: 3.35,
          entrance: door,
        }
      }
    }
  return street ?? shop
}

export class Story {
  private readonly town: Town
  constructor(town: Town) {
    this.town = town
  }
  readonly title = script.title
  private readonly history: Reading[] = []
  private next?: Stop
  private step = 0
  private choice?: Choice
  private cafe?: ReturnType<typeof findCafe>
  item?: Choice['finale']['item']

  get flag() {
    return this.choice?.flag
  }
  private get beats(): Beat[] {
    return this.choice?.then ?? script.beats
  }
  get progress() {
    return this.step
  }
  get guiding() {
    return !this.item && this.progress === this.beats.length
  }
  get count() {
    return this.beats.length
  }

  // 描画用の区画は歩くと入れ替わるため、住人の並び順か扉の種で照合する。
  marked = ({ speaker }: Target) =>
    !!speaker && !!this.next && sameSpeaker(speaker, this.next.who)

  private select(from: District, x: number, z: number) {
    this.next = findSpeaker(this.town, from, x, z, this.history)
  }

  scene(target: Target): Scene | undefined {
    if (this.item) return
    if (target.guest) {
      if (!this.guiding) return
      if (this.choice) {
        const { pages, item } = this.choice.finale
        return {
          pages: pages.map((p) => p.join('')),
          finish: () => {
            this.item = item
            this.history.length = 0
          },
        }
      }
      return {
        pages: script.end.map((p) => p.join('')),
        choices: script.choices,
        finish: (choice) => {
          if (!choice) return
          this.choice = choice
          this.step = 0
          const c = this.cafe!
          this.select(c, c.door.x, c.door.z)
        },
      }
    }
    const who = target.speaker
    if (!who) return
    // 選択後や本人を探している間も、以前その人から聞いた文面で読み返せる。
    const previous = this.history.find((r) => sameSpeaker(r.who, who))
    if (previous) return { pages: previous.pages, finish: () => {} }
    if (this.guiding || (this.next && !this.marked(target))) return
    const beat = this.beats[this.progress]
    const pages = (beat[target.topic] ?? beat.any).map((p) => p.join(''))
    return {
      pages,
      // 最後のページを出すまで、今の話し手と段を保つ。
      finish: () => {
        this.history.push({ who, pages })
        this.step++
        if (this.guiding) {
          this.next = undefined
          this.cafe ??= findCafe(this.town, who)
        } else {
          const b = this.town.districtAt(who.i, who.j)
          const origin =
            'slot' in who
              ? b.population[who.slot].base
              : b.doors.find((d) => d.seed === who.door)!
          this.select(who, origin.x, origin.z)
        }
      },
    }
  }

  private pos = new Vector2()
  destination(passage: Passage) {
    const town = this.town,
      size = town.size
    const c = this.cafe
    // 別の区画へ寄り道して、この区画が再生成されても同じ店に戻せるようにする。
    if (c?.door.kind === 'house') {
      const b = town.blocks.find((b) => b.i === c.i && b.j === c.j)
      const house = b?.houses.find((h) => h.n === c.door.seed)
      const entry = b?.doors.find((d) => d.seed === c.door.seed)
      if (house && entry)
        house.shop = house.room = entry.shop = entry.kind = 'cafe'
    }
    if (this.item || (!this.next && !c) || passage.transitioning) return
    const next = this.next
    const { i, j } = next?.who ?? c!
    const bx = (i - town.origin.x) * size,
      bz = (j - town.origin.y) * size
    const room = passage.inside ? passage.room : undefined
    const door = next ? next.entrance : c!.door
    const evening = !next && !!this.choice
    const indoors =
      room &&
      door &&
      !evening &&
      room.door.seed === door.seed &&
      Math.hypot(
        passage.boundary.x - bx - door.x,
        passage.boundary.y - bz - door.z,
      ) < 0.01
    const guest = !next && (room ? !!indoors : evening)
    const angle = room?.door.angle ?? door?.angle ?? 0
    let height = 3.35
    let kind: 'cafe' | 'entrance' | 'exit' | 'person' = guest
      ? 'person'
      : 'cafe'
    if (room) {
      if (!indoors) {
        this.pos.set(0, room.exit)
        height = 0.5
        kind = 'exit'
      } else if (guest) this.pos.set(-1.62, 1.26)
      else {
        const clerk = room.furniture.find((o) => o.kind === 'clerk')!
        this.pos.set(clerk.x, clerk.z)
        height = clerk.h + 0.28
        kind = 'person'
      }
      room.toWorld(this.pos)
    } else if (next && 'slot' in next.who) {
      const b = town.blocks.find((b) => b.i === i && b.j === j)
      const a = b?.population[next.who.slot] ?? next
      this.pos.set(bx + a.x, bz + a.z)
      height = next.height
      kind = 'person'
    } else if (door) {
      if (!guest) this.pos.set(0, 0.45)
      // 出発点だけは隣家がせり出すので、パラソルと壁の間に立つ。
      else if (!i && !j) this.pos.set(0.2, 1.8)
      else this.pos.set(1.26, 1.08)
      this.pos.rotateAround(zero, -angle)
      this.pos.x += bx + door.x
      this.pos.y += bz + door.z
      if (next) kind = 'entrance'
    }
    return {
      x: this.pos.x,
      z: this.pos.y,
      angle: angle + 0.55,
      height: guest ? 2.32 : height,
      guest,
      kind,
      label: guest
        ? (this.choice?.finale.name ?? script.endName)
        : { exit: '出口', cafe: 'カフェ', entrance: '入口', person: '!' }[kind],
      seed: door?.seed ?? 0,
    }
  }
}
const zero = new Vector2()
