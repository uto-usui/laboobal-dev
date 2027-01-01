import type { PlatformLight } from './render'
import { eastLight, eastGlass } from './east-light'
import { platformLight, platformGlass } from './platform-light'
import { stairLight } from './stair-light'
import { gateGlass, gateLight } from './gate-light'
import gates from './assets/gates.glb.gzip?url'
import platform from './assets/platform.glb.gzip?url'
import east from './assets/east.glb.gzip?url'
import { counterLight, curvedGlass } from './deli-light'
import * as T from 'three'
import deli from './assets/deli.glb.gzip?url'
import cafe from './assets/cafe.glb.gzip?url'
import choux from './assets/choux.glb.gzip?url'
import market from './assets/market.glb.gzip?url'
import stairs from './assets/stairs.glb.gzip?url'
import type { SectionLoader } from './people/decoder'
import { surfaceGLSL } from './surface'
import { stationVertex } from './atrium-model'

const areas = {
  stairs: { url: stairs, zone: 0 },
  gates: { url: gates, zone: 5 },
  platform: { url: platform, zone: 6 },
  east: { url: east, zone: 7 },
  market: { url: market, zone: 1 },
  choux: { url: choux, zone: 2 },
  cafe: { url: cafe, zone: 3 },
  deli: { url: deli, zone: 4 },
}

