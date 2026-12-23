import { clamp, damp } from '../../shared/math'
import type { Point } from './lanes'
import type { Line, Scene } from './story'
import { locationsFor, type Site } from './story-places'
import { route, type Cost, type Obstacle, type Passer } from './story-route'

const pace = 2.6
/** 一歩の長さ。靴はこの半分ずつ前後に出る。 */
export const step = 0.6
const girth = 0.38

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const approach = (a: number, b: number, by: number) => a + clamp(b - a, -by, by)
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

type Leg = {
  to: Point
  /** 着いてから次へ歩き出すまでの間。 */
  pause?: number
  /** 改札の中のように、道を探さずまっすぐ進むところ。 */
  straight?: boolean
}

/** 物語の人。位置は街全体の座標で、一人に一つだけ持つ。 */
export class Person {
  angle = 0
  stride = 0
  swing = 0
  speed = 0
  vx = 0
  vz = 0
  /** 改札の間を通る間、腕と体を寄せる。 */
  tuck = 0
  /** 建物の奥に隠れて、描かなくてよい。 */
  hidden = false
  goal = ''
  legs: Leg[] = []
  wait = 0
  /** 話の前に隠れておく人は、急ぎ足で行く。 */
  hurry = 1
  private path: Point[] = []
  private marks: number[] = []
  private s = 0
  private side = 0
  /** 前がふさがっている秒数と、待つのをやめて進む残りの秒数。 */
  private stuck = 0
  private jammed = 0
  private force = 0
  private pressed = 0
  private tries = 0
  private lost = false

  readonly who: string
  readonly order: number
  x: number
  z: number
  constructor(who: string, order: number, x: number, z: number) {
    this.who = who
    this.order = order
    this.x = x
    this.z = z
  }

  get moving() {
    return this.legs.length > 0
  }

  get started() {
    return this.path.length > 0 && !this.lost
  }

  walk(path: Point[]) {
    this.path = path
    this.lost = false
    this.s = this.side = 0
    this.marks = [0]
    for (let k = 1; k < path.length; k++)
      this.marks.push(this.marks[k - 1] + gap(path[k - 1], path[k]))
  }

  private at(s: number) {
    const { path, marks } = this
    let k = 1
    while (k < path.length - 1 && marks[k] < s) k++
    const a = path[k - 1],
      b = path[k]
    const t = clamp((s - marks[k - 1]) / (marks[k] - marks[k - 1] || 1), 0, 1)
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
  }

