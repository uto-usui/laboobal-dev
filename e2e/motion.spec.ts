import { once } from 'node:events'
import { createServer } from 'node:http'
import { devices, expect, test, type Page } from '@playwright/test'
import { skipOnCi } from './meta'

/**
 * 動きを減らす設定（docs/demo-guide.md の 5 章）と、指でのスクロールを奪わないこと（src/shared/touch.ts）を見る
 */

// ひとりでに動き続けるデモ。動きを減らす設定では止まった絵になる
const AUTOPLAY = [
  'branch-mining',
  'toy-town',
  'amoeba',
  'blob',
  'blobradius',
  'canvas-draw-image',
  'canvas-fill-text',
  'canvas-glitch-image',
  'circular-motion-with-depth',
  'create-js-line-motion-trigonometric-sin',
  'createjs-beat-motion-trigonometric',
  'createjs-gravity-and-friction',
  'createjs-node-motion',
  'createjs-revolution-trigonometric',
  'createjs-round-motion-trigonometric',
  'css-embed-images-scroll-the-screen-iphone6-outline-mockup',
  'distortion-slider-a',
  'effects-to-youtube-videos',
  'give-speed-and-angle-as-separate-random-values',
  'gsap-motion-path',
  'gsap-random-repeat',
  'gsap-stagger',
  'html-emaki',
  'html-takiage',
  'marquee',
  'mitaka-station',
  'move-a-node-with-springiness',
  'move-an-object-while-drawing-a-circle',
  'nagame-train',
  'nodeballs',
  'processing-js-draw-countless-circles-draw-function',
  'processing-js-random-walk',
  'river-boulder',
  'rotate-elements-arranged-on-the-circumference',
  'rotate3d-xyz',
  'smooth-movement-using-sin-wave',
  'splitting',
  'stroke-redraw',
  'three-typo',
  'three-video',
  'toy-figure',
  'trigonometry-random-floating',
  'tweenmax-easing-of-scroll-parallax',
  'vhs-rewind',
]

// WebGL を使わないデモ。GPU のない CI でも、ふだんは動いていることまで見られる
const AUTOPLAY_WITHOUT_GL = [
  'circular-motion-with-depth',
  'create-js-line-motion-trigonometric-sin',
  'createjs-beat-motion-trigonometric',
  'createjs-gravity-and-friction',
  'createjs-node-motion',
  'createjs-revolution-trigonometric',
  'createjs-round-motion-trigonometric',
  'effects-to-youtube-videos',
  'give-speed-and-angle-as-separate-random-values',
  'marquee',
  'move-a-node-with-springiness',
  'move-an-object-while-drawing-a-circle',
  'nodeballs',
  'processing-js-draw-countless-circles-draw-function',
  'processing-js-random-walk',
  'rotate-elements-arranged-on-the-circumference',
  'smooth-movement-using-sin-wave',
  'splitting',
  'trigonometry-random-floating',
  'vhs-rewind',
]

// 止まるまでに 10〜20 コマほど描くデモ。CI では 1 コマに 0.5 秒以上かかることがある
const SLOW_TO_STOP = ['branch-mining', 'toy-town']

/** gap ミリ秒あけた 2 枚のスクショが同じか */
const isStill = async (page: Page, gap = 500) => {
  const a = await page.screenshot()
  await page.waitForTimeout(gap)
  const b = await page.screenshot()
  return a.equals(b)
}

const watchErrors = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

test.describe('動きを減らす設定', () => {
  test.use({ reducedMotion: 'reduce' })

  for (const slug of AUTOPLAY) {
    test(`${slug} は止まった絵になる`, async ({ page }) => {
      test.skip(skipOnCi(slug), 'CI では飛ばす（e2e/meta.ts の SKIP_ON_CI）')
      if (slug === 'river-boulder') test.setTimeout(45_000)
      if (SLOW_TO_STOP.includes(slug)) test.setTimeout(90_000)
      if (slug === 'mitaka-station') test.setTimeout(300_000)
      const errors = watchErrors(page)
      await page.goto(`/${slug}/`)
      if (slug === 'river-boulder') {
        await expect(
          page.locator('.river-boulder[data-still], .demo-fallback'),
        ).toHaveCount(1, {
          timeout: 25_000,
        })
      }
      if (slug === 'mitaka-station') {
        // 歩けるようになってからも9区画が順に切り替わる。ソフトウェア描画では
        // 最後の区画まで2分以上かかるので、進捗表示が消えてから静止を確かめる。
        await expect(page.locator('.mitaka .loading')).toHaveCount(0, {
          timeout: 240_000,
        })
        await expect(page.locator('.demo-fallback')).toHaveCount(0)
      }
      // 写真やフォントを読み終えて絵が落ち着くまで待ち、そのあと 3.5 秒（自動で進むスライダーの間隔より長い）止まっているかを見る
      const [gap, timeout] = SLOW_TO_STOP.includes(slug)
        ? [3500, 60_000]
        : [500, 15_000]
      await expect.poll(() => isStill(page, gap), { timeout }).toBe(true)
      expect(await isStill(page, 3500)).toBe(true)
      expect(errors).toEqual([])
    })
  }
})

test.describe('開いている途中で設定を変える', () => {
  for (const slug of AUTOPLAY_WITHOUT_GL) {
    test(`${slug} はその場で止まる`, async ({ page }) => {
      await page.goto(`/${slug}/`)
      await expect.poll(() => isStill(page), { timeout: 10_000 }).toBe(false)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect.poll(() => isStill(page), { timeout: 10_000 }).toBe(true)
    })
  }
})

