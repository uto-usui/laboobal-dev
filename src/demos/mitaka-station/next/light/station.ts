import type { ShaderMaterial } from 'three'
import { lightGLSL, type loadLight } from './field'
import { alignEdge, trackGLSL } from './track'

export type Field = Awaited<ReturnType<typeof loadLight>>

export function replace(source: string, marker: string, next: string) {
  if (!source.includes(marker))
    throw new Error(`ホームの光の差し替え先がありません（${marker}）`)
  return source.replace(marker, next)
}

const tile = /* glsl */ `
  vec3 platformTile(vec3 p,vec3 base){
    float across=abs(mod(p.z+9.5,19.)-9.5);
    vec2 q=vec2(-p.x-36.,p.z-19.*floor((p.z+9.5)/19.))/vec2(89./296.,.3);
    vec2 delta=abs(fract(q+.5)-.5);
    vec2 span=max(fwidth(q),vec2(.001));
    vec2 line=min(vec2(1.),.023/span)*clamp(.60-(delta-.008)/span,0.,1.);
    float joint=max(line.x,line.y);
    float age=fract(52.982*fract(dot(floor(q),vec2(.06711,.00584))))-.5;
    float margin=1.-smoothstep(.414,.452,abs(across-3.553));
    float edge=1.-smoothstep(.13,.17,abs(across-4.35));
    float dark=mix(edge,margin,smoothstep(-41.,-36.6,p.x));
    vec3 pavement=mix(vec3(.461,.444,.398),vec3(.065,.065,.073),dark);
    return pavement*(.9+.21*clamp(base.g,0.,1.)+.1*age)*(1.-.61*joint);
  }
`

function attach(surface: ShaderMaterial, field: Field) {
  Object.assign(surface.uniforms, field.uniforms)
  surface.fragmentShader = lightGLSL + trackGLSL + tile + surface.fragmentShader
}

export function architecture(
  surface: ShaderMaterial,
  field: Field,
  sunGLSL: string,
) {
  attach(surface, field)
  surface.vertexShader = replace(
    surface.vertexShader,
    'tint=instanceColor;',
    `${alignEdge}tint=instanceColor;`,
  )
  const patch = (marker: string, next: string) => {
    surface.fragmentShader = replace(surface.fragmentShader, marker, next)
  }
  patch(
    'float fog=1.-exp(-dist*dist*(hall?.000013:.000034));',
    `
    // platforms.ts の南側の奥の列から、窓のない2棟だけを選ぶ。
    if(extent.y>27. && abs(n.y)<.1 && abs(extent.x-9.95)<.01){
      vec3 center=p-localPos*extent;
      if(abs(center.z-62.)<.01 && (abs(center.x+125.)<.01 || abs(center.x+155.)<.01)){
        bool front=abs(n.x)>.5;
        float u=front?localPos.z:localPos.x;
        vec2 cell=(vec2(u,localPos.y)+.5)*vec2(front?6.:5.,center.x< -140.?10.:9.);
        vec2 phase=fract(cell);
        vec2 aa=max(fwidth(cell),vec2(.01));
        vec2 border=abs(phase-.5);
        vec2 pane=1.-smoothstep(vec2(.39,.226)-aa,vec2(.39,.226)+aa,border);
        float ledge=1.-smoothstep(.037,.037+aa.y,abs(phase.y-.193));
        float variation=grain(floor(cell)+floor(center.x+.5));
        vec3 wall=mix(vec3(.142,.155,.18),vec3(.19,.185,.18),front?.16:.92);
        wall*=1.-.21*ledge;
        vec3 glass=vec3(.052,.074,.104)*(.83+.54*variation);
        if(variation>.92)glass=vec3(.57,.397,.232);
        color=mix(wall,glass,pane.x*pane.y);
      }
    }
    float fog=1.-exp(-dist*dist*(hall?.000013:.000034));
    fog*=1.-.75*coveredView();`,
  )
  patch(
    'color=mix(color,vec3(.114,.102,.083),',
    'color=mix(color,mix(vec3(.114,.102,.083),color*.45,platformBlend),',
  )
  patch('float sunMask(vec3 point){', `${sunGLSL}float sunMask(vec3 point){`)
  patch(
    'vec3(.029,.022,.019)*(.64+micro.a)',
    'mix(vec3(.029,.022,.019),color*.32,platformBlend)*(.64+micro.a)',
  )
  patch(
    'vec3(.26,.235,.198),chip',
    'mix(vec3(.26,.235,.198),color*.72,platformBlend),chip',
  )
  patch(
    'float sunlit=sunMask(p);',
    'float sunlit=platformBlend>0.?sunMask(p,n):sunMask(p);',
  )
  patch(
    'float edge=pow(1.-clamp(dot(n,view)',
    `
    float platformBlend=hall?0.:platformWeight(p,n);
    float trackWidth=abs(lightCoords(p).z-6.);
    float railBlend=westWeight(p.x)*smoothstep(5.,5.5,trackWidth)*(1.-smoothstep(9.6,13.,trackWidth));
    float edge=pow(1.-clamp(dot(n,view)`,
  )
  patch(
    'light+=vec3(1.,.628,.31)',
    `
    if(platformBlend>0.){
      vec3 local=abs(p.y)<.035 && n.y>.9 ? bakedFloor(p):bakedLight(p+.12*n,n);
      light=mix(light,local,platformBlend);
    }
    if(railBlend>0. && p.y<0.)light=mix(light,trackLight(p,n),railBlend);
    light+=vec3(1.,.628,.31)`,
  )
  patch(
    'color*=paving(p.xz,.32,micro,dust)*shade;',
    `
    shade=mix(shade,1.,platformBlend);
    color*=paving(p.xz,.32,micro,dust)*shade;
    if(platformBlend>0.)color=mix(color,platformTile(p,tint)*light+edge*.034*cool,platformBlend);`,
  )
  patch('+bounced,baked);', '+bounced,baked*(1.-platformBlend));')
  patch('color*=shade;', 'color*=mix(shade,1.,platformBlend);')
  patch(
    'color*=1.-.53*transition;',
    'color*=1.-.53*transition*(1.-platformBlend);',
  )
  patch('color+=pool;', 'color+=pool*(1.-platformBlend);')
  patch(
    'if(n.y>.85){',
    `
    if(platformBlend>0. && p.y>-.001 && p.y<.028 && lane(p.z,19.)>4.49){
      vec3 up=vec3(0.,1.,0.);
      vec3 deck=bakedFloor(p)+platformSun(p,up);
      color=mix(color,edgeMaterial(p,n)*deck,platformBlend*(1.-smoothstep(-26.,-20.,p.x)));
    }
    if(n.y>.85){`,
  )
}

