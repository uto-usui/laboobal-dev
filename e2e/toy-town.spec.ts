import { expect, test } from '@playwright/test'
import { Vector2 } from 'three'
import {
  size,
  generate,
  contains,
  node,
  rect,
  waterfront,
  basis,
  delta,
  dot,
  length,
} from '../src/demos/toy-town/lanes'
import { groundFor } from '../src/demos/toy-town/pavement'
import { plan } from '../src/demos/toy-town/district'
import { Walker } from '../src/demos/toy-town/walker'
import { Passage, Room } from '../src/demos/toy-town/rooms'
import { distance } from '../src/demos/toy-town/fixtures'
import { nearest, type Target } from '../src/demos/toy-town/encounters'
import { storybook } from '../src/demos/toy-town/storybook'
import { Town } from '../src/demos/toy-town/town'

test('toy-town は遠くから引き返すと同じ街に戻る', () => {
  const town = new Town()
  const player = new Vector2()
  const focus = new Vector2(-0.5, 0.25)
  town.rebase(player, focus)
  const start = structuredClone(town.blocks)
  const slots = new Set(town.blocks)
  const balls = new Set(town.balls)
  const startBalls = town.balls.map((ball) => ball.position.toArray())
  // 負の座標と、縦横の境界を同じ一歩でまたぐ場合を含める。
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 1024; i++) {
      const delta = new Vector2(size * dir, -size * dir)
      player.add(delta)
      focus.add(delta)
      town.rebase(player, focus)
      for (const block of town.blocks) slots.add(block)
      for (const ball of town.balls) balls.add(ball)
    }
    expect(town.blocks).toHaveLength(16)
    expect(slots.size).toBe(16)
    expect(town.balls).toHaveLength(16)
    expect(balls.size).toBe(16)
    expect(player.toArray()).toEqual([0, 0])
    expect(focus.toArray()).toEqual([-0.5, 0.25])
    if (dir === -1) expect(town.origin.toArray()).toEqual([-1024, 1024])
  }
  expect(town.blocks).toEqual(start)
  town.balls.forEach((ball, i) => {
    expect(ball.position.x).toBeCloseTo(startBalls[i][0])
    expect(ball.position.y).toBeCloseTo(startBalls[i][1])
  })
})

test('toy-town でカフェの壁に当たったボールが跳ね返って止まる', () => {
  const town = new Town()
  // 壁とパラソルの間で二度目の反射が起きないよう、入口側の壁に蹴る。
  const player = new Vector2(-6.7, -5.14)
  town.rebase(player, player.clone())
  const ball = town.balls.find((b) => b.enabled)!
  ball.reset(player.x, player.y - 0.8)
  ball.update(1 / 60, town, player)
  expect(ball.velocity.y).toBeLessThan(0)
  expect(ball.height).toBeGreaterThan(0)
  player.set(0, 0)
  for (let i = 0; i < 20; i++) ball.update(1 / 60, town, player)
  expect(ball.velocity.y).toBeGreaterThan(0)
  for (let i = 0; i < 300; i++) ball.update(1 / 60, town, player)
  expect(ball.height).toBe(0)
  expect(ball.velocity.length()).toBe(0)
})

test('toy-town のジャンプは着地まで連続で出せず、低いベンチに乗れる', () => {
  const town = new Town()
  const player = new Walker()
  const p = player.position
  town.rebase(p, p.clone())
  const cues: string[] = []
  player.play = (cue) => cues.push(cue)
  p.set(7.98, -11.26)
  player.jump()
  for (let i = 0; i < 70; i++) {
    if (i === 12) player.jump()
    player.fall(1 / 60, town.floor(p, player.height))
    if (i < 9) p.y -= 0.046
    town.update(p, player.height, 1 / 60, false)
  }
  expect(cues).toEqual(['jump', 'land'])
  expect(player.height).toBeCloseTo(0.68)
  expect(player.landed).toBe(true)
})

