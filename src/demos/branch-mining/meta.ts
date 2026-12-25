import { defineDemo } from '../../lib/demos'

export default defineDemo({
  slug: 'branch-mining',
  title: 'ただ掘る',
  category: 'webgl',
  batch: 'new',
  article: undefined,
  origin: '新しく作ったデモ（もとのデモはない）',
  credits: [],
  webgl: true,
  interaction: 'click',
  created: '2026-12-25',
  added: '2026-12-25',
  description:
    '長押しすると、同じリズムと同じ音で坑道を掘り進む。振り返れば来た道を歩いて戻れ、途中で横を向けば枝道も掘れる。掘った距離と採れた石は、次に開いたときも残っている。',
  tags: ['3d', 'random'],
  tech: ['three', 'glsl', 'web-audio'],
})
