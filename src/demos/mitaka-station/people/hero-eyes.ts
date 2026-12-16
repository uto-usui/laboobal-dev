import type { Vector4 } from 'three'
import type { Shader } from './hero-material'

// glTF の UV は左右の瞳を中心とした 16 mm 四方の正面投影。
// 角膜より約 1 mm 奥の虹彩だけ視線と反対にずらす。白目の外周は動かさない。
const iris = `
  vec2 uv=vMapUv+vec2(0.,.023);
  vec3 viewDir=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
  vec3 tx=px*dy.y-py*dx.y;
  vec3 ty=py*dx.x-px*dy.x;
  float side=sign(dx.x*dy.y-dx.y*dy.x);
  vec2 drift=side*vec2(dot(viewDir,tx),dot(viewDir,ty))/max(vec2(length(tx),length(ty)),vec2(1e-12));
  uv-=drift*.065*(1.-smoothstep(.34,.53,length(uv-.5)));
  #ifdef PORTRAIT_IRIS
    uv=.5+(uv-.5)/irisProfile.x;
  #endif
  vec3 fibers=texture2D(map,uv).rgb;
  float r=length(uv-.5);
  vec3 iris=mix(vec3(.004,.003,.002),vec3(.076,.038,.018),smoothstep(.144,.17,r));
  #ifdef PORTRAIT_IRIS
    iris*=vec3(.84,.60,.46);
  #endif
  iris*=1.-.70*smoothstep(.30,.384,r);
  vec3 white=mix(diffuseColor.rgb,vec3(.47,.425,.38),1.-smoothstep(.49,.62,r));
  // まぶたの直下と両端に陰を残し、虹彩の外だけに白目の反射率を適用する。
  white*=mix(1.,sclera,smoothstep(.12,.54,uv.y));
  diffuseColor.rgb=fibers*mix(iris,white,smoothstep(.37,.416,r));
  diffuseColor.rgb*=.68+.32*smoothstep(.27,.66,uv.y);
`

const cornea = `
  diffuseColor.a=.18+.35*F;
  float highlight=smoothstep(.32,.86,max(max(wet.r,wet.g),wet.b));
  outgoingLight=wet*(.057+.4*F+.29*highlight)+min(totalSpecular,vec3(2.5));
  #ifdef PORTRAIT_IRIS
    // 広い天井の映り込みと小さな光源の像を分け、瞳全体が灰色に浮くのを抑える。
    outgoingLight*=.46;
    // 上から入る二つの光の像を角膜の法線で動かす。視線が外れたら縁で消す。
    vec3 ray=reflect(-look,normal);
    float primary=pow(max(0.,dot(ray,normalize(vec3(-.38,.62,1.)))),78.);
    float second=pow(max(0.,dot(ray,normalize(vec3(.19,.57,1.)))),120.);
    outgoingLight+=vec3(.91,.96,1.)*(primary*7.+second*4.7)*smoothstep(.42,.9,dot(look,normal));
  #endif
  // 天井灯の細い像に幅を持たせる。平行光の像は角膜の向きに合わせる。
  #ifdef USE_ENVMAP
    vec3 broad=getIBLRadiance(look,normal,.29);
    outgoingLight+=max(broad-vec3(.28),vec3(0.))*.55;
  #endif
  #if NUM_DIR_LIGHTS > 0
    for(int i=0;i<NUM_DIR_LIGHTS;i++){
      float h=clamp(dot(reflect(-look,normal),directionalLights[i].direction),0.,1.);
      outgoingLight+=directionalLights[i].color*pow(h,103.)*1.22;
    }
  #endif
`

export function eyes(
  program: Shader,
  name: string,
  sclera = 1,
  profile?: Vector4,
) {
  if (profile) {
    program.uniforms.irisProfile = { value: profile }
    program.vertexShader = `uniform vec4 irisProfile;\n${program.vertexShader}`
    program.fragmentShader = `uniform vec4 irisProfile;\n${program.fragmentShader}`
  }
  if (name === 'Cornea') {
    // 開口を動かさず、虹彩の上だけ曲率半径 8 mm の角膜として反射させる。
    // スキニングの前に求めると、頭を振っても反射の中心が瞳からずれない。
    program.vertexShader = program.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      #ifdef PORTRAIT_IRIS
        vec2 lens=position.xy-vec2(position.x<0.?-irisProfile.y:irisProfile.z,irisProfile.w);
      #else
        vec2 lens=position.xy-vec2(sign(position.x)*.0316,1.5854);
      #endif
      vec3 dome=normalize(vec3(lens,sqrt(max(.000016,.000064-dot(lens,lens)))));
      float curvature=1.-smoothstep(.0055,.011,length(lens));
      objectNormal=normalize(mix(objectNormal,dome,curvature));
    `,
    )
  }
  if (name === 'Eye') {
    program.uniforms.sclera = { value: sclera }
    program.fragmentShader =
      '#define IRIS_FIBERS\nuniform float sclera;\n' +
      program.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n${iris}`,
        )
  }
  program.fragmentShader = program.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
    vec3 look=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
    float F=pow(1.-clamp(dot(look,normal),0.,1.),5.);
    vec3 wet=vec3(0.);
    #ifdef USE_ENVMAP
      if(isOrthographic||length(vViewPosition)<4.4)wet=getIBLRadiance(look,normal,.155);
    #endif
    ${
      name === 'Cornea'
        ? cornea
        : `
    #ifdef PORTRAIT_IRIS
      #ifdef IRIS_FIBERS
        outgoingLight=mix(outgoingLight*.56+diffuseColor.rgb*.4,outgoingLight,smoothstep(.30,.41,r));
      #endif
      outgoingLight+=wet*(.003+.08*F);
    #else
      outgoingLight+=wet*(.009+.08*F);
    #endif
    `
    }
    #include <opaque_fragment>
  `,
  )
}
