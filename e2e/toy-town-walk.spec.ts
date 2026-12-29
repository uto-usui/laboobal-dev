import { expect, test } from '@playwright/test'
import { Vector2 } from 'three'
import { plan } from '../src/demos/toy-town/district'
import { distance } from '../src/demos/toy-town/fixtures'
import { contains, size, waterfront } from '../src/demos/toy-town/lanes'
import { animateResidents } from '../src/demos/toy-town/residents'
import { type Scene, Story } from '../src/demos/toy-town/story'
import {
  archPosts,
  footpaths,
  locationsFor,
  streets,
} from '../src/demos/toy-town/story-places'
import { route } from '../src/demos/toy-town/story-route'
import {
  passing,
  Person,
  type Phases,
  spot,
  Troupe,
} from '../src/demos/toy-town/story-walk'
import { Town } from '../src/demos/toy-town/town'

type Point = { x: number; z: number }
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const tick = 1 / 60
/** 遊ぶ人が走る速さ。物語の人はこれより速く動いて見えない。 */
const run = 4.8

/** 一コマずつ進めて、いちばん悪い値を残す。 */
function rehearsal(
  scenes: readonly Scene[],
  { reduced = false, far = false } = {},
) {
  const town = new Town()
  const origin = new Vector2(-16, 0)
  town.rebase(origin, origin.clone())
  const sites = streets(town, () => {})
  sites.prepare()
  const cost = footpaths(town.size, { plan, contains, waterfront }, sites.clear)
  const troupe = new Troupe(scenes, cost)
  troupe.reduced = reduced
  const phases: Phases = new WeakMap()
  const world = <T extends Point>(b: { i: number; j: number }, o: T) => ({
    ...o,
    x: o.x + b.i * size,
    z: o.z + b.j * size,
  })
  const land = () =>
    town.blocks.flatMap((b) => b.fixtures.map((f) => world(b, f)))
  let walls = land()
  const local = new Vector2()
  let home = town.origin.x
  const log = {
    step: 0,
    turn: 0,
    slip: 0,
    people: 9,
    wall: 9,
    bike: 9,
    arch: 9,
  }
  const player: Point = { x: -15, z: -0.9 }
  const depot = locationsFor({ place: '駅' })

  function step(talking = false) {
    const before = troupe.people.map(({ x, z, angle, stride, swing }) => ({
      x,
      z,
      angle,
      stride,
      swing,
    }))
    const passers = passing(town.blocks, size, troupe.people, phases)
    // 画面の外では速く進むので、見えている間だけを調べる。
    const seen = (o: Point) => !far || gap(o, player) < 15
    troupe.step(tick, talking ? undefined : player, passers, seen)
    for (const [i, a] of troupe.people.entries()) {
      const moved = gap(before[i], a)
      if (!seen(a) || !seen(before[i])) continue
      log.step = Math.max(log.step, moved)
      const turn = a.angle - before[i].angle
      log.turn = Math.max(
        log.turn,
        Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))),
      )
      // 接地した靴が後ろへ下がる距離と、体が進む距離の差。
      if (a.swing > 0.3)
        log.slip = Math.max(
          log.slip,
          Math.abs((a.stride - before[i].stride) * 0.6 * a.swing - moved),
        )
      if (a.hidden) continue
      if (troupe.scene.id === 'welcome')
        for (const post of archPosts)
          log.arch = Math.min(log.arch, gap(post, a) - post.r)
      if (!talking) {
        const d = gap(player, a)
        if (d < 0.69 && d > 0) {
          player.x = a.x + ((player.x - a.x) * 0.69) / d
          player.z = a.z + ((player.z - a.z) * 0.69) / d
        }
      }
      // 改札の通路は建物の中へ続くので、壁との間は外を歩くときだけ見る。
      if (a.tuck < 0.01 && moved)
        for (const w of walls)
          log.wall = Math.min(log.wall, distance(w, a.x, a.z))
      for (const o of [
        ...troupe.people.slice(i + 1).filter((o) => !o.hidden),
        ...passers,
      ])
        log.people = Math.min(log.people, gap(a, o))
      // 駅の駐輪場にある自転車の前後輪とフレーム。
      for (const u of [-0.95, -0.5, 0, 0.5, 0.95])
        log.bike = Math.min(
          log.bike,
          gap(a, {
            x: depot.x + 1.72 + Math.cos(-0.12) * u,
            z: depot.z - 1.08 - Math.sin(-0.12) * u,
          }),
        )
    }
    if (talking) return
    local.set(player.x - town.origin.x * size, player.z - town.origin.y * size)
    town.rebase(local, local.clone())
    sites.prepare()
    if (town.origin.x !== home) {
      home = town.origin.x
      walls = land()
    }
    for (const b of town.blocks) animateResidents(b, local, tick, false)
  }

  return {
    troupe,
    log,
    player,
    step,
    cost,
    /** 会話を開かずに、何秒かそのまま待つ。 */
    wait(seconds: number, talking = false) {
      for (let t = 0; t < seconds; t += tick) step(talking)
    },
    /** 聞けるようになるまでの秒数。 */
    arrive(follow: (time: number) => Point) {
      let time = 0
      while (
        !troupe.arrived ||
        gap(player, locationsFor(troupe.scene)) > 2.65
      ) {
        const to = follow(time)
        const d = gap(player, to)
        const by = Math.min(d, run * tick)
        if (d) {
          player.x += ((to.x - player.x) * by) / d
          player.z += ((to.z - player.z) * by) / d
        }
        step()
        time += tick
        expect(time, `${troupe.scene.id} で誰かが着かない`).toBeLessThan(40)
      }
      for (const who of troupe.scene.cast) {
        const a = troupe.person(who)!
        if (!a.hidden)
          expect(gap(a, spot(troupe.scene, who))).toBeLessThan(0.03)
      }
      return time
    },
    check() {
      expect(log.step).toBeLessThan(run * tick)
      expect(log.turn).toBeLessThan(0.2)
      expect(log.slip).toBeLessThan(0.002)
      expect(log.people).toBeGreaterThan(0.7)
      expect(log.wall).toBeGreaterThan(0.45)
      expect(log.bike).toBeGreaterThan(0.45)
      expect(log.arch).toBeGreaterThan(0.379)
    },
  }
}

