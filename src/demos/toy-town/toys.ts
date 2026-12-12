import { Quaternion, Vector2, Vector3 } from 'three'
import type { Models } from './models'
import type { Block } from './street'
import type { Play } from './sound'
import type { Town } from './town'

type ToyKind = 'cone' | 'parcel' | 'pin' | 'sign' | 'mat'
function toy(kind: ToyKind, x: number, z: number) {
  return {
    kind,
    x,
    z,
    vx: 0,
    vz: 0,
    angle: 0,
    spin: 0,
    direction: 0,
    bounce: 0,
    rise: 0,
    touching: false,
  }
}
export type Toy = ReturnType<typeof toy>

export function toys(i: number, j: number, n: number) {
  const items: Toy[] = []
  const opening = i === -1 && j === -1
  if (opening || n % 3 === 0) items.push(toy('sign', 4.42, 4.36))
  if ((i === -1 && j === 0) || n % 7 === 2) items.push(toy('mat', 4.1, -4.26))
  const kind = opening
    ? 0
    : i === 0 && j === -1
      ? 1
      : i === 0 && j === 0
        ? 2
        : (n >>> 9) % 6
  if (kind === 0)
    for (let k = 0; k < 3; k++) items.push(toy('cone', 4.8, -1.86 + k * 0.96))
  if (kind === 1)
    for (let k = 0; k < 3; k++)
      items.push(toy('pin', k === 1 ? -3.9 : -4.64, -0.96 + (k - 1) * 0.52))
  if (kind === 2)
    for (let k = 0; k < 2; k++)
      items.push(toy('parcel', -1.21 + k * 0.97, -4.36 + 0.32 * k))
  return items
}
const here = new Vector2()
const axis = new Vector3()
const tilt = new Quaternion()

export function strike(
  t: Toy,
  x: number,
  z: number,
  r: number,
  feet: number,
  play: Play,
  reduced: boolean,
) {
  const dx = t.x - x,
    dz = t.z - z
  const d = Math.hypot(dx, dz)
  if (t.kind === 'mat') return false
  const sign = t.kind === 'sign'
  const radius = t.kind === 'parcel' ? 0.48 : sign ? 0.21 : 0.32
  const top = sign
    ? 2.35
    : t.kind === 'parcel'
      ? 0.87
      : t.angle > 1
        ? 0.51
        : 1.06
  const close = d < radius + r + 0.025 && feet < top
  if (close && !t.touching) {
    play(sign ? 'bell' : 'fall')
    t.direction = Math.atan2(dx, dz)
    if (sign) t.spin = reduced ? 0 : 4
    else {
      const force = t.kind === 'parcel' ? 3.3 : 5.4
      t.vx = force * Math.sin(t.direction)
      t.vz = force * Math.cos(t.direction)
      t.spin = 6.5
      t.rise = 1.9
    }
  }
  t.touching = close
  return close ? radius : 0
}

export function tumble(t: Toy, b: Block, town: Town, dt: number) {
  if (t.kind === 'mat') return
  if (t.kind === 'sign') {
    t.spin -= dt * (t.angle * 92 + t.spin * 7)
    t.angle += t.spin * dt
    if (Math.abs(t.angle) + Math.abs(t.spin) < 0.003) t.angle = t.spin = 0
    return
  }
  if (!t.rise && !t.vx && !t.vz && !t.spin) return
  t.rise -= 16 * dt
  t.bounce += dt * t.rise
  if (t.bounce <= 0) {
    t.bounce = 0
    t.rise = t.rise < -1 ? -t.rise * 0.34 : 0
  }
  const friction = Math.exp(-dt * (t.bounce ? 1.6 : 3.9))
  t.vx *= friction
  t.vz *= friction
  here.set(b.x + t.x + t.vx * dt, b.z + t.z + t.vz * dt)
  town.move(here, 0.34)
  for (const other of b.toys) {
    if (other === t || other.kind === 'mat' || other.kind === 'sign') continue
    const dx = b.x + other.x - here.x,
      dz = b.z + other.z - here.y
    const d = Math.hypot(dx, dz)
    const gap = t.kind === 'parcel' ? 0.88 : 0.64
    if (!d || d >= gap) continue
    const impulse = (t.vx * dx + t.vz * dz) / d
    if (impulse > 0.45) {
      other.direction = Math.atan2(dx, dz)
      other.vx += (dx / d) * impulse * 0.78
      other.vz += (dz / d) * impulse * 0.78
      other.spin = 4
      t.vx -= (dx / d) * impulse * 0.78
      t.vz -= (dz / d) * impulse * 0.78
    }
    here.x -= (dx / d) * (gap - d)
    here.y -= (dz / d) * (gap - d)
  }
  t.x = here.x - b.x
  t.z = here.y - b.z
  if (Math.hypot(t.vx, t.vz) < 0.035) t.vx = t.vz = 0
  // 重心が支点を越えると倒れ、接地した面で小さく跳ね返る。
  t.angle += dt * t.spin
  t.spin += dt * 16 * Math.sin(t.angle)
  if (t.angle >= Math.PI / 2) {
    t.angle = Math.PI / 2
    t.spin = t.spin > 1 ? -0.24 * t.spin : 0
  }
}

