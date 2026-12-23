// ガラスの昇降路と東の通路。天井の割り付けと床に映る器具を同じ位置から求める。
export const eastLight = /* glsl */ `
 if(zone==7){
   float h=world.y-6.;
   float laneZ=world.z-19.*floor((world.z+9.5)/19.);
   float well=bell((world.x-23.)/1.68)*bell(laneZ/2.126);
   float pot=bell(lane(world.z,2.43)/1.06)*bell(lane(world.x-22.833,2.242)/1.114);
   float service=bell((world.x-20.361)/1.41);
   float kitchen=bell((world.x-17.284)/3.64)*bell((world.z+14.262)/3.54);
   float oven=bell((world.x-9.386)/3.36)*bell((world.z+13.423)/2.862);
   float cakes=bell((world.x-20.125)/1.914)*bell((world.z+4.514)/4.79);
   float fish=bell((world.x-19.846)/1.58)*bell((world.z-8.211)/3.02);
   float caseLight=.47*fish+.415*cakes+.239*oven;
   float nearFloor=bell(h/.088);
   vec3 warmWhite=vec3(1.,.904,.767);
   vec3 tubeWhite=vec3(.807,.941,1.);
   vec3 bulb=mix(warmWhite,tubeWhite,clamp(.291+.76*kitchen+.38*cakes+.21*fish,0.,1.));
   vec3 upDir=normalize(vec3(.654*sin(2.92*world.x),max(.28,3.02-h),-.68*sin(2.586*world.z)));
   vec2 hit=world.xz+(3.016-h)*r.xz/max(.062,r.y);
   vec2 nearest=vec2(lane(hit.x-22.833,2.242),lane(hit.y,2.43));
   float spot=bell(length(nearest)/(.101+.432*rough))*smoothstep(.029,.547,r.y);
   float line=bell((hit.x-20.466)/(.08+rough*.352))*smoothstep(.081,.246,r.y);
   float wall=bell((r.y-.317)/(.022+.124*rough));
   float grazing=abs(r.z);
   float edgeMetal=bell((h-.146)/.074);
   float level=.719+.385*pot+.217*service+.33*oven+.651*kitchen;
   float lower=1.-smoothstep(-.81,.05,h);
   bounce=vec3(.523,.487,.446)+.248*spill+.192*bulb*n.y;
   incoming=bulb*level*(.68+.788*max(.0,dot(n,upDir)));
   incoming+=tubeWhite*caseLight*(.595+.493*max(.0,n.x))*bell((h-1.099)/1.172);
   incoming+=warmWhite*(.42*pot+.211)*max(.0,-n.y);
   environment=.638*min(env,vec3(1.91))+.146*bulb;
   environment+=lit*bulb*(spot*2.083+.517*line+.384*wall);
   ambient=relief*grain.r*(1.-.427*nearFloor-.22*bell(world.y/.072));
   if(lower>.5)incoming+=vec3(.432,.49,.571)*(.65+.59*max(.0,n.y));
   // 出入口を境に木の軒を抜け、奥の連続灯と冷蔵棚の光に切り替わる。
   float stockroom=smoothstep(12.71,14.129,world.x)*(1.-smoothstep(19.446,19.628,world.x))*smoothstep(11.946,12.35,-world.z);
   if(stockroom>.01){
     float inside=smoothstep(12.738,14.194,-world.z);
     float bar=bell(lane(world.z+13.383,.524)/.331);
     float groove=bell(lane(hit.y+13.383,.524)/(.026+.158*rough));
     float chiller=bell((world.z+15.887)/1.211)+bell((world.x-19.106)/.786)+bell((world.z+23.94)/1.141);
     vec3 tintLight=mix(vec3(1.,.905,.819),vec3(.609,.931,1.147),.113+.826*inside);
     vec3 windowLight=vec3(.676,.957,1.37);
     vec3 lamps=tintLight*(.692+.48*bar+.335*pot)+windowLight*min(chiller,1.)*.638;
     float curb=bell((h-.167)/.098);
     float table=bell((world.x-16.745)/1.086)*bell((world.z+12.809)/.72);
     float strip=bell((h-.84)/.207)+.82*bell((h-1.427)/.18);
     float cabinet=table*(1.-smoothstep(.246,.51,abs(h-1.153)));
     bounce=mix(bounce,tintLight*.659+.343*spill+.297*windowLight*inside,stockroom);
     vec3 product=lamps*(.808+.927*max(.0,n.y)+.241*max(.0,n.z));
     product+=vec3(1.,.936,.849)*(.373+.812*strip)*cabinet;
     product+=windowLight*inside*.46;
     incoming=mix(incoming,product,stockroom);
     float underShelf=bell((world.x-16.968)/1.348)*bell((world.z+12.773)/.928);
     float lowerPackage=1.-smoothstep(.593,.988,h);
     ambient*=1.-.23*lowerPackage*underShelf-.159*chiller*inside;
     float tileBand=bell(lane(world.x-13.178,.456)/.0024);
     if(h<.071 && world.z< -12.443)ambient*=1.-.074*tileBand;
     float rail=bell(lane(hit.x-.493,1.763)/(.147+rough*.32));
     environment+=lit*tintLight*stockroom*(2.318*groove+.82*rail)*smoothstep(.003,.663,r.y);
     ambient*=1.-stockroom*curb*.14;
     if(finish==130){
       base*=vec3(.801,.782,.703);
       incoming*=.681;
     }
     if(finish==122 || finish==123 || finish==131){
       float horizontal=length(r.xz);
       float screen=dot(normalize(r.xz+vec2(.00013)),normalize(vec2(-.654,1.)));
       float bands=bell((screen+.2)/.054)+.747*bell((screen-.679)/.024);
       float streaks=bell((r.y-.513)/.091)+.487*bell((r.y-.188)/.018);
       float foil=texture2D(detail,world.xy*vec2(4.1,1.36)).r;
       environment=env*.552+lit*lamps*(.16+.563*bands+2.752*streaks+.887*groove+.801*spot+.24*foil);
       if(finish==122){
         incoming*=.151;
         bounce*=.256;
         environment+=lit*windowLight*(3.61*bands+.372*rail)*horizontal;
         fresnel+=vec3(.012);
       }
     }
     if(finish==123) environment+=vec3(.242,.181,.059)+lit*tintLight*1.86*rail;
    if(finish==127){
       float grainDot=texture2D(detail,world.xz*2.74).r-.501;
       float thread=texture2D(orm,world.zx*.69).g-.56;
       base*=clamp(.823+2.881*grainDot+3.962*thread,.26,1.83);
       incoming*=.679;
     }
   }
   if(finish==130){
      float grainSoft=texture2D(detail,world.zy*vec2(.831,.187)).g;
      float cut=texture2D(orm,st*.49).g;
      base*=.79+.289*grainSoft+.253*cut;
   }
   if(finish==132){
      base*=.592;
      environment*=.588;
   }
   // 店ごとにケースの向きと棚の高さを合わせる。冷蔵庫の中から腰板には光を回さない。
   float alongShop=1.-smoothstep(1.867,1.968,abs(world.z-9.274));
   float seafood=alongShop*bell((world.x-20.178)/.864);
   float patisserie=(1.-smoothstep(4.328,5.271,abs(world.z+3.205)))*bell((world.x-20.071)/.788);
   float lunch=(1.-smoothstep(.923,1.016,abs(world.z-4.429)))*bell((world.x-24.763)/.777);
   float shelfZone=clamp(seafood+patisserie+lunch,0.,1.);
   float ledInside=smoothstep(.417,.536,h)*(1.-smoothstep(1.14,1.316,h))*shelfZone;
   float shelfHeight=.11+.89*bell(lane(h-.528,.229)/.12);
   vec3 iceLamp=vec3(.604,.923,1.462);
   incoming+=lit*ledInside*(iceLamp*(1.513+1.073*shelfHeight)+vec3(.615,.512,.654));
   environment+=lit*ledInside*iceLamp*(.412+1.79*wall+1.26*spot);
   if(finish==139){
     float glint=max(dot(r,normalize(vec3(.472,.838,-.276))),.0);
     environment+=iceLamp*(6.718*pow(glint,51.)+.413);
     incoming+=vec3(.872,.492,.348)*smoothstep(-.071,.542,n.y);
   }
   if(finish==133){
     vec3 valance=vec3(.926,1.013,1.06);
     float cove=bell((h-2.927)/.217);
     base*=.976+.093*cove;
     incoming=valance*(.924+1.769*cove+.138*pot);
     ambient=mix(ambient,vec3(.952),.224);
     environment*=.59;
   }
   if(finish==134){
     base*=.941;
     incoming*=vec3(1.014,1.214,1.316);
     environment+=vec3(.199,.271,.343)*(.715+.523*max(.0,n.y));
   }
   if(finish==135||finish==136){
     vec2 brushedUV=vec2(2.4*world.x+world.z,18.*h);
     float nick=texture2D(orm,brushedUV).g;
     vec3 shopSky=mix(vec3(.732,.832,.929),vec3(.582,.897,1.413),float(finish==135));
     environment=env*.377+lit*shopSky*(.269+nick*.279+.521*bell((h-1.65)/.78));
     environment+=lit*shopSky*(2.542*spot+.416*bell((r.y-.078)/.047)+.327*bell((h-1.956)/.211));
     incoming*=shopSky;
   }
   if(finish==137){base*=.413;environment*=.309;}
   float upstairs=bell((world.z-12.441)/1.081)*(1.-smoothstep(20.061,20.61,world.x));
   bounce*=1.-.716*upstairs;
   incoming*=1.-.881*upstairs;
   environment*=1.-.59*upstairs;
   float pantry=bell((world.x-18.616)/1.199)*bell((world.z-9.064)/2.481);
   incoming+=iceLamp*.583*pantry;
   if(finish==16&&alongShop>.1){
     base*=.422;
     incoming*=.87;
     environment*=.488;
     environment+=iceLamp*.723*bell((r.y-.138)/.067);
   }
   if(finish==140){
     vec2 panelUV=abs(n.x)>.62?world.zy:world.xy;
     float hair=texture2D(orm,panelUV*vec2(.95,.081)).g;
     float knotTint=texture2D(orm,panelUV*vec2(.267,.042)).g;
     base*=vec3(.877,1.042,1.254)*(.904+.389*(hair-.411)+.78*(knotTint-.427));
     incoming*=.984;
     environment*=.793;
   }
   if(finish==142){
     base*=.53;
     environment*=.382;
   }
   if(finish==143){
     float cloth=texture2D(orm,world.zy*vec2(1.79,.25)).g;
     base*=vec3(.796,.841,1.102)*(.56+.32*cloth);
     environment*=.359;
     incoming*=.628;
   }
   if(finish==144){
     incoming+=iceLamp*(.56+.64*bell((h-.71)/.283));
     environment+=iceLamp*.28;
   }
   if(finish==145)environment+=lit*(3.1*iceLamp*spot+.716*bulb+.83*iceLamp*wall);
   if(finish==146){
     incoming+=iceLamp*(.326+.548*bell((h-.248)/.237));
     base*=.731;
   }
   if(finish==87){
     float guideX=world.z< -12.13?20.305:21.211;
     float rib=bell(lane(world.x-guideX-.0375,.075)/.014);
     float walkway=bell((world.x-guideX)/.184);
     float profileRidge=smoothstep(.024,.027,h);
     base*=mix(vec3(.978,1.079,1.593),vec3(1.136,1.131,1.588),walkway*rib);
     incoming+=vec3(.242,.222,.36);
     ambient*=.834+.213*profileRidge;
   }
   if(finish==110){
     // 61 × 30.5 cm の石を半枚ずつずらす。磨かれた縁と伸縮目地も実際の割り付けに合わせる。
     vec2 p=world.xz;
     float shift=.305*mod(floor(p.y/.305),2.);
     vec2 tile=vec2((p.x-19.12-shift)/.61,p.y/.305);
     vec2 slab=floor(tile);
     vec2 axis=abs(fract(tile+.5)-.5)*vec2(.61,.305);
     vec2 footprint=max(vec2(.0003),fwidth(p));
     vec2 seam=clamp(.531-(axis-.00252)/footprint,0.,1.)*min(vec2(1.),.008/footprint);
     float join=max(seam.x,seam.y);
     float rim=bell(min(axis.x,axis.y)/.0131);
     vec2 gasket=vec2(lane(p.x-22.781,3.66),lane(p.y+.305,7.32));
     float wide=bell(gasket.x/(.00282+footprint.x*.156))+bell(gasket.y/(.00276+footprint.y*.164));
     float expansion=clamp(wide,0.,1.)*min(1.,.017/max(footprint.x,footprint.y));
     // 切り出す場所を石ごとに変えつつ、通路を歩いてすり減った跡は数枚にまたがる。
     vec2 drift=fract(slab*mat2(.327,.416,-.78,.277));
     vec2 localStone=p*vec2(1.16,.897)+drift;
     vec3 pigment=textureGrad(albedo,localStone,dFdx(p)*vec2(1.16,.897),dFdy(p)*vec2(1.16,.897)).rgb;
     float slabVein=texture2D(orm,slab*.1721+.61).g-.401;
     float pore=texture2D(orm,p*vec2(.722,1.293)).g-.413;
     float cloud=texture2D(albedo,p*.338).r-.592;
     float polish=texture2D(orm,p*vec2(.082,.215)).g;
     float wear=bell((p.x-(21.543-.871*smoothstep(11.921,12.476,-p.y)))/.961)+.79*bell((p.x-24.228)/.667);
     wear+=.818*bell((p.y+10.048)/1.553)+.641*bell((p.y-4.279)/1.364);
     float rub=smoothstep(.39,.614,polish+.057*wear+.074*rim);
     base=mix(pigment*tint,base,.321);
     float fines=texture2D(albedo,p*vec2(.293,.432)).g-.591;
     float grind=texture2D(detail,p*vec2(.37,.28)).g-.501;
     float mineralTint=clamp(.343*fines+.856*grind+.706+.401*rim+1.072*slabVein+.571*cloud+.874*pore+.084*rub-.095*wear,.395,1.22);
     base*=vec3(.971,1.091,1.172)*mineralTint;
     vec2 boundary=abs(vec2(world.x-23.,laneZ))-vec2(1.215,1.44);
     float contact=1.-.726*bell(length(max(boundary,0.))/.154);
     float pastryBase=(1.-smoothstep(5.125,5.355,abs(p.y+3.198)))*bell((p.x-20.308)/.207);
     float fishBase=(1.-smoothstep(5.218,5.445,abs(p.y-11.49)))*bell((p.x-20.56)/.198);
     float groceryBase=bell((p.x-19.609)/.173)*smoothstep(11.998,12.277,-p.y);
     float storefront=max(pastryBase,max(fishBase,groceryBase));
     float riceBoard=bell((world.x-24.172)/.158)*bell((world.z-6.84)/.35);
     vec2 leg=abs(p-vec2(24.081,5.0175))-vec2(.179,.168);
     contact*=1.-.551*storefront-.443*riceBoard-.772*bell(length(leg)/.048);
     contact*=1.-.342*bell(length(max(vec2(0.),abs(p-vec2(24.084,5.0175))-vec2(.19,.181)))/.194);
     contact*=1.-.366*bell((world.x-24.351)/.149)*bell((world.z-6.22)/1.494);
     for(int i=0;i<2;i++){
       vec3 gap=platformFeet[i]-world;
       contact*=1.-.717*bell(length(gap.xz)/.117)*bell(gap.y/.227);
     }
     float northBay=bell((p.y+14.922)/2.399)*bell((p.x-22.95)/2.744);
     float shadowRail=bell((p.x-22.485)/1.616)*bell((p.y+16.587)/1.627);
     float southEnd=smoothstep(10.613,14.824,p.y);
     float crossing=bell((p.y+5.184)/2.18)*bell((p.x-24.134)/1.371);
     float ovenFront=bell((p.y+9.626)/2.09)*bell((p.x-22.909)/1.815);
     float blueCase=bell((p.x-20.823)/1.143)*bell((p.y+3.241)/4.667);
     float sushiFront=bell((p.x-20.739)/1.167)*bell((p.y-9.129)/2.377);
     float orange=bell((p.x-23.41)/1.108)*bell((p.y-4.748)/1.23);
     ambient=grain.r*mix(relief,vec3(.956),.172)*contact*(1.-.516*join)*(1.-.821*expansion);
     ambient*=1.-.229*northBay-.315*shadowRail-.166*bell((p.y-9.313)/1.782);
     ambient*=mix(vec3(1.),vec3(1.093,1.031,.921),southEnd);
     incoming*=.921;
     incoming+=bulb*(.151*pot+.211*caseLight+.121*service);
     incoming+=vec3(1.162,1.1,1.169)*(2.919*crossing+.446*ovenFront+.553*orange);
     incoming+=vec3(.047,.42,.96)*blueCase+vec3(1.314,.925,.989)*sushiFront;
     float confectionGlow=bell((p.x-21.484)/1.378)*bell((p.y+2.24)/3.427);
     float seaShadow=bell((p.x-22.42)/1.561)*bell((p.y-8.17)/1.726);
     float reflectingCase=bell((p.x-20.922)/.884)*bell((p.y-9.179)/2.07);
     incoming+=iceLamp*reflectingCase*1.367;
     incoming+=vec3(.056,.23,.673)*confectionGlow;
     incoming+=vec3(.844,.776,.618)*bell((p.x-24.21)/.47)*bell((p.y-5.001)/1.873);
     ambient*=mix(vec3(1.),vec3(.865,.945,1.044),seaShadow);
     float beneath=bell((p.x-21.974)/1.877)*bell((p.y+4.78)/2.129);
     ambient*=1.-.167*beneath;
     incoming+=.679*iceLamp*bell((p.x-23.641)/.478)*bell((p.y-6.351)/1.084);
     ambient*=1.-.161*bell((p.x-22.338)/.679)*bell((p.y-5.164)/1.24);
     incoming+=bulb*.613*bell((p.x-23.186)/.685)*bell((p.y-7.218)/.915);
     incoming+=bulb*.214*bell((p.x-22.293)/1.412)*bell((p.y-14.871)/1.476);
     vec2 uv=gl_FragCoord.xy/max(aisleSize,vec2(1.));
     uv.y=1.-uv.y;
     vec3 reflected=textureLod(aisleMirror,uv+a.xy*.024,1.64+3.11*rough-.379*rub).rgb;
     environment+=lit*min(reflected,vec3(1.89))*(.347+.392*rub);
     environment+=lit*bulb*(spot*.891+.42*line);
     fresnel+=vec3(.021+.013*grazing+.052*confectionGlow+.077*reflectingCase);
     // 低いケース下の灯りが石に落ちる。足元の接地影は床と同じ係数で受ける。
     float sweetsBase=bell((p.x-20.842)/.518)*bell((p.y+3.314)/4.3);
     float chillWash=bell((p.x-20.97)/.62)*bell((p.y-9.175)/1.9);
     environment+=lit*(vec3(.59,1.234,2.813)*sweetsBase+vec3(2.231,1.741,1.87)*chillWash);
   }
   if(finish==111 || finish==1 || finish==2){
     float brushing=texture2D(detail,world.xy*vec2(.84,4.27)+world.zy*.55).g;
     float band=bell((r.y-.59)/.057)+.72*bell((r.y+.03)/.091);
     float foot=bell((h-.047)/.029);
     environment*=.488+.321*brushing+.086*well;
     environment+=lit*bulb*(.504*band+1.771*spot+.091*edgeMetal-.138*foot);
     environment+=vec3(.112,.093,.074)*smoothstep(-.084,.244,-r.y);
     if(finish==111){
       float shadow=bell((abs(world.z)-1.5)/.118);
       environment*=.716;
       incoming*=1.-.35*well-.129*shadow;
     }
   }
   if(finish==112){
     float bay=bell((world.x-27.)/2.612);
     float flit=bell((h-2.977)/.041);
     float recess=bell((abs(world.x-23.)-1.225)/.217)*bell(laneZ/1.561);
     float polish=texture2D(detail,world.xz*.464).g;
     float slat=abs(lane(world.z+1.215,.135));
     float delta=max(.0001,fwidth(world.z));
     float shadow=clamp(.591-(slat-.0031)/delta,0.,1.)*min(1.,.0079/delta);
     float rake=bell(slat/.013);
     base*=.937+.15*polish-.696*shadow-.223*rake;
     ambient*=1.-.269*shadow;
     environment*=1.-.675*shadow;
     incoming=mix(bulb,tubeWhite,.456)*(.631+.449*pot+.234*service);
     ambient*=1.-.319*recess-.117*flit;
     environment+=lit*bulb*(.469*pot+.843*line+.276*bay);
     environment+=lit*(vec3(.147,.238,.267)*cakes+vec3(.171,.106,.066)*fish);
     float sheenSlot=bell((world.x-21.51)/1.231);
     incoming+=tubeWhite*(.413*sheenSlot*bell((world.z+4.39)/4.575)+.177*fish);
   }
   if(finish==113){
     float grout=bell(lane(h-.115,.601)/.004);
     float dust=texture2D(orm,st*.147).g;
     base*=.931+.132*dust-.114*grout;
     incoming*=1.11;
     environment*=.476;
   }
   if(finish==114){incoming*=.416;environment*=.32; bounce*=.713;}
   if(finish==115){
     incoming=tubeWhite*(.765+.55*pot);
     base*=vec3(.88,.944,1.23);
   }
   if(finish==116){
     base*=.467;
     incoming*=.24;
     environment=.104*env;
   }
   if(finish==117 || finish==118) {
     base=texture2D(live,vec2(st.x,1.-st.y)).rgb;
     if(finish==117){
       vec2 cells=st*vec2(254.,68.);
       float sceneScale=1.-smoothstep(.38,.91,length(fwidth(cells)));
       float led=1.-smoothstep(.287,.456,length(fract(cells)-.5));
       base*=mix(1.,.389+led*1.27,sceneScale*step(.36,st.y));
     }
     bounce=vec3(.33);
     incoming=vec3(.622);
     ambient=vec3(.988);
     environment*=.14;
   }
   if(finish==5){
     incoming*=.683+.096*service;
     ambient=mix(ambient,vec3(.941),.392);
     environment*=.267;
   }
 }
`

