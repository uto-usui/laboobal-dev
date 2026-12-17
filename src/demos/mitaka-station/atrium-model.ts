import * as T from 'three'
import modelUrl from './assets/atrium.glb?url'
import { entrance, lantern, upperBelt as belt } from './atrium-layout'
import { beltSpeed, pitch } from './belt'
import { height } from './layout'
import { passengerDecoder } from './people/decoder'
import { captureBuilding } from './reflection'
import { surfaceGLSL } from './surface'

// 上下のくし板に隠れる分を両端へ均等に配る。
const stepCount = Math.ceil(belt.length / pitch)
const overlap = (stepCount * pitch - belt.length) / 2

export const stationVertex = /* glsl */ `
  #ifndef USE_TANGENT
  attribute vec4 tangent;
  #endif
  // MSAA で縁を描くとき、三角形の外側の色や法線を拾わないようにする。
  centroid varying vec3 world,face,relief;
  centroid varying vec4 fibre;
  centroid varying vec2 st;
  void main(){
    mat4 basis=modelMatrix;
    relief=color.rgb;
    #ifdef USE_INSTANCING
      basis*=instanceMatrix;
    #endif
    #ifdef USE_INSTANCING_COLOR
      relief*=instanceColor;
    #endif
    mat3 linear=mat3(basis);
    vec3 scale=vec3(dot(linear[0],linear[0]),dot(linear[1],linear[1]),dot(linear[2],linear[2]));
    face=normalize(linear*(normal/scale));
    fibre=vec4(normalize(linear*tangent.xyz),tangent.w);
    st=uv;
    world=(basis*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`