const follows = {
  ついて行く: (r: ReturnType<typeof rehearsal>) => () => {
    const goal = r.troupe.leader ?? locationsFor(r.troupe.scene)
    return gap(r.player, goal) < 1.8 ? r.player : goal
  },
  ぴったり付いて歩く: (r: ReturnType<typeof rehearsal>) => () =>
    r.troupe.people.find((p) => p.moving) ?? locationsFor(r.troupe.scene),
  まとわりつく: (r: ReturnType<typeof rehearsal>) => () => {
    const p = r.troupe.people.find((p) => p.moving)
    if (!p) return locationsFor(r.troupe.scene)
    return gap(r.player, p) < 1.6 ? r.player : { x: p.x, z: p.z + 0.4 }
  },
  前に立ってふさぐ: (r: ReturnType<typeof rehearsal>) => () => {
    const p = r.troupe.people.find((p) => p.moving)
    if (!p) return locationsFor(r.troupe.scene)
    const to = p.legs[0].to
    const d = gap(p, to) || 1
    return { x: p.x + (to.x - p.x) / d, z: p.z + (to.z - p.z) / d }
  },
  先回りする: (r: ReturnType<typeof rehearsal>) => () => {
    const { x, z } = locationsFor(r.troupe.scene)
    return { x, z: z - Math.sign(z) * 0.3 }
  },
  遠くへ行って戻る: (r: ReturnType<typeof rehearsal>) => (time: number) =>
    time < 17 ? { x: 72, z: 0 } : locationsFor(r.troupe.scene),
}

for (const option of [0, 1])
  for (const [name, follow] of Object.entries(follows))
    test(`toy-town の物語の人は、遊ぶ人が${name}ときも飛ばずに次の場所へ歩く（選択 ${option + 1}）`, () => {
      const story = new Story()
      const r = rehearsal(story.scenes, { far: name === '遠くへ行って戻る' })
      // 住人とすれ違う場所を変える。
      r.wait(option * 7)
      while (story.next) {
        const scene = story.next
        const time = r.arrive(follow(r))
        if (name !== '遠くへ行って戻る') {
          const park = scene.id === 'nobody' || scene.id === 'welcome'
          if (park && name === '先回りする') expect(time).toBeLessThan(14)
          if (park && name === 'ついて行く') expect(time).toBeGreaterThan(14)
          const blocked = name === '前に立ってふさぐ'
          expect(time).toBeLessThan(
            park ? (blocked ? 36 : 23) : blocked ? 14 : 10,
          )
        }
        for (let page = 0; page < story.read(scene).length; page++) {
          r.troupe.turn(page, story.read(scene))
          r.wait(1, true)
          if (page === scene.lines.length - 1 && scene.choice)
            story.choose(scene, scene.choice[option])
        }
        for (const who of scene.cast)
          expect(r.troupe.person(who)!.hidden).toBe(false)
        story.complete(scene)
        if (story.next) r.troupe.aim(story.next, scene)
      }
      r.check()
    })

