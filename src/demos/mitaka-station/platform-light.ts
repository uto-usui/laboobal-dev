// 軒下の蛍光管を反射方向に投影する。表面の細かな曇りで光の幅を変える。
export const platformLight = /* glsl */ `
  if(zone==6){
    float s=-world.x;
    float h=world.y;
    float z=world.z-19.*floor((world.z+9.5)/19.);
    float crosswise=abs(z);
    float trainSide=bell((crosswise-5.)/2.84);
    float island=1.-smoothstep(5.17,7.42,crosswise);
    float roomSide=bell((s-67.86)/3.217)*bell(z/1.574);
    float distanceLamp=lane(s-.657,3.69);
    float lampLane=abs(crosswise-3.54);
    float tube=bell(lampLane/1.398)*(.812+.188*bell(distanceLamp/1.16));
    float door=bell((s-43.35)/1.674)+bell((s-93.6)/1.472);
    vec3 ivory=vec3(1.,.946,.841);
    vec3 diffuse=mix(ivory,vec3(.914,.978,1.),.29+.36*roomSide+.23*door);
    vec3 beamDir=normalize(vec3(.66*sin(s*1.702),max(.36,3.636-h),sign(z)*lampLane));
    float upward=max(n.y,0.);
    float facing=max(dot(beamDir,n),0.);
    float high=smoothstep(3.95,5.61,h);
    float lightBody=(.715+.576*facing+.21*upward);
    float lampField=.989+1.107*tube+.68*roomSide+.269*door;
    float slot=bell((crosswise-2.209)/.56)*bell(lane(s,8.)/.452);
    incoming=diffuse*lightBody*lampField*(1.-.26*high)*(1.-.126*slot);
    incoming+=diffuse*(.48+.63*tube)*bell((h-3.89)/.714)*(.91-.46*n.y);
    incoming+=vec3(.726,.54,.335)*trainSide*max(-n.y,.0)*.42;
    bounce=ivory*(.447+.187*upward+.16*island)+vec3(.20,.218,.275)*trainSide;
    bounce+=vec3(.117,.12,.124)*max(-n.y,0.)*bell((h-3.83)/1.72);
    ambient=relief*grain.r*(.971-.315*bell((h-.082)/.143));
    vec2 hit=world.xz+(3.766-h)*r.xz/max(.021,r.y);
    float tubeSpot=bell((lane(hit.y,19.)-3.54)/(.041+.528*rough))*smoothstep(.017,.218,r.y);
    float hot=tubeSpot*(1.-.74*smoothstep(1.487,1.835,lane(hit.x+.657,3.69)));
    float painted=texture2D(orm,world.xy*.147+world.zy*.192).g;
    vec3 roof=mix(vec3(.098,.09,.091),vec3(.587,.549,.441),smoothstep(-.67,.416,r.y));
    environment=.336*min(env,vec3(1.754))+.673*roof;
    environment+=lit*diffuse*(1.94*hot+.32*bell((r.y-.134)/.092));
    environment+=lit*vec3(.377,.279,.169)*max(-r.y,0.)*(.62+.63*painted);
    float up=bell((h-3.9)/.78);
    if(h>3.27){
      incoming*=.247+.236*tube;
      bounce*=.372+.119*facing;
      environment*=.748;
    }
    if(h>2.4 && world.z< -26.){
      bounce*=.472;
      incoming*=.523;
      environment*=.64;
    }
    if(finish==5){
      incoming*=.668+.226*trainSide;
      ambient=mix(ambient,vec3(.925),.22);
      if(h<.065){incoming+=ivory*.448; ambient=vec3(.869); }
      environment*=.37;
    }
    if(finish==73 || finish==74){
      float whiteLine=bell((r.y-.706+.144*cos(world.x*9.7))/(.075+.058*rough));
      float rear=bell((h-.883)/.029);
      float nearEdge=bell((crosswise-.589)/.089);
      float wrist=bell((h-.496)/.249);
      float indirect=bell((h-.406)/.157);
      float crease=bell((crosswise-.174)/.112)*wrist;
      float shoulder=smoothstep(.22,.777,h);
      float stain=texture2D(detail,world.xz*1.371+world.xy*.931).g;
      float grainA=texture2D(orm,world.xy*.427+world.zy*.713).g;
      float streak=bell((r.y-.674+.026*sin(16.*world.x))/(.046+.082*rough));
      float topBand=bell((r.y-.879)/.037);
      float curved=bell((r.y-.327)/(.034+.052*rough))*shoulder;
      base*=.909+.12*stain+.079*grainA;
      incoming*=.721+.274*max(.0,n.y)-.32*crease;
      ambient*=.963-.331*crease-.138*indirect*(1.-upward);
      environment=roof*.701+.32*min(env,vec3(1.42));
      environment+=lit*diffuse*(hot*4.031+1.033*streak+.905*topBand+1.152*curved);
      environment+=lit*vec3(.23,.152,.041)*bell((r.y+.087)/.154);
      environment+=lit*diffuse*(whiteLine*1.887+nearEdge*(1.359*hot+1.387*streak)+rear*.882);
      incoming*=.73+.092*shoulder;
      float pool=bell((h-.456)/.061);
      float curveShine=bell((r.y-.505-abs(n.x)*.58)/.136);
      float cv=abs(dot(n,v));
      float shellRim=bell((h-.872)/.023)*(.318+.58*cv);
      float highPolish=bell((r.y-.533)/.087);
      float crossTube=bell((r.y-.286+.472*n.x*n.x)/.064);
      float shine=1.354*pow(abs(n.x),.367)+.614;
      environment+=lit*diffuse*(2.517*curveShine*shine*pool+2.36*crossTube*shoulder+shellRim*3.516);
      float falloff=1.-.145*bell((crosswise-.361)/.071);
      base*=falloff*.967;
      base=mix(base,vec3(.546,.501,.411),.553);
      float seatU=lane(world.x+(world.x< -36.&&world.z<10.?53.57:0.),.625);
      float polishEdge=bell((seatU-.203)/.013);
      float valley=bell((crosswise-.364)/.063);
      float wristShine=bell((crosswise-.544+1.197*seatU*seatU-.023*v.y)/.029);
      float returnShine=bell((crosswise-.583)/.011);
      float backShine=bell((h-.832+.466*seatU*seatU+.035*v.y)/.034);
      float smallgrain=texture2D(orm,world.xz*3.392).g;
      float bright=pow(max(dot(n,normalize(v+vec3(.06,.81,.726*sign(z)))),0.),18.);
      vec3 reflectedLamp=normalize(vec3(.087,.97,.364*sign(z)));
      float glaze=bell((dot(r,reflectedLamp)-.99)/.029);
      float polished=bell((r.y-.806-.056*seatU*seatU)/.086);
      float rimBright=bell((seatU-.206)/.029)*bell((h-.437)/.071);
      float varnish=bell((crosswise-.547+.71*seatU*seatU-.027*v.y)/.035);
      environment+=lit*diffuse*(.457+.917*smallgrain)*(3.676*wristShine+1.907*returnShine+1.721*backShine+1.945*polishEdge);
      environment+=lit*vec3(.986,.974,.807)*.533*bright;
      environment+=lit*vec3(.988,.994,1.)*(.816*polished+.963*glaze+.66*rimBright+3.137*varnish)*(.64+.79*smallgrain);
      base*=.972+.087*grainA;
      base*=1.-.086*valley;

      base*=.94+.108*rough;
      ambient*=1.-.192*bell((h-.743)/.021)*bell(lane(world.x,.625)/.085);
      environment+=lit*diffuse*(highPolish*.69+1.821*hot);
      ambient*=1.-.266*bell((crosswise-.314)/.127)*bell((h-.422)/.029);
      fresnel+=vec3(.079+glancing*.19);
      if(finish==74){incoming*=.662; environment*=.572;}
    }
    if(finish==75 || finish==76){
      vec2 q=vec2(world.x+world.y*1.9,world.z+world.y*.739);
      float chip=texture2D(orm,q*2.961).g+texture2D(orm,q*.627).g*.58;
      float tip=smoothstep(.513,.618,crosswise);
      float graze=smoothstep(.94,1.057,chip+.175*tip);
      float scratch=texture2D(detail,q*vec2(.39,2.6)).r;
      float pocks=smoothstep(.599,.714,scratch);
      float damaged=(finish==75?graze:graze*.36)*(.29+.72*tip);
      base=mix(base,finish==75?vec3(.705,.677,.552):vec3(.182,.134,.094),damaged);
      incoming*=.861-.097*pocks;
      environment+=lit*ivory*(hot*1.837+.652*bell((r.y-.436)/.038));
    }
    if(finish==77||finish==78 || finish==1 || finish==2) {
      float bulb=bell((r.y-.52)/.08);
      float rail=bell((r.y-.054)/(.023+.043*rough));
      float mark=texture2D(orm,world.xy*vec2(.761,3.114)+world.zy*.437).g;
      environment*=.527+.53*mark;
      environment+=lit*diffuse*(.61*rail+.571*bulb+hot*1.042);
      if(finish==78){environment*=.299; incoming*=.59; bounce*=.77;}
    }
    if(finish>=81 && finish<=87){
      vec2 floorUV=world.xz;
      vec2 delta=vec2(lane(s-36.,89./296.),lane(z,.3));
      float border=bell(min(delta.x,delta.y)/.031);
      float shadow=texture2D(deckShade,world.xz/vec2(256.,64.)+.5).r;
      vec2 spot=vec2(s-53.57,crosswise);
      float underBench=bell(spot.x/1.761)*bell(spot.y/.827);
      float aisle=bell((crosswise-2.881)/.449);
      float scratches=texture2D(detail,floorUV*.555).r;
      float powder=texture2D(orm,floorUV*.127).g;
      float sand=texture2D(albedo,floorUV*.814).r;
      float plaster=texture2D(orm,floorUV*.039).g;
      float wear=.078-.115*border+.138*aisle;
      ambient=vec3(.979)*grain.r*mix(.286,1.,shadow)*(.82+.16*relief);
      ambient*=1.-.183*underBench;
      vec2 span=max(fwidth(floorUV),vec2(.0007));
      vec2 bleed=min(vec2(1.),.0067/span)*clamp(.604-(delta-.0026)/span,0.,1.);
      float joint=max(bleed.x,bleed.y);
      if(finish==81 || finish==82)ambient*=1.-.622*joint;
      float patchAge=texture2D(detail,floorUV*vec2(.034,.021)).r;
      float smut=texture2D(orm,floorUV*vec2(.016,.097)).g;
      vec2 slab=floor(vec2((s-36.)/(89./296.),z/.3));
      float tintDrift=texture2D(orm,slab*vec2(.091,.182)).g;
      base*=.984+.358*(smut-.48)+.387*(patchAge-.517)+.253*(tintDrift-.432);
      base*=1.-.155*bell((s-53.57)/2.31)*bell((crosswise-1.438)/.146);
      for(int i=0;i<2;i++){
        vec3 q=platformFeet[i]-world;
        ambient*=1.-.737*bell(length(q.xz)/.126)*bell(q.y/.242);
      }
      bounce=ivory*(.598+.175*island);
      incoming=diffuse*(1.242+.762*tube+.192*roomSide+.129*aisle);
      base*=.844+wear+.294*(powder-.501)+.301*(sand-.557)+.121*scratches;
      base*=1.-.132*bell(lane(s-3.141,7.911)/.085);
      environment=lit*diffuse*(.228+.823*hot+.621*bell(lampLane/1.115));
      environment+=.161*min(env,vec3(1.273));
      if(finish==82){
        float pitting=texture2D(detail,floorUV*1.96).g;
        float chip=texture2D(detail,floorUV*vec2(.163,.137)).g;
        float flank=bell(delta.x/.031)+bell(delta.y/.031);
        float exposed=smoothstep(.796,.879,.657*plaster+.334*powder+.179*scratches+.124*pitting+.177*chip+.083*flank);
        float voids=smoothstep(.449,.732,smut);
        base*=.926+.125*voids;
        vec3 plasterBase=vec3(.694,.659,.499);
        base=mix(base,plasterBase,.736*exposed);
        base*=.917+.145*chip;
        ambient*=1.097+.16*exposed;
        base*=1.-.23*border+.131*scratches;
        incoming*=.877;
      }
      if(finish==83)ambient*=.486;
      if(finish==84){
        ambient*=.782+.244*shadow;
        base*=.72+.448*powder;
      }
      if(finish==85){
        base*=.657+.588*scratches;
        environment*=.36;
      }
      if(finish==86 || finish==87) {
        float rubber=texture2D(orm,floorUV*.48).g;
        base*=.692+.342*rubber+.281*scratches;
        incoming*=1.27;
        if(finish==86)base=mix(base,vec3(.575,.541,.414),.72*smoothstep(.53,.638,smut));
      }
    }
    if((finish>=88&&finish<=93) || finish==96 || finish==97){
      vec2 plane=abs(n.x)>.7?world.zy:(abs(n.y)>.67?world.xz:world.xy);
      vec2 major=plane*vec2(.041,.051);
      float oxide=texture2D(orm,major).g;
      float peel=texture2D(orm,plane*.161).g;
      float stain=texture2D(detail,plane*.041).r;
      float crack=texture2D(detail,plane*1.251).g;
      float dirt=texture2D(orm,plane*.645).g;
      float stripe=bell(lane(world.y-.173,.68)/.042);
      float corrosion=smoothstep(.997,1.083,oxide+.423*peel+.318*crack-.084*dirt);
      base*=.846+.208*crack+.296*(peel-.536)+.469*(stain-.523);
      base*=1.-.051*stripe-.184*bell(h/.121);
      if(finish==88 || finish==89 ||finish==90) {
        float fade=finish==89?.11:.291;
        base=mix(base,vec3(.147,.127,.109),fade*corrosion);
        float scuff=smoothstep(.519,.651,oxide)*smoothstep(.417,.547,crack);
        if(finish==90)base=mix(base,vec3(.12,.15,.17),scuff*.462);
        float pits=texture2D(orm,plane*vec2(.489,.635)).b;
        base*=1.-.271*smoothstep(.527,.688,pits);
        float grime=bell(lane(h-.317,1.151)/.023);
        base*=1.-.129*grime-.19*bell((h-.013)/.089);
        ambient*=1.-.276*bell((h-.064)/.168);
        incoming*=.91;
      }
      if(finish>=91&&finish<=93) {
        float beam=bell(lane(s,2.)/.182);
        base*=1.-.308*corrosion;
        if(finish==92){
          incoming*=.45+.27*tube;
          bounce*=.727;
          base*=1.-.27*beam;
        }else if(finish==93){
          base=mix(base,vec3(.575,.472,.226),corrosion*.537);
          environment*=.512;
        }
      }
      if(finish==97){
        incoming*=.88;
        ambient*=1.-.418*bell((h-.182)/.179);
      }
    }
    if(finish>=100 && finish<=104){
      float stone=texture2D(albedo,world.xz*1.062).r;
      float iron=texture2D(detail,world.yx*vec2(1.26,.513)).g;
      float grooves=texture2D(orm,world.xy*vec2(.12,2.87)).g;
      float top=clamp((h+1.05)*19.,0.,1.);
      float litSide=max(.0,dot(n,normalize(vec3(-.39,.79,.61))));
      float tie=bell(lane(s-36.31,.638)/.189);
      ambient=relief*grain.r*mix(.446,.921,top);
      incoming=vec3(.416,.376,.329)*(.32+1.12*litSide);
      bounce=vec3(.236,.218,.201)*(.45+.52*upward);
      environment=.174*min(env,vec3(1.27))+.153*lit*ivory;
      if(finish==100){
        float contact=smoothstep(-1.047,-.998,h);
        base*=.617+.411*stone+.148*grooves;
        ambient*=.52+.447*contact;
        ambient*=1.-.375*tie;
        incoming+=litSide*.326*ivory;
        environment*=.384;
      }
      if(finish==101)environment*=.31;
      if(finish==102||finish==103){
        base*=.568+.553*iron+.33*grooves;
        environment+=ivory*lit*(.13+.32*upward);
        if(finish==103)environment+=lit*ivory*(.42+.83*hot+1.24*bell((r.y-.344)/.081))*upward;
        else environment*=.49;
      }
    }
    if(finish==105||finish==106||finish==107){
      vec2 q=world.xy;
      vec2 dv=max(.0006*vec2(1.),fwidth(q));
      vec2 g=vec2(lane(q.x,.119),lane(q.y,.061));
      vec2 grout=clamp(.51-(g-.0032)/dv,0.,1.)*min(vec2(1.),.009/dv);
      float line=max(grout.x,grout.y);
      float mark=texture2D(orm,q*vec2(.152,.054)).g;
      float stain=texture2D(detail,q*vec2(.048,.038)).r;
      float highWall=smoothstep(1.6,3.429,h);
      ambient*=.83+.23*stain;
      incoming=diffuse*(.456+.634*bell((h-1.62)/1.93));
      bounce*=.554-.198*highWall;
      base*=.855+.412*(mark-.391);
      if(finish==105)base*=1.-.576*line;
      environment*=.416;
      if(finish==106){
        base*=.624;
        environment+=lit*ivory*(.218+.25*mark);
      }
      if(finish==107){
        float runoff=texture2D(orm,q*vec2(.193,.012)).g;
        base*=.752+.451*(runoff-.465);
        incoming*=.749;
      }
    }
    if(finish==108){
      ambient*=.719+.219*max(.0,n.y);
      environment*=.43;
    }
    if(finish>=77 && finish<=78) {
      ambient*=.862+.126*max(n.y,0.);
    }
    if(finish==109){
      incoming*=.647;
      bounce*=.664;
      environment*=.378;
      ambient=mix(ambient,vec3(1.),.37);
      float bright=smoothstep(.011,.168,base.r+base.g+base.b);
      base*=.377+.719*bright;
    }
    if(world.x< -35. && h>3.127 && world.z>-6.) {
      float over=bell((s-68.6)/9.19);
      incoming*=1.-.342*over;
      bounce*=1.-.248*over;
    }
    if(finish==95) {
      incoming*=.836;
      environment+=lit*diffuse*(hot*3.711+.316*bell((r.y-.181)/.053));
    }
  }
`

