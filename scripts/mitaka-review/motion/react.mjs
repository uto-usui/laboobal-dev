import { chromium } from '@playwright/test'
// 反応時間。使い方: react.mjs 操作,… 速さ 本数 [最後のキーの向き 1|-1]。中央値/最悪（ms）
const [, , names, v, n = '16', turn = '1'] = process.argv,
  b = await chromium.launch({ channel: 'chrome' }),
  jobs = names.split(',').flatMap((t) => ['old', 'new'].map((m) => ({ t, m })))
const open = async () => {
  const p = await b.newPage()
  p.on('pageerror', (e) => console.log('エラー', e.message))
  await p.route('**/real.html', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><body><script type="module" src="/scripts/mitaka-review/motion/real.ts"></script>',
    }),
  )
  await p.goto('http://localhost:4321/real.html')
  await p.waitForFunction('window.ok', null, { timeout: 30000 })
  return p
}
const res = await Promise.all(
  jobs.map(async (j) => {
    const p = await open()
    const r = await p.evaluate(
      async ([t, v, m, n, s]) => {
        const o = []
        for (let i = 0; i < n; i++)
          o.push(await window.react(t, v, m, i * 0.07, s))
        return o
      },
      [j.t, +v, j.m, +n, +turn],
    )
    return { ...j, r }
  }),
)
await b.close()
const q = (a) => {
  const s = [...a].sort((x, y) => x - y)
  return `${s[s.length >> 1].toFixed(0)}/${s.at(-1).toFixed(0)}`
}
for (const { t, m, r } of res)
  console.log(
    t.padEnd(8),
    v,
    m,
    `位置 ${q(r.map((x) => x.pos))} 体1cm ${q(r.map((x) => x.one))} 3cm ${q(r.map((x) => x.three))} 位置10cm ${q(r.map((x) => x.ten))}`,
  )
