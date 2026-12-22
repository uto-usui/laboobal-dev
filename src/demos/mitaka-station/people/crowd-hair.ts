import type { Shader } from './hero-material'

// 毛の大半は頭だけに固定してある。肩まで届く毛と襟足だけ首・胸の行列も読む。
// 混ぜた同じ行列で頂点と接線を動かさないと、旋回中に艶が毛から離れる。
const pose = `
  mat4 hairPose=getBoneMatrix(skinIndex.x)*skinWeight.x;
  if(skinWeight.y>0.)hairPose+=getBoneMatrix(skinIndex.y)*skinWeight.y;
  if(skinWeight.z>0.)hairPose+=getBoneMatrix(skinIndex.z)*skinWeight.z;
  hairPose=bindMatrixInverse*hairPose*bindMatrix;
  objectNormal=mat3(hairPose)*objectNormal;
  #ifdef USE_TANGENT
    objectTangent=mat3(hairPose)*objectTangent;
  #endif
`

const color = `
  float distanceToHair=isOrthographic?0.:length(vViewPosition);
  float closeUp=1.-smoothstep(1.3,3.85,distanceToHair);
  float column=floor(hairUv.x*8.);
  float u=fract(hairUv.x*8.);
  float t=1.-hairUv.y;
  float width=fwidth(u);
  float bright=step(4.5,column);
  float grain=0.;
  float fine=smoothstep(.13,.64,width);
  vec4 texel=texture2D(map,hairUv,closeUp*mix(-.87,.19,fine));
  diffuseColor.a=texel.a;
  if(column!=4.){
    float kind=mod(column,4.);
    float edge=abs(u-.5);
    float wispy=step(1.5,kind);
    diffuseColor.a*=mix(1.12,1.42,wispy);
    diffuseColor.a*=mix(.65,1.,smoothstep(.05,.23,t));
    float fringe=1.-smoothstep(.23-.09*smoothstep(.35,.95,t),.476,edge);
    diffuseColor.a*=mix(fringe,.82,smoothstep(.18,.91,width));
    diffuseColor.a*=mix(.18,1.,smoothstep(.088,.33,hairUv.y));
    if(closeUp>0.){
      // 近くの毛は束の中でも何本かずつうねる。一画素に数本入る距離で筋を消す。
      float curve=u+.027*sin(3.1*t+column)+.015*sin(27.*u-2.8*t);
      float line=sin(33.*curve+1.1*sin(7.*curve+3.6*t));
      float threads=sin(curve*78.+.7*sin(8.*t));
      grain=(.68*line+.32*threads)*(1.-smoothstep(.032,.14,width))*closeUp;
      // 細い毛が縮小で消えるところだけ中心線の被覆率を補う。
      float center=1.-smoothstep(.017,.19+.24*fine,abs(curve-.5));
      float veil=smoothstep(.031,.19,t)*(1.-smoothstep(.615,.896,t));
      float thread=center*veil*mix(.36,.53,step(2.5,kind));
      diffuseColor.a=mix(diffuseColor.a,thread,fine*wispy*closeUp*.84);
      diffuseColor.a=max(diffuseColor.a,thread*wispy*closeUp*.63);
    }
  }
  #ifdef HAIR_COVERAGE
    if(column==4.){
      // 下毛の V は生え際からの深さ。地肌の細かな濃淡は近くでだけ残す。
      float density=1.-smoothstep(.565,.94,t);
      diffuseColor.a=mix(density,texel.a,.33*closeUp);
    }else{
      diffuseColor.a=smoothstep(.019,.84,diffuseColor.a);
      float middle=smoothstep(1.02,2.,distanceToHair);
      float fringeFade=forehead*middle;
      #ifdef TAPERED_HAIR
        // 耳の上と襟足では、画素より細い房の先を下毛になじませる。
        float nape=clamp(.58*temples+2.65*sqrt(max(0.,lowerHair)),0.,1.);
        diffuseColor.a*=1.-mix(.57,.93,middle)*nape;
      #else
        // 結び目や背中に下ろした束の芯は、透けた端で奥の髪を隠さない。
        if(column==0.){
          if(diffuseColor.a<.13)discard;
          diffuseColor.a=mix(1.,diffuseColor.a,fringeFade);
        }else if(mod(column,4.)>=2.){
          diffuseColor.a*=1.-.92*temples*middle;
        }
      #endif
      // 額に落ちる毛は、細い先端が孤立した黒い点になる前に肌の陰へつなぐ。
      diffuseColor.a*=1.-.94*fringeFade*smoothstep(.19,.76,t);
    }
    // 全身が薄れるとき、芯だけで奥を隠し、刈り跡の下には肌を残す。
    #ifdef HAIR_DEPTH
      if(diffuseColor.a<.9)discard;
    #else
      if(diffuseColor.a<.013)discard;
      if(opacity<1.){
        // 上に重なる毛を地肌と同じ割合で混ぜ続けると、全身を薄くしても髪だけが残る。
        float veil=column==4.?opacity:opacity*opacity*opacity;
        diffuseColor.a=diffuseColor.a>=.9?opacity:diffuseColor.a*veil;
      }
    #endif
  #else
    if(diffuseColor.a < alphaTest)discard;
    diffuseColor.a=opacity;
  #endif
  // 白髪は同じ色で束を塗らず、明るい列に混ぜた無彩色の毛をこめかみから増やす。
  float ash=smoothstep(.026,.119,texel.r);
  float gray=clamp(silver*(1.03+.66*temples)*(.17+.47*ash+bright*.16),0.,1.);
  vec3 natural=texel.rgb*min(1.28,.043/max(texel.r,.0001)+.26);
  vec3 shade=mix(natural,vec3(.132+.77*texel.g),gray);
  if(column==4.){
    // 細く刈り込んだ地肌が毛の間に見える。急に黒くならないよう、
    // 下毛の中ほどから明るさを足し、毛根の濃淡を残す。
    float clipped=smoothstep(.445,.94,t);
    shade+=vec3(.115,.078,.056)*clipped*(.39+.61*clipped+.26*ash);
  }
  float depth=column==4.?.79:mix(.84,1.32,smoothstep(.04,.63,t));
  vec3 warmth=mix(vec3(.92,.89,.86),vec3(1.14,1.05,1.),t);
  diffuseColor.rgb*=shade*depth*warmth*(1.+.14*fibers+.29*grain);
`

