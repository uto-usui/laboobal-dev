import * as T from 'three'
import { headlights, trainModel, slideDoors } from './train-model'
import { clamp } from '../../shared/math'
import { inMirror, transient } from './reflection'
import { liftDisplays } from './lift-displays'
import { departures } from './departures'
import { trains } from './temporal'
import { halfWidth, islands, height } from './layout'
import type { Walker } from './movement'

// 実在のダイヤとは独立した夕方の時計。到着と発車を別のホームで少しずつずらす。
const clockStart = 17 * 3600 + 10 * 60
export const period = 150
const destinations = ['千葉', '津田沼', '立川', '高尾', '東京', '東京']
const seconds = [52, 127, 86, 12, 116, 34]

export function stationClock(t: number) {
  const mins = Math.floor((clockStart + t) / 60)
  return [Math.floor(mins / 60) % 24, mins % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

export function service(track: number, time: number) {
  const local = track < 3
  const island = islands[Math.floor((6 - track) / 2)]
  const z = island + (track % 2 ? 1 : -1) * (halfWidth + 1.75)
  const dwell = local ? 29 : 19
  const phase =
    ((time - seconds[track - 1] + period * 1.5) % period) - period / 2
  const elapsed = phase > 0 ? phase : Math.min(0, phase + dwell)
  const duration = Math.abs(elapsed)
  const ramp = Math.min(duration, 17)
  const distance = 0.48 * ramp * ramp + (duration - ramp) * 16.32
  const dir = track === 3 || track === 4 ? -1 : 1
  const x = (local ? 1 : Math.sign(elapsed) * dir) * distance
  const status =
    phase > 0
      ? ''
      : phase >= -4
        ? '発車'
        : phase >= -dwell
          ? '停車中'
          : phase >= -dwell - 15
            ? '到着'
            : ''
  const row = {
    track,
    time: stationClock(time - phase + (phase > 0 ? period : 0)),
    destination: destinations[track - 1],
    type: local ? '各停' : track === 4 || track === 6 ? '中央特快' : '快速',
    status,
  }
  const f = clamp(Math.min(phase + dwell - 0.4, -phase - 0.15) / 1.1, 0, 1)
  const open = f * f * (3 - 2 * f)
  const trip = Math.round((time - phase - seconds[track - 1]) / period)
  return { x, z, island, row, phase, dwell, open, trip, speed: ramp / 17 }
}

export function traffic(scene: T.Scene, env: T.IUniform) {
  const show = departures(scene)
  const updateLifts = liftDisplays(scene)
  const until: number[] = []
  const local = trainModel(true),
    rapid = trainModel(false),
    express = trainModel(false, true)
  const tracks = seconds.map((_, i) => {
    const train = (i < 2 ? local : i % 2 ? express : rapid).clone()
    for (const child of train.children) {
      const material = (child as T.Mesh<T.BufferGeometry, T.ShaderMaterial>)
        .material
      material.uniforms.bridgeMap = env
    }
    // 集電装置まで含めても列車は反射のクリップ面より下にある。
    inMirror.set(train, (active) => {
      train.visible = !active
    })
    transient.add(train)
    trains[i].half = new T.Box3().setFromObject(train).max.x
    scene.add(train)
    return {
      train,
      last: Infinity,
      open: 0,
      east: undefined as boolean | undefined,
    }
  })
  let previous = -1
  return (time: number, p: Walker, lower: boolean) => {
    let door: boolean | undefined
    let passing = 0,
      chime = false
    const rows = tracks.map((item, i) => {
      const track = i + 1
      const { x, z, island, phase, dwell, speed, row, open } = service(
        track,
        time,
      )
      until[i] = phase > 0 ? period - phase : -phase
      item.train.position.set(x, 0, z)
      Object.assign(trains[i], { x, z })
      item.train.visible = lower && Math.abs(x - p.x) < 335
      const east = track < 3 ? phase > -dwell * 0.5 : track >= 5
      if (item.east !== east) {
        headlights(item.train, east)
        item.east = east
      }
      if (item.open !== open) {
        slideDoors(item.train, track % 2 ? -open : open)
        item.open = open
      }
      const separation = Math.max(
        0,
        Math.abs(x - p.x) - (track < 3 ? 100 : 120),
      )
      const near = 1 - clamp(separation / 90, 0, 1)
      const gain =
        p.y === 6 ? 0.26 : clamp(1 - Math.abs(p.z - island) / 23, 0.04, 1)
      passing = Math.max(passing, near * speed * gain)
      // 隣の列車の走行音が大きくても、今いるホームのドア音は時刻に合わせる。
      if (p.y < height && Math.abs(p.z - island) < halfWidth) {
        if (item.last < -dwell && phase >= -dwell) door = true
        if (item.last < -1.25 && phase >= -1.25) door = false
      }
      const cue = -dwell - 14
      if (gain > 0.2 && item.last < cue && phase >= cue) chime = true
      item.last = phase
      return row
    })
    if (Math.floor(time) !== previous) {
      previous = Math.floor(time)
      const minute = Math.floor((time + clockStart) / 60)
      const following = [1, 2].map((track) => service(track, time + period).row)
      show(rows, minute, following)
      updateLifts(rows, until, minute)
    }
    return { passing, chime, door }
  }
}
