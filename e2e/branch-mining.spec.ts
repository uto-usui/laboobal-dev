import { expect, type Page, test } from '@playwright/test'
import { skipOnCi } from './meta'

const OLD_KEY = 'labobal:branch-mining'
const KEY = 'labobal:branch-mining:2'

interface Saved {
  main: { len: number; hit: number }
  branches: { at: number; side: number; len: number; hit: number }[]
  last: number
  found: Record<string, number>
}

// GPU のないブラウザでは 1 枚ごとの描画が重い。小さくして、待つ時間を短くする
test.use({ viewport: { width: 480, height: 300 } })
test.describe.configure({ timeout: 60_000 })
test.skip(
  skipOnCi('branch-mining'),
  'CI では飛ばす（e2e/meta.ts の SKIP_ON_CI）',
)

/** 初めて開くときだけ記録を入れる。開き直したときは、デモが残したものを使う */
const openWith = async (page: Page, key: string, record: object) => {
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', '1')
      localStorage.setItem(key, value)
    },
    [key, JSON.stringify(record)],
  )
  await page.goto('/branch-mining/')
}

const saved = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
    KEY,
  ) as Promise<Saved | null>

/** 記録が条件を満たすまで長押しする。秒数では決めない */
const holdUntil = async (page: Page, done: (record: Saved) => boolean) => {
  await page.locator('.mine .view').focus()
  await page.keyboard.down(' ')
  await expect
    .poll(
      async () => {
        const record = await saved(page)
        return !!record && done(record)
      },
      { timeout: 25_000, intervals: [50] },
    )
    .toBe(true)
  await page.keyboard.up(' ')
}

const meters = (page: Page) => page.locator('.mine .meters')
const found = (page: Page) => page.locator('.mine .found li')

test('ただ掘る: 枝道がなかったころの記録から、長さと石の数を変えずに続きを掘れる', async ({
  page,
}) => {
  const old = {
    v: 1,
    seed: 777,
    layer: 83,
    hit: 1,
    found: { quartz: 5, amber: 3, rose: 1 },
  }
  await openWith(page, OLD_KEY, old)
  await expect(meters(page)).toHaveText('83')
  await expect(found(page)).toHaveText(['5', '3', '1'])

  await holdUntil(page, ({ main }) => main.hit > 1)
  const record = await saved(page)
  expect(record?.main.len).toBe(83)
  expect(record?.found).toEqual(old.found)

  await page.reload()
  await expect(meters(page)).toHaveText('83')
  await expect(found(page)).toHaveText(['5', '3', '1'])
  // 前のコードに戻しても続きから掘れるよう、前の記録には触らない
  expect(await page.evaluate((key) => localStorage.getItem(key), OLD_KEY)).toBe(
    JSON.stringify(old),
  )
})

test('ただ掘る: 横を向いて掘った枝道が、開き直しても残っている', async ({
  page,
}) => {
  await openWith(page, OLD_KEY, { v: 1, seed: 777, layer: 9, hit: 0 })
  const right = page.getByRole('button', { name: '右を向く' })
  await right.click()
  await holdUntil(page, ({ branches }) => branches[0]?.len === 1)
  await expect(meters(page)).toHaveText('10')
  // 枝道の中では横を向けない
  await expect(right).toBeHidden()

  await page.reload()
  await expect(meters(page)).toHaveText('10')
  await expect(right).toBeHidden()
  const before = await saved(page)
  expect(before?.branches).toMatchObject([{ at: 6, side: 1, len: 1 }])
  expect(before?.main).toEqual({ len: 9, hit: 0 })

  // 最後に掘っていた枝道の岩の前から始まる
  await holdUntil(
    page,
    ({ branches }) =>
      branches[0].len * 9 + branches[0].hit >
      (before?.branches[0].len ?? 0) * 9 + (before?.branches[0].hit ?? 0),
  )
  expect((await saved(page))?.main).toEqual({ len: 9, hit: 0 })
})

test('ただ掘る: 枝道の奥で振り返って押し続けると、本道の一番奥を掘り始める', async ({
  page,
}) => {
  const branch = { at: 6, side: -1, len: 3, hit: 2 }
  await openWith(page, KEY, {
    v: 2,
    seed: 777,
    main: { len: 9, hit: 1 },
    branches: [branch],
    last: 0,
    found: {},
  })
  await expect(meters(page)).toHaveText('12')
  await page.getByRole('button', { name: '振り返る' }).click()
  await holdUntil(page, ({ main }) => main.len > 9 || main.hit > 1)
  const record = await saved(page)
  expect(record?.branches).toMatchObject([branch])
  expect(record?.last).toBe(-1)
  await expect(page.getByRole('button', { name: '左を向く' })).toBeVisible()
})

test('ただ掘る: 横を向かなければ、長押しで本道を掘り続ける', async ({
  page,
}) => {
  await openWith(page, OLD_KEY, { v: 1, seed: 777, layer: 6, hit: 3 })
  const left = page.getByRole('button', { name: '左を向く' })
  await expect(meters(page)).toHaveText('6')
  // 本道が 7 m に届くまでは、ボタンを出さず、← も受け取らない
  await expect(left).toBeHidden()
  await page.locator('.mine .view').press('ArrowLeft')
  await holdUntil(page, ({ main }) => main.len > 6)
  await expect(meters(page)).toHaveText('7')
  await expect(left).toBeVisible()

  await holdUntil(page, ({ main }) => main.len > 7 || main.hit > 0)
  expect((await saved(page))?.branches).toEqual([])
})