test('toy-town で公園を歩く人は先回りしたときだけ徐々に速くなり、追いつくと歩きに戻る', () => {
  const actor = new Person('客', 0, 0, 0)
  const to = { x: 0, z: 40 }
  actor.legs = [{ to }]
  actor.walk([{ x: 0, z: 0 }, to])
  const player = { x: 0, z: -2, r: 0.39, vx: 0, vz: 0 }
  const move = () => actor.advance(tick, false, [], player, () => true)
  for (let i = 0; i < 120; i++) move()
  expect(actor.speed).toBeCloseTo(2.6)
  player.z = 18
  player.x = 2
  let peak = 0,
    change = 0
  for (let i = 0; i < 300; i++) {
    const previous = actor.speed
    move()
    peak = Math.max(peak, actor.speed)
    change = Math.max(change, Math.abs(actor.speed - previous))
  }
  expect(peak).toBeGreaterThan(4)
  expect(peak).toBeLessThan(run)
  expect(change).toBeLessThan(2 * tick)
  expect(actor.speed).toBeCloseTo(2.6)
})

test('toy-town の祭を途中で閉じても、改札から来た人は歩いて戻り、また歩いて来る', () => {
  const { scenes } = new Story()
  const r = rehearsal(scenes)
  const index = scenes.findIndex((s) => s.id === 'welcome')
  const welcome = scenes[index]
  for (let i = 1; i <= index; i++) {
    r.troupe.aim(scenes[i], scenes[i - 1])
    r.arrive(follows.ついて行く(r))
  }
  const late = r.troupe.person('ネリダ')!
  expect(late.hidden).toBe(true)
  const read = (page: number, seconds: number) => {
    r.troupe.turn(page, welcome.lines)
    r.wait(seconds, true)
  }
  read(1, 1)
  expect(late.hidden).toBe(true)
  // 出て来る途中で閉じて、すぐ開き直す。
  read(2, 0.7)
  expect(late.hidden).toBe(false)
  r.troupe.aim(welcome, scenes[index - 1])
  r.wait(0.2)
  read(0, 2.5)
  expect(late.hidden).toBe(true)
  read(2, 3)
  expect(gap(late, spot(welcome, late.who))).toBeLessThan(0.03)
  r.troupe.aim(welcome, scenes[index - 1])
  r.wait(4)
  expect(late.hidden).toBe(true)
  r.check()
})

test('toy-town の物語の人は、台本の場所と出る人を替えても歩いて集まる', () => {
  const scene = (
    id: string,
    place: string,
    when: string,
    cast: string[],
    more: Partial<Scene> = {},
  ): Scene => ({
    id,
    place,
    when,
    cast,
    lines: [{ who: cast[0], text: '……' }],
    ...more,
  })
  const scenes = [
    scene('a', '印刷屋の店先', '七月', ['客', '店主']),
    scene('b', '印刷屋の奥', '八月', ['客', '店主']),
    scene('c', 'クリーニング屋', '八月', ['客', '隣の人']),
    scene('d', '駅の前', '八月十三日、夕方', ['客', '友人', '隣の人'], {
      lines: [
        { who: '客', text: '……' },
        { who: null, text: '……' },
        { who: '友人', text: '……' },
      ],
      enter: { 友人: 2 },
    }),
    scene('e', '駅の前', '八月十三日、夜', ['客', '友人', '隣の人']),
    scene('f', '駅の前', '九月', ['客', '店主']),
  ]
  const r = rehearsal(scenes)
  for (const [i, s] of scenes.entries()) {
    if (i) r.troupe.aim(s, scenes[i - 1])
    // 日が変わるときだけ、いったん帰って戻って来る。
    expect(r.troupe.returning).toBe(s.id === 'b' || s.id === 'f')
    r.arrive(follows.ついて行く(r))
    if (s.id < 'f') expect(r.troupe.person('友人')!.hidden).toBe(s.id < 'e')
    for (const page of s.lines.keys()) {
      r.troupe.turn(page, s.lines)
      r.wait(4, true)
    }
    for (const who of s.cast)
      expect(gap(r.troupe.person(who)!, spot(s, who))).toBeLessThan(0.03)
  }
  r.check()
  expect(() => rehearsal([scene('g', 'どこか', '八月', ['客'])])).toThrow(
    'どこか',
  )
})

