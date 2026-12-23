import { defineDemo } from '../../lib/demos'

export default defineDemo({
  slug: 'mitaka-station',
  title: '三鷹駅を歩く',
  category: 'webgl',
  batch: 'new',
  article: undefined,
  origin: '新しく作ったデモ（参考: 三鷹駅構内図）',
  credits: [
    {
      label:
        '100STYLE（Ian Mason, Sebastian Starke, Taku Komura）の歩行・静止を加工',
      url: 'https://www.ianxmason.com/100style/',
    },
    {
      label: '100STYLE の利用条件（CC BY 4.0）',
      url: 'https://creativecommons.org/licenses/by/4.0/',
    },
    {
      label:
        'CMU Graphics Lab Motion Capture Database の歩行・走行を加工（mocap.cs.cmu.edu、NSF EIA-0196217）',
      url: 'http://mocap.cs.cmu.edu/',
    },
    {
      label: 'MakeHuman Community / MPFB のコア素材（CC0）',
      url: 'https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html',
    },
  ],
  webgl: true,
  interaction: 'drag',
  created: '2026-12-13',
  added: '2026-12-17',
  description:
    '肩越しの視点で三鷹駅の改札内を歩き、階段を下りてホームをめぐる。',
  tags: ['3d', 'drag'],
  tech: ['three', 'glsl'],
})
