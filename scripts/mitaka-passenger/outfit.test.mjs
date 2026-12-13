import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import {
  assemble,
  catalog,
  distribution,
  planOutfits,
  signature,
  slots,
} from '../../src/demos/mitaka-station/people/outfit.ts'
import { bodyShape } from '../../src/demos/mitaka-station/people/shape.ts'

const directory = new URL(
  '../../src/demos/mitaka-station/assets/passengers/',
  import.meta.url,
)
const entries = JSON.parse(
  readFileSync(new URL('index.json', directory), 'utf8'),
)
const parts = catalog(entries)
test('部品の仕様と一覧が一致し、体型の変位が有限値になる', () => {
  for (const part of entries) {
    assert.deepEqual(
      JSON.parse(readFileSync(new URL(`${part.id}.json`, directory), 'utf8')),
      part,
    )
    if (!part.file) {
      assert.equal(part.id, 'bag/none')
      continue
    }
    const data = readFileSync(new URL(part.file, directory))
    if (part.grid) {
      assert.equal(
        data.length,
        part.grid.count.reduce((a, b) => a * b, 12),
      )
      const grid = new Float32Array(
        data.buffer,
        data.byteOffset,
        data.byteLength / 4,
      )
      assert.ok(grid.every(Number.isFinite))
    } else {
      assert.equal(data.toString('ascii', 0, 4), 'glTF')
      assert.equal(data.readUInt32LE(8), data.length)
      const doc = JSON.parse(
        data.toString('utf8', 20, 20 + data.readUInt32LE(12)),
      )
      assert.equal(doc.skins.length, 1)
      assert.equal(doc.skins[0].joints.length, 56)
      assert.equal(doc.animations, undefined)
      for (const n of doc.nodes.filter((n) => n.mesh !== undefined)) {
        assert.equal(n.skin, 0)
        assert.ok(n.name.startsWith(`${part.id.replace('/', '__')}__`))
      }
    }
  }
})

test('100人ごとの割合、半袖と髪型、2回目の配役を確認する', () => {
  for (let block = 0; block < 3; block++) {
    const people = planOutfits(parts, block)
    assert.deepEqual(people, planOutfits(parts, block))
    assert.equal(people.length, 100)
    for (const [category, count] of Object.entries(distribution)) {
      assert.equal(
        people.filter((p) => p.top.category === category).length,
        count,
      )
    }
    assert.equal(people.filter((p) => p.top.id === 'top/tee').length, 4)
    people.forEach((p, i) => {
      assert.equal(p.face.sex, p.shape.sex)
      assert.equal(p.face.age, p.shape.age)
      assert.equal(
        p.face.sex === 'f',
        ['hair/bob', 'hair/ponytail'].includes(p.hair.id),
      )
      if (p.shape.sex === 'm')
        assert.ok(!p.bottom.id.startsWith('bottom/skirt'))
      if (i) assert.notEqual(signature(people[i - 1]), signature(p))
      for (const slot of slots) assert.ok(p[slot].id.startsWith(`${slot}/`))
    })
  }
})

test('専用の髪を優先し、両側の禁止指定を守る', () => {
  const fit = {
    slot: 'hair',
    id: 'hair/bob',
    fitFace: 'face/oval',
    file: 'hair/bob@oval.glb',
  }
  const chosen = assemble([...parts, fit], 4, {
    face: 'face/oval',
    hair: 'hair/bob',
  })
  assert.equal(chosen.hair.file, fit.file)
  assert.throws(() =>
    assemble(parts, 0, { face: 'face/oval', hair: 'hair/fade' }),
  )
  assert.throws(() =>
    assemble(
      [
        ...parts,
        {
          slot: 'top',
          id: 'top/conflict',
          category: 'light',
          exclude: ['bag/none'],
        },
      ],
      0,
      { top: 'top/conflict', bag: 'bag/none' },
    ),
  )
  assert.throws(() => planOutfits(catalog([])), /Missing categories/)
})

test('変形は同じ形状で共有し、元の形状と他の体型に影響させない', () => {
  const g = new T.BoxGeometry(0.15, 0.12, 0.12)
  g.translate(0, 1.01, 0)
  const positions = g.getAttribute('position').array.slice()
  const shape = parts.find((p) => p.id === 'shape/m-large')
  const data = readFileSync(new URL(shape.file, directory))
  const field = bodyShape(
    shape.grid,
    new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4),
  )
  const result = field.apply(g)
  assert.equal(field.apply(g), result)
  assert.notEqual(g, result)
  assert.deepEqual(g.getAttribute('position').array, positions)
  const normal = result.getAttribute('normal')
  for (let i = 0; i < normal.count; i++) {
    assert.ok(
      Math.abs(new T.Vector3().fromBufferAttribute(normal, i).length() - 1) <
        1e-5,
    )
  }
  field.dispose()
  g.dispose()
})
