import { defineDemo } from '../../lib/demos'

export default defineDemo({
  slug: 'nagame-train',
  title: '電車のながめ',
  category: 'webgl',
  batch: 'new',
  origin: '新しく作ったデモ（もとのデモはない）',
  credits: [],
  webgl: true,
  interaction: 'click',
  created: '2026-12-02',
  added: '2026-12-03',
  description:
    '三両の電車を横から眺めていると、町や海辺が流れ、空と灯りが一日の色に変わっていく。',
  tags: ['nature', '3d', 'random'],
  tech: ['webgl', 'glsl'],
})
