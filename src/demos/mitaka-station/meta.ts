import { defineDemo } from '../../lib/demos'

export default defineDemo({
  slug: 'mitaka-station',
  title: '三鷹駅を歩く',
  category: 'webgl',
  batch: 'new',
  article: undefined,
  origin: '新しく作ったデモ（参考: 三鷹駅構内図）',
  credits: [],
  webgl: true,
  interaction: 'drag',
  created: '2026-12-13',
  added: '2026-12-13',
  description:
    '肩越しの視点で三鷹駅の改札内を歩き、階段を下りてホームをめぐる。',
  tags: ['3d', 'drag'],
  tech: ['three', 'glsl'],
})
