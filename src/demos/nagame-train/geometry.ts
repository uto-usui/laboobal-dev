// すべて単位寸法で持ち、位置・大きさ・色はインスタンスの属性で渡す。
type Point = readonly [number, number, number]

function triangle(out: number[], a: Point, b: Point, c: Point, smooth = false) {
  const x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
  const y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
  const z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const length = Math.hypot(x, y, z)
  if (length < 1e-8) return
  for (const p of [a, b, c]) {
    const l = Math.hypot(...p)
    out.push(
      ...p,
      smooth ? p[0] / l : x / length,
      smooth ? p[1] / l : y / length,
      smooth ? p[2] / l : z / length,
    )
  }
}

function quad(
  out: number[],
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  smooth = false,
) {
  triangle(out, a, b, c, smooth)
  triangle(out, a, c, d, smooth)
}

// 底から屋根まで、各高さの断面をつなぐ。電車の角だけは断面を二つ増やす。
function rings(
  sections: readonly (readonly [number, number, number, number?])[],
) {
  const out: number[] = []
  const points = sections.map(([y, x, z, tip]): Point[] => [
    [-x, y, -z],
    [-x, y, z],
    [tip ?? x, y, z],
    [tip ?? x, y, -z],
  ])
  for (let row = 1; row < points.length; row++) {
    const a = points[row - 1]
    const b = points[row]
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4
      quad(out, a[i], a[next], b[next], b[i])
    }
  }
  const a = points[0]
  const b = points[points.length - 1]
  quad(out, a[0], a[3], a[2], a[1])
  quad(out, b[0], b[1], b[2], b[3])
  return new Float32Array(out)
}

function round(pointed = false, canopy = false) {
  const out: number[] = []
  const slices = canopy ? 7 : pointed ? 8 : 10
  const levels = canopy ? 4 : pointed ? 3 : 5
  const point = (j: number, i: number): Point => {
    const angle = (i / slices) * Math.PI * 2
    const latitude = (j / levels) * Math.PI
    const radius = Math.sin(latitude) * 0.5 * (pointed ? 0.55 + j * 0.18 : 1)
    return [
      Math.cos(angle) * radius,
      Math.cos(latitude) * 0.5,
      Math.sin(angle) * radius,
    ]
  }
  for (let j = 0; j < levels; j++)
    for (let i = 0; i < slices; i++)
      quad(
        out,
        point(j, i),
        point(j, i + 1),
        point(j + 1, i + 1),
        point(j + 1, i),
        true,
      )
  return new Float32Array(out)
}

function wheel() {
  const out: number[] = []
  const rim = (i: number, z: number): Point => [
    Math.cos((i * Math.PI) / 6) * 0.5,
    Math.sin((i * Math.PI) / 6) * 0.5,
    z,
  ]
  for (let i = 0; i < 12; i++) {
    quad(out, rim(i, -0.5), rim(i + 1, -0.5), rim(i + 1, 0.5), rim(i, 0.5))
    triangle(out, [0, 0, 0.5], rim(i, 0.5), rim(i + 1, 0.5))
    triangle(out, [0, 0, -0.5], rim(i + 1, -0.5), rim(i, -0.5))
  }
  return new Float32Array(out)
}

function train(slices = 1, ends = 1) {
  const out: number[] = []
  const rings = [
    [-0.5, 0.472, 0.39],
    [-0.45, 0.489, 0.47],
    [-0.37, 0.5, 0.5],
    [0.29, 0.5, 0.5],
    [0.41, 0.492, 0.464],
    [0.49, 0.47, 0.38],
  ]
  const cross = (y: number, x: number, z: number): Point[] => [
    [-x, y, -z + 0.075],
    [-x + 0.027, y, -z],
    [x - 0.027, y, -z],
    [x, y, -z + 0.075],
    [x, y, z - 0.075],
    [x - 0.027, y, z],
    [-x + 0.027, y, z],
    [-x, y, z - 0.075],
  ]
  for (let i = 1; i < rings.length; i++) {
    const [ay, ax, az] = rings[i - 1]
    const [by, bx, bz] = rings[i]
    const a = cross(ay, ax, az)
    const b = cross(by, bx, bz)
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8
      const count =
        Math.abs(a[j][0] - a[k][0]) > 0.5
          ? slices
          : a[j][0] === a[k][0]
            ? ends
            : 1
      for (let part = 0; part < count; part++) {
        if (count === 1) quad(out, a[j], b[j], b[k], a[k])
        else {
          // 長い車体の影は、盛り土の肩をまたぐ前に頂点を増やす。
          const from = part / count
          const to = (part + 1) / count
          const along = (p: Point, q: Point, t: number): Point => [
            p[0] + (q[0] - p[0]) * t,
            p[1],
            p[2] + (q[2] - p[2]) * t,
          ]
          quad(
            out,
            along(a[j], a[k], from),
            along(b[j], b[k], from),
            along(b[j], b[k], to),
            along(a[j], a[k], to),
          )
        }
      }
    }
  }
  const bottom = cross(-0.5, 0.472, 0.39)
  const top = cross(0.49, 0.47, 0.38)
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8
    const count = top[i][0] === top[next][0] ? ends : 1
    for (let part = 0; part < count; part++) {
      const rim = (points: Point[], t: number): Point => {
        const a = points[i]
        const b = points[next]
        return [a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t]
      }
      const from = part / count
      const to = (part + 1) / count
      triangle(out, [0, 0.49, 0], rim(top, to), rim(top, from))
      triangle(out, [0, -0.5, 0], rim(bottom, from), rim(bottom, to))
    }
  }
  return new Float32Array(out)
}

