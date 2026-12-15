import * as T from 'three'
import type { Shader } from './hero-material'

// Karis の近似に沿って、毛の長さ方向の分布と周方向の分布を分ける。
// 光が表面で返る R、透過する TT、内部で一度反射する TRT を別々にずらす。
const fiber = `
uniform sampler2D bundleFlow;
vec3 strand;
vec2 section;
float closeHair;
#ifdef LONG_HAIR
float fiberTint;
// 同じ束の細い毛はゆるく交差する。隣り合う筋の強さと間隔を変え、
// 画面で区別できなくなる前に平均色へ戻す。
float grain(float x, float seed) {
  float aa=1.-smoothstep(.34,1.12,fwidth(x));
  vec2 cells=floor(x)+vec2(0.,1.);
  vec2 value=fract(sin(cells*17.17+seed)*4314.34);
  return (mix(value.x,value.y,smoothstep(0.,1.,fract(x)))-.5)*aa;
}
float fineStrands(vec2 tile, float seed) {
  float s=tile.x+.022*sin(tile.y*6.+seed)+.016*sin(8.*tile.x+3.*tile.y);
  return grain(s*58.,seed)*1.12+grain((s-.048*tile.y)*28.,seed+.37)*.59;
}
#endif

vec3 scatterHair(vec3 L, vec3 V, vec3 N, vec3 pigment) {
  float l = clamp(dot(strand,L),-.999,.999);
  float v = clamp(dot(strand,V),-.999,.999);
  float c = max(.001, sqrt((1.-l*l)*(1.-v*v)));
  float azimuth = clamp((dot(L,V)-l*v)/c,-1.,1.);
  float halfPhi = sqrt(.5+.5*azimuth);
  float cosD = sqrt(max(.04,.5+.5*(c+l*v)));
  // 前髪の先は根元より光を狭く返す。光源の広さを分散に含める。
  float width = mix(.32,.245,section.y);
  vec3 sigma = vec3(width * (.72+.47*halfPhi),width*.68,width*1.72);
  vec3 shift = vec3(-.14*halfPhi,.055,.21);
  vec3 angle = (l+v-shift)/sigma;
  vec3 M = .39894 * exp(-.5*angle*angle)/sigma;
  float F = .0465+.9535*pow(1.-min(1.,cosD*halfPhi),5.);
  float FT = .0465+.9535*pow(1.-cosD*.83,5.);
  float T2 = (1.-FT)*(1.-FT);
  vec3 dye = clamp(pigment,vec3(.001),vec3(.9));
  float R = M.x*F*.25*halfPhi;
  vec3 TT = M.y*T2*exp(-3.65*azimuth-3.98)*pow(dye,vec3(.65/cosD));
  vec3 TRT = M.z*T2*FT*exp(17.*azimuth-16.78)*pow(dye,vec3(.8/cosD));

  #ifdef LONG_HAIR
    // 長い毛束の表面反射と内部反射を強め、暗い束でも毛流れが見えるようにする。
    R*=1.42*fiberTint;
    TRT*=1.85*fiberTint;
  #endif
  // 同じ束の光源側を探す。板より手前に出た毛が奥の毛を隠す。
  vec2 offset = vec2(dot(L,vTangent),dot(L,vBitangent))*2.6;
  vec4 edge = texture2D(bundleFlow,vMapUv+offset/vec2(textureSize(bundleFlow,0)));
  float cover = max(0.,edge.b-section.x)*24.;
  float visibility = exp(-.39*cover-.60*(1.-section.y));
  // 逆光が頭を通り抜けないように、頭皮の裏を向いた束ほど透過光を弱める。
  float front = smoothstep(-.58,.73,dot(L,N));
  return visibility*((.21+.79*front)*(1.48*R+TRT)+TT*(.019+.30*front));
}
`
const lighting = T.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
  `if(closeHair>0.){
    vec3 fiberLight=scatterHair(directLight.direction,geometryViewDir,geometryNormal,material.diffuseColor);
    reflectedLight.directSpecular += directLight.color * fiberLight * closeHair;
  }`,
)