test('toy-town は動きを減らす設定で、同じ店での行き来を省き、場所が変わるときは歩く', () => {
  const { scenes } = new Story()
  const r = rehearsal(scenes, { reduced: true })
  const visitor = r.troupe.people[0]
  for (let i = 1; i < scenes.length; i++) {
    const from = { x: visitor.x, z: visitor.z }
    r.troupe.aim(scenes[i], scenes[i - 1])
    let far = 0
    r.arrive(() => {
      far = Math.max(far, gap(visitor, from))
      return follows.ついて行く(r)()
    })
    const same = locationsFor(scenes[i]) === locationsFor(scenes[i - 1])
    if (same) expect(far).toBeLessThan(0.05)
    else expect(far).toBeGreaterThan(5)
  }
  r.check()
})

test('toy-town の物語の人は、車道を斜めに歩かずまっすぐ渡る', () => {
  const { scenes } = new Story()
  const { cost } = rehearsal(scenes)
  const press = locationsFor(scenes[1]),
    laundry = locationsFor(scenes[2]),
    station = locationsFor(scenes[4]),
    studio = locationsFor(scenes[0])
  for (const [from, to, across] of [
    [press, laundry, true],
    [station, laundry, true],
    [station, press, false],
    [studio, press, false],
  ] as const) {
    const path = route(from, to, cost)
    let along = 0,
      over = 0
    for (let k = 1; k < path.length; k++)
      for (let n = 0; n < 40; n++) {
        const t = (n + 0.5) / 40
        const z = path[k - 1].z + (path[k].z - path[k - 1].z) * t
        // 大通りの車道は z が -2 から 2 まで。
        if (Math.abs(z) > 2) continue
        along += Math.abs(path[k].x - path[k - 1].x) / 40
        over += Math.abs(path[k].z - path[k - 1].z) / 40
      }
    if (across) {
      expect(over).toBeCloseTo(4, 0)
      expect(along).toBeLessThan(2)
    } else expect(over).toBe(0)
    for (let k = 1; k < path.length; k++)
      expect(cost(path[k].x, path[k].z)).not.toBe(Infinity)
  }
})

test('toy-town の物語の人は、遊ぶ人が通り道に立っていても裏通りへ大回りしない', () => {
  const { scenes } = new Story()
  const index = scenes.findIndex((s) => s.id === 'welcome')
  for (const z of [-1.8, -1.6, -1.46, -1.4, -1.2, -0.9]) {
    const r = rehearsal(scenes)
    for (let i = 1; i < index; i++) {
      r.troupe.aim(scenes[i], scenes[i - 1])
      r.arrive(follows.ついて行く(r))
    }
    const shop = locationsFor(scenes[index - 1])
    Object.assign(r.player, { x: shop.x - 0.92, z })
    r.troupe.aim(scenes[index], scenes[index - 1])
    let east = 0,
      west = 0
    const stay = { ...r.player }
    for (let time = 0; time < 24; time += tick) {
      Object.assign(r.player, stay)
      r.step()
      const xs = r.troupe.people.map((p) => p.x)
      east = Math.max(east, ...xs)
      west = Math.min(west, ...xs)
    }
    expect(east).toBeLessThan(shop.x + 2.68)
    expect(west).toBeGreaterThan(-29)
    expect(r.troupe.arrived).toBe(true)
  }
})

