import { defineDemo } from '../../lib/demos'

export default defineDemo({
  slug: 'toy-town',
  title: 'おもちゃの街を歩く',
  category: 'webgl',
  batch: 'new',
  article: undefined,
  origin: '新しく作ったデモ（参考: Bruno Simon）',
  credits: [],
  webgl: true,
  interaction: 'drag',
  created: '2026-12-12',
  added: '2026-12-12',
  description:
    'ドラッグや矢印キーでおもちゃの街を歩き、ボールを蹴ったりスペースキーでジャンプしたりする。',
  tags: ['3d', 'drag', 'physics', 'random'],
  tech: ['three'],
})