test('toy-town ではマットを離れるまで再び跳ねず、標識は揺れて元に戻る', () => {
  const town = new Town()
  const p = new Vector2(6.325, 6.8)
  town.rebase(p, p.clone())
  town.update(p, 0, 1 / 60, false)
  expect(town.launch).toBe(true)
  town.launch = false
  town.update(p, 2, 1 / 60, false)
  town.update(p, 0, 1 / 60, false)
  expect(town.launch).toBe(false)
  const block = town.blocks.find((b) => b.toys.some((t) => t.kind === 'sign'))!
  const sign = block.toys.find((t) => t.kind === 'sign')!
  p.set(block.x + sign.x + 0.5, block.z + sign.z)
  town.update(p, 0, 1 / 60, false)
  expect(sign.angle).toBeGreaterThan(0)
  p.set(0, 0)
  for (let i = 0; i < 240; i++) town.update(p, 0, 1 / 60, false)
  expect(sign.angle).toBe(0)
})

test('toy-town の犬と鳥は動きを減らすとその場で止まる', () => {
  const town = new Town()
  const p = new Vector2()
  town.rebase(p, p.clone())
  for (const i of [0, 1]) {
    const block = town.blocks.find((b) => b.i === i && b.j === 0)!
    const a = block.animal!
    p.set(block.x + a.homeX + a.x - 1, block.z + a.homeZ + a.z)
    const start = { ...a }
    town.neighbors(p, 0.1, false)
    expect(a.near).toBe(true)
    expect(a.dog ? a.x : a.flight).not.toBe(a.dog ? start.x : start.flight)
    const snapshot = { ...a }
    town.neighbors(p, 0.1, true)
    expect(a).toEqual(snapshot)
  }
})

test('toy-town でカフェの裏に回ると猫が耳を動かし、立ち止まると伸びをする', () => {
  const town = new Town()
  const p = new Vector2(-2, -14.5)
  town.rebase(p, p.clone())
  const passage = new Passage()
  const cat = town.blocks.find((b) => !b.i && !b.j)!.cat!
  const target = nearest(town, passage, p)!
  expect(target.topic).toBe('cat')
  town.neighbors(p, 0.1, false)
  expect(cat.ear).toBeGreaterThan(0)
  expect(cat.rest).toBe(0)
  for (let i = 0; i < 16; i++) town.neighbors(p, 0.1, false, true)
  expect(cat.rest).toBeGreaterThan(1)
  const before = { ...cat }
  town.neighbors(p, 0.1, true, true)
  expect(cat).toEqual(before)
  p.set(0, 0)
  for (let i = 0; i < 16; i++) town.neighbors(p, 0.1, false)
  expect(cat.rest).toBe(0)
  expect(cat.ear).toBe(0)
  p.set(-36, 0)
  town.rebase(p, p.clone())
  p.set(34, -14.5)
  expect(nearest(town, passage, p)?.seed).toBe(target.seed)
})

test('toy-town の間口は道に沿い、建物と備品は車道にはみ出さない', () => {
  let wrong = 0
  for (let i = -8; i <= 8; i++)
    for (let j = -6; j <= 6; j++) {
      const area = generate(i, j)
      for (const house of area.houses) {
        const lot = area.lots.find((l) =>
          house.poly.every((p) => contains(l.poly, p)),
        )
        if (!lot) {
          wrong++
          continue
        }
        const side = basis(lot.front[0], lot.front[1])
        if (Math.abs(dot(delta(house.p, house.front), side.u)) > 0.0001) wrong++
      }
      for (const o of area.items) {
        // 細長い木箱や花壇は中心点が内側でも端だけが壁に入ることがある。
        const size: Record<string, [number, number]> = {
          wall: [1.8, 0.22],
          step: [1.52, 0.72],
          bench: [1.47, 0.46],
          cycle: [1.15, 0.23],
          fruit: [1.23, 0.5],
          flowers: [1.17, 0.46],
          stall: [2.1, 1.56],
          deck: [1.54, 1.03],
        }
        const span = size[o.kind]
        const points = span ? rect(o.p, o.angle, ...span) : [o.p]
        for (const p of points) {
          if (area.houses.some((h) => contains(h.poly, p, 0.001))) wrong++
          for (const road of area.roads) {
            const f = basis(road.a, road.b)
            const u = Math.max(0, Math.min(f.len, dot(delta(road.a, p), f.u)))
            const radius = span ? 0 : o.kind === 'tree' ? 0.21 : o.r
            if (length(f.at(u, 0), p) < road.w / 2 + radius - 0.001) wrong++
          }
        }
      }
    }
  expect(wrong).toBe(0)
})

