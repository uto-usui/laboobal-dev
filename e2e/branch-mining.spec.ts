import { expect, type Page, test } from '@playwright/test'
import {
  fossilsIn,
  framesIn,
  JUNCTION_EVERY,
  type Path,
  veinAt,
} from '../src/demos/branch-mining/mine'
import { skipOnCi } from './meta'

const OLD_KEY = 'labobal:branch-mining'
const KEY = 'labobal:branch-mining:2'

interface Saved {
  seed: number
  main: { len: number; hit: number; lit?: number[] }
  branches: { at: number; side: number; len: number; hit: number }[]
  last: number
  found: Record<string, number>
}

// GPU のないブラウザでは 1 枚ごとの描画が重い。小さくして、待つ時間を短くする
test.use({ viewport: { width: 480, height: 300 } })
// CI の機械では 1 コマに 0.5 秒ほどかかる
const SLOW = process.env.CI ? 3 : 1
const HOLD = { timeout: 25_000 * SLOW, intervals: [50] }
test.describe.configure({ timeout: 60_000 * SLOW })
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
    .poll(async () => {
      const record = await saved(page)
      return !!record && done(record)
    }, HOLD)
    .toBe(true)
  await page.keyboard.up(' ')
}

/** 1 打が終わるまで待つ。描画が遅いと 1 フレームで 0.1 秒までしか進まないので、フレームの数も見る */
const settle = (page: Page) =>
  page.evaluate(async () => {
    const from = performance.now()
    for (let i = 0; i < 12 || performance.now() - from < 500; i++)
      await new Promise(requestAnimationFrame)
  })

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

test('ただ掘る: 枝道の奥から入口へ移り、掘る所へ戻って続きを掘れる', async ({
  page,
}) => {
  const branch = { at: 12, side: 1, len: 5, hit: 1 }
  const main = { len: 40, hit: 2 }
  await openWith(page, KEY, {
    v: 2,
    seed: 777,
    main,
    branches: [branch],
    last: 0,
    found: { amber: 2 },
  })
  const left = page.getByRole('button', { name: '左を向く' })
  await expect(left).toBeHidden()
  await page.getByRole('button', { name: '入口へ' }).click()
  const back = page.getByRole('button', { name: '掘る所へ' })
  await expect(back).toBeVisible(HOLD)
  // 着くのは始まりの部屋で、横を向ける交差点は遠い
  await expect(left).toBeHidden()
  await expect(page.locator('.mine .view')).toBeFocused()

  // 暗くなる途中に押したものは、移る先と向きを変えない
  await back.evaluate((warp: HTMLElement) => {
    warp.click()
    for (const name of ['back', 'left', 'warp', 'right'])
      document.querySelector<HTMLElement>(`.mine .${name}`)?.click()
  })
  await holdUntil(page, ({ branches }) => branches[0].hit > 1)
  await expect(page.getByRole('button', { name: '入口へ' })).toBeVisible()
  const record = await saved(page)
  expect(record?.main).toMatchObject(main)
  expect(record?.branches).toMatchObject([{ at: 12, side: 1, len: 5 }])
  expect(record?.found).toEqual({ amber: 2 })
})

test('ただ掘る: 始まりの部屋から掘り始め、歩いて部屋へ戻ると向き直って続きを掘れる', async ({
  page,
}) => {
  await page.goto('/branch-mining/')
  await expect(meters(page)).toHaveText('0')
  await holdUntil(page, ({ main }) => main.hit > 0)
  await settle(page)
  const before = await saved(page)
  // 外を向いて押し続けても外へは出ず、部屋の中で奥へ向き直る
  await page.getByRole('button', { name: '振り返る' }).click()
  await holdUntil(
    page,
    ({ main }) => main.len * 9 + main.hit > (before?.main.hit ?? 0),
  )
  const after = await saved(page)
  expect(after?.seed).toBe(before?.seed)
  expect(after?.main.len).toBeLessThanOrEqual(1)
})

test('ただ掘る: 横を向かなければ、長押しで本道を掘り続ける', async ({
  page,
}) => {
  await openWith(page, OLD_KEY, { v: 1, seed: 777, layer: 6, hit: 3 })
  const left = page.getByRole('button', { name: '左を向く' })
  await expect(meters(page)).toHaveText('6')
  // 本道が 7 m に届くまでは、ボタンを出さず、← も受け取らない
  await expect(left).toBeHidden()
  // 入口がすぐ近くにあるうちは、ワープも出さない
  const warp = page.locator('.mine .warp')
  await expect(warp).toBeHidden()
  await page.locator('.mine .view').press('ArrowLeft')
  await holdUntil(page, ({ main }) => main.len > 6)
  await expect(meters(page)).toHaveText('7')
  await expect(left).toBeVisible()
  await expect(warp).toBeVisible()

  await holdUntil(page, ({ main }) => main.len > 7 || main.hit > 0)
  expect((await saved(page))?.branches).toEqual([])
})

