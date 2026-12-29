import { expect, test } from '@playwright/test'
import { Vector2 } from 'three'
import { Festival, evening } from '../src/demos/toy-town/story-festival'
import { archPosts, streets } from '../src/demos/toy-town/story-places'
import { Story } from '../src/demos/toy-town/story'
import { Town } from '../src/demos/toy-town/town'

test('toy-town はどの時間帯から駅に向かっても夕方になり、話を聞き終えるまで時刻を保つ', () => {
  const story = new Story()
  for (const scene of story.scenes.slice(0, -1)) {
    if (scene.choice) story.choose(scene, scene.choice[0])
    story.complete(scene)
  }
  const scene = story.next!
  expect(scene.id).toBe('welcome')
  for (const hour of [0, 2, 4.4, 5.5, 8, 12, 15.4, 18, 18.3, 19.4, 21, 23.99]) {
    const festival = new Festival()
    expect(festival.time('anyone', hour, 1)).toBeUndefined()
    expect(festival.visible).toBe(false)
    let clock = hour
    let distance = 0
    for (let i = 0; i < 250; i++) {
      const next = festival.time(scene.id, clock, 1 / 60)!
      const change = Math.abs(next - clock)
      const delta = Math.min(change, 24 - change)
      expect(delta).toBeLessThan(0.1)
      distance += delta
      clock = next
    }
    expect(distance).toBeCloseTo(
      Math.abs((hour < 4.4 ? hour + 24 : hour) - evening),
    )
    expect(festival.preparing).toBe(false)
    expect(clock).toBe(evening)
    expect(festival.time(scene.id, clock, 30)).toBe(evening)
    expect(festival.time(undefined, clock, 1)).toBeUndefined()
    expect(festival.visible).toBe(true)
  }
})

test('toy-town は祭の前だけ柱の位置を通れ、遠くから戻ってもアーチをよける', () => {
  const town = new Town()
  const places = streets(town, () => {})
  const p = new Vector2()
  function visit(x: number, z: number, festival: boolean) {
    p.set(x - town.origin.x * town.size, z - town.origin.y * town.size)
    town.rebase(p, p.clone())
    places.prepare(festival)
    places.prepare(festival)
  }
  const radius = 0.39
  for (const post of archPosts) {
    visit(post.x, post.z, false)
    const start = p.clone()
    town.move(p, radius)
    expect(p.distanceTo(start)).toBeCloseTo(0)
  }
  for (let trip = 0; trip < 2; trip++) {
    for (const post of archPosts) {
      visit(post.x, post.z, true)
      const start = p.clone()
      town.move(p, radius)
      expect(p.distanceTo(start)).toBeCloseTo(post.r + radius)
      const obstacles = town.blocks.flatMap((b) =>
        b.fixtures.filter(
          (f) => Math.hypot(b.x + f.x - start.x, b.z + f.z - start.y) < 0.001,
        ),
      )
      expect(obstacles).toHaveLength(1)
    }
    visit(365, 348, true)
  }
})
