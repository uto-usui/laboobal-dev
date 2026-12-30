import type { WebGLProgramParametersWithUniforms } from 'three'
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
  #include <aomap_fragment>
`

export function actor(field: Field, skin: boolean) {
  return {
    key: 'platform-grid',
    compile(program: WebGLProgramParametersWithUniforms) {
      program.uniforms.platformGrid = field.uniforms.platformGrid
      let source = replace(
        program.fragmentShader,
        '#include <aomap_fragment>',
        lighting,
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
      program.fragmentShader = lightGLSL + source
    },
  }
}
