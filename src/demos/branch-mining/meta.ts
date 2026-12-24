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
  created: '2026-12-24',
  added: '2026-12-24',
  description:
    '長押しすると、同じリズムと同じ音で坑道を掘り進む。掘った距離と採れた石は、次に開いたときも残っている。',
  tags: ['3d', 'random'],
  tech: ['three', 'glsl', 'web-audio'],
})
