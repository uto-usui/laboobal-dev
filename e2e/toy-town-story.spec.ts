import { expect, test } from '@playwright/test'
import { drag, readStory } from './toy-town-reading'
import { Vector2 } from 'three'
import script from '../src/demos/toy-town/assets/kawazoe-v3.json' with {
  type: 'json',
}
import { Story, type Scene } from '../src/demos/toy-town/story'
import { locationsFor, streets } from '../src/demos/toy-town/story-places'
import { Town } from '../src/demos/toy-town/town'

const scenes: Scene[] = script

test('toy-town の写真館、駅と向かいの二軒は遠くから戻っても同じ場所にある', () => {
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
  expect(first).toHaveLength(4)
  expect(visit(365, 348)).toEqual([])
  expect(visit(0, 0)).toEqual(first)
  const press = locationsFor(scenes[1]),
    cleaners = locationsFor(scenes[2])
  expect(press).toMatchObject({ x: 24.55, z: -3.28 })
  expect(cleaners).toMatchObject({ x: 25.42, z: 2.96 })
  expect(first).toContainEqual([press.x, press.z + press.shop!.wall.z])
  expect(first).toContainEqual([cleaners.x, cleaners.z + cleaners.shop!.wall.z])
  expect(press.z * cleaners.z).toBeLessThan(0)
  expect(Math.abs(press.x - cleaners.x)).toBeLessThan(1)
})

test('toy-town の商品券と赤い花は台詞に合わせて出す', () => {
  const [photo, nobody, sixteen, anyone, welcome] = scenes
  expect(scenes.map((s) => s.id)).toEqual([
    'photo',
    'nobody',
    'sixteen',
    'anyone',
    'welcome',
  ])
  expect(photo.exit).toEqual(['写真館の主人'])
  expect(sixteen.exit).toEqual(['ネリダ'])
  expect(nobody.lines[nobody.ticket!].text).toContain('ほら、この青い鳥の。')
  expect(anyone.ticket).toBe(anyone.lines.length - 1)
  expect(anyone.choice?.map((c) => c.label)).toEqual([
    'タムシンの顔を見る',
    '商品券の青い鳥を指さす',
  ])
  expect(welcome.lines[welcome.enter!.ネリダ + 1].text).toBe(
    'あ、ネリダ。今年はここで降りたんだ。',
  )
  expect(welcome.lines[welcome.flower!.give]).toEqual({
    who: 'ラクラン',
    text: 'どうぞ。',
  })
  expect(welcome.lines[welcome.flower!.return]).toEqual({
    who: 'ネリダ',
    text: 'はい。これは、あなたに。',
  })
  expect(welcome.item).toMatchObject({
    name: '百日草',
    quantity: 1,
    from: 'ラクラン',
  })
  expect(
    Math.max(...scenes.flatMap((s) => s.lines.map((l) => l.text.length))),
  ).toBe(58)
})

test('toy-town は選んだあとに中断しても、びらを頼む場面の続きを同じ内容で聞ける', () => {
  const story = new Story()
  for (const scene of scenes.slice(0, 3)) story.complete(scene)
  const request = scenes[3]
  story.complete(request)
  expect(story.next).toEqual(request)
  const option = story.options(request)![1]
  story.choose(request, option)
  expect(story.next).toEqual(request)
  expect(story.options(request)).toBeUndefined()
  expect(story.read(request)).toEqual([...request.lines, ...option.lines])
  story.complete(request)
  story.complete(request)
  expect(story.history).toHaveLength(4)
  expect(story.next?.id).toBe('welcome')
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
