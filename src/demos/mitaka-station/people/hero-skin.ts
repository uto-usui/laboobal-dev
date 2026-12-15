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
      specularBRDF = mix(specularBRDF,mix(specularBRDF,wide,.76)*specularVisibility*.69,detailSkin);
    }
  `,
  )
  .replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
    `
    if(detailSkin>0.){
      float incidence = dot(geometryNormal,directLight.direction);
      vec3 scatter=texture2D(diffusionMap,vec2(.5+.5*incidence,curvature)).rgb;
      scatter+=vec3(.36,.071,.030)*ear*smoothstep(.0,.8,-incidence);
      // 西日では赤・緑の強い直射に比べて青い空からの散乱も残る。
      float warm=smoothstep(.5,1.55,directLight.color.r-directLight.color.b);
      float cool=smoothstep(.16,.56,directLight.color.b-directLight.color.r);
      vec3 fill=(vec3(-.09,.19,.59)*warm-vec3(.014,.17,.38)*cool)*head;
      irradiance=mix(irradiance,(directLight.color+fill)*scatter,detailSkin);
    }
    reflectedLight.directDiffuse+=irradiance*diffuseBRDF*(1.-F);
  `,
  )

export function skin(
  program: Shader,
  scatter: T.Texture,
  cavity: T.Texture,
  response: T.Vector3,
  bare = false,
) {
  program.uniforms.headResponse = { value: response }
  program.uniforms.diffusionMap = { value: scatter }
  program.uniforms.cavityMap = { value: cavity }
  program.vertexShader =
    'varying float ear, head, skinY;\n' +
    program.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    skinY=position.y;
    head=smoothstep(1.37,1.42,position.y);
    ear=smoothstep(.068,.079,abs(position.x))*(1.-smoothstep(.018,.044,abs(position.z-.026)))
        *(1.-smoothstep(.024,.049,abs(position.y-1.56)));
  `,
    )
  program.fragmentShader = program.fragmentShader
    .replace(
      '#include <lights_physical_pars_fragment>',
      `
      uniform vec3 headResponse;
      uniform sampler2D diffusionMap,cavityMap;
      varying float ear, head, skinY;
      float curvature, detailSkin, specularVisibility;
    ${light}`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      detailSkin=isOrthographic?1.:1.-smoothstep(3.6,4.4,length(vViewPosition));
      if(detailSkin>0.){
        float radius=max(.00001,length(fwidth(vViewPosition)));
        curvature=clamp(.085+.00238*length(fwidth(nonPerturbedNormal))/radius,.08,.88);
        float cavity=texture2D(cavityMap,vMapUv).r;
        float slope=1.-clamp(dot(normal,nonPerturbedNormal),0.,1.);
        specularVisibility=(.32+.68*cavity)*exp(-8.*slope-1.6*length(fwidth(normal)));
        normal=normalize(mix(nonPerturbedNormal,normal,.73*(1.-ear*.92)));
        // 色は既に線形。駅の白色灯で測った拡散反射の不足分を補う。
        vec3 bodyResponse=${bare ? 'vec3(4.75,1.84,2.52)' : 'vec3(1.14,1.19,1.32)'};
        vec3 responseAtPoint=mix(bodyResponse,headResponse,head);
        ${
          bare
            ? `
          // 手首は別素材の前腕と接する。手のひら側に残る天井の照り返しを弱める。
          float wrist=smoothstep(.79,.843,skinY)*(1.-smoothstep(.87,.92,skinY));
          responseAtPoint*=mix(vec3(1.),vec3(.90,.82,.89),wrist);
          // 首から顎、額へと変わる遮蔽。こめかみと首筋に偏る赤を抑える。
          float neck=1.-smoothstep(1.45,1.493,skinY);
          float brow=smoothstep(1.595,1.616,skinY);
          responseAtPoint*=mix(vec3(1.),vec3(1.18,1.47,1.19),neck);
          responseAtPoint*=mix(vec3(1.),vec3(1.63,1.99,1.99),brow);
        `
            : ''
        }
        diffuseColor.rgb*=mix(vec3(1.),responseAtPoint,detailSkin);
      }
    `,
    )
    .replace(
      '#include <aomap_fragment>',
      `
      #include <aomap_fragment>
      #if NUM_HEMI_LIGHTS > 0
        float sky = dot(normal,hemisphereLights[0].direction);
        reflectedLight.indirectDiffuse *= 1.+detailSkin*(.37+.59*sky);
        ${
          bare
            ? `
          // 顎の下から鎖骨へ近づくにつれ、服からの反射を裸の肩と同じ色に寄せる。
          float collar=(1.-smoothstep(1.405,1.47,skinY))*smoothstep(1.34,1.394,skinY);
          reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,vec3(2.01,1.014,.821),collar*.68*detailSkin);
        `
            : ''
        }
      #endif
    `,
    )
}
