import * as T from 'three'

export function character() {
  const root = new T.Group()
  const geometry = new T.BoxGeometry()
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
  ) {
    const obj = new T.Mesh(geometry, new T.MeshLambertMaterial({ color }))
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    root.add(obj)
    return obj
  }
  const jacket = 0x243754
  part(0, 1.12, 0, 0.43, 0.61, 0.28, jacket)
  part(0, 1.4, 0, 0.4, 0.12, 0.32, 0xe8dfce)
  part(0, 1.56, 0, 0.24, 0.28, 0.23, 0xbc805d)
  part(0, 1.66, -0.025, 0.27, 0.2, 0.25, 0x211d24)
  part(0, 1.14, -0.19, 0.36, 0.45, 0.21, 0xa94924)
  part(0, 1.22, -0.3, 0.36, 0.04, 0.03, 0x673528)
  const limbs = [-1, 1].map((s) => ({
    s,
    arm: part(0.27 * s, 1.12, 0, 0.12, 0.57, 0.17, jacket),
    leg: part(0.11 * s, 0.45, 0, 0.18, 0.83, 0.2, 0x373947),
    shoe: part(0.11 * s, 0.07, 0.04, 0.18, 0.12, 0.29, 0xeae1cd),
  }))
  function pose(phase: number, stride: number) {
    for (const { s, arm, leg, shoe } of limbs) {
      const angle = stride * s * Math.sin(phase)
      leg.rotation.x = angle
      leg.position.z = -0.41 * Math.sin(angle)
      leg.position.y = 0.86 - 0.41 * Math.cos(angle)
      shoe.position.z = 0.04 - 0.8 * Math.sin(angle)
      shoe.position.y = 0.07 + 0.8 * (1 - Math.cos(angle))
      arm.rotation.x = -angle
      arm.position.z = 0.29 * Math.sin(angle)
    }
  }
  return { root, pose }
}
