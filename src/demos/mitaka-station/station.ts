import { upperLanding } from './amenities'
import { liftGlass } from './lift-displays'
import { stores } from './interiors'
import { posters } from './posters'
import * as T from 'three'
import { boxes, stationParts, type Box } from './boxes'
import { surface } from './finishes'
import {
  beltShift,
  hall,
  height,
  ramps,
  run,
  openingLength,
  enclosed,
  westEnclosure,
  type Ramp,
} from './layout'
import { concourse } from './concourse'
import { fittings } from './fittings'
import { lettering } from './lettering'
import { bridge } from './bridge'
import { structure } from './structure'
import { fixtures } from './fixtures'
import { platforms } from './platforms'
import { createSigns } from './signs'

function encloseWestStair(
  r: Ramp,
  box: Box,
  poster: ReturnType<typeof posters>,
) {
  const { length, thickness, lintel, beamAt, beamDepth } = westEnclosure
  const center = r.top - length / 2
  const span = r.width
  const panel = surface(0xe4dfd2, 'panel')
  const frame = surface(0xa29c8d, 'metal')
  for (const side of [-1, 1]) {
    const z = r.z + (side * span) / 2
    box(center, height / 2, z, length, height, thickness, panel)
    // 段鼻に沿う幅木と、ホーム側の端を巻く見切り。
    box(
      center,
      height - length / 4 + 0.102,
      z - side * (thickness / 2 + 0.007),
      Math.hypot(length, length / 2),
      0.245,
      0.026,
      0x544f46,
      Math.atan(0.5),
    )
    box(r.top - length, height / 2, z, 0.077, height, 0.137, 0x8f887d)
    box(
      center,
      0.09,
      z + side * (thickness / 2 + 0.005),
      length,
      0.18,
      0.028,
      0x514d46,
    )
    // 上から下りるときに両壁の額の高さが手すりと平行に下がる。
    for (const [i, offset] of [5.9, 8.2, 10.05].entries()) {
      const x = r.top - offset
      const y = height - offset / 2 + 1.82
      const inner = z - side * (thickness / 2 + 0.02)
      box(x, y, inner, 1.32, 0.91, 0.035, frame)
      poster(
        (i + (side > 0 ? 0 : 3)) % 6,
        x,
        y,
        inner - side * 0.021,
        1.268,
        0.86,
        side > 0 ? 2 : 0,
      )
    }
  }
  // 下段の案内の裏まで梁を回し込み、両端から屋根と線路が透ける隙間を閉じる。
  const top = height - 0.4
  box(
    r.top - beamAt,
    (top + lintel) / 2,
    r.z,
    beamDepth,
    top - lintel,
    span,
    panel,
  )
  box(r.top - 9.96, top - 0.035, r.z, 2.08, 0.07, span, 0xb2afa5)
  for (const dz of [-1.18, 1.18]) {
    box(r.top - 9.95, top - 0.134, r.z + dz, 1.64, 0.13, 0.18, 0x56524a)
    box(r.top - 9.95, top - 0.205, r.z + dz, 1.55, 0.032, 0.129, 0xfff7db)
  }
}

export function station(scene: T.Scene) {
  const parts = stationParts()
  const batch = boxes(scene, parts)
  const { box } = batch
  const signs = createSigns(scene)
  const poster = posters(scene)
  liftGlass(scene, parts.material.uniforms.insideMap)
  stores(scene, box, signs.sign, parts.material.uniforms.insideMap)
  concourse(box, signs.sign)
  upperLanding(scene, box, signs.sign)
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
  const belts: T.Group[] = []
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
  box(-33, height - 0.2, 0, 10, 0.4, 33, stone)
  box(0, height - 0.2, 28, 6, 0.4, 6, stone)
  for (const r of ramps) {
    const inset = Math.min(
      openingLength(r),
      r.sign < 0 ? r.top - hall.west : hall.east - r.top,
    )
    if (inset > 0) {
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
      if (!r.belt) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < inset / 2; i++) {
            const x = r.top + r.sign * (1 + 2 * i)
            const z = r.z + side * (r.width / 2 + 0.055)
            box(x, height + 0.54, z, 1.96, 0.96, 0.04, steel)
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
    if (enclosed(r)) encloseWestStair(r, box, poster)
    const steps = 36
    const group = new T.Group()
    const moving = r.belt ? boxes(group, parts) : undefined
    const tread = moving?.box ?? box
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
      tread(
        x,
        y - 0.12,
        r.z,
        run / steps,
        0.24,
        r.width,
        r.belt ? steel : stone,
      )
      tread(
        x + r.sign * 0.145,
        y,
        r.z,
        0.042,
        0.014,
        r.width - 0.08,
        r.belt ? 0xffc845 : 0xe0bf55,
      )
    }
    if (moving) {
      group.userData.sign = r.sign
      moving.finish()
      scene.add(group)
      belts.push(group)
    }
    const mid = r.top + (r.sign * run) / 2
    for (const side of [-1, 1]) {
      const z = r.z + side * (r.width / 2 - 0.05)
      if (r.belt) {
        box(
          mid,
          height / 2 + 0.4,
          z,
          Math.hypot(height, run),
          0.93,
          0.13,
          surface(0x899aa0, 'metal'),
          -r.sign * Math.atan(height / run),
        )
        box(
          mid,
          height / 2 + 1,
          z,
          Math.hypot(height, run),
          0.09,
          0.1,
          steel,
          -r.sign * Math.atan(height / run),
        )
      }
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
  batch.finish()
  signs.finish()
  parts.material.uniforms.probes.value = parts.grid.solve()
  const updateBelts = (time: number) => {
    const shift = beltShift(time) % (run / 36)
    for (const group of belts)
      group.position.set(
        -shift * group.userData.sign,
        (shift * height) / run,
        0,
      )
  }
  return { updateBelts, below, material: parts.material }
}
