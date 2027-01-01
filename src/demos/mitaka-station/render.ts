import type { Box } from './boxes'
import { windowReflection } from './cafe-glass'
import { entrance, lantern } from './atrium-layout'
import * as T from 'three'
import type { ShadowSaving } from './next/shadow'
import { drawStation } from './architectural-materials'
import { FULLSCREEN_VERTEX } from '../../shared/gl'
import { closeShadow } from './people/light'
import { patinaGLSL, residue, trafficWear } from './patina'
import {
  captureBuilding,
  captureSurroundings,
  reflection,
  sunDepth,
} from './reflection'
import { depthGLSL, depthType, prepareCamera, reversedDepth } from './depth'
import { fullscreen } from './fullscreen'
import { probeOrigin, probeSize } from './irradiance'
import { scuffs, surface, surfaceGLSL } from './surface'
import { shadeGLSL } from './bridge'
import { graniteGLSL } from './granite'
import { groundShade, groundShadeGLSL } from './ground-shade'
import { meter, lensGLSL } from './lens'
import { occlusion } from './occlusion'
import { temporal } from './temporal'
import {
  bays,
  blocks,
  height,
  ramps,
  rampSpan,
  openingLength,
  gatePitch,
} from './layout'

// 柱や壁からの距離は不変なので、床の陰を上から一度だけ描いておく。
function floorShade(upper: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = upper ? 1024 : 2048
  canvas.height = upper ? 1024 : 512
  const ctx = canvas.getContext('2d')!
  const size = upper ? 64 : 256
  const scale = canvas.width / size
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2)
  ctx.fillStyle = 'white'
  ctx.fillRect(-size / 2, -32, size, 64)
  ctx.fillStyle = 'black'
  const shadow = (x: number, z: number, w: number, d: number) => {
    for (const [spread, opacity] of [
      [1.5, 0.08],
      [0.8, 0.14],
      [0.35, 0.22],
      [0.12, 0.32],
    ]) {
      ctx.globalAlpha = opacity * 0.87
      ctx.shadowColor = 'black'
      ctx.shadowBlur = spread * scale
      ctx.fillRect(
        x - w / 2 - spread * 0.34,
        z - d / 2 - spread * 0.34,
        w + spread * 0.68,
        d + spread * 0.68,
      )
      ctx.fillRect(x - w / 2, z - d / 2, w, d)
    }
  }
  for (const b of blocks) {
    if (b.kind === 'gate' && upper) {
      const west = b.w < b.d
      const n = west ? 14 : Math.round(b.w / 1.2)
      for (let i = 0; i <= n; i++)
        shadow(
          b.x + (west ? 0 : b.w * (i / n - 0.5)),
          b.z + (west ? gatePitch * (i - n / 2) : 0),
          west ? b.w : 0.3,
          west ? 0.3 : b.d,
        )
    } else if (
      b.bottom <= (upper ? height : 0) &&
      b.bottom + b.h > (upper ? height : 0)
    )
      shadow(b.x, b.z, b.w, b.d)
  }
  for (const r of ramps) {
    const length = upper ? openingLength(r) : rampSpan(r)
    shadow(r.top + (r.sign * length) / 2, r.z, length, r.width)
  }
  if (upper) {
    // 幅木と乗り口の柵は衝突判定の長方形より前に出ている。
    for (const s of [-1, 1]) {
      shadow(entrance.x - 0.65, entrance.z + 1.685 * s, 1.11, 0.06)
      shadow(10, 2 * s, 6, 0.102)
    }
    shadow(entrance.x + 0.2, entrance.z + 1.958, 0.86, 1)
    shadow(entrance.x - 0.353, entrance.z + 2.534, 0.35, 0.35)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.flipY = false
  return texture
}

export const feet = [new T.Vector3(), new T.Vector3()]

export const sunUniforms = {
  sunShadow: { value: null as T.DepthTexture | null },
  sunMatrix: { value: new T.Matrix4() },
}

const hash = /* glsl */ `
float grain(vec2 p) {
 vec3 p3 = fract(vec3(p.xyx)*.1031);
 p3 += dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
`

