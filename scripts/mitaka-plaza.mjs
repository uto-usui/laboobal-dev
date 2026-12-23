// 春の垂れ幕と、つるの先の葉のまとまり 6 種を同じ画像に収める。
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const sources = ['spring'].map(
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
    const [spring] = await Promise.all(
      sources.map(async (source) => {
        const image = new Image()
        image.src = source
        await image.decode()
        return image
      }),
    )
    const atlas = document.createElement('canvas')
    atlas.width = atlas.height = 768
    const c = atlas.getContext('2d')
    // 初版と同じ葉の配置になるよう、つる草を描き始める時点の種を使う。
    let seed = 2988575270
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    c.save()
    c.beginPath()
    c.rect(0, 0, 512, 768)
    c.clip()
    // 枝を一面に散らさず、1羽を大きくとり、上は催事名のために空ける。
    c.fillStyle = '#e55e6b'
    c.fillRect(0, 0, 512, 768)
    c.filter = 'saturate(75%) brightness(1.08)'
    c.drawImage(spring, 49, 376, 308, 271, 0, 318, 512, 450)
    c.filter = 'none'
    const red = c.createLinearGradient(0, 318, 0, 390)
    red.addColorStop(0, '#e55e6b')
    red.addColorStop(1, '#e55e6b00')
    c.fillStyle = red
    c.fillRect(0, 318, 512, 72)
    c.fillStyle = '#fff4df20'
    c.fillRect(0, 0, 512, 768)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#fffcdf'
    c.shadowColor = '#8e1927'
    c.shadowBlur = 7
    c.shadowOffsetY = 4
    c.font = '38px serif'
    c.fillStyle = '#ffe795'
    c.fillText('♪', 55, 83)
    c.fillText('♫', 438, 266)
    c.fillStyle = '#fffcdf'
    c.font = '700 25px Georgia,serif'
    c.fillText('M I T A K A', 256, 63)
    c.font = '900 71px serif'
    c.fillText('春の音楽市', 256, 138, 384)
    c.font = '800 28px Georgia,serif'
    c.fillText('SPRING  MELODIES', 256, 202, 368)
    c.font = '700 19px sans-serif'
    c.fillText('4.12 – 4.19   花と小鳥の演奏会', 256, 255, 330)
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
  }, sources)
  const image = join(mkdtempSync(join(tmpdir(), 'plaza-')), 'art.png')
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
    'src/demos/mitaka-station/assets/plaza.ktx2',
  ])
} finally {
  await browser.close()
}
