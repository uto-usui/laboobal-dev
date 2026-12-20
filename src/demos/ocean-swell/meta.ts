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
    '沖からうねりが届くたびに、朝日が波の斜面に映り、細かなさざ波の上で光の帯がほどける。',
  tags: ['nature', 'physics', '3d'],
  tech: ['webgpu', 'wgsl'],
  algorithm: [
    '深水波の分散関係',
    '高さ場のレイマーチング',
    'フレネル反射と屈折',
  ],
})
