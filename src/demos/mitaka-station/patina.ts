import * as T from 'three'
import { blocks, eastStair, hall, islands, run, westStair } from './layout'

// 赤は人の通る所、緑は濡れた靴で入った所。改札の各レーンから階段へつながる道筋を重ねる。
// 周期的な汚れを避けるため、コンコース全体で1枚のマスクにする。
export function trafficWear() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.setTransform(16, 0, 0, 16, 512, 512)
  c.fillStyle = 'black'
  c.fillRect(-32, -32, 64, 64)
  c.lineCap = 'round'
  c.globalCompositeOperation = 'lighter'
  function route(path: number[][], width: number, dirt: number, water = 0) {
    c.beginPath()
    path.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)))
    c.strokeStyle = `rgb(${dirt},${water},0)`
    for (let i = 1; i <= 16; i++) {
      c.globalAlpha = (17 - i) / 136
      c.lineWidth = width * (0.08 + (2.7 * i) / 16)
      c.stroke()
    }
  }
  for (const b of blocks) {
    if (b.kind !== 'gate') continue
    if (b.x === hall.west) {
      const count = Math.round(b.d / 1.2)
      for (let i = 0; i < count; i++) {
        const z = b.d * ((i + 0.5) / count - 0.5)
        route(
          [
            [-31, z],
            [-27, z],
            [-25, z * 1.06],
            [-21, Math.sign(z) * 4.9],
          ],
          0.59,
          163,
          154,
        )
      }
    } else
      route(
        [
          [0, 27],
          [0, 22],
          [-1, 18],
        ],
        2.6,
        170,
        125,
      )
  }
  for (const s of [-1, 1]) {
    route(
      [
        [-26, s * 4.2],
        [-19, s * 4.9],
        [-6, s * 4.4],
        [-1, s * 4.9],
      ],
      3.1,
      110,
    )
    route(
      [
        [-24, s * 5],
        [-23, s * 14.4],
        [-4, s * 15],
      ],
      2.15,
      89,
    )
  }
  route(
    [
      [-1, -20],
      [-0.5, 20],
    ],
    4.5,
    109,
  )
  for (const z of islands) {
    route(
      [
        [westStair - run * 0.14, z],
        [westStair + 1, z],
        [westStair + 4, z - 0.2],
      ],
      2.46,
      168,
      48,
    )
    route(
      [
        [eastStair + 1, z],
        [eastStair - 1, z],
        [eastStair - 4, z + 0.5],
      ],
      2.75,
      169,
      53,
    )
    route(
      [
        [-4, z],
        [4, z],
      ],
      2.9,
      84,
    )
    route(
      [
        [25, z],
        [21, z + 2.4],
        [18, z + 3.2],
      ],
      1.8,
      115,
    )
  }
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  return map
}

// 大きな雨染みと小さな靴跡。色を直接描き込まず、乾いた部分と濡れた部分の反射にも使う。
export function residue() {
  const size = 1536
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  let seed = 404
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  c.fillStyle = '#000'
  c.fillRect(0, 0, size, size)
  c.globalCompositeOperation = 'lighter'
  function patch(x: number, z: number, r: number) {
    c.beginPath()
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16
      const d = r * (0.68 + 0.43 * random())
      c.lineTo(x + Math.cos(a) * d, z + Math.sin(a) * d)
    }
    c.closePath()
  }
  for (let i = 0; i < 148; i++) {
    const x = random() * size,
      z = random() * size
    const r = 1.2 + random() ** 3 * 4.2
    c.fillStyle = `rgb(${80 + random() * 175},0,0)`
    patch(x, z, r)
    c.fill()
    c.strokeStyle = 'rgb(25,0,0)'
    c.lineWidth = 0.95
    c.stroke()
    for (let j = 0; j < 4; j++) {
      patch(x + random() * r * 3, z + random() * r * 2.7, r * 0.23)
      c.fill()
    }
  }
  for (let i = 0; i < 83; i++) {
    const x = random() * size,
      z = random() * size
    const r = 9 + random() ** 2 * 77
    c.fillStyle = 'rgb(0,19,0)'
    c.strokeStyle = 'rgb(0,42,0)'
    for (let j = 0; j < 3; j++) {
      patch(x, z, r * (1 - j * 0.09))
      c.fill()
      if (j === 0) c.stroke()
    }
    for (let j = 0; j < 18; j++) {
      patch(
        x + (random() - 0.5) * 3 * r,
        z + (random() - 0.5) * 3 * r,
        1 + random() * 4,
      )
      c.fill()
      c.stroke()
    }
  }
  c.strokeStyle = '#0000ff'
  for (let i = 0; i < 720; i++) {
    const x = random() * size,
      z = random() * size
    c.globalAlpha = 0.13 + random() * 0.6
    c.lineWidth = 0.5 + random() * 1.9
    c.beginPath()
    c.moveTo(x, z)
    c.lineTo(x + (random() - 0.5) * 96, z + (random() - 0.5) * 15)
    c.stroke()
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  return map
}

