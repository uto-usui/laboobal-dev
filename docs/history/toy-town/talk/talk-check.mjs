// 使い方: node talk-check.mjs [ファイル名の一部 ...]  例: node talk-check.mjs shopper chat
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url))
const counts = JSON.parse(readFileSync(join(here, 'talk-counts.json'), 'utf8'))
const only = process.argv.slice(2)
const names = Object.keys(counts).filter((n) => !only.length || only.includes(n))
const banned = ['やあ', 'また来たね', 'この街は', 'なんだよ', 'してみて', '！！', '…………']
const errors = []
const warn = []
const seenPage = new Map()
for (const name of Object.keys(counts)) {
  const path = join(here, 'talk-copy', `${name}.json`)
  if (!existsSync(path)) { if (names.includes(name)) errors.push(`${name}: ファイルがない`); continue }
  let data
  try { data = JSON.parse(readFileSync(path, 'utf8')) } catch (e) { errors.push(`${name}: JSON の構文エラー ${e.message}`); continue }
  const mine = names.includes(name)
  const half = counts[name] / 2
  const want = { first: Math.round(half * 0.6), again: half - Math.round(half * 0.6) }
  const heads = new Map(), tails = new Map()
  for (const voice of ['a', 'b']) {
    if (!data[voice]) { if (mine) errors.push(`${name}: ${voice} がない`); continue }
    for (const kind of ['first', 'again']) {
      const list = data[voice][kind]
      if (!Array.isArray(list)) { if (mine) errors.push(`${name}.${voice}.${kind}: 配列でない`); continue }
      if (mine && list.length !== want[kind]) errors.push(`${name}.${voice}.${kind}: ${list.length} 件（${want[kind]} 件にする）`)
      list.forEach((talk, i) => {
        const at = `${name}.${voice}.${kind}[${i}]`
        if (!Array.isArray(talk) || talk.length < 1 || talk.length > 2) { if (mine) errors.push(`${at}: ページは 1〜2`); return }
        for (const page of talk) {
          if (typeof page !== 'string') { if (mine) errors.push(`${at}: 文字列でない`); continue }
          const len = [...page].length
          if (mine && (len < 1 || len > 32)) errors.push(`${at}: ${len} 字「${page}」`)
          if (mine && (/^\s|\s$|[\r\n\t]/.test(page))) errors.push(`${at}: 空白か改行「${page}」`)
          if (mine) for (const b of banned) if (page.includes(b)) warn.push(`${at}: 避ける語「${b}」「${page}」`)
          const prev = seenPage.get(page)
          if (prev && (mine || names.includes(prev.split('.')[0]))) errors.push(`${at}: 同じページが ${prev} にもある「${page}」`)
          else seenPage.set(page, at)
        }
        const first = [...talk[0]]
        const h = first.slice(0, 2).join(''), t = [...talk[talk.length - 1]].slice(-3).join('')
        heads.set(h, (heads.get(h) || 0) + 1)
        tails.set(t, (tails.get(t) || 0) + 1)
      })
    }
  }
  if (mine) {
    const total = counts[name]
    const topHead = [...heads].sort((x, y) => y[1] - x[1]).slice(0, 3)
    const topTail = [...tails].sort((x, y) => y[1] - x[1]).slice(0, 3)
    for (const [k, v] of topHead) if (v > total * 0.05 && v > 3) warn.push(`${name}: 書き出し「${k}」が ${v} 件`)
    for (const [k, v] of topTail) if (v > total * 0.12 && v > 4) warn.push(`${name}: 締め「${k}」が ${v} 件`)
  }
}
for (const e of errors) console.log('NG ' + e)
for (const w of warn) console.log('注意 ' + w)
console.log(`対象 ${names.length} ファイル、NG ${errors.length} 件、注意 ${warn.length} 件`)
process.exit(errors.length ? 1 : 0)
