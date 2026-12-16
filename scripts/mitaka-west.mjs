// 店の札と北側の掲示を同じシートに収める。商品、価格、広告は架空の例。
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const sources = ['deli', 'outings'].map(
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
  const { url, rects } = await page.evaluate(async (sources) => {
    const [deli, outings] = await Promise.all(
      sources.map(async (source) => {
        const image = new Image()
        image.src = source
        await image.decode()
        return image
      }),
    )
    const canvas = document.createElement('canvas')
    canvas.width = 1536
    canvas.height = 1536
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
    function rect(x, y, w, h, color) {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    function view(i, x, y, w, h) {
      c.drawImage(
        outings,
        4 + (i % 2) * 448,
        4 + Math.floor(i / 2) * 672,
        440,
        664,
        x,
        y,
        w,
        h,
      )
    }
    function dish(i, x, y, size) {
      c.drawImage(
        deli,
        3 + (i % 2) * 320,
        3 + Math.floor(i / 2) * 320,
        314,
        314,
        x,
        y,
        size,
        size,
      )
    }
    // 北壁の電照広告。読む距離があるため、見出しの帯と下段の開催要項を分ける。
    tile('ad0', 0, 0, 512, 184, '#eefaff', () => {
      view(0, 361, 0, 151, 184)
      rect(0, 9, 356, 115, '#005923')
      c.strokeStyle = '#c4ff5b'
      c.lineWidth = 4
      c.strokeRect(5, 11, 345, 109)
      rect(6, 16, 292, 56, '#004519')
      text('春の親子教室', 169, 43, 49, 305, '#fff573')
      text('野の花を探して、描いてみよう', 177, 92, 22, 323, white)
      circle(360, 55, 42, white)
      text('全 4 回', 360, 55, 20, 75, '#c62043')
      text('小学生と保護者対象　｜　土曜 午前', 164, 148, 21, 307, '#00672a')
      rect(318, 130, 183, 37, '#1971aa')
      text('緑のアトリエ　受付中', 410, 149, 16, 172, white)
      text(
        '画材貸出あり　　各回 15 組まで　　見学は無料です',
        236,
        174,
        12,
        459,
        '#293559',
      )
    })
    tile('ad1', 512, 0, 512, 184, '#df4273', () => {
      view(3, 0, 0, 112, 184)
      rect(107, 0, 405, 119, '#d00042')
      rect(115, 6, 386, 3, white)
      text('水辺の音楽祭', 307, 48, 54, 367, white, 'serif')
      rect(125, 73, 244, 3, '#ffeeb8')
      text('湖畔で聴く  春の室内楽', 248, 95, 25, 257, '#fff6b2')
      rect(111, 120, 401, 55, '#fff065')
      text('4.19', 185, 148, 43, 119, '#bd1659')
      text('昼と夕方の２公演　予約受付中', 365, 149, 19, 228, '#562254')
      rect(384, 76, 113, 36, white)
      text('入場無料', 440, 94, 21, 105, '#bd1659')
    })
    tile('ad2', 1024, 0, 512, 184, '#f5f6ff', () => {
      rect(4, 4, 504, 147, '#d5001f')
      rect(30, 65, 452, 3, '#ffd2d7')
      c.strokeStyle = '#ff9baf'
      c.lineWidth = 3
      c.strokeRect(13, 13, 486, 128)
      text('沿線の菓子まつり', 256, 43, 46, 459, white)
      text('朝の焼き菓子市', 117, 90, 26, 190, '#fff8cd')
      text('駅前広場　午前８時から', 115, 121, 15, 185, white)
      c.drawImage(outings, 452, 138, 440, 318, 218, 69, 86, 67)
      text('４月の週末開催', 400, 91, 26, 173, white)
      text('毎週かわる  お楽しみセット', 402, 123, 14, 179, white)
      text(
        '各日売り切れ次第終了   ｜   出店予定は会場の案内板をご覧ください',
        256,
        164,
        13,
        481,
        '#122945',
      )
    })
    tile('screen', 0, 192, 512, 288, '#187bd6', () => {
      rect(11, 10, 490, 268, '#54a2ef')
      rect(129, 84, 254, 49, '#b8dcff')
      text('お荷物のお預け', 235, 109, 24, 178, '#103678')
      rect(60, 232, 392, 2, '#215487')
      rect(330, 92, 43, 33, '#f68b20')
      text('▶', 351, 108, 18, 32, white)
      rect(130, 137, 253, 3, '#123183')
      text('空いている扉を選んでください', 253, 169, 14, 390, '#1f4672')
      text('Choose an available locker', 256, 193, 10, 401, '#24548d')
      for (let i = 0; i < 5; i++)
        rect(
          144 + i * 48,
          215,
          37,
          13,
          ['#f49b2f', '#378689', '#ac3580', '#3374c1', '#1661b8'][i],
        )
      text(
        'ご利用案内　　　料金　　　お問い合わせ　　　言語',
        256,
        254,
        11,
        439,
        '#154784',
      )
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
      '栗ときのこ',
      '春のおこわ',
      '竹の子の重',
      '炭火の串焼き',
      '若鶏の唐揚げ',
    ].entries()) {
      const accent = ['#924b21', '#b71852', '#276653', '#ffe6a9', '#924329'][i]
      tile(
        `panel${i}`,
        i * 240,
        480,
        240,
        360,
        ['#ffdf9b', '#06cedf', '#a6e9f4', '#241714', '#f7d8ba'][i],
        () => {
          if (i === 3) {
            c.filter = 'saturate(44%) brightness(1.08) contrast(1.29)'
            dish(3, 6, -32, 237)
            c.save()
            c.beginPath()
            c.moveTo(0, 170)
            c.lineTo(240, 214)
            c.lineTo(240, 360)
            c.lineTo(0, 360)
            c.clip()
            dish(4, -8, 142, 256)
            c.restore()
            c.filter = 'none'
            rect(0, 0, 240, 360, '#dfe7ff24')
            for (const [x, y, title, price] of [
              [39, 65, '串焼き', '２本 480円'],
              [201, 247, '唐揚げ', '100g 380円'],
            ]) {
              rect(x - 34, y - 63, 68, 154, '#161217dc')
              const left = x < 120
              const copy = left
                ? 'たれを絡めて炭火でじっくり'
                : '香ばしい衣に包んだ若鶏'
              for (const [j, letter] of Array.from(copy).entries())
                text(letter, x + (left ? -27 : 27), y - 55 + 9 * j, 9, 9, white)
              rect(x + (left ? -20 : 19), y - 57, 1, 110, '#fff1db')
              for (const [j, letter] of Array.from(title).entries())
                text(
                  letter,
                  x + (left ? 7 : -7),
                  y - 40 + 40 * j,
                  39,
                  46,
                  white,
                  'serif',
                )
              text(price, x, y + 69, 14, 64, '#ffe7bb')
            }
            rect(73, 160, 154, 28, '#402930')
            text('炭火の香りと揚げたての味', 150, 175, 12, 145, white)
            rect(6, 327, 146, 24, '#241c20ae')
            text('表示価格は税込です', 77, 340, 13, 133, white)
            return
          }
          text(
            [
              '山里の香り',
              '季節限定',
              '春の味覚',
              '香ばしいたれ',
              '店内仕込み',
            ][i],
            120,
            24,
            16,
            212,
            accent,
          )
          text(name, 120, 60, 32, 220, accent, 'serif')
          if (i === 4) rect(17, 9, 42, 59, '#99251b')
          if (i === 4) text('新', 38, 36, 32, 32, white)
          dish(i, 12, 85, 216)
          rect(12, 83, 216, 5, accent)
          rect(9, 215, 100, 24, '#a12836')
          text('本日限定', 59, 227, 17, 94, white)
          rect(12, 238, 216, 49, '#f9f5eae0')
          text(
            [
              '里山の実り',
              '彩りをひと折りに',
              '国産の竹の子',
              '香ばしく焼き上げました',
              '揚げたてをどうぞ',
            ][i],
            120,
            263,
            16,
            201,
            ink,
          )
          rect(0, 287, 240, 73, i === 1 ? '#a2f8ff' : '#fff8e8')
          text(
            [
              '一折　680円',
              '一折　720円',
              '一折　790円',
              '２本　480円',
              '100 g　380円',
            ][i],
            120,
            310,
            23,
            210,
            accent,
          )
          text('税込価格　　写真はイメージです', 120, 338, 12, 209, ink)
          if (i === 1) {
            circle(191, 251, 33, '#e82e60')
            text('四月', 191, 250, 20, 54, white)
          }
        },
      )
    }
    // 西階段と北の掲示。踊り場の横長の枠には、同じ催事の横組みを用意する。
    tile('ride', 960, 1024, 576, 174, '#1266c4', () => {
      c.drawImage(outings, 4, 881, 439, 455, 0, 0, 192, 174)
      c.drawImage(outings, 452, 767, 440, 555, 192, 0, 125, 174)
      c.fillStyle = '#f8ffff35'
      c.fillRect(0, 0, 307, 174)
      rect(307, 0, 269, 174, '#165eb9')
      rect(315, 7, 251, 60, '#083583')
      c.strokeStyle = '#d6edff'
      c.lineWidth = 2
      c.strokeRect(313, 6, 255, 133)
      rect(15, 11, 151, 30, '#fff8dfef')
      text('新緑をめぐる旅', 90, 26, 18, 137, '#112e61')
      rect(11, 132, 277, 31, '#143c77da')
      text('湖畔の道と春の並木を訪ねて', 149, 148, 16, 259, white)
      text('春の自転車旅', 443, 42, 38, 238, white)
      text('4.26', 385, 107, 56, 125, white)
      rect(468, 75, 91, 33, '#ed7626')
      text('日帰り', 514, 93, 21, 89, '#ffe488')
      text('先着 40 名', 514, 118, 15, 87, white)
      rect(308, 142, 268, 32, '#f9a32f')
      text('湖畔を走る  一日体験　参加受付中', 440, 158, 15, 249, ink)
    })
    for (let i = 0; i < 4; i++) {
      tile(`stair${i}`, i * 240, 1024, 240, 366, '#fffdf8', () => {
        c.filter =
          i === 0
            ? 'saturate(140%)'
            : i === 2
              ? 'saturate(52%)'
              : 'saturate(84%)'
        view(i, 9, 10, 222, 252)
        c.filter = 'none'
        rect(9, 10, 222, 252, '#fffbef12')
        if (i === 3) {
          rect(9, 20, 222, 45, '#126c90')
          text('音楽と湖の旅', 120, 43, 22, 195, white)
          rect(9, 220, 222, 42, '#1e6281')
          text('４月 19 日　湖畔の広場', 120, 242, 15, 195, white)
        }
        if (i === 0 || i === 2) {
          rect(18, 194, 204, 54, i === 0 ? '#0845a0' : '#658099')
          if (i === 0) {
            rect(7, 8, 226, 48, '#0b639b')
            text('みどりの季節', 120, 32, 24, 200, white)
            rect(8, 250, 224, 8, '#216000')
          }
          text('４月限定  早春の小旅行', 120, 222, 17, 179, white)
        }
        const color = ['#3f7750', '#833f37', '#26446e', '#245a66'][i]
        text(
          ['花の丘へ', '苺の休日', '風と走る', '春の湖畔'][i],
          120,
          291,
          36,
          215,
          color,
          'serif',
        )
        text(
          [
            '花を訪ねる散歩道',
            '沿線のお菓子展',
            '自転車の試乗会',
            '水辺の音楽祭',
          ][i],
          120,
          327,
          18,
          211,
          color,
        )
        text('４月開催  ｜  沿線くらしの会', 120, 349, 12, 199, ink)
      })
      tile(`flyer${i}`, i * 132, 1392, 128, 144, '#f2f8ff', () => {
        view(i, 5, 5, 118, 97)
        rect(1, 0, 126, 30, ['#00705a', '#9a203a', '#213869', '#782534'][i])
        text('４月号', 64, 15, 22, 100, white)
        rect(5, 83, 118, 4, ink)
        rect(3, 87, 122, 29, ['#336654', '#e16d55', '#336bb8', '#903459'][i])
        text(
          ['花の地図', '菓子の市', '春の小旅', '野外音楽'][i],
          64,
          100,
          23,
          110,
          white,
        )
        text('ご自由にどうぞ', 64, 129, 13, 116, ink)
      })
    }
    // 価格札の下の余白に横長の串焼きのポスターを収める。
    tile('grill', 528, 1392, 220, 144, '#2b1f20', () => {
      dish(3, 69, -26, 164)
      rect(0, 0, 90, 144, '#241c20ec')
      text('炭火焼', 44, 29, 23, 79, white, 'serif')
      text('もも・ねぎ', 44, 60, 13, 81, '#ffe5b3')
      text('２本 480円', 45, 99, 17, 81, white)
      text('税込 ・ 数量限定', 45, 126, 10, 80, white)
    })
    tile('event', 960, 1206, 223, 320, '#0033b8', () => {
      view(2, 10, 61, 203, 175)
      text('春の自転車旅', 111, 32, 28, 203, white)
      rect(4, 211, 215, 41, '#bc0021')
      text('４月 26 日　参加受付中', 110, 232, 17, 206, white)
      text('湖畔を走ろう', 112, 278, 28, 196, '#ffe57a')
      text('現地集合  ｜  先着 40 名', 110, 307, 15, 198, white)
    })
    tile('riceList', 1188, 1206, 223, 320, '#fff0d7', () => {
      rect(4, 4, 215, 46, '#6a2632')
      text('季節のお品書き', 111, 26, 26, 208, white)
      for (let i = 0; i < 3; i++) {
        const y = 60 + i * 81
        dish(i, 9, y, 70)
        c.strokeStyle = '#653d29'
        c.lineWidth = 3
        c.strokeRect(9, y, 70, 70)
        rect(83, y + 4, 126, 26, '#663030')
        text(
          ['栗ときのこ', '春のおこわ', '竹の子の重'][i],
          140,
          y + 18,
          18,
          120,
          white,
          'serif',
        )
        text(['680 円', '720 円', '790 円'][i], 140, y + 45, 22, 114, '#91222f')
        rect(86, y + 64, 126, 2, ink)
      }
      text('税込価格  ｜  数量限定', 110, 307, 13, 199, ink)
    })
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
      tile(`path${i}`, i * 176, 848, 176, 104, white, () => {
        text(name, 88, 43, 53, 155, i === 2 ? ink : '#a61a35')
        text(['ENTRANCE', 'EXIT', 'KEEP RIGHT'][i], 88, 84, 15, 151, ink)
      })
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
      tile(`price${i}`, 536 + i * 90, 848, 88, 172, '#f1e7ce', () => {
        rect(3, 4, 82, 22, i < 4 ? '#2b211d' : '#b41321')
        text(i < 4 ? '串焼き' : 'おすすめ', 44, 15, 14, 73, white)
        rect(10, 127, 68, 3, '#8c320f')
        c.strokeStyle = i < 4 ? '#392311' : '#b71e24'
        c.lineWidth = 3
        c.strokeRect(3, 3, 82, 166)
        Array.from(name).forEach((v, k) => text(v, 44, 40 + k * 23, 24, 56))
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
      text('荷物を入れて扉を閉めます', 178, 87, 20, 311, ink)
      text('画面で番号をお選びください', 178, 119, 19, 314, ink)
      text('ご利用後はお忘れ物にご注意ください', 178, 146, 13, 306, '#25608a')
    })
    // 折箱の帯とパックの白いシールは案内札の下の余白を共有する。
    for (const [i, [item, price]] of [
      ['香ばし唐揚げ', 480],
      ['鶏の照り焼き', 630],
      ['山椒つくね', 265],
      ['若鶏重', 810],
      ['豆おこわ', 520],
    ].entries()) {
      tile(`sticker${i}`, i * 105, 954, 104, 70, '#fff3db', () => {
        rect(3, 3, 98, 6, i % 2 ? '#94201a' : '#c58020')
        text(item, 52, 16, 13, 94)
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
  }, sources)
  const dest = 'src/demos/mitaka-station/assets/west-print'
  const image = join(mkdtempSync(join(tmpdir(), 'print-')), 'sheet.png')
  writeFileSync(image, Buffer.from(url.split(',')[1], 'base64'))
  writeFileSync(`${dest}.json`, `${JSON.stringify(rects, null, 2)}\n`)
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
    `${dest}.ktx2`,
  ])
} finally {
  await browser.close()
}