const illumination = /* glsl */ `
  if(opacity==1. && all(equal(emission,vec3(0.)))){
    float amount=platformWeight(world,normalize(face));
    if(zone==6 && world.y<-.01){
      vec3 faceNormal=normalize(face);
      vec3 indirect=trackLight(world,faceNormal);
      vec3 direct=platformSun(world,faceNormal);
      if(finish==100)indirect*=mix(2.65,1.,smoothstep(.02,.38,direct.r));
      vec3 incident=indirect+direct;
      float weight=westWeight(world.x)*(1.-smoothstep(9.5,12.,abs(lightCoords(world).z-6.)));
      bounce=mix(bounce,incident,weight);
      incoming*=1.-weight;
      environment*=1.-.82*weight;
      sheen*=1.-.85*weight;
      amount*=1.-weight;
    }
    bool southWall=world.z>8.8 && world.z<10. && world.y<4.;
    bool northWall=world.z< -28. && world.z> -31.;
    if(zone==6 && (southWall || northWall) && world.x< -35.){
      vec3 sideLight=trackLight(world,normalize(face));
      bounce=sideLight+platformSun(world,normalize(face));
      incoming=vec3(0.);
      environment*=.22;
      sheen*=.22;
    }
    if(amount>0.){
      float tube=bell((lane(world.z,19.)-3.54)/1.398);
      float room=bell((world.x+67.86)/3.6)*bell(lane(world.z,19.)/2.35);
      // タイルの小口に低い西日が正面から当たると、目地が白く光る。
      bool floorMaterial=finish==72 || (finish>=81 && finish<=87);
      bool ground=abs(world.y)<.035 && (floorMaterial || face.y>.8);
      vec3 local=ground ? bakedFloor(world):bakedLight(world+.12*normalize(face),n);
      // ガラス越しの光は待合室の内側の格子にも届いている。
      if(room>.01){
        float inside=1.-smoothstep(1.2,2.3,lane(world.z,19.));
        vec3 roomLight=bakedLight(vec3(world.x,1.1,world.z),vec3(0.,1.,0.));
        local=mix(local,max(local,roomLight),room*inside*.65);
      }
      vec3 contact=vec3(1.);
      // 西側の床の小口と、その下の目地材が、境目に細く見える。隣の床と同じ舗装として描く。
      bool butt=ground && zone==6 && world.x> -36.01 && (finish==81 || finish==83 || finish==85);
      if(ground){
        for(int i=0;i<2;i++){
          vec3 gap=platformFeet[i]-world;
          contact*=1.-.737*bell(length(gap.xz)/.126)*bell(gap.y/.242);
        }
        bool paving=finish==72 || finish==81 || finish==85 || butt;
        float seam=1.-smoothstep(1.,5.,abs(world.x+36.));
        if(paving){
          // 階段と上屋の足元では反射に使う環境マップが異なる。
          vec3 reflectedFloor=vec3(.13,.13,.12)+.40*local;
          environment=mix(environment,reflectedFloor,amount*seam);
          fresnel=mix(fresnel,vec3(.038+.12*glancing),amount*seam);
          float sharedTile=zone==0?1.:seam;
          vec3 tile=butt?vec3(-36.05,world.yz):world;
          base=mix(base,platformTile(tile,base),amount*sharedTile);
          if(zone==6)contact=mix(ambient,contact,sharedTile);
        }else if(zone==6 && finish>=82 && finish<=87)contact=ambient;
      }
      ambient=mix(ambient,contact,amount);
      vec3 normalSun=ground?vec3(0.,1.,0.):normalize(face);
      if(ground && floorMaterial && !butt){
        float bevel=1.-smoothstep(.15,.96,face.y);
        base*=1.-.56*amount*bevel;
        fresnel*=1.-.85*amount*bevel;
      }
      // 影のバイアスが薄い屋根を越える。西端か軒先までに屋根と交わる光だけを遮る。
      float z=mod(world.z+9.5,19.)-9.5;
      float reach=min(world.x+124.,(5.52-z)/.14);
      float roof=4.08+.083*abs(z);
      float clearance=world.y+.17*reach-(4.08+.083*abs(z+.14*reach));
      float blocked=world.x<=-36. && reach>0. && abs(z)<5.52 && world.y<roof+.04
        ? smoothstep(.0,.12,clearance) : 0.;
      vec3 sun=blocked>=1.?vec3(0.):(1.-blocked)*platformSun(world,normalSun);
      bounce=mix(bounce,local+sun,amount);
      incoming*=1.-amount;
      environment*=mix(1.,.094+.154*tube+.13*room,amount);
      sheen*=mix(1.,.023+.074*tube,amount);
    }
  }
`

