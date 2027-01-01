// トップの一覧で、触れたときに出す短い動画とポスター画像を作る。
// 手元で `pnpm build && pnpm preview --port 4322` を立ててから `node scripts/capture-previews.mjs [slug...]`。
// `--webp-only` を付けると撮らずに、今ある jpg から webp だけ作る。
// Netlify のビルドには GPU も ffmpeg もないので、ここで作ったものを public/previews/ にコミットする。
// jpg と webm（480×300）は webmanab の記事ページも URL で読んでいる。名前・形式・大きさを変えない。webp はトップだけが使う
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const BASE = process.env.PREVIEW_BASE_URL ?? 'http://localhost:4322'
const OUT = process.env.PREVIEW_OUT_DIR ?? 'public/previews'
const TMP = process.env.PREVIEW_TMP_DIR ?? 'node_modules/.cache/previews'
const VIEW = { width: 800, height: 500 }
// 読み込んで動き出すまで待ってから、この長さだけ切り出す
const WARMUP = 1200
const LENGTH = 3600
// デモごとに撮り方を変えるもの。poster: 'brightest' は、切り出した中でいちばん明るいコマをポスターにする。
// 暗い背景に字や写真が出たり消えたりするデモで、出そろったところを選ぶため。
// poster: 'late' は、切り出しの終わりの 0.4 秒前のコマにする。描き足していくデモで、始めのコマではほとんど何も映らないため。
// poster に数を書くと、切り出しの始めからその秒数のコマにする
const TUNE = {
  // 写真館の前の二人のそばを通り、赤いパラソルの横を抜けてカフェに入る。
  'toy-town': {
    jpegQuality: 5,
    poster: 0.28,
    prepare: async (page) => {
      await page.addStyleTag({ content: 'canvas {outline: none !important}' })
      await page.mouse.move(400, 250)
      await page.mouse.down()
      await page.mouse.move(314, 224)
      await wait(page, 1150)
    },
    act: async (page) => {
      await wait(page, 350)
      await page.mouse.move(440, 165)
      await wait(page, 2310)
      await page.mouse.move(327, 224)
      await wait(page, 385)
      await page.mouse.up()
      await wait(page, 550)
    },
  },
  'toy-figure': {
    chrome: true,
    ready: '.toy-figure[aria-busy="false"]',
    warmup: 0,
    poster: 0.2,
    act: async (page) => {
      const start = performance.now()
      const x = VIEW.width / 2
      const y = VIEW.height / 2
      await wait(page, 350)
      await page.mouse.move(x, y)
      await page.mouse.down()
      await glide(
        page,
        [
          [x, y],
          [x + 140, y],
        ],
        640,
      )
      await page.mouse.up()
      await wait(page, 700)
      await page.mouse.click(x + 140, y)
      await wait(page, Math.max(0, LENGTH - (performance.now() - start)))
    },
  },
  // 標準の drag で図形を置き換えず、準備の 0.2 秒を含めて 1.6 秒で描き終えた直後を選ぶ
  'stroke-redraw': {
    warmup: 200,
    poster: 1.5,
    act: async (page) => {
      await wait(page, LENGTH)
    },
  },
  // 写真を読み終えてから開く。開ききったところから撮り始める
  'reveal-clip': { warmup: 2600, poster: 'brightest' },
  // 標準の drag は何もない所を押してカメラが回る。触らずに、読み込み直後の 1 回目のすれ違いで尾が伸びるところを撮る
  'nature-galaxy-tides': {
    warmup: 4000,
    poster: 'late',
    act: async (page) => {
      await wait(page, LENGTH)
    },
  },
  // 字が上へ抜けて消え、戻ってくるのを繰り返す。決まった時刻だと字が消えたところに当たりやすい
  splitting: { poster: 'brightest' },
  // 見本の 3 本が育ちきってから、地面の左右に 1 本ずつ植え、育っていくところを撮る
  'nature-grove': {
    warmup: 5000,
    poster: 'late',
    act: async (page) => {
      await page.mouse.click(230, 440)
      await wait(page, 900)
      await page.mouse.click(600, 450)
      await wait(page, LENGTH - 900)
    },
  },
  // 粒が集まって写真になるまで 1 秒ほどかかる。ぼやけたままのポスターにならないよう待つ
  'particle-photo': { warmup: 2400 },
  // 標準の hover はゆっくりで息にならない。綿毛の上を速く 2 回なぞり、種が漂い出したところをポスターにする
  'nature-dandelion': {
    warmup: 2500,
    poster: 1.2,
    act: async (page) => {
      await page.mouse.move(80, 300)
      await page.mouse.move(560, 320, { steps: 12 })
      await wait(page, 1300)
      await page.mouse.move(80, 280, { steps: 12 })
      await wait(page, LENGTH - 1500)
    },
  },
  // 読み込んですぐは群れが一点から広がる球に見える。群れが泳ぎ出し、捕食魚が近づくまで待つ
  'nature-school': { warmup: 7000 },
  // 標準の click は岩を置くだけ。平水が落ち着いてから水量を上げ、河原に水が広がって小さい岩が流れ出すところを撮る
  'river-boulder': {
    warmup: 6000,
    poster: 'late',
    act: async (page) => {
      await page
        .locator('.river-boulder input[type=range]')
        .evaluate((slider) => {
          slider.value = '1'
          slider.dispatchEvent(new Event('input', { bubbles: true }))
          slider.dispatchEvent(new Event('change', { bubbles: true }))
        })
      await wait(page, LENGTH)
    },
  },
  'processing-js-circle-at-the-mouse-position': { poster: 'late' },
  // 標準の click は殻の真ん中を押すだけで縁に当たらない。触らずに、殻が伸びて縁に模様が足されるのを撮る
  'nature-shell': {
    poster: 'late',
    act: async (page) => {
      await wait(page, LENGTH)
    },
  },
  'processing-js-random-walk': { poster: 'late' },
  // 標準の drag はゆっくりで風が弱い。左右に速くなぞって風を送り、葉が裏返って揺れているところをポスターにする
  'nature-aspen': {
    poster: 1.0,
    act: async (page) => {
      for (const [from, to] of [
        [60, 760],
        [760, 60],
      ]) {
        await page.mouse.move(from, 250)
        await page.mouse.down()
        await page.mouse.move(to, 240, { steps: 10 })
        await page.mouse.up()
        await wait(page, 500)
      }
      await wait(page, LENGTH - 1200)
    },
  },
  // スクロールで箱の色が緑から青へ変わる。始めのコマは緑のままなので、少し進んで色が変わりかけたところにする
  'scroll-reveal-color': { poster: 0.8 },
  // 標準の drag は真ん中を押して枝に当たらない。枝の先近くをつかんで下へ引いて離し、雪が放られて落ちるところをポスターにする
  'nature-snow-bough': {
    warmup: 2500,
    poster: 1.0,
    act: async (page) => {
      await page.mouse.move(625, 281)
      await page.mouse.down()
      await page.mouse.move(625, 380, { steps: 12 })
      await page.mouse.up()
      await wait(page, LENGTH - 400)
    },
  },
  // 早送りと巻き戻しは、勢いよく長く動かしたときだけ出る。ふつうの往復では出ないので、下へ送ってから一気に戻し、巻き戻しのところをポスターにする
  'vhs-rewind': {
    poster: 2.7,
    act: async (page) => {
      await page.mouse.move(VIEW.width / 2, VIEW.height / 2)
      for (let i = 0; i < 20; i++) {
        await page.mouse.wheel(0, 60)
        await wait(page, 80)
      }
      await wait(page, 200)
      for (let i = 0; i < 10; i++) {
        await page.mouse.wheel(0, -150)
        await wait(page, 40)
      }
      await wait(page, 1400)
    },
  },
  // 乗客の読み込みに十数秒かかる。読み込み表示が消えてから、前へ歩きながら少し見回すところを撮る
  'mitaka-station': {
    ready: (page) =>
      page.waitForFunction(
        () => !document.querySelector('.mitaka .loading'),
        null,
        {
          timeout: 120000,
        },
      ),
    warmup: 1500,
    poster: 'late',
    act: async (page) => {
      const { width: w, height: h } = VIEW
      await page.keyboard.down('KeyW')
      await page.mouse.move(w * 0.5, h * 0.5)
      await page.mouse.down()
      await glide(
        page,
        [
          [w * 0.5, h * 0.5],
          [w * 0.58, h * 0.5],
        ],
        LENGTH,
      )
      await page.mouse.up()
      await page.keyboard.up('KeyW')
    },
  },
  // 始めの場所は毎回変わる。壁の鉱石が見える所から長押しで掘り続け、岩が割れて転がるところをポスターにする
  'branch-mining': {
    storage: {
      'labobal:branch-mining:2':
        '{"v":2,"seed":17,"main":{"len":14,"hit":0},"branches":[],"last":-1,"found":{}}',
    },
    warmup: 2000,
    poster: 2.4,
    act: async (page) => {
      await page.mouse.move(VIEW.width / 2, VIEW.height / 2)
      await page.mouse.down()
      await wait(page, LENGTH)
      await page.mouse.up()
    },
  },
  // HTML-in-Canvas（Chrome 157〜）のデモ。Playwright の Chromium にはまだないので、手元の Google Chrome で撮る（chrome: true）
  'html-cloth': { chrome: true },
  // 開くときの再生が終わってから撮る
  'html-emaki': { chrome: true, warmup: 4200 },
  'html-mizu-mikuji': { chrome: true, warmup: 1800 },
  // 短冊に書いて、キーボードでくべる。燃えているところをポスターにする
  'html-takiage': {
    chrome: true,
    poster: 2.6,
    act: async (page) => {
      await page.evaluate(() =>
        [...document.querySelectorAll('canvas textarea')]
          .find((t) => !t.readOnly)
          ?.focus(),
      )
      await page.keyboard.type('夜ふかしの癖', { delay: 70 })
      await page.keyboard.press('Control+Enter')
      await wait(page, LENGTH - 500)
    },
  },
  // 宛名ラベルとこわれものを角からめくって離す。ラベルが大きくめくれたところをポスターにする
  'html-sticker': {
    chrome: true,
    poster: 1.1,
    act: async (page) => {
      const peel = async (path, duration) => {
        await page.mouse.move(...path[0])
        await page.mouse.down()
        await glide(page, path, duration)
        await wait(page, 300)
        await page.mouse.up()
      }
      await peel(
        [
          [225, 345],
          [320, 295],
          [400, 245],
        ],
        900,
      )
      await wait(page, 700)
      await peel(
        [
          [492, 158],
          [560, 200],
          [615, 235],
        ],
        800,
      )
      await wait(page, LENGTH - 3000)
    },
  },
}