  /** 道に沿って進む。着いたら true。 */
  advance(
    dt: number,
    quick: boolean,
    others: Passer[],
    player: Passer | undefined,
    open: (x: number, z: number) => boolean,
  ) {
    const length = this.marks.at(-1)!
    const left = length - this.s
    const back = this.at(this.s - 0.3),
      front = this.at(this.s + 0.3)
    const course = Math.atan2(front.x - back.x, front.z - back.z)
    const sin = Math.sin(course),
      cos = Math.cos(course)
    this.turn(course, dt)
    let top = pace * (quick ? 3 : this.hurry)
    // 先に向きを変えてから足を出す。
    top *= clamp(Math.cos(course - this.angle) * 1.6 - 0.5, 0, 1)
    top = Math.min(top, Math.sqrt(8 * left) + 0.12)

    let want = 0
    let blocked = false
    let crowded = false
    let beside = false
    const straight = this.legs[0].straight
    this.force = Math.max(0, this.force - dt)
    // 着く場所に立たれていたら、待っても空かないので、足を緩めて入る。
    const taken = !!player && gap(player, this.path.at(-1)!) < 1.25
    if ((taken || this.force) && player && gap(player, this) < 1.3)
      top = Math.min(top, 1.2)
    const patient = !this.force && !taken
    if (patient || this.jammed < 4)
      for (const o of patient && player ? [...others, player] : others) {
        if (o.waits) continue
        const dx = o.x - this.x,
          dz = o.z - this.z
        const ahead = dx * sin + dz * cos,
          across = dx * cos - dz * sin
        const reach = girth + o.r + 0.08
        if (o !== player && Math.hypot(o.vx, o.vz) > 0.2) {
          // 少し先でぶつかる相手は、止まったほうが離れられるときだけ先に通す。
          const nearest = (v: number) => {
            let d = Infinity
            for (let t = 0.2; t < 1.7; t += 0.25)
              d = Math.min(
                d,
                Math.hypot(
                  dx + (o.vx - sin * v) * t,
                  dz + (o.vz - cos * v) * t,
                ),
              )
            return d
          }
          const go = nearest(Math.max(this.speed, pace * 0.7))
          if (go < reach + 0.15 && nearest(0) > go + 0.05) {
            top = 0
            blocked = true
          }
        }
        if (ahead < -0.3 || ahead > 2) continue
        if (Math.abs(across) > reach) {
          if (Math.abs(across) < reach + 0.35) beside = true
          continue
        }
        if (ahead > left + reach) continue
        const base = this.at(this.s + Math.max(0, ahead))
        const away = across > 0 ? -1 : 1
        const shift = [
          this.side + away * (reach - Math.abs(across) + 0.1),
          this.side - away * (reach + Math.abs(across) + 0.1),
        ].find(
          (v) =>
            !straight &&
            Math.abs(v) < 1.4 &&
            Math.abs(v) < left * 0.6 &&
            open(base.x + cos * v, base.z - sin * v),
        )
        if (shift !== undefined) want = shift
        // すぐ前にいる間は、よけ終わるまで足を緩める。
        if (ahead > 0 && ahead < reach + 0.5) {
          top = Math.min(top, Math.max(0, ahead - reach) * 3)
          if (shift !== undefined && ahead > 0.3) top = Math.max(top, 0.35)
          if (o === player) crowded = true
          else blocked = true
        }
      }
    // 横を抜けきるまでは、よけた幅を保つ。
    if (!want && beside) want = this.side
    const was = { x: this.x, z: this.z, s: this.s, side: this.side }
    this.speed = approach(this.speed, top, (top > this.speed ? 7 : 11) * dt)
    this.s = Math.min(length, this.s + this.speed * dt)
    const rest = (length - this.s) * 0.6
    this.side = clamp(approach(this.side, want, 1.4 * dt), -rest, rest)
    const p = this.at(this.s)
    const x = p.x + cos * this.side - was.x,
      z = p.z - sin * this.side - was.z
    // よけながら角を曲がると横へ大きくずれるので、動ける速さまでに抑える。
    const share = Math.min(
      1,
      (Math.max(1.5, this.speed * 1.2) * dt) / (Math.hypot(x, z) || 1),
    )
    this.x = was.x + x * share
    this.z = was.z + z * share
    // よけきれないときは、触れる手前で止まる。
    if (patient || this.jammed < 4)
      for (const o of others) {
        const near = Math.max(0.72, o.r + girth - 0.04)
        const d = gap(o, this)
        if (d >= near || d >= gap(o, was)) continue
        Object.assign(this, was)
        this.speed = 0
        blocked = true
        break
      }
    // 遊ぶ人は押せばよけるので、少し待ったらゆっくり通る。
    this.pressed = crowded
      ? this.pressed + dt
      : Math.max(0, this.pressed - dt * 0.3)
    if (this.pressed > 0.5) {
      this.pressed = 0
      this.force = 1.5
    }
    // 前に立ち続けられたら、まず道を引き直し、それでも空かなければ押して通る。
    this.stuck = blocked ? this.stuck + dt : 0
    this.jammed = blocked
      ? this.jammed + dt
      : Math.max(0, this.jammed - (this.force ? 0 : dt))
    if (this.stuck > 0.6) {
      this.stuck = 0
      if (this.tries++ % 3 < 2 && !straight) this.lost = true
      else this.force = 1.5
    }
    return length - this.s < 0.02 && gap(this, this.path.at(-1)!) < 0.025
  }

  turn(to: number, dt: number) {
    const by = clamp(damp(0, wrap(to - this.angle), 11, dt), -8 * dt, 8 * dt)
    this.angle = wrap(this.angle + by)
    return Math.abs(by)
  }

  /** 実際に動いた距離だけ足を運ぶ。 */
  gait(distance: number, dt: number) {
    const speed = distance / (dt || 1)
    this.swing = damp(this.swing, clamp(speed / 0.7, 0, 1), 14, dt)
    if (this.swing < 0.002) this.swing = 0
    this.stride += distance / (step * Math.max(0.3, this.swing))
  }
}

