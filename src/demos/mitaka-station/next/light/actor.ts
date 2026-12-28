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
