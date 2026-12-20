import { Vector3, Vector4 } from 'three'
import type { Shader } from './hero-material'

// 角膜より約 1 mm 奥に虹彩を置く。目が動いても白目の陰はまぶたの下に残す。
// 専用モデルは GLB の繊維画像を、共通の顔は角度と半径から作る模様を使う。
const iris = `
  vec2 uv=.5+vec2(1.,-1.)*(eyePoint-gaze.xy)/.016;
  vec3 viewDir=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
  vec3 tx=px*dy.y-py*dx.y;
  vec3 ty=py*dx.x-px*dy.x;
  float side=sign(dx.x*dy.y-dx.y*dy.x);
  vec2 drift=side*vec2(dot(viewDir,tx),dot(viewDir,ty))/max(vec2(length(tx),length(ty)),vec2(1e-12));
  uv-=drift*.059*(1.-smoothstep(.34,.53,length(uv-.5)));
  uv=.5+(uv-.5)/irisProfile.x;
  float r=length(uv-.5);
  #ifdef USE_MAP
    vec3 fibers=texture2D(map,uv).rgb;
  #else
    float phi=atan(uv.y-.5,uv.x-.5);
    float strokes=sin(phi*83.+2.6*sin(phi*27.)+r*38.)+.48*sin(phi*137.-r*45.);
    vec3 fibers=vec3(.84+.135*strokes*(1.-smoothstep(.002,.04,fwidth(r))));
  #endif
  float aa=clamp(fwidth(r)*.52,.009,.085);
  float limbus=smoothstep(.34-aa,.389+aa,r);
  vec3 iris=mix(vec3(.003,.002,.002),vec3(.071,.033,.014),smoothstep(.147-aa,.169+aa,r));
  iris*=1.-.82*smoothstep(.245,.361,r);
  iris*=.76+.58*smoothstep(.39,.7,uv.y);
  vec2 rim=abs(eyePoint)/vec2(.014,.005);
  vec3 white=mix(vec3(.445,.406,.36),vec3(.216,.119,.091),smoothstep(.51,1.,rim.x));
  white*=mix(1.,sclera,smoothstep(.12,.54,uv.y));
  float shade=.41+.59*smoothstep(-.004,-.0004,-eyePoint.y);
  diffuseColor.rgb=shade*mix(iris*fibers,white*.83,limbus);
`

const cornea = `
  diffuseColor.a=(.17+.31*F)*(1.-gaze.z);
  float highlight=smoothstep(.32,.86,max(max(wet.r,wet.g),wet.b));
  // 天井の映り込みが瞳全体を覆わないよう、灯りの像とは別に明るさを決める。
  outgoingLight=.38*(wet*(.057+.4*F+.29*highlight)+min(totalSpecular,vec3(2.5)));
  vec3 ray=reflect(-look,normal);
  float primary=pow(max(0.,dot(ray,normalize(vec3(-.38,.62,1.)))),78.);
  float second=pow(max(0.,dot(ray,normalize(vec3(.19,.57,1.)))),120.);
  outgoingLight+=vec3(.91,.96,1.)*(primary*5.45+second*2.4)*smoothstep(.42,.9,dot(look,normal));
  // 天井灯の細い像に幅を持たせる。平行光の像は角膜の向きに合わせる。
  #ifdef STATION_EYE
    vec3 broad=textureLod(eyeHall,roomRay,3.25).rgb;
  #elif defined(USE_ENVMAP)
    vec3 broad=getIBLRadiance(look,normal,.29);
  #else
    vec3 broad=vec3(0.);
  #endif
  outgoingLight+=max(broad-vec3(.28),vec3(0.))*.55;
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
  profile = new Vector4(1, 0.0316, 0.0316, 1.5854),
  gaze = new Vector3(),
) {
  program.uniforms.irisProfile = { value: profile }
  program.uniforms.gaze = { value: gaze }
  const uniform =
    'uniform vec4 irisProfile; uniform vec3 gaze; varying vec2 eyePoint;\n'
  program.vertexShader =
    uniform +
    program.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
    eyePoint = position.xy - vec2(position.x<0.?-irisProfile.y:irisProfile.z,irisProfile.w);`,
    )
  program.fragmentShader = `${uniform}#ifdef STATION_EYE\nuniform samplerCube eyeHall;\n#endif\n${program.fragmentShader}`
  if (name === 'Cornea') {
    // 開口を動かさず、虹彩の上だけ曲率半径 8 mm の角膜として反射させる。
    // スキニングの前に求めると、頭を振っても反射の中心が瞳からずれない。
    program.vertexShader = program.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      vec2 lens=position.xy-vec2(position.x<0.?-irisProfile.y:irisProfile.z,irisProfile.w)-gaze.xy;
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
    #ifdef STATION_EYE
      vec3 roomRay=inverseTransformDirection(reflect(-look,normal),viewMatrix);
      if(length(vViewPosition)<4.4)wet=textureLod(eyeHall,roomRay,1.63).rgb;
    #elif defined(USE_ENVMAP)
      if(isOrthographic||length(vViewPosition)<4.4)wet=getIBLRadiance(look,normal,.155);
    #endif
    ${
      name === 'Cornea'
        ? cornea
        : `
    #ifdef IRIS_FIBERS
      outgoingLight=mix(outgoingLight*.57+diffuseColor.rgb*.38,outgoingLight,limbus);
      // 眼窩の中では広い光を白目にも回す。虹彩の暗い外縁に反射色は混ぜない。
      outgoingLight+=white*limbus*(.16+.22*shade)/max(1.,sclera);
      // 角膜の主反射が一画素に満たない距離にも、瞳孔に天井灯の像を薄く残す。
      vec2 glint = uv - vec2(.4,.39) - drift*.18;
      float small = exp(-dot(glint,glint)/(.0019+aa*aa));
      outgoingLight+=wet*(.003+.051*F)+vec3(.34,.35,.36)*small*(1.-gaze.z);
    #else
      outgoingLight+=wet*(.006+.06*F);
    #endif
    `
    }
    #include <opaque_fragment>
  `,
  )
}
