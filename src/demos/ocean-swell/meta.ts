import { defineDemo } from '../../lib/demos'

export default defineDemo({
  slug: 'ocean-swell',
  title: '朝の海のうねり',
  category: 'webgpu',
  batch: 'new',
  article: undefined,
  origin: '新しく作ったデモ',
  credits: [],
  webgl: false,
  webgpu: true,
  interaction: 'none',
  created: '2026-12-20',
  added: '2026-12-20',
  description:
    '朝・昼・夜を切り替え、凪からしけまで風を強めると、波の形と水面に映る太陽や月の光が変わる。',
  tags: ['nature', 'physics', '3d'],
  tech: ['webgpu', 'wgsl'],
  algorithm: [
    '深水波の分散関係',
    '高さ場のレイマーチング',
    'フレネル反射と屈折',
    '波の傾きのばらつきに応じた反射光の広がり',
  ],
})
