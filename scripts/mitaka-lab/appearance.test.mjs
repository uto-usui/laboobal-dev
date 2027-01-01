import { test } from 'node:test'
import assert from 'node:assert/strict'
import { combineAppearance } from './appearance.ts'
import { current, pairHair } from './features.ts'

test('服、髪、肌の順に準備と更新、補間、頂点処理を呼ぶ', () => {
  const calls = []
  const layers = ['cloth', 'hair', 'skin'].map((name) => {
    const push = (stage, ...args) => calls.push([stage, name, ...args])
    return {
      prepare: (root) => push('prepare', root),
      cloth: (frame, rig) => push('cloth', frame, rig),
      hair: (frame, rig) => push('hair', frame, rig),
      view: (t, rig) => push('view', t, rig),
      vertex: (mesh) =>
        mesh && { key: name, apply: (program) => push('apply', program) },
    }
  })
  const result = combineAppearance(...layers)
  const rig = { flipped: true }
  result.prepare('root')
  result.cloth('frame', rig)
  result.hair('frame', rig)
  result.view(0.5, rig)
  const patch = result.vertex(true)
  assert.equal(result.vertex(false), undefined)
  assert.deepEqual(JSON.parse(patch.key), ['cloth', 'hair', 'skin'])
  patch.apply('program')
  assert.deepEqual(
    calls,
    [
      ['prepare', 'root'],
      ['cloth', 'frame', rig],
      ['hair', 'frame', rig],
      ['view', 0.5, rig],
      ['apply', 'program'],
    ].flatMap(([stage, ...args]) =>
      ['cloth', 'hair', 'skin'].map((name) => [stage, name, ...args]),
    ),
  )
})
test('モジュールがなくても動き、同じ名前のキーを使っても別の材質として扱う', () => {
  assert.deepEqual(combineAppearance(undefined, undefined, undefined), {})
  const layer = { vertex: () => ({ key: 'x', apply() {} }) }
  assert.notEqual(
    combineAppearance(layer, undefined).vertex({}).key,
    combineAppearance(undefined, layer).vertex({}).key,
  )
})
test('服を現行に戻すと髪も戻り、髪だけを試す指定は残る', () => {
  const params = new URLSearchParams('cloth=old')
  pairHair(params)
  assert.equal(params.get('hair'), 'old')
  params.set('hair', 'new')
  params.set('skin', 'new')
  pairHair(params)
  assert.equal(params.get('hair'), 'new')
  current(params)
  for (const key of ['light', 'motion', 'cloth', 'hair', 'skin'])
    assert.equal(params.get(key), 'old')
})
