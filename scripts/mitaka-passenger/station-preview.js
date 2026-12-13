import * as T from 'three'
import { height } from '../../src/demos/mitaka-station/layout'
import { feet, lighting } from '../../src/demos/mitaka-station/render'
import { station } from '../../src/demos/mitaka-station/station'

// 駅全体の深度は 1 画素が約 4 cm。乗客を中心に 3 m 四方を別に描き、
// 服と首を照らすときは約 2 mm 単位で前後関係を調べる。
function closeShadow(renderer, scene) {
  const light = new T.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 1, 180)
  const size = 1536
  const map = new T.WebGLRenderTarget(size, size, {
    depthTexture: new T.DepthTexture(size, size),
  })
  const matrix = new T.Matrix4()
  const depth = new T.MeshBasicMaterial({ colorWrite: false })
  const west = new T.Vector3(-230, 39, 32).normalize()
  const uniforms = {
    sunMatrix: { value: matrix },
    sunShadow: { value: map.depthTexture },
  }
  function draw(position) {
    const center = position.clone().add(new T.Vector3(0, 0.85, 0))
    light.position.copy(center).addScaledVector(west, 150)
    light.lookAt(center)
    light.updateMatrixWorld()
    matrix.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse)
    const target = renderer.getRenderTarget()
    const original = scene.overrideMaterial
    try {
      scene.overrideMaterial = depth
      renderer.setRenderTarget(map)
      renderer.render(scene, light)
    } finally {
      scene.overrideMaterial = original
      renderer.setRenderTarget(target)
    }
  }
  return { draw, uniforms }
}

function westLight(program, uniforms) {
  Object.assign(program.uniforms, uniforms)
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
   vec2 size=vec2(textureSize(sunShadow,0));
   vec2 pixel=q.xy*size-.5;
   float sum=0., total=0.;
   // 比較後に距離で重み付けし、画素の切り替わりを連続にする。
   for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
     vec2 offset=vec2(i,j);
     vec2 d=offset-fract(pixel);
     float weight=max(0.,1.-dot(d,d)*.25);
     float depth=texture2D(sunShadow,(floor(pixel)+offset+.5)/size).r;
     sum+=weight*smoothstep(-.000015,.000015,depth-q.z+.000016);
     total+=weight;
   }
   return sum/total;
 }
 ` +
    program.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
  if(worldPoint.y<5.){
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    float direct=sunlight(worldPoint+N*.004);
    float floorLight=sunlight(vec3(worldPoint.x-.56,.078,worldPoint.z));
    float incidence=max(0.,dot(N,normalize(vec3(-1.,.17,.14))));
    // 床の反射は直射より彩度を下げ、顔と衣服に同じ光を当てる。
    vec3 amber=vec3(1.,.79,.61);
    outgoingLight*=.76+vec3(.69,.61,.55)*floorLight+amber*direct*.21;
    outgoingLight+=diffuseColor.rgb*amber*direct*(incidence*1.92+.07);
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
  const shadow = closeShadow(renderer, scene)
  const person = library.create()
  scene.add(person.root)
  person.root.traverse((obj) => {
    if (!obj.isSkinnedMesh) return
    const mat = obj.material
    const previous = mat.onBeforeCompile.bind(mat)
    const key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => `westLight-${key}`
    mat.onBeforeCompile = (program, context) => {
      previous(program, context)
      westLight(program, shadow.uniforms)
    }
  })
  return (place = 'gate', angle = 0, distance = 1.12, look = 1.32) => {
    const platform = place === 'platform'
    const x = platform ? -54 : -21,
      y = platform ? 0 : height,
      z = platform ? 3 : -4.8
    const yaw = platform ? -0.69 : Math.PI / 2
    // 濡れた角膜と涙の縁に、駅舎の照明が映り込む。
    for (const name of ['Eye', 'Tear']) {
      const surface = person.root.getObjectByName(name).material
      surface.envMap =
        material.uniforms[platform ? 'outsideMap' : 'insideMap'].value
      surface.envMapIntensity = 0.62
    }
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
    if (platform) shadow.draw(person.root.position)
    render(true)
  }
}
