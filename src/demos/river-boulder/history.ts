import type { Boulder } from './boulders'

export const boulderTrack = (rock: Boulder) => {
  if (rock.moved === 0) return []
  const points: Pick<Boulder, 'x' | 'z'>[] = [rock.origin, ...rock.trail]
  const last = points.at(-1)!
  if (Math.hypot(last.x - rock.x, last.z - rock.z) > 0.00001) points.push(rock)
  return points
}

export const boulderHistory = (rock: Boulder) => {
  const diameter = Number((rock.radius * 2).toFixed(1))
  const movement =
    rock.firstDischarge === undefined
      ? 'まだ動いていない'
      : `毎秒 ${Math.round(rock.firstDischarge)} m³ で動いた`
  return `直径 ${diameter} m・${movement}`
}
