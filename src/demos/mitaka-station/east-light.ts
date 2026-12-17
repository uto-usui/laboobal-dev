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
   float level=.754+.416*pot+.27*service+.38*oven+.751*kitchen;
   float lower=1.-smoothstep(-.81,.05,h);
   bounce=vec3(.523,.487,.446)+.248*spill+.192*bulb*n.y;
   incoming=bulb*level*(.68+.788*max(.0,dot(n,upDir)));
   incoming+=tubeWhite*caseLight*(.595+.493*max(.0,n.x))*bell((h-1.099)/1.172);
   incoming+=warmWhite*(.42*pot+.211)*max(.0,-n.y);
   environment=.638*min(env,vec3(1.91))+.146*bulb;
   environment+=lit*bulb*(spot*2.083+.517*line+.384*wall);
   ambient=relief*grain.r*(1.-.427*nearFloor-.22*bell(world.y/.072));
   if(lower>.5)incoming+=vec3(.432,.49,.571)*(.65+.59*max(.0,n.y));
   if(finish==110){
     vec2 p=world.xz;
     float salt=texture2D(orm,p*.861).g;
     float deposit=texture2D(orm,p*.136).g;
     float pale=texture2D(albedo,p*.55).r;
     float reliefDust=texture2D(detail,p*.066).r;
     float shift=.305*mod(floor(p.y/.305),2.);
     vec2 tile=vec2((world.x-19.12-shift)/.61,world.z/.305);
     vec2 axis=abs(fract(tile+.5)-.5)*vec2(.61,.305);
     float rim=bell(min(axis.x,axis.y)/.018);
     vec2 footprint=max(.00023*vec2(1.),fwidth(p));
     vec2 seam=clamp(.571-(axis-.00174)/footprint,0.,1.)*min(vec2(1.),.0067/footprint);
     float join=max(seam.x,seam.y);
     float expansion=bell(lane(world.z-.305,3.66)/.0057)+bell(lane(world.x-22.786,3.66)/.0046);
     vec2 slab=floor(tile);
     float grade=texture2D(orm,slab*.077).g-.431;
     float dull=texture2D(detail,p*.229).g;
     float streak=texture2D(orm,p*vec2(.387,.124)).g;
     float groundWear=bell((world.x-21.473)/.683)+.56*bell((world.x-24.894)/.463);
     float mileage=bell((world.z-4.136)/1.276)+.818*bell((world.z+10.131)/1.479);
     float fade=groundWear+mileage;
     float scuffs=clamp(.863+.287*grade+.42*(deposit-.444)+.732*(dull-.47)+.299*(salt-.477)+.235*(pale-.608),.397,1.327);
     float rub=smoothstep(.381,.698,streak+.049*reliefDust+.073*fade);
     float clayTint=texture2D(albedo,p*vec2(.17,.28)).r;
     vec2 fractures=p*vec2(2.372,1.168);
     float marble=texture2D(orm,fractures*.042).g;
     float chip=texture2D(orm,fractures*.391).g;
     float depthTint=.071*rim+.343*grade+.468*(marble-.471)+.147*(chip-.431);
     base*=scuffs*(.569+depthTint+.192*rim+.176*rub-.069*fade+.043*pot+.365*(clayTint-.434));
     base*=vec3(1.,1.02,1.045);
     ambient=mix(relief,vec3(.971),.743)*grain.r;
     ambient*=1.-.62*join-.59*clamp(expansion,0.,1.);
     vec2 boundary=abs(vec2(world.x-23.,laneZ))-vec2(1.215,1.44);
     ambient*=1.-.701*bell(length(max(boundary,0.))/.172);
     float counter=bell((world.x-20.504)/.231);
     ambient*=1.-.516*counter*smoothstep(2.67,3.489,abs(world.z-4.1));
     for(int i=0;i<2;i++){
       vec3 gap=platformFeet[i]-world;
       ambient*=1.-.711*bell(length(gap.xz)/.132)*bell(gap.y/.221);
     }
     incoming*=.922;
     incoming+=bulb*(.427*pot+.566*caseLight+.16*service);
     vec2 uv=gl_FragCoord.xy/max(aisleSize,vec2(1.));
     uv.y=1.-uv.y;
     vec3 reflected=textureLod(aisleMirror,uv+(a.xy-.041)*.016,2.44+3.24*rough).rgb;
     environment+=lit*min(reflected,vec3(1.656))*(.436+.434*rub);
     environment+=lit*bulb*(spot*1.78+.512*line);
     fresnel+=vec3(.025+.031*grazing);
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
     float shadow=clamp(.551-(slat-.0022)/delta,0.,1.)*min(1.,.0065/delta);
     float rake=bell(slat/.013);
     base*=.983+.124*polish-.56*shadow-.146*rake;
     environment*=1.-.675*shadow;
     incoming=mix(bulb,tubeWhite,.433)*(.694+.511*pot+.217*service);
     ambient*=1.-.319*recess-.117*flit;
     environment+=lit*bulb*(.469*pot+.843*line+.276*bay);
     environment+=lit*(vec3(.147,.238,.267)*cakes+vec3(.171,.106,.066)*fish);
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
     ambient=mix(ambient,vec3(.943),.422);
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