export const eastGlass = /* glsl */ `
 if(zone==7){
   float h=world.y-6.;
   vec2 hit=world.xz+(3.017-h)*r.xz/max(.068,r.y);
   float pot=bell(length(vec2(lane(hit.x-22.833,2.242),lane(hit.y,2.43)))/(.12+.388*rough))*smoothstep(.163,.619,r.y);
   float band=bell((r.y-.226)/.084);
   float reflection=bell((hit.x-20.418)/(.076+rough*.29))*.671;
   float wall=bell(lane(world.x+r.x,2.309)/.067);
   vec3 tube=vec3(.924,.966,1.);
   vec3 reflected=.47*min(env,vec3(1.62))+tube*lit*(pot*1.584+reflection+.224*band+.127*wall);
   trans=opacity+.31*glancing;
   color=reflected+vec3(.056,.073,.071);
   if(finish==124 || finish==125 || finish==126){
     // 単板と包みのフィルムで、映る直管の輪郭と幅を変える。
     vec2 q=world.xz+(2.49-h)*r.xz/max(.054,r.y);
     float rail=bell(lane(q.y+13.383,.524)/(.034+rough*.157));
     float bars=rail*smoothstep(.024,.26,r.y);
     float wash=bell((r.y-.32)/.119);
     float pane=bell((r.y-.065)/.016)+.832*bell((r.y-.422)/.039);
     float wrinkle=abs(texture2D(detail,st*.48).r-.487);
     float crease=texture2D(orm,st*.84).g;
     if(finish==124){
       vec3 stripe=lit*tube*(2.08*bars+.662*wash+2.679*pane+.92*pot);
       color=.261*reflected+stripe+.54*tube*(1.+.46*wrinkle);
       trans=clamp(.054+.398*glancing+.452*wrinkle+.064*bars+.108*pane+.184*(crease-.26),.048,.622);
     }else{
       color=.552*reflected+tube*lit*(.29+.782*wash+.479*bars+.613*pane+.445*pot);
       trans=(finish==126?.13:.103)+.262*glancing+.049*bars+.076*wrinkle;
     }
   }
   if(finish==125||finish==138){
     float span=finish==138?.31:.819;
     float rows=bell(lane(h-.489,.228)/.049);
     float market=bell((world.z-9.272)/1.971);
     float beam=bell((r.y+.06)/.034)+.671*bell((r.y-.168)/.039);
     float junction=bell(lane(world.z+r.z*.337,.622)/.052);
     float stripLight=bell((h-1.126)/.041)*(.544+.53*bell(lane(world.z-.073,.056)/.015));
     vec3 chilled=mix(vec3(.516,.914,1.352),vec3(.788,.862,1.522),market);
     color=.412*reflected+lit*chilled*(.728+.374*rows+1.561*beam+.183*junction+2.872*stripLight+.409*pot);
     trans=clamp(.072+.138*span+.273*glancing+.072*stripLight,.127,.553);
     if(finish==138){color*=.543;trans=.169+.348*glancing;}
   }
   if(finish==141){
     float back=1.-smoothstep(1.447,1.532,h);
     float shade=bell((h-1.396)/.023);
     color=mix(reflected*.43,vec3(.524,.693,.728),back)*(.852-.201*shade);
     color+=.163*reflected;
     trans=.278+.681*back;
   }
   if(finish==119){
     float mask=1.-smoothstep(.576,2.36,h);
     float lift=texture2D(orm,grainUV*.311).g;
     float stain=texture2D(detail,grainUV*.789).r;
     vec3 diffuse=vec3(.277,.432,.491);
     if(nearGlass>.0 && mask>.001){
       vec2 uv=gl_FragCoord.xy/max(vec2(1.),viewport);
       float radius=log2(max(1.,viewport.y*.079/(4.*max(.76,depth))));
       vec4 behind=textureLod(background,uv,radius*mask+.169);
       vec3 shade=behind.rgb/max(.005,behind.a);
       vec3 scatter=.192+.84*sqrt(max(vec3(.0),shade));
       diffuse=mix(diffuse,scatter*vec3(.849,1.103,1.23),nearGlass*smoothstep(.021,.269,behind.a));
     }
     float sides=pow(1.-view,3.);
     float opacityAt=mix(.103,.874,mask)+.173*sides;
     color=mix(vec3(.046,.067,.076),diffuse,mask)*(.752+.135*lift+.059*stain);
     color+=reflected*(.141+.323*sides+.223*(1.-mask));
     trans=opacityAt;
   }
   if(finish==120){
     color+=tube*lit*(.71*pot+.18*band+.137*reflection);
     trans=.054+.116*glancing+.038*pot;
   }
   if(finish==121){
     color=.39*reflected+vec3(.042,.067,.105);
     trans=.35+.39*glancing;
   }
 }
`
