import {
  Box3,
  BufferGeometry,
  MathUtils,
  Mesh,
  type Ray,
  Raycaster,
  Vector3,
} from 'three'
import {
  BASE_Y,
  CELL_SIZE,
  GRID_WIDTH,
  GRID_LENGTH,
  gridSample,
  HALF_WIDTH,
  HALF_LENGTH,
  MODEL_LENGTH,
} from './terrain'

export const pickGround = (
  ray: Ray,
  height: (x: number, z: number) => number,
  maxGround: number,
  limit = Infinity,
) => {
  const box = new Box3(
    new Vector3(-HALF_WIDTH, BASE_Y, -HALF_LENGTH),
    new Vector3(HALF_WIDTH, maxGround + 8, HALF_LENGTH),
  )
  const point = new Vector3()
  if (!ray.intersectBox(box, point)) return
  let above = point.y - height(point.x, point.z)
  const entry = point.distanceTo(ray.origin)
  if (entry > limit) return
  if (above < 0) return Number.isFinite(limit) ? point : undefined
  const start = point.clone()
  const step = CELL_SIZE / 2
  for (
    let length = step;
    length <= Math.min(MODEL_LENGTH * 2, limit - entry + step);
    length += step
  ) {
    point.copy(start).addScaledVector(ray.direction, length)
    if (!box.containsPoint(point)) return
    const delta = point.y - height(point.x, point.z)
    if (above >= 0 && delta <= 0) {
      let low = length - step
      let high = length
      // 描画と同じ双線形補間で、地表をまたいだ区間を絞る。
      for (let i = 0; i < 8; i++) {
        const middle = (low + high) / 2
        point.copy(start).addScaledVector(ray.direction, middle)
        if (point.y > height(point.x, point.z)) low = middle
        else high = middle
      }
      if (entry + high <= limit)
        return point.copy(start).addScaledVector(ray.direction, high)
      return
    }
    above = delta
  }
}

export const createTerrainPicker = (
  surface: BufferGeometry,
  ground: (x: number, z: number) => number,
  meshStep: number,
) => {
  // 描画側では頂点の高さをシェーダーで変えているため、当たり判定にも同じ三角形を用意する。
  const positions = surface.getAttribute('position').clone()
  for (let i = 0; i < positions.count; i++)
    positions.setY(i, ground(positions.getX(i), positions.getZ(i)))
  const mesh = new Mesh(
    new BufferGeometry()
      .setAttribute('position', positions)
      .setIndex(surface.getIndex()),
  )
  const raycaster = new Raycaster()
  const board = new Box3(
    new Vector3(-HALF_WIDTH, BASE_Y, -HALF_LENGTH),
    new Vector3(HALF_WIDTH, Infinity, HALF_LENGTH),
  )
  const edge = new Vector3()

  return (ray: Ray, field: Float32Array, includeWater: boolean) => {
    if (!ray.intersectBox(board, edge)) return
    const alongZ = Math.abs(edge.x) >= HALF_WIDTH - 1e-6
    const along = alongZ ? edge.z : edge.x
    const start = Math.floor(along / meshStep) * meshStep
    const wallTop = (offset: number) => {
      const x = alongZ ? edge.x : offset
      const z = alongZ ? offset : edge.z
      const depth = includeWater
        ? gridSample(field, GRID_WIDTH, GRID_LENGTH, x, z, 2)
        : 0
      return ground(x, z) + depth * MathUtils.smoothstep(depth, 0.015, 0.09)
    }
    // 手前の断面に隠れている地表には置かない。
    const cutTop = MathUtils.lerp(
      wallTop(start),
      wallTop(start + meshStep),
      (along - start) / meshStep,
    )
    if (edge.y < cutTop) return
    raycaster.ray.copy(ray)
    return raycaster.intersectObject(mesh, false)[0]?.point
  }
}
