import * as T from 'three'
import { height } from '../../src/demos/mitaka-station/layout'
import {
  feet,
  lighting,
  sunUniforms,
} from '../../src/demos/mitaka-station/render'
import { station } from '../../src/demos/mitaka-station/station'

// 既存の衣服は部品ごとに頂点を動かす。ここではスキニング後の位置で
// cloth.ts と同じ西日と床の照り返しだけを計算する。
function westLight(program) {
  Object.assign(program.uniforms, sunUniforms)
  program.vertexShader =
    'varying vec3 worldPoint;\n' +
    program.vertexShader.replace(
      '#include <project_vertex>',
      `
   worldPoint=(modelMatrix*vec4(transformed,1.)).xyz;
   #include <project_vertex>
 `,
    )
  program.fragmentShader =
    `
 varying vec3 worldPoint;
 uniform sampler2D sunShadow;
 uniform mat4 sunMatrix;
 float sunlight(vec3 p){
   vec3 q=(sunMatrix*vec4(p,1.)).xyz*.5+.5;
   float light=0.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     light+=step(q.z-.00059,texture2D(sunShadow,q.xy+vec2(float(i)/3072.,float(j)/2048.)).r);
   }
   return light/9.;
 }
 ` +
    program.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
  if(worldPoint.y<5.){
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    float direct=sunlight(worldPoint+N*.045);
    float floorLight=sunlight(vec3(worldPoint.x-.56,.078,worldPoint.z));
    float incidence=max(0.,dot(N,normalize(vec3(-1.,.17,.14))));
    vec3 amber=vec3(1.,.65,.34);
    outgoingLight*=.72+amber*(floorLight*.91+direct*.28);
    outgoingLight+=diffuseColor.rgb*amber*direct*(incidence*2.37+.09);
  }
  #include <opaque_fragment>
 `,
    )
}

export function stationPreview(renderer, library) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(
    55,
    innerWidth / innerHeight,
    0.045,
    365,
  )
  const { material } = station(scene)
  const render = lighting(renderer, scene, camera, material, false)
  const person = library.create()
  scene.add(person.root)
  person.root.traverse((obj) => {
    if (obj.isSkinnedMesh) obj.material.onBeforeCompile = westLight
  })
  return (place = 'gate', angle = 0, distance = 1.12, look = 1.32) => {
    const platform = place === 'platform'
    const x = platform ? -54 : -21,
      y = platform ? 0 : height,
      z = platform ? 3 : -4.8
    const yaw = platform ? -0.69 : Math.PI / 2
    person.update(x, y, z, yaw, 0)
    person.feet.forEach((foot, i) => foot.getWorldPosition(feet[i]))
    const a = yaw + (angle * Math.PI) / 180
    camera.position.set(
      x + Math.sin(a) * distance,
      y + look + 0.035,
      z + Math.cos(a) * distance,
    )
    camera.lookAt(x, y + look, z)
    camera.updateMatrixWorld()
    render(true)
  }
}