// 駅舎と街並みの部材。光源を一つずつ増やさず、照明の列と屋根の範囲を使って照度を求める。
export function architecture() {
  return new T.ShaderMaterial({
    uniforms: {
      feet: { value: feet },
      mirror: { value: null },
      mirrorDepth: { value: null },
      mirrorInverse: { value: new T.Matrix4() },
      cafeMirror: { value: null },
      cafeVisible: { value: false },
      cafeProjection: { value: new T.Matrix4() },
      ...sunUniforms,
      viewport: { value: new T.Vector2() },
      surfaceMap: { value: surface() },
      scuffMap: { value: scuffs() },
      depositMap: { value: residue() },
      travelMap: { value: trafficWear() },
      insideMap: { value: null },
      outsideMap: { value: null },
      bridgeMap: { value: null },
      baked: { value: 1 },
      fieldOrigin: { value: probeOrigin },
      fieldSize: { value: probeSize },
      probes: { value: null },
      hallShade: { value: floorShade(true) },
      platformShade: { value: floorShade(false) },
    },
    vertexShader: /* glsl */ `
      varying vec3 p, faceNormal, tint, localPos, extent;
      flat varying vec3 coating;
      attribute vec3 finish;
      void main(){
        coating=finish;
        mat4 world=modelMatrix*instanceMatrix;
        p=(world*vec4(position,1.)).xyz;
        mat3 basis=mat3(world);
        vec3 squareScale=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
        extent=sqrt(squareScale);
        localPos=position;
        faceNormal=normalize(basis*(normal/squareScale));
        tint=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 p, faceNormal, tint, localPos, extent;
      flat varying vec3 coating;
      vec3 n;
      uniform sampler2D hallShade, platformShade;
      uniform vec3 feet[2];
      uniform sampler2D mirror,sunShadow,scuffMap;
      uniform mat4 sunMatrix;
      uniform vec2 viewport;
      ${surfaceGLSL}
      ${hash}
      ${patinaGLSL}
      ${shadeGLSL}
      float lane(float x,float period){return abs(mod(x+period*.5,period)-period*.5);}
      float soft(float x,float width){return exp2(-x*x/(width*width));}
      float tiles(vec2 point,float size){
        vec2 q=point/size;
        vec2 d=abs(fract(q+.5)-.5);
        vec2 w=max(fwidth(q),vec2(.001));
        vec2 a=(1.-smoothstep(vec2(.002),w+.002,d))*min(vec2(1.),.009/w);
        return 1.-max(a.x,a.y)*.52-.115*grain(floor(q));
      }
      // 遠くで目地が1画素より細くなっても、隣の画素へ濃さを分配して線を残す。
      float graniteJoint(vec2 q){
        vec2 pixel=max(fwidth(q),vec2(.0001));
        vec2 d=abs(fract(q+.5)-.5);
        vec2 radius=max(vec2(.0035),pixel*.59);
        vec2 line=clamp((radius-d)/pixel+.5,0.,1.);
        line*=1.-smoothstep(vec2(.051),vec2(.24),pixel);
        return max(line.x,line.y);
      }
      float sunMask(vec3 point){
        vec3 coord=(sunMatrix*vec4(point+.056*n,1.)).xyz*.5+.5;
        float shadow=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 offset=vec2(float(i)/3072.,float(j)/2048.);
          shadow+=step(coord.z-.00059,texture2D(sunShadow,coord.xy+offset).r);
        }
        return shadow/9.;
      }
      ${graniteGLSL}
      void main(){
        // MSAA で細い部材の輪郭を描くとき、三角形の外まで法線が補間されることがある。
        n=faceNormal*inversesqrt(max(dot(faceNormal,faceNormal),1e-8));
        vec3 toEye=cameraPosition-p;
        float dist=length(toEye);
        vec3 view=toEye/max(.001,dist);
        float fade=1.-smoothstep(12.,57.,dist);
        vec2 plane=abs(n.y)>.7?p.xz:(abs(n.x)>.7?p.zy:p.xy);
        vec4 micro=texture2D(surfaceMap,plane*1.08);
        vec4 wear=texture2D(surfaceMap,plane*.104);
        bool hall=p.y>5.92 && abs(p.z)<26. && p.x<${bays[0].east}+.1 && p.x>-39.;
        bool stone=coating.z==1. && n.y>.99&&(abs(p.y-6.)<.004||abs(p.y)<.004);
        if(stone && hall && p.x<7.16){
          float haze=1.-exp(-dist*dist*.000013);
          gl_FragColor=vec4(mix(granite(p,view,dist),vec3(.382,.378,.367),haze),1.);
          return;
        }
        const float tileSize=.48;
        float metal=coating.x;
        vec4 dust=texture2D(surfaceMap,plane*.317);
        vec3 marks=texture2D(depositMap,plane/7.23+.131*wear.rg*.06).rgb;
        vec3 borders=max(vec3(0.),.5-abs(localPos))*extent;
        float margin=max(min(borders.x,borders.z),min(max(borders.x,borders.z),borders.y));
        float bevel=1.-smoothstep(.0,.012,margin);
        float used=stone?wornPath(p,hall):0.;
        float wet=hall?texture(travelMap,p.xz/64.+.5).g:smoothstep(3.16,5.,lane(p.z,19.));
        float track=clamp(used*(.97+.51*(wear.a-.5))+.25*(dust.b-.5),0.,1.);
        float rain=clamp(wet*3.3*marks.g,0.,1.);
        vec2 slopes=(micro.rg-.5)*mix(.06,.19,float(stone))+(wear.rg-.5)*.028;
        vec3 N=normalize(n+(abs(n.y)>.7?vec3(slopes.x,0.,slopes.y):(abs(n.x)>.7?vec3(0.,slopes.y,slopes.x):vec3(slopes,0.))));
        float roughness=clamp(coating.y+(wear.a-.5)*.48+(micro.a-.5)*.23,.19,.94);
        if(stone)roughness=clamp(roughness-.205*track-.1*rain+.135*(dust.g-.5),.18,.91);
        vec3 f0=mix(vec3(.04),tint,metal);
        vec3 warm=vec3(1.,.692,.39);
        vec3 cool=vec3(.47,.64,.87);
        vec3 ivory=vec3(1.,.894,.726);
        vec3 color;
        float edge=pow(1.-clamp(dot(n,view),0.,1.),4.);
        if(hall){
          float y=p.y-6.;
          float strip=lane(p.z-2.5,5.);
          float pool=soft(lane(p.z+.58,5.),1.35)*soft(lane(p.x-2.,5.),1.94);
          float light=.55*soft(strip,.92)+1.6*pool;
          float atrium=(1.-smoothstep(4.61,5.85,abs(p.z+5.)))*(1.-smoothstep(13.5,15.,abs(p.x+7.)));
          float spots=soft(lane(p.x,7.),2.06)*soft(lane(p.z-2.5,5.),1.86);
          light=mix(light,.22+spots*1.45,atrium);
          float shop=soft(p.x-7.3,3.4)*soft(abs(p.z)-10.5,5.5);
          float a=clamp(y*.8,0.,1.);
          vec3 fill=cool*(.19+.085*n.y+.102*n.z)+ivory*(.072+.43*light+.125*a);
          fill+=cool*atrium*.14+ivory*.18*soft(p.x+27.,1.92);
          fill+=warm*shop*(.45+.9*a);
          color=tint*fill;
          if(y>4.36 && n.y<-.8)color*=.82+.18*smoothstep(.002,.008,lane(p.z,.105));
          if(p.y>10.25 && p.x>-21.2 && p.x<7.2 && p.z>-10.22 && p.z<.22){
            color=tint*(.62+.22*n.x+.3*n.y);
            if(tint.b>.53 && y>5.95)color+=cool*.72;
          }
          if(n.y>.99 && abs(y)<.004){
            float shade=texture2D(hallShade,p.xz/64.+.5).r;
            vec2 q=p.xz/tileSize;
            float scratch=grain(floor(p.xz*128.))-.5;
            float tile=paving(p.xz,tileSize,micro,dust);
            // 反射方向と天井の交点。石の表面の小さな凹凸で映り込みがにじむ。
            vec2 hit=p.xz-view.xz*4.2/max(.07,view.y);
            hit+=.043*(grain(floor(q))-.5)+slopes*1.45;
            float wash=soft(lane(hit.y-2.5,5.),.32);
            float panel=soft(lane(hit.y+.58,5.),roughness)*(1.-smoothstep(1.58,2.25,lane(hit.x,5.)));
            float gloss=(.021+edge*.13)*(1.-smoothstep(21.,38.,abs(hit.x)))*(1.-smoothstep(22.,30.,abs(hit.y)));
            float central=(1.-smoothstep(4.6,5.3,abs(hit.y+5.)))*(1.-smoothstep(13.5,14.5,abs(hit.x+7.)));
            gloss*=1.-central*.91;
            color*=.91*tile*(.97+.045*scratch);
            color+=cool*central*soft(lane(hit.y,5.),1.2)*.09;
            color+=ivory*(wash+panel)*gloss+cool*edge*.1;
            color+=warm*soft(abs(hit.y+5.)-2.5,.9)*central*.044;
            color*=1.-.24*smoothstep(1.,18.,dist);
            color+=warm*(.21+.13*sin(p.z*4.))*shop;
            vec2 uv=gl_FragCoord.xy/viewport;
            uv.y=1.-uv.y;
            float blur=.96+roughness*4.9;
            vec3 reflection=textureLod(mirror,uv+slopes*.042,blur).rgb;
            float reflectance=(.038+.26*edge)*(.46+1.5*track+.79*rain);
            color+=min(reflection,vec3(1.45))*reflectance*(1.5-wear.a);
            color*=shade*shade;
          }else if(abs(n.y)<.1){
            color*=.3+.7*smoothstep(0.,1.,y);
            color+=edge*.052*cool;
            if(coating.z==2. && y>1.2 && y<4.){
              float horizontal=abs(n.z)>.5?p.x:p.z;
              color*=.74*tiles(vec2(horizontal,y),1.25);
            }
            if(p.x>7.1 && p.x<7.55 && y<2.84 && abs(p.z)>6. && y>1.42)
              color+=tint*warm*.29;
          }
          if(y>4.04 && n.y<-.9 && tint.r>.85 && tint.b>.59) color=ivory*3.;
          if(tint.b>.63 && tint.g>.56 && tint.r<.28) color=tint*2.;
          if(y<.05 && tint.r>.7 && tint.b<.14)color=tint*ivory*(.79+.25*light);
        }else{
          float across=lane(p.z,19.);
          float exposure=smoothstep(2.3,5.8,across);
          float openEnd=1.-smoothstep(-122.,-74.,p.x);
          float sky=max(exposure,openEnd);
          float sunlit=sunMask(p);
          vec3 sun=normalize(vec3(-1.,.17,.14));
          float side=max(0.,dot(n,sun));
          float sunward=max(0.,dot(-view,sun));
          float roof=1.-smoothstep(25.,38.,abs(p.x));
          float outside=smoothstep(26.,31.,abs(p.z));
          float lamps=soft(across-3.35,1.1)*(.54+.46*soft(lane(p.x,6.),1.78));
          vec3 light=cool*(.19+.22*n.y+exposure*.32+.095*n.z)+ivory*(.07+.24*lamps);
          light*=.72+.15*sky-.22*roof;
          light+=vec3(1.,.628,.31)*(side*7.8+.079)*sunlit;
          color=tint*light+edge*.034*cool;
          if(abs(p.y)<.004 && n.y>.99){
            float shade=texture2D(platformShade,p.xz/vec2(256.,64.)+.5).r;
            color*=paving(p.xz,.32,micro,dust)*shade;
            color+=warm*pow(sunward,14.)*(.01+sunlit*.071)*shade;
          }
          if(p.y>4. && n.y<-.95 && tint.r>.86)color=ivory*3.;
          if(outside>.1||abs(p.x)>170.){
            color*=.47;
            if(tint.r>.9)color=warm*.87;
          }
          if(p.y<-.12)color*=.56;
          if(p.y<5.9)color+=warm*pow(sunward,64.)*(.021+.063*openEnd)*smoothstep(1.,34.,dist);
        }
        bool emits=(tint.r>.85 && n.y<-.9 && p.y>4.) || (tint.b>.63 && tint.g>.56 && tint.r<.28);
        if(!emits){
          vec3 bounce=irradiance(p,n);
          vec3 reflected=reflect(-view,N);
          float fleck=micro.b-.5;
          float age=wear.a-.5;
          color*=1.+(stone?.72:.16)*fleck+.14*age;
          vec3 axis=normalize(vec3(-1.,.17,.14));
          vec3 lightDirection=hall?normalize(vec3(0.,max(.2,10.22-p.y),2.5-mod(p.z,5.))):axis;
          vec3 highlight=specular(N,view,lightDirection,max(.32,roughness),f0);
          vec3 mirrorSky=mix(vec3(.08,.06,.05),cool*.63,smoothstep(-.24,.57,reflected.y));
          float linearLamp=soft(lane(reflected.z*4.+p.z-2.5,5.),.17+roughness*.53);
          mirrorSky+=linearLamp*ivory*max(0.,reflected.y);
          color=mix(color,color*.57+mirrorSky*f0,metal);
          color+=min(vec3(.9),highlight)*(metal*.67+.055);
          vec3 bounced=tint*bounce*(hall?(stone?.69:1.21):(stone?.62:.92));
          color=mix(color,color*(hall?.68:.74)+bounced,baked);
        }
        if(!emits&&!hall){
          float soffit=covered(p);
          float shade=concourseShadow(p);
          color*=shade;
          float opening=soft(p.x-33.,4.8)+soft(p.x+43.,6.);
          float shoulder=soft(lane(p.z,19.)-3.3,1.63);
          vec3 pool=tint*vec3(.78,.85,.99)*shoulder*soffit*(.27+.27*soft(lane(p.x,7.),1.85));
          pool+=tint*vec3(.72,.78,.81)*soft(p.x+1.1,6.75)*soft(lane(p.z,19.),3.42)*.86;
          pool+=tint*vec3(.87,.72,.55)*opening*.30;
          if(stone){
            // 橋の入口から床に届く光を、端の梁と縦に走る配線棚で区切る。
            float bay=min(p.x+48.,40.-p.x);
            float line=lane(p.z+.095*bay,19.);
            float aperture=(1.-smoothstep(-1.62,-1.23,bay))*smoothstep(-5.5,-4.76,bay);
            float ribs=soft(line,.21)+.64*soft(line-.61,.074)+.53*soft(line-3.33,.11);
            float spill=aperture*(1.-.88*ribs)*soft(line,4.86);
            float transition=smoothstep(-1.84,-1.23,bay)*(1.-smoothstep(5.,12.,bay));
            color*=1.-.53*transition;
            pool+=vec3(.78,.65,.44)*spill;
            pool*=paving(p.xz,.32,micro,dust)*texture2D(platformShade,p.xz/vec2(256.,64.)+.5).r;
          }
          // 線路向かいの壁が拾う空とホームの反射。管の上側と取付面で明るさを変える。
          float wall=soffit*smoothstep(27.75,28.18,abs(p.z))*(1.-smoothstep(29.,30.,abs(p.z)));
          float reveal=.28+.72*soft(lane(p.x+42.,4.9)-2.45,1.46);
          // 向かいの壁に届く反射光。床の影や空の青をそのまま塗装やコンクリートに載せない。
          if(coating.z>=5.){
            float light=.285+.29*reveal+.13*max(0.,n.y);
            pool+=wall*tint*vec3(.585,.59,.592)*light;
          }else{
            pool+=(tint*vec3(.47,.58,.72)+vec3(.022,.028,.04))*wall*reveal*(.62+.43*n.y-.18*n.x);
          }
          // 屋根の奥は列車の影のまま、梁の下面だけが隣のホームの照り返しを受ける。
          float overhead=soffit*smoothstep(4.15,4.46,p.y)*smoothstep(5.18,5.62,lane(p.z,19.));
          if(overhead>0.){
            float gap=lane(p.x+43.,5.);
            float rib=soft(lane(p.x,.244),.025)*fade;
            float well=smoothstep(.19,.66,gap);
            float lamp=.49+.51*soft(lane(p.x+.31*p.z,8.),2.51);
            float reflected=(.39+.66*well)*(.63+.36*lamp)*(.84-.16*n.y+.15*n.z);
            if(p.y>5.07&&n.y<-.89)reflected*=.9-.25*rib;
            pool+=overhead*reflected*(vec3(.23,.214,.186)*tint+vec3(.013,.014,.017));
          }
          if(wall>0. && coating.z==5.){
            // コンクリートの打ち継ぎ、型枠の跡と漏水の筋。配管には壁の模様を載せない。
            float joint=lane(p.x+42.,4.9);
            float damp=texture2D(surfaceMap,p.xy*vec2(.094,.013)).a;
            float drip=smoothstep(.51,.72,damp+.077*(dust.r-.5));
            float rust=soft(joint-.27,.126)*smoothstep(.52,.83,wear.a);
            float stain=soft(p.y-1.5,1.37)*(.31*drip+.23*rust);
            pool*=.84+.25*wear.a+.32*(dust.a-.5);
            if(abs(n.z)>.96){
              float shadow=0.;
              for(int j=0;j<7;j++){
                float level=j<4 ? 1.49+float(j)*.151 : 3.26+float(j-4)*.195;
                shadow+=soft(p.y-level,.082);
              }
              pool*=1.-min(.34,.27*shadow+.32*soft(joint,.342));
              vec2 form=vec2(lane(p.x+42.,1.225),lane(p.y,.874));
              float hole=1.-smoothstep(.027,.038,length(form));
              float seam=soft(form.y,.015)+soft(form.x,.012);
              float mortar=grain(floor(vec2((p.x+42.)/2.45,p.y/1.748)));
              pool*=1.+fade*(.23*(mortar-.5)-stain-.32*seam-.47*hole);
              pool+=vec3(.042,.021,.005)*rust*fade;
            }
          }
          color+=pool;
        }
        if(stone){
          float mark=1.-texture2D(scuffMap,plane/8.65).r;
          float gum=smoothstep(.05,.52,marks.r);
          float trackDark=.35*track+.13*rain;
          float residue=clamp(mark*2.5*(.64+track),0.,.77);
          color*=1.-trackDark-.1*smoothstep(.51,.72,wear.b)+.41*(dust.b-.5);
          // コンコースは石ごとの斑点。ホームは線路方向に伸びる摩耗と研磨跡。
          vec2 slab=floor(p.xz/(hall?tileSize:.32));
          float batch=grain(slab+vec2(17.,-36.))-.5;
          if(hall){
            vec2 grainUV=p.xz*vec2(.361,.42)+vec2(batch,grain(slab));
            vec2 speck=texture2D(surfaceMap,grainUV).ba;
            float aggregate=.79*(speck.x-.5)+.24*(speck.y-.5);
            float dark=smoothstep(.135,.285,abs(aggregate));
            color*=1.+fade*(aggregate*(.52+.69*dark)+batch*.085);
            color*=vec3(1.+.077*batch,1.,1.-.073*batch);
          }else{
            float traffic=texture2D(surfaceMap,vec2(p.x*.019,p.z*.205+.033*wear.a)).a;
            float streak=texture2D(surfaceMap,vec2(p.x*.061,p.z*.97)).b;
            float shine=(.52-traffic)*(.49+.72*track)+.33*(streak-.5);
            float trackWidth=lane(p.z,19.);
            float rainEdge=smoothstep(3.88,4.99,trackWidth)*smoothstep(.46,.73,wear.a);
            color*=1.+fade*(.122*batch+.64*shine-.16*rainEdge);
            color+=vec3(.94,.79,.56)*max(0.,shine-.012)*(.047+.072*track);
          }
          color*=1.-residue;
          color=mix(color,vec3(.029,.022,.019)*(.64+micro.a),gum*(hall?.46:.81));
        }
        if(hall&&p.y>10.5&&abs(p.z+5.)<5.&&p.x>7.2){
          float landing=1.-smoothstep(1.96,2.18,abs(p.z+3.93));
          color*=mix(.21,1.18,landing);
          color+=tint*vec3(.55,.36,.17)*landing*soft(p.x-18.7,6.);
          if(emits)color+=ivory*2.37*landing;
        }
        if(!emits&&abs(n.y)<.5){
          float h=hall?p.y-6.:p.y;
          float toe=(1.-smoothstep(.0,.46,h))*(.53+.53*wear.a);
          float streak=texture(surfaceMap,plane*vec2(.27,.009)).b;
          float salt=smoothstep(.51,.77,streak+.15*(dust.a-.5));
          color*=.97-.24*toe-.09*salt+.16*(dust.b-.5)-.08*marks.g;
          // 人が当たる隅と設備の下端では塗膜が途切れ、地金が見える。
          float chip=bevel*smoothstep(.56,.74,dust.b+.5*(micro.b-.5))*(.35+toe);
          color=mix(color,vec3(.26,.235,.198),chip*fade);
          color+=.055*bevel*max(0.,n.z*.3-n.x*.2+.5)*fade;
        }
        // 目地のある化粧板、乳白ガラス、木目。面の色が同じでも光の戻り方を変える。
        if(coating.z==2. && !hall && abs(n.y)<.1){
          float gap=min(lane(plane.x,1.2),lane(plane.y,.9));
          float aa=max(.001,fwidth(gap));
          float seam=1.-smoothstep(.001,.004+aa,gap);
          color*=1.-.36*seam*min(1.,.012/aa);
          color+=tint*vec3(.13,.12,.10)*smoothstep(.0,1.1,p.y);
        }else if(coating.z==3.){
          vec3 reflection=surroundings(p,reflect(-view,n),.46,hall);
          color=color*.65+tint*.14+min(reflection,vec3(1.4))*(.16+.32*edge);
        }else if(coating.z==4.){
          vec2 grainUV=vec2(plane.x*3.2+.012*sin(plane.y*2.8),plane.y*.15);
          float fiber=texture2D(surfaceMap,grainUV).b;
          color*=1.+.48*(fiber-.5)+.06*(wear.g-.5);
        }
        if(coating.z==5.){
          float mottling=texture2D(surfaceMap,plane*vec2(.21,.071)).g;
          color*=vec3(1.02,1.,.975)*(.91+.17*mottling+.39*(dust.g-.5)+.38*(micro.r-.5)*fade);
        }else if(coating.z==6.){
          color+=tint*vec3(.104,.096,.072)*(.56+.44*max(n.y,0.));
        }else if(coating.z==7.){
          color*=vec3(.75,.72,.68);
        }else if(coating.z==8.){
          color+=vec3(.065,.058,.046)*smoothstep(.44,.95,reflect(-view,n).y);
        }
        if(metal>.75){
          vec3 R=reflect(-view,normalize(mix(n,N,.32)));
          float brushed=texture2D(surfaceMap,vec2(plane.x*.018,plane.y*.92)).b;
          float scratch=marks.b*fade;
          float polish=clamp(roughness+.14+.09*(brushed-.5)-.07*bevel,.21,.57);
          if(metal>.9)polish=.429+.113*(wear.a-.5);
          vec3 env=surroundings(p,R,polish,hall);
          vec3 strip=ivory*soft(lane(R.z*6.+p.z,3.47),.1+polish*.57)*smoothstep(-.04,.35,R.y);
          vec3 sheen=env*(.43+.26*edge)+strip*.46;
          vec3 grad=mix(vec3(.042,.032,.025),vec3(.18,.205,.236),smoothstep(-.09,.19,R.y));
          color=color*.29+(sheen*.75+grad*(.75+.63*edge))*concourseShadow(p);
          color*=.96+.32*(brushed-.5)+.19*(wear.b-.5);
          color+=vec3(.18*scratch+.09*bevel);
          if(metal>.9){
            // 笠木の曲面には吹き抜けの点灯と、低い天井の蛍光灯の列が圧縮されて映る。
            vec2 hit=p.xz+R.xz*(10.22-p.y)/max(.14,R.y);
            float row=soft(lane(hit.y+.58,5.),.32)*soft(lane(hit.x+26.,5.),1.29);
            float line=soft(lane(hit.y-2.5,5.),.23);
            float atrium=1.-smoothstep(4.9,5.15,abs(p.z+5.));
            float pitch=lane(p.x+R.x*1.28,7.);
            // 弱く広い反射の上に鋭い光を置く。研磨の筋は長手方向と平行にする。
            bool alongX=extent.x>extent.z;
            float axis=alongX?p.x:p.z;
            float arc=atan(n.y,(alongX?n.z:n.x)+.00001);
            float comb=texture(surfaceMap,vec2(axis*.024,arc*.272)).b-.5;
            float prints=texture(surfaceMap,vec2(axis*.23,arc*.073)).a-.5;
            float lobe=R.y-.43+.087*comb-.072*prints;
            float lights=min(pitch,abs(pitch-1.05));
            float spots=soft(lobe,.116)*soft(lights,.034)+.19*soft(lobe,.24)*soft(lights,.107);
            float glint=soft(lights,.014)*soft(lobe,.52)+soft(lights,.159)*soft(lobe,.043);
            float shine=(row+.53*line)*smoothstep(.12,.5,R.y);
            float rim=soft(R.y+.14,.059)+.51*soft(R.y-.71,.12);
            vec3 faces=mix(vec3(.031,.024,.021),vec3(.056,.059,.061),smoothstep(-.15,.5,R.y));
            color=.09*color+.172*env+faces+vec3(.051,.049,.043)*rim;
            color*=1.+.58*comb+.31*prints;
            color+=vec3(.96,.986,.94)*((spots*2.81+glint*.52)*atrium+(.61-.53*atrium)*shine);
            float joint=lane(axis+1.,3.);
            float aa=min(.05,fwidth(axis));
            color*=1.-.54*(1.-smoothstep(.001,.003+aa,joint))*min(1.,.008/max(.001,aa));
            color+=.135*vec3(scratch)*fade;
          }else if(metal>.85){
            // 2本の丸棒に沿って、天井と足元の黄色い段鼻を細く映す。
            float azimuth=atan(n.y,n.z+.00001);
            float cut=texture(surfaceMap,vec2(p.x*.033,azimuth*.59)).b-.5;
            float shine=soft(R.y-.65,.098)+.37*soft(R.y-.19,.069);
            float warmth=soft(R.y+.69,.155);
            color=color*.44+vec3(.046,.031,.021)+.103*env;
            color+=ivory*shine*(.58+.41*soft(lane(p.x,1.5),.33))+.137*warm*warmth;
            color*=1.+.37*cut;

          }
        }
        if(abs(n.y)>.92&&stone==false&&tint.r>.41&&p.y<6.05){
          float scraped=smoothstep(.54,.695,dust.b+micro.b*.12);
          color=mix(color,vec3(.114,.102,.083),fade*scraped*.52);
        }
        // 階段室の壁に反射する白い光。吹き付けの細粒と雨筋は既存の面画像を使う。
        if(coating.z==15.){
          float drip=texture2D(surfaceMap,plane*vec2(.59,.022)).b-.5;
          float rough=texture2D(surfaceMap,plane*.80).b-.5;
          float pepper=(grain(floor(plane*410.))-.5)*(1.-smoothstep(3.,7.,dist));
          color=color*.28+tint*vec3(.75,.765,.76)*(.87+.63*rough+.33*pepper-.54*abs(drip));
        }else if(coating.z==16.){
          float salt=texture2D(surfaceMap,plane*.61).b-.5;
          float pepper=(grain(floor(plane*294.))-.5)*(1.-smoothstep(3.8,10.,dist));
          color=(color*.21+tint*(.54+.51*max(0.,n.y)))*max(.32,1.+.98*salt+.52*pepper);
        }else if(coating.z==17.){
          color=.18*color+tint*vec3(.98,.97,.84)*(.88+.22*micro.b);
        }else if(coating.z==18.){
          color=tint*1.58;
        }else if(coating.z==19.){
          color=tint*(1.01+.53*micro.b+.19*wear.b)*tiles(p.xz,.63);
        }
        if(n.y>.85){
          float across=lane(p.z,19.);
          if(p.y>0.012 && p.y<.025 && abs(across-4.73)<.16 && tint.r>.45){
            vec2 tile=vec2(p.x,across-4.73);
            vec2 stud=fract(tile/.06+.5)-.5;
            float profile=1.-smoothstep(.14,.245,length(stud));
            float track=1.-smoothstep(.011,.017,abs(across-4.59));
            color*=tiles(tile,.30)*(.98+fade*(.11*track+profile*(.19-1.8*stud.y)));
          }
          if(hall && p.y>6.003 && p.y<6.045 && tint.r>.62 && tint.b<.16) {
            float ridge=lane(extent.x>extent.z?p.z:p.x,.074);
            color=mix(color,vec3(1.04,.748,.216)*(.93+.07*micro.b+.14*soft(ridge,.011)),.73);
          }
          if(abs(p.y-6.04)<.003&&tint.r>.68&&tint.g<.55){
            vec2 dotUV=fract(p.xz/.062+.5)-.5;
            color*=1.+(1.-smoothstep(.13,.23,length(dotUV)))*(.24-2.1*dotUV.y)*fade;
          }
          for(int i=0;i<2;i++){
            vec3 gap=feet[i]-p;
            float ds=dot(gap.xz,gap.xz);
            color*=1.-(.68*exp(-ds*48.)+.27*exp(-ds*3.8))*soft(gap.y-.08,.33);
          }
        }
        if(coating.z==9. || coating.z==11.){
          bool wood=coating.z==11.;
          float u=wood?plane.x:p.z;
          float joint=lane(u,wood?.11:.127);
          float pixel=max(.001,fwidth(u));
          float slit=(1.-smoothstep(.001,.003+pixel,joint))*min(1.,.009/pixel);
          float fiber=texture2D(surfaceMap,vec2(plane.x*7.+.025*sin(plane.y*4.),plane.y*.32)).b;
          float warmLine=soft(abs(p.z)-10.3,.81);
          float glow=soft(length(p.xz-vec2(${lantern.x},${lantern.z}))-${lantern.radius - 0.73},1.32);
          color=wood?tint*vec3(1.66,1.57,1.49)*(.97+.45*(fiber-.5)):vec3(.82,.744,.67);
          if(p.y>13.)color+=vec3(.34,.167,.26)*glow+vec3(.77,.48,.23)*warmLine;
          if(p.y<11.)color+=vec3(.30,.265,.233)*soft(lane(p.z-14.9,5.),1.);
          if(p.z< -18.&&p.x<0.&&p.x> -12.){
            float bleed=soft(p.z+23.79,3.08);
            color+=bleed*(vec3(.58,.04,.26)*soft(p.x+5.55,1.65)+vec3(.08,.27,.18)*soft(p.x+8.3,1.5));
          }
          color*=1.-.58*slit;
        }else if(coating.z==10.){
          color=tint*(.87-.24*n.x+.18*n.y+.05*wear.b)+.08*bevel;
          color*=.88+.12*smoothstep(.0,.36,lane(p.z+2.43,5.84));
        }else if(coating.z==12.){
          float grit=grain(floor(plane*460.))-.5;
          color=tint*(.87+.28*grit+.51*(micro.b-.5)-.16*bevel);
        }else if(coating.z==13.){
          float gap=lane(plane.x,.201);
          color=vec3(.805,.787,.767)*(1.-.42*soft(gap,.0035)-.11*soft(gap,.013));
          color*=.48+.52*smoothstep(5.3,7.23,p.y);
        }
        if(coating.z==14.){
          vec2 q=plane*vec2(1.42,1.1);
          vec2 id=floor(q);
          float first=8.,second=8.;
          for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
            vec2 k=id+vec2(float(i),float(j));
            vec2 delta=k+vec2(grain(k),grain(k+3.1))-q;
            float d=dot(delta,delta);
            second=min(second,max(first,d));
            first=min(first,d);
          }
          float line=1.-smoothstep(.002,.008+fwidth(q.x),second-first);
          color=tint*(1.103-.28*line-.08*wear.a);
        }
        if(p.z>23.05&&p.z<24.94&&p.x>-11.&&p.x<2.81&&coating.z==11.){
          float line=exp(-7.4*abs(p.y-10.24));
          if(abs(n.z)>.7)color=vec3(.72,.436,.191)*(.91+.19*micro.r+.06*sin(p.x*173.));
          else color=vec3(.69,.426,.248)*(.85+.23*micro.r+.097*wear.g);
          color+=vec3(1.9,1.19,.39)*line;
          color+=vec3(.29,.21,.14)*soft(lane(p.x-1.89,1.53),.38);
        }
        if(hall && p.x>19.17 && n.y<-.9 && abs(p.y-9.04)<.003){
          float joint=lane(p.z,.13);
          float slot=1.-smoothstep(.0008,.0029+fwidth(p.z)*.48,joint);
          float seam=1.-smoothstep(.001,.005+fwidth(p.x)*.5,lane(p.x,2.7));
          float spot=length(vec2(lane(p.x-20.7,2.4),lane(p.z+22.5,2.4)));
          vec2 hatch=abs(vec2(lane(p.x-21.86,4.8),lane(p.z+16.02,7.2)));
          if(abs(p.z+10.1)<1.9 && p.x<23.1){
            hatch=abs(p.xz-vec2(21.86,-10.01));
          }
          float edge=max(hatch.x,hatch.y);
          float rim=1.-smoothstep(.003,.007+fwidth(edge)*.5,abs(edge-.264));
          color=vec3(.64,.531,.413)*(1.-.51*slot-.13*seam+.23*soft(spot,.5)-.58*rim);
          float shopLight=soft(p.z+10.25,3.1)*soft(p.x-21.37,2.15);
          color+=vec3(.02,.112,.21)*shopLight;
          float signX=${bays[0].east}-1.27;
          color+=vec3(.28,.075,.022)*soft(p.x-signX,1.1)*soft(lane(p.z,19.),1.35);
        }
        color*=1.+fade*(grain(floor((p.xy+p.z*vec2(.3,.7))*156.))-.5)*.042;
        float fog=1.-exp(-dist*dist*(hall?.000013:.000034));
        gl_FragColor=vec4(mix(color,mix(vec3(.32,.394,.535),vec3(.811,.433,.218),smoothstep(.4,1.,view.x)),fog),1.);
      }
    `,
  })
}

