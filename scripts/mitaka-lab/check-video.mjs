import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export function verifyFrames({ job, ticks }, { streams, frames }, checksums) {
  const fps = job.fps ?? 60
  const skip = Math.round((job.skip ?? 0) * fps)
  const expected = Math.round(job.total * fps) - skip
  if (
    !expected ||
    [ticks, frames, checksums].some((frames) => frames.length !== expected)
  )
    throw Error(`${job.name} のコマ数が ${expected} と一致しません`)
  const [{ time_base: base, duration_ts: duration, width, height }] = streams
  if (width !== job.size[0] || height !== job.size[1])
    throw Error('動画の大きさが指定と違います')
  const [n, d] = base.split('/').map(Number)
  if (duration * n * fps !== expected * d)
    throw Error('動画の長さが指定と違います')
  for (let i = 0; i < expected; i++) {
    if (ticks[i] * fps !== (skip + i + 1) * 60)
      throw Error(`撮影時の ${i + 1} コマ目が指定時刻と違います`)
    if (frames[i].best_effort_timestamp * n * fps !== i * d)
      throw Error(`動画の ${i + 1} コマ目の表示時刻が指定と違います`)
    if (i && checksums[i] === checksums[i - 1])
      throw Error(`動画の ${i} と ${i + 1} コマ目が同じ画像です`)
  }
  return { name: job.name, frames: expected, fps, seconds: expected / fps }
}

export function checkVideo(
  path,
  record = path.replace(/\.mp4$/, '.frames.json'),
) {
  const log = JSON.parse(readFileSync(record, 'utf8'))
  const info = JSON.parse(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-threads',
      '1',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=time_base,duration_ts,width,height:frame=best_effort_timestamp',
      '-of',
      'json',
      path,
    ]),
  )
  const raw = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-threads',
      '1',
      '-i',
      path,
      '-map',
      '0:v:0',
      '-fps_mode',
      'passthrough',
      '-threads',
      '1',
      '-f',
      'framecrc',
      '-',
    ],
    { encoding: 'utf8' },
  )
  const checksums = raw
    .split('\n')
    .filter((line) => /^0,/.test(line))
    .map((line) => line.split(',')[5].trim())
  return verifyFrames(log, info, checksums)
}

if (import.meta.main) {
  const paths = process.argv.slice(2)
  if (!paths.length) throw Error('検査する MP4 を指定してください')
  for (const path of paths) console.log(path, checkVideo(path))
}
