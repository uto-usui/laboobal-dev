import { defineDemo } from '../../lib/demos'

export default defineDemo({
  slug: 'ocean-swell',
  title: '海のうねり',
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
    '朝・昼・夜を切り替え、凪からしけへ風を強めると大きな波群が押し寄せ、右上のスピーカーを押すと荒れ方に応じて左右から波が崩れる音が聞こえる。',
  tags: ['nature', 'physics', '3d'],
  tech: ['webgpu', 'wgsl', 'web-audio'],
  algorithm: [
    'JONSWAP スペクトル（Hasselmann ほか 1973）',
    '深水波の分散関係',
    '高さ場のレイマーチング',
    'フレネル反射と屈折',
    '波の傾きの分散による反射光の広がり',
    'Web Audio での帯域別ノイズ合成',
    '峰の通過に合わせた砕波音',
  ],
})
