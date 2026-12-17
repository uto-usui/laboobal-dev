import * as T from 'three'
import stairs from './assets/stairs.glb?url'
import { passengerDecoder } from './people/decoder'
import { surfaceGLSL } from './surface'
import { stationVertex } from './atrium-model'

const areas = { stairs }

// 乗り口から見ると、金属の曲面に天井の列と青い内照板が細く映り込む。
const fragmentShader = /* glsl */ `
  centroid varying vec3 world,face,relief;
  centroid varying vec4 fibre;
  centroid varying vec2 st;
  uniform vec2 repeatDetail;
  uniform sampler2D albedo,detail,orm;
  uniform samplerCube room;
  uniform vec3 tint,emission;
  uniform float strength,opacity,metalness,lit;
  uniform int finish;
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
    float trans=opacity;
    vec3 color=(1.-.883*metal)*base*(bounce+lit*incoming)+environment*fresnel+lit*.113*min(vec3(2.),sheen);
    if(opacity<1.){
      trans=mix(opacity,.93,.71*glancing);
      color=.184*base+.485*min(environment,vec3(1.32));
    }
    color=color*ambient+base*emission*lit;
    float fog=1.-exp(-.000084*depth*depth);
    gl_FragColor=vec4(mix(color,vec3(.382,.378,.367),fog),trans);
  }
`

const types: Record<string, number> = {
  Brush: 1,
  Satin: 1,
  Steel: 1,
  Aluminium: 1,
  Polish: 2,
  Granite: 3,
  Terrazzo: 4,
  Plaster: 6,
  Veneer: 7,
}
function shade(
  source: T.MeshStandardMaterial,
  station: T.ShaderMaterial,
  light: T.IUniform,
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
  const emission = source.emissive.clone()
  if (source.name === 'Lamp') emission.multiplyScalar(5.7)
  const finish = types[source.name] ?? (source.userData.weave ? 5 : 0)
  return new T.ShaderMaterial({
    name: source.name,
    vertexColors: true,
    transparent: source.transparent,
    depthWrite: !source.transparent,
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
      lit: light,
      room: insideMap,
      probes,
      fieldSize,
      fieldOrigin,
    },
  })
}
export async function loadPlaces(scene: T.Scene, material: T.ShaderMaterial) {
  const decoder = passengerDecoder()
  try {
    await Promise.all(
      Object.entries(areas).map(async ([site, url]) => {
        const { scene: root } = await decoder.loader.loadAsync(url)
        root.name = site
        const light = { value: 1 }
        root.traverse((node) => {
          if (!(node instanceof T.Mesh)) return
          const base = node.material as T.MeshStandardMaterial
          node.material = shade(base, material, light)
          base.dispose()
        })
        scene.add(root)
      }),
    )
  } finally {
    decoder.dispose()
  }
}
