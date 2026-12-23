import { expect, type Page, type Locator } from '@playwright/test'
import type { Scene, Line } from '../src/demos/toy-town/story'
import script from '../src/demos/toy-town/assets/kawazoe-v2.json' with {
  type: 'json',
}

const scenes: Scene[] = script

export async function drag(page: Page, x: number, y: number, until?: Locator) {
  await page.mouse.move(180, 400)
  await page.mouse.down()
  await page.mouse.move(180 + x, 400 + y)
  try {
    if (until) await until.waitFor({ state: 'visible', timeout: 30000 })
    // 低速な描画でも着いたフレームで足を止め、二人を通り過ぎない。
    else
      await page.waitForFunction(() =>
        document.querySelector(
          '.walk-area:has(.story-arrow[hidden]) .talk-prompt[aria-label="会話を聞く"]:not([hidden])',
        ),
      )
  } finally {
    await page.mouse.up()
  }
}

export async function readStory(page: Page, mobile: boolean) {
  const touch = (button: Locator) => (mobile ? button.tap() : button.click())
  const choice = scenes[5].choice![mobile ? 1 : 0]
  const dialog = page.locator('.conversation')
  const listen = page.getByRole('button', { name: '会話を聞く' })
  const close = () => touch(dialog.locator('.dismiss'))
  const pocket = () => touch(page.locator('.pocket'))
  const next = () => touch(dialog.locator('.advance'))
  const guide = page.locator('.story-guide')
  const marker = page.locator('.speaker-mark')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/toy-town/')
  await expect(guide).toContainText('1/8', { timeout: 20000 })
  await pocket()
  await expect(dialog).toContainText('まだ何も入っていない')
  await close()
  let count = 0
  for (const [index, scene] of scenes.entries()) {
    await expect(guide).toContainText(`${index + 1}/8`)
    await expect(guide).toContainText(scene.place)
    const direction: Record<string, number[]> = {
      photo: [-100, -45],
      seventeen: [-100, -40],
      sixteen: [-87, 58],
      leaflet: [50, -76],
      festival: [100, 31],
    }
    const move = direction[scene.id]
    if (move) {
      await expect(page.locator('.story-arrow')).toBeVisible()
      await drag(page, move[0], move[1])
    }
    await expect(page.locator('.story-pin')).toBeVisible()
    if (!index) {
      await touch(listen)
      await expect(dialog.locator('p')).toHaveText(scene.lines[0].text)
      await expect(marker).toBeVisible()
      const first = (await marker.boundingBox())!
      await next()
      await expect
        .poll(async () => (await marker.boundingBox())?.x)
        .toBeGreaterThan(first.x + 20)
      await close()
      await expect(guide).toContainText('1/8')
      await pocket()
      await expect(dialog.locator('.options button')).toHaveCount(0)
      await close()
    }
    await touch(listen)
    await expect(dialog.locator('.chapter')).toHaveText(scene.when)
    const check = async (line: Line) => {
      expect(await dialog.locator('p').textContent()).toBe(line.text)
      expect(await dialog.locator('strong').textContent()).toBe(line.who ?? '')
      await expect(marker).toBeVisible({ visible: !!line.who })
      await expect(dialog.locator('strong')).toBeVisible({
        visible: !!line.who,
      })
      count++
    }
    const lines = scene.lines.filter((l) => !l.if || l.if === choice.id)
    for (const [i, line] of lines.entries()) {
      if (i) await next()
      await check(line)
    }
    if (scene.choice) {
      await expect(dialog.locator('.options button')).toHaveText(
        scene.choice.map((c) => c.label),
      )
      await touch(dialog.getByText(choice.label, { exact: true }))
      for (const [i, line] of choice.lines.entries()) {
        if (i) await next()
        await check(line)
      }
    }
    await expect(dialog.locator('.options button')).toHaveCount(0)
    await expect(dialog.locator('.advance')).toBeHidden()
    if (scene.item)
      await expect(dialog.locator('.received')).toHaveText(
        '百日草を1本、ポケットに入れた',
      )
    await close()
    if (!index) {
      await expect(guide).toContainText('2/8')
      await touch(listen)
      for (const [i, line] of lines.entries()) {
        if (i) await next()
        expect(await dialog.locator('p').textContent()).toBe(line.text)
      }
      await close()
      await expect(guide).toContainText('2/8')
    }
  }
  expect(count).toBe(64)
  await expect(guide).toBeHidden()
  await pocket()
  await expect(dialog.locator('p')).toHaveText(
    '越してきた人からもらった百日草　1本',
  )
  await expect(dialog.locator('.history button')).toHaveCount(8)
  await touch(dialog.locator('.history button').nth(5))
  for (const [i, line] of [...scenes[5].lines, ...choice.lines].entries()) {
    if (i) await next()
    expect(await dialog.locator('p').textContent()).toBe(line.text)
    await expect(marker).toBeHidden()
  }
  await touch(dialog.getByText('一覧へ'))
  await expect(dialog.locator('.history button')).toHaveCount(8)
  await close()
  expect(errors).toEqual([])
}