/** 押して歩く自転車。持ち主が着く前に停める。 */
export type Cycle = { x: number; z: number; angle: number; owner: Person }

const sites = (scene: Scene) => {
  const at = locationsFor(scene)
  const spots =
    scene.cast.length === 3
      ? [
          [-0.31, -0.52],
          [1.28, -0.09],
          [-1.02, 0.61],
        ]
      : [
          [-0.88, 0.38],
          [0.88, -0.38],
        ]
  return { at, spots }
}
export function spot(scene: Scene, who: string): Point {
  const { at, spots } = sites(scene)
  const i = scene.cast.indexOf(who)
  const [x, z] = spots[i] ?? [Math.sin(i * 2.4) * 1.6, Math.cos(i * 2.4) * 0.8]
  return { x: at.x + x, z: at.z + z }
}

const day = (when: string) => when.match(/^[^、]*日(?=、|$)/)?.[0]
/** 場所が同じで日だけが変わる場面か。 */
export const nextDay = (last: Scene | undefined, next: Scene) => {
  if (!last || locationsFor(last) !== locationsFor(next)) return false
  if (next.sameDay !== undefined) return !next.sameDay
  return !day(next.when) || day(last.when) !== day(next.when)
}

/** 途中から来る人が歩き出すページ。初めからいる人は 0。 */
export function entry(
  scene: Scene,
  last: Scene | undefined,
  who: string,
  lines: Line[] = scene.lines,
) {
  if (scene.enter) return scene.enter[who] ?? 0
  if (last?.cast.includes(who) && locationsFor(last) === locationsFor(scene))
    return 0
  const first = lines.findIndex((l) => l.who === who || l.text.includes(who))
  return first > 0 && lines[first].who === null ? first : 0
}

const add = (a: Point, b: Point) => ({ x: a.x + b.x, z: a.z + b.z })

export class Troupe {
  readonly people: Person[] = []
  readonly cycle?: Cycle
  /** 今の場面。会話を閉じるまでは変えない。 */
  scene: Scene
  /** そろって向き合っている度合い。小物を出し、間に人を入れない。 */
  ready = 0
  /** 小物を描く場面。前の小物をしまってから今の場面に替える。 */
  stage: Scene
  /** 日が変わるので、いったん帰って戻って来るところ。 */
  returning = false
  reduced = false
  private readonly sites: Site[]
  private last?: Scene
  private page = -1
  private readonly ride?: Scene
  private readonly cost: Cost
  private readonly scenes: readonly Scene[]

  constructor(scenes: readonly Scene[], cost: Cost) {
    this.scenes = scenes
    this.cost = cost
    this.scene = this.stage = scenes[0]
    this.sites = [...new Set(scenes.map(locationsFor))]
    for (const [i, scene] of scenes.entries())
      for (const who of scene.cast) {
        if (this.person(who)) continue
        const { inside } = locationsFor(scene)
        const late = inside && entry(scene, scenes[i - 1], who) > 0
        let p = late ? add(locationsFor(scene), inside.hide) : spot(scene, who)
        if (!late && this.people.some((o) => gap(o, p) < 1))
          p = this.wing(scene, this.people.length)
        const person = new Person(who, this.people.length, p.x, p.z)
        person.angle = this.front(locationsFor(scene))
        person.hidden =
          !!inside && gap(p, add(locationsFor(scene), inside.hide)) < 0.1
        this.people.push(person)
      }
    this.aim(scenes[0], undefined, true)
    // 自転車を停める人は、その日まで自分の店の脇に置いておく。
    const ride = scenes.find((s) =>
      s.lines.some((l) => !l.who && l.text.includes('自転車を停める')),
    )
    const rider = ride?.lines.find((l) => l.text.includes('自転車を停める'))
    const owner = this.people
      .filter((p) => rider?.text.includes(`${p.who}が自転車`))
      .at(0)
    if (ride && owner) {
      this.ride = ride
      const home = scenes.find((s) => s.cast.includes(owner.who))!
      const p =
        home === ride
          ? this.rack(ride)
          : { x: owner.x + 1.25, z: owner.z + 0.62, angle: 0 }
      this.cycle = { ...p, owner }
    }
  }

