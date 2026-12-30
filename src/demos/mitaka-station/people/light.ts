import * as T from 'three'
import { withPlainDepth } from '../depth'
// 駅全体の深度は 1 画素が約 4 cm。乗客を中心に 3 m 四方を別に描き、
// 服と首を照らすときは約 2 mm 単位で前後関係を調べる。
export function closeShadow(renderer: T.WebGLRenderer, scene: T.Scene) {
  const light = new T.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 1, 180)
  const size = 1536
  const map = new T.WebGLRenderTarget(size, size, {
    depthTexture: new T.DepthTexture(size, size),
  })
  const matrix = new T.Matrix4()
  const depth = new T.MeshBasicMaterial({ colorWrite: false })
  const west = new T.Vector3(-230, 39, 32).normalize()
  const uniforms = {
    nearMatrix: { value: matrix },
    nearShadow: { value: map.depthTexture },
  }
  function draw(
    position: T.Vector3,
    render: (light: T.OrthographicCamera) => void = () =>
      renderer.render(scene, light),
  ) {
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
      withPlainDepth(renderer, () => render(light))
    } finally {
      scene.overrideMaterial = original
      renderer.setRenderTarget(target)
    }
  }
  return { draw, uniforms }
}

export function westLight(
  program: T.WebGLProgramParametersWithUniforms,
  uniforms: Record<string, T.IUniform>,
) {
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
 uniform sampler2D nearShadow;
 uniform mat4 nearMatrix;
 float sunlight(vec3 p){
   vec3 q=(sunMatrix*vec4(p,1.)).xyz*.5+.5;
   vec2 farPixel=vec2(textureSize(sunShadow,0));
   float distant=0.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      float z=texture2D(sunShadow,q.xy+vec2(i,j)/farPixel).r;
      distant+=smoothstep(-.00008,.00008,z-q.z+.00011)/9.;
   }
   q=(nearMatrix*vec4(p,1.)).xyz*.5+.5;
   vec2 edge=abs(q.xy-.5);
   float weightNear=1.-smoothstep(.38,.49,max(edge.x,edge.y));
   if(weightNear==0.)return distant;
   vec2 size=vec2(textureSize(nearShadow,0));
   vec2 pixel=q.xy*size-.5;
   float sum=0., total=0.;
   // 比較後に距離で重み付けし、画素の切り替わりを連続にする。
   for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
     vec2 offset=vec2(i,j)*2.;
     vec2 d=offset-fract(pixel);
     float weight=max(0.,1.-dot(d,d)*.047);
     float depth=texture2D(nearShadow,(floor(pixel)+offset+.5)/size).r;
     sum+=weight*max(smoothstep(-.000024,.000024,depth-q.z+.000024),smoothstep(.0015,.004,q.z-depth));
     total+=weight;
   }
   // 遠い屋根や梁は、肩や膝を横切る影の縁が広がる。襟から首へ落ちる影は狭く保つ。
   float roof=0.;
   vec2 ray=vec2(1.,0.);
   for(int i=0;i<18;i++){
     vec2 uv=q.xy+ray*(2.7*sqrt(float(i)+.5))/size;
     float gap=q.z-texture2D(nearShadow,uv).r;
     roof+=smoothstep(.0015,.004,gap)/18.;
     ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
   }
   return mix(distant,(sum/total)*(1.-roof),weightNear);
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
    // 床の反射は直射より彩度を下げる。肌は光が回り込むので、白い服より照り返しを弱くする。
    #ifdef PASSENGER_SKIN
      // 西日が正面に近くても、下向きのまぶたと上向きの頬で明るさに差を残す。
      floorLight*=.20;
      direct*=.30+.14*clamp(N.y,-1.,1.);
    #endif
    vec3 amber=vec3(1.,.79,.61);
    outgoingLight*=.735+vec3(.36,.34,.31)*floorLight+amber*direct*.085;
    outgoingLight+=diffuseColor.rgb*amber*direct*(incidence*1.1+.04);
    // 露出が暗い屋根下に合ったときも、直射を受ける白い布に折り目を残す。
    float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
    outgoingLight/=1.+.45*max(0.,peak-.60);
  }
  #include <opaque_fragment>
 `,
    )
}
