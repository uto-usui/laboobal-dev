import * as T from 'three'
import { upperEntrance } from './amenities'
import { trimBatch } from './atrium'
import { baseAtrium } from './base-atrium'
import { inAtrium, stairEntrance, stairFlight } from './base-stairs'
import { boxes, type stationParts } from './boxes'
import { cafe } from './cafe'
import { upperEscalators } from './escalator'
import { chouxFront, southRow, eastCounters } from './interiors'
import { drinkDisplays } from './drink-display'
import { vending } from './vending'
import { ivy } from './ivy'
import { blocks, height, ramps, westDrinks } from './layout'
import { lettering } from './lettering'
import { northLockers } from './north-lockers'
import { marketFacade } from './passages'
import { basePillars, deliFront, stairTrim, upperSign } from './plaza-fronts'
import { posterBatch } from './posters'
import { createSigns } from './signs'
import { north, shopParts, south } from './store-materials'
import { westPrint, type Prints } from './west-print'

// 先に歩ける駅は、作り直す前の部材を GLB と同じ区画に分けて組む。
// 床の穴と当たり判定、照度格子の主要断面は差し替え前後で共通にする。
export function baseStation(
  parts: ReturnType<typeof stationParts>,
  paper: Prints['material'],
) {
  const root = new T.Group()
  const room = parts.material.uniforms.insideMap
  const areas = {
    stairs: new T.Group(),
    gates: new T.Group(),
    platform: new T.Group(),
    east: new T.Group(),
    atrium: new T.Group(),
    market: new T.Group(),
    cafe: new T.Group(),
    deli: new T.Group(),
    choux: new T.Group(),
  }
  root.add(...Object.values(areas))

  function section(group: T.Group) {
    // 仮の形を照度格子に焼き込むと、取り外した後も影が残る。
    const batch = boxes(group, parts, false)
    const trim = trimBatch(group, room)
    const shop = shopParts(group, room)
    return {
      box: batch.box,
      face: shop.face,
      trim: trim.add,
      finish() {
        batch.finish()
        shop.finish()
        trim.finish()
      },
    }
  }

  const aisle = section(areas.east)
  const directions = createSigns(areas.east, 6)
  const cards = westPrint(areas.east, paper)
  eastCounters(aisle.face, cards, aisle.box)
  const east = {
    root: areas.east,
    box: aisle.box,
    sign: directions.sign,
    finish() {
      cards.finish()
      directions.finish()
      aisle.finish()
    },
  }
  const ground = section(areas.platform)
  const lowerLabels = lettering(areas.platform)
  const lowerSigns = createSigns(areas.platform, 2)
  const platform = {
    root: areas.platform,
    box: ground.box,
    label: lowerLabels.put,
    sign: lowerSigns.sign,
    finish() {
      ground.finish()
      lowerLabels.finish()
      lowerSigns.finish()
    },
  }
  const gates = section(areas.gates)
  const gateSigns = createSigns(areas.gates, 1)
  const tickets = lettering(areas.gates, 1)
  const stairs = section(areas.stairs)
  const atrium = section(areas.atrium)
  const signs = createSigns(areas.stairs, 3)
  const upper = createSigns(areas.atrium, 1)
  const poster = posterBatch(areas.stairs)
  const central = posterBatch(areas.atrium)
  const notices = westPrint(areas.stairs, paper)
  vending(stairs.box, westDrinks)
  drinkDisplays(areas.stairs)(westDrinks)
  basePillars(stairs.box, stairs.trim)
  for (const b of blocks) {
    if (b.kind !== 'column' || b.bottom !== height) continue
    for (const s of [-1, 1])
      signs.sign(
        b.z < 0 ? '01' : '02',
        0,
        b.x + s * (b.w / 2 + 0.022),
        height + 2.613,
        b.z,
        b.d * 0.91,
        0.207,
        s,
      )
  }
  for (const ramp of ramps) {
    if (ramp.belt) continue
    stairFlight(ramp, stairs.box, notices, signs.sign)
    if (inAtrium(ramp)) stairEntrance(ramp, atrium.box, upper.sign, central)
    else stairEntrance(ramp, stairs.box, signs.sign, poster)
  }
  stairTrim(stairs.box, stairs.trim, 19)
  stairTrim(atrium.box, atrium.trim, 0)
  signs.finish()
  notices.finish()

  baseAtrium(areas.atrium, atrium.box)
  ivy(areas.atrium, atrium.box)
  upperEntrance(atrium.box, upper.sign)
  upperSign(atrium.face)
  const belts = upperEscalators(areas.atrium)
  upper.finish()
  atrium.finish()

  const market = section(areas.market)
  const menus = westPrint(areas.market, paper)
  southRow(market.face, menus, market.box, 'market')
  northLockers(market.box, market.face(0, 0, south), menus)
  marketFacade(market.face)
  menus.finish()
  market.finish()

  const counter = section(areas.cafe)
  cafe(
    areas.cafe,
    counter.face(0, 24.8, north),
    counter.box,
    room,
    counter.trim,
  )
  counter.finish()

  const deli = section(areas.deli)
  southRow(deli.face, menus, deli.box, 'deli')
  deliFront(deli.face, deli.trim)
  deli.finish()

  const choux = section(areas.choux)
  chouxFront(choux.face)
  choux.finish()

  function remove(site: keyof typeof areas) {
    const group = areas[site]
    group.removeFromParent()
    const materials = new Set<T.Material>()
    const geometries = new Set<T.BufferGeometry>()
    group.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      if (node instanceof T.InstancedMesh) node.dispose()
      geometries.add(node.geometry)
      if (node.material !== parts.material && node.material !== paper)
        materials.add(node.material)
    })
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) {
      if (material instanceof T.MeshBasicMaterial) material.map?.dispose()
      if (material instanceof T.ShaderMaterial)
        for (const { value } of Object.values(material.uniforms))
          if (value instanceof T.CanvasTexture) value.dispose()
      material.dispose()
    }
    group.clear()
    if (!root.children.length) root.removeFromParent()
  }
  return {
    root,
    platform,
    east,
    stairs,
    belts,
    remove,
    gates: {
      box: gates.box,
      sign: gateSigns.sign,
      label: tickets.put,
      finish() {
        gates.finish()
        gateSigns.finish()
        tickets.finish()
      },
    },
  }
}
