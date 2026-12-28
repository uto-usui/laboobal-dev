import * as T from 'three'
import { lightGLSL } from './field'
import { type Field, replace } from './station'

// 車体は格子の外を走るため、向かい合うホーム端の光を使う。
const side = /* glsl */ `
  if(mat<3. && abs(n.z)>.6 && along>1.3){
    float island=p.z < -9.5 ? -19.:0.;
    float offset=p.z-island;
    vec3 edgePoint=vec3(p.x,p.y,island+sign(offset)*5.25);
    float weight=platformWeight(edgePoint,n)*(1.-smoothstep(6.6,8.,abs(offset)));
    edgePoint.z=island+sign(offset)*5.75;
    if(weight>0.){
      vec3 incoming=bakedLight(edgePoint,vec3(0.,0.,-sign(offset)));
      float level=dot(incoming,vec3(.2126,.7152,.0722));
      color*=mix(vec3(1.),clamp(mix(vec3(level),incoming,.38)*1.35,vec3(.16),vec3(.65)),weight);
    }
  }
`

export function trains(scene: T.Scene, field: Field) {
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
    const fog = 'float fog=1.-exp(-dist*dist*.000034);'
    material.uniforms.platformGrid = field.uniforms.platformGrid
    material.fragmentShader =
      lightGLSL + replace(material.fragmentShader, fog, side + fog)
    material.needsUpdate = true
  })
}
