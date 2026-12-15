import { expect, test } from '@playwright/test'
import { Vector2 } from 'three'
import script from '../src/demos/toy-town/assets/nido-tooru.json' with {
  type: 'json',
}
import { nearest, type Target } from '../src/demos/toy-town/encounters'
import { Passage, Room } from '../src/demos/toy-town/rooms'
import { Story } from '../src/demos/toy-town/story'
import { Town } from '../src/demos/toy-town/town'

function setup(town = new Town()) {
  const story = new Story(town),
    passage = new Passage()
  const p = new Vector2(-8.6, -3.1)
  town.rebase(p, p.clone())
  const first = nearest(town, passage, p)!
  function walkToMark() {
    const goal = story.destination(passage)!
    p.set(goal.x, goal.z)
    town.rebase(p, p.clone())
    const t = nearest(town, passage, p, story.marked)!
    expect(story.marked(t)).toBe(true)
    return t
  }
  function step(from: Target) {
    const t = walkToMark()
    const a = from.speaker!,
      b = t.speaker!
    const radius = Math.max(Math.abs(a.i - b.i), Math.abs(a.j - b.j))
    expect(radius).toBeGreaterThanOrEqual(1)
    expect(radius).toBeLessThanOrEqual(2)
    expect('slot' in b).toBe(true)
    expect(story.scene(from)?.pages).toBeDefined()
    const next = story.scene(t)!
    next.finish()
    return { t, pages: next.pages }
  }
  return { town, story, passage, p, first, walkToMark, step }
}

test('toy-town は最初の話を読み終えたときだけ一人を決め、遠くまで歩いても同じ人を追う', () => {
  const { town, story, passage, p, first, walkToMark } = setup()
  expect(first.topic).toBe('chat')
  expect(
    story.scene(nearest(town, passage, p.set(-4.3, -1.2))!),
  ).toBeUndefined()
  const opening = story.scene(first)!
  expect(opening.pages).toEqual(script.beats[0].any.flat())
  expect(story.destination(passage)).toBeUndefined()
  opening.finish()
  const dest = story.destination(passage)!
  const again = story.scene(first)!
  expect(again.pages).toEqual(opening.pages)
  again.finish()
  expect(story.progress).toBe(1)
  expect(story.destination(passage)).toEqual(dest)
  const second = walkToMark()
  const other = {
    ...second,
    speaker: { i: second.speaker!.i, j: second.speaker!.j, slot: 99 },
  }
  expect(story.scene(other)).toBeUndefined()
  expect(story.scene(second)?.pages).toEqual(script.beats[1].any.flat())
  expect(story.progress).toBe(1)
  town.neighbors(p, 0.25, false)
  const moved = story.destination(passage)!
  expect(moved.x + town.origin.x * town.size).not.toBeCloseTo(dest.x)
  p.set(360, 360)
  town.rebase(p, p.clone())
  expect(story.destination(passage)).toBeDefined()
  expect(walkToMark().speaker).toEqual(second.speaker)
})

for (const [index, route] of script.choices.entries()) {
  test(`toy-town の「二度通る」で${route.flag}を選んだあとも一人ずつ印が移り同じカフェに戻る`, () => {
    const { town, passage, story, first, p, step } = setup()
    story.scene(first)!.finish()
    const second = step(first)
    const third = step(second.t)
    expect(third.pages).toEqual(script.beats[2].any.flat())
    const morning = story.destination(passage)!
    const door = town.districtAt(0, 0).doors.find((d) => d.kind === 'cafe')!
    expect(morning.seed).toBe(door.seed)
    expect(morning.guest).toBe(false)
    p.set(morning.x, morning.z)
    town.rebase(p, p.clone())
    passage.inside = true
    passage.progress = 1
    passage.room = new Room(door)
    passage.boundary.set(door.x, door.z)
    const guest = story.destination(passage)!
    expect(guest.guest).toBe(true)
    expect(guest.label).toBe(script.endName)
    const son = { ...first, speaker: undefined, guest: guest.label }
    const choice = story.scene(son)!
    expect(choice.pages).toEqual(script.end.flat())
    expect(story.flag).toBeUndefined()
    const reopened = story.scene(son)!
    expect(reopened.pages).toEqual(choice.pages)
    expect(reopened.choices).toEqual(choice.choices)
    reopened.finish(reopened.choices![index])
    expect(story.scene(son)).toBeUndefined()
    expect(story.flag).toEqual(route.flag)
    expect(story.destination(passage)?.label).toBe('出口')
    passage.inside = false
    passage.progress = 0
    const fourth = step(first)
    expect(fourth.pages).toEqual(route.then[0].any.flat())
    const fifth = step(fourth.t)
    expect(fifth.pages).toEqual(route.then[1].any.flat())
    const outside = story.destination(passage)!
    // 結末の直前まで、分岐の前後を問わず全員から同じ話を聞ける。
    for (const [speaker, lines] of [
      [first, script.beats[0].any.flat()],
      [second.t, second.pages],
      [third.t, third.pages],
      [fourth.t, fourth.pages],
      [fifth.t, fifth.pages],
    ] as const) {
      const repeated = story.scene(speaker)!
      expect(repeated.pages).toEqual(lines)
      repeated.finish()
      expect(story.destination(passage)).toEqual(outside)
      expect(story.progress).toBe(2)
      expect(story.flag).toBe(route.flag)
      expect(story.item).toBeUndefined()
    }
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
    for (const speaker of [first, second.t, third.t, fourth.t, fifth.t, son]) {
      expect(story.scene(speaker)).toBeUndefined()
    }
  })
}

