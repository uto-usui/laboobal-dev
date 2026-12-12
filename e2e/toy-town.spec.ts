import { expect, test } from '@playwright/test'
import { Vector2 } from 'three'
import { size } from '../src/demos/toy-town/street'
import { Walker } from '../src/demos/toy-town/walker'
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

test('toy-town でパン屋の壁に当たったボールが跳ね返って止まる', () => {
  const town = new Town()
  const player = new Vector2(-7, -2)
  town.rebase(player, player.clone())
  const ball = town.balls.find((b) => b.enabled)!
  ball.reset(-7, -2.8)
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
  p.set(7, -9.54)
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
  const p = new Vector2(-2.9, 2.74)
  town.rebase(p, p.clone())
  town.update(p, 0, 1 / 60, false)
  expect(town.launch).toBe(true)
  town.launch = false
  town.update(p, 2, 1 / 60, false)
  town.update(p, 0, 1 / 60, false)
  expect(town.launch).toBe(false)
  const sign = town.blocks
    .find((b) => b.kind === 'bread' && b.i === -1 && b.j === -1)!
    .toys.find((t) => t.kind === 'sign')!
  p.set(-2.08, -2.64)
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
  for (const [x, z] of [
    [-7, -2.6],
    [3.6, -5.49],
  ]) {
    p.set(x, z)
    const a = town.blocks.find((b) => b.j === -1 && b.i === (x < 0 ? -1 : 0))!
      .animal!
    const start = { ...a }
    town.neighbors(p, 0.1, false)
    expect(a.near).toBe(true)
    expect(a.dog ? a.x : a.flight).not.toBe(a.dog ? start.x : start.flight)
    const snapshot = { ...a }
    town.neighbors(p, 0.1, true)
    expect(a).toEqual(snapshot)
  }
})