/** この画面が記録を残した回数。ほかのタブが残した分と見分ける */
const countSaves = (page: Page) =>
  page.addInitScript(() => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      setItem.call(this, key, value)
      if (key === 'labobal:branch-mining:2')
        document.documentElement.dataset.saves = String(
          Number(document.documentElement.dataset.saves ?? 0) + 1,
        )
    }
  })
const saves = async (page: Page) =>
  Number((await page.locator('html').getAttribute('data-saves')) ?? 0)

const holdUntilSaved = async (page: Page) => {
  const before = await saves(page)
  await page.locator('.mine .view').focus()
  await page.keyboard.down(' ')
  await expect.poll(() => saves(page), HOLD).toBeGreaterThan(before)
  await page.keyboard.up(' ')
}

/**
 * page を前に出し、もう片方を裏に回す。画面のない Chromium では裏のタブも見えている扱いになり、描き続ける。
 * 両方が描くと、GPU のない CI では時間内に終わらない
 */
const switchTo = async (page: Page, back: Page) => {
  for (const [tab, hidden] of [
    [back, true],
    [page, false],
  ] as const)
    await tab.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: hidden,
      })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await page.bringToFront()
}

test('ただ掘る: 2 つのタブで開いていても、もう片方で掘った分を消さない', async ({
  page: a,
  context,
}) => {
  // 掘る、歩く、戻って掘るを続けるので、ほかより長くかかる
  test.setTimeout(80_000 * SLOW)
  const old = {
    v: 1,
    seed: 7,
    layer: 13,
    hit: 0,
    found: { amber: 1, quartz: 1 },
  }
  const b = await context.newPage()
  await countSaves(b)
  await openWith(a, OLD_KEY, old)
  await openWith(b, OLD_KEY, old)

  await switchTo(a, b)
  await a.getByRole('button', { name: '右を向く' }).click()
  await holdUntil(a, ({ branches }) => branches[0]?.len === 1)
  await settle(a)
  const dug = await saved(a)

  // 歩いてランプを灯したとき
  await switchTo(b, a)
  await b.getByRole('button', { name: '振り返る' }).click()
  await holdUntilSaved(b)
  const walked = await saved(b)
  expect(walked?.main.lit?.length).toBeGreaterThan(0)
  expect(walked?.branches).toEqual(dug?.branches)
  expect(walked?.last).toBe(0)

  // 掘ったとき
  await b.getByRole('button', { name: '振り返る' }).click()
  await holdUntil(b, ({ main }) => main.hit > 0)
  const both = await saved(b)
  expect(both?.branches).toEqual(dug?.branches)
  expect(both?.found).toEqual(old.found)

  await a.reload()
  await expect(meters(a)).toHaveText('14')
})

test('ただ掘る: 初めて開いた 2 つのタブが、同じ坑道から始まる', async ({
  page: a,
  context,
}) => {
  const b = await context.newPage()
  await countSaves(b)
  await a.goto('/branch-mining/')
  await expect(meters(a)).toHaveText('0')
  await b.goto('/branch-mining/')
  await expect(meters(b)).toHaveText('0')

  await switchTo(a, b)
  await holdUntil(a, ({ main }) => main.hit > 1)
  await settle(a)
  const first = await saved(a)
  await switchTo(b, a)
  await holdUntilSaved(b)
  const second = await saved(b)
  expect(second?.seed).toBe(first?.seed)
  expect(second?.main.hit).toBeGreaterThanOrEqual(first?.main.hit ?? 9)
})

/** 打つ音を予約してから当たるまでの 0.16 秒を、フレームの数で狙う。音がないと、押した次のフレームで予約する */
const openStill = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'AudioContext')
  })
  await openWith(page, OLD_KEY, { v: 1, seed: 777, layer: 7, hit: 0 })
  await expect(meters(page)).toHaveText('7')
  await settle(page)
}

/** 1 回だけ打つ。button を渡すと、予約してから当たるまでの間に押す */
const tap = async (page: Page, button?: string) => {
  await page.evaluate(async (button) => {
    const view = document.querySelector<HTMLElement>('.mine .view')
    view?.focus()
    for (const type of ['keydown', 'keyup'])
      view?.dispatchEvent(
        new KeyboardEvent(type, { key: ' ', code: 'Space', bubbles: true }),
      )
    await new Promise(requestAnimationFrame)
    if (button)
      document.querySelector<HTMLButtonElement>(`.mine ${button}`)?.click()
  }, button)
  await settle(page)
}

