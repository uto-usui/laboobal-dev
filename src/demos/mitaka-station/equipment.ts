import * as T from 'three'
import { damp } from '../../shared/math'
import { gateLane, height } from './layout'
import type { Passenger } from './passengers'

// 比較用の画面は駅を先に組み立てる。デモ本体は乗客が動き始めた後に各区画が届く。
export function onModel(
  scene: T.Scene,
  name: string,
  connect: (root: T.Object3D) => void,
) {
  const model = scene.getObjectByName(name)
  if (model) return connect(model)
  function added({ child }: { child: T.Object3D | null }) {
    // ガラスの別描画で add が入れ子になると、three.js が共有するイベントの child が先に消える。
    const current = child ?? scene.getObjectByName(name)
    if (current?.name !== name) return
    scene.removeEventListener('childadded', added)
    connect(current)
  }
  scene.addEventListener('childadded', added)
}

// 羽根は改札を通る向きへ開く。差し替えたコマでも開き具合を引き継ぐ。
export function gateDoors(scene: T.Scene) {
  const material = new T.MeshStandardMaterial({ color: 0x147640 })
  const geometry = new T.BoxGeometry(0.075, 0.315, 0.3)
  const lanes = [-1, 1].map((direction) => {
    const z = direction * gateLane
    const doors = [-1, 1].map((side) => {
      const mesh = new T.Mesh(geometry, material)
      scene.add(mesh)
      return { mesh, side }
    })
    return {
      z,
      direction,
      doors,
      opened: 0,
      parts: [] as {
        mesh: T.InstancedMesh
        index: number
        closed: T.Matrix4
        side: number
      }[],
    }
  })
  const rotation = new T.Matrix4()
  const pose = new T.Matrix4()
  function turn(lane: (typeof lanes)[number]) {
    for (const { mesh, index, closed, side } of lane.parts) {
      rotation.makeRotationY(lane.direction * side * lane.opened * 1.49)
      mesh.setMatrixAt(index, pose.multiplyMatrices(closed, rotation))
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  onModel(scene, 'gates', (root) => {
    root.traverse((mesh) => {
      if (
        !(mesh instanceof T.InstancedMesh) ||
        !['WingIn', 'WingOut'].includes(mesh.userData.assembly)
      )
        return
      for (let index = 0; index < mesh.count; index++) {
        const closed = new T.Matrix4()
        mesh.getMatrixAt(index, closed)
        const z = closed.elements[14]
        const lane = lanes.find((entry) => Math.abs(z - entry.z) < 0.31)
        if (lane)
          lane.parts.push({ mesh, index, closed, side: Math.sign(z - lane.z) })
      }
    })
    for (const lane of lanes) {
      for (const { mesh } of lane.doors) mesh.removeFromParent()
      turn(lane)
    }
    geometry.dispose()
    material.dispose()
  })
  return (people: Pick<Passenger, 'x' | 'y' | 'z'>[], dt: number) => {
    for (const lane of lanes) {
      const open = people.some(
        (p) =>
          p.y === height &&
          Math.abs(p.z - lane.z) < 0.48 &&
          Math.abs(p.x + 28) < 1.35,
      )
      lane.opened = damp(lane.opened, open ? 1 : 0, 16, dt)
      for (const { mesh, side } of lane.doors) {
        if (!mesh.parent) continue
        mesh.scale.z = 1 - 0.96 * lane.opened
        mesh.position.set(
          -28,
          height + 0.57,
          lane.z + side * (0.3 - 0.15 * mesh.scale.z),
        )
      }
      turn(lane)
    }
  }
}
