import * as THREE from 'three'
import {
  BASE_Y,
  CELL_SIZE,
  GRID_WIDTH,
  GRID_LENGTH,
  HALF_WIDTH,
  HALF_LENGTH,
  type createTerrain,
} from './terrain'

export const createBoardFraming = (
  camera: THREE.PerspectiveCamera,
  terrain: ReturnType<typeof createTerrain>,
) => {
  const envelope: THREE.Vector3[] = []
  const tile = 8
  for (let row = 0; row < GRID_LENGTH; row += tile) {
    for (let col = 0; col < GRID_WIDTH; col += tile) {
      let top = BASE_Y
      // 隣の標本を含め、タイルの境で補間される地表と水面を包む。
      for (
        let r = Math.max(row - 1, 0);
        r <= Math.min(row + tile, GRID_LENGTH - 1);
        r++
      ) {
        for (
          let c = Math.max(col - 1, 0);
          c <= Math.min(col + tile, GRID_WIDTH - 1);
          c++
        ) {
          const i = r * GRID_WIDTH + c
          const ground = terrain.height[i]
          top = Math.max(top, ground + Math.max(4, terrain.slopeLook[i * 4]))
        }
      }
      for (const x of [col, col + tile]) {
        for (const z of [row, row + tile]) {
          envelope.push(
            new THREE.Vector3(
              x * CELL_SIZE - HALF_WIDTH,
              top,
              z * CELL_SIZE - HALF_LENGTH,
            ),
          )
        }
      }
    }
  }
  for (const x of [-HALF_WIDTH, HALF_WIDTH]) {
    for (const z of [-HALF_LENGTH, HALF_LENGTH])
      envelope.push(new THREE.Vector3(x, BASE_Y, z))
  }

  const previous = new THREE.Vector2(Infinity, Infinity)
  const direction = new THREE.Vector3()
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const target = new THREE.Vector3()
  const panelSlope = 0.55
  let fitX = 0
  let fitY = 0
  let panelEdge = 0
  let panelRoom = 0

  const resize = (
    width: number,
    height: number,
    panelRight: number,
    panelTop: number,
  ) => {
    camera.aspect = width / height
    const pixel =
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / (height / 2)
    fitX = pixel * Math.max(width / 2 - 16, width * 0.45)
    fitY = pixel * Math.max(height / 2 - 24, height * 0.4)
    // 板の手前側の辺に近い傾きで、パネルの右上を通る境界を引く。
    panelEdge =
      pixel *
      (height / 2 -
        (panelTop - 12) +
        panelSlope * (panelRight + 12 - width / 2))
    panelRoom = panelRight > 0 ? fitY + panelSlope * fitX - panelEdge : 0
    previous.set(Infinity, Infinity)
  }

  const place = (x: number, y: number) => {
    if (Math.abs(previous.x - x) + Math.abs(previous.y - y) < 0.0001) return
    previous.set(x, y)
    // 下流の端から、流れを斜めにさかのぼる向きに見る。
    const azimuth = THREE.MathUtils.degToRad(35 + 14 * x)
    const elevation = THREE.MathUtils.degToRad(36 + 7 * y)
    direction.set(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation),
    )
    right.crossVectors(camera.up, direction).normalize()
    up.crossVectors(direction, right)
    // 板の各点を視錐台に収めるために必要な距離を、左右と上下の面から求める。
    let left = Infinity
    let rightEdge = -Infinity
    let bottom = Infinity
    let top = -Infinity
    let panel = Infinity
    let nearest = -Infinity
    for (const corner of envelope) {
      const depth = corner.dot(direction)
      const side = corner.dot(right)
      const height = corner.dot(up)
      left = Math.min(left, side - fitX * depth)
      rightEdge = Math.max(rightEdge, side + fitX * depth)
      bottom = Math.min(bottom, height - fitY * depth)
      top = Math.max(top, height + fitY * depth)
      if (panelRoom > 0)
        panel = Math.min(panel, height + panelSlope * side + panelEdge * depth)
      nearest = Math.max(nearest, depth)
    }
    const distance = Math.max(
      (rightEdge - left) / (2 * fitX),
      (top - bottom) / (2 * fitY),
      panelRoom > 0 ? (top + panelSlope * rightEdge - panel) / panelRoom : 0,
      nearest + camera.near,
    )
    const centerX = (left + rightEdge) / 2
    const centerY = (bottom + top) / 2
    let panelOverlap = Math.max(
      0,
      centerY + panelSlope * centerX - panel + panelEdge * distance,
    )
    // 上下の余裕だけでパネルを避けられない分は、板を右へ寄せる。
    const shiftUp = Math.min(
      panelOverlap,
      Math.max(0, centerY - (top - fitY * distance)),
    )
    panelOverlap -= shiftUp
    target
      .copy(right)
      .multiplyScalar(centerX - panelOverlap / panelSlope)
      .addScaledVector(up, centerY - shiftUp)
    camera.position.copy(target).addScaledVector(direction, distance)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
  }

  return { resize, place }
}
