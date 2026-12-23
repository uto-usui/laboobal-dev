import { globSync, statSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { skipOnCi } from './meta'

const slug = 'mitaka-station'
// 失敗時の簡易表示とは別に、全区画を読み込んだ状態で最後の描画まで確かめる。
test.use({
  launchOptions: { args: ['--enable-gpu'] },
  reducedMotion: 'reduce',
  viewport: { width: 800, height: 500 },
})

test('mitaka-station の各区画と共通の地肌を一度ずつ受け取り、進捗が 0% から 100% まで進む', async ({
  page,
}) => {
  test.skip(skipOnCi(slug), 'GPU のある手元のブラウザで確かめる')
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.text().includes('簡易表示を続けます'))
      errors.push(message.text())
  })
  await page.addInitScript(() => {
    // 最後の描画と同時にパネルが消えるので、更新された時点で値を記録する。
    let previous = ''
    new MutationObserver(() => {
      const panel = document.querySelector<HTMLElement>('.mitaka .loading')
      const percent = panel?.querySelector('.loading-percent')?.textContent
      if (!panel || !percent || percent === previous) return
      previous = percent
      performance.mark('station-loading', {
        detail: {
          percent: parseInt(percent, 10),
          total: Number(panel.dataset.bytes),
          amount: panel.querySelector('.loading-amount')?.textContent,
          scale:
            panel.querySelector<HTMLElement>('.loading-fill')?.style.transform,
        },
      })
    }).observe(document, { subtree: true, childList: true })
  })
  await page.goto(`/${slug}/`)
  await expect(page.locator('.mitaka[data-playable]')).toHaveCount(1, {
    timeout: 90_000,
  })
  await expect(page.locator('.mitaka .loading')).toHaveCount(0, {
    timeout: 90_000,
  })
  await expect(page.locator('.demo-fallback')).toHaveCount(0)
  expect(errors).toEqual([])
  const { steps, files } = await page.evaluate(() => ({
    steps: performance
      .getEntriesByName('station-loading', 'mark')
      .map((entry) => (entry as PerformanceMark).detail),
    files: performance
      .getEntriesByType('resource')
      .filter(
        (entry) =>
          (entry as PerformanceResourceTiming).initiatorType === 'fetch' &&
          ((entry.name.includes('.glb.') && entry.name.includes('.gzip')) ||
            entry.name.includes('/mitaka-station/surfaces/')),
      )
      .map(
        (entry) =>
          [
            new URL(entry.name).pathname,
            (entry as PerformanceResourceTiming).decodedBodySize,
          ] as const,
      ),
  }))
  const progress = steps.map((step) => step.percent)
  expect(progress[0]).toBe(0)
  expect(progress.length).toBeGreaterThan(2)
  expect(progress).toEqual([...progress].sort((a, b) => a - b))
  const mb = Math.round(steps[0].total / 1e6)
  expect(steps.at(-1)).toMatchObject({
    percent: 100,
    scale: 'scaleX(1)',
    amount: `${mb} / ${mb} MB`,
  })
  // Content-Encoding が付いても、ブラウザが gzip ファイルとして受け取る量は変わらない。
  const assets = globSync([
    `src/demos/${slug}/assets/*.glb.gzip`,
    `public/${slug}/surfaces/*.bin`,
  ])
  for (const path of assets)
    expect(statSync(path).size, path).toBeLessThanOrEqual(50 * 1024 * 1024)
  expect(files).toHaveLength(assets.length)
  expect(new Set(files.map(([path]) => path)).size).toBe(assets.length)
  expect(files.reduce((sum, [, bytes]) => sum + bytes, 0)).toBe(
    assets.reduce((sum, path) => sum + statSync(path).size, 0),
  )
})