function sky(scene: T.Scene) {
  const dome = new T.Mesh(
    new T.SphereGeometry(342, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
      fragmentShader: `
      varying vec3 direction;
      ${hash}
      float noise(vec2 q){
        vec2 i=floor(q),f=fract(q);
        f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
      }
      float clouds(vec2 p){
        float f=0.;
        for(int i=0;i<5;i++){
          f+=noise(p)*exp2(-float(i)-1.);
          p=mat2(1.77,.8,-.8,1.77)*p;
        }
        return f;
      }
      void main(){
        vec3 ray=normalize(direction);
        vec3 sun=normalize(vec3(-1.,.17,.14));
        float d=length(ray-sun);
        float west=pow(max(0.,-ray.x),2.);
        vec3 horizon=mix(vec3(.63,.59,.59),vec3(1.48,.56,.223),west);
        vec3 sky=mix(horizon,vec3(.10,.223,.411),smoothstep(.0,.56,ray.y));
        vec2 q=ray.xz/max(.055,ray.y+.04)*.72;
        float cloud=clouds(q*vec2(.7,1.7));
        float wisps=smoothstep(.475,.7,cloud)*smoothstep(.015,.09,ray.y);
        sky=mix(sky,mix(vec3(.322,.337,.419),vec3(1.24,.764,.545),west*cloud),wisps*.69);
        sky+=vec3(1.,.49,.12)*(.048/max(.02,d)+6.*(1.-smoothstep(.012,.015,d)));
        float ridge=.01+.079*clouds(12.*ray.xz);
        sky=mix(sky,mix(vec3(.265,.292,.36),vec3(.503,.297,.223),west),1.-smoothstep(ridge-.002,ridge,ray.y));
        gl_FragColor=vec4(sky,1.);
      }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = 10
  scene.add(dome)
  return dome
}

// 色と奥行きで共通に使えるサンプル数を選ぶ。浮動小数点の描画先は機種によって上限が違う。
function frameSamples(renderer: T.WebGLRenderer, hdr: boolean) {
  const gl = renderer.getContext()
  if (!('getInternalformatParameter' in gl)) return []
  const supported = (format: number): Int32Array =>
    gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) ?? []
  const color = supported(hdr ? gl.RGBA16F : gl.RGBA8)
  const depth = supported(
    reversedDepth(renderer) ? gl.DEPTH_COMPONENT32F : gl.DEPTH_COMPONENT24,
  )
  return [4, 2].filter((n) => color.includes(n) && depth.includes(n))
}

export interface PlatformLight {
  actor?(
    mesh: T.SkinnedMesh,
    material: T.MeshStandardMaterial,
    root: T.Object3D,
    id?: number,
  ):
    | {
        key: string
        compile(program: T.WebGLProgramParametersWithUniforms): void
        update?(position: T.Vector3): void
      }
    | undefined
  architecture?(material: T.ShaderMaterial): void
  place?(
    surface: T.ShaderMaterial,
    station: T.ShaderMaterial,
    base: T.MeshStandardMaterial,
  ): void
  sunMask?(surface: T.ShaderMaterial, station: T.ShaderMaterial): void
  sky?(material: T.ShaderMaterial): void
  platformBoxes?(box: Box): Box
  trains?(scene: T.Scene, station: T.ShaderMaterial): void
  lights?(
    lights: {
      fill: T.HemisphereLight
      rim: T.DirectionalLight
      key: T.DirectionalLight
    },
    camera: T.PerspectiveCamera,
  ): void
}

export function lighting(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  material: T.ShaderMaterial,
  software: boolean,
  platformLight?: PlatformLight,
  shadows?: ShadowSaving,
  cafeHidden?: (eye: T.Vector3) => boolean,
  upperHidden?: (camera: T.Camera, draw: () => void) => void,
) {
  prepareCamera(renderer, camera)
  const depth = sunDepth(renderer, scene, software)
  const common = material.uniforms
  const near = software ? undefined : closeShadow(renderer, scene)
  const center = new T.Vector3()
  Object.assign(
    common,
    near?.uniforms ?? {
      nearMatrix: { value: new T.Matrix4().makeTranslation(10, 0, 0) },
      nearShadow: { value: null },
    },
  )
  common.sunShadow.value = depth.texture
  common.sunMatrix.value = depth.matrix
  // ソフトウェア描画でも使えるよう、最初の深度には駅の共通部分だけを残す。
  const dome = sky(scene)
  platformLight?.sky?.(dome.material)
  const staticDepth = () => {
    dome.visible = false
    try {
      captureBuilding(scene, material, () => depth.draw())
    } finally {
      dome.visible = true
    }
  }
  staticDepth()
  renderer.domElement.addEventListener('webglcontextrestored', staticDepth)
  scene.fog = new T.FogExp2(0xc6a698, 0.0058)
  const fill = new T.HemisphereLight(0xfff1dc, 0x8297b7, 1.48)
  scene.add(fill)
  const rim = new T.DirectionalLight(0xffcd87, 2.5)
  rim.position.set(-4, 0.68, 0.56)
  scene.add(rim)
  const key = new T.DirectionalLight(0xc5dbff, 1.36)
  key.position.set(4, 3, 1.5)
  scene.add(key)
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType
  if (!software) captureSurroundings(renderer, scene, material, type)
  const reflected = reflection(renderer, scene, camera, type, common)
  const windows = windowReflection(
    renderer,
    scene,
    camera,
    type,
    common,
    cafeHidden,
  )
  const samples = software ? [] : frameSamples(renderer, hdr)
  common.coverage = { value: samples.length > 0 }
  const frame = new T.WebGLRenderTarget(1, 1, {
    type,
    depthTexture: new T.DepthTexture(1, 1, depthType(renderer)),
  })
  const bloom = new T.WebGLRenderTarget(1, 1, {
    type,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const measure = meter(renderer, frame.texture, type)
  const cavity = software
    ? undefined
    : occlusion(renderer, camera, { value: frame.depthTexture })
  const history = cavity && temporal(renderer, camera, frame, cavity.texture)
  const picture: T.IUniform<T.Texture> = { value: frame.texture }
  const ground = software
    ? undefined
    : groundShade(renderer, scene, Boolean(shadows))
  const inverseView = { value: new T.Matrix4() }
  const exposure: { value: T.Texture | null } = { value: null }
  const texel = new T.Vector2()
  const previous = new T.Matrix4()
  const current = new T.Matrix4()
  const reprojection = new T.Matrix4()
  const sunPosition = new T.Vector3()
  let first = true
  const pass = (code: string) =>
    fullscreen(
      new T.ShaderMaterial({
        uniforms: {
          picture,
          exposure,
          glow: { value: bloom.texture },
          depthMap: { value: frame.depthTexture },
          texel: { value: texel },
          previousFrame: { value: reprojection },
          sunPosition: { value: sunPosition },
          groundMap: { value: ground?.texture ?? null },
          groundArea: ground?.area ?? { value: null },
          inverseView,
        },
        vertexShader: FULLSCREEN_VERTEX,
        fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D picture,glow,depthMap;
      uniform vec2 texel;
      uniform mat4 previousFrame;
      uniform vec3 sunPosition;
      ${code}
    `,
      }),
    )
  const extract = pass(`
    void main(){
      vec3 result=vec3(0.);
      for(int i=0;i<4;i++){
        vec2 offset=vec2(float(i%2),float(i/2))-.5;
        vec3 light=texture2D(picture,vUv+offset*2.*texel).rgb;
        float l=dot(light,vec3(.2126,.7152,.0722));
        result+=light*smoothstep(.71,1.56,l)*.73;
      }
      gl_FragColor=vec4(result*.25,1.);
    }`)
  const finish = pass(`
    ${hash}
    ${depthGLSL}
    float depthAt(vec2 uv){
      return eyeDistance(texture2D(depthMap,uv).r);
    }
    ${lensGLSL}
    uniform mat4 inverseView;
    ${software ? '' : groundShadeGLSL}
    void main(){
      vec3 c=texture2D(picture,vUv).rgb;
      vec3 a=texture2D(picture,vUv+vec2(.55,.55)*texel).rgb;
      vec3 b=texture2D(picture,vUv-vec2(.55,.55)*texel).rgb;
      vec3 d=texture2D(picture,vUv+vec2(.55,-.55)*texel).rgb;
      vec3 e=texture2D(picture,vUv-vec2(.55,-.55)*texel).rgb;
      c=mix(c,.25*(a+b+d+e),.6*smoothstep(.04,.38,length(a-b)+length(d-e)));
      vec3 bloom=vec3(0.);
      for(int i=0;i<4;i++){
        float a=1.570796*float(i)+.785398;
        vec2 v=vec2(sin(a),cos(a))*texel;
        bloom+=textureLod(glow,vUv+v*3.,.7).rgb+
          .66*textureLod(glow,vUv+v*10.,1.8).rgb+
          .42*textureLod(glow,vUv+v*24.,3.25).rgb;
      }
      float dist=depthAt(vUv);
      // 前の視点に投影した位置の差を使う。文字を追えるように、にじみは数画素に留める。
      vec4 prev=previousFrame*vec4(vUv*2.-1.,clipDepth(texture2D(depthMap,vUv).r),1.);
      vec2 shift=clamp(.15*(prev.xy/max(.01,prev.w)+1.-vUv*2.),-4.*texel,4.*texel);
      c=focus(dist,shift,c);
      if(sunPosition.z>0.){
        vec2 toward=sunPosition.xy-vUv;
        float glow=0.;
        for(int i=0;i<8;i++){
          vec2 st=vUv+toward*(.055*float(i));
          glow+=smoothstep(28.,104.,depthAt(st));
        }
        c+=vec3(.98,.54,.21)*.011*glow*exp(-4.8*length(toward))*sunPosition.z;
      }
      ${
        software
          ? ''
          : `
      float raw=texture2D(depthMap,vUv).r;
      if(!isEmpty(raw)){
        vec4 at=inverseView*vec4(vUv*2.-1.,clipDepth(raw),1.);
        float people=underPeople(at.xyz/at.w);
        float glowing=smoothstep(1.05,1.7,max(c.r,max(c.g,c.b)));
        c*=mix(people,1.,glowing);
      }`
      }
      c+=bloom*vec3(.015,.013,.012);
      vec2 center=vUv-.5;
      float radial=dot(center,center);
      c.r+=.13*(texture2D(picture,vUv+texel*center*1.34).r-texture2D(picture,vUv).r);
      c=filmColor(c,radial);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(grain(gl_FragCoord.xy)-.5)*.012;
    }`)
  return (reduced: boolean, changed = false, elapsed?: number) => {
    const { width, height } = renderer.domElement
    if (first) platformLight?.trains?.(scene, material)
    const onPlatform = camera.position.y < 5.5
    // ホームでは列車と歩行者も西日を遮る。屋内では静止物の環境光を使う。
    if (onPlatform && !software) {
      dome.visible = false
      depth.draw(shadows?.sun)
      center.lerpVectors(feet[0], feet[1], 0.5)
      near?.draw(center, shadows?.near)
      dome.visible = true
    } else if (changed && !software) staticDepth()
    fill.intensity = onPlatform ? 1.31 : 1.63
    rim.intensity = onPlatform ? 2.12 : 1.32
    platformLight?.lights?.({ fill, rim, key }, camera)
    // 高解像度ではサンプル用の色と深度だけで100MBを超えるので、対応していれば2点で描く。
    frame.samples =
      (width * height > 1600000 ? samples.at(-1) : samples[0]) ?? 0
    frame.setSize(width, height)
    bloom.setSize(Math.ceil(width / 4), Math.ceil(height / 4))
    texel.set(1 / width, 1 / height)
    common.viewport.value.set(width, height)
    common.mirror.value = null
    if (!software) {
      // 同じフレームの窓の反射を床からも読める順に描く。
      windows()
      common.mirror.value = reflected()
    }
    renderer.setRenderTarget(frame)
    // 反射か、部品を調べる西日の影を描いたあとは、駅と乗客のワールド行列をそのまま使える。
    const auto = scene.matrixWorldAutoUpdate
    if (common.mirror.value || (shadows && onPlatform && !software))
      scene.matrixWorldAutoUpdate = false
    history?.aim(width, height, !reduced)
    try {
      const draw = () => drawStation(scene, renderer, camera, frame, software)
      if (upperHidden) upperHidden(camera, draw)
      else draw()
      // 本体を描き終えた後なら、駅全体の行列を計算し直さずに人の影を描ける。
      scene.matrixWorldAutoUpdate = false
      center.lerpVectors(feet[0], feet[1], 0.5)
      ground?.draw(center)
    } finally {
      history?.restore()
      scene.matrixWorldAutoUpdate = auto
    }
    current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (first || reduced || software) reprojection.identity()
    else reprojection.copy(current).invert().premultiply(previous)
    previous.copy(current)
    inverseView.value.copy(current).invert()
    first = false
    sunPosition.set(-1, 0.17, 0.14).add(camera.position).project(camera)
    const light =
      camera.position.y < 5.7 && sunPosition.z < 1 && !software
        ? Math.max(0, camera.matrixWorld.elements[8])
        : 0
    sunPosition.set(0.5 + sunPosition.x * 0.5, 0.5 + sunPosition.y * 0.5, light)
    cavity?.draw(width, height, center)
    if (history) picture.value = history.draw(width, height, !reduced)
    exposure.value = measure(reduced || software, elapsed)
    renderer.setRenderTarget(bloom)
    renderer.render(extract.scene, extract.camera)
    renderer.setRenderTarget(null)
    renderer.render(finish.scene, finish.camera)
  }
}