export function hair(program: Shader, flow: T.Texture, trimShape: T.Vector2) {
  program.uniforms.trimShape = { value: trimShape }
  program.uniforms.bundleFlow = { value: flow }
  const trim =
    'varying float trimLine, temple;\n#ifdef LONG_HAIR\nvarying float ends;\n#endif\n'
  program.vertexShader =
    'uniform vec2 trimShape;\n' +
    trim +
    program.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    #ifdef LONG_HAIR
      ends=1.-smoothstep(1.359,1.454,position.y);
    #endif
    // 刈り上げの境界は、首を振っても襟足と耳の後ろに追従させる。
    float side=smoothstep(.005,.043,position.z);
    // 耳の上は下毛が見える長さまで刈り込み、板の先を地肌に溶かす。
    temple=trimShape.x*smoothstep(.057,.080,abs(position.x))*(1.-smoothstep(.026,.067,abs(position.z-.037)))
           *(1.-smoothstep(1.614,1.671,position.y));
    trimLine=trimShape.y*(1.-smoothstep(1.522+side*.071,1.570+side*.055,position.y));
  `,
    )
  program.fragmentShader =
    trim +
    program.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', fiber + lighting)
      .replace(
        '#include <alphatest_fragment>',
        `
      #if defined(LONG_HAIR) && defined(HAIR_COVERAGE) && !defined(ALPHA_TO_COVERAGE)
        if(opacity<1.){
          diffuseColor.a=opacity;
        }else{
          float span=clamp(fwidth(diffuseColor.a),.25,.57);
          float area=smoothstep(max(.02,alphaTest-span*.51),.35+span*.39,diffuseColor.a);
          if(area<mix(.145,.075,ends))discard;
          // 濃い下毛は不透明のまま残す。肩より下の毛先でだけ被覆率を連続にする。
          diffuseColor.a=mix(smoothstep(.07,.26,area),min(1.,area*1.12),ends);
        }
      #elif defined(ALPHA_TO_COVERAGE)
        float filterWidth=clamp(fwidth(diffuseColor.a),.25,.57);
        diffuseColor.a*=1.-.86*max(trimLine,temple);
        diffuseColor.a=smoothstep(max(.02,alphaTest-filterWidth*.51),
                                  .35+filterWidth*.39+temple*(.13/.88),diffuseColor.a);
        if(diffuseColor.a<=0.) discard;
      #elif defined(HAIR_COVERAGE)
        diffuseColor.a=opacity;
      #else
        if(diffuseColor.a*(1.-.86*max(trimLine,temple))<alphaTest) discard;
        diffuseColor.a=opacity;
      #endif
    `,
      )
      .replace(
        '#include <aomap_fragment>',
        `
      #include <aomap_fragment>
      #if NUM_HEMI_LIGHTS > 0
        // 天井側の広い光。面の向きだけで明るさを決めると後頭部の流れが消える。
        if(closeHair>0.){
          vec3 top=hemisphereLights[0].direction;
          vec3 V=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
          vec3 lamp=normalize(top+.24*V);
          vec3 reflection=scatterHair(lamp,V,normal,diffuseColor.rgb);
          #ifdef LONG_HAIR
            // 天井の帯状の光を頭頂から肩へ続く毛流れで受け、束の深さで弱める。
            vec3 panel=normalize(top+.42*V+vec3(-.32,0.,0.));
            float band=dot(strand,normalize(panel+V))-.09;
            float glint=exp(-band*band*26.)*smoothstep(.05,.8,dot(normal,V));
            reflectedLight.indirectSpecular+=hemisphereLights[0].skyColor*
              (.067*glint*mix(.46,1.,section.x)*fiberTint)*closeHair;
          #endif
          reflectedLight.indirectSpecular+=min(reflection,vec3(.045))*hemisphereLights[0].skyColor*
            (.38+1.1*smoothstep(-.29,.9,dot(normal,top)))*closeHair;
        }
      #endif
    `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      // glTF の V は Blender と逆向き。表裏のどちらから見ても根から先にそろえる。
      normal=normalize(vNormal);
      closeHair=isOrthographic?1.:1.-smoothstep(3.5,4.4,length(vViewPosition));
      if(closeHair>0.){
        vec4 strandInfo=texture2D(bundleFlow,vMapUv);
        vec2 flow=strandInfo.xy*2.-1.;
        strand=normalize(vTangent*flow.x-vBitangent*max(.08,flow.y));
        section=strandInfo.ba;
        diffuseColor.rgb*=mix(1.,1.10+.30*section.y,closeHair);
        #ifdef LONG_HAIR
          vec2 tile=vMapUv*vec2(textureSize(bundleFlow,0))/vec2(32.,80.);
          float bundle=floor(tile.x)+64.*floor(tile.y);
          float seed=fract(sin(bundle*71.93)*4732.77);
          fiberTint=1.+fineStrands(tile,seed*6.283);
          diffuseColor.rgb*=mix(1.,fiberTint*(.94+.12*seed),closeHair);
        #endif
        diffuseColor.rgb+=trimLine*vec3(.073,.047,.035);
      }
    `,
      )
}
