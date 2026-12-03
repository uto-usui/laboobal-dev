import { smooth } from './palette.ts'
import type { Route } from './route.ts'

const DEPARTURE = 12
const EMPTY = 2.5
const ARRIVAL = 10.5
const STILL = 0.4
const RELATIVE_SPEED = 6

// 215 m の画角では 6 m/s のまま両端まで進むと 25 秒に収まらない。
// 発進と停止の 1 秒で 6 m/s に出入りし、画面の端へ向かう間に距離を稼ぐ。
export function edgeTravel(time: number, duration: number, distance: number) {
  if (time <= 1) return RELATIVE_SPEED * time ** 3 * (1 - time * 0.5)
  const t = (time - 1) / (duration - 1)
  const first = RELATIVE_SPEED / 2
  return (
    first +
    (distance - first) * smooth(t) +
    RELATIVE_SPEED * (duration - 1) * t * (1 - t) ** 2
  )
}

export class TrainChange {
  mode: 'home' | 'depart' | 'empty' | 'arrive' | 'tunnel' | 'still' = 'home'
  elapsed = 0
  active: number
  pending: number
  boreStart = 0
  boreEnd = 0
  arrivalVisible = false

  constructor(active: number) {
    this.active = active
    this.pending = active
  }

  private enter(mode: TrainChange['mode']) {
    this.mode = mode
    this.elapsed = 0
  }

  choose(
    next: number,
    reduced: boolean,
    route: Route,
    s: number,
    fromHalf: number,
    toHalf: number,
    ahead: number,
  ) {
    this.pending = next
    if (this.mode === 'still' && reduced) return
    if (reduced) {
      this.enter(next === this.active ? 'home' : 'still')
      return
    }
    if (this.mode !== 'home') return
    if (next === this.active) return

    const limit = s + fromHalf + ahead
    const margin = Math.max(fromHalf, toHalf) + 10
    for (let cursor = s; cursor <= limit; ) {
      const reach = route.at(cursor)
      const bore =
        route.tunnelAt(cursor, 0, reach) ?? route.at(reach.end + 0.001).tunnel
      if (
        bore.start < bore.end &&
        bore.start <= limit &&
        bore.end - margin >= s
      ) {
        this.boreStart = bore.start
        this.boreEnd = bore.end
        this.enter('tunnel')
        return
      }
      cursor = reach.end + 0.001
    }
    this.enter('depart')
  }

  advance(dt: number, center: number, fromHalf: number, toHalf: number) {
    this.elapsed += dt
    if (this.mode === 'still') {
      if (this.elapsed - dt < STILL / 2 && this.elapsed >= STILL / 2)
        this.active = this.pending
      if (this.elapsed >= STILL)
        this.enter(this.active === this.pending ? 'home' : 'still')
    } else if (this.mode === 'tunnel') {
      // 新旧どちらの編成も外から見えない区間で、最後の選択を反映する。
      const margin = Math.max(fromHalf, toHalf) + 10
      if (center >= this.boreStart + margin && center <= this.boreEnd - margin)
        this.active = this.pending
      if (center >= this.boreEnd - margin)
        this.enter(this.active === this.pending ? 'home' : 'depart')
    } else if (this.mode === 'depart' && this.elapsed >= DEPARTURE) {
      this.elapsed -= DEPARTURE
      this.mode = 'empty'
    } else if (this.mode === 'empty' && this.elapsed >= EMPTY) {
      this.elapsed -= EMPTY
      this.active = this.pending
      this.mode = 'arrive'
      this.arrivalVisible = false
    } else if (this.mode === 'arrive') {
      if (!this.arrivalVisible) this.active = this.pending
      if (this.elapsed >= ARRIVAL)
        this.enter(this.active === this.pending ? 'home' : 'depart')
    }
  }

  displacement(distance: number) {
    if (this.mode === 'depart')
      return edgeTravel(this.elapsed, DEPARTURE, distance)
    if (this.mode === 'arrive')
      return -edgeTravel(ARRIVAL - this.elapsed, ARRIVAL, distance)
    return 0
  }

  get visibility() {
    if (this.mode === 'empty') return 0
    if (this.mode === 'still')
      return smooth(Math.abs(1 - (2 * this.elapsed) / STILL))
    return 1
  }
}
