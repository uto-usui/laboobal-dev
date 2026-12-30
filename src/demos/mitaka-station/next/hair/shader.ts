import type * as T from 'three'

const bend = /* glsl */ `
  uniform vec3 hairSlow, hairQuick, hairGust;
  uniform float hairClock;
  attribute vec3 _stem, _bend;
  vec3 bendHair(vec3 at, vec3 up){
    float turn=6.2832*_bend.y;
    vec3 push=mix(hairSlow,hairQuick,_bend.y)
      +hairGust*(.62*sin(hairClock*(17.+9.*_bend.y)+turn)+.38*sin(hairClock*(31.+13.*_bend.y)+turn*2.7));
    push*=_bend.x;
    // 頭へ押しつける分は、頭皮に沿って逃がす。
    push-=min(0.,dot(push,up))*up*.85;
    vec3 bent=_stem+push;
    return at+bent*(length(_stem)/max(length(bent),1e-5))-_stem;
  }
`

// 格子の光を 4 方向から引き、毛の反射と透過を足す。元の環境光と天井灯は屋根を考えないので、格子のある所では使わない。
const glow = /* glsl */ `
  float hairSun=sunlight(worldPoint+fieldNormal*.004);
  if(fieldWeight>0.){
    reflectedLight.directSpecular*=1.-fieldWeight;
    reflectedLight.indirectSpecular*=1.-fieldWeight;
    if(closeHair>0.){
      vec3 eye=normalize(vViewPosition);
      vec3 above=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
      vec3 across=normalize(cross(above,eye));
      // 毛 1 本ごとに傾きと強さをずらし、板の面がまとめて光らないようにする。
      strand=normalize(strand+normal*(section.x-.45)*.5);
      float fine=mix(.35,1.75,smoothstep(.12,.85,section.x));
      // 浅い角度で見える板と、こちらを向いた毛先は、面がまとめて光って紙の切れ端のように見える。
      fine*=mix(.5,1.,smoothstep(0.,.4,abs(dot(normal,eye))))
        *mix(1.,.35,smoothstep(.55,.95,abs(dot(strand,eye))));
      vec3 gathered=vec3(0.);
      for(int i=0;i<4;i++){
        vec3 from=i==0?above+.24*eye:i==1?across+.35*above+.25*eye:i==2?-across+.35*above+.25*eye:-eye+.45*above;
        from=normalize(from);
        vec3 light=bakedLight(worldPoint,inverseTransformDirection(from,viewMatrix));
        // 頭に隠れる向きの光は、毛の外側にしか届かない。
        float open=smoothstep(-.55,.45,dot(from,normal));
        gathered+=light*open*(i==0?2.3:1.9)*min(scatterHair(from,eye,normal,diffuseColor.rgb),vec3(.35));
      }
      reflectedLight.indirectSpecular+=gathered*fine*3.1416*fieldWeight*closeHair;
      vec3 west=normalize((viewMatrix*vec4(normalize(vec3(-1.,.17,.14)),0.)).xyz);
      // 色は next/light の西日と同じ。毛先は後ろからの光を茶色く通す。
      // 面全体を明るくすると毛皮のように見えるので、手前の毛だけを筋に光らせる。
      float ray=.22+3.6*pow(clamp(section.x*1.2,0.,1.),4.);
      vec3 low=vec3(1.,.628,.31)*hairSun*fieldWeight*closeHair;
      reflectedLight.directSpecular+=low*ray*min(scatterHair(west,eye,normal,diffuseColor.rgb),vec3(.6));
      float through=smoothstep(.1,.9,dot(west,-eye))*pow(1.-abs(dot(normal,eye)),2.)*section.y;
      reflectedLight.directSpecular+=low*through*vec3(.55,.30,.17)*.3;
    }
  }
`

export interface Sway {
  hairSlow: T.IUniform<T.Vector3>
  hairQuick: T.IUniform<T.Vector3>
  hairGust: T.IUniform<T.Vector3>
  hairClock: T.IUniform<number>
}

function replace(source: string, from: string, to: string) {
  if (!source.includes(from))
    throw new Error(`髪の材質に差し替える行がありません: ${from}`)
  return source.replace(from, () => to)
}

export function patch(
  program: T.WebGLProgramParametersWithUniforms,
  sway: Sway,
  flow: T.Texture,
) {
  Object.assign(program.uniforms, sway)
  const colored = program.fragmentShader.includes('vec3 scatterHair(')
  program.vertexShader =
    bend +
    replace(
      program.vertexShader,
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed=bendHair(transformed,normal);
      ${
        // 影の描画では板が不透明になる。1〜3 本の毛は、幅 2 mm の帯の影になるので描かない。
        colored ? '' : 'if(_bend.z>.5)transformed=position-_stem;'
      }`,
    )
  if (!colored) return
  program.uniforms.bundleFlow = { value: flow }
  if (!program.fragmentShader.includes('vec3 bakedLight(')) return
  // 毛は布のように光を広げて返さない。西日を地の色に足す分を減らし、筋のつやに任せる。
  program.fragmentShader = replace(
    program.fragmentShader,
    'outgoingLight+=diffuseColor.rgb*amber*direct*(incidence*1.1+.04);',
    'outgoingLight+=diffuseColor.rgb*amber*direct*(incidence*1.1+.04)*(1.-.85*fieldWeight);',
  )
  program.fragmentShader = replace(
    replace(
      program.fragmentShader,
      'vec3 totalDiffuse =',
      `${glow}\n  vec3 totalDiffuse =`,
    ),
    'float direct=sunlight(worldPoint+N*.004);',
    'float direct=hairSun;',
  )
}
