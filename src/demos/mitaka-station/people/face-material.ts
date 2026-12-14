import * as T from 'three'

// 長い波長ほど明暗の境を越えて届く。拡散反射だけを広げ、鏡面の形は残す。
const skinLight = T.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
  `float incident = dot(geometryNormal, directLight.direction);
   vec3 width = vec3(.36,.19,.12);
   vec3 edge = max(width - abs(incident),vec3(0.));
   vec3 wrap = edge * edge / (4. * width);
   vec3 back = vec3(.22,.035,.013) * skinResponse.x * smoothstep(.04,.85,-incident);
   reflectedLight.directDiffuse += (irradiance + directLight.color * (wrap + back)) * diffuseBRDF`,
)

function skin(program: T.WebGLProgramParametersWithUniforms) {
  // 変形前の耳の縁と小鼻の厚みを近似する。手や首には透過光を足さない。
  const weights = 'varying vec2 skinResponse;\n'
  program.vertexShader =
    weights +
    program.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    vec3 p = vec3(abs(position.x),position.y,position.z);
    float ear = smoothstep(.068,.083,p.x)*(1.-smoothstep(.016,.038,abs(p.z-.028)))
                *(1.-smoothstep(.026,.045,abs(p.y-1.564)));
    float nose = smoothstep(.142,.154,p.z)*(1.-smoothstep(.010,.019,p.x))
                 *(1.-smoothstep(.004,.012,abs(p.y-1.545)));
    skinResponse = vec2(ear+.53*nose,smoothstep(1.45,1.5,p.y));`,
    )
  program.fragmentShader =
    weights +
    program.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', skinLight)
      .replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      #ifdef USE_NORMALMAP_TANGENTSPACE
        // 遠くでは通常のミップマップだけを使い、接写でつぶれやすいきめを補う。
        float closeUp = skinResponse.y * (1.-smoothstep(.55,2.1,length(vViewPosition)));
        if(closeUp>0.){
          vec3 fine = texture2D(normalMap,vNormalMapUv,-.92).xyz*2.-1.;
          normal = normalize(normal + tbn * vec3(fine.xy*normalScale,0.) * closeUp * .38);
        }
      #endif
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      // 天井からの光は鼻筋や唇の湿った面で細く、頬では広く反射する。
      vec3 up = normalize(mat3(viewMatrix)*vec3(.16,1.,.1));
      float facing = dot(up,normal);
      vec3 halfDir = normalize(normalize(vViewPosition) + up);
      float shine = pow(max(0.,dot(normal,halfDir)),mix(115.,18.,roughnessFactor));
      float gloss = 1.-smoothstep(.30,.68,roughnessFactor);
      outgoingLight *= 1. + skinResponse.y * (.315*facing-.012);
      outgoingLight += skinResponse.y * (diffuseColor.rgb*.155*max(0.,facing)
        + vec3(1.,.94,.86)*shine*(.018+.24*gloss));
      #include <opaque_fragment>
    `,
      )
}

function cornea(program: T.WebGLProgramParametersWithUniforms) {
  // 環境マップで小さくなった天井灯を補う。反射方向を使い、顔を振ると光点も動かす。
  program.fragmentShader = program.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
    vec3 viewDir = normalize(vViewPosition);
    vec3 ray = inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
    float glint = pow(max(dot(ray,normalize(vec3(.89,.35,.17))),0.),96.)
                + pow(max(dot(ray,normalize(vec3(-.74,.36,.68))),0.),83.);
    // 遠くで光点が1画素より細くなると点滅するので、環境の反射だけに戻す。
    glint *= 1.-smoothstep(.7,2.65,length(vViewPosition));
    float fresnel = pow(1.-clamp(dot(normal,viewDir),0.,1.),5.);
    diffuseColor.a = min(.8,opacity + .24*fresnel + .52*glint);
    outgoingLight = totalSpecular * 1.7 + vec3(1.,.97,.91)*glint*2.35;
    #include <opaque_fragment>
  `,
  )
}

export function faceMaterial(mat: T.MeshStandardMaterial) {
  if (mat.name === 'Skin') {
    mat.defines = { ...mat.defines, PASSENGER_SKIN: 1 }
    mat.onBeforeCompile = skin
  } else if (mat.name === 'Cornea') {
    mat.transparent = true
    mat.depthWrite = false
    mat.onBeforeCompile = cornea
  }
}
