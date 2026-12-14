import { Vector2 } from 'three'
import script from './assets/nido-tooru.json' with { type: 'json' }
import type { Target, Topic } from './encounters'
import type { Passage } from './rooms'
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
  // 2区画先を優先。表示中の16区画の外も同じ平面図から探す。
  const candidates = []
  for (const r of [2, 1, 3]) {
    for (let x = i - r; x <= i + r; x++)
      for (let z = j - r; z <= j + r; z++) {
        if (Math.max(Math.abs(i - x), Math.abs(j - z)) !== r) continue
        const doors = town.doorsAt(x, z)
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

export class Story {
  private readonly town: Town
  constructor(town: Town) {
    this.town = town
  }
  readonly title = script.title
  private people = new Set<string>()
  private districts = new Set<string>()
  private choice?: Choice
  private cafe?: ReturnType<typeof findCafe>
  item?: Choice['finale']['item']

  get flag() {
    return this.choice?.flag
  }
  private get beats(): Beat[] {
    return this.choice?.then ?? script.beats
  }
  get guiding() {
    return !this.item && this.districts.size === this.beats.length
  }
  get caption() {
    if (this.item) return ''
    if (this.guiding)
      return this.choice ? 'カフェの前でもう一度会う' : 'カフェに入る'
    if (!this.choice && !this.progress) return ''
    const { x, y } = this.town.origin
    return this.districts.has(`${x},${y}`)
      ? '別の区画で人に話しかける'
      : 'この辺りで人に話しかける'
  }
  get progress() {
    return this.districts.size
  }
  get count() {
    return this.beats.length
  }
  eligible(target: Target) {
    const area = target.district
    return (
      !!area &&
      !this.people.has(target.topic + target.seed) &&
      !this.districts.has(`${area.i},${area.j}`)
    )
  }

  scene(target: Target): Scene | undefined {
    if (this.item) return
    if (this.guiding) {
      if (!target.guest) return
      if (this.choice) {
        const { pages, item } = this.choice.finale
        return {
          pages: pages.map((p) => p.join('')),
          finish: () => {
            this.item = item
          },
        }
      }
      return {
        pages: script.end.map((p) => p.join('')),
        choices: script.choices,
        finish: (choice) => {
          if (!choice) return
          this.choice = choice
          this.districts.clear()
        },
      }
    }
    if (!target.district || !this.eligible(target)) return
    const { i, j } = target.district
    const area = `${i},${j}`
    const who = target.topic + target.seed
    const beat = this.beats[this.districts.size]
    return {
      pages: (beat[target.topic] ?? beat.any).map((p) => p.join('')),
      // 途中で閉じたら、別の人に聞いても同じ段から読める。
      finish: () => {
        this.people.add(who)
        this.districts.add(area)
        if (this.guiding && !this.cafe)
          this.cafe = findCafe(this.town, { i, j })
      },
    }
  }

  private pos = new Vector2()
  destination(passage: Passage) {
    const town = this.town,
      size = town.size
    const c = this.cafe
    if (!c) return
    const { door, i, j } = c
    // 原点が移動して建物が作り直された後にも、同じ家だけを店にする。
    if (door.kind === 'house') {
      const b = town.blocks.find((b) => b.i === i && b.j === j)
      const house = b?.houses.find((h) => h.n === door.seed)
      const entry = b?.doors.find((d) => d.seed === door.seed)
      if (house && entry) {
        house.shop = house.room = entry.shop = entry.kind = 'cafe'
      }
    }
    if (!this.guiding || passage.transitioning) return
    const evening = !!this.choice
    const room = passage.inside ? passage.room : undefined
    const dx = (i - town.origin.x) * size + door.x,
      dz = (j - town.origin.y) * size + door.z
    const guest = room
      ? !evening &&
        room.door.seed === door.seed &&
        Math.hypot(passage.boundary.x - dx, passage.boundary.y - dz) < 0.01
      : evening
    const angle = room?.door.angle ?? door.angle
    if (room)
      room.toWorld(this.pos.set(guest ? -1.62 : 0, guest ? 1.26 : room.exit))
    else {
      // 出発点だけは隣家がせり出すので、パラソルと壁の間に立つ。
      if (!guest) this.pos.set(0, 0.45)
      else if (!i && !j) this.pos.set(0.2, 1.8)
      else this.pos.set(1.26, 1.08)
      this.pos.rotateAround(zero, -angle)
      this.pos.x += dx
      this.pos.y += dz
    }
    return {
      x: this.pos.x,
      z: this.pos.y,
      angle: angle + 0.55,
      guest,
      label: guest
        ? (this.choice?.finale.name ?? script.endName)
        : room
          ? '出口'
          : 'カフェ',
      seed: door.seed,
    }
  }
}
const zero = new Vector2()