const demos = readdirSync('src/demos')
  .filter((slug) => existsSync(`src/demos/${slug}/meta.ts`))
  .map((slug) => {
    const source = readFileSync(`src/demos/${slug}/meta.ts`, 'utf8')
    return {
      slug,
      interaction: source.match(/interaction:\s*'([^']+)'/)?.[1] ?? 'none',
    }
  })
const webpOnly = process.argv.includes('--webp-only')
const only = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const targets = only.length ? demos.filter((d) => only.includes(d.slug)) : demos

const wait = (page, ms) => page.waitForTimeout(ms)

/** points の上を、duration ミリ秒かけてなめらかにたどる。録画に映るよう 1 フレームずつ動かす */
const glide = async (page, points, duration) => {
  const steps = Math.round(duration / 16)
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (points.length - 1)
    const k = Math.min(Math.floor(t), points.length - 2)
    const f = t - k
    const [x0, y0] = points[k]
    const [x1, y1] = points[k + 1]
    await page.mouse.move(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f)
    await wait(page, 16)
  }
}

const act = async (page, interaction) => {
  const { width: w, height: h } = VIEW
  switch (interaction) {
    case 'hover':
      await glide(
        page,
        [
          [w * 0.2, h * 0.3],
          [w * 0.75, h * 0.25],
          [w * 0.7, h * 0.75],
          [w * 0.3, h * 0.7],
          [w * 0.5, h * 0.45],
        ],
        LENGTH,
      )
      break
    case 'drag':
      await page.mouse.move(w * 0.5, h * 0.5)
      await page.mouse.down()
      await glide(
        page,
        [
          [w * 0.5, h * 0.5],
          [w * 0.75, h * 0.35],
          [w * 0.3, h * 0.65],
        ],
        1600,
      )
      await page.mouse.up()
      await wait(page, LENGTH - 1600)
      break
    case 'scroll':
      await page.mouse.move(w * 0.5, h * 0.5)
      // 要素どうしの間が広いデモが多く、進み続けると空の画面ばかり映る。半分進んだら戻して、出入りを見せる
      for (let i = 0; i < 36; i++) {
        await page.mouse.wheel(0, i < 18 ? 30 : -30)
        await wait(page, LENGTH / 36)
      }
      break
    case 'click':
      await page.mouse.click(w * 0.5, h * 0.5)
      await wait(page, LENGTH / 2)
      await page.mouse.click(w * 0.5, h * 0.5)
      await wait(page, LENGTH / 2)
      break
    default:
      await wait(page, LENGTH)
  }
}

