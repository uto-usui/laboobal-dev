import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
// 使い方: real.mjs 出力 操作 速さ old|new [1 行の秒数] [秒] [ずらす番号]
const [, , out, t, v, m, per = '0.5', sec, late = '0', shift = '0'] =
    process.argv,
  b = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] }),
  p = await b.newPage()
p.on('pageerror', (e) => console.log('エラー', e.message))
await p.route('**/real.html', (r) =>
  r.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><body><script type="module" src="/scripts/mitaka-review/motion/real.ts"></script>',
  }),
)
await p.goto('http://localhost:4321/real.html')
await p.waitForFunction('window.ok', null, { timeout: 30000 })
const r = await p.evaluate(
  ([t, v, m, l, s, sh]) => window.real(t, v, m, l, s, sh),
  [t, +v, m, +late / 30, sec ? +sec : undefined, +shift],
)
await b.close()
writeFileSync(`.work/${out}.json`, JSON.stringify(r))
const k = Math.round(+per * 60),
  mm = (a) =>
    `${Math.min(...a)
      .toFixed(0)
      .padStart(4)}〜${Math.max(...a)
      .toFixed(0)
      .padStart(3)}`
for (let i = 0; i < r.rows.length; i += k) {
  const w = r.rows.slice(i, i + k),
    g = (f) => mm(w.map(f))
  console.log(
    (i / 60).toFixed(2).padStart(5),
    `上${g((x) => x.up)} 傾${g((x) => x.tilt)} 横${g((x) => x.side)} | 足 横${g((x) => Math.abs(x.wide))} 前後${g((x) => x.fore)} | 手高 ${g((x) => x.hand[0])} ${g((x) => x.hand[1])} 腰${(Math.min(...w.map((x) => x.hip))).toFixed(2)} 膝${g((x) => x.knee[0])}${g((x) => x.knee[1])} ${[...new Set(w.map((x) => x.clip))].join(' ')}`,
  )
}
console.log(`足 平均${r.mean?.toFixed(1)} 最大${r.max?.toFixed(1)}`)
