import { globSync, statSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { skipOnCi } from './meta'

const slug = 'mitaka-station'
const sites = [
  'stairs',
  'atrium',
  'gates',
  'market',
  'cafe',
  'deli',
  'choux',
  'east',
  'platform',
]
const details = new RegExp(
  `/(${sites.join('|')})\\.glb(?:\\.[^/]+)?\\.gzip(?:\\?.*)?$`,
)
const heroFile = /\/hero(?:\.[^/]+)?\.glb(?:\?.*)?$/

test.describe('mitaka-station の読み込み', () => {
  test.skip(skipOnCi(slug), 'GPU のある手元のブラウザで確かめる')
  test.use({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })

  test('階段が届く前にも、区画を読み込めなかった後にも歩ける', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    const hero = Promise.withResolvers<void>()
    const stairs = Promise.withResolvers<void>()
    const plaza = Promise.withResolvers<void>()
    const shops = Promise.withResolvers<void>()
    const counters = Promise.withResolvers<void>()
    const requests: string[] = []
    await page.route(heroFile, async (route) => {
      await hero.promise
      await route.continue()
    })
    await page.route(details, async (route) => {
      const name = route.request().url().match(details)![1]
      requests.push(name)
      if (name === 'stairs') await stairs.promise
      if (name === 'atrium' || name === 'gates') await plaza.promise
      if (name === 'market' || name === 'cafe') await shops.promise
      if (name === 'choux' || name === 'deli') await counters.promise
      await route.abort()
    })
    await page.goto(`/${slug}/`)
    const panel = page.locator('.mitaka .loading[role="status"]')
    await expect(panel).toContainText('駅を読み込んでいます')
    expect(requests).toEqual([])
    hero.resolve()
    await expect(panel).toContainText('歩きながら待てます', { timeout: 60_000 })
    await expect.poll(() => requests).toEqual(['stairs'])
    // 全区画の通信を止めた状態では、残りは各区画の gzip と一度だけ取得する共通の地肌。
    const total = Number(await panel.getAttribute('data-bytes'))
    const remaining = [
      ...sites.map((site) => `src/demos/${slug}/assets/${site}.glb.gzip`),
      ...globSync(`public/${slug}/surfaces/*.bin`),
    ].reduce((sum, path) => sum + statSync(path).size, 0)
    const progress = () =>
      panel
        .locator('.loading-fill')
        .evaluate(
          (bar) =>
            bar.getBoundingClientRect().width /
            bar.parentElement!.getBoundingClientRect().width,
        )
    await expect
      .poll(progress, { timeout: 20_000 })
      .toBeCloseTo(1 - remaining / total, 5)
    await expect(panel.locator('.loading-percent')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    await expect(panel.locator('.loading-amount')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    // 静止中は、キーに応じて現在地が変わるまで地図は描き変わらない。
    const map = () =>
      page
        .locator('.mitaka .map')
        .evaluate((c: HTMLCanvasElement) => c.toDataURL())
    const walk = async () => {
      const before = await map()
      await page.keyboard.down('ArrowUp')
      try {
        await expect.poll(map, { timeout: 30_000 }).not.toBe(before)
      } finally {
        await page.keyboard.up('ArrowUp')
      }
    }
    await walk()
    stairs.resolve()
    await expect
      .poll(() => requests.slice(1).sort(), { timeout: 45_000 })
      .toEqual(['atrium', 'gates'])
    plaza.resolve()
    await expect
      .poll(() => requests.slice(3).sort(), { timeout: 45_000 })
      .toEqual(['cafe', 'market'])
    shops.resolve()
    await expect
      .poll(() => requests.slice(5).sort(), { timeout: 45000 })
      .toEqual(['choux', 'deli'])
    counters.resolve()
    await expect(panel).toHaveCount(0, { timeout: 45_000 })
    expect(requests.slice(7).sort()).toEqual(['east', 'platform'])
    await expect(page.locator('.demo-fallback')).toHaveCount(0)
    await walk()
    expect(errors).toEqual([])
  })

  test('主人公を読み込めないときは人物のエラーを表示する', async ({ page }) => {
    test.setTimeout(60_000)
    await page.route(heroFile, (route) => route.abort())
    await page.goto(`/${slug}/`)
    await expect(page.locator('.demo-fallback')).toContainText(
      '人物のデータを読み込めませんでした',
      { timeout: 45_000 },
    )
    await expect(page.locator('.mitaka .loading')).toHaveCount(0)
    await expect(page.locator('.mitaka[data-playable]')).toHaveCount(0)
  })
})