  person(who: string | null | undefined) {
    return this.people.find((p) => p.who === who)
  }

  private rack(scene: Scene) {
    const { x, z } = locationsFor(scene)
    return { x: x + 2.25, z: z + 0.62, angle: 0 }
  }

  /** 店を背にして通りを向く角度。 */
  private front(site: Site) {
    return site.z < 0 ? 0 : Math.PI
  }

  /** その場面に出ない人が退くところ。 */
  private wing(scene: Scene, n: number) {
    const site = locationsFor(scene)
    return site.inside
      ? add(site, site.inside.hide)
      : { x: site.x + 3.3 + (n % 3) * 0.95, z: site.z - 0.35 }
  }

  /** 会話を閉じているときに、次の場面を決める。話の途中で閉じたら、途中から来た人は戻る。 */
  aim(next: Scene, last: Scene | undefined, now = false) {
    const changed = next !== this.scene
    this.returning &&= !changed
    if (changed) {
      this.last = last
      this.scene = next
    }
    this.page = -1
    if (changed && !this.reduced && !now && nextDay(last, next)) this.excuse()
    this.direct()
  }

  /** 会話のページに合わせて、途中から来る人を出す。 */
  turn(page: number, lines: Line[]) {
    this.page = page
    this.direct(lines)
  }

  /** 次に行くところ。動かなくてよければ undefined。 */
  private errand(p: Person, lines?: Line[]) {
    const { scene } = this
    const index = this.scenes.indexOf(scene)
    const crowds = (s: Scene) =>
      s.cast.some((who) => gap(spot(s, who), p) < 1.1)
    if (scene.cast.includes(p.who)) {
      const arrives = entry(scene, this.last, p.who, lines)
      const site = locationsFor(scene)
      return !arrives || !site.inside || this.page >= arrives
        ? { site, goal: `${index}`, to: spot(scene, p.who) }
        : { site, goal: `${site.name}の中` }
    }
    // 途中から来る人と、立ち位置を空ける人は、一つ前の場面のうちに中へ入っておく。
    const next = this.scenes[index + 1]
    if (next) {
      const site = locationsFor(next)
      const hides = next.cast.includes(p.who)
        ? entry(next, scene, p.who) > 0
        : crowds(next)
      if (site.inside && hides) return { site, goal: `${site.name}の中` }
    }
    if (p.moving || !crowds(scene)) return
    const site = locationsFor(scene)
    return site.inside
      ? { site, goal: `${site.name}の中` }
      : { site, goal: `${site.name}の脇`, to: this.wing(scene, p.order) }
  }

  private direct(lines?: Line[]) {
    let n = 0
    const site = locationsFor(this.scene)
    // 行き先に近い人から歩き出し、後ろの人が追い越さずに済むようにする。
    for (const p of [...this.people].sort(
      (a, b) => gap(a, site) - gap(b, site),
    )) {
      const errand = this.errand(p, lines)
      if (!errand || errand.goal === p.goal) continue
      const { site, goal, to } = errand
      p.goal = goal
      // 同じ場所で続くときは、立ち位置が変わらなければ動かない。
      if (to && !p.moving && gap(p, to) < 0.05) continue
      const den = this.den(p)
      if (!to && den === site && p.hidden) continue
      const legs: Leg[] = []
      if (den?.inside && (to || den !== site))
        legs.push({ to: add(den, den.inside.mouth), straight: true })
      if (to) {
        if (
          this.scene === this.ride &&
          this.cycle?.owner === p &&
          !this.parked
        ) {
          // 自転車の横に立って手をかけ、停める場所まで押してから離れる。
          const c = this.cycle,
            r = this.rack(this.scene)
          if (!this.held)
            legs.push({ to: { x: c.x - 0.1, z: c.z - 0.62 }, pause: 0.2 })
          legs.push({ to: { x: r.x - 0.1, z: r.z - 0.62 }, pause: 0.25 })
        }
        legs.push({ to })
      } else {
        const { mouth, hide } = site.inside!
        if (den !== site) legs.push({ to: add(site, mouth) })
        legs.push({ to: add(site, hide), straight: true })
      }
      p.hurry = to && !lines ? 1 : 1.35
      this.send(p, legs, lines ? 0 : 0.2 + 0.45 * n++)
    }
  }

