import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
// 階段の足のずれを、歩き始めの位置を 2 歩分の中でずらして測る。使い方: stairs.mjs 出力 操作,… 速さ,… old,new 本数
const [, , out, names, speeds, modes, n = '16'] = process.argv,
  b = await chromium.launch({ channel: 'chrome' }),
  jobs = names
    .split(',')
    .flatMap((t) =>
      speeds
        .split(',')
        .flatMap((v) => modes.split(',').map((m) => ({ t, v: +v, m }))),
    ),
  res = []
await Promise.all(
  [1, 2, 3, 4, 5, 6].map(async () => {
    const p = await b.newPage()
    p.on('pageerror', (e) => console.log('エラー', e.message))
    await p.route('**/cross.html', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><body><script type="module" src="/scripts/mitaka-review/motion/cross.ts"></script>',
      }),
    )
    await p.goto('http://localhost:4321/cross.html')
    await p.waitForFunction('window.ready', null, { timeout: 30000 })
    while (jobs.length) {
      const j = jobs.shift()
      j.r = await p.evaluate(
        async ([t, v, m, n]) => {
          const o = []
          for (let i = 0; i < n; i++) {
            window.shift =
              ((i * 1.44) / n) * -1 +
              (t === 'down' ? 0 : t === 'up' ? 0.24 : 0.6)
            o.push(await window.cross(t, v, m))
          }
          window.shift = 0
          return o
        },
        [j.t, j.v, j.m, +n],
      )
      res.push(j)
    }
  }),
)
await b.close()
writeFileSync(`.work/${out}.json`, JSON.stringify(res))
const q = (a) => {
  const s = [...a].sort((x, y) => x - y)
  return `${s[s.length >> 1].toFixed(0).padStart(4)} /${s.at(-1).toFixed(0).padStart(4)}`
}
for (const j of res.sort((a, b) =>
  a.t + a.v + a.m < b.t + b.v + b.m ? -1 : 1,
))
  console.log(
    j.t.padEnd(5),
    j.v,
    j.m,
    `足の最大 中央/最悪 ${q(j.r.map((x) => x.max))}mm 平均 ${(j.r.reduce((s, x) => s + x.mean, 0) / n).toFixed(1)} 速度変化 ${q(j.r.map((x) => x.kick.v))} 回転 ${q(j.r.map((x) => x.spin.v))} 床5mm内 ${q(j.r.map((x) => x.near5.sum))} 浮き ${Math.max(...j.r.map((x) => x.air)).toFixed(2)} 腰 ${Math.min(...j.r.map((x) => x.lowest)).toFixed(2)} | ${j.r.map((x) => x.max.toFixed(0)).join(' ')}`,
  )
