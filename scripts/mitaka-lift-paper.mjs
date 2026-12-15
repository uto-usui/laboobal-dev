// 掲示は架空の内容。配置を変えたときは lift-paper.ts の UV も合わせる。
import { chromium } from '@playwright/test'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
const out = mkdtempSync(join(tmpdir(), 'lift-paper-'))
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const url = await page.evaluate(() => {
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
    // 丘と月、八重の花の連作。
    fill('#244878', 0, 0, 460, 600)
    ellipse(294, 214, 122, 122, '#ffe0a1')
    for (let i = 0; i < 90; i++)
      ellipse(20 + ((i * 19) % 425), 120 + ((i * 37) % 230), 1.25, 1.25, paper)
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 460; i++) {
        const y =
          300 +
          j * 52 +
          50 * Math.sin(i * 0.008 + j * 2) +
          9 * Math.sin(i * 0.023 + 2 * j)
        fill(['#82bea4', '#489397', '#376980', '#112f4c'][j], i, y, 1, 600 - y)
      }
    text('星を待つ丘', 32, 79, 58, paper, 650)
    text('春の観望会', 30, 540, 32, paper)
    text('四月の土曜日　日没から', 31, 575, 20, paper)
    fill('#e0b274', 470, 0, 460, 600)
    for (let i = 0; i < 16; i++) {
      const x = 525 + ((i * 121) % 357),
        y = 158 + i * 19
      const hue = ['#873657', '#ba4741', '#ffe9cd', '#cb695e'][i % 4]
      const r = 31 + 16 * Math.sin(5 * i)
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4
        ellipse(
          x + Math.cos(a) * r * 0.66,
          y + Math.sin(a) * r * 0.66,
          r * 0.75,
          r * 0.39,
          hue,
          a,
        )
      }
      ellipse(x, y, r * 0.38, r * 0.38, '#f9c742')
      ellipse(x, y, r * 0.2, r * 0.2, '#45273b')
    }
    text('花の図譜', 510, 82, 68, ink, 650)
    fill('#711f36', 470, 516, 460, 84)
    text('植物画展　　春の庭', 502, 568, 31, paper)
    for (let i = 0; i < 8; i++) {
      const x = 396 + i * 78
      const color = ['#467858', '#ac794c', '#29527d', '#833e56'][i % 4]
      fill(paper, x, 632, 72, 125)
      fill(color, x, 640, 72, 34)
      text(['沿線', '花暦', '星図', '展示'][i % 4], x + 7, 666, 23, paper)
      for (let j = 0; j < 6; j++)
        fill(color, x + 6, 683 + j * 6, 50 + 9 * Math.sin(j * 4), 2)
      fill(color, x, 730, 72, 27)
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
    fill('#eee9e1', 400, 790, 239, 216)
    fill('#428770', 400, 790, 239, 39)
    text('ご利用のお願い', 416, 817, 24, paper)
    text('ゆずりあって', 430, 874, 25, ink, 700)
    text('ご利用ください', 430, 906, 23, ink)
    for (let i = 0; i < 6; i++)
      fill('#45847e', 414, 925 + 10 * i, 172 + 23 * Math.sin(3 * i), 4)
    fill('#191a20', 668, 800, 108, 188)
    text('3', 686, 897, 85, '#ffc163')
    text('▼', 698, 952, 48, '#ffb151')
    fill('#6594be', 797, 804, 85, 85)
    text('♿︎', 803, 873, 65, paper)

    return atlas.toDataURL()
  })
  const image = join(out, 'paper.png')
  writeFileSync(image, Buffer.from(url.split(',')[1], 'base64'))
  execFileSync(process.env.BASISU ?? 'basisu', [
    '-ktx2',
    '-uastc',
    '-uastc_level',
    '2',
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
