import * as T from 'three'
import type { Shader } from './hero-material'

// Penner の事前積分。曲率ごとに円弧に入る光を各波長の散乱距離で平均する。
// 画面全体のぼかしを増やさず、まぶたを越えて白目や髪の色が混ざるのも避ける。
export function diffusion() {
  const width = 96,
    height = 32
  const pixels = new Uint8Array(width * height * 4)
  const spread = [2.5, 1.2, 0.72]
  for (let y = 0; y < height; y++) {
    const curvature = (0.42 * y) / (height - 1)
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4
      const angle = Math.acos((2 * x) / (width - 1) - 1)
      let total = 0
      const rgb = [0, 0, 0]
      for (let i = -16; i <= 16; i++) {
        const d = i / 4
        const weight = Math.exp(-0.5 * d * d)
        total += weight
        for (let k = 0; k < 3; k++)
          rgb[k] +=
            weight * Math.max(0, Math.cos(angle + curvature * spread[k] * d))
      }
      for (let k = 0; k < 3; k++)
        pixels[offset + k] = Math.round((255 * rgb[k]) / total)
      pixels[offset + 3] = 255
    }
  }
  const lut = new T.DataTexture(pixels, width, height)
  lut.magFilter = lut.minFilter = T.LinearFilter
  lut.needsUpdate = true
  return lut
}

const light = T.ShaderChunk.lights_physical_pars_fragment
  .replace(
    'vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',
    `
    PhysicalMaterial oil = material;
    oil.roughness = mix(material.roughness,max(.32,material.roughness*.82),detailSkin);
    vec3 specularBRDF = BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,oil);
    if(detailSkin>0.){
      PhysicalMaterial soft = material;
      soft.roughness = min(1.,material.roughness*.81+.28);
      vec3 wide = BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,soft);
      specularBRDF = mix(specularBRDF,mix(specularBRDF,wide,.64)*specularVisibility*.91,detailSkin);
    }
  `,
  )
  .replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
    `
    if(detailSkin>0.){
      float incidence = dot(geometryNormal,directLight.direction);
      vec3 scatter=texture2D(diffusionMap,vec2(.5+.5*incidence,curvature)).rgb;
      scatter+=vec3(.36,.071,.030)*ear*flush.x*smoothstep(.0,.8,-incidence);
      // 西日では赤・緑の強い直射に比べて青い空からの散乱も残る。
      float warm=smoothstep(.5,1.55,directLight.color.r-directLight.color.b);
      float cool=smoothstep(.16,.56,directLight.color.b-directLight.color.r);
      vec3 fill=(vec3(-.09,.19,.59)*warm-vec3(.014,.17,.38)*cool)*head;
      irradiance=mix(irradiance,(directLight.color+fill)*scatter,detailSkin);
    }
    reflectedLight.directDiffuse+=irradiance*diffuseBRDF*(1.-F);
  `,
  )

// 首から下と手の色の補正、耳の透過と襟足の刈り跡の強さ。GLB の portrait に書けば人物ごとに変えられる。
export type Complexion = {
  body: [number, number, number]
  flush: [number, number]
}
const usual: Complexion = { body: [1.14, 1.19, 1.32], flush: [1, 1] }

