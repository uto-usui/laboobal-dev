import * as T from 'three'
import { lantern } from './atrium-layout'

// 幅1 mの格子に静止物の反射率と発光を記録する。下層から順に x、y、z。
// 画面を動かしても光の計算が変わらないよう、駅舎を組み終えた時点で一度だけ解く。
const width = 264,
  rows = 18,
  depth = 64,
  size = width * rows * depth
const offsets = [1, -1, width, -width, width * rows, -width * rows]
const start = new T.Vector3(-132, -2, -32)
export const probeSize = new T.Vector3(width, rows, depth)
export const probeOrigin = start

export function bake() {
  const source = new Float32Array(size * 3)
  const matter = new Uint32Array(size)
  const light = new Float32Array(size * 3)
  const incoming = new Float32Array(size * 3)
  const color = new T.Color()
  function mark(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    emission = 0,
  ) {
    const a = Math.max(0, Math.floor(x - start.x - w / 2))
    const b = Math.max(0, Math.floor(y - start.y - h / 2))
    const c = Math.max(0, Math.floor(z - start.z - d / 2))
    const right = Math.min(width, Math.ceil(x - start.x + w / 2))
    const top = Math.min(rows, Math.ceil(y - start.y + h / 2))
    const end = Math.min(depth, Math.ceil(z - start.z + d / 2))
    color.setHex(tint)
    for (let k = c; k < end; k++)
      for (let j = b; j < top; j++)
        for (let i = a; i < right; i++) {
          const idx = i + width * (j + k * rows)
          if (emission) {
            source[3 * idx] += color.r * emission
            source[3 * idx + 1] += color.g * emission
            source[3 * idx + 2] += color.b * emission
          } else matter[idx] = tint || 1
        }
  }
  function sample(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number,
  ) {
    const lamp =
      tint === 0xfffbed ||
      tint === 0xf8efd3 ||
      tint === 0xffffeb ||
      tint === 0xfff5dc ||
      tint === 0xffefd3
    if (lamp) mark(x, y - 0.42, z, w, 0.01, d, 0xfff2dc, 2.1)
    else if (w * h * d > 0.26 || (w * d > 1 && h > 0.1))
      mark(x, y, z, w, h, d, tint)
  }
  function solve() {
    // 発光面の長さで重み付けし、同じセルに複数の輪が通る分も足す。
    for (const [inset, drop] of lantern.rings) {
      const radius = lantern.radius - inset - 0.09
      for (let j = 0; j < 96; j++) {
        const a = (j * Math.PI) / 48
        mark(
          lantern.x + radius * Math.cos(a),
          lantern.y - drop - 0.26,
          lantern.z + radius * Math.sin(a),
          0.012,
          0.012,
          0.012,
          0xffdefa,
          0.052 * radius,
        )
      }
    }
    for (const s of [-1, 1]) {
      mark(7, 8, 10.5 * s, 1, 2, 9, 0xffad63, 2.3)
      mark(-5, 12, -5 + 4.8 * s, 24, 1.7, 0.5, 0xc2e6ff, 1.8)
    }
    mark(-27, 8.9, 0, 1, 0.5, 15, 0xffefd8, 1.55)
    mark(-4, 8, -24, 0.5, 3, 2, 0xc2e6ff, 2.4)
    mark(-18, 7.8, -24, 6, 3, 2, 0xc2e6ff, 2.4)
    // 屋根の上と線路側から空の光を入れる。建物や床に当たると、その面の色だけを次の反射に残す。
    for (let k = 0; k < depth; k++)
      for (let i = 0; i < width; i++) {
        for (let j = rows - 1; j > 0; j--) {
          const idx = i + width * (j + k * rows)
          if (matter[idx]) break
          source[3 * idx] += 0.066
          source[3 * idx + 1] += 0.098
          source[3 * idx + 2] += 0.145
        }
      }
    for (let pass = 0; pass < 4; pass++) {
      incoming.fill(0)
      // 各方向とも光源側から走査し、空気中を直進した分と散乱した分を分ける。
      for (const step of offsets) {
        const stride = Math.abs(step)
        const length = stride === 1 ? width : stride === width ? rows : depth
        for (let base = 0; base < size; base += stride * length) {
          for (let j = 0; j < stride; j++) {
            let r = 0,
              g = 0,
              b = 0
            let idx = base + j + (step < 0 ? stride * (length - 1) : 0)
            for (let n = 0; n < length; n++, idx += step) {
              const p = idx * 3
              incoming[p] += r
              incoming[p + 1] += g
              incoming[p + 2] += b
              const transmit = matter[idx] ? 0 : 0.74
              r = r * transmit + source[p] + light[p]
              g = g * transmit + source[p + 1] + light[p + 1]
              b = b * transmit + source[p + 2] + light[p + 2]
            }
          }
        }
      }
      for (let i = 0; i < size; i++) {
        const p = 3 * i
        const value = matter[i]
        const weight = value ? 0.125 : 0.039
        light[p] = incoming[p] * weight * (value ? (value >> 16) / 255 : 1)
        light[p + 1] =
          incoming[p + 1] * weight * (value ? ((value >> 8) & 255) / 255 : 1)
        light[p + 2] =
          incoming[p + 2] * weight * (value ? (value & 255) / 255 : 1)
      }
    }
    const data = new Uint8Array(size * 4)
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < 3; j++) {
        const e = incoming[i * 3 + j] * 0.09 + source[i * 3 + j] * 0.21
        data[i * 4 + j] = Math.min(255, 255 * Math.sqrt(e))
      }
      data[i * 4 + 3] = matter[i] ? 255 : 0
    }
    const texture = new T.Data3DTexture(data, width, rows, depth)
    texture.format = T.RGBAFormat
    texture.minFilter = texture.magFilter = T.LinearFilter
    texture.needsUpdate = true
    return texture
  }
  return { sample, solve }
}