export function drawToy(m: Models, b: Block, t: Toy) {
  const { place, at, contact } = m
  const x = b.x + t.x,
    z = b.z + t.z
  const white = 0xfffaeb
  const red = 0xff542c
  at(x, 0, z)
  if (t.kind === 'mat') {
    place('tube', 0x287fb5, 0, 0.08, 0, 1.99, 0.16, 1.99)
    place('tube', 0x19ccb6, 0, 0.19, 0, 1.92, 0.14, 1.92)
    place('rim', white, 0, 0.27, 0, 1.66, 1.66, 1.21, Math.PI / 2)
    for (const s of [-1, 1])
      place('box', white, 0.19 * s, 0.275, 0, 0.57, 0.03, 0.16, 0, -s * 0.7)
    return
  }
  contact(0, 0, 1.08, 1.05, 0.03)
  const sign = t.kind === 'sign'
  const parcel = t.kind === 'parcel'
  const h = sign ? 0 : parcel ? 0.44 : 0.52
  const y = sign
    ? 0
    : t.bounce +
      h * Math.cos(t.angle) +
      (parcel ? 0.44 : 0.29) * Math.sin(t.angle)
  at(x, y, z)
  axis.set(Math.cos(t.direction), 0, -Math.sin(t.direction))
  m.rotate(tilt.setFromAxisAngle(axis, t.angle))
  if (sign) {
    place('tube', 0x34415b, 0, 0.91, 0, 0.135, 1.82, 0.135)
    place('tube', 0x364a60, 0, 0.09, 0, 0.49, 0.17, 0.49)
    place('tube', white, 0, 1.95, 0, 1.01, 0.12, 1.01, Math.PI / 2)
    place('tube', 0x2580de, 0, 1.95, 0.065, 0.9, 0.09, 0.9, Math.PI / 2)
    place('box', white, 0, 1.95, 0.126, 0.59, 0.125, 0.05)
    for (const s of [-1, 1])
      place(
        'box',
        white,
        0.16,
        1.95 + 0.097 * s,
        0.125,
        0.31,
        0.107,
        0.06,
        0,
        0,
        -s * 0.75,
      )
  } else if (parcel) {
    place('bevel', 0xd88843, 0, 0, 0, 0.88, 0.88, 0.88)
    for (const s of [-1, 1])
      place('box', 0xffc567, s * 0.31, 0, 0, 0.105, 0.895, 0.895)
    place('box', 0xfff0cb, 0, 0.446, 0, 0.33, 0.02, 0.23)
  } else if (t.kind === 'cone') {
    place('bevel', red, 0, -0.43, 0, 0.8, 0.18, 0.8)
    place('point', red, 0, 0.09, 0, 0.68, 1.01, 0.68)
    place('tube', white, 0, 0.02, 0, 0.45, 0.17, 0.45)
  } else {
    place('egg', white, 0, -0.18, 0, 0.57, 0.73, 0.57)
    place('tube', white, 0, 0.19, 0, 0.23, 0.46, 0.23)
    place('tube', red, 0, 0.19, 0, 0.26, 0.14, 0.26)
    place('egg', white, 0, 0.42, 0, 0.38, 0.39, 0.38)
  }
}
