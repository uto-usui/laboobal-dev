import type {
  MeshStandardMaterial,
  WebGLProgramParametersWithUniforms,
} from 'three'
import { lightGLSL } from './field'
import { type Field, replace } from './station'

const lighting = /* glsl */ `
  vec3 fieldNormal = inverseTransformDirection(normal,viewMatrix);
  float fieldWeight = platformWeight(worldPoint,fieldNormal);
  if(fieldWeight>0.){
    vec3 fieldColor = bakedLight(worldPoint,fieldNormal);
    reflectedLight.directDiffuse *= 1.-fieldWeight;
    reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,diffuseColor.rgb*fieldColor,fieldWeight);
  }
`

// 布のしわによる減光と、折り目が白く飛ぶのを抑える処理は、この後で元の材質が掛ける。
const clothGloss = /* glsl */ `
  float clothSun=worldPoint.y<5.?sunlight(worldPoint+fieldNormal*.004):0.;
  if(fieldWeight>0.){
    vec3 eye=normalize(vViewPosition);
    vec3 mirror=reflect(-eye,normal);
    vec3 toward=normalize(mix(mirror,normal,material.roughness*material.roughness));
    vec3 around=bakedLight(worldPoint,inverseTransformDirection(toward,viewMatrix));
    vec3 soft=around*EnvironmentBRDF(normal,eye,material.specularColor,material.specularF90,material.roughness);
    // 正面で床の照り返しが強いと裾が白く浮く。弱い光と斜めから見たしわのつやは残す。
    float level=dot(around,vec3(.2126,.7152,.0722));
    float grazing=smoothstep(.08,.68,1.-dot(normal,eye));
    soft*=mix(inversesqrt(.36+144.*level*level),1.,grazing);
    ReflectedLight evening=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.));
    IncidentLight west;
    west.direction=normalize((viewMatrix*vec4(-1.,.17,.14,0.)).xyz);
    west.color=vec3(1.,.628,.31)*2.5*clothSun;
    west.visible=true;
    RE_Direct(west,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,evening);
    reflectedLight.directSpecular=mix(reflectedLight.directSpecular,evening.directSpecular,fieldWeight);
    reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,soft,fieldWeight);
  }
`

// 輪郭では画素の中心が三角形の外に出て、細い面の色や法線が極端な値になる。
// three.js が後で展開する include にも効くよう、varying の定義をこの材質だけで替える。
function centroid(source: string, direction: 'out' | 'in') {
  return `#undef varying
#define varying centroid ${direction}
${source.replaceAll('centroid varying', 'varying')}`
}

export function actor(field: Field, material: MeshStandardMaterial) {
  const cloth = material.name === 'HeroShell' || material.name === 'HeroTrouser'
  const skin = material.defines?.PASSENGER_SKIN === 1
  return {
    key: cloth ? 'platform-grid-cloth' : 'platform-grid',
    compile(program: WebGLProgramParametersWithUniforms) {
      program.uniforms.platformGrid = field.uniforms.platformGrid
      let source = replace(
        program.fragmentShader,
        '#include <aomap_fragment>',
        `${lighting}${cloth ? clothGloss : ''}#include <aomap_fragment>`,
      )
      if (cloth)
        source = replace(
          source,
          'float direct=sunlight(worldPoint+N*.004);',
          'float direct=clothSun;',
        )
      // 2 画素おきに読む位置が奇数と偶数で入れ替わると、髪や袖の細い影がちらつく。
      source = replace(
        source,
        'vec2 pixel=q.xy*size-.5;',
        'vec2 pixel=q.xy*size-.5, cell=floor(pixel*.5+.5)*2.;',
      )
      source = replace(
        source,
        'vec2 d=offset-fract(pixel);',
        'vec2 d=offset+cell-pixel;',
      )
      source = replace(
        source,
        '(floor(pixel)+offset+.5)/size',
        '(cell+offset+.5)/size',
      )
      // 近くの影と遠くの影は 0.27〜0.72 m の間で入れ替わる。掛けると、一様に遮られた所にも直射が最大 25% 残る。
      source = replace(
        source,
        '(sum/total)*(1.-roof)',
        'max(0.,sum/total-roof)',
      )
      source = replace(
        source,
        'float floorLight=sunlight(',
        'float floorLight=fieldWeight>=1.?0.:sunlight(',
      )
      source = replace(
        source,
        'outgoingLight*=.735+vec3(.36,.34,.31)*floorLight+amber*direct*.085;',
        `
        outgoingLight*=mix(.735+vec3(.36,.34,.31)*floorLight+amber*direct*.085,vec3(1.),fieldWeight);`,
      )
      // 肌を上向きほど明るくする補正は、元の天井灯の下だけに残す。
      if (skin)
        source = replace(
          source,
          'reflectedLight.indirectDiffuse *= 1.34+.46*sky;',
          'reflectedLight.indirectDiffuse *= mix(1.34+.46*sky,1.,fieldWeight);',
        )
      if (source.includes('vec3 neutral=mix(')) {
        source = source.replace(
          /(vec3 neutral=mix|reflectedLight\.(?:in)?directSpecular=mix)([^;]+),\.88\);/g,
          '$1$2,.88*(1.-fieldWeight));',
        )
      }
      program.vertexShader = centroid(program.vertexShader, 'out')
      program.fragmentShader = centroid(lightGLSL + source, 'in')
    },
  }
}
