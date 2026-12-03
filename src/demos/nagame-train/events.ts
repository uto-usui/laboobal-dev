import { DAY_DISTANCE, timeOfDay, wrap } from './palette.ts'
import { hash, type Route, type RouteStart } from './route.ts'
import {
  CRUISE,
  STOP_LEAD,
  STOP_POSITION,
  STOP_TAIL,
  stopPoint,
} from './station-stop.ts'
import { cloudAt } from './weather.ts'

// 最速のふだんの走行を基準に、離す距離と動きの秒数を決める。
export const EVENT_SPEED = CRUISE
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
  'stop',
  'whale',
  'deer',
  'fireworks',
  'perched-birds',
] as const
export type EventKind = (typeof eventKinds)[number]
export type PreviewEvent = EventKind | 'stop-passing'
export const CLOUD = 4
const STATION = 5
const PASSING = 6
const LIGHTHOUSE = 7
const BALLOON = 8
const METEOR = 9
export const STOP = 10
export const WHALE = 11
export const DEER = 12
export const FIREWORKS = 13
export const PERCHED = 14
const METEOR_GAP = 15 * 60 * EVENT_SPEED + 120

export const isStation = (kind: number) => kind === STATION || kind === PASSING
export const eventLayer = (kind: number) =>
  kind < STATION || kind === PERCHED ? 0 : kind < BALLOON ? 1 : 2

export const stationSpeed = (event: RideEvent | undefined, target: number) =>
  event && isStation(event.kind) ? 11 : target

export function previewPhase(first?: PreviewEvent) {
  if (first === 'whale' || first === 'deer' || first === 'perched-birds')
    return timeOfDay.day
  if (first === 'stop' || first === 'stop-passing') return timeOfDay.day
  if (first === 'birds' || first === 'balloon') return timeOfDay.dusk
  if (first === 'crossing' || first === 'station' || first === 'cloud')
    return timeOfDay.day
  if (first) return timeOfDay.night
  return undefined
}

export const eventPhase = (s: number) =>
  wrap(timeOfDay.dusk + s / DAY_DISTANCE, 1)
export const rideDay = (s: number) =>
  Math.floor(timeOfDay.dusk + s / DAY_DISTANCE)

export class RideEvent {
  start = 0
  end = 0
  focus = 0
  key = 0
  phase = NaN
  kind = -1
  opposing = false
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
  return reach.bay || Math.abs(reach.curve.height / reach.curve.length) > 0.05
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
            : reach.bay
              ? reach.curve.start - 110
              : from
      if (end > approach && start < strongEnd(reach, i, from) + QUIET)
        return false
    }
    at = reach.end + 0.001
  }
  return true
}

