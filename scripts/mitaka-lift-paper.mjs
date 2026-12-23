// 掲示は架空の内容。配置を変えたときは lift-paper.ts の UV も合わせる。
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
const out = mkdtempSync(join(tmpdir(), 'lift-paper-'))
const sources = ['outings'].map(
  (file) =>
    'data:image/webp;base64,' +
    readFileSync(
      new URL(`./mitaka-art/${file}.webp`, import.meta.url),
      'base64',
    ),
)
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const url = await page.evaluate(async (sources) => {
    const [outings] = await Promise.all(
      sources.map(async (source) => {
        const image = new Image()
        image.src = source
        await image.decode()
        return image
      }),
    )
    const atlas = document.createElement('canvas')
    atlas.width = atlas.height = 1024
    const c = atlas.getContext('2d')
    const fill = (color, x, y, w, h) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    const text = (s, x, y, size, color, weight = 500) => {
      c.fillStyle = color
      c.font = `${weight} ${size}px system-ui,sans-serif`
      c.fillText(s, x, y)
    }
    function ellipse(x, y, w, h, color, turn = 0) {
      c.fillStyle = color
      c.beginPath()
      c.ellipse(x, y, w, h, turn, 0, Math.PI * 2)
      c.fill()
    }
    const paper = '#fff9eb',
      ink = '#34323a'
    // 青空と草原の催事ポスター、苺菓子のフェア。ガラス越しの印刷なので白を残す。
    c.filter = 'saturate(104%) brightness(1.04)'
    c.drawImage(outings, 0, 0, 448, 672, 0, 0, 460, 600)
    c.drawImage(outings, 448, 0, 448, 672, 470, 0, 460, 600)
    c.filter = 'none'
    const navy = '#163a72',
      green = '#27812f'
    fill('#1447a3fa', 0, 12, 460, 98)
    text('みたか　風の散歩道', 26, 53, 40, paper, 800)
    text('春のスタンプラリー　　4月12日から', 42, 87, 21, paper, 700)
    for (let j = 0; j < 3; j++) {
      const x = 80 + 145 * j
      ellipse(x, 193, 67, 67, navy)
      ellipse(x, 193, 62, 62, '#d7f3ffb2')
      text(['歩く', '集める', '贈る'][j], x - 44, 204, 30, navy, 800)
    }
    fill(navy, 0, 266, 460, 29)
    text('一つの駅でスタンプを一つ集めよう', 64, 287, 18, paper, 700)
    fill('#8ae4ffdf', 0, 286, 460, 89)
    text('花の小径と、緑の広場をめぐる週末。', 24, 320, 23, navy, 700)
    text('３つの会場をまわると記念のしおりを進呈', 20, 352, 20, ink)
    fill('#389907fa', 0, 387, 460, 151)
    text('春の街歩き', 20, 457, 57, paper, 850)
    text('土・日 開催    参加無料', 24, 509, 31, paper, 750)
    ellipse(380, 451, 47, 47, '#fff48b')
    text('3 駅', 346, 464, 30, green, 800)
    fill('#fffce2', 0, 540, 460, 60)
    text('参加用シートは下のポケットからお取りください', 14, 581, 17, ink, 700)
    fill('#fffbf4c7', 470, 98, 460, 65)
    text('苺とミルクの午後', 497, 145, 47, '#712f36', 800)
    fill('#732933c5', 470, 460, 460, 140)
    text('春の菓子めぐり', 499, 516, 52, paper, 800)
    text('4月の土曜日　午後１時から', 504, 553, 26, paper, 650)
    text('タルト・ケーキは数量限定です', 504, 580, 16, paper)
    for (let i = 0; i < 8; i++) {
      const x = 396 + i * 78
      const color = ['#327754', '#659824', '#345e59', '#886024'][i % 4]
      fill('#fffefa', x, 632, 72, 125)
      fill(color, x + 4, 636, 64, 18)
      text(
        ['沿線案内', '春の花暦', '散歩道', '菓子市'][i % 4],
        x + 8,
        650,
        13,
        paper,
        700,
      )
      c.drawImage(
        outings,
        (i % 2) * 448,
        210 + (i % 4 < 2 ? 0 : 672),
        448,
        295,
        x + 6,
        659,
        60,
        38,
      )
      text(['今月の催し', '街の地図'][i % 2], x + 7, 714, 11, color, 700)
      for (let k = 0; k < 4; k++)
        fill(color, x + 7, 722 + 6 * k, 55 - (k % 2) * 9, 1.6)
      fill(color, x + 5, 749, 62, 3)
    }
    // 駅構内の案内は通路とホームの位置関係だけを簡略化する。
    fill('#faf6ed', 0, 620, 360, 400)
    fill('#525054', 0, 620, 360, 30)
    text('構内案内　Floor Guide', 12, 643, 18, paper)
    fill('#3d9f9c', 14, 666, 54, 58)
    text('3F', 22, 702, 25, paper)
    for (let i = 0; i < 3; i++) {
      const y = 681 + i * 58
      fill(i === 2 ? '#f3ca5e' : '#db9073', 97, y, 230, 21)
      fill('#657178', 132, y, 57, 21)
      fill('#657178', 270, y, 19, 21)
      text(['5・6', '3・4', '1・2'][i], 97, y + 17, 14, ink)
    }
    for (let i = 0; i < 10; i++) {
      const x = 13 + (i % 3) * 113,
        y = 874 + 35 * Math.floor(i / 3)
      fill('#499698', x, y, 18, 18)
      text(
        [
          '改札',
          '出口',
          '化粧室',
          '階段',
          '案内',
          'のりば',
          '北口',
          '南口',
          '通路',
          '現在地',
        ][i],
        x + 22,
        y + 15,
        15,
        ink,
      )
    }
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 6; j++)
        fill(
          ['#619894', '#e6bc82', '#b9c5d6'][i],
          97 + j * 39,
          706 + i * 58,
          33,
          14,
        )
    }
    fill('#eee9e1', 400, 790, 239, 216)
    fill('#007f89', 400, 790, 239, 37)
    text('ご利用のお願い', 408, 814, 20, paper, 750)
    text('ゆずりあってご利用ください', 408, 854, 16, ink, 700)
    for (let j = 0; j < 5; j++) {
      const x = 427 + j * 46
      ellipse(x, 878, 7, 7, ink)
      fill(ink, x - 7, 888, 14, 28)
      for (const s of [-1, 1]) fill(ink, x + s * 5 - 2, 914, 4, 17)
    }
    fill('#168d9a', 400, 863, 239, 4)
    for (let j = 0; j <= 5; j++) fill('#304452', 404 + j * 46, 870, 2, 65)
    for (let i = 0; i < 5; i++) {
      const x = 427 + i * 46
      fill(ink, x - 13, 893, 26, 5)
      if (i % 2) ellipse(x + 5, 908, 9, 9, '#da4730')
    }
    fill('#007c8c', 400, 944, 239, 62)
    text('お降りの方が先です', 419, 971, 21, paper, 750)
    text('先にお降りの方をお通しください', 414, 992, 13, paper)
    fill('#191a20', 668, 800, 108, 188)
    text('3', 686, 897, 85, '#ffc163')
    text('▼', 698, 952, 48, '#ffb151')
    fill('#6594be', 797, 804, 85, 85)
    text('♿︎', 803, 873, 65, paper)

    return atlas.toDataURL()
  }, sources)
  const image = join(out, 'paper.png')
  writeFileSync(image, Buffer.from(url.split(',')[1], 'base64'))
  execFileSync(process.env.BASISU ?? 'basisu', [
    '-ktx2',
    '-uastc',
    '-uastc_level',
    '2',
    '-uastc_rdo_l',
    '1.6',
    '-uastc_rdo_m',
    '-ktx2_zstandard_level',
    '16',
    '-mipmap',
    '-mip_srgb',
    '-file',
    image,
    '-output_file',
    'src/demos/mitaka-station/assets/lift-paper.ktx2',
  ])
} finally {
  await browser.close()
}
