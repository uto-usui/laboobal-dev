import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { skipOnCi } from './meta'

const slug = 'mitaka-station'
const sites =
  /\/(stairs|atrium|gates|market|cafe|deli|choux|east|platform)(?:\.[^/]+)?\.glb(?:\?.*)?$/

test.describe('mitaka-station の写真', () => {
  test.skip(skipOnCi(slug), 'GPU のある手元のブラウザで確かめる')

  test('ボタンと P キーで、表示のない画角を canvas と同じ大きさの PNG で保存する', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    // 写真の書き出しは区画の読み込みと関係しないので、区画を待たない。
    await page.route(sites, (route) => route.abort())
    await page.goto(`/${slug}/`)
    await expect(page.locator('.mitaka[data-playable]')).toHaveCount(1, {
      timeout: 60_000,
    })
    const canvas = page.locator('.mitaka canvas.view')
    const size = await canvas.evaluate((c: HTMLCanvasElement) => [
      c.width,
      c.height,
    ])
    const notice = page.locator('.mitaka .saved')
    for (const shoot of [
      () => page.locator('.mitaka .shot').click(),
      () => page.keyboard.press('p'),
    ]) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        shoot(),
      ])
      const name = download.suggestedFilename()
      expect(name).toMatch(/^mitaka-\d{8}-\d{6}\.png$/)
      await expect(notice).toBeVisible()
      await expect(notice).toContainText(name)
      const png = readFileSync(await download.path())
      expect(png.subarray(1, 4).toString()).toBe('PNG')
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(size)
      // 描画バッファが空のまま書き出すと、透明な一色の小さな PNG になる。
      expect(png.length).toBeGreaterThan(size[0] * size[1] * 0.3)
      await expect(notice).toBeHidden({ timeout: 4000 })
    }
    expect(errors).toEqual([])
  })
})