const lights = `
  normal=normalize(vNormal);
  float nearby=1.-smoothstep(3.5,6.8,distanceToHair);
  vec3 V=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
  vec3 strand=vec3(0.);
  float sheen=0.;
  if(nearby>0.&&column!=4.){
    // glTF の V は Blender と逆なので、根元から先へ向ける。
    strand=normalize(-vBitangent+(.031*grain+.054*fibers)*vTangent);
    sheen=nearby*clamp(.41+2.61*texel.r+.139*fibers+.28*grain,.21,1.2);
    sheen*=(.46+.62*smoothstep(.055,.41,t))*(1.-.64*smoothstep(.66,.89,t));
    // 肩で曲がる毛と短いもみあげは、反射で束が白くつぶれないようにする。
    sheen*=1.-.54*lowerHair-.24*temples;
    #ifdef TAPERED_HAIR
      sheen*=.72-.12*fine;
    #endif
  }
  #if NUM_HEMI_LIGHTS > 0
    vec3 top=hemisphereLights[0].direction;
    vec3 sky=hemisphereLights[0].skyColor;
    float up=clamp(dot(normal,top)*.5+.5,0.,1.);
    reflectedLight.indirectDiffuse=diffuseColor.rgb*mix(hemisphereLights[0].groundColor,sky,up)*RECIPROCAL_PI;
    if(sheen>0.){
      // キューティクルで返る白い帯と毛の内側で返る暖色の帯を、毛流れに直交させる。
      float h=dot(strand,normalize(top+1.27*V+vec3(-.23,0.,0.)))+.074*fibers;
      vec2 delta=vec2(h-.094,h+.161);
      vec2 bands=exp(-delta*delta*vec2(141.,69.));
      float facing=smoothstep(.06,.73,abs(dot(normal,V)));
      reflectedLight.indirectSpecular+=sky*sheen*facing*
        (vec3(.105,.116,.136)*bands.x+vec3(.079,.056,.042)*bands.y*(1.-.54*lowerHair));
    }
  #endif
  #if NUM_DIR_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      {
        vec3 L=directionalLights[i].direction;
        vec3 color=directionalLights[i].color;
        float incidence=dot(normal,L);
        reflectedLight.directDiffuse+=color*diffuseColor.rgb*RECIPROCAL_PI*max(0.,incidence);
        if(sheen>0.){
          float h=dot(strand,normalize(L+V));
          vec2 delta=vec2(h-.074,h+.145);
          vec2 bands=exp(-delta*delta*vec2(54.,26.));
          float face=smoothstep(-.23,.68,incidence)*(.46+.54*t);
          reflectedLight.directSpecular+=color*face*sheen*
            (bands.x*vec3(.013,.013,.014)+bands.y*vec3(.007,.005,.003));
        }
      }
    }
    #pragma unroll_loop_end
  #endif
`

export function crowdHair(program: Shader, silver = 0) {
  // MSAA で画素の中心が細い三角形の外に出ても、別の列の下毛を拾わない。
  const varying = `
    centroid varying vec2 hairUv;
    varying float fibers, temples, lowerHair, forehead;
  `
  program.uniforms.silver = { value: silver }
  program.vertexShader =
    varying +
    program.vertexShader
      .replace('#include <skinbase_vertex>', pose)
      .replace('#include <skinnormal_vertex>', '')
      .replace(
        '#include <skinning_vertex>',
        'transformed=(hairPose*vec4(transformed,1.)).xyz;',
      )
      .replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      hairUv=vMapUv;
      fibers=sin(dot(position,vec3(142.,24.,181.))+.63*sin(position.y*78.));
      lowerHair=1.-smoothstep(1.432,1.602,position.y);
      temples=smoothstep(.045,.078,abs(position.x))*(1.-smoothstep(1.605,1.682,position.y))
        *smoothstep(1.476,1.536,position.y);
      forehead=smoothstep(.058,.102,position.z)*(1.-smoothstep(1.603,1.693,position.y));
    `,
      )
  program.fragmentShader =
    varying +
    'uniform float silver;\n' +
    program.fragmentShader
      .replace('#include <map_fragment>', color)
      .replace('#include <alphatest_fragment>', '')
      .replace('#include <lights_physical_fragment>', lights)
      .replace('#include <lights_fragment_begin>', '')
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '')
}
