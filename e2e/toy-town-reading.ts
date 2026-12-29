import { expect as base, type Page, type Locator } from '@playwright/test'
import type { Scene, Line } from '../src/demos/toy-town/story'
import script from '../src/demos/toy-town/assets/kawazoe-v3.json' with {
  type: 'json',
}

const scenes: Scene[] = script

// GPU のない CI では 1 コマに 0.1 秒より長くかかり、街の時間が実時間より遅く進む。
const slow = !!process.env.CI
const expect = base.configure({ timeout: slow ? 20000 : 5000 })

export async function drag(page: Page, x: number, y: number, until: Locator) {
  await page.mouse.move(180, 400)
  await page.mouse.down()
  await page.mouse.move(180 + x, 400 + y)
  try {
    await until.waitFor({ state: 'visible', timeout: 30000 })
  } finally {
    await page.mouse.up()
  }
}

/** 雑談のページ数は人によって違うので、最後のページを出してから押して閉じる。 */
export async function finish(page: Page, press: () => Promise<void>) {
  const dialog = page.getByRole('dialog')
  const turn = dialog.locator('.turn')
  await expect(turn).toHaveAccessibleName(/次のページを読む|会話を閉じる/)
  while ((await turn.getAttribute('aria-label')) !== '会話を閉じる')
    await press()
  await press()
  await expect(dialog).toBeHidden()
}

/** 矢印の向きへ歩き、二人が着いて「聞く」が出たら止まる。 */
async function follow(page: Page, listen: Locator) {
  const arrow = page.locator('.story-arrow')
  await page.mouse.move(180, 400)
  await page.mouse.down()
  try {
    await expect(async () => {
      const turn = await arrow.evaluate((e) =>
        Number(e.style.transform.match(/rotate\((.+)rad\)/)?.[1]),
      )
      await page.mouse.move(
        180 + 100 * Math.cos(turn),
        400 + 100 * Math.sin(turn),
      )
      expect(await listen.isVisible()).toBe(true)
    }).toPass({ timeout: slow ? 150000 : 40000, intervals: [60] })
  } finally {
    await page.mouse.up()
  }
}