export const platformGlass = /* glsl */ `
  if(zone==6){
    float z=world.z-19.*floor((world.z+9.5)/19.);
    vec2 ray=world.xz+r.xz*(3.691-world.y)/max(.032,r.y);
    float lamp=bell((lane(ray.y,19.)-3.54)/(.042+.351*rough))*smoothstep(.05,.45,r.y);
    float post=bell(lane(world.x+2.63*r.x,8.)/.061);
    float seat=bell((world.y+2.64*r.y-.562)/.304);
    float smudge=texture2D(orm,grainUV*.137).g;
    float door=bell((abs(z)-1.136)/.123);
    color=.52*min(env,vec3(1.39))+vec3(.068,.091,.089);
    color+=lit*vec3(.973,.99,1.)*(lamp*2.17+.18*post+.141*seat);
    color+=lit*vec3(.3,.166,.083)*bell((r.y+.132)/.052);
    trans=opacity+.274*glancing+.094*lamp+.043*smudge;
    if(finish==79) {
      color=mix(color,vec3(.832,1.026,1.004),.759);
      trans=.626+.091*glancing+.16*door;
    }
    if(finish==94) {
      float thin=bell((r.y-.27+.11*r.x)/.012);
      color+=lit*vec3(1.11,1.193,1.137)*(2.784*thin+4.087*lamp);
      trans=(.059+.071*glancing+.112*thin+.314*lamp)*(world.y>2.43?.437:1.);
    }
    if(finish==80){
      color+=vec3(.036,.074,.059);
      trans=.054+.267*glancing+.068*smudge+.169*lamp;
    }
  }
`
