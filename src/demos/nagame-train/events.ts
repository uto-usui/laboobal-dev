import { DAY_DISTANCE, timeOfDay, wrap } from './palette.ts'
import { hash, type Route, type RouteStart } from './route.ts'

// 最速のふだんの走行を基準に、離す距離と動きの秒数を決める。
export const EVENT_SPEED = 15
const GAP = 20 * EVENT_SPEED
const QUIET = 40 * EVENT_SPEED
const PAGE = 18_000
export const eventKinds = [
  'birds',
  'car',
  'boat',
  'crossing',
  'cloud',
  'station',
  'passing',
  'lighthouse',
  'balloon',
  'meteor',
] as const
export type EventKind = (typeof eventKinds)[number]
export type FirstEvent = (typeof eventKinds)[0 | 1 | 2 | 3]

export const eventPhase = (s: number) =>
  wrap(timeOfDay.dusk + s / DAY_DISTANCE, 1)

export class RideEvent {
  start = 0
  end = 0
  focus = 0
  key = 0
  phase = NaN
  kind = -1
  readonly weights = new Float64Array(eventKinds.length)
}

class EventPage {
  number = Infinity
  count = 0
  older = -1
  latest = -1
  readonly events = Array.from(
    { length: Math.ceil(PAGE / GAP) },
    () => new RideEvent(),
  )
}

// 強い瞬間として数えるのは、既存の地形で視線が最も大きく移る部分。
function strongStart(reach: ReturnType<Route['at']>, i: number) {
  if (i === 0)
    return reach.tunnel.start === reach.tunnel.end
      ? Infinity
      : reach.tunnel.middle - 34
  if (i === 1)
    return reach.bridge.start === reach.bridge.end
      ? Infinity
      : reach.bridge.middle - 23
  return Math.abs(reach.curve.height / reach.curve.length) > 0.05
    ? reach.curve.start + reach.curve.length * 0.45
    : Infinity
}

function strongEnd(reach: ReturnType<Route['at']>, i: number, start: number) {
  return start + (i === 0 ? 68 : i === 1 ? 46 : reach.curve.length * 0.1)
}

export function* strongMoments(route: Route, start: number, end: number) {
  for (let at = start; at < end + 160; ) {
    const reach = route.at(at)
    for (let i = 0; i < 3; i++) {
      const from = strongStart(reach, i)
      if (from < end) yield [from, strongEnd(reach, i, from)] as const
    }
    at = reach.end + 0.001
  }
}

export function strongClear(route: Route, start: number, end: number) {
  for (let at = start - QUIET - 68; at < end + 160; ) {
    const reach = route.at(at)
    for (let i = 0; i < 3; i++) {
      const from = strongStart(reach, i)
      if (!Number.isFinite(from)) continue
      const approach =
        i === 0
          ? reach.tunnel.start - 65
          : i === 1
            ? reach.bridge.start - 45
            : from
      if (end > approach && start < strongEnd(reach, i, from) + QUIET)
        return false
    }
    at = reach.end + 0.001
  }
  return true
}

export function previewScene(
  kind: FirstEvent,
  start: RouteStart | undefined,
): RouteStart {
  if (kind === 'boat') return 'seaside'
  if (kind === 'birds')
    return start === 'farmland' || start === 'meadow' ? start : 'seaside'
  return start === 'farmland' || start === 'meadow' || start === 'town'
    ? start
    : 'farmland'
}

export class Events {
  readonly preview = new RideEvent()
  readonly opening = new RideEvent()
  private readonly pages = Array.from({ length: 3 }, () => new EventPage())
  private readonly scratch = new EventPage()
  private readonly origin = new EventPage()
  private readonly land = new Float64Array(5)

  readonly route: Route

