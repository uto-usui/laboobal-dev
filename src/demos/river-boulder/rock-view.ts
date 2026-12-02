import * as THREE from 'three'
import { type Boulder, MAX_BOULDERS } from './boulders'
import { boulderFragment, boulderVertex } from './shaders/boulder'

const createRockShape = () => {
  const outline = new THREE.Shape([
    new THREE.Vector2(-0.88, -0.17),
    new THREE.Vector2(-0.42, -0.63),
    new THREE.Vector2(0.47, -0.55),
    new THREE.Vector2(0.79, -0.14),
    new THREE.Vector2(0.41, 0.68),
    new THREE.Vector2(-0.55, 0.43),
  ])
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: 0.94,
    bevelSize: 0.17,
    bevelThickness: 0.16,
    bevelSegments: 3,
  })
  geometry.translate(0, 0, -0.47)
  geometry.rotateX(-Math.PI / 2)
  const vertices = geometry.getAttribute('position')
  // 上面を片側へ寄せて傾け、割れた面と丸い稜線が残るようにする。
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i)
    const x = vertices.getX(i) * (0.96 - 0.53 * y)
    const z = vertices.getZ(i) * (0.96 - 0.39 * y)
    vertices.setXYZ(i, x + 0.35 * y, y + 0.23 * x - 0.19 * z, z + 0.19 * y)
  }
  // 横から測る最大の直径を 2 にそろえ、物理半径をそのまま倍率に使う。
  let diameter = 0
  for (let i = 0; i < vertices.count; i++) {
    for (let j = i + 1; j < vertices.count; j++) {
      const dx = vertices.getX(i) - vertices.getX(j)
      const dz = vertices.getZ(i) - vertices.getZ(j)
      diameter = Math.max(diameter, dx * dx + dz * dz)
    }
  }
  const unitScale = 2 / Math.sqrt(diameter)
  geometry.scale(unitScale, unitScale, unitScale)
  geometry.computeVertexNormals()
  return geometry
}

const geometry = createRockShape()
const vertices = geometry.getAttribute('position')
// 回転しても板からはみ出さないよう、中心から最も遠い頂点までを収める。
export const rockEdgeScale = (() => {
  let extent = 1
  for (let i = 0; i < vertices.count; i++)
    extent = Math.max(
      extent,
      Math.hypot(vertices.getX(i), vertices.getY(i), vertices.getZ(i)),
    )
  return extent
})()

export const createRockView = (
  scene: THREE.Scene,
  uniforms: THREE.ShaderMaterial['uniforms'],
  rocks: Boulder[],
  slopeOffset: (x: number, z: number) => number,
) => {
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: boulderVertex,
    fragmentShader: boulderFragment,
  })
  const mesh = new THREE.InstancedMesh(geometry, material, MAX_BOULDERS)
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  scene.add(mesh)
  const transform = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const localUp = new THREE.Quaternion()
  const up = new THREE.Vector3()

  const draw = (visible: boolean) => {
    mesh.visible = visible
    if (!visible) return
    mesh.count = rocks.length
    for (const rock of rocks) {
      // 球の接点の高さに描画用の底を合わせ、平たい岩が宙に浮くのを防ぐ。
      up.set(0, 1, 0).applyQuaternion(localUp.copy(rock.rotation).invert())
      let bottom = Infinity
      for (let i = 0; i < vertices.count; i++) {
        bottom = Math.min(
          bottom,
          vertices.getX(i) * up.x +
            vertices.getY(i) * up.y +
            vertices.getZ(i) * up.z,
        )
      }
      position.set(
        rock.x,
        rock.y - (1 + bottom) * rock.radius + slopeOffset(rock.x, rock.z),
        rock.z,
      )
      scale.setScalar(rock.radius)
      mesh.setMatrixAt(
        rock.id,
        transform.compose(position, rock.rotation, scale),
      )
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  const raycaster = new THREE.Raycaster()
  const pick = (ray: THREE.Ray) => {
    if (!mesh.visible) return
    raycaster.ray.copy(ray)
    mesh.computeBoundingSphere()
    const hit = raycaster.intersectObject(mesh)[0]
    if (hit?.instanceId !== undefined)
      return { rock: rocks[hit.instanceId], distance: hit.distance }
  }
  return { draw, pick }
}