const fragment = /* glsl */ `
  uniform sampler2D albedo,detail,orm;
  uniform samplerCube room;
  uniform vec3 tint,emission;
  uniform float metalness,opacity,strength,movement,scroll;
  uniform vec2 repeatDetail;
  uniform int kind;
  centroid varying vec3 world,face,relief;
  centroid varying vec4 fibre;
  centroid varying vec2 st;
  ${surfaceGLSL}

  const vec3 center=vec3(${lantern.x},${lantern.y},${lantern.z});
  const vec3 rose=vec3(1.,.735,.982);
  const vec4 radii=vec4(${lantern.rings.map(([offset]) => (lantern.radius - 0.09 - offset).toFixed(3)).join(',')});
  const vec4 drops=vec4(${lantern.rings.map(([, drop]) => drop.toFixed(3)).join(',')});
  float bell(float x){return exp2(-x*x);}
  vec3 bumped(vec3 n,vec2 at){
    // 曲げた金属でも磨き目がつながるよう、書き出した接線を面に沿わせる。
    vec3 t=fibre.xyz-n*dot(fibre.xyz,n);
    t*=inversesqrt(max(1.e-12,dot(t,t)));
    vec3 b=cross(n,t)*fibre.w;
    vec3 sampled=texture2D(detail,at).xyz*2.-1.;
    return normalize(n*sampled.z+strength*(t*sampled.x+b*sampled.y));
  }

  // 反射方向の光線を四つの発光面の高さまで延ばす。
  vec3 reflectedLamps(vec3 ray,float roughness){
    vec3 result=vec3(0.);
    if(ray.y<.045)return result;
    for(int i=0;i<4;i++){
      float h=center.y-drops[i]-world.y;
      vec2 p=world.xz+ray.xz*h/ray.y;
      float delta=length(p-center.xz)-radii[i];
      float width=.073+abs(h)*roughness*roughness*.48;
      result+=rose*bell(delta/width)*.16/width*step(0.,h);
    }
    vec2 hit=world.xz+ray.xz*(14.49-world.y)/ray.y;
    float slot=length(mod(hit-vec2(8.53,.10)+1.555,3.11)-1.555);
    result+=vec3(1.3,1.2,1.)*bell(slot/(.126+roughness*.93))*ray.y;
    return result;
  }

  void main(){
    vec2 uv=st-vec2(movement*scroll,0.);
    vec2 uvDetail=uv*repeatDetail;
    vec3 n=bumped(normalize(face),uvDetail);
    vec3 v=normalize(cameraPosition-world);
    float nv=clamp(dot(n,v),0.,1.);
    vec3 record=texture2D(orm,uvDetail).rgb;
    float rough=clamp(record.g,.116,.94);
    float metal=record.b*metalness;
    vec3 base=texture2D(albedo,uv).rgb*tint;
    vec3 r=reflect(-v,n);
    float edge=pow(1.-nv,5.);
    float distanceToCenter=length(world.xz-center.xz);
    vec3 lightPos=vec3(center.x,center.y-.23,center.z);
    lightPos.xz+=1.82*(world.xz-center.xz)/max(.15,distanceToCenter);
    vec3 delta=lightPos-world;
    vec3 light=normalize(delta);
    float ring=1./(1.+.13*dot(delta,delta));
    float under=1.-smoothstep(12.75,13.2,world.y);
    float facing=max(0.,dot(n,light));
    vec3 glow=rose*ring*(.23+facing*under*.94);
    vec3 sky=vec3(.76,.738,.719)+vec3(.184,.201,.225)*n.y;
    vec3 fill=irradiance(world,n);
    vec3 left=normalize(vec3(-.76,.41,-.36));
    vec3 right=normalize(vec3(.67,.21,.56));
    vec3 warm=vec3(1.,.792,.61);
    vec3 cool=vec3(.803,.868,1.);
    vec3 diffuse=sky+.32*fill+glow+.29*cool*max(dot(left,n),0.)
                 +.21*warm*max(dot(right,n),0.);
    diffuse+=warm*.21*bell((abs(world.z)-9.65)/1.5);
    float contact=.58+.42*smoothstep(5.997,6.125,world.y);
    vec3 cavity=relief*record.r*contact;
    if(kind!=2)cavity=mix(vec3(1.),cavity,.82);
    vec2 relative=world.xz-center.xz;
    float theta=atan(relative.y,relative.x);
    float spotAngle=.132+.785398*floor((theta-.132)/.785398+.5);
    if(abs(theta-2.762)<abs(theta-spotAngle))spotAngle=2.762;
    if(abs(theta+.893185)<abs(theta-spotAngle))spotAngle=-.893185;
    vec3 bulb=center+vec3(1.296*cos(spotAngle),-.667,1.296*sin(spotAngle));
    vec3 toSpot=bulb-world;
    float spot=1./(1.+26.*dot(toSpot,toSpot));
    vec3 axis=normalize(toSpot);
    float cone=smoothstep(.47,.88,axis.y);
    float falloff=spot*cone;
    diffuse+=vec3(1.,.949,.874)*falloff*3.4*max(0.,dot(axis,n));
    vec3 f0=mix(vec3(.042),base,metal);
    // ガラスの反射点を広場の床、壁、天井へ延ばして、乗り口で撮った環境の方向に戻す。
    vec3 mirrorRay=r;
    if(world.x>4.04 && world.x<13.2 && world.y>5.97 && world.y<10.81 && abs(world.z+3.)<6.74){
      vec3 limit=mix(vec3(-6.4,5.94,-10.),vec3(14.47,14.48,4.36),step(vec3(0.),r));
      vec3 t=(limit-world)*sign(r)/max(abs(r),vec3(.0001));
      vec3 origin=vec3(${entrance.x - 1.54},${height + 1.38},${entrance.z});
      mirrorRay=normalize(world+r*min(t.x,min(t.y,t.z))-origin);
    }
    vec3 env=textureLod(room,mirrorRay,rough*5.42+.1).rgb;
    vec3 strip=vec3(.72,.821,.911)*bell((r.y-.42)/(.032+.2*rough));
    strip+=warm*.63*bell((r.y+.216)/(.077+.28*rough));
    strip+=vec3(.41,.426,.442)*bell((r.y+.018)/(.036+.18*rough));
    vec3 reflected=.74*min(env,vec3(2.7))+.44*strip+reflectedLamps(r,rough);
    reflected+=vec3(1.7,1.63,1.39)*bell((r.y-.735)/(.019+.095*rough))*metal;
    reflected+=vec3(1.39,1.35,1.24)*pow(max(0.,dot(r,axis)),27.)*spot;
    reflected+=vec3(.079,.068,.054);
    if(world.y<8.7 && world.z< -1.98){
      float daylight=bell((r.y-.38)/.043)+.62*bell((r.y-.29)/.162);
      reflected+=metal*vec3(.36,.417,.421)*daylight;
    }
    vec3 fresnel=mix(f0,vec3(1.-rough*.55),edge);
    vec3 spec=.15*specular(n,v,left,max(.33,rough),f0)*cool;
    spec+=.28*specular(n,v,light,max(.39,rough),f0)*ring*rose;
    spec+=.095*specular(n,v,right,max(.4,rough),f0)*warm;
    if(kind==1){
      // 乳白板に光源の間隔と縁の減光を残す。
      float d=distanceToCenter;
      vec4 gap=abs(vec4(d)-radii);
      float rim=min(min(gap.x,gap.y),min(gap.z,gap.w));
      base*=1.-.14*smoothstep(.042,.069,rim);
    }else if(kind==2){
      // 斑の入った葉は裏から通る光を黄緑寄りにする。
      float top=bell((world.y-12.177)/.18);
      float basket=smoothstep(10.,10.7,world.y);
      float direct=ring*max(0.,-dot(light,n));
      diffuse*=.61+.29*max(0.,n.y);
      diffuse+=vec3(.66,1.,.52)*direct*(.52+1.25*top);
      diffuse+=rose*(.21+1.46*direct)*basket;
      diffuse+=cool*(1.3*top+.12)*basket;
      float back=pow(max(0.,dot(axis,-v)),2.);
      diffuse+=vec3(1.18,1.10,.94)*spot*(12.+37.*cone+6.*back);
      diffuse+=vec3(1.04,1.06,1.05)*bell((world.y-9.572)/.23);
      float fresh=smoothstep(9.96,10.72,world.y);
      vec3 green=base*vec3(.88,.71,.83);
      float pale=smoothstep(.189,.33,base.g);
      green=mix(green,green*vec3(1.35,1.22,1.45),pale);
      vec3 coolLeaf=mix(green,vec3(dot(green,vec3(.24,.65,.11))),.55);
      base=mix(coolLeaf*2.31,green,fresh);
      diffuse+=vec3(.98,1.,1.09)*spot*(19.*top+6.2);
      diffuse*=1.-.63*bell((world.y-12.027)/.114);
      reflected+=vec3(.21,.24,.22)*(1.-fresh);
      spec+=warm*spot*1.1*smoothstep(.37,.97,dot(r,axis));
      spec*=.42;
      reflected=min(reflected,vec3(1.08))*.19;
    }else if(kind==3){
      // 床板と踏段の切り替えをくし板の下に置く。
      if(world.x<${entrance.x - 0.023}||world.x>${entrance.x + belt.span + 0.023})discard;
      diffuse*=.43+.46*max(n.y,0.);
      reflected*=.046; spec*=.084;
    }else if(kind==4){
      float seam=abs(fract(uv.x/4.8)-.5);
      diffuse*=.49;
      reflected+=cool*1.32*bell((r.y-.614)/.077);
      reflected+=warm*.39*bell((r.z-.177)/.126);
      base*=1.+1.35*(1.-smoothstep(.001,.0025+fwidth(uv.x)*.17,seam));
    }else if(kind==5){
      // 点検板は半ピッチずつずらした滑り止め。細かすぎる凹凸は平均の粗さに戻す。
      vec2 cell=world.xz*vec2(55.,93.);
      float contrast=1.-smoothstep(.25,.8,max(fwidth(cell.x),fwidth(cell.y)));
      cell.x+=.5*mod(floor(cell.y),2.);
      vec2 at=fract(cell)-.5;
      float ridge=length(at*vec2(.63,1.24));
      float highlight=bell((ridge-.223)/.069)*sign(at.y);
      reflected+=contrast*(.17*highlight+.053*bell(ridge/.175));
      diffuse*=.94-.22*contrast*smoothstep(.26,.37,ridge);
    }else if(kind==6){
      // 幕板の三角形の溝。斜めから見たときも見付けの線幅を保つ。
      vec2 q=world.zy*vec2(.93,.84);
      vec3 lines=vec3(q.x+.83*q.y,q.x-.55*q.y,q.y+.18*q.x);
      vec3 d=abs(fract(lines+.5)-.5);
      vec3 aa=max(fwidth(lines),vec3(.0008));
      vec3 mask=clamp((.0017-d)/aa+.5,0.,1.);
      base*=1.-.347*max(mask.x,max(mask.y,mask.z));
      diffuse*=vec3(1.47,1.36,1.32);
      diffuse+=warm*.36*bell((world.y-9.17)/.247);
    }else if(kind==7){
      diffuse*=vec3(1.65,1.98,2.12);
      spec*=.32;
      reflected*=.18;
      diffuse+=.25*glow;
      diffuse+=warm*.63*bell((world.z+6.61)/.56);
      diffuse+=warm*.84*bell((world.z-4.47)/.61);
    }else if(kind==8){
      if(world.y>11.4 && world.x>1.39 && world.x<3.72 && abs(n.z)<.5){
        float joint=abs(fract((world.z+9.94)/.124)-.5)*.124;
        float feather=max(fwidth(world.z),.0003);
        float seam=clamp(.5+(.004-joint)/feather,0.,1.)*min(1.,.008/feather);
        base*=1.-.32*seam;
      }
      if(world.y>14.41 && world.x<6.4 && n.y<-.54){
        float joint=abs(fract((world.z+10.)/.126+.5)-.5)*.126;
        float feather=max(fwidth(world.z),.0004);
        float seam=clamp(.5+(.003-joint)/feather,0.,1.)*min(1.,.006/feather);
        base*=1.-.31*seam;
      }
      if(world.y>11.34){
        reflected*=.22;
        spec*=.43;
      }
      diffuse*=vec3(1.83,1.78,1.69);
      diffuse+=.18*bell((world.z+4.6)/4.);
      diffuse+=vec3(.11,.058,.018)*bell((world.x-3.66)/.35);
    }else if(kind==9){
      diffuse*=1.49;
      diffuse+=warm*.19*bell((world.y-11.45)/1.29);
      spec*=.36;
      reflected*=.22;
    }else if(kind==10){
      diffuse*=1.5;
    }else if(kind==11){
      diffuse*=.49;
      reflected*=.32;
    }else if(kind==12){
      diffuse*=.55;
      reflected*=.16;
    }
    vec3 result=base*diffuse*(1.-.86*metal)+max(reflected,vec3(.012))*fresnel+min(spec,vec3(1.37));
    float alpha=opacity;
    if(opacity<1.){
      float mist=step(.6,opacity);
      float entranceGlass=kind==13?1.:0.;
      alpha=mix(opacity+entranceGlass*.18,1.,.86*edge);
      result=mix(vec3(.229,.324,.3),base*diffuse,.21+.47*mist);
      result+=reflected*(.63-.35*mist);
      result+=.16*strip;
      result+=entranceGlass*vec3(.085,.112,.132);
    }
    result=result*cavity+base*emission;
    if(world.y>10.1 && distanceToCenter<2.77){
      // 葉と乳白板の間で散った光。視線が光源から外れると消える。
      float d=length(cross(toSpot,v));
      float haze=bell(d/.246)*.177+bell(d/.072)*.81;
      haze*=1.+1.24*bell((theta-2.762)/.21);
      result+=vec3(1.,.923,1.047)*haze*smoothstep(-.49,-.03,dot(toSpot,-v));
    }
    float haze=1.-exp(-.000094*dot(cameraPosition-world,cameraPosition-world));
    gl_FragColor=vec4(mix(result,vec3(.34,.316,.29),haze),alpha);
  }
`

