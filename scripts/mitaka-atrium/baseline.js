// f0cd207 の駅だけで使う。旧版の同じ材質のまとまりから、今回置き換える部材を選ぶ。
import * as T from 'three'

export async function previous(scene) {
  const load = (name) =>
    import(
      /* @vite-ignore */ new URL(
        `../../src/demos/mitaka-station/${name}.ts`,
        import.meta.url,
      ).href
    )
  const { stationParts, boxes } = await load('boxes')
  const { atrium, trimBatch } = await load('atrium')
  const { upperEntrance, upperLanding } = await load('amenities')
  const { escalators } = await load('escalator')
  const { createSigns } = await load('signs')
  const sc = new T.Scene()
  const parts = stationParts()
  const batch = boxes(sc, parts)
  const trim = trimBatch(sc, parts.material.uniforms.insideMap)
  const signs = createSigns(sc)
  atrium(sc, batch.box)
  upperEntrance(batch.box, signs.sign)
  signs.sign('stairs-east', 0, 6.839, 8.92, 0, 3.18, 0.482, -1)
  signs.sign('up-down', 0, 15.291, 4.91, 0, 3.79, 0.474, -1)
  signs.finish()
  upperLanding(
    (...args) => {
      const [x, y] = args
      if ([11.49, 12.65, 16.43, 16.841].includes(x) || y === 11.09)
        batch.box(...args)
    },
    () => {},
  )
  const matrix = new T.Matrix4(),
    pos = new T.Vector3(),
    size = new T.Vector3()
  const eq = (a, b) => Math.abs(a - b) < 0.0001
  for (const o of scene.children) {
    if (o.name === '吹き抜けのつる草と垂れ幕') {
      const ivy = o.clone()
      const g = (ivy.geometry = o.geometry.clone())
      const position = g.attributes.position
      g.setIndex(Array.from(g.index.array).filter((i) => position.getZ(i) < 20))
      sc.add(ivy)
      continue
    }
    if (!o.isInstancedMesh) continue
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix)
      pos.setFromMatrixPosition(matrix)
      size.setFromMatrixScale(matrix)
      const { x, y } = pos,
        z = Math.abs(pos.z)
      if (
        o.count === 9 &&
        i === 0 &&
        eq(x, 6.874) &&
        eq(y, 9.82) &&
        eq(z, 3.93)
      ) {
        sc.add(o.clone())
        continue
      }
      const poles = eq(x, 1.26) && (eq(y, 13.32) || eq(y, 9.65)) && eq(z, 4.67)
      const hangers =
        eq(x, 1.26) && eq(y, 13.91) && (eq(z, 3.545) || eq(z, 5.795))
      if (poles || hangers)
        batch.box(
          ...pos.toArray(),
          ...size.toArray(),
          0x56504b,
          0,
          0,
          poles ? 'pipe' : undefined,
        )
      const rail =
        ((eq(x, 10) && eq(z, 2)) || (eq(x, 13) && eq(z, 0))) &&
        (eq(y, 6.53) || eq(y, 7.09))
      const post =
        (eq(y, 6.503) || eq(y, 7.026) || eq(y, 7.34) || eq(y, 9.55)) &&
        x > 6.7 &&
        x < 8.6 &&
        z < 2.1
      const poster =
        (eq(x, 8) || eq(x, 10) || eq(x, 12)) && eq(y, 6.54) && eq(z, 2.055)
      const backing = eq(x, 6.79) && eq(y, 10.276) && eq(z, 0)
      const upper =
        eq(x, 6.91) &&
        ((eq(y, 8.92) && eq(z, 0)) ||
          ((eq(y, 9.645) || eq(y, 9.213)) && eq(z, 1.2402)))
      const lower = eq(x, 15.44) && eq(y, 5.14) && eq(z, 0)
      if (post) trim.add(...pos.toArray(), ...size.toArray())
      else if (rail || backing || poster || upper || lower)
        batch.box(
          ...pos.toArray(),
          ...size.toArray(),
          0x666666,
          0,
          0,
          rail && eq(y, 7.09) ? 'cap' : undefined,
        )
    }
  }
  trim.finish()
  batch.finish()
  const units = new T.Scene()
  escalators(units)(6)
  for (const u of [...units.children]) if (u.position.y === 6) sc.add(u)
  return sc
}
