import * as T from 'three'
import { lightGLSL } from './field'
import { type Field, replace } from './station'
import { trackGLSL } from './track'

const side = /* glsl */ `
  float island=lightIsland(p)*19.-19.;
  float across=abs(p.z-island);
  float weight=westWeight(p.x)*smoothstep(5.4,5.8,across)*(1.-smoothstep(13.5,14.5,across));
  weight*=smoothstep(.5,.85,abs(n.z))*smoothstep(1.25,1.36,abs(car.z));
  if(weight>0.){
    vec3 incoming=trackLight(p,n);
    float level=dot(incoming,vec3(.2126,.7152,.0722));
    vec3 indirect=mix(vec3(level),incoming,.45);
    fill=mix(fill,indirect+platformSun(p,n),weight);
  }
`

// 車体の帯の元色は側面と前面で少し違う。黄色の帯、表示器と車内は対象外。
const stripe = /* glsl */ `
  if(mat==0. && !lining && finish.r>.89 && abs(finish.g-.125)<.016 && finish.b<.012){
    const vec3 luma=vec3(.2126,.7152,.0722);
    const vec3 orange=vec3(1.,.275,.03);
    // 旧照明の倍率を外した分を補い、階調を調整した後も帯の輝度を保つ。
    float level=dot(color,luma)*.8;
    color=mix(color,orange*level/dot(orange,luma),weight);
  }
`

export function trains(
  scene: T.Scene,
  field: Field,
  station: T.ShaderMaterial,
  sunGLSL: string,
) {
  const seen = new Set<T.ShaderMaterial>()
  scene.traverse((mesh) => {
    if (
      !(mesh instanceof T.InstancedMesh) ||
      !mesh.geometry.hasAttribute('leaf') ||
      !mesh.geometry.hasAttribute('paint')
    )
      return
    const material = mesh.material
    if (!(material instanceof T.ShaderMaterial) || seen.has(material)) return
    seen.add(material)
    const { sunShadow, sunMatrix } = station.uniforms
    Object.assign(material.uniforms, {
      sunShadow,
      sunMatrix,
      platformGrid: field.uniforms.platformGrid,
    })
    // 車内の判定に使う車幅方向だけ、最後尾の向きを駅の法線に合わせる。
    material.vertexShader = replace(
      material.vertexShader,
      'car=position;',
      'car=position; car.z*=sign(world[2].z);',
    )
    const color = 'vec3 color=finish.rgb*fill;'
    let source = replace(material.fragmentShader, color, side + color)
    source = replace(
      source,
      'color*=.68+.28*spot+.2*n.y;',
      'color*=mix(.68+.28*spot+.2*n.y,1.,weight);',
    )
    // 旧式の側板の照明を格子の範囲内で重ねない。窓、行先表示と灯具はそのまま残す。
    source = replace(
      source,
      'float stop=smoothstep(-130.',
      'float stop=(mat==4.?1.:1.-weight)*smoothstep(-130.',
    )
    source = replace(
      source,
      'float fog=1.-exp(-dist*dist*.000034);',
      `${stripe}float fog=(1.-exp(-dist*dist*.000034))*(1.-.75*coveredView());`,
    )
    material.fragmentShader = `uniform sampler2D sunShadow;
      uniform mat4 sunMatrix;
      ${sunGLSL}${lightGLSL}${trackGLSL}${source}`
    material.needsUpdate = true
  })
}
