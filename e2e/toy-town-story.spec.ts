import { expect, test } from '@playwright/test'
import { drag, readStory } from './toy-town-reading'
import { Vector2 } from 'three'
import script from '../src/demos/toy-town/assets/kawazoe-v2.json' with {
  type: 'json',
}
import { Story, type Scene } from '../src/demos/toy-town/story'
import { locationsFor, streets } from '../src/demos/toy-town/story-places'
import { Town } from '../src/demos/toy-town/town'

const scenes: Scene[] = script

test('toy-town の駅と向かいの二軒は遠くから戻っても同じ場所にある', () => {
  const town = new Town()
  const sites = streets(town, () => {})
  const p = new Vector2()
  function visit(x: number, z: number) {
    p.set(x - town.origin.x * town.size, z - town.origin.y * town.size)
    town.rebase(p, p.clone())
    sites.prepare()
    sites.prepare()
    return town.blocks.flatMap((b) =>
      b.fixtures
        .filter((f) => f.top === 6)
        .map((f) => [f.x + b.i * town.size, f.z + b.j * town.size]),
    )
  }
  const first = visit(0, 0)
  expect(first).toHaveLength(3)
  expect(visit(365, 348)).toEqual([])
  expect(visit(0, 0)).toEqual(first)
  const press = locationsFor(scenes[1]),
    cleaners = locationsFor(scenes[2])
  expect(press.z * cleaners.z).toBeLessThan(0)
  expect(Math.abs(press.x - cleaners.x)).toBeLessThan(1)
})

test('toy-town は選んだあとに中断しても、支払いの続きを同じ内容で聞ける', () => {
  const story = new Story()
  for (const scene of scenes.slice(0, 5)) story.complete(scene)
  const payment = scenes[5]
  story.complete(payment)
  expect(story.next).toEqual(payment)
  const option = story.options(payment)![1]
  story.choose(payment, option)
  expect(story.next).toEqual(payment)
  expect(story.options(payment)).toBeUndefined()
  expect(story.read(payment)).toEqual([...payment.lines, ...option.lines])
  story.complete(payment)
  story.complete(payment)
  expect(story.history).toHaveLength(6)
  expect(story.next?.id).toBe('festival')
})

test('toy-town の街で最後まで話を聞いてポケットから読み返す', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await readStory(page, false)
})

test('toy-town は物語の読み込みが失敗しても歩いて住人と話せる', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let failed = false
  await page.route(/\/story-view[.]/, (r) => {
    failed = true
    return r.abort()
  })
  await page.goto('/toy-town/')
  const bench = page.getByRole('button', { name: 'ベンチの人と話す' })
  await drag(page, 93, -40, bench)
  expect(failed).toBe(true)
  await bench.click()
  await expect(page.locator('#words')).toHaveAttribute('aria-label', /.+/)
  await expect(page.locator('#speaker')).toHaveText('ベンチの人')
  await page.keyboard.press('Space')
  await expect(page.getByRole('dialog')).toBeHidden()
})
