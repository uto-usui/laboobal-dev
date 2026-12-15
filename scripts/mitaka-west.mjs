// 店の札と北側の掲示を同じシートに収める。商品、価格、広告は架空の例。
import { chromium } from '@playwright/test'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const { url, rects } = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1536
    canvas.height = 1024
    const c = canvas.getContext('2d')
    const rects = {}
    const ink = '#28232a',
      white = '#fffbef'
    function tile(id, x, y, w, h, bg, draw) {
      rects[id] = [x, y, w, h]
      c.save()
      c.translate(x, y)
      c.beginPath()
      c.rect(0, 0, w, h)
      c.clip()
      if (bg) {
        c.fillStyle = bg
        c.fillRect(0, 0, w, h)
      }
      draw()
      c.restore()
    }
    function text(t, x, y, s, width, color = ink, font = 'sans-serif') {
      c.font = `bold ${s}px ${font}`
      c.fillStyle = color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(t, x, y, width)
    }
    function circle(x, y, r, color) {
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fillStyle = color
      c.fill()
    }
    for (const [i, [name, bg, accent, sub]] of [
      ['森の散歩道', '#228268', '#bbe791', '緑を探しに行こう'],
      ['春の音楽市', '#b53e77', '#f9d564', '弦の音と花の午後'],
      ['夕暮れ文庫', '#bd3d49', '#ffe3a9', '本と出会う小さな旅'],
    ].entries()) {
      tile(`ad${i}`, i * 512, 0, 512, 184, bg, () => {
        circle(425, 90, 109, accent)
        circle(440, 64, 44, white)
        for (let j = 0; j < 9; j++)
          circle(
            343 + j * 27,
            169 + 33 * Math.sin(j),
            34,
            j % 2 ? bg : '#283e59',
          )
        text(name, 163, 71, 58, 288, white)
        text(sub, 175, 137, 29, 291, accent)
      })
    }
    tile('screen', 0, 192, 512, 288, '#b0dcf5', () => {
      for (let i = 0; i < 8; i++)
        circle(69 * i, 284 + 22 * Math.sin(i), 56, '#6094b9')
      text('街をめぐる', 256, 96, 44, 383, '#153151', 'serif')
      text('小さな風景展', 256, 162, 27, 284, '#315071')
    })
    tile('chicken', 512, 192, 512, 138, null, () => {
      text('鶏三和', 251, 56, 91, 373, ink, 'serif')
      text('鶏惣菜 ・ お弁当', 260, 119, 24, 307)
    })
    tile('rice', 512, 330, 512, 150, white, () =>
      text('米 八', 255, 82, 133, 361, '#1d1b17', 'serif'),
    )
    tile('name', 1024, 192, 512, 288, null, () => {
      text('おこわ', 162, 87, 112, 314, '#bc2047', 'serif')
      text('米八', 338, 202, 129, 296, '#b71941', 'serif')
    })
    for (const [i, name] of [
      '山の幸',
      '春おこわ',
      '竹の子',
      '串の盛合せ',
      '鶏の照焼',
    ].entries()) {
      tile(
        `panel${i}`,
        i * 240,
        480,
        240,
        360,
        i === 1 ? '#73e0ed' : white,
        () => {
          const tint = ['#214b61', '#be2148', '#536b37', '#5c331f', '#773124'][
            i
          ]
          text(name, 120, 64, 42, 208, tint, 'serif')
          for (let j = 0; j < 3; j++) {
            circle(
              120,
              185,
              90 - j * 7,
              j === 0 ? tint : j === 1 ? '#e3b472' : '#372b24',
            )
          }
          for (let j = 0; j < 34; j++)
            circle(
              120 + 55 * Math.cos(j * 1.65) * Math.sin(j * 3.5),
              185 + 58 * Math.sin(j * 1.65),
              10 + (j % 6),
              ['#f5bd64', '#964833', '#a49949', '#e9dbb1'][j % 4],
            )
          text('季節のおいしさ', 120, 312, 23, 208, tint)
        },
      )
    }
    tile('bamboo', 1200, 480, 336, 360, '#b9974e', () => {
      for (let j = 0; j < 9; j++) {
        c.save()
        c.translate(j * 42, 0)
        c.rotate(Math.sin(j * 9) * 0.22)
        for (let k = 0; k < 4; k++) {
          c.fillStyle = j % 2 ? '#f5d98f' : '#e3ba68'
          c.fillRect(0, 101 * k, 12, 98)
          c.beginPath()
          c.ellipse(24, 101 * k + 40, 6, 33, 0.77, 0, Math.PI * 2)
          c.fill()
        }
        c.restore()
      }
    })
    for (const [i, name] of ['入口', '出口', '右側通行'].entries()) {
      tile(`path${i}`, i * 176, 848, 176, 104, white, () =>
        text(name, 88, 54, 55, 158, i === 2 ? ink : '#942b31'),
      )
    }
    for (const [i, name] of [
      '塩ねぎ串',
      '香味もも',
      'たれ皮串',
      '山椒つくね',
      '若鶏重',
      '彩り小箱',
      '豆おこわ',
    ].entries()) {
      tile(`price${i}`, 536 + i * 90, 848, 88, 172, '#fff7db', () => {
        Array.from(name).forEach((v, k) => text(v, 44, 18 + k * 25, 25, 59))
        text(
          `¥${[194, 237, 180, 265, 810, 670, 520][i]}`,
          44,
          150,
          25,
          79,
          '#8e2328',
        )
      })
    }
    tile('notice', 1170, 848, 356, 170, '#eff6f7', () => {
      text('ご利用案内', 177, 37, 41, 315, '#1c5477')
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i === 0 ? '#6f9ec2' : '#85939c'
        c.fillRect(25, 78 + i * 20, 307 - (i % 3) * 29, 8)
      }
    })
    // 折箱の帯とパックの白いシールは案内札の下の余白を共有する。
    for (const [i, [item, price]] of [
      ['香ばし唐揚げ', 480],
      ['鶏の照り焼き', 630],
      ['山椒つくね', 265],
      ['若鶏重', 810],
      ['豆おこわ', 520],
    ].entries()) {
      tile(`sticker${i}`, i * 105, 954, 104, 70, '#fffefa', () => {
        text(item, 52, 15, 14, 96)
        c.fillStyle = ink
        c.fillRect(5, 26, 94, 1)
        c.fillStyle = '#5d5953'
        for (let row = 0; row < 3; row++) {
          for (let j = 0; j < 13 - row; j++)
            c.fillRect(6 + j * 4, 32 + row * 5, 2 + (j % 2), 2)
        }
        for (let k = 0; k < 23; k++)
          c.fillRect(6 + k * 2, 49, 1 + (k % 4 === 1 ? 1 : 0), 13 - (k % 3))
        text(`¥${price}`, 76, 44, 15, 39)
      })
    }
    return { url: canvas.toDataURL(), rects }
  })
  const dest = 'src/demos/mitaka-station/assets/west-print'
  const image = join(mkdtempSync(join(tmpdir(), 'print-')), 'sheet.png')
  writeFileSync(image, Buffer.from(url.split(',')[1], 'base64'))
  writeFileSync(`${dest}.json`, `${JSON.stringify(rects, null, 2)}\n`)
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
    `${dest}.ktx2`,
  ])
} finally {
  await browser.close()
}