  private excuse() {
    // いちばん多くの場面に出る人が訪ねて来る。店の人は残る。
    const count = (who: string) =>
      this.scenes.filter((s) => s.cast.includes(who)).length
    const who = this.scene.cast.reduce((a, b) => (count(b) > count(a) ? b : a))
    const p = this.person(who)!
    const to = spot(this.scene, who)
    // 相手の前を横切らず、遊ぶ人と自転車のいない歩道へ。
    const away = [4.2, 3.5, 2.8]
      .flatMap((d) =>
        [-0.6, 0, 0.6].flatMap((z) => [
          { x: to.x + d, z: to.z + z },
          { x: to.x - d, z: to.z + z },
        ]),
      )
      .filter((q) => this.cost(q.x, q.z) < 2.5)
      .map((q) => ({ q, score: this.toll(p, q) - gap(p, q) * 2 }))
      .sort((a, b) => a.score - b.score)[0]?.q
    if (!away) return
    this.returning = true
    p.goal = `${this.scenes.indexOf(this.scene)}`
    this.send(p, [{ to: away, pause: 0.45 }, { to }], 0.2)
  }

  private toll(p: Person, q: Point) {
    const crowd: Point[] = this.people.filter((o) => o !== p)
    if (this.cycle) crowd.push(this.cycle)
    if (this.player) crowd.push(this.player)
    let sum = this.cost(q.x, q.z)
    for (let k = 1; k <= 8; k++) {
      const at = {
        x: p.x + ((q.x - p.x) * k) / 8,
        z: p.z + ((q.z - p.z) * k) / 8,
      }
      for (const o of crowd) if (gap(o, at) < 1.1) sum += 4
    }
    return sum
  }

  private send(p: Person, legs: Leg[], wait: number) {
    p.legs = legs
    p.wait = wait
    p.walk([])
  }

  private get parked() {
    return (
      !!this.ride &&
      !!this.cycle &&
      gap(this.cycle, this.rack(this.ride)) < 0.05
    )
  }

  private start(p: Person, passers: Passer[]) {
    const [leg] = p.legs
    const crowd: Obstacle[] = []
    for (const o of this.people) {
      if (o === p || o.hidden) continue
      // 今いるところと、これから立つところの両方を空ける。
      if (!o.moving || gap(o, p) < 3)
        crowd.push({ x: o.x, z: o.z, r: 0.95, weight: o.moving ? 8 : 25 })
      const last = o.legs.at(-1)
      if (last && !last.straight) crowd.push({ ...last.to, r: 0.95, weight: 8 })
    }
    if (this.cycle && this.cycle.owner !== p)
      crowd.push({ x: this.cycle.x, z: this.cycle.z, r: 1.1 })
    // 自転車を押す人は、改札の前を空けて通りの側を行く。
    if (this.cycle?.owner === p && this.held)
      for (const { inside, ...site } of this.sites)
        if (inside) crowd.push({ ...add(site, inside.mouth), r: 1.5 })
    for (const site of this.sites)
      for (const o of site.props ?? []) crowd.push({ ...add(o, site), r: o.r })
    for (const o of passers)
      if (gap(o, p) < 4) crowd.push({ x: o.x, z: o.z, r: o.r + 0.6, weight: 4 })
    if (this.player) crowd.push({ ...this.player, r: 1.1, weight: 3 })
    const from = { x: p.x, z: p.z }
    p.walk(
      leg.straight ? [from, leg.to] : route(from, leg.to, this.cost, crowd),
    )
  }

  private player?: Point

  /**
   * dt だけ歩かせる。player は屋外にいる遊ぶ人、seen は画面に入るか、
   * passers は歩いている住人。動いた人がいれば true。
   */
  step(
    dt: number,
    player: Point | undefined,
    passers: Passer[],
    seen: (p: Point) => boolean,
  ) {
    this.player = player
    let active = false
    const n = Math.max(1, Math.ceil(dt * 30))
    for (let i = 0; i < n; i++)
      if (this.tick(dt / n, player, passers, seen)) active = true
    return active
  }

