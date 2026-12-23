import type { Shader } from './hero-material'

// 順に、画像 1 枚が覆う幅 (mm)、糸の間隔 (mm)、綾の強さ、毛羽の反射、直射のつや。
const cloths: Record<string, [number, number, number, number, number]> = {
  HeroShell: [1437, 0.7, 0.3, 0.012, 0.75],
  HeroTrouser: [1222, 1.2, 1, 0.045, 0.35],
  HeroTee: [844, 1.3, 0.35, 0.06, 0.35],
}

export const isHeroCloth = (name: string) => name in cloths

export function cloth(program: Shader, name: string) {
  const [span, pitch, twill, fuzz, gloss] = cloths[name]
  program.fragmentShader = program.fragmentShader
    .replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      #ifdef USE_NORMALMAP_TANGENTSPACE
      {
        // 糸は画像に焼くと数 mm の粗さになるため、近づいたときだけ式で足す。
        vec2 yarn=vNormalMapUv*${(span / pitch).toFixed(1)};
        float near=1.-smoothstep(.22,.62,max(length(dFdx(yarn)),length(dFdy(yarn))));
        if(near>0.){
          float diagonal=6.2832*(yarn.x+yarn.y);
          float weft=6.2832*2.*yarn.y;
          vec2 tilt=vec2(cos(diagonal))*${twill.toFixed(2)}+vec2(0.,cos(weft)*.35);
          normal=normalize(normal+tbn*vec3(tilt*.17*near,0.));
          diffuseColor.rgb*=1.+near*(.13*${twill.toFixed(2)}*sin(diagonal)+.05*sin(weft));
        }
      }
      #endif
    `,
    )
    .replace(
      '#include <aomap_fragment>',
      `
      #include <aomap_fragment>
      #ifdef USE_AOMAP
        // 影の画像は布の重なりほど細かくない。しわの谷とフードの下は直射も弱める。
        reflectedLight.directDiffuse*=mix(.15,1.,smoothstep(.3,.92,ambientOcclusion));
        reflectedLight.directSpecular*=${gloss.toFixed(2)}*ambientOcclusion;
        // 鋭い折れ線が灯りの向きにそろうと、布ではなく濡れた線に見える。
        reflectedLight.directSpecular=min(reflectedLight.directSpecular,diffuseColor.rgb*.2);
        reflectedLight.indirectSpecular=min(reflectedLight.indirectSpecular,diffuseColor.rgb*.2);
      #endif
      // 灯りの色がそのまま乗ると、左右の暖色と青がたるみごとに分かれ、しま模様の布に見える。
      // 明るさは変えずに色だけを戻す。
      const vec3 luma=vec3(.2126,.7152,.0722);
      vec3 lit=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
      vec3 tint=lit/max(diffuseColor.rgb,vec3(.004));
      float level=dot(tint,luma);
      vec3 neutral=mix(vec3(1.),level/max(tint,vec3(.0001)),.88);
      reflectedLight.directDiffuse*=neutral;
      reflectedLight.indirectDiffuse*=neutral;
      reflectedLight.directSpecular=mix(reflectedLight.directSpecular,vec3(dot(reflectedLight.directSpecular,luma)),.88);
      reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,vec3(dot(reflectedLight.indirectSpecular,luma)),.88);
      float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      reflectedLight.indirectDiffuse+=level*rim*${fuzz.toFixed(3)}*mix(vec3(.5),diffuseColor.rgb*3.,.6);
    `,
    )
}
