import * as T from 'three'
import { sunUniforms } from './render'
import { surface } from './surface'
import facesUrl from './people/faces.webp?url'
import { kinds } from './people/model'

const weave = surface()
// 動きを抑える設定では初回しか描画されないため、顔を読み込んでから開始する。
const faces = await new T.TextureLoader().loadAsync(facesUrl)
faces.colorSpace = T.SRGBColorSpace
faces.flipY = false

const varyings = /* glsl */ `
  varying vec3 localPoint, worldPoint;
  varying vec2 coord;
  varying vec4 fabric;
  float clipperFade(vec3 p){
    float level=.086+.046*smoothstep(-.095,-.005,p.z);
    return (1.-smoothstep(.012,.043,p.z))*(1.-smoothstep(.018,.058,abs(p.y-level)));
  }
  #ifdef FADING
    varying float visibility;
  #endif
  ${Object.entries(kinds)
    .map(([name, n]) => `const float k_${name} = ${n}.0;`)
    .join('\n')}
`

const dress = /* glsl */ `
  #include <begin_vertex>
  float kind=detail.x;
  float rough=detail.y;
  float look=0.,portrait=0.;
  coord=uv;
  #ifdef FADING
    visibility=instanceOpacity;
  #endif
  #ifdef USE_INSTANCING
    float id=instanceProfile.x, h=instanceProfile.y;
    vec2 size=instanceProfile.zw;
    float style=mod(floor(id*.47)+id*3.,5.);
    bool skirt=mod(id,4.)==1.;
    bool longCut=skirt||mod(id,6.)==0.;
    // 服装と独立に顔と分け目を選ぶ。同じ列に並ぶ乗客は番号が2ずつ増える。
    float variant=mod(floor(id*.5)+floor(id/11.),2.);
    portrait=(longCut?1.:0.)+2.*variant;
    float cut=mod(floor(id*.71)+id*3.,6.);
    bool suit=style==2.||style==3.;
    bool nylon=style==1.;
    bool hood=style==4.;
    // 上着の種類で使わないパーツは三角形を作る前に除く。
    bool formal=kind==k_button||kind==k_collar||kind==k_lapel||kind==k_tie||kind==k_shirt;
    bool glasses=mod(id,7.)==2.||(portrait==2.&&mod(id,2.)==0.);
    if((formal&&!suit)||((kind==k_hood||kind==k_cord)&&!hood)||
       (kind==k_scarf&&(suit||hood))||(kind==k_glasses&&!glasses)){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    vColor.rgb=mix(color,vColor.rgb,detail.z);
    if((kind==k_skin&&position.y>-.2)||kind==k_glasses||kind==k_face||kind==k_hair||kind==k_longHair){
      // 体格の差を頭の幅にそのまま掛けると頭だけが太る。
      transformed.xz*=mix(vec2(1.),vec2(.27+.73*h)/size,.77)*(longCut?.923:.971);
      // 耳を隠す長さの髪では、耳の先が毛束を突き抜けないよう頭に寄せる。
      if(longCut&&kind==k_skin)transformed.x*=1.-.21*smoothstep(.059,.073,abs(position.x));
    }
    if(kind==k_skin||kind==k_face) vColor.rgb=mix(vColor.rgb,vec3(.67,.36,.24),.38*(1.-smoothstep(.16,.18,position.y)));
    // 髪と地肌の法線を頭の丸みにそろえ、短い毛の下に陰が残るのを防ぐ。
    if(portrait==2.&&(kind==k_hair||kind==k_face)){
      vec3 scalp=(position-vec3(0.,.127,0.))*vec3(1.6,.83,1.);
      vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*scalp);
      vNormal=mix(vNormal,n,clipperFade(position));
      if(kind==k_hair){
        float nape=(1.-smoothstep(-.08,-.045,position.z))*(1.-smoothstep(.082,.117,position.y));
        transformed.z+=.006*nape;
      }
    }
    if(kind==k_hair||kind==k_longHair){
      if(portrait==2.) vColor.rgb=mix(vColor.rgb,vec3(.22,.205,.195),.14+.37*smoothstep(.046,.09,abs(position.x)));
      if(kind==k_longHair){
        // 毛先だけを内側に巻いたボブと肩まで伸びた髪。
        float tip=clamp((.125-position.y)/.225,0.,1.);
        if(mod(id,3.)!=2.){
          transformed.y+=.093*tip;
          transformed.z+=.033*tip*tip;
          transformed.x*=1.+.042*sin(tip*3.14)-.12*tip*tip;
        }else{
          // 首の両側に沿って下ろし、肩に当たるところから外へ流す。
          float fall=1.-smoothstep(-.148,.068,position.y);
          float neck=1.-smoothstep(.0,.092,abs(position.y-.04));
          float flow=coord.x+.011*sin(id*.83)+.013*sin(position.y*26.+coord.x*14.);
          float bundle=sin(65.*flow)+.46*sin(117.*flow);
          transformed.x*=1.-.062*neck+fall*(.31+.07*bundle);
          float back=smoothstep(.018,.115,-position.z);
          float collar=suit?.015:.032;
          transformed.z+=(.011*neck-fall*(collar+.008*bundle))*back;
          transformed.z+=.019*fall*fall*fall*back+.022*fall*bundle*(1.-back);
          transformed.y-=fall*(.021+.011*bundle+.009*sin(178.*flow));
          look=fall;
          vColor.rgb*=1.+(.28*neck+fall)*(.19*bundle-.12);
        }
      }else{
        float fringe=smoothstep(.023,.09,position.z)*(1.-smoothstep(.145,.211,position.y));
        float crown=smoothstep(.135,.24,position.y);
        float nape=(1.-smoothstep(.04,.13,position.y))*(1.-smoothstep(-.08,0.,position.z));
        float side=smoothstep(.04,.084,abs(position.x));
        if(!longCut && (cut==0.||cut==3.||(portrait==2.&&cut!=5.))){
          // 短い刈り上げは耳を出し、前髪を額から持ち上げる。
          transformed.y+=fringe*(.018+.31*position.x)+.011*nape+.002*side;
          transformed.xz*=1.-.016*side;
          transformed.z-=.004*fringe;
          transformed.y-=.002*crown;
          if(cut==0.||cut==3.)transformed.y+=.009*fringe;
          transformed.x+=.005*crown;
        }else if(cut==1.||cut==4.){
          // まっすぐ下ろす前髪。
          transformed.y+=fringe*(-.013+.46*position.x)+.003*crown;
          transformed.x+=.006*crown;
          transformed.xz*=1.019;
        }else if(cut==2.||cut==5.){
          // 長い側をこめかみへ流す。
          transformed.y+=.007*crown-.007*nape+fringe*(.012-.08*position.x);
          transformed.x-=.001*crown;
          transformed.x+=fringe*.005;
        }
        if(longCut) {
          float middle=1.-smoothstep(0.,.048,abs(position.x));
          if(cut==0.||cut==3.)transformed.y+=fringe*(.026*middle-.009);
          else transformed.y-=fringe*.002;
          // つむじ側の毛を耳の後ろで下へ流し、長い毛束の根元を覆う。
          float back=1.-smoothstep(.002,.047,position.z);
          float overlap=back*(1.-smoothstep(.055,.208,position.y));
          transformed.y-=.052*overlap;
          vColor.rgb*=1.+.38*overlap;
          transformed.xz*=1.+.028*back;
        }
      }
    }
    if(kind==k_thigh){
      // 太ももを振った時にコートやスカートを突き抜けないよう、裾の内側で脚の奥行きを抑える。
      float tuck=smoothstep(skirt?-.37:style==0.?-.31:-.2,-.055,position.y);
      float sn=-instanceMatrix[2].y/h;
      float cs=instanceMatrix[1].y/h;
      transformed.z-=tuck*(position.y*sn+position.z*cs)*.66;
      transformed.x*=1.-tuck*.18;
      if(skirt)transformed.xz*=.84;
    }
    if(suit&&(kind==k_shoe||kind==k_lace||kind==k_pants))vColor.rgb*=kind==k_shoe?.21:.72;
    if(kind==k_sleeve){
      // 片腕ずつ上腕、前腕の順。肘から先だけを絞り、袖口を手首に合わせる。
      bool lower=gl_InstanceID%2==1;
      float side=(gl_InstanceID%4<2)?-1.:1.;
      if(lower){
        transformed.xz*=.95-.12*smoothstep(.08,.28,-position.y);
        transformed.y=max(position.y,-.284);
      }else{
        transformed.xz*=longCut?.93:1.;
        transformed.x-=side*.038*smoothstep(-.024,.046,position.y);
      }
    }
    if(kind==k_skin&&position.y<-.2&&gl_InstanceID%2==0)transformed.x+=.031*smoothstep(.31,.4,-position.y);
    if(kind==k_coat||kind==k_placket||kind==k_sleeve||kind==k_lapel||kind==k_button){
      if(suit&&kind!=k_button){
        vColor.rgb=mix(vColor.rgb,style==2.?vec3(.021,.026,.033):vec3(.013,.023,.049),.76);
        if(kind==k_lapel)vColor.rgb*=1.42;
      }
      if(kind!=k_sleeve){
        float hem=1.-smoothstep(-.11,.11,position.y);
        transformed.y+=hem*(style==0.?-.118:hood?.048:0.);
        transformed.z*=1.+(style==0.?.40:.13)*hem;
        float waist=1.-smoothstep(.025,.175,abs(position.y-.16));
        float fullness=clamp(size.y-size.x,-.19,.24);
        transformed.x*=1.+waist*(.33*fullness-(longCut?.064:0.));
        transformed.z+=waist*.092*fullness;
        transformed.x*=1.+.015*hem;
      }
      if(nylon){
        look=1.;
        rough=.49;
        float loft=1.-pow(abs(cos(position.y*39.+.43*position.x)),6.);
        transformed.xz*=1.+.061*loft;
        vColor.rgb*=.67+.43*loft;
      }
    }
    if(kind==k_shirt||kind==k_tie||kind==k_lapel){
      transformed.z-=.014*(1.-smoothstep(.235,.342,position.y));
    }
    if(kind==k_shirt||kind==k_collar){
      vColor.rgb*=style==3.?vec3(.71,.82,.93):vec3(.93,.94,.9);
    }
    if(kind==k_scarf){
      if(mod(id,3.)==0.)vColor.rgb*=vec3(.36,.09,.09);
      if(mod(id,3.)==1.)vColor.rgb*=vec3(.12,.19,.28);
    }
    if(kind==k_skirt){
      transformed.x*=.9;
      transformed.z*=1.+.54*smoothstep(0.,.3,-position.y);
      vColor.rgb=mix(vColor.rgb,vec3(.024,.028,.04),.78);
    }
    if(kind==k_tie&&style==2.)vColor.rgb=vec3(.018,.039,.071);
  #else
    if(kind==k_coat||kind==k_placket){
      // 上げた膝の側だけ裾を引き上げ、折れ目が脚に沿うよう前にも逃がす。
      float raised=mix(kneeLift.x,kneeLift.y,smoothstep(-.066,.066,position.x));
      float hem=raised*(1.-smoothstep(-.093,.057,position.y))*smoothstep(-.105,.097,position.z);
      transformed.y+=.089*hem;
      transformed.z+=.039*hem;
      transformed.x*=1.+.043*hem;
    }
    if(kind==k_thigh){
      // 主人公は股関節が大きく曲がっても、太ももの上部を上着の中に残す。
      float tuck=.83*smoothstep(-.248,-.031,position.y);
      transformed.x*=1.-.225*tuck;
      float bend=atan(modelMatrix[2].y,modelMatrix[1].y)*tuck;
      float sn=sin(bend),cs=cos(bend);
      transformed.yz=mat2(cs,sn,-sn,cs)*position.yz;
    }
  #endif
  localPoint=position;
  fabric=vec4(kind,rough,portrait,look);
`

