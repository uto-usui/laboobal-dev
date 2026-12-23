// 輪郭を共有している段階で平らな面を減らす。UV を投影した後は全ての辺が継ぎ目になる。
import { readFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'

const count = Number(process.argv[2])
// lettering.py から点の座標（float32 × 3）、三角形の索引（uint32）、固定する点の印（uint8）の順で届く。
const input = readFileSync(0)
const points = new Float32Array(input.buffer, input.byteOffset, count * 3)
const indices = new Uint32Array(
  input.buffer,
  input.byteOffset + points.byteLength,
  (input.byteLength - points.byteLength - count) / 4,
)
const locked = new Uint8Array(
  input.buffer,
  input.byteOffset + points.byteLength + indices.byteLength,
  count,
)
await MeshoptSimplifier.ready
// 文字にはまだ UV がない。位置だけで誤差を測り、固定する点を指定するために属性の重みを 0 にする。
const [faces] = MeshoptSimplifier.simplifyWithAttributes(
  indices,
  points,
  3,
  new Float32Array(count),
  1,
  [0],
  locked,
  3,
  0.000085,
  ['ErrorAbsolute', 'LockBorder'],
)
process.stdout.write(
  Buffer.from(faces.buffer, faces.byteOffset, faces.byteLength),
)