test('toy-town の台本の立ち位置は、どれも歩いて行ける場所にある', () => {
  const { scenes } = new Story()
  const { cost, troupe } = rehearsal(scenes)
  for (const scene of scenes)
    for (const who of scene.cast) {
      const at = spot(scene, who)
      const from = troupe.people[0]
      const path = route(from, at, cost)
      // 道が見つからないときは二点を直に結ぶので、壁や水路を通ってしまう。
      for (let k = 1; k < path.length; k++)
        for (let t = 0; t <= 1; t += 0.05) {
          const p = {
            x: path[k - 1].x + (path[k].x - path[k - 1].x) * t,
            z: path[k - 1].z + (path[k].z - path[k - 1].z) * t,
          }
          if (gap(p, from) > 1 && gap(p, at) > 1)
            expect(cost(p.x, p.z), `${scene.id} の ${who}`).toBeLessThan(
              Infinity,
            )
        }
    }
})

test('toy-town の物語の人は、遊ぶ人が家の中にいる間に次の場所へ着く', () => {
  const { scenes } = new Story()
  const troupe = rehearsal(scenes).troupe
  for (let i = 1; i < scenes.length; i++) {
    troupe.aim(scenes[i], scenes[i - 1])
    let time = 0
    for (; !troupe.arrived && time < 20; time += tick)
      troupe.step(tick, undefined, [], () => false)
    const park = scenes[i].id === 'nobody' || scenes[i].id === 'welcome'
    expect(time, scenes[i].id).toBeLessThan(park ? 10 : 6)
  }
})

test('toy-town では窓の写真を見た主人が店に戻り、ネリダは二つの建物の奥でだけ移動する', () => {
  const { scenes } = new Story()
  const r = rehearsal(scenes)
  const studio = locationsFor(scenes[0])
  const owner = r.troupe.person('写真館の主人')!
  const nerida = r.troupe.person('ネリダ')!
  const expectInside = (a: typeof owner, site: typeof studio) => {
    expect(a.hidden).toBe(true)
    expect(
      gap(a, {
        x: site.x + site.inside!.hide.x,
        z: site.z + site.inside!.hide.z,
      }),
    ).toBeLessThan(0.03)
  }
  r.wait(1)
  for (const who of scenes[0].cast) {
    const a = r.troupe.person(who)!
    expect(a.angle).toBeCloseTo(
      Math.atan2(
        studio.x + studio.display!.x - a.x,
        studio.z + studio.display!.z - a.z,
      ),
    )
  }
  expect(scenes[1].sameDay).toBe(true)
  for (let i = 1; i < scenes.length; i++) {
    const before = r.troupe.people.map(({ x, z, hidden }) => ({ x, z, hidden }))
    r.troupe.aim(scenes[i], scenes[i - 1])
    for (const [j, a] of r.troupe.people.entries()) {
      if (gap(a, before[j]) > 0) {
        expect(a).toBe(nerida)
        expect(a.hidden && before[j].hidden).toBe(true)
      }
    }
    r.arrive(follows.ついて行く(r))
    expectInside(owner, studio)
    if (i === 3) expectInside(nerida, locationsFor(scenes[2]))
    if (i === 4) expectInside(nerida, locationsFor(scenes[4]))
  }
  const scene = scenes[4]
  r.troupe.turn(2, scene.lines)
  expect(r.troupe.entering).toBe(true)
  for (let n = 0; n < 180 && r.troupe.entering; n++) r.step(true)
  expect(nerida.hidden).toBe(false)
  expect(nerida.z).toBeGreaterThan(-4)
  r.troupe.turn(3, scene.lines)
  expect(r.troupe.entering).toBe(true)
  for (let n = 0; n < 180 && r.troupe.entering; n++) r.step(true)
  expect(gap(nerida, spot(scene, nerida.who))).toBeLessThan(0.03)
  r.check()
})

test('toy-town で駅に先回りした人をよけても花のアーチの柱にぶつからない', () => {
  const { scenes } = new Story()
  const r = rehearsal(scenes)
  for (let i = 1; i < scenes.length - 1; i++) {
    r.troupe.aim(scenes[i], scenes[i - 1])
    r.arrive(follows.ついて行く(r))
  }
  r.troupe.aim(scenes.at(-1)!, scenes.at(-2))
  for (let i = 0; i < 23 / tick; i++) {
    Object.assign(r.player, { x: -17.9, z: -2.15 })
    r.step()
  }
  expect(r.troupe.arrived).toBe(true)
  expect(r.log.arch).toBeLessThan(1)
  r.check()
})