export function previewScene(
  kind: PreviewEvent,
  start: RouteStart | undefined,
): RouteStart {
  if (kind === 'boat' || kind === 'lighthouse' || kind === 'whale')
    return 'seaside'
  if (kind === 'fireworks' && start === 'seaside') return start
  if (kind === 'deer') return start === 'meadow' ? start : 'valley'
  if (kind === 'perched-birds') return 'farmland'
  if (kind === 'cloud') return start === 'meadow' ? start : 'farmland'
  if (kind === 'meteor') return start === 'meadow' ? start : 'farmland'
  if (kind === 'balloon')
    return start === 'meadow' || start === 'valley' ? start : 'farmland'
  if (kind === 'stop' || kind === 'stop-passing')
    return start === 'meadow' ? start : 'farmland'
  if (kind === 'station' || kind === 'passing')
    return start === 'town' ? start : 'farmland'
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

  private lastStart = NaN
  private suppressed = false
  readonly route: Route

  constructor(route: Route, first?: PreviewEvent) {
    this.route = route
    this.opening.kind = 0
    this.opening.end = 260
    this.opening.key = route.seed ^ 9029
    this.opening.focus = 118
    this.opening.phase = timeOfDay.dusk
    if (!route.start) this.page(0)
    if (first) {
      const kind = first === 'stop-passing' ? STOP : eventKinds.indexOf(first)
      const reach = route.at(0)
      // 明るさや種を変えて比較するときも、最初の穏やかな区間を使う。
      const focus =
        kind === STOP ? this.previewStop() : Math.min(505, reach.end - 102)
      this.preview.start = focus - (kind === 1 ? 320 : kind === 3 ? 185 : 235)
      this.preview.end =
        this.preview.start +
        (kind === 1 ? 735 : kind === 2 ? 775 : kind === 0 ? 650 : 490)
      if (kind === CLOUD)
        this.preview.end = Math.min(this.preview.end, reach.end)
      this.preview.focus = focus
      this.preview.kind = kind
      this.preview.opposing = first === 'stop-passing'
      if (kind >= STATION) {
        const [before, after] = eventWindow(kind)
        this.preview.start = focus - before
        this.preview.end = focus + after
      }
      this.preview.key = route.seed ^ 0x9a71
    }
  }

  private candidates(number: number, page: EventPage) {
    const { route } = this
    const base = number * PAGE
    const limit = base + PAGE - GAP
    const first = base + (!route.start && number === 0 ? 560 : 0)
    const reserved: RideEvent[] = []
    const seed = route.seed
    const choose = (kind: number, lane?: number) => {
      const [before, after] = eventWindow(kind)
      const target =
        first +
        (lane === undefined ? 0 : (limit - first) * hash(seed, number, lane))
      let best: RideEvent | undefined
      let score = Infinity
      for (
        let i = 0, focus = first + 65 * hash(seed, number, 178);
        focus < limit;
        i++, focus += 73
      ) {
        const key = (number * 347 + i) ^ (seed | 0)
        const reach = route.at(focus)
        route.sampleSurface(focus, this.land, reach)
        const [, wet, town] = this.land
        const start = focus - before
        const end = focus + after
        if (!this.fits(kind, focus, start, end, reach, wet, town, number))
          continue
        const rank =
          Math.abs(focus - target) +
          (lane === undefined ? 0 : hash(key, 0, lane) * 850)
        if (
          rank >= score ||
          start < first ||
          end > limit ||
          !strongClear(route, start, end) ||
          reserved.some((other) => conflicts(start, end, other))
        )
          continue
        best ??= new RideEvent()
        best.start = start
        best.end = end
        best.focus = focus
        best.key = key
        best.kind = kind
        score = rank
        if (lane === undefined) break
      }
      if (best) reserved.push(best)
    }
    // 3 区間のうち 2 区間で停車駅を探し、3 駅の枠から一つを行き違いにする。
    const group = Math.floor(number / 3)
    const slot = wrap(number, 3)
    const skip = Math.floor(3 * hash(seed, group, 192))
    if (slot !== skip) {
      choose(STOP, 193)
      const station = reserved[0]
      if (station) {
        const ordinal = group * 2 + slot - Number(slot > skip)
        const trio = Math.floor(ordinal / 3)
        station.opposing =
          wrap(ordinal, 3) === Math.floor(3 * hash(seed, trio, 194))
      }
    }
    // 夜の中央までを含む区間だけがその晩を受け持つ。
    const beforeFireworks = reserved.length
    choose(FIREWORKS, 196)
    if (reserved.length === beforeFireworks && hash(seed, number, 182) < 0.64) {
      const roll = hash(seed, number, 180)
      const kind =
        roll < 0.5 ? WHALE : roll < 0.76 ? DEER : roll < 0.88 ? METEOR : BALLOON
      choose(kind, 181)
      if (reserved.length === beforeFireworks)
        choose(kind === WHALE ? DEER : WHALE, 181)
    }
    choose(LIGHTHOUSE, 188)
    // 3 駅を一組にすると、遠い距離から開いても同じ駅で行き違う。
    const beforeStations = reserved.length
    for (let i = 0; i < 3; i++) choose(STATION, 184 + i)
    if (reserved.length < beforeStations + 3) {
      // 選んだ駅が両隣の余白を使い切るときは、左から詰めて三つ置けるかを見る。
      reserved.length = beforeStations
      for (let i = 0; i < 3; i++) choose(STATION)
    }
    const hasStations = reserved.length === beforeStations + 3
    if (hasStations) {
      const stations = reserved.slice(beforeStations)
      stations.sort((a, b) => a.focus - b.focus)[2].kind = PASSING
    } else reserved.length = beforeStations
    choose(LIGHTHOUSE, 189)
    if (!hasStations || hash(seed, number, 187) < 0.86) choose(LIGHTHOUSE, 190)
    if (!hasStations) choose(LIGHTHOUSE, 191)
    reserved.sort((a, b) => a.start - b.start)

    page.count = 0
    const save = (
      start: number,
      end: number,
      focus: number,
      key: number,
      opposing = false,
    ) => {
      const event = page.events[page.count++]
      event.start = start
      event.end = end
      event.focus = focus
      event.key = key
      event.phase = eventPhase(start)
      event.opposing = opposing
    }
    let start = first + 40 + 135 * hash(seed, number, 171)
    let next = 0
    for (let i = 0; start < limit - 375 || next < reserved.length; i++) {
      const key = (number * 157 + i) ^ (seed | 0)
      const end = start + 375 + 280 * hash(key, 0, 172)
      const later = reserved[next]
      const ceiling = later ? later.start - GAP : limit
      if (end > ceiling) {
        if (start + 375 <= ceiling) {
          start += 27
          continue
        }
        if (!later) break
        page.events[page.count].weights.fill(0)
        page.events[page.count].weights[later.kind] = 1
        save(later.start, later.end, later.focus, later.key, later.opposing)
        next++
        start = later.end + GAP
        continue
      }
      const focus = start + (end - start) * 0.51
      const reach = route.at(focus)
      route.sampleSurface(focus, this.land, reach)
      const [, wet, town] = this.land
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
          weights[0] > 0 &&
          reach.scene === 2 &&
          openLand &&
          end - start >= 420
        )
          weights[PERCHED] = weights[0] * 2.4
        if (
          openLand &&
          town < 0.87 &&
          reach.scene !== 3 &&
          this.roadFits(focus)
        )
          weights[1] = 1 + 3 * town
        if (wet > 0.61) weights[2] = phase > 0.68 || phase < 0.013 ? 4.6 : 0.64
        if (openLand) weights[3] = 1.4
        if (
          openLand &&
          (reach.scene === 2 || reach.scene === 3) &&
          start > reach.start + reach.blend * 0.32 &&
          end < reach.end &&
          phase < 0.64 &&
          cloudAt(seed, focus) > 0.6
        )
          weights[CLOUD] = 3.2
        if (weights.some(positive)) {
          save(start, end, focus, key)
          start = end + GAP - 22 * Math.log(1 - hash(key, 0, 173))
          continue
        }
      }
      start += 30 + 25 * hash(key, 0, 174)
    }
  }

  private fits(
    kind: number,
    focus: number,
    start: number,
    end: number,
    reach: ReturnType<Route['at']>,
    wet: number,
    town: number,
    page: number,
  ) {
    const { scene } = reach
    const phase = eventPhase(focus)
    switch (kind) {
      case STOP:
        return wet < 0.18 && this.stopFits(focus, reach)
      case STATION:
        return wet < 0.26 && (scene === 2 || (scene === 0 && town < 0.88))
      case LIGHTHOUSE:
        return wet > 0.72
      case BALLOON:
        return (
          scene >= 2 &&
          wet < 0.22 &&
          ((phase >= 0.03 && phase < 0.11) || (phase >= 0.5 && phase < 0.6)) &&
          hash(this.route.seed, Math.floor(focus / 860), 176) < 0.72
        )
      case WHALE:
        return (
          scene === 1 &&
          wet > 0.87 &&
          start >= reach.start + reach.blend * 0.6 &&
          end <= reach.end &&
          eventPhase(start) >= 0.045 &&
          eventPhase(start) < phase &&
          eventPhase(end) <= 0.65 &&
          phase < 0.65
        )
      case DEER:
        return (
          (scene === 3 || scene === 4) &&
          wet < 0.15 &&
          start >= reach.start + reach.blend * 0.5 &&
          end <= reach.end &&
          phase >= 0.07 &&
          phase <= 0.59
        )
      case FIREWORKS: {
        const night = rideDay(focus)
        const midnight = focus + (0.878 - phase) * DAY_DISTANCE
        // 駅や橋に譲って候補が落ちるぶんを見込んで、候補の晩を多めに取る。
        return (
          scene !== 4 &&
          phase >= 0.81 &&
          phase <= 0.945 &&
          Math.floor(midnight / PAGE) === page &&
          hash(this.route.seed, night, 195) < 0.52
        )
      }
      default:
        return (
          phase >= 0.77 &&
          wet < 0.6 &&
          scene !== 4 &&
          focus >= page * PAGE + METEOR_GAP / 2 &&
          focus <= (page + 1) * PAGE - METEOR_GAP / 2
        )
    }
  }

  private previewStop() {
    const [before, after] = eventWindow(STOP)
    for (let focus = 480; ; focus += 45) {
      if (
        this.stopFits(focus, this.route.at(focus)) &&
        strongClear(this.route, focus - before, focus + after)
      )
        return focus
    }
  }

  private stopFits(focus: number, reach: ReturnType<Route['at']>) {
    const point = stopPoint(focus)
    if (
      (!this.route.start && Math.abs(focus) < 1300) ||
      (reach.scene !== 2 && reach.scene !== 3)
    )
      return false
    // 進入までに巡航へ戻れる土地を選ぶ。分岐の端にも急なカーブを入れない。
    for (let offset = -420; offset <= 350; offset += 35) {
      const s = point + offset
      const land = this.route.at(s)
      this.route.sampleSurface(s, this.land, land)
      if (
        this.land[1] > 0.28 ||
        this.route.targetSpeed(s, this.land[2], land) < CRUISE ||
        Math.abs(this.route.pitch(s, land)) > 0.025
      )
        return false
    }
    return true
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

  visible(s: number, switching: boolean) {
    const event = this.at(s)
    const start = event?.start ?? NaN
    if (start !== this.lastStart) {
      this.lastStart = start
      this.suppressed =
        switching && (event?.kind === 3 || isStation(event?.kind ?? -1))
    }
    return this.suppressed ? undefined : event
  }

  nearestStop(s: number, before: number, after: number) {
    const start = s - before
    const end = s + after
    const preview = this.preview
    const point = stopPoint(preview.focus)
    let nearest =
      preview.kind === STOP && point >= start && point <= end
        ? preview
        : undefined
    let gap = nearest ? Math.abs(s - point) : Infinity
    for (let b = Math.floor(start / PAGE); b <= Math.floor(end / PAGE); b++) {
      const page = this.page(b)
      for (let i = 0; i < page.count; i++) {
        const event = page.events[i]
        if (
          event.kind !== STOP ||
          (preview.kind >= 0 && event.start < preview.end + GAP)
        )
          continue
        const point = stopPoint(event.focus)
        if (point > end) break
        const distance = Math.abs(s - point)
        if (point >= start && distance < gap) {
          nearest = event
          gap = distance
        }
      }
    }
    return nearest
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

// 位置は注目する物の座標。前後の余白には進入と退出も含める。
const windows = [
  [265, 227],
  [265, 227],
  [435, 405],
  [450, 515],
  [90, 105],
  [STOP_LEAD - STOP_POSITION, STOP_TAIL + STOP_POSITION],
  [385, 390],
  [280, 280],
  [420, 570],
  [270, 240],
] as const
const eventWindow = (kind: number) => windows[kind - STATION]
const conflicts = (start: number, end: number, other: RideEvent) =>
  start < other.end + GAP && end > other.start - GAP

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