test('ただ掘る: 当たる前に横を向いたら、向いた先の岩は打たない', async ({
  page,
}) => {
  await openStill(page)
  await tap(page, '.right')
  await tap(page)
  expect((await saved(page))?.branches ?? []).toEqual([])
  await tap(page)
  expect((await saved(page))?.branches).toMatchObject([
    { at: 6, side: 1, len: 0, hit: 1 },
  ])

  // 枝道の口から、向かいの岩と本道へ向き直ったとき
  await tap(page, '.back')
  await tap(page)
  expect((await saved(page))?.branches).toHaveLength(1)
  await tap(page, '.right')
  await tap(page)
  expect((await saved(page))?.main.hit).toBe(0)
  await tap(page)
  expect((await saved(page))?.main.hit).toBe(1)
})

test('ただ掘る: 1 回打った岩は、横を向いて戻っても打った回数を覚えている', async ({
  page,
}) => {
  await openStill(page)
  await tap(page)
  await page.locator('.mine .right').click()
  await settle(page)
  // まだ 1 つも崩していない枝道の岩も同じ
  await tap(page)
  await page.locator('.mine .left').click()
  await settle(page)
  await tap(page)
  expect((await saved(page))?.main.hit).toBe(1)
  await page.locator('.mine .right').click()
  await settle(page)
  await tap(page)
  expect((await saved(page))?.branches).toMatchObject([{ len: 0, hit: 1 }])
})

test('ただ掘る: 記録の長さが壊れて大きな数になっていても、固まらずに開ける', async ({
  page,
}) => {
  await openWith(page, KEY, {
    v: 2,
    seed: 777,
    main: { len: Number.MAX_SAFE_INTEGER, hit: 0 },
  })
  await expect(meters(page)).toHaveText('1000000')
  await holdUntil(page, ({ main }) => main.hit > 0)
})

test('ただ掘る: 音の準備に失敗しても、音なしで掘れる', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    window.AudioContext = class {
      constructor() {
        throw new DOMException('no device', 'NotSupportedError')
      }
    } as unknown as typeof AudioContext
  })
  await openWith(page, OLD_KEY, { v: 1, seed: 777, layer: 7, hit: 0 })
  await holdUntil(page, ({ main }) => main.hit > 0)
  expect(errors).toEqual([])
})

test('ただ掘る: 記事をスクロールして画面の外へ出たら、キーを押しても音が戻らない', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.AudioContext
    window.AudioContext = class extends Native {
      constructor() {
        super()
        const show = () => {
          document.documentElement.dataset.audio = this.state
        }
        this.addEventListener('statechange', show)
        show()
      }
    }
  })
  await page.route('**/article', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<iframe src="/branch-mining/" style="width:100%;height:280px"></iframe><div style="height:3000px"></div>',
    }),
  )
  await page.goto('/article')
  const frame = page.frameLocator('iframe')
  const html = frame.locator('html')
  const view = frame.locator('.mine .view')
  await view.click()
  await expect(html).toHaveAttribute('data-audio', 'running')

  await page.evaluate(() => window.scrollTo(0, 1000))
  await expect(html).toHaveAttribute('data-audio', 'suspended')
  await view.evaluate((el) => el.focus({ preventScroll: true }))
  await page.keyboard.press(' ')
  await page.waitForTimeout(500)
  await expect(html).toHaveAttribute('data-audio', 'suspended')
})

// 場所の計算だけを見る。ブラウザは開かない。expect は遅いので、食い違いを集めて 1 回で比べる
test('ただ掘る: 化石は 80 m の区切りに 1 つずつあり、鉱石、枝道の口、木枠と重ならない', () => {
  const LENGTH = 800
  const wrong: string[] = []
  for (let seed = 1; seed <= 100; seed++) {
    for (const side of [0, 1, -1] as const) {
      const path: Path = { at: side && 60, side, len: 0, hit: 0, lit: [] }
      const rows = fossilsIn(seed, path, 0, LENGTH)
      const report = (what: string) =>
        wrong.push(`種 ${seed} 向き ${side}: ${what}（${rows}）`)
      if (
        rows.map((row) => Math.floor(row / 80)).join() !== '0,1,2,3,4,5,6,7,8,9'
      )
        report('区切りに 1 つずつでない')

      // 見ている範囲が違っても、同じ所にある
      const parts: number[] = []
      for (let from = 0; from < LENGTH; from += 25)
        parts.push(...fossilsIn(seed, path, from, from + 25))
      if (parts.join() !== rows.join()) report(`範囲で変わる ${parts}`)

      const frames = framesIn(seed, path, 0, LENGTH + 10)
      for (const row of rows) {
        if ([-1, 0, 1].some((off) => veinAt(seed, row + off, path)))
          report(`${row} m に鉱石`)
        if (frames.some((frame) => Math.abs(frame - (row + 0.5)) <= 1.5))
          report(`${row} m に木枠`)
        // 枝道の口は、交差点の手前と先の 1 m ずつ。その隣の岩も口の角になる
        if (!side && ![2, 3].includes(row % JUNCTION_EVERY))
          report(`${row} m に枝道の口`)
      }
    }
  }
  expect(wrong).toEqual([])
})