// 乗り口から見ると、金属の曲面に天井の列と青い内照板が細く映り込む。
const fragmentShader = /* glsl */ `
  centroid varying vec3 world,face,relief;
  centroid varying vec4 fibre;
  centroid varying vec2 st;
  uniform vec2 repeatDetail;
  uniform sampler2D albedo,detail,orm;
  uniform samplerCube room;
  uniform sampler2D cafeMirror,platformBoard,live,deckShade;
  uniform vec3 platformFeet[2];
  uniform mat4 cafeProjection;
  uniform bool cafeVisible;
  uniform vec3 tint,emission;
  uniform float strength,opacity,metalness,lit;
  uniform int finish,zone;
  uniform vec2 aisleSize,viewport;
  uniform float nearGlass;
  uniform sampler2D aisleMirror,background;
  ${surfaceGLSL}
  float bell(float x){return exp2(-x*x);}
  float lane(float x,float pitch){return abs(mod(x+.5*pitch,pitch)-.5*pitch);}
  void main(){
    vec3 n=normalize(face);
    vec3 tangent=normalize(fibre.xyz-n*dot(fibre.xyz,n));
    vec2 grainUV=st*repeatDetail;
    vec3 a=texture2D(detail,grainUV).rgb*2.-1.;
    n=normalize(n*a.z+strength*(tangent*a.x+cross(n,tangent)*fibre.w*a.y));
    vec3 v=normalize(cameraPosition-world);
    float view=clamp(dot(n,v),0.,1.);
    vec3 r=reflect(-v,n);
    vec3 base=texture2D(albedo,st).rgb*tint;
    vec3 grain=texture2D(orm,grainUV).rgb;
    float rough=clamp(grain.g,.116,.94);
    float metal=grain.b*metalness;
    float glancing=pow(1.-view,5.);

    float depth=length(world-cameraPosition);
    float day=bell((world.y-7.04)/2.62);
    vec3 warm=vec3(1.,.812,.631),cool=vec3(.794,.911,1.);
    vec3 spill=irradiance(world,n);
    float across=lane(world.z,19.);
    float edge=bell((across-1.845)/.81);
    vec3 overhead=normalize(vec3(1.32,max(1.,10.36-world.y),2.5-mod(world.z,5.)));
    vec3 bounce=vec3(.497,.496,.49)+.30*spill+.204*cool*n.y;
    bounce+=warm*.19*day+.18*max(0.,-n.x);
    vec3 env=textureLod(room,r,1.+rough*4.1).rgb;
    float strip=bell(lane(world.z+max(.3,10.21-world.y)*r.z/max(.06,r.y)-2.5,5.)/(.107+.67*rough));
    float light=bell(lane(world.z-2.5,5.)/1.38);
    vec3 incoming=(.17+.32*light)*cool+.42*warm*max(0.,dot(n,overhead));
    incoming+=.37*cool*edge*bell((world.y-5.32)/1.65);
    float wallLight=bell((abs(world.x+13.66)-1.87)/.98)*edge*bell((world.y-5.95)/1.43);
    incoming+=cool*wallLight*1.62;
    incoming+=vec3(.92,.863,.815)*bell((world.x-15.24)/1.2)*bell((world.z-19.)/2.)*.83;
    float toe=1.-.43*bell((world.y-6.)/.082)-.48*bell(world.y/.095);
    if(finish==6 && across<2.01)toe=1.;
    vec3 ambient=relief*grain.r*toe;
    if(finish==6)ambient=mix(ambient,vec3(.80),.51);
    vec3 environment=.75*min(env,vec3(2.1))+.13*cool;
    environment+=cool*lit*(1.72*strip+.36)*smoothstep(.035,.86,r.y);
    environment+=vec3(.122,.105,.084)*smoothstep(.01,.74,-r.y);
    vec3 f0=mix(vec3(.038),base,metal);
    vec3 fresnel=mix(f0,vec3(.89-.4*rough),glancing);
    vec3 sheen=specular(n,v,overhead,max(.32,rough),f0);
    if(finish==1||finish==2){
      // 曲げた笠木と縦磨きの板で、拭き跡の広がる方向を分ける。
      float brush=finish==1?.96:.52;
      float y=r.y+.018*(grain.g-.5)+.021*sin(world.x*.91+world.z*.87);
      float rim=bell((y-.381)/(.025+rough*.142))+bell((y-.55)/(.017+rough*.09));
      float line=bell((y+.194)/(.034+rough*.098));
      environment+=lit*(rim*cool*.86+line*warm*.59);
      environment*=.93+.133*brush*sin(y*8.+world.z*.75+world.x*.46);
      environment+=.12*warm*bell((world.y-6.78)/.234);
      float foot=bell((world.y-6.16)/.138);
      ambient*=.99-.33*foot;
      vec2 blot=vec2(world.z*2.42+world.x*1.71,world.y*1.18);
      float worn=texture2D(detail,blot*.35).r-.5;
      float side=bell(lane(world.x,2.)/.028);
      environment*=.9+.43*worn-.12*side;
      environment+=.23*vec3(.71,.858,.948)*bell((world.y-7.032)/.104);
      float printGlow=bell((world.y-6.592)/.342)*bell((world.x+20.)/.08);
      environment+=printGlow*mix(vec3(.05,.082,.135),vec3(.155,.081,.036),.5+.5*cos(world.z*1.87));
      if(finish==2)environment+=.92*cool*bell((y-.115)/.033)+.78*warm*bell((y+.49)/.065);
    }
    if(finish==3||finish==4){
      float grit=texture2D(detail,grainUV).r-.5;
      float coarse=texture2D(albedo,st*.13).r-.671;
      float pitting=texture2D(detail,st*.21).g-.5;
      base*=clamp(1.+grit*.63+coarse*.97+.63*pitting,.42,1.68);
      float center=bell(across/.75);
      float stain=bell((world.z-19.31)/.343)*bell((world.x+11.47)/.478);
      base*=1.-stain*.13-.083*center;
      if(finish==4)incoming+=.38*cool*(.54+.46*edge);
    }
    if(finish==5){
      ambient=mix(ambient,vec3(.94),.34);
      incoming+=.29*warm;environment*=.39;
    }
    if(finish==6){
      float gap=bell((across-1.86)/.197);
      float lime=texture2D(detail,st*.123).g-.5;
      float chips=texture2D(detail,st*.048).g-.5;
      base*=.791+lime*.31+.37*chips;
      incoming+=cool*(.44*gap+.06)+.23*wallLight;
      incoming+=.54*vec3(.734,.892,1.)*bell((world.y-4.55)/1.59);
      environment*=.36;
    }
    if(finish==7){
      float hot=bell((world.y-7.99)/.67);
      incoming+=warm*(.53+.33*hot);
    }
    // 北の窓と店の奥では、広告灯やガラスの奥の棚が主な光源になる。
    if(zone==1){
      float h=world.y-6.;
      if(world.z<0.){
        float led=bell((world.x+1.34)/1.13)*bell((h-1.49)/.71);
        float ad=bell((h-3.18)/.81);
        float edgeLamp=bell(lane(world.x+5.53,2.769)/.68);
        incoming += cool*(.185+.56*led)+ad*mix(vec3(1.,.32,.22),warm,edgeLamp)*.61;
        incoming+=.17*warm*max(0.,n.z);
        ambient*=1.-.25*bell((h-.09)/.112);
        environment+=.22*cool*edgeLamp+.35*warm*ad;
        // 広告の低い赤・緑の光が白い天井に返る。
        float top=bell((h-4.41)/.17);
        vec3 tintLight=mix(vec3(.32,.71,.52),vec3(1.,.176,.283),smoothstep(-7.24,-5.71,world.x));
        incoming+=tintLight*top*(.39+.61*edgeLamp);
        if(finish==5){
          environment*=.16;
          if(h>3.){incoming*=.56; base=pow(base,vec3(1.12));}
        }
        if(finish==22){
          float show=bell((world.z+23.54)/1.72);
          float x=world.x+1.19*r.x;
          vec3 neon=mix(vec3(.17,.98,.55),vec3(1.,.172,.349),smoothstep(-7.65,-6.1,x));
          incoming+=lit*neon*show*(.46+1.16*bell(lane(x+5.52,2.76)/.942));
          environment+=lit*neon*show*(.46+.22*sin(world.z*49.1));
        }
        if(finish==17){
          base*=vec3(.56,.785,1.);
          incoming=.21*incoming;
          environment*=.31;
        }
        if(finish==18){
          base=pow(base,vec3(1.29));
          environment*=.13;
          incoming=.44*incoming;
          ambient=mix(ambient,vec3(1.),.55);
        }
        if(finish==19){
          float joint=lane(world.x+4.48,.461);
          float latch=bell((joint-.162)/.079);
          ambient*=.96-.153*latch;
          bounce*=vec3(.87,.93,.999);
        }
        if(finish==20){
          environment*=.182;
          ambient*=vec3(.47,.62,.74)*(.69+.26*led);
        }
        if(finish==15){
          incoming*=.21; environment*=.12; bounce*=.42;
          float p=world.x+world.y*.21;
          ambient*=.68+.17*sin(1.7*p)+.068*sin(14.*p);
        }
      }else{
        float bright=bell((h-.823)/.32)*bell((world.z-7.16)/.73);
        float display=bell((world.z-5.35)/.61);
        float board=bell((h-2.92)/.49);
        float cone=bell(lane(world.x-11.24,.373)/.17)*bell((world.z-6.18)/.62);
        vec3 lamp=normalize(vec3(.32+.61*sin(world.x*6.1),max(.47,2.47-h),5.74-world.z));
        float incidence=.34+.74*max(0.,dot(n,lamp));
        incoming+=vec3(1.,.846,.684)*incidence*(.86+cone*.61+bright*1.67+board*.51);
        incoming+=cool*(.14+.28*display+.135*max(-n.z,0.));
        ambient*=1.-.175*bell((h-.093)/.146);
        environment+=.46*warm*bell((r.y-.24)/.039)+.74*cool*bell((r.y+.25)/.067);
        environment+=vec3(.11,.16,.17)*bell((r.y-.54)/.13);
        float shelf=bell((h-.858)/.44)*bell((world.z-7.41)/.74);
        if(finish==5){incoming*=.55;environment*=.25; base=pow(base,vec3(1.14));}
        float bed=bell((h-.812)/.064)*bell((world.z-5.32)/.44);
        float row=bell(lane(world.x-16.216,.245)/.113);
        float cut=world.x<14.3?1.:row;
        ambient*=1.-bed*cut*.32;
        if(finish==14){
          float cloth=bell((h-.786)/.11);
          float hem=.12*sin(world.x*63.+1.5*sin(world.y*21.))+.05*cos(world.x*139.-world.y*26.);
          ambient*=.86+hem*(1.-cloth);
        }
        if(finish==23){
          vec2 p=world.xz;
          vec2 caster=abs(abs(p-vec2(13.50,5.205))-vec2(.41,.173));
          caster.x=abs(caster.x-.357);
          float foot=length(caster);
          vec2 counter=max(abs(p-vec2(16.34,5.405))-vec2(.75,.225),0.);
          float leg=length(vec2(abs(p.x-13.5)-.844,p.y-5.355));
          float shade=bell((p.x-13.5)/.91)*bell((p.y-5.205)/.44);
          float pillar=bell(length(max(abs(p-vec2(14.715,5.50))-vec2(.111,.123),0.))/.087);
          ambient=relief*grain.r*(1.-.53*bell(foot/.065))*(1.-.28*shade);
          ambient*=1.-.61*bell(length(counter)/.126);
          ambient*=1.-.71*bell(leg/.143);
          ambient*=1.-.45*pillar;
          ambient*=1.-.32*bell((p.y-(p.x<14.53?6.77:7.16))/.168);
          float sparkle=bell(lane(p.x+r.x*1.7,.817)/.102);
          environment+=vec3(1.1,.897,.66)*sparkle*lit;
          bounce*=.83;
          incoming*=.66;
        }
        if(finish==21){
          incoming*=.44;
          base=pow(base,vec3(1.24));
          environment*=.32;
        }
        // 仕切りの谷と棚の真下へ落ちる影。端の透明な小口は影を弱める。
        float trays=bell(lane(world.x-16.111,.294)/.143);
        float deep=bell((world.z-7.454)/.22);
        float shadow=bell(lane(h-.511,.298)/.041);
        ambient*=1.-.31*deep*trays*shadow;
        if(finish==16){
          ambient*=.76+.19*cos(world.x*1.9+world.y*.933);
          environment*=.36;
        }
        if(finish==12||finish==13){
          vec3 spice=mix(vec3(.87,.632,.438),vec3(.98,.87,.66),shelf);
          incoming*=spice;
          ambient*=.82;
        }
      }
    }
    if(zone==2){
      float h=world.y-6.;
      float u=world.z+10.25;
      float setback=world.x-23.15;
      float center=bell(setback/.92);
      float kitchen=bell((setback-1.79)/.723);
      float counter=bell((h-1.13)/.584);
      float dome=bell(lane(u-.26,.52)/.216);
      vec3 sky=vec3(.643,.804,1.);
      vec3 tray=vec3(1.,.726,.479);
      vec3 led=vec3(1.,.173,.252);
      vec3 key=normalize(vec3(.435-setback,max(.112,2.44-h),.264-.45*mod(u,1.05)));
      float falloff=(.39+.46*dome)*kitchen+.98*counter*center;
      incoming+=lit*mix(sky,vec3(1.,.858,.65),center)*(.18+.88*max(0.,dot(n,key)))*(.93+falloff);
      incoming+=led*.23*center*bell((h-2.08)/.492);
      incoming+=.23*cool*max(-n.x,0.)+.52*sky*kitchen;
      incoming+=.209*tray*bell((h-.67)/.34)*center;
      float fringe=bell((h-.746)/.076);
      float dotLight=bell((r.y-.27)/.045);
      float column=bell(lane(r.z+world.z*.31,.96)/.045);
      environment+=lit*(.67*sky*dotLight+vec3(.683,.719,.84)*column);
      environment+=lit*vec3(.217,.111,.031)*bell((h-.508)/.425);
      if(finish==1||finish==2){
        environment+=lit*(.39*led*bell((r.y-.118)/.103)+.74*sky*bell((r.y-.54)/.053));
        environment*=.788+.137*cos(r.z*31.7+.021*world.y);
      }
      if(finish==24||finish==25){
        float icing=finish==25?(1.-smoothstep(.18,.32,rough)):0.;
        float glaze=pow(max(dot(reflect(-key,n),v),0.),11.)*(.15+.92*icing);
        vec3 hot=normalize(vec3(-.688,.923,.357));
        float direct=.27+.72*max(dot(n,hot),0.);
        float layer=smoothstep(1.04,1.28,h);
        incoming=tray*(.89+1.21*direct)+.61*cool*max(n.y,0.);
        float toasted=texture2D(orm,grainUV).r;
        float fleck=texture2D(detail,grainUV*1.34).r-.5;
        float depthFactor=bell((world.x-23.59)/.154);
        ambient*=mix(.61,1.04,layer)*(.55+.55*direct)*(.97-.18*depthFactor);
        base*=.88+.46*fleck+.186*toasted;
        base=pow(base,vec3(.94,1.056,1.12));
        base*=vec3(.93,.831,.817);
        environment=vec3(.21)+lit*vec3(1.,.84,.71)*glaze*7.18;
        sheen*=.52;
      }
      if(finish==26){
        incoming*=.63;
        environment*=.24;
        incoming+=.72*tray;
        incoming+=vec3(1.,.96,.49)*3.39*fringe;
        ambient=mix(ambient,vec3(.91),.29);
        base=pow(base,vec3(.86,1.14,1.35));
      }
      if(finish==27 || finish==5){
        incoming*=finish==27?.304:.532;
        base=pow(base,vec3(1.314));
        environment*=.18;
        ambient=mix(ambient,vec3(.963),.36);
      }
      if(finish==29){
        environment*=.29;
        incoming=sky*(.52+.48*max(0.,n.y));
        base*=vec3(.57,.843,1.14);
      }
      if(finish==31||finish==23){
        vec2 foot=vec2(abs(u)-1.425,setback+.49);
        float small=bell(length(foot)/.225)+bell(length(vec2(u-2.423,setback-.149))/.22);
        float wall=bell((setback-max(0.,abs(u)-2.111))/.143)*(1.-smoothstep(2.27,2.92,abs(u)));
        ambient=relief*grain.r*(1.-.81*min(1.,small))*(1.-.42*wall);
        float fleck=texture2D(detail,st*.22).g-.499;
        float fade=texture2D(orm,st*.053).g-.51;
        base*=1.+.37*fleck+.42*fade;
        float pool=(1.-smoothstep(1.13,2.84,abs(u)))*smoothstep(-1.63,-.32,setback);
        vec2 trimUv=world.xz*vec2(.31,.58);
        float tileGrain=texture2D(orm,trimUv).g-.5;
        float reflectCounter=pool*(.77+.43*tileGrain+.163*cos(3.78*u));
        base*=mix(vec3(.86,.863,1.05),vec3(1.),pool)*(.94+tileGrain*.62);
        incoming=.41*cool+warm*.149+lit*reflectCounter*vec3(1.,.973,.153)*.86;
        environment+=lit*(.83+.53*sin(u*2.14))*vec3(1.71,1.062,.173)*reflectCounter;
        environment+=.71*cool*bell(lane(u+r.z,1.181)/.153);
      }
      if(finish==32){
        ambient*=.78+.21*n.y;
        environment*=.237;
      }
      if(finish==30){
        incoming+=lit*vec3(.82,.778,.691);
        environment*=.25;
      }
    }
    if(zone==3){
      float h=world.y-6.;
      float u=-world.x;
      float d=world.z-24.8;
      float entry=1.-smoothstep(1.61,1.99,u);
      float interior=smoothstep(.043,.414,d);
      float canopy=bell((d+.67)/.56);
      float cove=bell((h-4.117)/.195);
      float windowLight=bell((d-.46)/.871);
      float rail=bell(lane(u-3.55,1.849)/.715);
      float stripLight=bell(lane(d-.732,1.043)/.494);
      float pendant=bell(lane(u-2.823,1.627)/.647)*bell((d-3.)/1.866);
      float farGlow=bell((d-6.02)/.756);
      float gate=bell((h-2.58)/.58);
      float front=bell((h-1.52)/.813)*bell((u-2.01)/.577);
      vec3 cafeLamp=vec3(1.,.638,.328);
      vec3 honey=vec3(1.,.805,.548);
      vec3 welcome=vec3(1.,.94,.78);
      vec3 cold=vec3(.573,.719,.938);
      vec3 key=normalize(vec3(.82-lane(u-2.881,1.6),max(.68,3.39-h),-d+.381));
      float cosLamp=max(dot(n,key),0.);
      float reflectedSky=max(0.,-n.z);
      bounce*=mix(vec3(.837,.84,.855),vec3(.53,.452,.324),interior);
      incoming=welcome*(.277+.51*cosLamp)*(.48+canopy*.64+windowLight*.43);
      incoming+=honey*(.28+.73*interior)*entry;
      incoming+=cold*(.139*reflectedSky+.29*front+.314*windowLight);
      incoming+=cafeLamp*interior*(.28+rail*stripLight*.738+pendant*.541+farGlow*gate*.69);
      incoming+=honey*.976*bell((h-3.206)/.446)*bell((d+.46)/.542);
      float railGlow=bell((h-.98)/.221)*bell((d-4.31)/.397);
      incoming+=cafeLamp*railGlow*1.15;
      environment*=.712-.21*interior;
      environment+=lit*(.182*welcome+.47*rail*stripLight*honey);
      float screen=bell((u-2.016)/.532)*bell((h-1.46)/.964)*bell((d+.198)/.352);
      if(finish==40 && screen>.014){
        base*=vec3(.654,.821,1.);
        ambient*=.92;
        environment*=.38;
      }
      if(finish==33){
        float shade=texture2D(orm,vec2(u/12.,d/8.)).r;
        ambient=relief*shade*.841;
        base*=.825;
        incoming*=.79;
        environment*=.5;
      }
      if(finish==34||finish==42){
        float lower=bell((h-.128)/.347);
        float edgeLight=bell((h-.73)/.145);
        base*=1.+.237*(texture2D(detail,st*.18).g-.5);
        incoming+=honey*(edgeLight*.36+.32)*max(n.y,0.);
        ambient*=.967-.32*lower;
        environment*=.81;
      }
      if(finish==35){
        incoming+=honey*(.36+1.47*cove);
        ambient*=.927+.037*cos(d*3.6);
      }
      if(finish==36){
        float root=bell((h-3.232)/.195);
        vec3 edge=vec3(.87,1.,.514);
        incoming+=edge*(.76+.611*max(0.,-n.z));
        incoming+=vec3(.723,.918,1.)*root*bell((u-.224)/.638);
        incoming*=.631;
        environment*=.384;
        ambient*=.886;
      }
      if(finish==37){environment*=.394;}
      if(finish==40 || finish==5){
        environment*=.238;
        base=pow(base,vec3(1.147));
        ambient=mix(ambient,vec3(.945),.673);
        incoming=welcome*(.34+.548*windowLight+.15*entry);
      }
      if(finish==41){
        float stand=length(vec2(u-3.34,d+.452));
        float leg=length(vec2(abs(u-5.815)-.343,abs(d+.394)-.208));
        ambient=relief*grain.r*(.976-.72*bell(stand/.221))*(1.-.522*bell(leg/.108));
        float join=bell((d+.18)/.732);
        ambient*=1.-join*(.211+.24*bell((d+.111)/.098));
        incoming+=honey*(.11+entry*.277);
        incoming*=.788;
      }
      if(finish==1||finish==2){
        environment+=lit*(.624*honey*bell((r.y-.117)/.046)+cool*.43*bell((r.y+.26)/.085));
      }
    }
    ${eastLight}
    ${platformLight}
    ${stairLight}
    ${gateLight}
    ${counterLight}
    if((finish==12||finish==13)&&zone!=4){
      float luma=dot(base,vec3(.367,.412,.221));
      vec3 glaze=normalize(vec3(.48,1.,-.37));
      float pores=texture2D(detail,grainUV*.42).r-.5;
      base*=.95+.43*pores;
      vec3 oily=mix(vec3(.91,.602,.317),vec3(.987,.947,.865),luma+.25);
      environment+=oily*(.15+.73*max(0.,r.y));
      float wet=finish==12?1.:.42;
      incoming+=warm*(max(0.,n.y)*.39+.23);
      ambient*=.72+.28*max(n.y,0.);
      environment+=oily*wet*min(8.,pow(max(dot(r,glaze),0.),42.)*7.);
    }
    if(finish==14){
      base*=1.+.09*(texture2D(detail,grainUV*.37).g-.54);
      environment*=.48;
    }
    float trans=opacity;
    vec3 color=(1.-.883*metal)*base*(bounce+lit*incoming)+environment*fresnel+lit*.113*min(vec3(2.),sheen);
    if(opacity<1.){
      trans=mix(opacity,.93,.71*glancing);
      color=.184*base+.485*min(environment,vec3(1.32));
      ${eastGlass} else ${platformGlass} else ${gateGlass} else ${curvedGlass} else if(zone==3 && finish==11){
        // 反射面をガラス表面から数 mm 奥に置く。二重像は手前の薄い反射だけをずらす。
        vec4 hit=cafeProjection*vec4(world,1.);
        vec2 projected=hit.xy/max(.0001,hit.w)*.5+.5;
        vec2 bend=(texture2D(detail,st*.066).rg-.5)*.0016;
        float edgeDistance=max(abs(projected.x-.5),abs(projected.y-.5));
        vec3 reflected=env;
        if(cafeVisible&&hit.w>0.&&edgeDistance<.501){
          vec3 image=textureLod(cafeMirror,projected+bend,.58).rgb;
          vec3 echo=textureLod(cafeMirror,projected+bend+vec2(.0031,-.001),1.37).rgb;
          reflected=mix(image,echo,.168);
        }
        float patchiness=texture2D(orm,st*.38).g-.27;
        trans=clamp(.113+.344*pow(1.-view,2.)+.062*patchiness,.101,.618);
        color=.834*reflected*vec3(.89,.973,1.)+.066*cool;
        // 柱で途切れる案内の反射は、写真から見積もった距離で既存の階段の版を読む。
        vec2 viewRay=world.xy+r.xy*4.85/max(.12,-r.z);
        vec2 board=(viewRay-vec2(.32,9.26))/vec2(2.64,.493)+.5;
        vec2 uvEdge=abs(board-.5);
        vec3 copy=texture2D(platformBoard,1.-board,.75).rgb;
        if(max(uvEdge.x,uvEdge.y)<.5){
          color=copy*1.09+color*.165;
          trans+=.486;
        }
        ambient=mix(ambient,vec3(1.),.82);
      }else if(zone==3 && (finish==38||finish==39)){
        float roll=bell((r.y-.254-.036*r.x)/.052);
        trans=opacity+.47*glancing;
        color=.481*env+.25*cool+lit*(.677+roll*2.1)*warm*.415;
      }else if(zone==2 && (finish==28 || finish==10)){
        vec2 plane=world.zy+r.zy*3.72/max(.183,abs(r.x));
        float spots=bell(lane(plane.x+.098,1.74)/.095)*bell((plane.y-9.278)/.084);
        float lightBar=bell((plane.y-8.738)/.225)*bell(lane(plane.x-.28,5.5)/1.119);
        float frame=bell(lane(plane.x-1.671,2.64)/.049)*bell((plane.y-7.883)/.941);
        float vertical=bell(lane(plane.x+1.1,3.68)/.159)*bell((plane.y-7.4)/1.118);
        trans=opacity+.37*glancing+lit*(.36*spots+.127*frame+.139*lightBar+.047*vertical);
        color=.22*env+vec3(.065,.103,.144)+lit*vec3(.61,.783,1.)*(spots*2.23+.58*lightBar+.94*frame+.368*vertical);
      } else if(finish>=8 && finish<=11){
        float lightCone=bell((r.y-.33+.15*r.x)/.083);
        float glare=bell((r.y+.13-.039*r.x)/.022);
        float lip=bell((r.y-.012)/.056);
        float reflectedLight=.38*lightCone+.71*glare+lip*.31;
        color=.15*base+.38*min(env,vec3(1.51))+.24*cool;
        color+=lit*cool*reflectedLight;
        if(finish==8 || finish==9){
          trans*=mix(.72,1.,glancing);
          float head=bell(lane(world.x+r.x*.96,.46)/.045);
          float gleam=bell((r.y-.798+.066*r.x)/.095);
          trans+=lit*.16*gleam*head;
          color+=lit*(.14+.69*lightCone+1.83*gleam*head)*cool;
          if(finish==9)color+=.18;
        }
        if(finish==10){
          vec2 inside=world.xy+r.xy*3.3/max(.2,abs(r.z));
          float tube=bell(lane(inside.x+.39,2.7)/.041)*bell((inside.y-8.14)/.239);
          float line=bell(lane(inside.x+.25,2.74)/.031)*bell((inside.y-6.55)/1.74);
          float lightRail=bell((inside.y-6.213)/.027)*smoothstep(.11,.37,lane(inside.x-.12,1.56));
          tube+=.787*line+lightRail;
          float rim=bell((inside.y-8.51)/.047);
          trans=.061+.29*glancing+lit*(.235*tube+.27*rim);
          color=vec3(.136,.192,.192)+.22*env+lit*(.37*lightCone+rim+tube)*warm;
        }
        if(finish==11){
          float cross=bell((r.y+.043)/.052);
          vec2 windowXY=world.xy+r.xy*10.3/max(.22,abs(r.z));
          float bar=bell(lane(windowXY.x,.91)/.038);
          float farLight=bell((windowXY.y-9.22)/.058)*bell(lane(windowXY.x,4.81)/1.93);
          float warmBand=bell((windowXY.y-8.79)/.202)*bell(lane(windowXY.x-.224,4.81)/1.86);
          float panel=bell((windowXY.y-8.1)/.362)*bell(lane(windowXY.x+.34,3.33)/.313);
          color=.061*env+.024*base;
          color+=vec3(.156,.238,.198)*bar+warm*lit*(1.07*farLight+.42*warmBand);
          color+=vec3(.334,.439,.621)*panel;
          trans=.37+.4*glancing;
          color+=vec3(.41,.292,.159)*cross*bell(lane(world.x,.96)/.39);
          color+=vec3(.086,.113,.127)*bell(lane(world.x+.73,.74)/.14);
        }
      }
    }
    float radiance=lit;
    if(finish==43){
      // 文字は正面の乳白板だけが強く光る。厚い小口まで白くすると斜めから読めない。
      float faceLight=smoothstep(.41,.89,-n.z);
      color*=.31+.59*faceLight;
      radiance*=.13+.87*faceLight;
    }
    color=color*ambient+base*emission*radiance;
    float fog=1.-exp(-.000084*depth*depth);
    gl_FragColor=vec4(mix(color,vec3(.382,.378,.367),fog),trans);
  }
`