  constructor(route: Route, first?: FirstEvent) {
    this.route = route
    this.opening.kind = 0
    this.opening.end = 260
    this.opening.key = route.seed ^ 9029
    this.opening.focus = 118
    this.opening.phase = timeOfDay.dusk
    if (!route.start) this.page(0)
    if (first) {
      const kind = eventKinds.indexOf(first)
      const reach = route.at(0)
      // 明るさや種を変えて比較するときも、最初の穏やかな区間を使う。
      const focus = Math.min(505, reach.end - 102)
      this.preview.start = focus - (kind === 1 ? 320 : kind === 3 ? 185 : 235)
      this.preview.end =
        this.preview.start +
        (kind === 1 ? 735 : kind === 2 ? 775 : kind === 0 ? 650 : 490)
      this.preview.focus = focus
      this.preview.kind = kind
      this.preview.key = route.seed ^ 0x9a71
    }
  }

  private candidates(number: number, page: EventPage) {
    const { route } = this
    const base = number * PAGE
    page.count = 0
    let start = base + 40 + 170 * hash(route.seed, number, 171)
    if (!route.start && number === 0) start = Math.max(0, start - base) + 630
    for (let i = 0; start < base + PAGE - GAP - 375; i++) {
      const key = (number * 157 + i) ^ (route.seed | 0)
      const end = Math.min(
        base + PAGE - GAP,
        start + 375 + 280 * hash(key, 0, 172),
      )
      const focus = start + (end - start) * 0.51
      const reach = route.at(focus)
      route.sampleSurface(focus, this.land, reach)
      const wet = this.land[1]
      const town = this.land[2]
      const phase = eventPhase(focus)
      const openLand =
        reach.scene !== 4 &&
        wet < 0.28 &&
        !route.tunnelAt(focus, 95) &&
        !reach.bridge.covers(focus, 175)
      const weights = page.events[page.count].weights
      weights.fill(0)
      if (strongClear(route, start, end)) {
        if (
          eventPhase(start) >= 0.008 &&
          phase < 0.667 &&
          eventPhase(end) < 0.667 &&
          eventPhase(end) > phase
        )
          weights[0] = (wet > 0.6 ? 3 : 1) * (phase > 0.45 ? 2.3 : 1)
        if (
          openLand &&
          town < 0.87 &&
          reach.scene !== 3 &&
          this.roadFits(focus)
        )
          weights[1] = 1 + 3 * town
        if (wet > 0.61) weights[2] = phase > 0.68 || phase < 0.013 ? 4.6 : 0.64
        if (openLand) weights[3] = 1.4
        // 後半の種類も、土地・時刻を満たすときだけ同じ候補に重みを入れる。
        if (weights.some(positive)) {
          const event = page.events[page.count++]
          event.start = start
          event.end = end
          event.focus = focus
          event.key = key
          event.phase = eventPhase(start)
          start =
            Math.max(start + GAP, end) - 56 * Math.log(1 - hash(key, 0, 173))
          continue
        }
      }
      start += 55 + 28 * hash(key, 0, 174)
    }
  }

  private roadFits(center: number) {
    for (let offset = -75; offset <= 75; offset += 75) {
      this.route.sampleSurface(center + offset, this.land)
      if (this.land[1] >= 0.28 || this.land[0] > 12) return false
    }
    return true
  }

  private page(number: number) {
    const page =
      number === 0 && !this.route.start
        ? this.origin
        : this.pages[wrap(number, this.pages.length)]
    if (page.number === number) return page
    this.candidates(number, page)
    const previous =
      number === 1 && !this.route.start
        ? this.origin
        : this.pages[wrap(number - 1, this.pages.length)]
    let older = previous.older
    let latest = previous.latest
    if (previous.number !== number - 1) {
      // 前の2種類にかかわらず結果が同じになる2回を探せば、途中から同じ並びを再現できる。
      const scratch = this.scratch
      let back = number - 1
      let later = -1
      let found = false
      let resume = 0
      for (; !found; back--) {
        if (back === 0 && !this.route.start) {
          older = this.origin.older
          latest = this.origin.latest
          break
        }
        this.candidates(back, scratch)
        for (let i = scratch.count - 1; i >= 0; i--) {
          const forced = pick(scratch.events[i], -1, -1, true)
          if (forced >= 0 && later >= 0) {
            older = forced
            latest = later
            resume = i + 2
            found = true
            break
          }
          later = forced
        }
        if (found) break
      }
      // 2回が区間をまたぐ場合は、次の区間の最初も読み飛ばす。
      for (let b = found ? back : back + 1; b < number; b++) {
        if (b !== back) this.candidates(b, scratch)
        for (let i = Math.max(0, resume); i < scratch.count; i++) {
          const next = pick(scratch.events[i], older, latest)
          older = latest
          latest = next
        }
        resume = Math.max(0, resume - scratch.count)
      }
    }
    if (number === 0 && !this.route.start) {
      older = latest
      latest = this.opening.kind
    }
    for (let i = 0; i < page.count; i++) {
      const event = page.events[i]
      event.kind = pick(event, older, latest)
      older = latest
      latest = event.kind
    }
    page.older = older
    page.latest = latest
    page.number = number
    return page
  }

