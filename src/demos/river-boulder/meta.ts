import { defineDemo } from '../../lib/demos'

export default defineDemo({
  slug: 'river-boulder',
  title: '川の大岩はどこから来たか',
  category: 'webgl',
  batch: 'new',
  origin: '新しく作ったデモ（参考: Mei ほか 2007）',
  credits: [],
  webgl: true,
  interaction: 'click',
  created: '2026-11-30',
  added: '2026-11-30',
  description:
    '水量を変えて、大きさの違う岩が流れ始める水量と、流れが弱まって止まる様子を見る。',
  tags: ['physics', '3d'],
  tech: ['three', 'glsl'],
})