  private tick(
    dt: number,
    player: Point | undefined,
    passers: Passer[],
    seen: (p: Point) => boolean,
  ) {
    let active = false
    for (const p of this.people) {
      const { x, z, angle } = p
      let walking = false
      if (p.moving) {
        active = true
        if (p.wait > 0) {
          p.wait = Math.max(0, p.wait - dt)
          p.speed = 0
        } else {
          walking = true
          const visible = seen(p)
          if (!p.started) this.start(p, visible ? passers : [])
          const others: Passer[] = visible ? [...passers] : []
          for (const o of this.people)
            if (o !== p && !o.hidden)
              others.push({
                x: o.x,
                z: o.z,
                r: girth,
                vx: o.vx,
                vz: o.vz,
                waits: o.moving && o.speed >= 0.3 && o.order > p.order,
              })
          if (this.cycle && this.cycle.owner !== p) {
            // 長いので、前輪と後輪の二つに分けてよける。
            const { x, z, angle, owner } = this.cycle
            const pushed = this.held && !this.parked
            for (const u of [-0.6, 0.6])
              others.push({
                x: x + Math.cos(angle) * u,
                z: z - Math.sin(angle) * u,
                r: 0.42,
                vx: pushed ? owner.vx : 0,
                vz: pushed ? owner.vz : 0,
              })
          }
          if (
            p.advance(
              dt,
              !visible,
              others,
              player && { ...player, r: 0.39, vx: 0, vz: 0 },
              (x, z) => this.cost(x, z) !== Infinity,
            )
          ) {
            p.wait = p.legs.shift()!.pause ?? 0
            p.walk([])
          }
        }
      }
      const den = this.den(p)
      p.hidden =
        !!den?.inside && !p.moving && gap(p, add(den, den.inside.hide)) < 0.1
      p.tuck = approach(p.tuck, den ? 1 : 0, dt * 4)
      if (!walking) p.turn(this.face(p), dt)
      if (!p.moving || p.wait > 0) p.speed = 0
      const moved = Math.hypot(p.x - x, p.z - z)
      p.gait(moved, dt)
      p.vx = (p.x - x) / dt
      p.vz = (p.z - z) / dt
      if (moved > 1e-5 || p.swing || Math.abs(wrap(p.angle - angle)) > 0.0005)
        active = true
    }
    if (this.push(dt)) active = true
    const all = this.settled
    if (all) this.returning = false
    const before = this.ready
    // 話し始めたら、途中から来る人が歩いていても小物はしまわない。
    const show = (all || this.page >= 0) && this.stage === this.scene
    this.ready = approach(this.ready, show ? 1 : 0, dt * (show ? 1.6 : 6))
    if (!this.ready) this.stage = this.scene
    return active || before !== this.ready
  }

  /** 建物の中か、中と外をつなぐ狭い通路にいるなら、その場所。 */
  private den(p: Point) {
    return this.sites.find((site) => {
      if (!site.inside) return false
      const hide = add(site, site.inside.hide)
      return gap(p, hide) < 2.86 && Math.abs(p.x - hide.x) < 0.1
    })
  }

  /** 途中から来る人は隠れ、ほかは全員が着いた。 */
  private get settled() {
    return this.scene.cast.every((who) => {
      const p = this.person(who)!
      return p.hidden || (!p.moving && !this.leaving(p))
    })
  }

  private leaving(p: Person) {
    return p.goal !== `${this.scenes.indexOf(this.scene)}`
  }

  /** 「聞く」を出してよい。 */
  get arrived() {
    // 途中から来る人の通り道は、遊ぶ人が押し出されて空くまで待つ。
    const late = this.scene.cast.some((who) => this.person(who)!.hidden)
    return (
      this.stage === this.scene &&
      this.ready >= (late ? 1 : 0.35) &&
      this.settled
    )
  }

  /** 移動中の先頭の人。いなければ、みんな場所に着いている。 */
  get leader() {
    if (this.returning) return undefined
    return this.scene.cast
      .map((who) => this.person(who)!)
      .find((p) => p.moving && !this.leaving(p))
  }

