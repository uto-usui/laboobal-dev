import type { HeroOptions } from '../../src/demos/mitaka-station/next/hero'

export type Appearance = Pick<
  HeroOptions,
  'prepare' | 'cloth' | 'hair' | 'view' | 'vertex'
>

export function combineAppearance(
  ...layers: (Appearance | undefined)[]
): Appearance {
  if (!layers.some(Boolean)) return {}
  return {
    prepare(root) {
      for (const layer of layers) layer?.prepare?.(root)
    },
    cloth(frame, rig) {
      for (const layer of layers) layer?.cloth?.(frame, rig)
    },
    hair(frame, rig) {
      for (const layer of layers) layer?.hair?.(frame, rig)
    },
    view(t, rig) {
      for (const layer of layers) layer?.view?.(t, rig)
    },
    vertex(mesh) {
      const patches = layers.map((layer) => layer?.vertex?.(mesh))
      if (!patches.some(Boolean)) return
      return {
        // 同じ key を別の担当が使っても区別できるよう、空の項目も残す。
        key: JSON.stringify(patches.map((patch) => patch?.key)),
        apply(program) {
          for (const patch of patches) patch?.apply(program)
        },
      }
    },
  }
}
