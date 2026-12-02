import * as THREE from 'three'
import { HILL_SUN } from './shaders/lighting'
import {
  CELL_SIZE,
  GRID_LENGTH,
  GRID_WIDTH,
  gridSample,
  HALF_LENGTH,
  HALF_WIDTH,
  type createTerrain,
} from './terrain'

export const createGroundLook = (terrain: ReturnType<typeof createTerrain>) => {
  const height = terrain.height.map(
    (value, i) => value + terrain.slopeLook[i * 4],
  )
  const data = new Uint16Array(height.length * 4)
  const heightAt = (col: number, row: number) => height[row * GRID_WIDTH + col]
  const [sunX, sunY, sunZ] = HILL_SUN
  const { smoothstep } = THREE.MathUtils
  const { toHalfFloat } = THREE.DataUtils

  // 地形と光源は固定なので、描画用の勾配と日陰を先に求めておく。
  const sunVisibility = (x: number, z: number, y: number) => {
    let horizon = -1
    let distance = 1.8
    for (let i = 0; i < 8; i++) {
      const px = x + sunX * distance
      const pz = z + sunZ * distance
      if (Math.abs(px) > HALF_WIDTH || Math.abs(pz) > HALF_LENGTH) break
      const ground = gridSample(height, GRID_WIDTH, GRID_LENGTH, px, pz, 0, 1)
      horizon = Math.max(horizon, (ground - y - 0.22) / distance)
      distance *= 1.44
    }
    return 1 - smoothstep(horizon, sunY - 0.18, sunY + 0.12)
  }

  for (let row = 0; row < GRID_LENGTH; row++) {
    const back = Math.max(0, row - 1)
    const front = Math.min(row + 1, GRID_LENGTH - 1)
    const z = (row + 0.5) * CELL_SIZE - HALF_LENGTH
    for (let col = 0; col < GRID_WIDTH; col++) {
      const left = Math.max(0, col - 1)
      const right = Math.min(col + 1, GRID_WIDTH - 1)
      const x = (col + 0.5) * CELL_SIZE - HALF_WIDTH
      const i = row * GRID_WIDTH + col
      const dx =
        (heightAt(right, row) - heightAt(left, row)) /
        ((right - left) * CELL_SIZE)
      const dz =
        (heightAt(col, front) - heightAt(col, back)) /
        ((front - back) * CELL_SIZE)
      data[i * 4] = toHalfFloat(dx)
      data[i * 4 + 1] = toHalfFloat(dz)
      data[i * 4 + 2] = toHalfFloat(terrain.cover[i * 2])
      data[i * 4 + 3] = toHalfFloat(sunVisibility(x, z, height[i]))
    }
  }
  const texture = new THREE.DataTexture(
    data,
    GRID_WIDTH,
    GRID_LENGTH,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
  )
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}