test('toy-town は路地を含めて道がつながり、作る順番で配置が変わらない', () => {
  const graph = new Map<string, Set<string>>()
  const connect = (x: string, y: string) => {
    const links = graph.get(x) ?? new Set<string>()
    links.add(y)
    graph.set(x, links)
  }
  const names = new Map<string, string>()
  for (let i = -6; i <= 6; i++)
    for (let j = -5; j <= 5; j++) {
      const b = generate(i, j)
      names.set(`${i},${j}`, JSON.stringify(b))
      for (const road of b.roads) {
        const a = JSON.stringify(road.a),
          z = JSON.stringify(road.b)
        connect(a, z)
        connect(z, a)
        if (road.rank === 'lane') {
          for (const [end, row] of [
            [a, j],
            [z, j + 1],
          ] as const) {
            const start = JSON.stringify(node(i, row))
            connect(end, start)
            connect(start, end)
          }
        }
      }
    }
  const reached = new Set([JSON.stringify(node(0, 0))])
  for (const id of reached)
    for (const other of graph.get(id)!) reached.add(other)
  expect(reached.size).toBe(graph.size)
  let changes = 0
  for (let j = 5; j >= -5; j--)
    for (let i = 6; i >= -6; i--)
      if (JSON.stringify(generate(i, j)) !== names.get(`${i},${j}`)) changes++
  expect(changes).toBe(0)
})

test('toy-town は隣り合う地区をまたいでも同じ家や遊び道具を近くに並べない', () => {
  const seen = new Map<string, Vector2[]>()
  function check(key: string, x: number, z: number, min: number) {
    const p = new Vector2(x, z)
    const other = seen.get(key) ?? []
    for (const v of other)
      if (v.distanceTo(p) < min)
        throw new Error(`${key} at ${v.toArray()} and ${p.toArray()}`)
    other.push(p)
    seen.set(key, other)
  }
  for (let i = -10; i <= 10; i++)
    for (let j = -6; j <= 6; j++) {
      const b = plan(i, j)
      const x = i * size,
        z = j * size
      if (b.ball) check('ball', x + b.xBall, z + b.zBall, 100)
      if (b.animal?.dog)
        check('dog', x + b.animal.homeX, z + b.animal.homeZ, 60)
      for (const p of b.parks) check(p.kind, x + p.px, z + p.pz, 60)
      for (const h of b.houses) {
        const key = [
          h.cafe
            ? 'cafe'
            : h.quaySide
              ? 'quay'
              : h.marketFront
                ? 'market'
                : 'house',
          h.form,
          h.roof,
        ].join('-')
        check(key, x + h.p.x, z + h.p.z, 24)
        check(`${key}-${h.trim}`, x + h.p.x, z + h.p.z, 90)
      }
    }
})

test('toy-town は押した長さで跳ぶ高さが変わり、着地直前と縁から落ちた直後の入力を拾う', () => {
  const leap = (hold: number) => {
    const w = new Walker()
    w.jump()
    let peak = 0
    for (let i = 0; i < 70; i++) {
      if (i === hold) w.release()
      w.fall(1 / 60, 0)
      peak = Math.max(peak, w.height)
    }
    return peak
  }
  expect(leap(2)).toBeLessThan(leap(22))
  const w = new Walker()
  w.height = 0.9
  w.fall(0.03, 0)
  w.jump()
  expect(w.rise).toBeGreaterThan(0)
  w.height = 0.11
  w.rise = -4
  w.jump()
  expect(w.rise).toBeLessThan(0)
  for (let i = 0; i < 4; i++) w.fall(1 / 60, 0)
  expect(w.rise).toBeGreaterThan(0)
})

