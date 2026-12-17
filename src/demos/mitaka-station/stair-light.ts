// 吹き抜け側の灯具とホームの明かりは踊り場の上下から差し込む。
export const stairLight = /* glsl */ `
  if(zone==0 && world.x < -4. && world.z < 7.) {
    float s=-world.x-8.;
    float h=world.y;
    float side=world.z < -10.?world.z+19.:world.z;
    float footLight=bell((s-13.77)/5.9)*bell((h-1.36)/3.21);
    float caseLight=bell((s-7.32)/1.84)*bell((h-5.73)/.91);
    float gallery=bell((s-3.51)/5.1)*bell((h-7.17)/1.71);
    float socket=bell((s-3.22)/.981)*bell((h-6.442)/.419)+bell((s-6.672)/.879)*bell((h-5.644)/.495);
    float wall=bell((abs(side)-1.826)/.76);
    float split=world.z < -10.?-.473:-.39;
    vec3 fluorescent=vec3(.923,.953,1.);
    vec3 advertised=mix(vec3(.21,.38,.71),vec3(.741,.184,.125),1.-smoothstep(-.43,-.19,side));
    incoming+=fluorescent*(.312*gallery+footLight*(.52+.327*n.y)+wall*socket*1.44);
    incoming+=advertised*caseLight*.51;
    bounce+=vec3(.169,.163,.14)*gallery;
    if(finish==6){
      vec2 field=vec2(world.x+world.z*.53,world.y);
      float weather=texture2D(orm,field*.376).g-.465;
      float pit=texture2D(detail,field*2.232).g-.5;
      float impact=bell((s-4.206)/1.299)*bell((h-4.437)/1.45);
      base*=.967+.218*weather+.861*pit-.096*impact;
      incoming*=.725+.095*socket;
      ambient*=1.-.31*bell((h-6.977)/.061)*wall;
    }
    if(finish==3) {
      float fine=texture2D(orm,world.xz*1.592,-.762).g;
      float large=texture2D(albedo,world.xz*.973).r;
      float mica=texture2D(detail,world.xz*1.692,-.713).g;
      float dirt=texture2D(detail,world.xz*.079).r;
      float wear=bell((side-.447)/.331)+.65*bell((side+1.08)/.313);
      // 平らな踊り場には段に沿った黒ずみを入れない。
      float onStep=smoothstep(.01,.046,abs(h-3.));
      float tread=(12.-1.3)/30.;
      float phase=s<6.?s:s-12.;
      float toeLine=lane(phase,tread);
      float joint=1.-smoothstep(.002,.013+fwidth(s),toeLine);
      float hollow=onStep*bell(lane(phase-.025,tread)/.058);
      float face=onStep*bell(lane(phase+.097,tread)/.043);
      float aggregate=clamp(.768+1.73*(fine-.461)+1.85*(mica-.496)+.875*(large-.55),.237,1.449);
      base*=aggregate*(1.017-.124*wear-.34*hollow-.142*face+.712*(dirt-.52));
      // 石英の微粒は寄ったときだけ一粒ずつ光を返す。
      vec2 foot=floor(world.xz*883.);
      vec3 rnd=fract(foot.xyx*.1031);
      rnd+=dot(rnd,rnd.yzx+33.33);
      float salt=fract((rnd.x+rnd.y)*rnd.z);
      float pixels=length(fwidth(world.xz));
      base*=mix(.29+1.61*salt,1.,smoothstep(.0017,.0044,pixels));
      base*=1.-.53*joint*onStep;
      float middle=smoothstep(.0,.041,abs(side-split));
      incoming+=vec3(1.,.941,.819)*(.53+.24*wear+.51*n.y);
      incoming+=fluorescent*.31*wall;
      environment*=.314;
      ambient*=.927-.357*bell(toeLine/.018)*onStep-.108*(1.-middle);
      ambient*=1.-.39*bell((abs(side)-1.924)/.065);
    }
    if(finish==69 || finish==70) {
      float chip=texture2D(orm,world.xz*1.927).g;
      float scratch=texture2D(detail,world.xz*.417).g;
      base*=.383+.239*chip+.604*scratch;
      if(finish==70)base*=1.419+.604*scratch;
      environment*=.207;
      ambient=mix(ambient,vec3(.95),.315);
    }
    if(finish==5){
      float outside=bell((abs(side)-2.228)/.151);
      incoming*=1.-.463*outside;
      base*=1.-.16*outside;
    }
    if(finish==2 || finish==71){
      float hBand=bell((r.y-.502)/(.023+.133*rough));
      float upRail=bell((r.y-.862)/.039);
      float led=bell((r.y+.143)/(.036+.34*rough));
      float tube=bell(lane(world.x+3.34*r.x/max(.23,r.y)+19.595,2.342)/(.044+rough*.237));
      float sign=bell((s-8.49)/3.31)*bell((r.y-.132)/.193);
      float brushed=texture2D(detail,vec2(world.z*1.526+world.x,world.y*4.881)).g;
      vec3 reflection=mix(vec3(.162,.137,.096),vec3(.456,.519,.682),smoothstep(-.213,.431,r.y));
      environment*=.381+.077*brushed;
      environment+=reflection*(.381+.162*n.y);
      environment+=lit*fluorescent*(.95*hBand+.272*led+.68*tube*smoothstep(.46,.781,r.y)+.71*upRail);
      environment+=lit*(.63*sign*advertised+.28*warm*gallery*bell((h-6.61)/.541));
      if(finish==2){
        float stripe=bell((r.y-.23)/.049)+.54*bell((r.y+.437)/.057);
        environment*=.529+.368*sin(r.y*11.61);
        environment+=lit*fluorescent*(stripe*.975+tube*.315);
      }
      if(finish==71){
        environment*=.777;
        environment+=lit*vec3(.23,.16,.052)*bell((h-6.285)/.495);
      }
    }
    if(finish==72){
      float edgeX=lane(s,.302);
      float edgeZ=lane(world.z,.296);
      vec2 footprint=max(vec2(.0005),fwidth(world.xz));
      vec2 seam=(vec2(edgeX,edgeZ)-.00248)/footprint;
      vec2 join=clamp(.558-seam,0.,1.)*min(vec2(1.),.0064/footprint);
      float line=min(1.,1.38*max(join.x,join.y));
      vec2 tile=floor(vec2((s+.15)/.302,(world.z+.148)/.296));
      float repair=texture2D(orm,tile*vec2(.054,.021)).g;
      base*=.86+.264*repair;
      float marbling=texture2D(detail,world.xz*.083).g;
      float bit=texture2D(orm,world.xz*.133).g;
      base*=.658+.138*marbling+.311*bit-.835*line;
      incoming*=.33+.351*bell((s-17.98)/6.71);
      bounce*=.867;
      environment+=lit*vec3(.179,.165,.116);
      ambient=mix(ambient,vec3(.81),.83);
      ambient*=1.-.461*bell((s-12.47)/.49)*bell((abs(side)-2.04)/.391);
    }
  }
`
