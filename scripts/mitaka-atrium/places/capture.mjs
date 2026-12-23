// 既存のブラウザと共有しない。実ページの転送量と、駅の部材だけを撮った画像を分ける。
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const survey = process.argv.includes('--survey')
const [
  site,
  phase,
  vite = 'http://127.0.0.1:5401',
  station = 'http://localhost:5402/mitaka-station/',
] = process.argv.slice(2).filter((s) => s !== '--survey')
assert(
  /^[a-z-]+$/.test(site) && ['before', 'after'].includes(phase),
  'site before|after [vite station]',
)
const folder = resolve('.work', site, survey ? 'review/survey' : '', phase)
mkdirSync(folder, { recursive: true })
const read = (name) =>
  JSON.parse(readFileSync(`scripts/mitaka-${site}/${name}.json`))
const { light, labels, times = {} } = read(survey ? 'survey' : 'report')
const keys = Object.keys(labels)
const flags = ['--session', `mitaka-${site}-${phase}`, '--webgpu']
const run = (...args) =>
  execFileSync('agent-browser', [...flags, ...args], {
    encoding: 'utf8',
    maxBuffer: 8000000,
  }).trim()
const save = (file, text) => writeFileSync(resolve(folder, file), `${text}\n`)
const measure = (file, code) => {
  const text = run('eval', code)
  const data = JSON.parse(text)
  save(`${file}.json`, text)
  return data
}
const snap = (key) => run('screenshot', resolve(folder, `${key}.png`))
try {
  run('open', 'about:blank')
  run('set', 'viewport', '1920', '1080', '1')
  run('set', 'media', 'reduced-motion')
  run('open', `${vite}/scripts/mitaka-atrium/places/index.html?site=${site}`)
  run('wait', '--fn', 'window.completed===true')
  for (const key of keys) {
    const clock = times[key] ?? 0
    measure(key, `review.shoot(${JSON.stringify(key)},${clock})`)
    snap(key)
  }
  // 構図ごとに列車の有無を変えても、駅全体の枚数は同じ時刻で数える。
  if (survey) run('eval', `review.shoot(${JSON.stringify(keys[0])},0)`)
  const stats = measure('geometry', 'review.stats()')
  if (phase === 'after') {
    assert(stats.part)
    measure('gpu', 'review.maps()')
    assert(keys.includes(light))
    measure(
      'light',
      `(async()=>{const {bounced}=await import('/scripts/mitaka-atrium/places/check.js');return bounced(review,${JSON.stringify(light)})})()`,
    )
  }
  run('open', station)
  run(
    'wait',
    '--fn',
    '!document.querySelector(".mitaka .loading") && document.querySelector("canvas.view")?.width===1920',
  )
  run('wait', '--load', 'networkidle')
  run('wait', '--fn', 'document.fonts.status==="loaded"')
  snap('page')
  measure(
    'resources',
    'performance.getEntries().filter(e=>["navigation","resource"].includes(e.entryType)&&e.name.startsWith("http")).map(e=>[e.name.split("/").pop(),e.encodedBodySize])',
  )
  const canvas = measure(
    'canvas',
    `(()=>{const v=document.querySelector('canvas.view'),gl=v.getContext('webgl2');return [v.width,v.height,gl.getError(),gl.isContextLost(),!!document.querySelector('.demo-fallback:not([hidden])')]})()`,
  )
  const errors = run('errors')
  const messages = run('console')
  save('console.log', messages)
  save('errors.log', errors)
  assert.deepEqual(canvas, [1920, 1080, 0, false, false])
  assert(!errors && !/\[error\]/i.test(messages))
  console.log({
    site,
    phase,
    canvas,
    triangles: stats.triangles,
    calls: stats.calls,
  })
} finally {
  run('close')
}
