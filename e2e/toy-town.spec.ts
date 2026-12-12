import { expect, test } from '@playwright/test'
import { Vector2 } from 'three'
import { size } from '../src/demos/toy-town/street'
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
  const ball = town.balls[0]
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