test('toy-town の橋は両岸の道と幅と中心をそろえ、橋の途中で水際に引っかからない', () => {
  let bridges = 0
  for (let i = -15; i <= 15; i++)
    for (let j = -12; j <= 12; j++) {
      const plan = generate(i, j)
      for (const bridge of plan.roads.filter((r) => r.bridge)) {
        const left = generate(i - 1, j).roads.find(
          (t) => t.rank === bridge.rank && t.a.z === t.b.z,
        )!
        const right = generate(i + 1, j).roads.find(
          (t) => t.rank === bridge.rank && t.a.z === t.b.z,
        )!
        expect(left.b).toEqual(bridge.a)
        expect(right.a).toEqual(bridge.b)
        expect(left.w).toBe(bridge.w)
        expect(right.w).toBe(bridge.w)
        for (const z of [-bridge.w / 2 + 0.41, 0, bridge.w / 2 - 0.41]) {
          for (let x = bridge.a.x; x < bridge.b.x; x += 0.42) {
            const w = waterfront(x, bridge.a.z + z)
            if (
              Math.abs(w.offset) < 5.4 &&
              (!w.bridge || Math.abs(w.dz) > w.width - 0.39)
            )
              throw new Error(`bridge ${i},${j}`)
          }
        }
        bridges++
      }
    }
  expect(bridges).toBeGreaterThan(100)
})

test('toy-town の戸口は通りに開き、入った扉から同じ街に戻る', () => {
  const kinds = new Set()
  const player = new Walker()
  const p = player.position
  const town = new Town()
  town.rebase(p, p.clone())
  for (const b of town.blocks) {
    for (const door of b.doors) {
      const passage = new Passage()
      const out = new Vector2(Math.sin(door.angle), Math.cos(door.angle))
      const threshold = new Vector2(door.x + b.x, door.z + b.z)
      p.copy(threshold).addScaledVector(out, 0.7)
      const inward = out.clone().negate()
      expect(passage.cross(town, player, new Vector2(out.y, -out.x))).toBe(
        false,
      )
      expect(passage.cross(town, player, inward)).toBe(true)
      const room = passage.room!
      kinds.add(room.door.kind)
      expect(room.door).toBe(door)
      expect(room.furniture).toEqual(new Room(door).furniture)
      const q = room.toLocal(p)
      expect(q.x).toBeCloseTo(0)
      expect(q.y).toBeCloseTo(4.41)
      passage.advance(0.12, false)
      expect(passage.progress).toBeCloseTo(0.25)
      passage.advance(0.36, false)
      expect(passage.transitioning).toBe(false)
      expect(passage.cross(town, player, new Vector2(out.y, -out.x))).toBe(
        false,
      )
      expect(passage.cross(town, player, out)).toBe(true)
      expect(passage.inside).toBe(false)
      expect(p.distanceTo(threshold)).toBeCloseTo(0.97)
      passage.advance(0.12, true)
      expect(passage.transitioning).toBe(false)
      p.copy(threshold).addScaledVector(out, 0.7)
      expect(passage.cross(town, player, inward)).toBe(false)
      p.copy(threshold).addScaledVector(out, 1.5)
      passage.cross(town, player, out)
      p.copy(threshold).addScaledVector(out, 0.7)
      expect(passage.cross(town, player, inward)).toBe(true)
    }
  }
  expect(kinds).toEqual(new Set(['cafe', 'shop', 'warehouse', 'house']))
})

test('toy-town の玄関マットの上には塀や店の品物を置かない', () => {
  for (let i = -15; i <= 15; i++)
    for (let j = -12; j <= 12; j++) {
      const b = plan(i, j)
      for (const door of b.doors) {
        const x = door.x + 0.72 * Math.sin(door.angle)
        const z = door.z + 0.72 * Math.cos(door.angle)
        if (b.fixtures.some((f) => distance(f, x, z) < 0.39))
          throw new Error(`戸口の正面が塞がっている (${i}, ${j}, ${door.seed})`)
      }
    }
})