function finish(
  source: T.MeshStandardMaterial,
  assembly: string,
  env: T.IUniform,
  movement: T.IUniform,
  station: T.ShaderMaterial,
) {
  const { name } = source
  if (
    !source.map ||
    !source.normalMap ||
    !source.roughnessMap ||
    !source.metalnessMap
  )
    throw new Error(`Missing atrium texture ${name}`)
  for (const map of [source.map, source.normalMap, source.roughnessMap]) {
    map.anisotropy = 8
  }
  const types: Record<string, number> = {
    Platform: 9,
    Stairs: 9,
    Diffuser: 1,
    Leaf: 2,
    BeltUp: 4,
    BeltDown: 4,
    Plate: 5,
    Panel: 6,
    Veneer: 7,
    Ivory: 8,
    Enamel: 8,
    Joint: 8,
    Banner: 9,
    Market: 9,
    Schedule: 9,
    Directory: 9,
    Aluminium: 10,
    Bronze: 11,
    Angle: 11,
    Opal: 12,
  }
  const energy: Record<string, number[]> = {
    Platform: [0.71, 0.625, 0.571],
    Stairs: [0.51, 0.54, 0.57],
    Diffuser: [2.71, 1.535, 3.31],
    Spot: [35, 32, 26],
    Downlight: [8.3, 7.9, 7.61],
    Opal: [0.469, 0.401, 0.194],
    Banner: [0.25, 0.21, 0.23],
    Schedule: [0.69, 0.55, 0.58],
    Direction: [0.41, 0.54, 0.41],
  }
  const { probes, fieldSize, fieldOrigin } = station.uniforms
  return new T.ShaderMaterial({
    name,
    vertexColors: true,
    transparent: source.transparent,
    depthWrite: !source.transparent,
    vertexShader: stationVertex,
    fragmentShader: fragment,
    uniforms: {
      probes,
      fieldSize,
      fieldOrigin,
      room: env,
      movement,
      albedo: { value: source.map },
      detail: { value: source.normalMap },
      orm: { value: source.roughnessMap },
      tint: { value: source.color },
      metalness: { value: source.metalness },
      opacity: {
        value:
          assembly === 'Directory' && name === 'Glass' ? 0.097 : source.opacity,
      },
      strength: { value: source.normalScale.x },
      repeatDetail: { value: source.normalMap.repeat },
      emission: { value: new T.Vector3().fromArray(energy[name] ?? [0, 0, 0]) },
      kind: {
        value:
          assembly === 'Treads'
            ? 3
            : name === 'Glass' && (assembly === 'Up' || assembly === 'Down')
              ? 13
              : (types[name] ?? 0),
      },
      scroll: { value: name === 'BeltUp' ? 4 : name === 'BeltDown' ? -4 : 0 },
    },
  })
}