test.describe('指でのスクロールを奪わない', () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } =
    devices['iPhone 13']
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch })
  // 本物のタッチは CDP で送る。ページの中で作ったイベントでは、ブラウザはスクロールしない
  test.skip(({ browserName }) => browserName !== 'chromium')

  const HOST = '/__touch-host__'
  const DRAG = [
    'toy-town',
    'drag-pinch-simple',
    'drag-pinch-friction',
    'drag-pinch-lines',
    'drag-pinch-word',
    'html-cloth',
    'html-emaki',
    'html-takiage',
    'html-sticker',
    'mitaka-station',
    'stroke-redraw',
    'toy-figure',
  ]
  // HTML-in-Canvas（Chrome 157〜）のデモ。使えないブラウザではふつうの HTML を置くだけで touchGate を呼ばないので、
  // タップしてからの所は、使えるブラウザでだけ見る（Playwright の Chromium 156 では飛ばす）
  const HTML_IN_CANVAS = [
    'html-cloth',
    'html-emaki',
    'html-takiage',
    'html-sticker',
  ]

  for (const slug of DRAG) {
    test(`${slug} を iframe に入れても、縦になぞると記事がスクロールする`, async ({
      page,
      context,
      baseURL,
    }) => {
      test.skip(skipOnCi(slug), 'CI では飛ばす（e2e/meta.ts の SKIP_ON_CI）')
      // 読み込み中も指でスクロールできることを、区画の差し替えを待たずに見る。
      if (slug === 'mitaka-station') test.setTimeout(90_000)
      // GPU がない CI では街の自動描画が続くと、タップから4秒以内に
      // touch-action を読み取れない。住人を止め、指での移動とスクロールは同じ手順で調べる。
      if (process.env.CI && slug === 'toy-town') {
        await page.emulateMedia({ reducedMotion: 'reduce' })
      }
      const horizontalOnly = slug === 'toy-figure'
      const demo = new URL(`/${slug}/`, baseURL)
      const article = `<!doctype html><meta name="viewport" content="width=device-width">
        <body style="margin:0"><p style="height:120px">article</p>
        <iframe title="demo" src="${demo.href}" style="display:block;width:100%;height:500px;border:0"></iframe>
        <div style="height:2000px"></div></body>`
      if (horizontalOnly) {
        // 応答を差し替えるだけだと、Chrome は親をローカルのサイトと判定しない。
        const server = createServer((_request, response) => {
          response.writeHead(200, { 'Content-Type': 'text/html' })
          response.end(article)
        }).listen(0)
        try {
          await once(server, 'listening')
          const address = server.address()
          if (!address || typeof address === 'string')
            throw new Error('No article port')
          await page.goto(`http://localhost:${address.port}${HOST}`)
        } finally {
          server.close()
        }
      } else {
        await page.route(HOST, (route) =>
          route.fulfill({ contentType: 'text/html', body: article }),
        )
        await page.goto(HOST)
      }
      const frame = page.frameLocator('iframe')
      await expect(frame.locator('.stage')).toBeVisible()
      const touchAction = () =>
        frame
          .locator('.stage')
          .evaluate((el) => getComputedStyle(el).touchAction)
      await expect.poll(touchAction).toBe('pan-y')

      const cdp = await context.newCDPSession(page)
      const touch = (type: string, x = 0, y = 0) =>
        cdp.send('Input.dispatchTouchEvent', {
          type: type as 'touchStart',
          touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
        })
      const swipeUp = async (x: number, y: number) => {
        await touch('touchStart', x, y)
        for (let i = 1; i <= 10; i++) await touch('touchMove', x, y - i * 20)
        await touch('touchEnd')
      }
      const scrollY = () => page.evaluate(() => scrollY)

      // 縦になぞると、記事のページがスクロールする
      await swipeUp(190, 450)
      await expect.poll(scrollY).toBeGreaterThan(0)

      // タップすると none になり、縦に引っぱってもページは動かない。先のスクロールの慣性が止まってから測る
      const settled = async () => {
        const before = await scrollY()
        await page.waitForTimeout(300)
        return before === (await scrollY())
      }
      // 重いデモは読み込み中に描画が詰まり、慣性のスクロールが止まるまで 10 秒を超えることがある
      await expect.poll(settled, { timeout: 30_000 }).toBe(true)
      if (horizontalOnly) {
        const stage = frame.locator('.toy-figure')
        await expect(stage).toHaveAttribute('aria-busy', 'false')
        await page.evaluate(() => scrollTo(0, 0))
        await page.touchscreen.tap(190, 300)
        await expect.poll(touchAction).toBe('pan-y')
        await touch('touchStart', 160, 300)
        for (let i = 1; i <= 10; i++)
          await touch('touchMove', 160 + i * 10, 300)
        await touch('touchEnd')
        await expect(stage).toHaveAttribute('data-camera-angle', '43.8')
        expect(await scrollY()).toBe(0)
        expect(await page.evaluate(() => getSelection()?.toString())).toBe('')
        await swipeUp(190, 450)
        await expect.poll(scrollY).toBeGreaterThan(0)
        await expect(stage).toHaveAttribute('data-camera-angle', '43.8')
        return
      }
      const drawable = await page.evaluate(() => {
        const canvas = document.createElement('canvas')
        canvas.setAttribute('content', 'drawable')
        return (canvas as { content?: string }).content === 'drawable'
      })
      if (HTML_IN_CANVAS.includes(slug) && !drawable) return
      await page.evaluate(() => scrollTo(0, 0))
      await touch('touchStart', 190, 300)
      await touch('touchEnd')
      await expect.poll(touchAction).toBe('none')
      const before = await scrollY()
      await swipeUp(190, 450)
      await page.waitForTimeout(500)
      expect(await scrollY()).toBe(before)
    })
  }
})