const sunlight = /* glsl */ `
  float lit(vec3 p){
    vec3 q=(sunMatrix*vec4(p,1.)).xyz*.5+.5;
    float light=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      light+=step(q.z-.00059,texture2D(sunShadow,q.xy+vec2(float(i)/3072.,float(j)/2048.)).r);
    }
    return light/9.;
  }
`

const exposure = /* glsl */ `
  if(worldPoint.y<5.){
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    float direct=lit(worldPoint+N*.045);
    // 低い西日で自身の影が東へ伸びるため、足元から少し西側で照り返しを拾う。
    float floorLight=lit(vec3(worldPoint.x-.56,.078,worldPoint.z));
    float incidence=max(0.,dot(N,normalize(vec3(-1.,.17,.14))));
    vec3 amber=vec3(1.,.65,.34);
    outgoingLight*=.72+amber*(floorLight*.91+direct*.28);
    outgoingLight+=diffuseColor.rgb*amber*direct*(incidence*2.37+.09);
  }
  #ifdef FADING
    diffuseColor.a*=visibility;
  #endif
  #include <opaque_fragment>
`

const texture = /* glsl */ `
  #include <color_fragment>
  float kind=round(fabric.x);
  float rough=fabric.y;
  vec2 q=localPoint.xy+vec2(.58,-.12)*localPoint.z;
  vec4 fine=texture2D(weave,q*3.6);
  vec4 cloud=texture2D(weave,q*.74);
  float grain=fine.b-.5,mottle=cloud.a-.5;
  float fleck=grain;
  float relief=.19;
  if(kind==k_skin||kind==k_face){
    if(kind==k_face){
      // 各区画の瞳と口の位置に合わせ、頬の外で下地になじませる。
      float id=round(fabric.z);
      vec2 center=id==0.?vec2(.517,.391):id==1.?vec2(.51,.41):
                  id==2.?vec2(.516,.395):vec2(.514,.416);
      vec2 st=center+vec2(coord.x*4.83,(.108-localPoint.y)*(id==2.?5.56:5.18));
      float mask=coord.y*smoothstep(.0,.012,localPoint.y)*(1.-smoothstep(.142,.171,localPoint.y))
               *(1.-smoothstep(.25,.339,abs(st.x-.51)));
      vec2 atlas=.5*(vec2(mod(id,2.),floor(id/2.))+clamp(st,.02,.98));
      vec3 pigment=texture2D(portraits,atlas).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,pigment*(.77+.35*diffuseColor.r),mask);
      // 耳の上は地肌を透かし、こめかみに細いもみあげを残す。顔の投影範囲は避ける。
      float z=localPoint.z;
      float slope=smoothstep(-.079,-.009,z);
      float temple=1.-smoothstep(.029,.055+.041*smoothstep(.119,.164,localPoint.y),z);
      float edge=.041+.068*slope-.025*exp(-pow(abs(z-.027)*136.,2.));
      float crop=temple*smoothstep(edge-.009,edge+.031,localPoint.y+grain*.013+mottle*.012);
      vec3 stubble=id==2.?vec3(.097,.086,.081):vec3(.022,.016,.014);
      diffuseColor.rgb=mix(diffuseColor.rgb,stubble*(.84+grain*.78),crop*(1.-mask));
      rough-=.14*exp(-abs(localPoint.y-.104)*110.)*mask;
    }
    diffuseColor.rgb*=1.+grain*.16+mottle*.21;
    relief=.09;
  }else if(kind==k_hair||kind==k_longHair){
    // 同じ束の中では反射がつながり、束が変わると少しずつずれる。
    float flow=coord.x+.003*sin(31.*coord.x+3.*coord.y);
    vec4 fibers=texture2D(weave,vec2(flow*2.,coord.y*.009));
    if(kind==k_longHair&&fabric.w>.5){
      // 毛先の縁では束ごとに細いすき間を残す。
      if(coord.y<-.41+.046*max(0.,fibers.b-.31))discard;
    }
    float band=coord.y-.49-.085*sin(19.*flow)-.025*(fibers.a-.5);
    float glint=exp(-band*band*65.);
    diffuseColor.rgb*=(.92+.78*glint)*(1.+1.15*(fibers.b-.5)+.47*(fibers.a-.5));
    rough+=.15*(fibers.b-.5)-.075*glint;
    fine=fibers;
    grain=fibers.b-.5;
    mottle=fibers.a-.5;
    relief=.24;
  }else{
    float ridges=sin(78.*q.y+2.3*sin(18.*q.x+q.y*9.)+cloud.a*3.);
    diffuseColor.rgb*=1.+grain*.87+mottle*.46+ridges*.063;
    if(kind==k_coat||kind==k_sleeve){
      float seam=1.-smoothstep(.001,.004,abs(localPoint.z+.012));
      diffuseColor.rgb*=1.-.35*seam;
      if(fabric.w>.5){
        float wave=localPoint.y*39.+.43*localPoint.x;
        diffuseColor.rgb*=1.-.32*pow(abs(cos(wave)),44.);
        fine.g+=.72*sin(wave*2.);
        relief=.54;
      }
    }
    if(kind==k_placket)diffuseColor.rgb*=.82+.29*step(.5,fract(q.y*176.));
    if(kind==k_tie)diffuseColor.rgb*=.7+.63*step(.82,fract((q.x*.62+q.y)*31.));
    if(kind==k_bag||kind==k_strap){
      float stitch=1.-smoothstep(.0007,.0017,abs(abs(localPoint.x)-.096));
      if(kind==k_bag){
        vec2 weavePoint=localPoint.xy*177.;
        float grid=step(.93,max(fract(weavePoint.x),fract(weavePoint.y)));
        diffuseColor.rgb*=1.-.19*grid*(1.-smoothstep(.31,.72,fwidth(weavePoint.y)));
      }
      diffuseColor.rgb*=1.+.42*stitch*step(.32,fract(142.*q.y));
    }
    if(kind==k_scarf)diffuseColor.rgb*=.91+.09*cos(q.x*850.+5.*sin(q.y*44.));
  }
  // 白髪の刈り上げは地肌と上の毛束に同じ濃淡を重ね、境目をぼかす。
  if(round(fabric.z)==2.&&(kind==k_hair||kind==k_face)){
    float fade=clipperFade(localPoint);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.078,.07,.064)*(.93+.57*fleck),fade);
    rough=mix(rough,.74,fade);
    relief*=1.-fade;
  }
`

