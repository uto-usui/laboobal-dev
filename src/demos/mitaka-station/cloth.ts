import * as T from 'three'
import { sunUniforms } from './render'
import { surface } from './surface'
import { height } from './layout'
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
  #ifdef PASSENGER
    varying float cover;
    uniform vec3 walker;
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
  #ifdef PASSENGER
    // カメラと主人公の間に乗客の胴が入る度合いを、その人の全部位で共有する。
    vec3 ray=passengerOrigin+vec3(0.,.91,0.)-cameraPosition;
    vec3 target=walker+vec3(0.,.91,0.)-cameraPosition;
    float t=clamp(dot(ray.xz,target.xz)/max(.001,dot(target.xz,target.xz)),0.,1.);
    vec3 gapToView=ray-target*t;
    float radius=length(vec2(length(gapToView.xz),max(0.,abs(gapToView.y)-.84)));
    float overlap=(1.-smoothstep(.21,.60,radius))*(1.-smoothstep(.8,1.,t));
    cover=max(.76*overlap,1.-smoothstep(.13,.58,length(ray.xz)+max(0.,abs(ray.y)-.83)));
  #endif
  #ifdef USE_INSTANCING
    // 各関節を回しても、行列の各行の長さは共通の身長・幅のまま。
    // crowd.ts の身長 (17i mod 21)、幅 (11i mod 17) から乗客番号を復元する。
    mat3 rows=transpose(mat3(instanceMatrix));
    float h=length(rows[1]),w=length(rows[0]);
    float id=mod(68.*round((h-.9)/.009)+252.*round((w-.8)/.021),357.);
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
      transformed.xz*=mix(1.,h/w,.82)*(longCut?.957:1.);
    }
    if(kind==k_skin||kind==k_face) vColor.rgb=mix(vColor.rgb,vec3(.67,.36,.24),.38*(1.-smoothstep(.16,.18,position.y)));
    if(kind==k_hair||kind==k_longHair){
      if(longCut&&mod(id,5.)==4.)vColor.rgb*=.24;
      if(portrait==2.) vColor.rgb=mix(vColor.rgb,vec3(.39,.36,.33),.18+.56*smoothstep(.051,.096,abs(position.x)));
      if(kind==k_longHair){
        if(mod(id,3.)==0.)transformed.x*=.38+.62*smoothstep(.01,.115,position.y);
        else if(mod(id,3.)==1.)transformed.y=max(position.y,position.y*.44+.017);
      }else{

        float fringe=smoothstep(.04,.102,position.z)*(1.-smoothstep(.13,.179,position.y));
        transformed.y+=fringe*(cut==0.?.033:cut==1.?-.021:.002);
        if(cut==3.) transformed.y+=fringe*position.x*.48;
        if(cut==4.) {
          transformed.x-=.009*smoothstep(.14,.215,position.y);
          transformed.y+=.012*smoothstep(.14,.215,position.y);
          transformed.y-=fringe*(position.x*.43-.013);
        }
        if(cut==5.){
          transformed.y+=.028*smoothstep(.15,.21,position.y);
          transformed.y+=fringe*(.033-.64*abs(position.x));
        }
        if(cut==0.){
          transformed.y+=.032*(1.-smoothstep(.09,.157,position.y))*(1.-fringe);
          transformed.xz*=.982;
        }
        if(cut==1.)transformed.y-=.027*(1.-smoothstep(.06,.142,position.y))*(1.-fringe);
        if(cut==2.)transformed.xz*=1.06;
      }
    }
    if(kind==k_thigh){
      // 太ももを振った時にコートやスカートを突き抜けないよう、裾の内側で脚の奥行きを抑える。
      float tuck=smoothstep(skirt?-.37:style==0.?-.31:-.2,-.055,position.y);
      float sn=-rows[1].z/h;
      float cs=rows[1].y/h;
      transformed.z-=tuck*(position.y*sn+position.z*cs)*.66;
      transformed.x*=1.-tuck*.18;
      if(skirt)transformed.xz*=.84;
    }
    // 足裏の浮きを取り、膝から足首まで補正量をなだらかに増やす。
    if(kind==k_shoe||kind==k_lace||kind==k_pants){
      float shin=kind==k_pants?1.:0.;
      float ankle=instanceMatrix[3].y-.41*rows[1].y*shin;
      float level=ankle > ${height.toFixed(1)}*.5 ? ${height.toFixed(1)} : 0.;
      float gap=(ankle-level)/h-.078;
      float weight=mix(1.,smoothstep(.02,.4,-position.y),shin);
      // 最初と最後の踏面は平地から約8cm離れているので、そこまで引き戻さない。
      float drop=clamp(gap,-.034,.061)*(1.-smoothstep(.052,.075,abs(gap)));
      transformed-=weight*drop*rows[1]/h;
      if(suit)vColor.rgb*=kind==k_shoe?.21:.72;
    }
    if(kind==k_sleeve){
      // 片腕ずつ上腕、前腕の順。肘から先だけを絞り、袖口を手首に合わせる。
      bool lower=gl_InstanceID%2==1;
      float side=(gl_InstanceID%4<2)?-1.:1.;
      if(lower){
        transformed.xz*=.97-.2*smoothstep(.08,.28,-position.y);
        transformed.y=max(position.y,-.284);
      }else{
        transformed.xz*=.9;
        transformed.x-=side*.029*smoothstep(-.04,.06,position.y);
        transformed.y-=.014*smoothstep(.0,.06,position.y);
      }
    }
    if(kind==k_skin&&position.y<-.2&&gl_InstanceID%2==0)transformed.x+=.031*smoothstep(.31,.4,-position.y);
    if(kind==k_coat||kind==k_placket||kind==k_sleeve||kind==k_lapel){
      if(suit){
        vColor.rgb=mix(vColor.rgb,style==2.?vec3(.021,.026,.033):vec3(.013,.023,.049),.76);
        if(kind==k_lapel)vColor.rgb*=1.42;
      }
      if(kind!=k_sleeve){
        float hem=1.-smoothstep(-.11,.11,position.y);
        transformed.y+=hem*(style==0.?-.118:hood?.048:0.);
        transformed.z*=1.+(style==0.?.63:.21)*hem;
        transformed.x*=1.+.06*hem;
      }
      if(nylon){
        look=1.;
        rough=.49;
        float loft=1.-pow(abs(cos(position.y*39.+.43*position.x)),6.);
        transformed.xz*=1.+.081*loft;
        vColor.rgb*=.67+.43*loft;
      }
    }
    if(kind==k_shirt||kind==k_collar){
      vColor.rgb*=style==3.?vec3(.71,.82,.93):vec3(.93,.94,.9);
    }
    if(kind==k_scarf){
      if(mod(id,3.)==0.)vColor.rgb*=vec3(.36,.09,.09);
      if(mod(id,3.)==1.)vColor.rgb*=vec3(.12,.19,.28);
    }
    if(kind==k_skirt){
      transformed.z*=1.+.54*smoothstep(0.,.3,-position.y);
      vColor.rgb=mix(vColor.rgb,vec3(.024,.028,.04),.78);
    }
    if(kind==k_tie&&style==2.)vColor.rgb=vec3(.018,.039,.071);
  #endif
  localPoint=position;
  fabric=vec4(kind,rough,portrait,look);
