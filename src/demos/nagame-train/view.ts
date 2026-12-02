const FOV = Math.tan(Math.PI / 20)
const RAD = Math.PI / 180
export const HIGH_ANGLE = 24
const MIDDLE_ANGLE = 15

export class View {
  readonly matrix = new Float32Array(16)
  readonly eye = new Float32Array(3)
  readonly frame = new Float32Array(4)
  width = 1
  height = 1
  x = 0
  middle = 0
  private offsetY = 0
  private yaw = 0
  private pitch = 0
  private scaleX = 1

  get span() {
    // 横長では 215m。縦長では画角を保ち、98m より狭くならないようにする。
    return Math.max(98, 215 * Math.min(1, this.width / this.height / 1.6))
  }

  update(
    anchor: number,
    railY: number,
    centerZ: number,
    stance: number,
    yaw: number,
    sunX: number,
    night: number,
    coastal: number,
    middle = 0,
  ) {
    this.middle = middle
    const aspect = this.width / this.height
    const span = this.span
    const distance = span / (2 * FOV * aspect)
    // 中ほどでは線路の高さを保ちながら、上端の視線を約600m先へ落とす。
    const beta =
      (3.65 + (HIGH_ANGLE - 3.65) * stance + (17.87 - 3.65) * middle) * RAD
    const depth = distance * Math.cos(beta)
    const screenCenter = Math.min(0.385, 0.585 - 30 / span)
    const center = anchor + (0.5 - screenCenter) * span

    this.x = center - Math.tan(yaw) * depth
    this.eye[1] = railY + distance * Math.sin(beta)
    this.eye[2] = centerZ - depth
    this.yaw = yaw
    this.pitch =
      (5 + (HIGH_ANGLE - 5) * stance + (MIDDLE_ANGLE - 5) * middle) * RAD
    this.scaleX = FOV * aspect
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cp = Math.cos(this.pitch)
    const sp = Math.sin(this.pitch)
    this.offsetY =
      -0.38 + 0.16 * stance + 0.22 * middle - Math.tan(this.pitch - beta) / FOV
    this.frame[0] = stance
    this.frame[1] = (1 + sp / (cp * FOV) + this.offsetY) * 0.5
    this.frame[2] =
      0.838 + (sunX - 0.54) * 0.11 - sy / (2 * this.scaleX) - night * 0.045
    this.frame[3] = coastal

    const m = this.matrix
    const near = 4
    const far = 2200
    const a = (far + near) / (far - near)
    const b = (-2 * far * near) / (far - near)
    const fx = sy * cp
    const fz = cy * cp
    const forwardTranslation = sp * this.eye[1] - fz * this.eye[2]
    m[0] = cy / this.scaleX
    m[1] = (sy * sp) / FOV + fx * this.offsetY
    m[2] = fx * a
    m[3] = fx
    m[4] = 0
    m[5] = cp / FOV - sp * this.offsetY
    m[6] = -sp * a
    m[7] = -sp
    m[8] = -sy / this.scaleX
    m[9] = (cy * sp) / FOV + fz * this.offsetY
    m[10] = fz * a
    m[11] = fz
    m[12] = (sy * this.eye[2]) / this.scaleX
    m[13] =
      (-cp * this.eye[1] - cy * sp * this.eye[2]) / FOV +
      forwardTranslation * this.offsetY
    m[14] = forwardTranslation * a + b
    m[15] = forwardTranslation
  }

  screenX(x: number, y: number, z: number) {
    const m = this.matrix
    const local = x - this.x
    const depth = m[3] * local + m[7] * y + m[11] * z + m[15]
    return 0.5 + (m[0] * local + m[8] * z + m[12]) / (2 * depth)
  }

  keepHeadInView(x: number, y: number, z: number) {
    const m = this.matrix
    const local = x - this.x
    const depth = m[3] * local + m[7] * y + m[11] * z + m[15]
    const horizontal = m[0] * local + m[8] * z + m[12]
    const edge = 2 * 0.62 - 1
    // 遠近で先頭が手前に張り出した分も含めて、画面の右端に余白を残す。
    this.x += Math.max(0, (horizontal - edge * depth) / (m[0] - edge * m[3]))
  }

  // 直接触れられない空では、風の始点を奥の土地に取る。
  groundPoint(x: number, y: number, out: Float64Array) {
    const side = x * this.scaleX
    const up = (y - this.offsetY) * FOV
    const horizontal = Math.cos(this.pitch) + up * Math.sin(this.pitch)
    const dy = -Math.sin(this.pitch) + up * Math.cos(this.pitch)
    const dx = Math.sin(this.yaw) * horizontal + Math.cos(this.yaw) * side
    const dz = Math.cos(this.yaw) * horizontal - Math.sin(this.yaw) * side
    const distance = Math.min(630, this.eye[1] / Math.max(0.035, -dy))
    out[0] = this.x + dx * distance
    out[1] = this.eye[2] + dz * distance
  }
}
