import { depthGLSL } from './depth'

// 改札の内側から店先の手前まで続く、60 cm 角の御影石。
// つやを抑えた明るい暖灰色の地に、数 mm の黒雲母が一面に散る。
// 場所ごとに別の色を混ぜると境目が汚れに見えるので、石は一種類とし、明るさの差は光だけで付ける。
export const graniteGLSL = /* glsl */ `
  ${depthGLSL}
  uniform sampler2D mirrorDepth;
  uniform mat4 mirrorInverse;

  // 映っている物までの距離が長いほど、また石が粗いほど広くにじむ。
  // 斜めに見た粗い床では、にじみは画面の縦方向に長く伸びる。
  vec3 polished(vec3 p,vec3 view,float dist,float rough,vec2 tilt,float scatter){
    vec2 uv=gl_FragCoord.xy/viewport;
    uv.y=1.-uv.y;
    vec2 cells=vec2(textureSize(mirror,0));
    // 足元のように近い物と遠い天井が隣り合う所では、近い物を優先して接点をくっきり残す。
    float closeness=0.;
    for(int i=0;i<3;i++){
      vec2 s=clamp(uv+vec2(0.,(float(i)-1.+scatter)*.012),.001,.999);
      vec4 hit=mirrorInverse*vec4(s*2.-1.,clipDepth(textureLod(mirrorDepth,s,0.).r),1.);
      closeness+=.333/clamp(length(hit.xyz/hit.w-p),.04,24.);
    }
    float gap=1./closeness;
    float spread=rough*rough*gap/(gap+dist)*cells.y*.5;
    float tall=min(3.4,1./max(.12,view.y));
    float lod=clamp(log2(max(1.,spread*.9)),0.,6.);
    uv+=tilt*gap/(gap+dist);
    vec3 sum=vec3(0.);
    float total=0.;
    for(int i=0;i<6;i++){
      float t=(float(i)-2.5+scatter)/2.7;
      float w=exp(-2.2*t*t);
      vec2 o=vec2(.35*spread*(fract(float(i)*.618+scatter)-.5),spread*tall*t)/cells;
      sum+=min(textureLod(mirror,clamp(uv+o,.001,.999),lod).rgb,vec3(5.))*w;
      total+=w;
    }
    return sum/total;
  }

  float crystal(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
      mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
  }
  // 結晶が 1 画素より小さくなる距離では平均の明るさに溶かし、歩いたときのちらつきを防ぐ。
  float speckle(vec2 p,float size,float pixel){
    float seen=1.-smoothstep(.35,1.25,pixel/size);
    return seen<=0.?0.:(smoothstep(.24,.7,crystal(p/size))-.54)*seen;
  }
  vec3 granite(vec3 p,vec3 view,float dist){
    const float size=.6;
    vec2 q=p.xz/size,id=floor(q);
    float batch=grain(id+vec2(17.,-36.))-.5;
    float other=grain(id*1.7+vec2(5.,81.))-.5;
    // 石は一枚ずつ切り出す向きが違う。同じ粒の画像でも石ごとに読む位置をずらす。
    vec2 local=p.xz+vec2(batch,other)*7.;
    vec2 px=max(abs(dFdx(p.xz)),abs(dFdy(p.xz)));
    float pixel=max(px.x,px.y);
    float fine=texture2D(surfaceMap,local*1.73).b-.51;
    float medium=texture2D(surfaceMap,local*.61).b-.51;
    float coarse=texture2D(surfaceMap,local*.29).b-.51;
    // 大きい粒ほど弱くし、離れても石のざらつきが急に消えないようにする。
    vec2 turned=mat2(.8,.6,-.6,.8)*local;
    float flecks=.5*speckle(local,.0042,pixel)+.36*speckle(turned+3.7,.0068,pixel)
      +.2*speckle(local.yx+8.1,.0112,pixel)+.12*speckle(turned.yx+1.3,.019,pixel);
    float stone=1.+.07*batch+.16*fine+.2*medium+.16*coarse+flecks;
    float path=wornPath(p,true);
    stone*=1.-.055*path;
    vec3 albedo=vec3(.715,.648,.53)*(1.+vec3(.018,0.,-.02)*other)*stone;
    float mark=1.-texture2D(scuffMap,p.xz/8.65).r;
    float gum=texture2D(depositMap,p.xz/7.23).r;
    albedo*=1.-.4*mark;
    albedo=mix(albedo,vec3(.16,.15,.14),.55*smoothstep(.25,.7,gum));

    float atrium=(1.-smoothstep(4.61,6.4,abs(p.z+5.)))*(1.-smoothstep(12.5,15.5,abs(p.x+7.)));
    float strips=soft(lane(p.z-2.5,5.),1.7);
    float gate=(1.-smoothstep(-27.,-15.,p.x))*(1.-smoothstep(8.,18.,abs(p.z)));
    vec3 light=vec3(1.02,1.,.955)*(.74+.32*strips);
    light=mix(light,vec3(1.03,1.03,1.02),atrium);
    light*=1.-.1*gate;
    light+=.23*irradiance(p,n);
    float shade=texture2D(hallShade,p.xz/64.+.5).r;
    light*=shade*(.6+.4*shade);

    float joint=graniteJoint(q);
    float rough=clamp(.47-.07*path+.05*batch+.25*mark,.36,.7);
    float grazing=pow(1.-clamp(view.y,0.,1.),5.);
    float fresnel=(.055+.95*grazing)*(1.-.4*rough)*(1.-.7*joint);
    vec2 tilt=vec2(batch,other)*.007+vec2(fine,medium)*.004;
    vec3 color=albedo*light*(1.-fresnel)*(1.-.36*joint);
    color+=polished(p,view,dist,rough,tilt,grain(gl_FragCoord.xy)-.5)*fresnel*shade;
    for(int i=0;i<2;i++){
      vec3 gap=feet[i]-p;
      color*=1.-.4*exp(-dot(gap.xz,gap.xz)*48.)*soft(gap.y-.08,.33);
    }
    if(p.x<-26.)color*=.61+.39*smoothstep(1.45,1.51,abs(p.x+27.97));
    return color;
  }
`