test('toy-town の椅子には立ち止まると座り、ランプは近づくたびに明かりが切り替わる', () => {
  const door = plan(0, 0).doors.find((d) => d.kind === 'cafe')!
  const room = new Room(door)
  const player = new Walker()
  const seat = room.furniture.find((o) => o.kind === 'seat')!
  const still = new Vector2()
  const walking = new Vector2(1, 0)
  const tick = (direction: Vector2) =>
    room.update(player, direction, 1 / 60, player.play)
  room.toWorld(player.position.set(seat.x + 1, seat.z))
  tick(walking)
  expect(room.seat).toBeUndefined()
  tick(still)
  expect(room.seat).toBe(seat)
  tick(walking)
  expect(room.seat).toBeUndefined()
  const lamp = room.furniture.find((o) => o.kind === 'lamp')!
  room.toWorld(player.position.set(lamp.x + 1, lamp.z))
  tick(walking)
  tick(still)
  expect(room.lit.has(lamp)).toBe(true)
  player.position.set(0, 0)
  tick(walking)
  room.toWorld(player.position.set(lamp.x + 1, lamp.z))
  tick(walking)
  expect(room.lit.has(lamp)).toBe(false)
})

test('toy-town ですれ違う住人の経路に玄関マットが重ならない', () => {
  const doors: Vector2[] = []
  const paths = []
  for (let i = -8; i <= 8; i++)
    for (let j = -5; j <= 5; j++) {
      const b = plan(i, j)
      for (const d of b.doors)
        doors.push(
          new Vector2(
            i * size + d.x + 0.89 * Math.sin(d.angle),
            j * size + d.z + 0.89 * Math.cos(d.angle),
          ),
        )
      for (const a of b.population)
        paths.push({ ...a, x: a.x + i * size, z: a.z + j * size })
    }
  // 立ち位置から道を譲る幅までを含む長方形と、隣の街区にまたがる玄関も調べる。
  for (const a of paths) {
    const c = Math.cos(a.angle),
      s = Math.sin(a.angle)
    for (const d of doors) {
      const dx = d.x - a.x,
        dz = d.y - a.z
      const u = Math.abs(dx * c - dz * s),
        v = dx * s + dz * c
      const gap = Math.hypot(
        Math.max(0, u - a.range),
        Math.max(0, -v, v - (a.range ? 0.72 : 0)),
      )
      if (gap < 1.5) throw new Error(`${a.role} が玄関 ${d.toArray()} に接近`)
    }
  }
})

test('toy-town の倉庫で店員、樽、荷箱に向かって歩いても重ならない', () => {
  const player = new Walker()
  for (const seed of [2, 3]) {
    const room = new Room({
      kind: 'warehouse',
      shop: 'home',
      seed,
      x: 0,
      z: 0,
      angle: 1.83,
    })
    for (const item of room.furniture.filter(
      (o) => o.kind === 'clerk' || o.kind === 'barrel' || o.kind === 'box',
    )) {
      const v = new Vector2(item.x, item.z)
      const normal = v.clone().normalize()
      const goal = room.toWorld(normal.clone())
      room.toWorld(player.position.copy(v).addScaledVector(normal, -1.75))
      for (let step = 0; step < 32; step++) {
        player.position.addScaledVector(goal, 0.08)
        room.update(player, goal, 1 / 60, player.play)
      }
      const q = room.toLocal(player.position)
      expect(q.distanceTo(v)).toBeGreaterThanOrEqual(item.w / 2 + 0.45)
    }
  }
})

test('toy-town の近くの扉は店の種類や住宅の階数、外観が重ならない', () => {
  const seen = new Map<string, Vector2[]>()
  const types = new Set<string>()
  for (let i = -8; i <= 8; i++)
    for (let j = -5; j <= 5; j++) {
      const b = plan(i, j)
      for (const door of b.doors) {
        const h = b.houses.find((h) => h.n === door.seed)!
        const p = new Vector2(door.x + i * size, door.z + j * size)
        const type =
          door.kind === 'house'
            ? `house-${door.floors}`
            : door.kind === 'warehouse'
              ? door.kind
              : door.shop
        types.add(type)
        for (const key of [type, [h.form, h.roof, h.trim].join('/')]) {
          const points = seen.get(key) ?? []
          if (points.some((q) => q.distanceTo(p) < 31))
            throw new Error(`${key} が重複 ${p.toArray()}`)
          points.push(p)
          seen.set(key, points)
        }
      }
    }
  expect(types).toEqual(
    new Set([
      'cafe',
      'flowers',
      'fruit',
      'cycle',
      'fish',
      'house-1',
      'house-2',
      'house-3',
      'warehouse',
    ]),
  )
})