export async function loadAtrium(
  root: T.Group,
  scene: T.Scene,
  station: T.ShaderMaterial,
  renderer?: T.WebGLRenderer,
) {
  const decoder = passengerDecoder()
  const movement = { value: 0 }
  const treads: T.InstancedMesh[] = []
  const place = new T.Matrix4()
  function update(time: number) {
    movement.value = time * beltSpeed
    if (!treads.length) return
    let count = 0
    for (const side of [-1, 1]) {
      const lane = entrance.z + entrance.distance * 0.5 * side
      const shift =
        T.MathUtils.euclideanModulo(overlap + side * movement.value, pitch) -
        overlap
      for (let i = 0; i < stepCount; i++) {
        const p = belt.floor(i * pitch + shift)
        place.makeTranslation(
          entrance.x + belt.span - p.x,
          height + p.y + 0.015,
          lane,
        )
        for (const mesh of treads) mesh.setMatrixAt(count, place)
        count++
      }
    }
    for (const mesh of treads) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  try {
    const { scene: model } = await decoder.model(modelUrl)
    const env: T.IUniform = { value: station.uniforms.insideMap.value }
    model.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const section = node.userData.assembly
      const original = node.material
      node.material = finish(original, section, env, movement, station)
      original.dispose()
      if (section === 'Treads' && node instanceof T.InstancedMesh) {
        node.frustumCulled = false
        treads.push(node)
      }
    })
    root.add(model)
    update(movement.value / beltSpeed)
    if (renderer) {
      const target = new T.WebGLCubeRenderTarget(384, {
        type: renderer.extensions.has('EXT_color_buffer_float')
          ? T.HalfFloatType
          : T.UnsignedByteType,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
      })
      const camera = new T.CubeCamera(0.06, 114, target)
      camera.position.set(entrance.x - 1.54, height + 1.38, entrance.z)
      // 乗り口で見える光と店を、ステンレスとガラスが同じ方向に映す。
      const capture = () => {
        env.value = station.uniforms.insideMap.value
        captureBuilding(scene, station, () => camera.update(renderer, scene))
        env.value = target.texture
      }
      try {
        capture()
      } catch (error) {
        model.removeFromParent()
        target.dispose()
        throw error
      }
      renderer.domElement.addEventListener('webglcontextrestored', capture)
    }
    return update
  } finally {
    decoder.dispose()
  }
}