  private face(p: Person) {
    const talking = this.scene.cast.includes(p.who) && !this.leaving(p)
    const partners = this.people.filter(
      (o) =>
        o !== p &&
        talking &&
        !o.hidden &&
        this.scene.cast.includes(o.who) &&
        gap(o, p) < 4.5,
    )
    if (partners.length) {
      const x = partners.reduce((a, o) => a + o.x, 0) / partners.length,
        z = partners.reduce((a, o) => a + o.z, 0) / partners.length
      return Math.atan2(x - p.x, z - p.z)
    }
    if (this.player && gap(this.player, p) < 2.2)
      return Math.atan2(this.player.x - p.x, this.player.z - p.z)
    return p.z < 0 ? 0 : Math.PI
  }

  /** 自転車は持ち主の車道側に付いて行き、停める場所で手を離れる。 */
  private push(dt: number) {
    const c = this.cycle
    if (
      !c ||
      !this.ride ||
      this.scenes.indexOf(this.scene) < this.scenes.indexOf(this.ride)
    )
      return false
    if (this.parked) return false
    const { owner } = c
    const rack = this.rack(this.ride)
    let to = rack
    if (owner.legs.length === 2 && !owner.wait) this.held = true
    if (!this.held) return false
    if (owner.legs.length > 1) {
      if (owner.wait > 0) return false
      to = {
        x: owner.x + Math.sin(owner.angle) * 0.1 - Math.cos(owner.angle) * 0.62,
        z: owner.z + Math.cos(owner.angle) * 0.1 + Math.sin(owner.angle) * 0.62,
        angle: owner.angle - Math.PI / 2,
      }
    }
    const d = gap(c, to)
    const by = Math.min(d, (owner.speed * 1.25 + 0.7) * dt)
    if (d > 0) {
      c.x += ((to.x - c.x) * by) / d
      c.z += ((to.z - c.z) * by) / d
    }
    const spin = wrap(to.angle - c.angle)
    c.angle += clamp(damp(0, spin, 8, dt), -2.5 * dt, 2.5 * dt)
    if (d < 0.05 && to === rack) {
      c.x = rack.x
      c.z = rack.z
    }
    return true
  }
  private held = false
}

/** 住人ごとの前のコマの歩みと、待たせた長さ。 */
export type Phases = WeakMap<object, { phase: number; held: number }>

type Resident = {
  role: string
  range: number
  angle: number
  phase: number
  x: number
  z: number
}
/**
 * 歩いている住人と犬。物語の人が前を通る間は、住人の足を止めておく。
 * 住人の歩みは街の側で毎コマ進むので、進んだ分だけ戻す。
 */
export function passing(
  blocks: readonly {
    i: number
    j: number
    population: Resident[]
    animal?: {
      dog: boolean
      homeX: number
      homeZ: number
      x: number
      z: number
    }
  }[],
  size: number,
  people: readonly Person[],
  phases: Phases,
) {
  const out: Passer[] = []
  for (const b of blocks) {
    const left = b.i * size,
      top = b.j * size
    for (const a of b.population) {
      if (!a.range || a.role === 'boat') continue
      const x = left + a.x,
        z = top + a.z
      const cart = a.role === 'cart'
      let v = Math.cos(a.phase) * (cart ? 2.1 : 1.26)
      const ux = Math.cos(a.angle),
        uz = -Math.sin(a.angle)
      const before = phases.get(a)
      let held = 0
      if (
        before &&
        people.some((p) => {
          const d = Math.hypot(p.x - x, p.z - z)
          const toward = ((p.x - x) * ux + (p.z - z) * uz) * Math.sign(v)
          return (
            p.moving && !p.hidden && d < (cart ? 2.6 : 1.7) && toward > -0.2
          )
        })
      ) {
        held = before.held + (a.phase - before.phase) * Math.max(1, a.range)
        a.phase = before.phase
        v = 0
        // 互いに待ち続けないよう、しばらくふさいだら引き返す。
        if (held > 0.8) {
          a.phase = Math.PI - a.phase
          held = 0
        }
      }
      phases.set(a, { phase: a.phase, held })
      out.push({ x, z, r: cart ? 0.58 : 0.29, vx: ux * v, vz: uz * v })
    }
    const a = b.animal
    if (a?.dog)
      out.push({
        x: left + a.homeX + a.x,
        z: top + a.homeZ + a.z,
        r: 0.42,
        vx: 0,
        vz: 0,
      })
  }
  return out
}