export async function readStory(page: Page, mobile: boolean) {
  const touch = (button: Locator) => (mobile ? button.tap() : button.click())
  const choice = scenes[3].choice![mobile ? 1 : 0]
  const dialog = page.locator('.conversation')
  const listen = page.getByRole('button', { name: '会話を聞く' })
  const outside = () =>
    mobile ? page.touchscreen.tap(80, 140) : page.mouse.click(80, 140)
  const cue = dialog.locator('.cue')
  const pocket = () => touch(page.locator('.pocket'))
  const next = () => touch(dialog.locator('#words'))
  const guide = page.locator('.story-guide')
  const marker = page.locator('.speaker-mark')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/toy-town/')
  await expect(guide).toContainText('1/5', { timeout: 20000 })
  await pocket()
  await expect(dialog).toContainText('まだ何も入っていない')
  await next()
  await expect(dialog).toBeVisible()
  await pocket()
  await expect(dialog).toBeHidden()
  let count = 0
  for (const [index, scene] of scenes.entries()) {
    await expect(guide).toContainText(`${index + 1}/5`)
    await expect(guide).toContainText(scene.place)
    await expect(page.locator('.story-arrow')).toBeVisible()
    await follow(page, listen)
    await expect(page.locator('.story-pin')).toBeVisible()
    if (!index) {
      await touch(listen)
      await expect(dialog.locator('p')).toHaveText(scene.lines[0].text)
      await expect(marker).toBeVisible()
      await expect(dialog).toHaveAccessibleDescription(/進みます.*閉じ/)
      await expect(cue).toBeVisible()
      await expect(cue).toHaveCSS('animation-name', 'none')
      const first = (await marker.boundingBox())!
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await expect(cue).toHaveCSS('animation-name', 'town-cue')
      await touch(dialog.locator('strong'))
      await expect(dialog.locator('#speaker')).toHaveText(scene.lines[1].who!)
      await expect(cue).toBeHidden()
      await outside()
      await expect(dialog.locator('#words')).toHaveText(scene.lines[1].text)
      await expect(cue).toBeVisible()
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect
        .poll(async () => (await marker.boundingBox())?.x)
        .toBeGreaterThan(first.x + 20)
      await page.keyboard.press('Escape')
      await expect(guide).toContainText('1/5')
      await pocket()
      await expect(dialog.locator('.options button')).toHaveCount(0)
      await outside()
      await expect(dialog).toBeHidden()
    }
    if (scene.id === 'welcome') {
      await touch(listen)
      await expect(dialog.locator('p')).toHaveText(scene.lines[0].text)
      await next()
      await expect(dialog.locator('p')).toHaveText(scene.lines[1].text)
      await page.keyboard.press('Escape')
      await expect(listen).toBeVisible()
      await expect(guide).toContainText('5/5')
    }
    await touch(listen)
    await expect(dialog.locator('.chapter')).toHaveText(scene.when)
    const check = async (line: Line) => {
      await expect(dialog.locator('p')).toHaveJSProperty(
        'textContent',
        line.text,
      )
      expect(await dialog.locator('strong').textContent()).toBe(line.who ?? '')
      await expect(marker).toBeVisible({ visible: !!line.who })
      await expect(dialog.locator('strong')).toBeVisible({
        visible: !!line.who,
      })
      count++
    }
    const lines = scene.lines.filter((l) => !l.if || l.if === choice.id)
    for (const [i, line] of lines.entries()) {
      if (i) {
        if (i % 2) await outside()
        else await next()
      }
      await check(line)
      if (line.text.length === 58) {
        expect(
          await dialog.evaluate(
            (d) =>
              d.scrollHeight <= d.clientHeight &&
              d.scrollWidth <= d.clientWidth,
          ),
        ).toBe(true)
      }
      await expect(cue).toBeVisible({ visible: i < lines.length - 1 })
    }
    if (scene.choice) {
      await outside()
      await next()
      await page.keyboard.press('e')
      await expect(dialog.locator('#words')).toHaveText(lines.at(-1)!.text)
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
    await expect(cue).toBeHidden()
    await expect(dialog.locator('.turn')).toHaveAccessibleName('会話を閉じる')
    if (scene.item) {
      await outside()
      await expect(dialog.locator('.received')).toBeVisible()
      await expect(dialog.locator('.received')).toHaveText(
        '百日草を1本、ポケットに入れた',
      )
      await expect(dialog.locator('.turn')).toBeEnabled()
    }
    await next()
    await expect(dialog).toBeHidden()
    // 話し終えた人は次の場所へ向かうので、その場では「聞く」が出ない。
    if (!index) {
      await expect(guide).toContainText('2/5')
      await expect(listen).toBeHidden()
    }
  }
  expect(count).toBe(70)
  await expect(guide).toBeHidden()
  await expect(listen).toBeHidden()
  await outside()
  await expect(dialog).toBeHidden()
  // 駅から少し離れ、同じ道を戻っても、最後の会話は始まらない。
  await page.keyboard.press('ArrowDown', { delay: 550 })
  await page.keyboard.press('ArrowUp', { delay: 700 })
  await expect(listen).toBeHidden()
  for (const key of ['e', 'Enter']) {
    await page.keyboard.press(key)
    await expect(dialog).toBeHidden()
  }
  await pocket()
  await expect(dialog.locator('p')).toHaveText(
    'ラクランからもらった百日草　1本',
  )
  await expect(dialog.locator('.history button')).toHaveCount(5)
  await touch(dialog.locator('.history button').nth(3))
  for (const [i, line] of [...scenes[3].lines, ...choice.lines].entries()) {
    if (i) await next()
    expect(await dialog.locator('p').textContent()).toBe(line.text)
    await expect(marker).toBeHidden()
  }
  await expect(cue).toBeHidden()
  await outside()
  await expect(dialog.locator('.history button')).toHaveCount(5)
  await touch(dialog.locator('.history button').last())
  for (const [i, line] of scenes.at(-1)!.lines.entries()) {
    if (i) await next()
    await expect(dialog.locator('p')).toHaveText(line.text)
    await expect(dialog.locator('.received')).toBeHidden()
  }
  await next()
  await expect(dialog.locator('.history button')).toHaveCount(5)
  await expect(dialog.locator('p')).toHaveText(
    'ラクランからもらった百日草　1本',
  )
  await pocket()
  await expect(dialog).toBeHidden()
  expect(errors).toEqual([])
}