test('toy-town で通りに候補がいないときは店を案内し、入ると店員に印が移る', () => {
  class EmptyStreets extends Town {
    override districtAt(i: number, j: number) {
      const b = super.districtAt(i, j)
      if (!i && !j) return b
      return {
        ...b,
        population: [],
        doors: b.doors.filter((d) => d.shop === 'flowers'),
      }
    }
  }
  const { town, passage, p, story, first } = setup(new EmptyStreets())
  story.scene(first)!.finish()
  const goal = story.destination(passage)!
  expect(goal.label).toBe('入口')
  const door = town.districtAt(0, 1).doors[0]
  expect(goal.seed).toBe(door.seed)
  passage.inside = true
  passage.progress = 1
  passage.boundary.set(door.x, door.z + town.size)
  passage.room = new Room(door)
  const clerk = story.destination(passage)!
  p.set(clerk.x, clerk.z + 2.5)
  const t = nearest(town, passage, p, story.marked)!
  expect(t.topic).toBe('flowers')
  expect(story.marked(t)).toBe(true)
  const shop = story.scene(t)!
  expect(shop.pages).toEqual(script.beats[1].flowers!.flat())
  shop.finish()
  expect(story.scene(t)?.pages).toEqual(shop.pages)
})

test('toy-town の近くにカフェがない区画でも、戻ったときに同じ店に入れる', () => {
  const { town, passage, story, step, p } = setup()
  const start = { i: 45, j: -9, slot: 1 }
  const first: Target = {
    topic: 'shopper',
    speaker: start,
    x: 0,
    z: 0,
    height: 2,
    seed: 0,
  }
  story.scene(first)!.finish()
  const third = step(step(first).t).t
  const { i, j } = third.speaker!
  const cafe = story.destination(passage)!
  const x = town.origin.x + Math.round(cafe.x / town.size),
    z = town.origin.y + Math.round(cafe.z / town.size)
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
    // 玄関が区画の外に張り出す家もある。建物の中心が含まれる区画まで探す。
    if (scale)
      expect(
        town.blocks.flatMap((b) => b.doors).find((d) => d.seed === cafe.seed)
          ?.kind,
      ).toBe('cafe')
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
    await expect(page.locator('.story-arrow')).toBeVisible()
    await expect(page.locator('.story-pin.edge')).toBeVisible()
    const arrow = page.locator('.story-arrow')
    const pin = page.locator('.story-pin')
    const before = [
      await arrow.getAttribute('style'),
      await pin.getAttribute('style'),
    ]
    await bench.tap()
    await expect(dialog.locator('.chapter')).toHaveText(script.title)
    for (const [index, words] of script.beats[0].any.entries()) {
      if (index) await dialog.getByRole('button', { name: /次へ/ }).tap()
      await expect(dialog).toContainText(words.join(''))
    }
    await close.tap()
    await expect(page.locator('.story-guide')).toContainText('1/3')
    expect([
      await arrow.getAttribute('style'),
      await pin.getAttribute('style'),
    ]).toEqual(before)
    // 最後のタップから4秒後、共通の操作案内が再表示される。
    const hint = page.locator('.demo-hint-touch')
    await expect(hint).toBeVisible({ timeout: 10000 })
    const guide = (await page.locator('.story-guide').boundingBox())!
    expect((await hint.boundingBox())!.y).toBeGreaterThan(
      guide.y + guide.height,
    )
  })
})