export function clothing(kneeLift = new T.Vector2()) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  mat.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, sunUniforms)
    program.uniforms.kneeLift = { value: kneeLift }
    program.uniforms.weave = { value: weave }
    program.uniforms.portraits = { value: faces }
    program.vertexShader =
      varyings +
      'uniform vec2 kneeLift;\nattribute vec3 detail;\n#ifdef USE_INSTANCING\nattribute vec4 instanceProfile;\n#endif\n#ifdef FADING\nattribute float instanceOpacity;\n#endif\n' +
      program.vertexShader.replace('#include <begin_vertex>', dress).replace(
        '#include <project_vertex>',
        `
        vec4 point=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          point=instanceMatrix*point;
        #endif
        worldPoint=(modelMatrix*point).xyz;
        #include <project_vertex>
      `,
      )
    program.fragmentShader =
      varyings +
      'uniform sampler2D weave, portraits, sunShadow; uniform mat4 sunMatrix;\n' +
      sunlight +
      program.fragmentShader
        .replace('#include <color_fragment>', texture)
        .replace('#include <opaque_fragment>', exposure)
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(rough+.21*mottle+.16*grain,.33,.98);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        normal=normalize(normal+vec3((fine.rg-.5)*relief,0.));
      `,
        )
  }
  return mat
}
