import { expect, test } from '@playwright/test'
import { Vector2 } from 'three'
import script from '../src/demos/toy-town/assets/nido-tooru.json' with {
  type: 'json',
}
import { nearest, type Target } from '../src/demos/toy-town/encounters'
import { Passage, Room } from '../src/demos/toy-town/rooms'
import { Story } from '../src/demos/toy-town/story'
import { Town } from '../src/demos/toy-town/town'

function reader() {
  const town = new Town(),
    passage = new Passage(),
    story = new Story(town)
  const p = new Vector2()
  town.rebase(p, p.clone())
  const person = (
    topic: Target['topic'],
    seed: number,
    i: number,
    j: number,
  ): Target => ({ topic, seed, district: { i, j }, x: 0, z: 0, height: 2 })
  const first = nearest(town, passage, p.set(-8.6, -3.1))!
  expect(first.topic).toBe('chat')
  expect(
    story.scene(nearest(town, passage, p.set(-4.3, -1.2))!),
  ).toBeUndefined()
  const opening = story.scene(first)!
  expect(opening.pages).toEqual(script.beats[0].any.flat())
  expect(story.progress).toBe(0)
  opening.finish()
  expect(story.scene(first)).toBeUndefined()
  expect(story.scene(person('bench', 2, 0, 0))).toBeUndefined()
  expect(story.scene(person('home', 3, 0, 1))?.pages).toEqual(
    script.beats[1].any.flat(),
  )
  const flowers = story.scene(person('flowers', 4, 0, 1))!
  expect(flowers.pages).toEqual(script.beats[1].flowers!.flat())
  flowers.finish()
  expect(story.scene(person('child', 5, 0, 0))).toBeUndefined()
  return { town, passage, story, person, first, p }
}

for (const [index, route] of script.choices.entries()) {
  test(`toy-town の「二度通る」で${route.flag}を選び同じカフェの前で品物を受け取る`, () => {
    const { town, passage, story, person, first, p } = reader()
    story.scene(person('home', 6, -1, 0))!.finish()
    const morning = story.destination(passage)!
    const door = town.doorsAt(0, 0).find((d) => d.kind === 'cafe')!
    expect(morning.seed).toBe(door.seed)
    expect(morning.guest).toBe(false)
    expect(story.scene(person('cafe', 7, 0, 0))).toBeUndefined()
    passage.inside = true
    passage.progress = 1
    passage.room = new Room(door)
    passage.boundary.set(door.x, door.z)
    const guest = story.destination(passage)!
    expect(guest.guest).toBe(true)
    expect(guest.label).toBe(script.endName)
    const son = { ...person('cafe', door.seed, 0, 0), guest: guest.label }
    const choice = story.scene(son)!
    expect(choice.pages).toEqual(script.end.flat())
    expect(story.flag).toBeUndefined()
    choice.finish(choice.choices![index])
    expect(story.flag).toEqual(route.flag)
    expect(story.destination(passage)).toBeUndefined()
    expect(story.scene(first)).toBeUndefined()
    const next = story.scene(person('child', 5, 0, 0))!
    expect(next.pages).toEqual(route.then[0].any.flat())
    next.finish()
    expect(story.scene(person('bench', 8, 0, 0))).toBeUndefined()
    const also = story.scene(person('fruit', 9, 1, 1))!
    expect(also.pages).toEqual(route.then[1].any.flat())
    also.finish()
    expect(story.destination(passage)?.label).toBe('出口')
    passage.inside = false
    passage.progress = 0
    p.set(-360, 360)
    town.rebase(p, p.clone())
    const outside = story.destination(passage)!
    expect(outside.guest).toBe(true)
    expect(outside.seed).toBe(morning.seed)
    expect(
      Math.hypot(
        outside.x + town.origin.x * town.size - door.x,
        outside.z + town.origin.y * town.size - door.z,
      ),
    ).toBeLessThan(2.5)
    const last = story.scene(son)!
    expect(last.pages).toEqual(route.finale.pages.flat())
    expect(story.item).toBeUndefined()
    last.finish()
    expect(story.item).toEqual(route.finale.item)
    expect(story.destination(passage)).toBeUndefined()
    expect(story.scene(person('child', 10, 4, 2))).toBeUndefined()
  })
}

test('toy-town の近くにカフェがない区画でも、戻ったときに同じ店に入れる', () => {
  const { town, passage, story, person, p } = reader()
  const i = 45,
    j = -7
  story.scene(person('home', 6, i, j))!.finish()
  const cafe = story.destination(passage)!
  const x = Math.round(cafe.x / town.size),
    z = Math.round(cafe.z / town.size)
  const distance = Math.max(Math.abs(i - x), Math.abs(j - z))
  expect(distance).toBeGreaterThanOrEqual(1)
  expect(distance).toBeLessThanOrEqual(3)
  for (const scale of [1, 0, 1]) {
    p.set(
      (x * scale - town.origin.x) * town.size,
      (z * scale - town.origin.y) * town.size,
    )
    town.rebase(p, p.clone())
    story.destination(passage)
    if (scale)
      expect(town.doorsAt(x, z).find((d) => d.seed === cafe.seed)?.kind).toBe(
        'cafe',
      )
  }
})

test.describe('toy-town の物語を指で読む', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  test('空のポケットから街へ戻り、最初の話を中断しても読み直せる', async ({
    page,
  }) => {
    test.setTimeout(60000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/toy-town/')
    const pocket = page.getByRole('button', { name: 'ポケット' })
    await pocket.tap()
    const dialog = page.getByRole('dialog')
    const close = dialog.getByRole('button', { name: '会話を閉じる' })
    await expect(dialog).toContainText('まだ何も入っていない')
    await close.tap()
    // 交差点から公園のベンチへ。人物に近づいたところで指を離す。
    const session = await page.context().newCDPSession(page)
    const drag = async (x: number, y: number) => {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: 195, y: 422 }],
      })
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y }],
      })
    }
    await drag(288, 382)
    const bench = page.getByRole('button', { name: 'ベンチの人と話す' })
    await bench.waitFor({ timeout: 18000 })
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await bench.tap()
    await expect(dialog).toContainText(script.beats[0].any[0][0])
    await close.tap()
    await bench.tap()
    for (const [index, words] of script.beats[0].any.entries()) {
      if (index) await dialog.getByRole('button', { name: /次へ/ }).tap()
      await expect(dialog).toContainText(words.join(''))
    }
    await close.tap()
    await expect(page.locator('.story-guide')).toContainText('1/3')
    await bench.tap()
    await expect(dialog.locator('.chapter')).toBeHidden()
    await expect(dialog.locator('#words')).toHaveAttribute('aria-label', /.+/)
    await close.tap()
    // 最後のタップから4秒後、共通の操作案内が再表示される。
    const hint = page.locator('.demo-hint-touch')
    await expect(hint).toBeVisible({ timeout: 10000 })
    const guide = (await page.locator('.story-guide').boundingBox())!
    expect((await hint.boundingBox())!.y).toBeGreaterThan(
      guide.y + guide.height,
    )
  })
})
