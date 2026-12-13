import * as T from 'three'
import { surface } from './surface'

// 布の上で織り目が滑らないよう、各関節のローカル座標で生地を引く。
export function clothing() {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.77,
  })
  mat.onBeforeCompile = (program) => {
    program.uniforms.weave = { value: clothMap }
    program.vertexShader =
      'varying vec3 localPoint;\n' +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPoint=position;',
      )
    program.fragmentShader =
      'varying vec3 localPoint; uniform sampler2D weave;\n' +
      program.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 q=localPoint.xy+vec2(.51,-.13)*localPoint.z;
      vec4 fine=texture2D(weave,q*3.8);
      vec4 large=texture2D(weave,q*.84);
      float t=abs(localPoint.x)+localPoint.y*.38;
      float crease=sin(137.*localPoint.y+3.8*sin(27.*t)+2.*large.a);
      float canvas=smoothstep(.16,.19,-localPoint.z);
      float fiber=.58*(fine.b-.5)+.28*(large.a-.5);
      diffuseColor.rgb*=1.+fiber+crease*.023*(1.-canvas);
      diffuseColor.rgb*=1.-.20*smoothstep(.27,.34,abs(localPoint.y))*(1.-canvas);
      if(canvas>.9 && localPoint.y>.28){
        float stitch=1.-smoothstep(.0,.0014,abs(abs(localPoint.x)-.101));
        diffuseColor.rgb+=stitch*.19*step(.4,fract(132.*localPoint.y));
      }
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       roughnessFactor = clamp(.76-.29*canvas+(large.a-.5)*.35,.28,.94);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
       #include <normal_fragment_maps>
       normal=normalize(normal+vec3((fine.rg-.5)*.19,0.));
    `,
        )
  }
  return mat
}
const clothMap = surface()
