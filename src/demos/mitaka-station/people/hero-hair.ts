import * as T from 'three'
import type { Shader } from './hero-material'

// Karis の近似に沿って、毛の長さ方向の分布と周方向の分布を分ける。
// 光が表面で返る R、透過する TT、内部で一度反射する TRT を別々にずらす。
const fiber = `
#ifndef COMBED_HAIR
uniform sampler2D bundleFlow;
#endif
vec3 strand;
vec2 section;
float closeHair, filament;
#ifdef LONG_HAIR
float fiberTint;
// 隣の板でも色がつながるように、分け目からの距離と高さでゆるく色を変える。
varying float tuft;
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
    R*=1.28*fiberTint;
    TRT*=1.85*fiberTint;
  #endif
  // 同じ束の光源側を探す。板より手前に出た毛が奥の毛を隠す。
  #ifdef COMBED_HAIR
    float visibility = (.56+.44*section.y)*filament;
  #else
  vec2 offset = vec2(dot(L,vTangent),dot(L,vBitangent))*2.6;
  vec4 edge = texture2D(bundleFlow,vMapUv+offset/vec2(textureSize(bundleFlow,0)));
  float cover = max(0.,edge.b-section.x)*24.;
  float visibility = exp(-.39*cover-.60*(1.-section.y));
  #endif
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

export function hair(
  program: Shader,
  flow: T.Texture | undefined,
  trimShape: T.Vector2,
) {
  program.uniforms.trimShape = { value: trimShape }
  if (flow) program.uniforms.bundleFlow = { value: flow }
  const trim = `
    varying float trimLine, temple, fibers;
    #ifdef LONG_HAIR
      varying float ends,belowEar;
    #endif
  `
  program.vertexShader =
    'uniform vec2 trimShape;\n#ifdef LONG_HAIR\nvarying float tuft;\n#endif\n' +
    trim +
    program.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    // 分け目から続く毛束のうねり。視点を変えても濃淡の位置は髪に残る。
    fibers=sin(dot(position,vec3(142.,24.,181.))+.63*sin(position.y*78.));
    #ifdef LONG_HAIR
      tuft=sin(position.x*64.+position.y*9.+position.z*20.);
      belowEar=1.-smoothstep(1.51,1.62,position.y);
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
        '#include <map_fragment>',
        `
        #ifdef LONG_HAIR
          // 細い毛は横方向の縮小で消えやすい。近景でだけ一段細かい縮小画像を使う。
          float nearBlend=(1.-.92*ends)*(1.-smoothstep(1.6,3.5,length(vViewPosition)));
          float outer=smoothstep(.19,.65,1.-vMapUv.y);
          vec4 texel=texture2D(map,vMapUv,-.95*nearBlend);
          diffuseColor.rgb*=texel.rgb;
          diffuseColor.a=texel.a;
          float strandMix=clamp(texel.r/.104-.93,-.69,.87);
        #else
          float nearBlend=isOrthographic?1.:1.-smoothstep(1.45,4.25,length(vViewPosition));
          vec4 texel=texture2D(map,vMapUv,-.72*nearBlend);
          diffuseColor.rgb*=texel.rgb;
          diffuseColor.a=texel.a;
          #ifdef COMBED_HAIR
            // 同じ細い板でも、毛の間に穴の多い毛先と下毛で不透明度を変える。
            float column=floor(vMapUv.x*8.);
            float fine=step(1.5,mod(column,4.));
            if(column!=4.){
              float loose=step(2.5,mod(column,4.));
              diffuseColor.a*=mix(mix(.86,1.14,fine),.74,loose*nearBlend);
              diffuseColor.a*=mix(.61,1.,smoothstep(.059,.24,vMapUv.y));
            }
          #endif
        #endif
        `,
      )
      .replace(
        '#include <alphatest_fragment>',
        `
      #if defined(LONG_HAIR) && defined(HAIR_COVERAGE) && !defined(ALPHA_TO_COVERAGE)
        if(opacity<1.){
          diffuseColor.a=opacity;
        }else{
          float span=clamp(fwidth(diffuseColor.a),.25,.57);
          float area=smoothstep(max(.02,alphaTest-span*.51),mix(.35,.44,nearBlend*outer)+span*.39,diffuseColor.a);
          if(area<mix(.145,.075,ends))discard;
          // 濃い下毛は不透明のまま残す。肩より下の毛先でだけ被覆率を連続にする。
          diffuseColor.a=mix(smoothstep(.055,mix(.26,.47,nearBlend*outer),area),min(1.,area*1.12),ends);
        }
      #elif defined(COMBED_HAIR) && defined(HAIR_COVERAGE) && !defined(ALPHA_TO_COVERAGE)
        // ボブの細い先端は被覆率を連続にする。全身を薄くするときは、
        // 先に深度を描く段階でアルファ値から残す画素を決める。
        if(opacity<1.)diffuseColor.a=opacity;
        else {
          if(diffuseColor.a<.05)discard;
          diffuseColor.a=smoothstep(.044,.662,diffuseColor.a);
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
          // 表面で返る白い帯と毛の内部から返る褐色の帯を毛流れに直交させる。
          vec3 panel=normalize(top+.42*V+vec3(-.32,0.,0.));
          float band=dot(strand,normalize(panel+V))-.07+.032*fibers;
          float visibility=smoothstep(.08,.71,abs(dot(normal,V)));
          float glint=exp(-band*band*34.)*visibility;
          float second=exp(-pow(abs(band+.145),2.)*17.)*visibility;
          float sheen=mix(.44,1.,section.x)*filament*closeHair;
          reflectedLight.indirectSpecular+=hemisphereLights[0].skyColor*sheen*
            (vec3(.085,.09,.10)*glint+vec3(.049,.032,.022)*second);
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
      closeHair=isOrthographic?1.:1.-smoothstep(4.5,8.25,length(vViewPosition));
      if(closeHair>0.){
        #ifdef COMBED_HAIR
          // 共通の髪は V 軸に沿って根から先へ曲げた帯。下毛だけが第5列にある。
          float thread=sin(vMapUv.x*960.+8.*sin(4.*vMapUv.y));
          float depth=clamp(.5+1.66*(texel.r-.013)+.09*fibers,0.,1.);
          strand=normalize(-vBitangent+(.042*thread+.067*fibers)*vTangent);
          section=vec2(depth,clamp(1.-vMapUv.y,0.,1.));
          filament=clamp(.46+5.7*texel.r+.17*fibers+.11*thread*nearBlend,.27,1.37);
          if(column==4.)filament*=.12;
          diffuseColor.rgb*=mix(1.,1.12+.36*section.y+.17*fibers,closeHair);
        #else
          vec4 strandInfo=texture2D(bundleFlow,vMapUv);
          vec2 flow=strandInfo.xy*2.-1.;
          strand=normalize(vTangent*flow.x-vBitangent*max(.08,flow.y));
          section=strandInfo.ba;
          filament=clamp(.44+.75*section.x+.24*fibers,.22,1.16);
          diffuseColor.rgb*=mix(1.,1.16+.34*section.y+.12*fibers,closeHair);
        #endif
        #ifdef LONG_HAIR
          // 細い明暗と光沢はアトラスの毛に追従させ、色の差を板単位で付けない。
          float contrast=mix(1.,max(.15,1.+.44*strandMix),nearBlend);
          fiberTint=(.91+.72*(section.x-.5)+.085*tuft)*mix(1.,contrast,.9);
          diffuseColor.rgb*=mix(contrast,.77+.42*(contrast-1.),belowEar);
          fiberTint*=1.-.3*belowEar;
          filament=fiberTint;
          diffuseColor.rgb*=mix(1.,1.+.085*tuft,closeHair);
        #endif
        diffuseColor.rgb+=trimLine*vec3(.052,.039,.036);
      }
    `,
      )
}
