import * as T from 'three'

// 同じ石の上に大きな色むらと粒を重ねる。RG は法線の傾き、B は色、A は粗さ。
export function surface() {
  const size = 512,
    mask = size - 1
  let seed = 37153
  const random = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  const data = new Uint8ClampedArray(size * size * 4)
  const noise = Float32Array.from({ length: size * size }, () => random() - 0.5)
  const at = (x: number, y: number) => noise[(x & mask) + (y & mask) * size]
  function field(x: number, y: number, s: number) {
    const i = Math.floor(x / s),
      j = Math.floor(y / s)
    const a = x / s - i,
      b = y / s - j
    return (
      ((1 - a) * at(i, j) + a * at(i + 1, j)) * (1 - b) +
      ((1 - a) * at(i, j + 1) + a * at(i + 1, j + 1)) * b
    )
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4
      const fleck = at(x, y)
      const cloud =
        field(x, y, 64) + 0.62 * field(x, y, 16) + 0.4 * field(x, y, 4)
      data[i] = 128 + 92 * (at(x + 1, y) - at(x - 1, y))
      data[i + 1] = 128 + 92 * (at(x, y + 1) - at(x, y - 1))
      data[i + 2] = 130 + fleck * 155 + cloud * 48 + field(x, y, 2) * 71
      data[i + 3] = 128 + cloud * 95 + fleck * 42
    }
  const map = new T.DataTexture(
    new Uint8Array(data.buffer),
    size,
    size,
    T.RGBAFormat,
  )
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

export const surfaceGLSL = /* glsl */ `
  uniform sampler2D surfaceMap;
  uniform highp sampler3D probes;
  uniform vec3 fieldOrigin, fieldSize;
  uniform float baked;

  // GGX の分布とスミスの遮蔽を用いる。面光源の大きさは粗さに含める。
  vec3 specular(vec3 N,vec3 V,vec3 L,float rough,vec3 f0){
    vec3 H=normalize(V+L);
    float nl=max(dot(N,L),.001),nv=max(dot(N,V),.001);
    float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
    float a=rough*rough;
    float d=nh*nh*(a*a-1.)+1.;
    float k=.5*a;
    float vis=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
    vec3 F=f0+(1.-f0)*pow(clamp(1.-vh,0.,1.),5.);
    return F*(a*a/(3.14159*d*d))*vis*nl;
  }
  vec3 irradiance(vec3 position,vec3 normal){
    vec3 q=(position+.64*normal-fieldOrigin)/fieldSize;
    vec3 e=texture(probes,q).rgb;
    return e*e;
  }
`

// 靴底の弧、台車の細い轍、小さな染みを材質に重ねる。タイルと異なる周期で繰り返す。
export function scuffs() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1536
  const c = canvas.getContext('2d')!
  let seed = 271931
  const next = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1536, 1536)
  c.fillStyle = c.strokeStyle = '#25231f'
  for (let i = 0; i < 680; i++) {
    c.save()
    c.translate(1536 * next(), 1536 * next())
    c.rotate(6.28 * next())
    c.globalAlpha = 0.05 + 0.28 * next()
    if (i < 350) {
      c.scale(1, 0.25 + next() * 0.6)
      c.lineWidth = 1.4 + next() * 2
      c.beginPath()
      c.arc(0, 0, 4 + 32 * next(), 0, 0.15 + next() * 0.92)
      c.stroke()
    } else if (i < 390) {
      c.globalAlpha = 0.045
      c.lineWidth = next() * 2 + 1
      for (const s of [-1, 1]) {
        c.beginPath()
        c.moveTo(-100, s * 26)
        c.quadraticCurveTo(20, s * 27, 120, s * 26 + next() * 6)
        c.stroke()
      }
    } else {
      const length = 1 + next() * 3
      c.beginPath()
      for (let j = 0; j < 13; j++) {
        const r = length * (0.52 + 0.51 * next())
        c.lineTo(r * Math.cos(j * 0.5), r * Math.sin(j * 0.5) * 0.85)
      }
      c.fill()
    }
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  return map
}
