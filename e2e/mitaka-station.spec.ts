import { expect, test } from '@playwright/test'
import {
  halfWidth,
  height,
  islands,
  radius,
  ramps,
  run,
} from '../src/demos/mitaka-station/layout'
import { move, type Walker } from '../src/demos/mitaka-station/movement'

test('mitaka-station の改札の手前で止まり、改札沿いには歩ける', () => {
  const west = { x: -23, y: height, z: -5 }
  move(west, -12, 0)
  expect(west.x).toBeGreaterThan(-27)
  expect(west.x).toBeLessThan(-26.6)
  move(west, -4, 6)
  expect(west.z).toBeCloseTo(1)
  const south = { x: 0, y: height, z: 20 }
  move(south, 0, 10)
  expect(south.z).toBeGreaterThan(23.5)
  expect(south.z).toBeLessThan(24)
})

test('mitaka-station の各ホームへ東の階段から下り、西から戻れる', () => {
  for (const z of islands) {
    const p = { x: -23, y: height, z: -5 }
    move(p, 22, 0)
    move(p, 0, z - p.z)
    move(p, 21, 0)
    expect(p.y).toBe(0)
    move(p, 0, 10)
    expect(p.z - z).toBeLessThanOrEqual(halfWidth - radius)
    expect(p.z - z).toBeGreaterThan(5)
    move(p, -41, 0)
    move(p, 0, z - p.z)
    move(p, 20, 0)
    expect(p.y).toBe(height)
    expect(p.x).toBeCloseTo(-1)
  }
})

test('mitaka-station の階段とエスカレーターは両端からだけ出入りできる', () => {
  for (const r of ramps) {
    const p: Walker = { x: r.top - r.sign * 0.8, y: height, z: r.z }
    if (r.belt) {
      move(p, r.sign * 2, 0)
      expect(p.y).toBe(height)
      p.x = r.top + r.sign * (run + 0.8)
      p.y = 0
      move(p, -r.sign * (run / 2 + 0.8), 0)
    } else move(p, r.sign * (run / 2 + 0.8), 0)
    expect(p.y).toBeCloseTo(height / 2)
    move(p, 0, 6)
    expect(p.z - r.z).toBeLessThanOrEqual(r.width / 2 - radius)
    if (!r.belt) {
      move(p, r.sign * (run / 2 + 0.6), 0)
      expect(p.y).toBe(0)
    }
    move(p, -r.sign * (r.belt ? run / 2 + 0.8 : run + 1.4), 0)
    expect(p.y).toBe(height)
    const side: Walker = {
      x: r.top + r.sign * 5,
      y: height,
      z: r.z + r.width / 2 + 1,
    }
    move(side, 0, -3)
    expect(side.ramp).toBeUndefined()
    expect(side.z - r.z).toBeGreaterThanOrEqual(r.width / 2 + radius)
  }
})