const ffmpeg = (...args) =>
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args])
// トップ用。ffmpeg の webp は入っていないことが多いので cwebp で作る。
// 画質 70 は 80 と見比べて差が分からず、ピックアップの帯の 8 枚で 2 割ほど軽くなった値
const webp = (input, slug) =>
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '70',
    input,
    '-o',
    join(OUT, `${slug}.webp`),
  ])

if (webpOnly) {
  for (const demo of targets) webp(join(OUT, `${demo.slug}.jpg`), demo.slug)
  process.exit(0)
}

mkdirSync(OUT, { recursive: true })
mkdirSync(TMP, { recursive: true })
const args = ['--enable-gpu', '--use-angle=metal']
const browser = await chromium.launch({ args })
let chrome

for (const demo of targets) {
  const dir = join(TMP, demo.slug)
  rmSync(dir, { recursive: true, force: true })
  const tune = TUNE[demo.slug] ?? {}
  if (tune.chrome)
    chrome ??= await chromium.launch({
      channel: 'chrome',
      headless: false,
      args,
    })
  const context = await (tune.chrome ? chrome : browser).newContext({
    viewport: VIEW,
    recordVideo: { dir, size: VIEW },
  })
  const started = Date.now()
  // 記録の続きから始まるデモに、決まった記録を持たせる
  if (tune.storage)
    await context.addInitScript((storage) => {
      for (const [key, value] of Object.entries(storage))
        localStorage.setItem(key, value)
    }, tune.storage)
  const page = await context.newPage()
  await page.goto(`${BASE}/${demo.slug}/`)
  // info のボタンとパネル、組の切り替えのボタン、lil-gui のパネルは一覧のサムネイルには要らない
  await page.addStyleTag({
    content:
      '.links, .info, .variant-toggle, .lil-gui, [data-capture-hide] { display: none !important }',
  })
  if (typeof tune.ready === 'function') await tune.ready(page)
  else if (tune.ready) await page.locator(tune.ready).waitFor()
  await wait(page, tune.warmup ?? WARMUP)
  if (tune.prepare) await tune.prepare(page)
  const offset = (Date.now() - started) / 1000
  await (tune.act ? tune.act(page) : act(page, demo.interaction))
  await context.close()
  const raw = join(
    dir,
    readdirSync(dir).find((f) => f.endsWith('.webm')),
  )

  ffmpeg(
    '-ss',
    String(offset),
    '-t',
    String(LENGTH / 1000),
    '-i',
    raw,
    '-vf',
    'scale=480:300,fps=30',
    '-an',
    '-c:v',
    'libvpx-vp9',
    '-b:v',
    '0',
    '-crf',
    '42',
    '-row-mt',
    '1',
    join(OUT, `${demo.slug}.webm`),
  )
  // ポスターは劣化のない png に 1 コマ抜いてから、jpg と webp にする
  const frame = join(dir, 'poster.png')
  let at = offset + 0.2
  if (tune.poster === 'late') at = offset + LENGTH / 1000 - 0.4
  if (typeof tune.poster === 'number') at = offset + tune.poster
  if (tune.poster === 'brightest') {
    // 0.1 秒ごとに明るさの平均（YAVG）を出し、いちばん明るいコマの時刻を取る
    const stats = join(dir, 'stats.txt')
    ffmpeg(
      '-ss',
      String(offset),
      '-t',
      String(LENGTH / 1000),
      '-i',
      raw,
      '-vf',
      `fps=10,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=${stats}`,
      '-f',
      'null',
      '-',
    )
    const text = readFileSync(stats, 'utf8')
    const times = [...text.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1])
    const values = [...text.matchAll(/YAVG=([\d.]+)/g)].map((m) => +m[1])
    at = offset + times[values.indexOf(Math.max(...values))]
  }
  ffmpeg(
    '-ss',
    String(at),
    '-i',
    raw,
    '-frames:v',
    '1',
    '-vf',
    'scale=480:300',
    frame,
  )
  ffmpeg(
    '-i',
    frame,
    '-q:v',
    String(tune.jpegQuality ?? 4),
    join(OUT, `${demo.slug}.jpg`),
  )
  webp(frame, demo.slug)
  console.log(`${demo.slug} (${demo.interaction})`)
}

await browser.close()
await chrome?.close()