export function place(surface: ShaderMaterial, field: Field) {
  attach(surface, field)
  const marker = 'float trans=opacity;'
  let source = replace(surface.fragmentShader, marker, illumination + marker)
  source = replace(
    source,
    'color=mix(color,vec3(.832,1.026,1.004),.759);',
    `
    vec3 glassLight=bakedLight(world+.1*normalize(face),n);
    vec3 frost=vec3(.832,1.026,1.004);
    color=mix(color,frost*mix(vec3(1.),glassLight,platformWeight(world,n)),.759);`,
  )
  source = replace(
    source,
    'float fog=1.-exp(-.000084*depth*depth);',
    `
    if(zone==6 && world.y>-.001 && world.y<.035 && lane(world.z,19.)>4.49 && world.x> -43.){
      vec3 deck=bakedFloor(world)+platformSun(world,vec3(0.,1.,0.));
      color=mix(color,edgeMaterial(world,face)*deck,platformWeight(world,face)*smoothstep(-43.,-38.,world.x));
    }
    float fog=1.-exp(-.000084*depth*depth);
    fog*=1.-.75*coveredView();`,
  )
  surface.fragmentShader = replace(
    source,
    'ambient*=1.-.183*underBench;',
    `
    float platformBlend=platformWeight(world,n);
    ambient=mix(ambient,vec3(.979)*grain.r,platformBlend);
    shadow=mix(shadow,1.,platformBlend);
    ambient*=1.-.183*underBench*(1.-platformBlend);`,
  )
}
