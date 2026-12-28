import * as T from 'three'
import type { HeroOptions } from '../hero'
import { checkCurves, hairGeometry } from './geometry'
import hairUrl from './hair.bin?url'
import { patch } from './shader'
import strandsUrl from './strands.webp?url'
import { hairSway } from './sway'
import { strandTextures } from './texture'

async function read(url: string) {
  const response = await fetch(url)
  if (!response.ok)
    throw new Error(`髪を読み込めませんでした（${response.status}）`)
  return response
}

type Hair = Pick<HeroOptions, 'prepare' | 'hair' | 'view' | 'vertex'>

export async function setup(): Promise<Hair | undefined> {
  const files = await Promise.all([
    read(hairUrl)
      .then((r) => r.arrayBuffer())
      .then(checkCurves),
    read(strandsUrl)
      .then((r) => r.blob())
      .then(strandTextures),
  ]).catch((error) => {
    // hero.glb の髪が残っているので、読めなければそのまま使う。
    console.error(error)
  })
  if (!files) return
  const [curves, [map, flow]] = files
  const sway = hairSway()
  return {
    prepare(root) {
      const mesh = root.getObjectByName('HairCards')
      if (!(mesh instanceof T.SkinnedMesh))
        throw new Error('主人公の髪がありません')
      const geometry = hairGeometry(curves, mesh)
      mesh.geometry = geometry
      // 画像だけを差し替え、材質と切り抜きのしきい値は今の髪のものを使う。
      const material = mesh.material as T.MeshStandardMaterial
      material.map = map
      material.addEventListener('dispose', () => {
        for (const made of [geometry, map, flow]) made.dispose()
      })
    },
    hair: sway.update,
    view: sway.view,
    vertex(mesh) {
      if (mesh.name !== 'HairCards') return
      return {
        key: 'hair-strands',
        apply: (program) => patch(program, sway.uniforms, flow),
      }
    },
  }
}