test('toy-town の会話は語り手を保ち、初回と再訪で話が変わる', () => {
  const choose = storybook()
  const data = {
    a: { first: [['朝', '昼'], ['夜'], ['夕方']], again: [['晴れ'], ['雨']] },
    b: { first: [['青'], ['白']], again: [['赤'], ['黄'], ['緑']] },
  }
  const person: Target = { topic: 'chat', seed: 1, x: 0, z: 0, height: 2 }
  expect(choose(person, data)).toEqual(['朝', '昼'])
  expect(choose({ ...person, seed: 7 }, data)).toEqual(['夜'])
  expect(choose(person, data)).toEqual(['晴れ'])
  expect(choose({ ...person, x: 37 }, data)).toEqual(['雨'])
  expect(choose({ ...person, seed: 4 }, data)).toEqual(['青'])
  expect(choose({ ...person, seed: 4 }, data)).toEqual(['緑'])
})

test('toy-town の会話は四人分あれば四人に分かれ、同じ人の話し手は変わらない', () => {
  const voice = (name: string) => ({ first: [[name]], again: [[name]] })
  const data = {
    a: voice('a'),
    b: voice('b'),
    c: voice('c'),
    d: voice('d'),
  }
  const person: Target = { topic: 'shopper', seed: 0, x: 0, z: 0, height: 2 }
  const seeds = [0, 1, 2, 3, 4, 5, 6, 7]
  const choose = storybook()
  const round = () => seeds.map((seed) => choose({ ...person, seed }, data)[0])
  const first = round()
  expect(new Set(first.slice(0, 4))).toEqual(new Set(['a', 'b', 'c', 'd']))
  expect(first.slice(4)).toEqual(first.slice(0, 4))
  expect(round()).toEqual(first)
  expect(round()).toEqual(first)
})

test('toy-town で同じ人に5回話しかけると、2〜5回目は一周するまで話が重ならない', () => {
  const choose = storybook()
  const voice = { first: [['初対面']], again: [['春'], ['夏'], ['秋'], ['冬']] }
  const data = { a: voice, b: voice }
  const person: Target = { topic: 'chat', seed: 5, x: 0, z: 0, height: 2 }
  const visits = Array.from({ length: 5 }, () => choose(person, data)[0])
  expect(visits).toEqual(['初対面', '秋', '冬', '春', '夏'])
  expect(choose(person, data)).toEqual(['秋'])
})

test('toy-town で隣の人と重なった再訪の話は、飛ばさずに次に回す', () => {
  const choose = storybook()
  const voice = { first: [['初対面']], again: [['春'], ['夏'], ['秋'], ['冬']] }
  const data = { a: voice, b: voice }
  const a: Target = { topic: 'chat', seed: 1, x: 0, z: 0, height: 2 }
  const b = { ...a, seed: 3 }
  choose(a, data)
  choose(b, data)
  expect(choose(a, data)).toEqual(['春'])
  expect(choose(b, data)).toEqual(['夏'])
  expect(choose(a, data)).toEqual(['秋'])
  expect(choose(a, data)).toEqual(['夏'])
  expect(choose(a, data)).toEqual(['冬'])
})

test('toy-town では原点をまたいでも同じポストを調べられる', () => {
  const town = new Town()
  const p = new Vector2(-4.3, -1.2)
  town.rebase(p, p.clone())
  const passage = new Passage()
  const post = nearest(town, passage, p)!
  expect(post.topic).toBe('post')
  p.set(-36, 0)
  town.rebase(p, p.clone())
  p.set(36 - 4.3, -1.2)
  expect(nearest(town, passage, p)?.seed).toBe(post.seed)
  passage.progress = 0.5
  expect(nearest(town, passage, p)).toBeUndefined()
})

