import * as T from 'three'
import type { Box } from '../../boxes'

// 東側の長い縁を分割し、始点から10 mは西側の実寸に、次の6 mで元の断面につなぐ。
export function platformBoxes(box: Box): Box {
  return (x, y, z, w, h, d, coat, ...rest) => {
    if (
      x - w / 2 !== -36 ||
      !(y > 0 && y < 0.02) ||
      ![0.32, 0.24, 0.091].includes(d)
    ) {
      box(x, y, z, w, h, d, coat, ...rest)
      return
    }
    box(-31, y, z, 10, h, d, coat)
    box(-23, y, z, 6, h, d, coat)
    box(x + 8, y, z, w - 16, h, d, coat)
  }
}

export const alignEdge = /* glsl */ `
 bool margin=(world[3].x==-31. && world[0].x==10.) || (world[3].x==-23. && world[0].x==6.);
 if(margin && p.x< -20.5 && world[3].y>0. && world[3].y<.02){
   float island=19.*floor((world[3].z+9.5)/19.);
   float side=sign(world[3].z-island);
   float across=abs(world[3].z-island);
   if(across>4.5 && across<5.5){
     vec3 edge=across<5.?vec3(4.65,.297,.019):across<5.3?vec3(5.44,.117,.0095):vec3(5.203,.589,.0045);
     p.z=island+side*edge.x+position.z*edge.y;
     p.y=(position.y+.5)*edge.z;
   }
 }
`

export const viewGLSL = /* glsl */ `
  float westWeight(float x){
    return smoothstep(-135.,-121.,x)*(1.-smoothstep(-26.,-16.,x));
  }

  float coveredView(){
    if(cameraPosition.z>=9.5 || cameraPosition.z< -28.5)return 0.;
    return (1.-smoothstep(4.,6.,cameraPosition.y))*westWeight(cameraPosition.x)*
      (1.-smoothstep(5.5,8.,abs(mod(cameraPosition.z+9.5,19.)-9.5)));
  }

`

export const trackGLSL = /* glsl */ `
  ${viewGLSL}
  // 線路の両側で、それぞれ近いホーム端の格子を読む。
  vec3 trackLight(vec3 p,vec3 n){
    float island=lightIsland(p)*19.-19.;
    float side=sign(p.z-island);
    vec3 edge=vec3(p.x,max(.25,p.y),island+5.75*side);
    return bakedLight(edge,n);
  }

  vec3 edgeMaterial(vec3 p, vec3 normal){
    float d=abs(mod(p.z+9.5,19.)-9.5);
    vec2 q=vec2((-p.x-36.)/(89./296.),(d-4.65)/.30);
    float w=max(fwidth(q.x),.001);
    float seam=clamp(.5+(.008-abs(fract(q.x+.5)-.5))/w,0.,1.)*min(1.,.027/w);
    vec3 stone=vec3(.369,.358,.290);
    vec3 paint=vec3(.653,.134,.025);
    vec3 yellow=vec3(.625,.409,.079);
    float studs=1.-smoothstep(.141,.154,abs(d-4.65));
    vec2 dotUV=fract(vec2(q.x*5.,q.y*5.)+.5)-.5;
    float bump=1.-smoothstep(.13,.24,length(dotUV));
    float noise=fract(52.982*fract(dot(floor(p.xz*61.),vec2(.06711,.00584))))-.5;
    float groove=1.-smoothstep(.011,.017,abs(d-4.51));
    vec3 base=mix(stone,paint,smoothstep(5.377,5.39,d));
    base=mix(base,yellow*(1.+bump*(.16-1.55*dotUV.y)+.13*groove),studs);
    return base*(1.-.32*seam+.06*noise)*(.80+.20*max(0.,normal.y));
  }
`

// 既存の砕石の列を延長する。東の道床に向け、石を徐々に沈める。
export function extendBallast(scene: T.Scene) {
  const added: T.InstancedMesh[] = []
  const matrix = new T.Matrix4(),
    color = new T.Color()
  scene.traverse((mesh) => {
    if (!(mesh instanceof T.InstancedMesh) || mesh.material.name !== 'Rock')
      return
    const copies = []
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      const x = matrix.elements[12]
      if (x < -38 || x > -36) continue
      for (let j = 1; j <= 7; j++) copies.push({ i, shift: 2.5 * j })
    }
    if (!copies.length) return
    const extension = new T.InstancedMesh(
      mesh.geometry,
      mesh.material,
      copies.length,
    )
    copies.forEach(({ i, shift }, index) => {
      mesh.getMatrixAt(i, matrix)
      matrix.elements[12] += shift
      matrix.elements[13] -= 0.16 * T.MathUtils.smoothstep(shift, 10, 18)
      extension.setMatrixAt(index, matrix)
      if (mesh.instanceColor) {
        mesh.getColorAt(i, color)
        extension.setColorAt(index, color)
      }
    })
    added.push(extension)
  })
  if (added.length) scene.add(...added)
}
