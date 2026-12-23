// 独立したブラウザで、出発点は実ページ、残りは同じ駅を指定座標から撮る。
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const [phase, review, station] = process.argv.slice(2)
assert(
  ['baseline', 'after'].includes(phase) && review && station,
  'phase review-url station-url',
)
const folder = resolve('.work/atrium', phase)
mkdirSync(folder, { recursive: true })
const flags = ['--session', `mitaka-atrium-${phase}`, '--webgpu']
const run = (...args) =>
  execFileSync('agent-browser', [...flags, ...args], {
    encoding: 'utf8',
    maxBuffer: 2000000,
  }).trim()
const save = (name, value) => writeFileSync(resolve(folder, name), `${value}\n`)
const snap = (key) => run('screenshot', resolve(folder, `${key}.png`))
const evaluate = (code) => run('eval', code)
const check = (label) => {
  const issues = run('errors')
  const messages = run('console')
  save(`${label}.log`, [issues, messages].join('\n'))
  assert(!issues && !/\[error\]/i.test(messages), `See ${label}.log`)
}
try {
  run('open', 'about:blank')
  run('set', 'viewport', '1920', '1080', '1')
  run('set', 'media', 'reduced-motion')
  run('open', station)
  run(
    'wait',
    '--fn',
    `!document.querySelector('.mitaka .loading') && document.querySelector('canvas.view')?.width===1920`,
  )
  run('wait', '--load', 'networkidle')
  run('wait', '--fn', 'document.fonts.status==="loaded"')
  snap('start')
  const canvas = evaluate(`(() => {
    let c=document.querySelector("canvas.view")
    const gl=c.getContext("webgl2")
    return {width:c.width,height:c.height,lost:gl.isContextLost(),fallback:!!document.querySelector(".demo-fallback:not([hidden])")}
 })()`)
  save('canvas.json', canvas)
  assert.deepEqual(JSON.parse(canvas), {
    width: 1920,
    height: 1080,
    lost: false,
    fallback: false,
  })
  save(
    'resources.json',
    evaluate(
      `performance.getEntries().filter(e=>["navigation","resource"].includes(e.entryType)&&e.name.startsWith("http")).map(e=>[e.name.split("/").pop(),e.encodedBodySize])`,
    ),
  )
  check('station')
  run('open', review)
  run('wait', '--fn', 'window.loaded===true')
  for (const key of ['03', '06', '07', 'start']) {
    save(`${key}.json`, evaluate(`window.shoot('${key}')`))
    if (key !== 'start') snap(key)
  }
  save('geometry.json', evaluate('window.measureGeometry()'))
  if (phase === 'after') {
    save('gpu.json', evaluate('window.materialReport()'))
    save(
      'light.json',
      evaluate(`(async()=>{
     const {checkBounce}=await import('/scripts/mitaka-atrium/bounce-test.js')
     return checkBounce(window.context,window.stationView.upper,window.shoot)
   })()`),
    )
  }
  check('review')
  console.log(phase, canvas)
} finally {
  run('close')
}
