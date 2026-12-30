import type { PlatformLight } from './render'
import { baseStation } from './base-station'
import { standIn, transient } from './reflection'
import { stairWall, stairFrames } from './store-layout'
import { atrium } from './atrium'
import { loadPlace } from './places'
import { passengerDecoder } from './people/decoder'
import { loadAtrium } from './atrium-model'
import { escalators } from './escalator'
import { upperLanding } from './amenities'
import { elevators } from './elevators'
import { stores } from './interiors'
import { posters } from './posters'
import * as T from 'three'
import { boxes, stationParts, type Box } from './boxes'
import { surface } from './finishes'
import {
  hall,
  bays,
  eastLimit,
  height,
  ramps,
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
import { westLanding } from './west-steps'

export function station(
  scene: T.Scene,
  renderer?: T.WebGLRenderer,
  progressive?: {
    start: Promise<{ visible: Promise<void> } | null>
    changed(): void
  },
  light?: PlatformLight,
) {
  const parts = stationParts()
  light?.architecture?.(parts.material)
  const batch = boxes(scene, parts)
  const { box } = batch
  const signs = createSigns(scene)
  const poster = posters(scene)
  for (const [i, x] of stairFrames.entries())
    poster(i, x, 7.534, stairWall.z - stairWall.d / 2 - 0.078, 0.785, 1.247, 2)
  const prints = westPrint(scene)
  const base = baseStation(parts, prints.material)
  scene.add(base.root)
  transient.add(base.root)
  standIn.add(base.root)
  stores(scene, box, parts.material.uniforms.insideMap, base.east.root)
  elevators(
    scene,
    base.east.root,
    parts.material.uniforms.insideMap,
    base.east.box,
    base.east.sign,
  )
  const volume: Box = (x, y, z, w, h, d, coat) =>
    parts.grid.sample(
      x,
      y,
      z,
      w,
      h,
      d,
      typeof coat === 'number' ? coat : coat.color,
    )
  concourse(
    box,
    signs.sign,
    volume,
    base.stairs.box,
    base.gates.box,
    base.gates.sign,
    base.platform.box,
    base.east,
  )
  base.east.finish()
  base.stairs.finish()
  upperLanding(box, signs.sign)
  const upper = atrium(scene, volume)
  const below = new T.Group()
  scene.add(below)
  const ground = boxes(below, parts, true)
  below.add(base.platform.root)
  transient.add(base.platform.root)
  standIn.add(base.platform.root)
  platforms(
    light?.platformBoxes?.(ground.box) ?? ground.box,
    signs.sign,
    base.platform,
  )
  structure(box, base.platform.box)
  bridge(ground.box)
  ground.finish()
  fixtures(box, signs.sign, base.gates.box, base.platform)
  const labels = lettering(scene)
  fittings(box, labels.put, base.gates.box, base.gates.label, base.platform)
  base.platform.finish()
  base.gates.finish()
  labels.finish()
  const platformBelts = escalators(scene)
  let upperBelts = base.belts
  let elapsed = 0
  const updateBelts = (time: number) => {
    platformBelts(time)
    elapsed = time
    upperBelts(time)
  }
  updateBelts(0)
  const stone = surface(0xaaa6a0, 'stone')
  const trim = 0xe1ded2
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
  for (const bay of bays)
    box(bay.x, height - 0.2, bay.z, bay.w, 0.4, bay.d, stone)
  box(-33, height - 0.2, 0, 10, 0.4, 33, stone)
  box(0, height - 0.2, 28, 6, 0.4, 6, stone)
  for (const r of ramps) {
    const inset = Math.min(
      openingLength(r),
      r.sign < 0 ? r.top - hall.west : eastLimit(r.z) - r.top,
    )
    if (!r.belt) {
      // 囲いは GLB の曲げ板。駅の照度格子には開口側の壁だけを渡す。
      for (const side of [-1, 1])
        parts.grid.sample(
          r.top + (r.sign * inset) / 2,
          height + 0.5,
          r.z + (side * r.width) / 2,
          inset,
          1,
          0.1,
          trim,
        )
      if (enclosed(r)) westLanding(r, box, prints)
    } else if (inset > 0) {
      for (const side of [-1, 1]) {
        const z = r.z + (side * r.width) / 2
        box(
          r.top + (r.sign * inset) / 2,
          height + 0.53,
          z,
          inset,
          1.06,
          0.1,
          trim,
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
  prints.finish()
  batch.finish()
  signs.finish()
  parts.material.uniforms.probes.value = parts.grid.solve()
  parts.material.uniforms.platformBoard = { value: null }

  async function details() {
    const people = await progressive?.start
    if (people === null) return
    // 区画を順番に差し替える間は、共通の地肌のバッファと展開した画像を保つ。
    const decoder = passengerDecoder()
    async function replace(site: Parameters<typeof base.remove>[0]) {
      try {
        if (site === 'atrium') {
          upperBelts = await loadAtrium(
            decoder.section,
            upper,
            scene,
            parts.material,
            renderer,
          )
          upperBelts(elapsed)
        } else {
          const model = await loadPlace(
            decoder.section,
            site,
            parts.material,
            light,
          )
          if (site === 'platform') below.add(model)
          else scene.add(model)
        }
      } catch (error) {
        console.warn(`三鷹駅の ${site} は簡易表示を続けます`, error)
        return
      }
      base.remove(site)
      progressive?.changed()
    }
    try {
      // 吹き抜けの方が小さく、同時に読み始めると手前の囲いが後回しになる。
      await replace('stairs')
      // 手前の囲いを読む間に乗客の初回転送を進める。重い売り場を同時に
      // 描き始めると、全ファイルを受け取っても乗客の準備が終わらない。
      await people?.visible
      await Promise.all([replace('atrium'), replace('gates')])
      const remaining = (
        ['market', 'cafe', 'deli', 'choux', 'east', 'platform'] as const
      ).values()
      async function loadNext() {
        for (const site of remaining) await replace(site)
      }
      await Promise.all([loadNext(), loadNext()])
    } finally {
      decoder.dispose()
    }
  }
  return {
    updateBelts,
    below,
    material: parts.material,
    ready: details(),
    upper,
  }
}