// 屋根上の部品はまとめて一つのメッシュとして描く。
function roofGear(kind: 'vents' | 'coolers' | 'pantograph') {
  const out: number[] = []
  const box = (
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
  ) => {
    const vertices = rings([
      [-0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5],
    ])
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    for (let i = 0; i < vertices.length; i += 6) {
      const px = vertices[i] * w
      const py = vertices[i + 1] * h
      const nx = vertices[i + 3]
      const ny = vertices[i + 4]
      out.push(
        x + px * c - py * s,
        y + px * s + py * c,
        vertices[i + 2] * d,
        nx * c - ny * s,
        nx * s + ny * c,
        vertices[i + 5],
      )
    }
  }
  if (kind === 'pantograph') {
    box(0, 0.08, 2.8, 0.16, 1.38)
    box(0.12, 0.43, 1.52, 0.13, 0.42, 0.49)
    box(0.21, 0.91, 1.24, 0.13, 0.38, -0.54)
    box(-0.28, 1.2, 0.35, 0.13, 2)
  } else if (kind === 'coolers') {
    box(-4.7, 0.27, 3.28, 0.54, 2.32)
    box(4.7, 0.27, 3.28, 0.54, 2.32)
  } else {
    const cylinder = wheel()
    for (const x of [-4.5, 4.5])
      for (let i = 0; i < cylinder.length; i += 6)
        out.push(
          x + cylinder[i] * 1.6,
          0.32 + cylinder[i + 2] * 0.64,
          -cylinder[i + 1] * 1.6,
          cylinder[i + 3],
          cylinder[i + 5],
          -cylinder[i + 4],
        )
  }
  return new Float32Array(out)
}

function bird() {
  const out: number[] = []
  for (const side of [-1, 1]) {
    quad(
      out,
      [0, 0, 0.15],
      [side * 0.29, 0.012, 0.36],
      [side * 0.5, 0.035, -0.03],
      [side * 0.27, -0.07, -0.36],
    )
  }
  // 翼が真横を向いた拍でも、付け根に小さな胴の影が残る。
  const tip: Point = [0, 0, 0.38]
  const tail: Point = [0, -0.025, -0.4]
  const left: Point = [-0.076, -0.072, -0.08]
  const right: Point = [0.076, -0.072, -0.08]
  const back: Point = [0, 0.07, 0.03]
  triangle(out, left, tip, back)
  triangle(out, back, tip, right)
  triangle(out, right, tail, back)
  triangle(out, back, tail, left)
  return new Float32Array(out)
}

function profile(heights: number[], radii: number[]) {
  const out: number[] = []
  const point = (row: number, side: number): Point => [
    Math.cos((side * Math.PI) / 4) * radii[row],
    heights[row],
    Math.sin((side * Math.PI) / 4) * radii[row],
  ]
  for (let row = 0; row < heights.length - 1; row++)
    for (let side = 0; side < 8; side++)
      quad(
        out,
        point(row, side),
        point(row + 1, side),
        point(row + 1, side + 1),
        point(row, side + 1),
      )
  return new Float32Array(out)
}

function plane(columns: number, rows: number) {
  const out: number[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col / columns - 0.5
      const z = row / rows - 0.5
      const ex = x + 1 / columns
      const ez = z + 1 / rows
      quad(out, [x, 0, z], [x, 0, ez], [ex, 0, ez], [ex, 0, z])
    }
  }
  return new Float32Array(out)
}

export const geometry = {
  // 家の胴は上下の縁がほんの少しだけ狭い。
  box: rings([
    [-0.5, 0.48, 0.48],
    [-0.46, 0.5, 0.5],
    [0.45, 0.5, 0.5],
    [0.5, 0.48, 0.48],
  ]),
  round: round(),
  pointed: round(true),
  roof: rings([
    [-0.5, 0.5, 0.5],
    [0.5, 0.5, 0],
  ]),
  hip: rings([
    [-0.5, 0.5, 0.5],
    [0.5, 0.31, 0.08],
  ]),
  field: plane(6, 4),
  glow: plane(1, 1),
  canopy: round(false, true),
  train: train(),
  trainShadow: train(7),
  trainEnds: train(1, 8),
  trainEndsShadow: train(7, 8),
  pantograph: roofGear('pantograph'),
  vents: roofGear('vents'),
  coolers: roofGear('coolers'),
  wheel: wheel(),
  bird: bird(),
  capsule: profile(
    [-0.5, -0.46, -0.35, -0.25, 0.25, 0.35, 0.46, 0.5],
    [0, 0.31, 0.46, 0.5, 0.5, 0.46, 0.31, 0],
  ),
  balloon: profile(
    [-0.5, -0.46, -0.24, 0.03, 0.23, 0.39, 0.48, 0.5],
    [0, 0.105, 0.29, 0.465, 0.5, 0.39, 0.22, 0],
  ),
  hull: rings([
    [-0.48, 0.36, 0.27, 0.32],
    [0.08, 0.5, 0.5, 0.5],
    [0.5, 0.47, 0.44, 0.48],
  ]),
}