`

// 同じ画素では全パーツの判定がそろうので、服の奥の体が透けて残らない。
const sight = /* glsl */ `
  #ifdef PASSENGER
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(noise<cover) discard;
  #endif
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
      rough-=.14*exp(-abs(localPoint.y-.104)*110.)*mask;
    }
    diffuseColor.rgb*=1.+grain*.16+mottle*.21;
    relief=.09;
  }else if(kind==k_hair||kind==k_longHair){
    float flow=coord.x+.016*sin(11.*coord.x+5.*coord.y);
    vec4 fibers=texture2D(weave,vec2(flow*.62,coord.y*.012));
    float glint=exp(-abs(coord.y-.51-.08*sin(3.*coord.x))*9.);
    diffuseColor.rgb*=(1.04+.81*glint)*(1.+1.12*(fibers.b-.5)+.32*mottle);
    rough+=.10*(fibers.b-.5)-.04*glint;
    fine=fibers;
    relief=.16;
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
`

export const walker = new T.Vector3()

export function clothing() {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  mat.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, sunUniforms, { walker: { value: walker } })
    program.uniforms.weave = { value: weave }
    program.uniforms.portraits = { value: faces }
    program.vertexShader =
      varyings +
      'attribute vec3 detail;\n#ifdef PASSENGER\nattribute vec3 passengerOrigin;\n#endif\n' +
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
        .replace('#include <color_fragment>', sight + texture)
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
