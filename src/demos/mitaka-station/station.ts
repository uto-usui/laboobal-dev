import { stairWall, stairFrames } from './store-layout'
import { ivy } from './ivy'
import { atrium } from './atrium'
import { loadAtrium } from './atrium-model'
import { escalators } from './escalator'
import { upperLanding } from './amenities'
import { elevators } from './elevators'
import { stores } from './interiors'
import { posters } from './posters'
import * as T from 'three'
import { boxes, stationParts } from './boxes'
import { surface } from './finishes'
import {
  hall,
  bay,
  eastLimit,
  eastStair,
  height,
  ramps,
  run,
  openingLength,
  enclosed,
} from './layout'
import { concourse } from './concourse'
import { fittings } from './fittings'
import { lettering } from './lettering'
import { bridge } from './bridge'
import { structure } from './structure'
import { fixtures } from './fixtures'
import { platforms } from './platforms'
import { createSigns } from './signs'

import { westPrint } from './west-print'
import { westSteps } from './west-steps'

export function station(scene: T.Scene, renderer?: T.WebGLRenderer) {
  const parts = stationParts()
  const batch = boxes(scene, parts)
  const { box } = batch
  const signs = createSigns(scene)
  const poster = posters(scene)
  for (const [i, x] of stairFrames.entries())
    poster(i, x, 7.534, stairWall.z - stairWall.d / 2 - 0.078, 0.785, 1.247, 2)
  elevators(scene, parts.material.uniforms.insideMap, box, signs.sign)
  const prints = westPrint(scene)
  stores(scene, box, prints, parts.material.uniforms.insideMap)
  concourse(box, signs.sign)
  upperLanding(box, signs.sign)
  const upper = atrium(scene, (x, y, z, w, h, d, coat) =>
    parts.grid.sample(
      x,
      y,
      z,
      w,
      h,
      d,
      typeof coat === 'number' ? coat : coat.color,
    ),
  )
  ivy(scene)
  const below = new T.Group()
  scene.add(below)
  const ground = boxes(below, parts, true)
  platforms(ground.box, signs.sign)
  structure(box)
  bridge(ground.box)
  ground.finish()
  fixtures(box, signs.sign)
  const labels = lettering(scene)
  fittings(box, labels.put)
  labels.finish()
  const platformBelts = escalators(scene)
  const model = loadAtrium(upper, scene, parts.material, renderer)
  const updateBelts = (time: number) => {
    platformBelts(time)
    model.update(time)
  }
  updateBelts(0)
  const steel = surface(0x4c606e, 'metal')
  const stone = surface(0xaaa6a0, 'stone')
  const trim = 0xe1ded2
  // ホームに面した固定壁は踏段の種類によらず同じ仕上げ。
  const cladding = surface(0xcac5ba, 'panel')
  // 開口を横切る床が残らないよう、階段の端で床を分割する。
  const cuts = [
    ...new Set([
      hall.west,
      hall.east,
      ...ramps.flatMap((r) => [r.top, r.top + r.sign * openingLength(r)]),
    ]),
  ]
    .filter((x) => x >= hall.west && x <= hall.east)
    .sort((a, b) => a - b)
  const openings = [...ramps].sort((a, b) => a.z - b.z)
  for (let i = 1; i < cuts.length; i++) {
    const x = (cuts[i - 1] + cuts[i]) / 2
    const width = cuts[i] - cuts[i - 1]
    let start = -hall.south
    const floor = (end: number) =>
      box(x, height - 0.2, (start + end) / 2, width, 0.4, end - start, stone)
    for (const r of openings) {
      if ((x - r.top) * r.sign > 0 && (x - r.top) * r.sign < openingLength(r)) {
        floor(r.z - r.width / 2)
        start = r.z + r.width / 2
      }
    }
    floor(hall.south)
  }
  box(bay.x, height - 0.2, bay.z, bay.w, 0.4, bay.d, stone)
  box(-33, height - 0.2, 0, 10, 0.4, 33, stone)
  box(0, height - 0.2, 28, 6, 0.4, 6, stone)
  for (const r of ramps) {
    const inset = Math.min(
      openingLength(r),
      r.sign < 0 ? r.top - hall.west : eastLimit(r.z) - r.top,
    )
    // 広場に面した開口の手すりと床端は、上階の縁と一緒に書き出す。
    const plaza = r.top === eastStair && r.z === 0
    if (inset > 0) {
      if (!plaza) {
        for (const side of [-1, 1]) {
          const z = r.z + (side * r.width) / 2
          box(
            r.top + (r.sign * inset) / 2,
            height + 0.53,
            z,
            inset,
            1.06,
            0.1,
            enclosed(r) ? surface(0xe5e4da, 'stucco') : trim,
          )
          box(
            r.top + (r.sign * inset) / 2,
            height + 1.09,
            z,
            inset,
            0.14,
            0.176,
            surface(0xaeb2ae, 'cap'),
            0,
            0,
            'cap',
          )
        }
      }
      if (!r.belt) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < inset / 2; i++) {
            const x = r.top + r.sign * (1 + 2 * i)
            const z = r.z + side * (r.width / 2 + 0.055)
            if (!plaza) box(x, height + 0.54, z, 1.96, 0.96, 0.04, steel)
            poster(
              side > 0 ? 5 - i : i,
              x,
              height + 0.54,
              z + side * 0.024,
              1.84,
              0.85,
              side > 0 ? 0 : 2,
            )
          }
        }
      }
      if (!plaza) {
        const end = r.top + r.sign * inset
        box(end, height + 0.53, r.z, 0.14, 1.06, r.width, trim)
        box(
          end,
          height + 1.09,
          r.z,
          0.172,
          0.14,
          r.width,
          surface(0xaeb2ae, 'cap'),
          0,
          0,
          'cap',
        )
      }
    }
    if (enclosed(r)) {
      westSteps(r, box, prints, signs.sign)
      continue
    }
    if (r.belt) continue
    const steps = 36
    for (let i = 0; i < steps; i++) {
      const s = (i + 0.5) / steps
      const x = r.top + r.sign * run * s
      const y = height * (1 - s)
      box(
        x,
        (y - 0.24) / 2 - 0.03,
        r.z,
        run / steps,
        Math.max(0.04, y - 0.18),
        r.width,
        cladding,
      )
      box(x, y - 0.12, r.z, run / steps, 0.24, r.width, stone)
      box(x + r.sign * 0.145, y, r.z, 0.042, 0.014, r.width - 0.08, 0xe0bf55)
    }
    for (const side of [-1, 1]) {
      const z = r.z + side * (r.width / 2 - 0.05)
      for (let i = 0; i <= 8; i++) {
        const s = i / 8
        box(
          r.top + run * r.sign * s,
          height * (1 - s) + 0.423,
          z,
          0.053,
          0.91,
          0.053,
          steel,
          0,
          0,
          'post',
        )
      }
    }
  }
  prints.finish()
  batch.finish()
  signs.finish()
  parts.material.uniforms.probes.value = parts.grid.solve()
  return {
    updateBelts,
    below,
    material: parts.material,
    ready: model.ready,
    upper,
  }
}
