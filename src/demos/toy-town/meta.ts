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
  created: '2026-12-13',
  added: '2026-12-13',
  description:
    'ドラッグや矢印キーで港町を歩く。住人に話しかけたり、白い矢印のある扉から店や家に入ったりできる。',
  tags: ['3d', 'drag', 'physics', 'random'],
  tech: ['three'],
})
