// 春の垂れ幕と、つるの先の葉のまとまり 6 種を同じ画像に収める。
import { chromium } from '@playwright/test'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const url = await page.evaluate(() => {
    const atlas = document.createElement('canvas')
    atlas.width = atlas.height = 768
    const c = atlas.getContext('2d')
    let seed = 148
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    function ellipse(x, y, w, h, color, angle = 0) {
      c.fillStyle = color
      c.beginPath()
      c.ellipse(x, y, w, h, angle, 0, Math.PI * 2)
      c.fill()
    }
    c.save()
    c.beginPath()
    c.rect(0, 0, 512, 768)
    c.clip()
    const sky = c.createLinearGradient(0, 0, 160, 768)
    sky.addColorStop(0, '#a8113b')
    sky.addColorStop(1, '#ed6057')
    c.fillStyle = sky
    c.fillRect(0, 0, 512, 768)
    c.fillStyle = '#fff1ce'
    c.textAlign = 'center'
    c.font = '700 34px Georgia'
    c.fillText('M I T A K A', 256, 88)
    c.font = '700 77px serif'
    c.fillText('花の便り', 256, 184)
    c.font = '500 22px Georgia'
    c.fillText('S P R I N G    M A R K E T', 256, 237)
    ellipse(232, 538, 192, 192, '#fce1a7')
    for (let j = 0; j < 3; j++) {
      ellipse(
        368,
        774 + j * 53,
        490,
        178,
        ['#33948b', '#236570', '#113854'][j],
        -0.12,
      )
    }
    for (let i = 0; i < 22; i++) {
      const x = random() * 580 - 34,
        y = 304 + random() * 461
      const size = (Math.abs(x - 218) > 130 ? 48 : 12) * (0.4 + random())
      for (let j = 0; j < 5; j++) {
        const a = j * 1.257 + i
        ellipse(
          x + Math.cos(a) * size * 0.64,
          y + Math.sin(a) * size * 0.64,
          size * 0.6,
          size * 0.37,
          i % 2 ? '#fff7e9' : '#ffb6bb',
          a,
        )
      }
      ellipse(x, y, 0.16 * size, 0.16 * size, '#d27435')
    }
    ellipse(222, 512, 93, 55, '#faf8e7', -0.46)
    ellipse(201, 497, 93, 37, '#3b7874', 0.36)
    ellipse(276, 458, 48, 44, '#3b7874')
    ellipse(290, 453, 13, 13, '#fffcea')
    ellipse(291, 453, 8, 8, '#272435')
    c.fillStyle = '#43253c'
    c.beginPath()
    c.moveTo(320, 454)
    c.lineTo(357, 462)
    c.lineTo(318, 469)
    c.fill()
    c.restore()
    for (let i = 0; i < 6; i++) {
      c.save()
      c.translate(512 + (i % 2) * 128, Math.floor(i / 2) * 256)
      c.beginPath()
      c.rect(2, 3, 124, 249)
      c.clip()
      for (let j = 0; j < 3; j++) {
        const h = j === 0 ? 228 : 103 + random() * 83
        let x = 64,
          y = 4
        for (let k = 0; k < 15; k++) {
          const u = k / 14,
            px =
              63 +
              Math.sin(i + j + u * 7) * 12 +
              (j === 0 ? 0 : j === 1 ? 29 : -29)
          c.strokeStyle = '#576639'
          c.lineWidth = 2 - u
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(px, 5 + h * u)
          c.stroke()
          x = px
          y = 5 + h * u
          c.save()
          c.translate(x, y)
          c.rotate((k % 2 ? 1 : -1) * (0.3 + random() * 0.96))
          const r = (1.45 - 0.53 * u) * (0.61 + 0.65 * random())
          c.scale(r, r)
          c.fillStyle = [
            '#3f6339',
            '#76914a',
            '#214d38',
            '#547536',
            '#94a357',
            '#233e25',
          ][Math.floor(random() * 6)]
          c.beginPath()
          c.moveTo(0, 3)
          c.quadraticCurveTo(-10, -4, -9, 8)
          c.lineTo(-5, 9)
          c.lineTo(-8, 14)
          c.lineTo(-4, 13)
          c.quadraticCurveTo(-2, 18, 0, 22)
          c.lineTo(5, 13)
          c.lineTo(9, 13)
          c.lineTo(6, 9)
          c.quadraticCurveTo(12, -4, 0, 3)
          c.fill()
          c.beginPath()
          c.moveTo(0, 3)
          c.lineTo(-1, 20)
          c.lineWidth = 0.72
          c.strokeStyle = '#e9e7a98a'
          c.stroke()
          c.restore()
        }
      }
      c.restore()
    }
    return atlas.toDataURL()
  })
  const image = join(mkdtempSync(join(tmpdir(), 'plaza-')), 'art.png')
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
    'src/demos/mitaka-station/assets/plaza.ktx2',
  ])
} finally {
  await browser.close()
}
