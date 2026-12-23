// 低い温菜のケースでは棚ごとに電球色の照明が回り込み、背の高い保冷棚は奥からも光る。
export const counterLight = /* glsl */ `
  if(zone==4){
    float h=world.y-6.;
    float z=world.z;
    float x=world.x;
    float corner=bell((x-7.683)/1.112);
    float serve=bell((h-.874)/.452);
    float high=(smoothstep(10.13,10.246,z)-smoothstep(11.136,11.312,z))+(smoothstep(15.365,15.529,z)-smoothstep(16.566,16.872,z));
    float display=max(corner,bell((z-6.33)/.771));
    vec3 ice=vec3(.665,.839,1.);
    vec3 amber=vec3(1.16,.627,.414);
    vec3 displayLamp=mix(amber,ice,high);
    float rib=bell(lane(z-.546,1.029)/.379);
    float cove=bell((h-3.441)/.296);
    float canopy=bell((h-2.968)/.257);
    float spot=bell(lane(z-6.35,.587)/.193)*bell(lane(x-7.51,.591)/.266);
    vec3 key=normalize(vec3(7.288-x,max(.28,2.32-h),.411-lane(z-6.1,.74)));
    float trayLight=serve*display;
    float led=bell(lane(h-.755,.236)/.071)*display;
    float worktop=bell((x-9.25)/1.228)*bell((h-1.41)/.807);
    float spec=bell((r.y-.162-.04*r.z)/.033);
    float lip=bell((r.y-.661)/.064);
    float flare=bell(lane(z+.278,2.517)/.174);
    vec3 pink=vec3(1.,.647,.664);
    float wash=bell((h-1.13)/1.04)*bell((z-8.32)/1.765)*bell((x-8.2)/1.675);
    bounce*=vec3(.814,.715,.693);
    incoming=vec3(.26,.222,.218)+.43*max(0.,dot(n,key))*pink;
    incoming+=pink*(.76+spot*.28)*worktop;
    incoming+=displayLamp*(1.06+.73*max(n.y,0.)+.342*led)*trayLight;
    incoming+=ice*high*.948*display*bell((h-1.14)/.542);
    incoming+=vec3(1.,.762,.587)*(.221+.94*canopy);
    incoming+=pink*(.43+.19*spot)*bell((h-2.29)/.535);
    incoming+=.61*warm*cove;
    // 上の照明箱と、正面の温菜の棚から届く赤み。縦長の冷蔵棚は背面の冷光を残す。
    incoming+=vec3(.634,.176,.159)*wash*(1.-high);
    environment+=lit*wash*vec3(.572,.156,.192);
    incoming+=high*ice*.521*trayLight;
    environment*=.912;
    environment+=lit*(.76*ice*spec+.957*amber*lip+.278*pink*flare);
    if(finish==1 || finish==2){
      float narrow=bell(lane(z+.072,1.879)/.069);
      float lampBand=bell((h-1.991)/.12);
      float ridge=bell((h-.444)/.024);
      environment+=lit*pink*lampBand*(.34+.547*flare+1.17*narrow);
      environment+=lit*ice*ridge*.51;
      environment+=lit*vec3(.383,.267,.224)*bell((h-.092)/.091);
      base*=1.+.112*sin(z*9.7+1.8*r.y)-.09*sin(x*11.4);
    }
    if(finish==44||finish==45||finish==46){
      // 皿の底に近いほど具材の影が重なる。切り口とドレッシングは斜めの光で立たせる。
      float wet=finish==44?.75:finish==45?.41:.24;
      float grit=texture2D(detail,st*.422).r-.5;
      float fleck=texture2D(orm,st*.66).g-.446;
      float glint=pow(max(0.,dot(r,normalize(vec3(-.366,1.,-.301)))),16.);
      float scatter=pow(1.-view,2.);
      base=pow(base,vec3(1.13))*(1.+.47*grit+.38*fleck);
      float reliefLight=.579+.296*max(n.y,0.)+.149*max(0.,dot(n,key));
      ambient*=reliefLight;
      base*=finish==45?vec3(1.,1.119,.957):vec3(1.,.918,.979);
      incoming+=displayLamp*(.412+.682*max(n.y,0.));
      environment=vec3(.195)+displayLamp*(glint*7.07+.675*scatter+.59*max(0.,r.y))*wet;
      sheen*=wet*.84;
    }
    if(finish==34){
      base*=vec3(.387,.307,.298);
      incoming*=.58;
      environment*=.186;
    }
    if(finish==53){
      // 白い棚板の木目は一枚ずつ、皿と札の接地影はケース全体の座標で読む。
      float row=step(.713,h)+step(.93,h)+step(1.171,h)+step(1.384,h);
      vec2 trayUV=vec2((z-5.6)/11.6,(row+(x-6.9)/4.61)/5.);
      float occlusion=texture2D(orm,trayUV).r;
      ambient=relief*occlusion;
      environment*=.4;
      incoming*=.569+.21*high;
    }
    if(finish==54){
      incoming+=vec3(.214,.437,.987)*.71;
      ambient=mix(ambient,vec3(.823),.65);
      environment*=.38;
    }
    if(finish==47){
      base*=.87;
      incoming*=.54;
      incoming+=lit*amber*(1.54*cove+.41*max(n.y,0.));
      environment*=.32;
    }
    if(finish==48){
      base=pow(base,vec3(1.27));
      incoming*=.83;
      environment*=.212;
      ambient=mix(ambient,vec3(1.),.261);
    }
    if(finish==5){
      incoming*=.51;
      base=pow(base,vec3(1.187));
      ambient=mix(ambient,vec3(.957),.446);
      environment*=.252;
    }
    if(finish==36){
      environment*=.251;
      incoming*=vec3(.818,.867,.723);
    }
    if(finish==49){
      incoming+=ice*(.63+high*1.83)*bell((h-1.11)/.491);
    }
    if(finish==41||finish==23){
      vec2 offset=vec2(x-8.259,z-7.344);
      vec2 a=vec2(1.784,-1.266),b=vec2(-1.029,.876);
      float first=length(offset-a*clamp(dot(offset,a)/dot(a,a),0.,1.));
      float second=length(offset-b*clamp(dot(offset,b)/dot(b,b),0.,1.));
      float edge=min(min(first,second),length(vec2(x-7.23,min(z-8.22,0.))));
      vec2 cart=world.xz-(x<8.086?vec2(7.575,6.392):vec2(8.597,6.416));
      float yaw=x<8.086?-.031:.086;
      vec2 spin=vec2(cos(yaw),sin(yaw));
      cart=abs(mat2(spin,vec2(-spin.y,spin.x))*cart)-vec2(.356,.173);
      float shade=bell(length(cart)/.048);
      float between=bell((z-6.392)/.44)*bell((x-8.08)/1.04);
      float light=bell(edge/.776);
      ambient=relief*grain.r*(1.-.63*bell(edge/.102))*(1.-.65*shade)*(1.-.36*between);
      incoming+=light*mix(pink,ice,high)*.543;
      base*=vec3(.86,.91,.89);
      environment+=lit*light*mix(vec3(1.,.676,.411),vec3(.555,.877,1.28),high)*2.44;
      environment+=.44*lit*displayLamp*(.411+rib+spot);
    }
  }
`