export const patinaGLSL = /* glsl */ `
uniform sampler2D travelMap,depositMap;
uniform samplerCube insideMap,outsideMap;

float wornPath(vec3 p,bool hall){
  if(hall)return texture(travelMap,p.xz/64.+.5).r;
  float z=abs(mod(p.z+9.5,19.)-9.5);
  float walking=exp(-1.8*(z-2.96)*(z-2.96));
  float queue=abs(mod(p.x+.5,5.)-2.5);
  float edge=exp(-1.65*queue*queue)*smoothstep(2.,4.,z);
  return clamp(.73*walking+.61*edge,0.,1.);
}

// 目地の凹み、角の欠けと、研がれて明るくなったタイルの端を区別する。
float paving(vec2 point,float size,vec4 mineral,vec4 dust){
  vec2 q=point/size;
  vec2 local=fract(q);
  vec2 end=min(local,1.-local);
  vec2 pixel=max(fwidth(q),vec2(.001));
  float split=grain(floor(q));
  float grout=.0046+max(0.,mineral.b-.55)*.026+.002*dust.b;
  vec2 line=(1.-smoothstep(vec2(.001),pixel+grout,end))*min(vec2(1.),grout*1.9/pixel);
  float grit=(1.-smoothstep(0.,.064,min(end.x,end.y)))*(.6+.8*dust.a);
  float crack=max(line.x,line.y);
  float chip=(1.-smoothstep(.016,.034,min(end.x,end.y)))*smoothstep(.56,.7,dust.b);
  float stone=.93+.115*split+.47*(mineral.b-.5)+.21*(dust.b-.5);
  return stone*(1.-.20*grit)*(1.-.66*crack)*(1.-.49*chip);
}

vec3 surroundings(vec3 p,vec3 ray,float rough,bool hall){
  // プローブと鏡面の位置が離れた分だけ、天井・床までの交点で方向を補正する。
  vec3 center=hall?vec3(-19.,7.56,-4.8):vec3(-54.,1.6,3.);
  vec3 origin=hall?p:vec3(center.x+mod(p.x-center.x+4.,8.)-4.,p.y,mod(p.z+9.5,19.)-9.5);
  vec3 bounds=hall?vec3(32.,4.36,25.):vec3(125.,4.28,12.);
  vec3 middle=vec3(0.,hall?8.2:2.14,0.);
  bounds.y*=.5;
  vec3 hit=(middle-origin+mix(-bounds,bounds,step(0.,ray)))/(ray+vec3(.00001));
  float t=clamp(min(hit.x,min(hit.y,hit.z)),.1,18.);
  vec3 sampleDir=normalize(origin-center+ray*t);
  return hall?textureLod(insideMap,sampleDir,rough*5.).rgb:textureLod(outsideMap,sampleDir,rough*5.).rgb;
}
`
