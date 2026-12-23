import { existsSync } from 'node:fs'
import { devices, expect, test, webkit } from '@playwright/test'
import { readStory } from './toy-town-reading'

test.use({
  ...devices['iPhone 14'],
  browserName: 'webkit',
  reducedMotion: 'reduce',
})
// 通常のCIはChromiumのみ。WebKitを入れた環境ではこのファイルだけWebKitで実行する。
test.skip(
  !existsSync(webkit.executablePath()),
  'pnpm exec playwright install webkit で有効にする',
)

test('toy-town の札の文字を WebKit でタップすると会話が開き、引くと歩ける', async ({
  page,
  browserName,
}) => {
  test.setTimeout(60000)
  expect(browserName).toBe('webkit')
  await page.goto('/toy-town/')
  await page.mouse.move(195, 422)
  await page.mouse.down()
  await page.mouse.move(288, 382)
  const prompt = page.getByRole('button', { name: 'ベンチの人と話す' })
  await prompt.waitFor({ timeout: 18000 })
  await page.mouse.up()
  // キーボード用の click() ではなく、札の子要素を実際のタッチで押す。
  const rect = (await prompt.locator('span').boundingBox())!
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2
  await page.touchscreen.tap(x, y)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('strong')).toHaveText('ベンチの人')
  await expect(dialog.locator('#words')).toHaveAttribute('aria-label', /.+/)
  await page.touchscreen.tap(120, 120)
  await expect(dialog).toBeHidden()
  await expect(prompt).toBeVisible()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 90, y + 40)
  await expect(prompt).toBeHidden({ timeout: 10000 })
  await page.mouse.up()
  await expect(dialog).toBeHidden()
})

test('toy-town で青い鳥の券を指さし、受け取った花と聞いた話をポケットで見る', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 390, height: 844 })
  await readStory(page, true)
})
