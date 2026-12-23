// 自由通路の連続照明と窓口の照り返し。筐体は腰の高さで隣の機械を映す。
export const gateLight = /* glsl */ `
  if(zone==5) {
    float h=world.y-6.;
    float outside=1.-smoothstep(-30.8,-28.2,world.x);
    float booth=bell((world.z+8.2)/2.61)*bell((world.x+28.1)/3.19);
    float kiosk=bell((world.x+36.7)/2.411);
    float bank=bell((world.x+28.)/1.46);
    float tube=bell(lane(world.x+33.073,3.454)/.892);
    float gap=lane(world.z,49./54.);
    vec3 topLight=normalize(vec3(.3*sin(world.x*1.81),max(.17,3.75-h),.42*cos(world.z*1.65)));
    vec3 source=mix(vec3(1.,.94,.81),vec3(.89,.941,1.),.412+.4*outside);
    incoming=source*(1.02+.49*tube+.28*bank+.59*booth+.48*kiosk)*(.68+.68*max(0.,dot(n,topLight)));
    incoming+=vec3(.61,.786,1.)*bell((h-1.62)/.85)*(.38*booth+.15*outside*kiosk);
    incoming+=vec3(.46,.6,.27)*bank*bell((h-.46)/.67)*(.47-.34*n.y);
    // くぼんだ壁やシャッターの上端では天井の散乱光を直接受けない。
    float lip=kiosk*bell((h-2.698)/.35);
    float apron=bell((world.x+28.)/1.09)*bell((h-.72)/.68);
    bounce*=.71-.22*kiosk-.14*apron;
    incoming*=.72-.26*lip-.31*apron;
    ambient*=.91-.22*lip+.078*tube;
    float alcove=bell((world.x+29.616)/1.51)*bell((world.z-8.891)/2.);
    incoming+=vec3(1.,.727,.498)*alcove*(.53+.482*max(0.,n.y));
    float gateLight=bell((h-1.836)/1.19)*bell((world.x+28.78)/1.876);
    incoming+=vec3(.91,.97,1.)*gateLight*(.53+.16*max(0.,n.x));
    float farExit=smoothstep(12.,24.,abs(world.z));
    incoming*=1.-.47*farExit;
    bounce*=1.-.41*farExit;
    if(finish==5) {
      incoming*=.68;
      environment*=.19;
      ambient=mix(ambient,vec3(1.),.32);
    }
    if(finish==55 || finish==1 || finish==2 || finish==56){
      float dir=abs(n.z);
      float reflectedX=world.x+max(.24,3.62-h)*r.x/max(.06,r.y);
      float neon=bell(lane(reflectedX+33.073,3.454)/(.054+rough*.45))*smoothstep(.16,.56,r.y);
      float wrist=bell((h-1.075)/.091);
      float crease=bell((h-.106)/.093);
      float band=bell((r.y-.531+sin(world.z*3.13)*.035)/(.081+.21*rough));
      float polish=texture2D(detail,world.xy*vec2(1.,3.2)).g;
      vec3 lower=mix(vec3(.275,.25,.205),vec3(.052,.049,.039),smoothstep(.16,.68,-r.y));
      environment=.28*min(env,vec3(1.5))+lower+source*(.22+.215*polish+.134*n.y);
      environment+=lit*(source*(neon*1.43+.58*wrist+.324*band)-.167*crease);
      float neighbour=world.x+.615*r.x/max(.26,abs(r.z));
      environment+=vec3(.12,.195,.042)*dir*bell((abs(neighbour)-28.)/.954)*bank;
      environment*=.64+.26*smoothstep(.0,.34,h);
      if(finish==55){
        float nearCase=bell((abs(neighbour)-28.)/1.186);
        float reflectionHeight=h+.622*r.y/max(.135,abs(r.z));
        float returnLight=.12+bell((reflectionHeight-.53)/.359)*.37;
        float pass=bell((reflectionHeight-1.046)/.076);
        float pot=bell((abs(neighbour)-27.10)/.053)*(.2+.6*pass);
        environment*=.346+.15*band+.149*max(n.y,0.);
        environment+=source*dir*(.052+.185*returnLight)*nearCase;
        environment+=lit*dir*vec3(.21,.47,.084)*bank*(.19*nearCase+pot);
        environment+=vec3(.031,.053,.10)*pass*dir;
        environment+=lit*(.612*neon+.272*band+.16*bell((r.y-.057)/.031))*source;
        ambient*=1.-.31*bell((h-.146)/.107);
      }
      if(finish==56){
        float g=bell((r.y-.24)/.133)+.668*bell((r.y+.32)/.114);
        environment*=.26+.23*g;
        environment+=.145*lit*vec3(1.,.89,.52)*g;
      }
    }
    if(finish==57){
      vec2 q=vec2(world.z,world.y)*vec2(3.47,8.14);
      float wave=sin(6.283185*(q.y+.29*cos(q.x*4.76)));
      incoming*=1.232+.149*wave+.073*wave*wave;
      base*=.992+.072*wave;
      environment*=.34;
    }
    if(finish==58){
      float mottling=texture2D(albedo,world.xz*.522).r-.71;
      float dust=texture2D(detail,world.zx*.131).g-.5;
      base*=.98+.29*mottling+.21*dust;
      float edgeShade=bell(gap/.218)*bank;
      ambient=mix(vec3(.99),relief,.45)*(1.-.73*edgeShade);
      float joint=min(lane(world.x+28.,.598),lane(world.z,.452));
      float aa=max(.0007,.81*fwidth(joint));
      float seam=1.-smoothstep(.00085,.0025+aa,joint);
      base*=.741+.162*grain.g-.48*seam*min(1.,.007/aa);
      incoming*=.646;
      float foot=bell(gap/.224)*bell((world.x+28.)/1.006);
      ambient*=1.-.75*foot;
    }
    if(finish==59) {
      float seam=lane(world.x,.122);
      float line=1.-smoothstep(.0013,.0027+.49*fwidth(seam),seam);
      ambient*=1.-.35*line;
      environment+=.452*lit*bell(lane(world.z+r.z,2.54)/.121);
      incoming+=.58*source;
    }
    if(finish>=60 && finish<=63) {
      vec2 uv=vec2(st.x,1.-(st.y+float(finish-60))/3.);
      if(finish==63) uv=vec2(st.x*320./1536.,(1.-st.y)*.25);
      base=texture2D(live,uv).rgb;
      if(finish!=63) {
        vec2 cells=st*vec2(312.,68.);
        float detailLevel=1.-smoothstep(.31,.82,length(fwidth(cells)));
        float led=1.-smoothstep(.32,.49,length(fract(cells)-.5));
        base*=mix(1.,.165+1.5*led,detailLevel);
      }
      environment*=.285;
      ambient=vec3(.972);
      incoming=vec3(.725);
    }
    if(finish==67) {
      vec2 q=vec2(world.y,world.x);
      float scratch=texture2D(detail,q*vec2(12.218,1.217)).r-.5;
      float mark=texture2D(orm,st*.47).g-.478;
      float flash=bell((r.y-.44+.01*sin(21.*world.z))/.056);
      environment*=.41;
      environment+=lit*source*(.172*flash+.325*strip+.335*bell((r.y-.752)/.074));
      base*=.49+.283*mark+.35*scratch;
      incoming*=.73;
    }
    if(finish==64){
      float dotGrid=cos(world.y*1920.)*cos(world.z*1918.);
      float litFace=smoothstep(.12,.31,base.r+base.g+base.b);
      incoming*=.174+litFace*(1.47+.34*dotGrid);
      environment*=.14;
    }
    if(finish==65) {
      float fine=texture2D(orm,grainUV*.52).g;
      base*=.827+.53*fine;
      incoming*=.97;
      environment+=.79*bell((r.y-.436)/.131)*lit;
      ambient*=.886+.117*bell((h-.673)/.55);
      incoming+=source*(.44+.31*n.y);
    }
  }
`

export const gateGlass = /* glsl */ `
  if(zone==5){
    vec3 light=vec3(.876,.946,1.);
    vec2 hit=world.xz+r.xz*(9.63-world.y)/max(.048,r.y);
    float lamp=bell(lane(hit.x+33.073,3.454)/(.048+.24*rough))*smoothstep(.11,.54,r.y);
    float pipe=bell((r.y-.674)/.048);
    float stain=texture2D(orm,grainUV*.26).g;
    color=.46*min(env,vec3(1.53))+light*lit*(1.51*lamp+.746*pipe+.086*stain)+vec3(.073,.093,.067);
    trans=opacity+.37*glancing+.074*lamp;
    if(finish==68){
      float frame=bell(lane(world.z+1.9*r.z,1.05)/.023)*bell((world.y-7.651)/.953);
      float reflection=bell((world.y-8.74+.82*r.y)/.134);
      color+=lit*(vec3(.264,.281,.258)*frame+vec3(.7,.74,.84)*reflection);
      trans+=.085+.091*reflection;
    }
    if(finish==66)trans=.076+.169*glancing+.077*lamp;
  }
`