export function skin(
  program: Shader,
  scatter: T.Texture,
  cavity: T.Texture | undefined,
  response: T.Vector3,
  bare = false,
  complexion = usual,
) {
  program.uniforms.bodyTone = { value: new T.Vector3(...complexion.body) }
  program.uniforms.flush = { value: new T.Vector2(...complexion.flush) }
  program.uniforms.headResponse = { value: response }
  program.uniforms.diffusionMap = { value: scatter }
  if (cavity) program.uniforms.cavityMap = { value: cavity }
  program.vertexShader =
    'varying float ear, head, skinY; varying vec3 facePoint;\n' +
    program.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    skinY=position.y;
    facePoint=vec3(abs(position.x),position.y,position.z);
    head=smoothstep(1.37,1.42,position.y);
    ear=smoothstep(.068,.079,abs(position.x))*(1.-smoothstep(.018,.044,abs(position.z-.026)))
        *(1.-smoothstep(.024,.049,abs(position.y-1.56)));
  `,
    )
  program.fragmentShader = program.fragmentShader
    .replace(
      '#include <lights_physical_pars_fragment>',
      `
      uniform vec3 headResponse,bodyTone;
      uniform vec2 flush;
      uniform sampler2D diffusionMap,cavityMap;
      varying float ear, head, skinY;
      varying vec3 facePoint;
      float patchAt(vec2 p, vec2 center, vec2 extent) {
        vec2 delta=(p-center)/extent;
        return exp(-dot(delta,delta));
      }
      float curvature, detailSkin, specularVisibility;
      #ifdef CROWD_SKIN
        float film;
      #endif
    ${light}`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      detailSkin=isOrthographic?1.:1.-smoothstep(5.2,9.,length(vViewPosition));
      float radius=max(.00001,length(fwidth(vViewPosition)));
      if(detailSkin>0.){
        curvature=clamp(.13+.0031*length(fwidth(nonPerturbedNormal))/radius,.1,.91);
        float cavity=${cavity ? 'texture2D(cavityMap,vMapUv).r' : '.76'};
        float slope=1.-clamp(dot(normal,nonPerturbedNormal),0.,1.);
        specularVisibility=(.4+.6*cavity)*exp(-6.*slope-1.3*length(fwidth(normal)));
        normal=normalize(mix(nonPerturbedNormal,normal,.84*(1.-ear*.92)));
        #ifdef USE_NORMALMAP_TANGENTSPACE
          // 接写でだけ一段細かい毛穴の法線を補う。耳、手や首には顔のきめを延ばさない。
          float pore=(1.-smoothstep(.00042,.00155,radius))*smoothstep(1.46,1.505,skinY)
                     *smoothstep(.072,.115,facePoint.z);
          vec2 micro=texture2D(normalMap,vNormalMapUv,-1.0).rg-texture2D(normalMap,vNormalMapUv,.7).rg;
          normal=normalize(normal+tbn*vec3(micro*1.05*pore,0.));
        #endif
      }
      // 地色の補正は縮小画像にも必要。毛穴と同じ距離で弱めると、
      // 遠ざかった人の顔だけが灰色に変わってしまう。
      vec3 bodyResponse=${bare ? 'vec3(3.53,2.39,2.47)' : 'bodyTone'};
      vec3 responseAtPoint=mix(bodyResponse,headResponse,head);
      ${
        bare
          ? `
          // 前腕の狭い UV へ顔の法線が伸びるのを防ぎ、手の甲へつなぐ。
          if(skinY<1.31){
            normal=normalize(mix(normal,nonPerturbedNormal,.94));
            roughnessFactor=.59;
          }
          responseAtPoint*=mix(vec3(1.),vec3(.79,1.02,1.01),head);
          // 首から顎、額へと変わる遮蔽。こめかみと首筋に偏る赤を抑える。
          float neck=1.-smoothstep(1.45,1.493,skinY);
          float brow=smoothstep(1.595,1.616,skinY);
          responseAtPoint*=mix(vec3(1.),vec3(1.16,1.36,1.11),neck*head);
          responseAtPoint*=mix(vec3(1.),vec3(1.63,1.99,1.99),brow);
        `
          : ''
      }
      diffuseColor.rgb*=responseAtPoint;
      #ifdef CROWD_SKIN
        vec3 distantColor=diffuseColor.rgb;
      #endif
      if(head>.5${cavity ? '' : ' && detailSkin>0.'}){
        // くぼみには焼き込んだ陰がある。暗部ほど血色を残し、鼻筋や額の反射を細くする。
        vec2 p=facePoint.xy;
        float front=smoothstep(.067,.128,facePoint.z);
        float orbit=patchAt(p,vec2(.032,1.584),vec2(.029,.017));
        float cheek=patchAt(p,vec2(.044,1.552),vec2(.023,.021));
        float nose=patchAt(p,vec2(.002,1.552),vec2(.013,.028));
        float brow=patchAt(p,vec2(.019,1.620),vec2(.038,.026));
        float lips=patchAt(p,vec2(.003,1.515),vec2(.022,.008));
        float blush=front*(cheek*.73+nose*.41);
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.012,.964,.959),blush);
        // 肌の色むらはきめより広い。顔の動きと一緒に運ぶため、元の UV で中間の帯域を拾う。
        vec3 small=texture2D(map,vMapUv,-.86).rgb;
        vec3 large=texture2D(map,vMapUv,1.53).rgb;
        float fine=(1.-smoothstep(.00044,.0022,radius))*front;
        float grain=dot(small-large,vec3(.33,.51,.16));
        diffuseColor.rgb*=max(.74,1.+clamp(grain*1.55,-.24,.22)*fine);
        // 眼窩や鼻の真下を均一な面にせず、左右の小鼻の下に浅い陰を残す。
        float nostril=patchAt(p,vec2(.010,1.539),vec2(.004,.0019));
        diffuseColor.rgb*=1.-.37*nostril*smoothstep(.128,.147,facePoint.z);
        ${
          cavity
            ? `
          // 顎の下では正面から投影した UV が折り返す。首と共有する
          // 境目だけ広い範囲の色を使い、投影の切れ目をなじませる。
          float jaw=(1.-smoothstep(1.476,1.493,p.y))*smoothstep(.074,.109,facePoint.z);
          float lod=log2(float(textureSize(map,0).x)*.048);
          vec3 local=textureLod(map,vMapUv,lod).rgb;
          diffuseColor.rgb*=mix(vec3(1.),clamp(local/max(small,vec3(.04)),.65,1.45),.93*jaw);
          // 短く刈った後頭部。肌を明るくする補正が毛束のすき間まで届くと赤く光る。
          float nape=smoothstep(1.514,1.565,p.y)*(1.-smoothstep(-.012,.019,facePoint.z));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.20,.32,.43),nape*flush.y);
          float neckShadow=(1.-smoothstep(1.46,1.507,p.y))*smoothstep(.047,.113,facePoint.z);
          diffuseColor.rgb*=1.-.16*neckShadow;
        `
            : ''
        }
        ${
          !cavity
            ? `
          // こめかみと頬の外側は頭髪から、顎の下は襟から陰を受ける。
          float side=smoothstep(.042,.074,p.x)*(1.-smoothstep(.065,.129,facePoint.z));
          float temple=smoothstep(1.557,1.629,p.y);
          float neck=1.-smoothstep(1.45,1.501,p.y);
          diffuseColor.rgb*=1.-.31*temple*side-.09*neck*front;
          diffuseColor.rgb*=1.+.14*orbit*front;
          diffuseColor.rgb*=mix(vec3(1.),vec3(1.03,.95,.96),ear);
          #ifdef CROWD_SKIN
            film=front*(nose+.67*brow+.38*cheek+.79*lips+.37*orbit)
                *smoothstep(.13,.50,diffuseColor.r);
            diffuseColor.rgb=mix(distantColor,diffuseColor.rgb,detailSkin);
          #endif
        `
            : ''
        }
        float oil=front*max(max(nose,.65*brow),.78*lips);
        roughnessFactor=clamp(roughnessFactor-.061*oil+.31*grain*fine,.31,.79);
      }
    `,
    )
    .replace(
      '#include <aomap_fragment>',
      `
      #include <aomap_fragment>
      #if NUM_HEMI_LIGHTS > 0
        float sky = dot(normal,hemisphereLights[0].direction);
        reflectedLight.indirectDiffuse *= 1.34+.46*sky;
        if(head>.5 && detailSkin>0.){
          // 顎の裏へは襟や首が映る。下から見上げても直射の反射を出さない。
          float underside=(1.-smoothstep(1.481,1.511,skinY))*(1.-smoothstep(-.68,-.26,sky));
          reflectedLight.indirectSpecular*=1.-.958*underside;
          reflectedLight.directSpecular*=1.-.958*underside;
          // 帯状の天井灯。光沢は表皮の法線に沿い、頬を横切る反射は幅を持たせる。
          vec3 V=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
          vec3 H=normalize(V+normalize(hemisphereLights[0].direction+vec3(.19,0.,.29)));
          float nh=clamp(dot(normal,H),0.,1.);
          float lobe=pow(nh,mix(104.,17.,roughnessFactor));
          float sheen=1.-smoothstep(.30,.71,roughnessFactor);
          float facing=clamp(dot(V,normal),0.,1.);
          float fuzz=pow(1.-facing,3.)*smoothstep(-.12,.65,sky);
          #ifdef CROWD_SKIN
            // 天井の広い反射と横長の灯具。頬の側面に光を回し、
            // 鼻と唇にだけ、きめで途切れる幅の狭いつやを残す。
            float elevation=dot(reflect(-V,normal),hemisphereLights[0].direction);
            float lamp=exp(-23.*(elevation-.62)*(elevation-.62));
            float power=specularVisibility*detailSkin*film;
            reflectedLight.indirectSpecular+=hemisphereLights[0].skyColor*power*
              (lamp*(.009+.064*sheen)*facing+.017*smoothstep(.13,.67,elevation));
            reflectedLight.indirectDiffuse*=.915+.135*facing;
          #endif
          reflectedLight.indirectSpecular+=hemisphereLights[0].skyColor*detailSkin*
            (specularVisibility*lobe*(.033+.107*sheen)+vec3(1.,.69,.55)*.042*fuzz);
        }
        ${
          bare
            ? `
          // 顎の下から鎖骨へ近づくにつれ、服からの反射を裸の肩と同じ色に寄せる。
          float collar=(1.-smoothstep(1.405,1.47,skinY))*smoothstep(1.34,1.394,skinY);
          reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,vec3(2.01,1.014,.821),collar*.68);
        `
            : ''
        }
      #endif
    `,
    )
}