// 曲げガラスを見た方向から、奥の照明、手前の柱、反対側の売り場の反射位置を求める。
export const curvedGlass = /* glsl */ `
  if(zone==4 && (finish==50||finish==51||finish==52)){
    float u=world.z-.412*world.x;
    float gleam=bell((r.y-.416)/.038);
    float rim=bell((r.y-.155)/.016);
    float highlight=bell((r.y-.444)/.157)*bell(lane(u+.174,1.355)/.064);
    float body=bell((r.y-.754)/.184);
    float z=u+4.6*r.z;
    float lens=bell(lane(z,1.774)/.153)*bell((r.y-.563)/.049);
    float crossLight=bell(lane(z-.239,2.819)/.089)*bell((r.y-.411)/.32);
    float signGlow=bell(lane(z+1.09,4.632)/.633)*bell((r.y-.434)/.092);
    float softbox=bell(lane(z,3.92)/.433)*bell((r.y-.064)/.306);
    float edgeInk=texture2D(orm,st*.718).g-.358;
    vec3 spill=mix(warm,vec3(.619,.775,1.),float(finish==51));
    trans=opacity+.4*glancing+.051*edgeInk+lit*.276*highlight;
    trans+=lit*(.157*gleam+.121*rim+.274*lens+.15*signGlow+.158*crossLight+.038*body);
    color=vec3(.086,.107,.104)+.273*env+lit*warm*2.32*highlight;
    color+=lit*spill*(.061+.426*body+.577*rim+1.19*lens+.617*gleam+.574*crossLight);
    color+=lit*(vec3(.713,.157,.117)*signGlow+.236*cool*softbox);
    float joint=bell(lane(z+.132,3.87)/.092);
    vec2 ceilingPos=world.xz+r.xz*max(.01,8.444-world.y)/max(r.y,.04);
    float source=bell(lane(ceilingPos.x-.29,1.19)/.088)*bell(lane(ceilingPos.y+.41,1.46)/.119);
    source*=smoothstep(.22,.7,r.y);
    float rail=bell((r.y+.163-.043*r.x)/.022)*bell(lane(z-.36,2.69)/.886);
    float strut=joint*bell((r.y+.238)/.624);
    trans+=lit*(.389*source+.17*rail+.161*strut);
    color+=lit*cool*(2.726*source+.384*rail+.462*strut);
    if(finish==50){
      float bloom=bell((world.y-6.856)/.375)*bell((world.z-8.25)/2.715);
      vec3 lamps=vec3(1.31,.544,.294);
      color+=lit*lamps*bloom*(.371+.32*crossLight+.925*source);
      trans+=lit*bloom*(.039+.059*rim);
    }
    if(finish==51){color+=vec3(.361,.532,.939);trans+=.066;}
    if(finish==52){
      trans*=.789;
      color+=.579*cool*lit*bell(lane(world.x+r.y,.268)/.049);
    }
  }
`
