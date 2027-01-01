import * as T from 'three'
import lightUrl from './light.bin?url'
import layout from './light.json'

const [width, height, depth] = layout.grid.size
const [floorWidth, floorHeight] = layout.floor.size
const islands = layout.origins.length
const layers = layout.grid.directions.length * islands
const gridPixels = width * height * depth * layers
const pixels = gridPixels + floorWidth * floorHeight * islands

// GPU では線形補間できる RGBA16F を使い、転送時は使わないアルファを省く。
function rgba(source: Uint16Array) {
  const data = new Uint16Array(pixels * 4)
  for (let i = 0, j = 0; i < source.length; i += 3, j += 4) {
    data[j] = source[i]
    data[j + 1] = source[i + 1]
    data[j + 2] = source[i + 2]
    data[j + 3] = 0x3c00
  }
  return data
}

export async function loadLight(url: string | URL = lightUrl) {
  const response = await fetch(url)
  if (!response.ok)
    throw new Error(`ホームの光を読み込めませんでした（${response.status}）`)
  const bytes = await response.arrayBuffer()
  if (
    bytes.byteLength !== pixels * 6 ||
    islands !== 2 ||
    layout.encoding !== 'RGB16F-LE' ||
    layout.floor.offsetBytes !== gridPixels * 6 ||
    layout.grid.directions.join() !== '+x,-x,+y,-y,+z,-z'
  ) {
    throw new Error('光のデータが格子と床の定義に一致しません')
  }
  const data = rgba(new Uint16Array(bytes))
  const volume = new T.Data3DTexture(
    data.subarray(0, gridPixels * 4),
    width,
    height * layers,
    depth,
  )
  const floor = new T.DataTexture(
    data.subarray(gridPixels * 4),
    floorWidth,
    floorHeight * islands,
  )
  for (const map of [volume, floor]) {
    map.type = T.HalfFloatType
    map.minFilter = map.magFilter = T.LinearFilter
    map.needsUpdate = true
  }
  return {
    uniforms: {
      platformGrid: { value: volume },
      platformFloor: { value: floor },
    },
    dispose() {
      volume.dispose()
      floor.dispose()
    },
  }
}

export const lightGLSL = /* glsl */ `
  uniform highp sampler3D platformGrid;
  uniform highp sampler2D platformFloor;
  const vec3 northMin = vec3(${layout.origins[0].join(',')});
  const vec3 southMin = vec3(${layout.origins[1].join(',')});
  const vec3 lightExtent = vec3(${layout.extent.join(',')});

  float lightIsland(vec3 p){
    return step(.5*(northMin.z+southMin.z+lightExtent.z),p.z);
  }

  vec3 lightCoords(vec3 p){
    return p-mix(northMin,southMin,lightIsland(p));
  }

  float platformWeight(vec3 p, vec3 normal){
    vec3 at = lightCoords(p);
    // 上屋の外側には、下面を照らすための格子を使わない。
    float across = abs(at.z-.5*lightExtent.z);
    float roof = 4.08+.083*across;
    if(p.x>=-124. && p.x<=-36. && across<5.53 && normal.y>.5 && p.y>=roof && p.y<4.65) return 0.;
    vec2 d = min(at.xz,lightExtent.xz-at.xz);
    vec2 w = smoothstep(vec2(0.),vec2(5.,.5),d);
    return w.x*w.y*smoothstep(-.3,0.,at.y)*(1.-smoothstep(5.6,5.9,at.y));
  }

  vec3 bakedFloor(vec3 p){
    vec2 uv = lightCoords(p).xz/lightExtent.xz;
    uv.y = (lightIsland(p)+clamp(uv.y,.5/${floorHeight}.,1.-.5/${floorHeight}.))*.5;
    return texture(platformFloor,uv).rgb;
  }

  vec3 bakedLight(vec3 position, vec3 normal){
    vec3 q = lightCoords(position)/lightExtent;
    // 方向とホームの境目では、隣の格子を補間に使わない。
    q.y = clamp(q.y,.5/${height}.,1.-.5/${height}.);
    vec3 layer = vec3(0.,2.,4.) + step(vec3(0.),-normal);
    vec3 y = (q.y+lightIsland(position)+2.*layer)/12.;
    vec3 weight = normal*normal;
    return weight.x*texture(platformGrid,vec3(q.x,y.x,q.z)).rgb
         + weight.y*texture(platformGrid,vec3(q.x,y.y,q.z)).rgb
         + weight.z*texture(platformGrid,vec3(q.x,y.z,q.z)).rgb;
  }
`