test('toy-town は調べた相手の会話だけを読み、閉じたあとまた話せる', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const files: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.endsWith('.json') && request.resourceType() === 'fetch')
      files.push(path)
  })
  await page.goto('/toy-town/')
  const canvas = page.locator('canvas.stage')
  await canvas.waitFor()
  // 交差点の手前を通ってポストへ向かい、案内が出たらそこで止める。
  await page.mouse.move(400, 250)
  await page.mouse.down()
  await page.mouse.move(314, 224)
  const prompt = page.getByRole('button', { name: 'ポストを調べる' })
  await prompt.waitFor({ timeout: 20000 })
  await page.mouse.up()
  expect(files).toEqual([])
  await prompt.click()
  const words = page.locator('#words')
  await expect(words).toHaveAttribute('aria-label', /.+/, { timeout: 10000 })
  expect(files).toHaveLength(1)
  expect(files[0]).toContain('/post.')
  const first = await words.textContent()
  await page.keyboard.press('Escape')
  await expect(canvas).toBeFocused()
  await page.keyboard.press('e')
  await expect(words).toHaveAttribute('aria-label', /.+/)
  expect(await words.textContent()).not.toBe(first)
  expect(files).toHaveLength(1)
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.turn')).toHaveAccessibleName('会話を閉じる')
  await expect(dialog.locator('.cue')).toBeHidden()
  await words.click()
  await expect(dialog).not.toBeVisible()
  await page.keyboard.press('e')
  await expect(words).toHaveAttribute('aria-label', /.+/)
  await page.keyboard.press('Enter')
  await expect(dialog).not.toBeVisible()
})

test.describe('toy-town のスマホ操作', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  test('札の上から引くと歩き、短く押すと会話の相手に印が付く', async ({
    page,
  }) => {
    test.setTimeout(60000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/toy-town/')
    const prompt = page.getByRole('button', { name: 'ポストを調べる' })
    const dialog = page.getByRole('dialog')
    const mark = page.locator('.speaker-mark')
    // ブラウザが縦のドラッグをスクロールとして取り消す場合も検出する。
    const session = await page.context().newCDPSession(page)
    const touch = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      x = 0,
      y = 0,
    ) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
      })
    await touch('touchStart', 195, 422)
    await touch('touchMove', 109, 396)
    await prompt.waitFor({ timeout: 20000 })
    await touch('touchEnd')
    await expect(dialog).toBeHidden()
    // 札の内側で指を少し動かしてから戻す場合もタップにはしない。
    const start = (await prompt.boundingBox())!
    const u = start.x + start.width / 2
    const v = start.y + start.height / 2
    await touch('touchStart', u, v)
    await touch('touchMove', u + 17, v)
    await touch('touchMove', u, v)
    await touch('touchEnd')
    await expect(dialog).toBeHidden()
    await prompt.tap()
    await expect(dialog).toBeVisible()
    await expect(mark).toBeVisible()
    await expect(dialog.locator('#words')).toHaveAttribute('aria-label', /.+/)
    await page.touchscreen.tap(85, 160)
    await expect(dialog).toBeHidden()
    await expect(mark).toBeHidden()
    const box = (await prompt.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await touch('touchStart', x, y)
    await touch('touchMove', x, y + 84)
    await prompt.waitFor({ state: 'hidden', timeout: 15000 })
    await touch('touchEnd')
    await expect(dialog).toBeHidden()
  })
})

test('toy-town で庭が接する境目の芝を削らず、道側の独立した角は丸める', () => {
  let joins = 0
  let corners = 0
  for (let i = -8; i <= 8; i++)
    for (let j = -6; j <= 6; j++) {
      const area = generate(i, j)
      const yards = area.lots.filter((l) => l.use === 'yard')
      for (const yard of yards) {
        const [a, , b] = yard.poly
        const x = (a.x + b.x) / 2,
          z = (a.z + b.z) / 2
        const lawn = groundFor([area], x, z).surfaces.find(
          (s) => s.color === 0xafd377 && contains(s.poly, { x: 0, z: 0 }),
        )!
        for (const p of yard.poly) {
          const shared = yards.some(
            (other) => other !== yard && contains(other.poly, p),
          )
          const rounded = !lawn.poly.some(
            (q) => Math.hypot(q.x + x - p.x, q.z + z - p.z) < 1e-6,
          )
          if (shared) {
            if (rounded) throw new Error(`庭の境目に隙間 ${p.x}, ${p.z}`)
            joins++
          } else if (yard.front.includes(p)) {
            if (!rounded) throw new Error(`道路側の角が丸くない ${p.x}, ${p.z}`)
            corners++
          }
        }
      }
    }
  expect(joins).toBeGreaterThan(100)
  expect(corners).toBeGreaterThan(100)
})
