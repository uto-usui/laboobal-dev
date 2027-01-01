import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { basename } from 'node:path'

export function checkLoad() {
  const value = loadavg()[0]
  if (value > 40)
    throw Error(
      `1 分の負荷が 40 を超えています。10 分後に再確認してください（${value}）`,
    )
  return value
}

export function load(includeProcesses = true) {
  const stats = execFileSync('ioreg', ['-r', '-d1', '-c', 'IOAccelerator'], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  })
  const devices = [
    ...stats.matchAll(/"Device Utilization %"\s*=\s*(\d+)/g),
  ].map((m) => Number(m[1]))
  if (!devices.length) throw Error('GPU の使用率を取得できませんでした')
  const top = includeProcesses
    ? execFileSync('ps', ['-Arcwww', '-o', 'pcpu=,comm='], {
        encoding: 'utf8',
      })
        .trim()
        .split('\n')
        .slice(0, 5)
        .map((line) => {
          const [, cpu, name] = line.match(/^\s*([\d.]+)\s+(.+)$/)
          return { cpu: Number(cpu), name: basename(name) }
        })
    : undefined
  return {
    at: new Date().toISOString(),
    gpuPercent: Math.max(...devices),
    cpuLoad1m: loadavg()[0],
    top,
  }
}

export function machine(browser) {
  const read = (command, ...args) =>
    execFileSync(command, args, { encoding: 'utf8' }).trim()
  return {
    model: read('sysctl', '-n', 'hw.model'),
    os: read('sw_vers', '-productVersion'),
    chrome: browser.version(),
    commit: read('git', 'rev-parse', 'HEAD'),
  }
}

export function fabrics() {
  return ['', 'trousers/'].map((folder) => {
    const path = new URL(
      `../../src/demos/mitaka-station/next/cloth/${folder}`,
      import.meta.url,
    )
    const read = (name) => readFileSync(new URL(name, path))
    const sha256 = (name) =>
      createHash('sha256').update(read(name)).digest('hex')
    return {
      garment: folder ? 'trousers' : 'outer',
      clips: JSON.parse(read('cloth.json')).clips.length,
      bin: sha256('cloth.bin.gzip'),
      json: sha256('cloth.json'),
    }
  })
}