  at(s: number) {
    const preview = this.preview
    if (preview.kind >= 0 && s < preview.end + GAP)
      return s >= preview.start && s < preview.end ? preview : undefined
    if (!this.route.start && s >= -GAP && s < this.opening.end + GAP)
      return s >= 0 && s < this.opening.end ? this.opening : undefined
    const page = this.page(Math.floor(s / PAGE))
    for (let i = 0; i < page.count; i++) {
      const event = page.events[i]
      if (s < event.start) break
      if (
        s < event.end &&
        (preview.kind < 0 || event.start >= preview.end + GAP)
      )
        return event
    }
    return undefined
  }

  roads(s: number, out: Float32Array, origin: number) {
    out.fill(0)
    const preview = this.preview
    let n = 0
    if (preview.kind >= 0 && Math.abs(preview.focus - s) < 820) {
      n = writeRoad(out, n, preview, origin)
    }
    for (
      let b = Math.floor((s - 820) / PAGE);
      b <= Math.floor((s + 820) / PAGE);
      b++
    ) {
      const page = this.page(b)
      for (let i = 0; i < page.count; i++) {
        const event = page.events[i]
        if (n >= out.length || event.focus > s + 820) break
        if (
          event.focus < s - 820 ||
          (preview.kind >= 0 && event.start < preview.end + GAP)
        )
          continue
        n = writeRoad(out, n, event, origin)
      }
    }
  }

  *between(start: number, end: number) {
    if (!this.route.start && start <= 0 && end > 0) yield this.opening
    for (let b = Math.floor(start / PAGE); b * PAGE < end; b++) {
      const page = this.page(b)
      for (let i = 0; i < page.count; i++) {
        const event = page.events[i]
        if (event.start >= start && event.start < end) yield event
      }
    }
  }
}

const positive = (weight: number) => weight > 0

function pick(event: RideEvent, older: number, latest: number, forced = false) {
  const { weights } = event
  let total = 0
  for (let i = 0; i < weights.length; i++)
    total += weights[i] * (i === older || i === latest ? 0.3 : 1)
  const ticket = hash(event.key, 0, 175)
  let before = 0
  for (let i = 0; i < weights.length; i++) {
    const weight = weights[i] * (i === older || i === latest ? 0.3 : 1)
    if (weight === 0) continue
    const after = before + weight
    if (forced) {
      const rest = Math.max(0, total - after)
      if (
        ticket >= before / (before + (total - before) * 0.3) &&
        ticket < (after * 0.3) / (after * 0.3 + rest)
      )
        return i
    } else if (ticket * total < after) return i
    before = after
  }
  return -1
}

export const CAR_LANE = -9.5
export const CAR_TURN_BACK = 188

function writeRoad(
  out: Float32Array,
  n: number,
  event: RideEvent,
  origin: number,
) {
  if (event.kind === 1) {
    out[n++] = event.start - 190 - origin
    out[n++] = event.end + 175 - origin
    out[n++] = event.end - CAR_TURN_BACK - origin
    out[n++] = 1
  } else if (event.kind === 3) {
    out[n++] = event.focus - origin
    out[n++] = 0.1 + hash(event.key, 0, 269) * 0.2
    out[n++] = 0
    out[n++] = 2
  }
  return n
}
