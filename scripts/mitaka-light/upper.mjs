// ホームを歩くカメラから 1 点も写らない、上の階の部品の一覧を作る。使い方は README.md にある。
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const { PORT = 4321, SECONDS = 60 } = process.env
const state = '.work/upper/seen.json'
const output = 'src/demos/mitaka-station/next/upper.json'
mkdirSync('.work/upper', { recursive: true })
const saved = existsSync(state)
  ? JSON.parse(readFileSync(state, 'utf8'))
  : { next: 1, seen: [] }

async function survey({ next, seen, seconds }) {
  const base = '/src/demos/mitaka-station'
  const { renderer, scene, T, step } = window.lab
  const { transient } = await import(`${base}/reflection.ts`)
  const { follow } = await import(`${base}/camera.ts`)
  const layout = await import(`${base}/layout.ts`)
  const { blocks, inside, ramps, rampSpan, along, islands, radius } = layout
  const gl = renderer.getContext()
  step(2, { x: 0, z: 0 })
  scene.updateMatrixWorld()

  // 窓やロッカーは、まとまりごと見えてくる。1 つでも写ったら、まとまりごと残す。
  const unit = (path) =>
    `${path[0]}/${path.at(-1).split('-')[0].replace(/\d+$/, '')}`
  const known = new Set(seen)
  const parts = new Map()
  const leaves = new Map()
  const walls = new T.Scene()
  const asked = new T.Scene()
  walls.matrixWorldAutoUpdate = asked.matrixWorldAutoUpdate = false
  const open = []
  const twin = (node, material) => {
    const { geometry, count } = node
    const mesh = node.isInstancedMesh
      ? new T.InstancedMesh(geometry, material, count)
      : new T.Mesh(geometry, material)
    if (node.isInstancedMesh) mesh.instanceMatrix = node.instanceMatrix
    mesh.matrixWorld = node.matrixWorld
    mesh.matrixWorldAutoUpdate = false
    mesh.frustumCulled = false
    return mesh
  }
  // 描いたことのない材質は、画素を捨てるか分からないので、奥を隠さない扱いにする。
  renderer.compile(scene, window.lab.camera)
  const solid = (material) => {
    const { currentProgram } = renderer.properties.get(material)
    if (!currentProgram || material.transparent || !material.depthWrite)
      return false
    if (material.alphaTest > 0 || material.alphaMap || material.alphaHash)
      return false
    if (material.alphaToCoverage || !material.depthTest) return false
    if (material.clippingPlanes?.length || renderer.clippingPlanes.length)
      return false
    return gl
      .getAttachedShaders(currentProgram.program)
      .flatMap((shader) => gl.getShaderSource(shader).split('\n'))
      .every(
        (line) =>
          !/\bdiscard\b/.test(line) || /alphaTest|alphaHash|clip/i.test(line),
      )
  }
  const shown = (node) => {
    for (let at = node; at; at = at.parent) if (!at.visible) return false
    return true
  }
  const names = new Map()
  const visit = (node, path, moving) => {
    moving ||= transient.has(node)
    const leaf = `${path[0]}/${path.at(-1)}`
    names.set(leaf, (names.get(leaf) ?? 0) + 1)
    if (node.isMesh || node.isPoints || node.isSprite) {
      const name = unit(path)
      const material = [node.material].flat()[0]
      const steady =
        node.isMesh &&
        !Array.isArray(node.material) &&
        !node.isSkinnedMesh &&
        !moving &&
        node.renderOrder !== 10 &&
        shown(node) &&
        material.visible
      const { side } = material
      if (steady && solid(material))
        walls.add(
          twin(node, new T.MeshBasicMaterial({ side, colorWrite: false })),
        )
      const box = new T.Box3().setFromObject(node)
      // カフェは、ホームの端や線路の側から窓の奥が見えるので、すべて残す。
      if (!steady || path.includes('') || path[0] === 'cafe' || box.min.y < 5.9)
        known.add(name)
      else {
        leaves.set(name, [...(leaves.get(name) ?? []), path.at(-1)])
        // 同じ面に貼った部品どうしが隠し合わないように、少し手前で調べる。
        const offset = material.polygonOffset
        const probe = twin(
          node,
          new T.MeshBasicMaterial({
            side,
            colorWrite: false,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: offset ? material.polygonOffsetFactor : 0,
            polygonOffsetUnits: (offset ? material.polygonOffsetUnits : 0) - 4,
          }),
        )
        probe.onBeforeRender = () => {
          const query = gl.createQuery()
          gl.beginQuery(gl.ANY_SAMPLES_PASSED, query)
          open.push([name, query])
        }
        probe.onAfterRender = () => gl.endQuery(gl.ANY_SAMPLES_PASSED)
        parts.set(name, [...(parts.get(name) ?? []), probe])
      }
    }
    for (const child of node.children)
      visit(child, [...path, child.name], moving)
  }
  for (const child of scene.children) visit(child, [child.name])
  for (const [name, probes] of parts) if (!known.has(name)) asked.add(...probes)

  const target = new T.WebGLRenderTarget(2048, 2048, { samples: 4 })
  const eye = new T.PerspectiveCamera(90, 1, 0.05, 400)
  const lens = new T.PerspectiveCamera(55, 16 / 9, 0.1, 400)
  const ways = [
    [0, 1, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
  ].map((v) => new T.Vector3(...v))
  // 番号と用途ごとに独立した値にする。連動すると、いつまでも調べない場所ができる。
  const random = (n, use) => {
    let h = Math.imul(n, 0x9e3779b1) ^ Math.imul(use + 1, 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35)
    h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f)
    return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
  }
  const walkable = (x, z, island) =>
    Math.abs(x) <= layout.halfLength(island) - radius &&
    !blocks.some(
      (b) => b.bottom <= 0 && b.bottom + b.h > 0 && inside(b, x, z, radius),
    ) &&
    !ramps.some((r) => {
      const at = along(r, x)
      return (
        at > 0 && at < rampSpan(r) && Math.abs(z - r.z) < r.width / 2 + radius
      )
    })
  const place = (n) => {
    const pick = (use) => random(n, use)
    // ホームの端に寄って歩く所を厚めに見る。
    const side = Math.max(-1, Math.min(1, (pick(2) * 2 - 1) * 1.25))
    let island = islands[Math.floor(pick(0) * islands.length)]
    let z = island + side * (layout.halfWidth - radius)
    const u = pick(1) * 2 - 1
    const far = Math.abs(u) - 0.8
    // 上の階の下と、その近くを細かく見る。
    let x = far < 0 ? u * 75 : Math.sign(u) * (60 + far * 325)
    if (pick(3) < 0.2) {
      // 階段とエスカレーターの下。
      const r = ramps[Math.floor(pick(4) * ramps.length)]
      x = r.top + r.sign * (rampSpan(r) + pick(1) * 3)
      z = r.z + (side * r.width) / 2
      island = r.z
    }
    if (!walkable(x, z, island)) return false
    // 縦長の画面と、カメラが主人公に寄っている途中も含める。
    lens.aspect = pick(5) < 0.25 ? 0.45 + pick(6) * 0.7 : 16 / 9
    const yaw = pick(7) * Math.PI * 2
    follow(lens)({ x, y: 0, z }, yaw, -0.45 + pick(8) * 1.37, 10, false)
    eye.position.set(x, 1.24, z)
    eye.position.lerp(lens.position, pick(9) < 0.6 ? 1 : pick(10))
    return true
  }

  const fresh = []
  const settle = async (queries) => {
    const last = queries.at(-1)?.[1]
    const limit = performance.now() + 20_000
    while (last && !gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE)) {
      if (gl.isContextLost() || performance.now() > limit)
        throw Error('GPU の応答が途切れた')
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    for (const [name, query] of queries) {
      if (gl.getQueryParameter(query, gl.QUERY_RESULT) && !known.has(name)) {
        known.add(name)
        fresh.push([name, eye.position.toArray().map((v) => +v.toFixed(1))])
        asked.remove(...parts.get(name))
      }
      gl.deleteQuery(query)
    }
  }
  const start = performance.now()
  let places = 0
  for (; performance.now() - start < seconds * 1000; next++) {
    if (!place(next)) continue
    for (const way of ways) {
      eye.up.set(0, way.y ? 0 : 1, way.y)
      eye.lookAt(way.clone().add(eye.position))
      eye.updateMatrixWorld()
      renderer.setRenderTarget(target)
      renderer.autoClear = true
      renderer.render(walls, eye)
      renderer.autoClear = false
      renderer.render(asked, eye)
    }
    gl.flush()
    await settle(open.splice(0))
    places++
  }
  const error = gl.getError()
  if (error) throw Error(`WebGL のエラー ${error}`)
  return {
    next,
    places,
    fresh,
    seen: [...known],
    repeated: [...names].filter(([, count]) => count > 1).map(([leaf]) => leaf),
    platform: Boolean(scene.getObjectByName('platform')),
    unseen: [...leaves].filter(([name]) => !known.has(name)),
  }
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  await page.route('**/next/main.ts*', async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    const from = 'const lab = {'
    if (body.split(from).length !== 2) throw Error('lab が見つかりません')
    await route.fulfill({
      response,
      body: body.replace(from, `${from} renderer, T,`),
    })
  })
  // 読み込めなかった区画は、警告だけを出して簡易表示のまま続く。
  const failed = []
  page.on('console', (message) => {
    if (message.text().includes('簡易表示')) failed.push(message.text())
  })
  await page.goto(
    `http://localhost:${PORT}/lab/mitaka-platform/?mode=manual&x=-52&y=0&z=3.6&time=98`,
    { timeout: 180_000 },
  )
  await page.waitForFunction(() => window.lab, null, { timeout: 240_000 })
  const result = await page.evaluate(survey, {
    ...saved,
    seconds: Number(SECONDS),
  })
  const { next, places, fresh, seen, unseen, repeated, platform } = result
  if (failed.length || !platform)
    throw Error(`読み込めない区画がある: ${failed.join(' ')}`)
  writeFileSync(state, JSON.stringify({ next, seen }))
  const groups = {}
  for (const [name, leaves] of unseen) {
    const [group] = name.split('/')
    groups[group] = [...(groups[group] ?? []), ...leaves]
  }
  // 読み込む側は区画と名前の末尾で探すので、同じ組が 2 つ以上あれば外す。
  for (const name of repeated) {
    const [group, leaf] = name.split('/')
    groups[group] = groups[group]?.filter((other) => other !== leaf)
  }
  const list = Object.entries(groups)
    .filter(([, leaves]) => leaves?.length)
    .map(([group, leaves]) => [group, leaves.sort()])
    .sort(([a], [b]) => (a < b ? -1 : 1))
  writeFileSync(
    output,
    `${JSON.stringify(Object.fromEntries(list), null, 2)}\n`,
  )
  console.log(
    `${places} か所を調べ、新しく ${fresh.length} まとまりが写った。描かない部品は ${list.flatMap(([, leaves]) => leaves).length} 個`,
  )
  for (const [name, eye] of fresh)
    console.log(`  ${name} カメラ ${eye.join(', ')}`)
} finally {
  await browser.close()
}