const types: Record<string, number> = {
  AisleStone: 110,
  LiftPanel: 111,
  LiftSteel: 111,
  Slat: 112,
  CeilingStrip: 112,
  WarmWall: 113,
  LightTile: 113,
  ShaftDark: 114,
  BayWall: 115,
  NightPane: 116,
  East12: 117,
  East34: 117,
  East43: 117,
  East56: 117,
  EastClock: 118,
  LiftGlass: 119,
  BoardLens: 120,
  StreetGlass: 121,
  Bottle: 122,
  RoseBottle: 122,
  GoldFoil: 123,
  RoseFoil: 123,
  Sleeve: 124,
  Package: 124,
  CaseGlass: 125,
  ChilledGlass: 126,
  EntryMat: 127,
  Birch: 130,
  ShelfSteel: 131,
  GreenCrate: 132,
  Fascia: 133,
  SteelLetter: 134,
  CoolMachine: 135,
  BlueSteel: 135,
  SushiPost: 136,
  ServiceTread: 137,
  CoolPane: 138,
  SalmonSlice: 139,
  TunaSlice: 139,
  Prawn: 139,
  Roe: 139,
  FishFat: 139,
  PrawnBand: 139,
  RiceAsh: 140,
  MistPane: 141,
  LunchTrim: 142,
  SilkBlack: 143,
  SeaFoam: 144,
  Tinsel: 145,
  Confection: 146,
  Rock: 100,
  StoneBed: 101,
  TrackBolt: 102,
  RailWear: 102,
  RailHead: 103,
  TrackSteel: 103,
  Rust: 102,
  SleepWood: 104,
  StationTile: 105,
  BluePane: 106,
  Retaining: 107,
  Twig: 108,
  Reed: 108,
  Mitaka: 109,
  Chuo: 109,
  Paving: 81,
  Cement: 82,
  BedJoint: 83,
  DeckEdge: 84,
  Coping: 84,
  Tarmac: 85,
  SafetyOchre: 86,
  TactileDot: 87,
  TactileTile: 87,
  Pillar: 88,
  ColumnBase: 89,
  PipeSkin: 90,
  StrapMetal: 90,
  BeamPaint: 91,
  BeamEdge: 91,
  Corrugated: 92,
  Channel: 92,
  Gutter: 93,
  Flashing: 93,
  NameFilm: 94,
  OrangeBand: 95,
  PodStone: 96,
  StairPaint: 97,
  AlarmPanel: 98,
  GreenPaint: 99,
  SeatBead: 73,
  Moulding: 73,
  ShellBack: 74,
  CafeOrange: 75,
  ArmPorcelain: 76,
  Alloy: 77,
  ApronSteel: 77,
  FrameWhite: 77,
  Stanchion: 78,
  BaseIron: 78,
  FrostFilm: 79,
  ClearRoom: 80,
  GripBase: 69,
  Grit: 69,
  LipYellow: 70,
  Platinum: 71,
  PlatformStone: 72,
  GateSteel: 55,
  NameMetal: 56,
  Lattice: 57,
  GateStone: 58,
  Threshold: 58,
  Ceil: 59,
  Times0: 60,
  Times1: 61,
  Times2: 62,
  LiveClock: 63,
  CardScreen: 64,
  ArrowScreen: 64,
  Apple: 65,
  GateGlass: 66,
  GateBlue: 67,
  Glazing: 68,
  Brush: 1,
  Satin: 1,
  Steel: 1,
  Aluminium: 1,
  Polish: 2,
  Granite: 3,
  Terrazzo: 4,
  Plaster: 6,
  Veneer: 7,
  Pet: 8,
  PetRib: 9,
  CasePane: 10,
  Window: 11,
  Soy: 12,
  Teriyaki: 12,
  Bean: 12,
  Sear: 12,
  Mince: 12,
  Crumb: 13,
  Crisp: 13,
  Leek: 13,
  Chestnut: 13,
  Rice: 13,
  Flax: 14,
  Lemon: 14,
  Linen: 14,
  BlueBlack: 15,
  Wine: 16,
  Lacquer: 16,
  Cedar: 16,
  Information: 17,
  Study: 18,
  Spring: 18,
  Travel: 18,
  Powder: 19,
  Navy: 20,
  Tickets: 21,
  NorthPanel: 22,
  Biscuit: 23,
  Grout: 23,
  Stainless: 1,
  Custard: 24,
  Cookie: 24,
  Cacao: 25,
  Berry: 25,
  Sun: 26,
  ShopApron: 26,
  Roundel: 27,
  BerryOffer: 27,
  CocoaOffer: 27,
  Assorted: 27,
  Cover: 28,
  Ribbon: 14,
  Binding: 14,
  Letters: 29,
  Strip: 30,
  Sunlight: 30,
  FloorClay: 31,
  Relief: 32,
  FloorOak: 33,
  Oak: 34,
  Beech: 34,
  Walnut: 34,
  Honey: 34,
  Canopy: 35,
  Leaf: 36,
  MallName: 43,
  Milk: 37,
  PanelLight: 37,
  Cove: 37,
  BannerFilm: 38,
  BookGlass: 38,
  BeverageGlass: 39,
  Swallow: 40,
  CacaoPoster: 40,
  Guide: 40,
  Travertine: 41,
  Portal: 41,
  Hide: 42,
  Piping: 42,
  Brushed: 1,
  Tomato: 44,
  Flesh: 44,
  Juice: 44,
  Olive: 44,
  Pepper: 44,
  Glaze: 44,
  Cucumber: 44,
  Coral: 44,
  Frisee: 45,
  Romaine: 45,
  Purple: 45,
  Vein: 45,
  Mesclun: 45,
  Herb: 45,
  Chicory: 45,
  Squash: 46,
  Yolk: 46,
  Albumen: 46,
  PrawnMeat: 46,
  Potato: 46,
  Pasta: 46,
  Flakes: 46,
  Carrot: 46,
  Maple: 47,
  OakTip: 47,
  LimeGreen: 48,
  Forest: 48,
  Pearl: 49,
  CurvePane: 50,
  CoolGlass: 51,
  SaladPET: 52,
  Lip: 52,
  CardFilm: 52,
  Terracotta: 41,
  Deck: 53,
  IceWall: 54,
}
function shade(
  source: T.MeshStandardMaterial,
  station: T.ShaderMaterial,
  light: T.IUniform,
  zone: number,
) {
  if (
    !source.map ||
    !source.normalMap ||
    !source.roughnessMap ||
    !source.metalnessMap
  )
    throw new Error(`Missing finish ${source.name}`)
  for (const map of [source.map, source.normalMap, source.roughnessMap])
    map.anisotropy = 8
  const { probes, fieldSize, fieldOrigin, insideMap } = station.uniforms
  const emission = source.emissive
    .clone()
    .multiplyScalar(source.emissiveIntensity)
  if (source.name === 'Lamp') emission.multiplyScalar(5.7)
  if (source.name === 'MallName') emission.multiplyScalar(2.72)
  if (
    source.name === 'Cove' ||
    source.name === 'PanelLight' ||
    source.name === 'Milk'
  )
    emission.multiplyScalar(3.1)
  if (source.name === 'SkyGlow' || source.name === 'Sunlight')
    emission.multiplyScalar(4.1)
  if (['Warm', 'Ice', 'CanopyGlow', 'AmberLite'].includes(source.name))
    emission.multiplyScalar(3.28)
  const finish = types[source.name] ?? (source.userData.weave ? 5 : 0)
  return new T.ShaderMaterial({
    name: source.name,
    vertexColors: true,
    transparent: source.transparent,
    depthWrite: !source.transparent || source.name === 'LiftGlass',
    // 通路のタイルが売り場の下まで続き、同じ高さで重なる。売り場の床を手前にする。
    polygonOffset: source.name === 'FloorClay',
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: stationVertex,
    fragmentShader,
    uniforms: {
      albedo: { value: source.map },
      detail: { value: source.normalMap },
      orm: { value: source.roughnessMap },
      tint: { value: source.color },
      emission: { value: emission },
      metalness: { value: source.metalness },
      strength: { value: source.normalScale.x },
      opacity: { value: source.opacity },
      repeatDetail: { value: source.normalMap.repeat },
      finish: { value: finish },
      zone: { value: zone },
      cafeMirror: station.uniforms.cafeMirror,
      cafeVisible: station.uniforms.cafeVisible,
      cafeProjection: station.uniforms.cafeProjection,
      platformBoard: station.uniforms.platformBoard,
      deckShade: station.uniforms.platformShade,
      platformFeet: station.uniforms.feet,
      live: { value: null },
      aisleSize: station.uniforms.viewport,
      aisleMirror: station.uniforms.mirror,
      nearGlass: { value: 0 },
      background: { value: null },
      viewport: { value: new T.Vector2() },
      lit: light,
      room: zone === 6 ? station.uniforms.outsideMap : insideMap,
      probes,
      fieldSize,
      fieldOrigin,
    },
  })
}
export async function loadPlace(
  load: SectionLoader,
  site: keyof typeof areas,
  material: T.ShaderMaterial,
  platform?: PlatformLight,
) {
  const { url, zone } = areas[site]
  const { scene: root } = await load(url)
  let board: T.Texture | null = null
  root.name = site
  const light = { value: 1 }
  let submitted = 0
  root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    const base = node.material as T.MeshStandardMaterial
    if (site === 'stairs' && base.name === 'LocalEast') board = base.map
    node.material = shade(base, material, light, zone)
    if (
      site === 'platform' ||
      (site === 'stairs' && ['PlatformStone', 'Tarmac'].includes(base.name))
    ) {
      platform?.place?.(node.material, material, base)
      platform?.sunMask?.(node.material, material)
    }
    // 複製を含む売り場をまとめて送ると、1 コマの途中で WebGL が切れる。描画順は変えずに区切る。
    const triangles =
      ((node.geometry.index?.count ?? node.geometry.attributes.position.count) /
        3) *
      (node instanceof T.InstancedMesh ? node.count : 1)
    node.onAfterRender = (renderer) => {
      submitted += triangles
      if (submitted >= 4_000_000) {
        renderer.getContext().flush()
        submitted = 0
      }
    }
    base.dispose()
  })
  if (board) material.uniforms.platformBoard.value = board
  return root
}
