import { expect, test } from '@playwright/test'
import { Vector2 } from 'three'
import script from '../src/demos/toy-town/assets/kawazoe.json' with {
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
  test(`toy-town の「この駅で降りる」で${route.flag}を選んだあとも一人ずつ印が移り同じカフェに戻る`, () => {
    const { town, passage, story, first, p, step } = setup()
    expect(story.count).toBe(5)
    const opening = story.scene(first)!
    const readings = [{ t: first, pages: opening.pages }]
    opening.finish()
    for (const [i, beat] of script.beats.entries()) {
      if (i) {
        expect(story.guiding).toBe(false)
        expect(story.destination(passage)?.kind).toBe('person')
        readings.push(step(readings[i - 1].t))
      }
      expect(readings[i].pages).toEqual(beat.any.flat())
      expect(story.progress).toBe(i + 1)
    }
    expect(story.guiding).toBe(true)
    const morning = story.destination(passage)!
    expect(morning.kind).toBe('cafe')
    const again = story.scene(readings.at(-1)!.t)!
    expect(again.pages).toEqual(script.beats.at(-1)!.any.flat())
    again.finish()
    expect(story.destination(passage)).toEqual(morning)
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
    const cleaner = { ...first, speaker: undefined, guest: guest.label }
    const choice = story.scene(cleaner)!
    expect(choice.pages).toEqual(script.end.flat())
    expect(story.flag).toBeUndefined()
    const reopened = story.scene(cleaner)!
    expect(reopened.pages).toEqual(choice.pages)
    expect(reopened.choices).toEqual(choice.choices)
    reopened.finish(reopened.choices![index])
    expect(story.scene(cleaner)).toBeUndefined()
    expect(story.flag).toEqual(route.flag)
    expect(story.destination(passage)?.label).toBe('出口')
    passage.inside = false
    passage.progress = 0
    for (const [i, beat] of route.then.entries()) {
      expect(story.destination(passage)?.kind).toBe('person')
      // この経路のカフェと最初の話し手は同じ区画にいる。
      const next = step(i ? readings.at(-1)!.t : first)
      expect(next.pages).toEqual(beat.any.flat())
      readings.push(next)
    }
    const outside = story.destination(passage)!
    // 結末の直前まで、分岐の前後を問わず全員から同じ話を聞ける。
    for (const { t: speaker, pages: lines } of readings) {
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
    const last = story.scene(cleaner)!
    expect(last.pages).toEqual(route.finale.pages.flat())
    expect(last.pages.at(-1)).toBe('おかえりなさい')
    expect(last.pages.at(-2)).toContain('押しあてた。')
    const pages =
      readings.flatMap((r) => r.pages).length +
      choice.pages.length +
      last.pages.length
    expect([route.flag, pages]).toEqual(
      [
        ['kawazoe-bira', 33],
        ['kawazoe-hana', 34],
      ][index],
    )
    expect(story.item).toBeUndefined()
    last.finish()
    expect(story.item).toEqual(route.finale.item)
    expect(story.destination(passage)).toBeUndefined()
    for (const speaker of [...readings.map((r) => r.t), cleaner]) {
      expect(story.scene(speaker)).toBeUndefined()
    }
  })
}

test('toy-town の花屋で始め、通りに候補がないときはカフェの店員に案内する', () => {
  class EmptyStreets extends Town {
    override districtAt(i: number, j: number) {
      const b = super.districtAt(i, j)
      return {
        ...b,
        population: [],
        doors: b.doors.filter((d) => d.shop === 'flowers' || d.shop === 'cafe'),
      }
    }
  }
  const { town, passage, p, story } = setup(new EmptyStreets())
  function visit(j: number, shop: 'flowers' | 'cafe') {
    const door = town.districtAt(0, j).doors.find((d) => d.shop === shop)!
    passage.inside = true
    passage.progress = 1
    passage.boundary.set(door.x, door.z + j * town.size)
    passage.room = new Room(door)
    passage.room.toWorld(p.set(0, -1))
    const person = nearest(town, passage, p, story.marked)!
    expect(person.topic).toBe(shop)
    return person
  }
  const florist = visit(1, 'flowers')
  const first = story.scene(florist)!
  expect(first.pages).toEqual(script.beats[0].any.flat())
  first.finish()
  expect(story.destination(passage)?.kind).toBe('exit')
  passage.inside = false
  passage.progress = 0
  const goal = story.destination(passage)!
  expect(goal.kind).toBe('entrance')
  const clerk = visit(0, 'cafe')
  expect(goal.seed).toBe(passage.room!.door.seed)
  expect(story.destination(passage)?.kind).toBe('person')
  expect(story.marked(clerk)).toBe(true)
  const second = story.scene(clerk)!
  expect(second.pages).toEqual(script.beats[1].any.flat())
  second.finish()
  expect(story.scene(florist)?.pages).toEqual(first.pages)
  expect(story.scene(clerk)?.pages).toEqual(second.pages)
})

test('toy-town の近くにカフェがない区画でも、戻ったときに同じ店に入れる', () => {
  // 何段目にどの区画へ着いても、店が見つからない条件を再現する。
  class NoCafe extends Town {
    override districtAt(i: number, j: number) {
      const b = super.districtAt(i, j)
      return { ...b, doors: b.doors.filter((d) => d.kind !== 'cafe') }
    }
  }
  const { town, passage, story, step, p, first } = setup(new NoCafe())
  story.scene(first)!.finish()
  let last = first
  for (let i = 1; i < script.beats.length; i++) last = step(last).t
  const { i, j } = last.speaker!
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
    await expect(page.locator('.story-guide')).toContainText(
      `1/${script.beats.length}`,
    )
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
    await expect(page.locator('.story-guide')).toContainText(
      `1/${script.beats.length}`,
    )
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
