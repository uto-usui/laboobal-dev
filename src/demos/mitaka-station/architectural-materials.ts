import * as T from 'three'

// 断面が共通の部材を材質ごとにまとめ、mm 単位の縁や毛筋は実寸で描く。
const vertex = `
  varying vec3 p,n;
  varying vec2 st, span;
  void main(){
    mat4 frame=modelMatrix;
    #ifdef USE_INSTANCING
      frame*=instanceMatrix;
    #endif
    p=(frame*vec4(position,1.)).xyz;
    n=normalize(mat3(frame)*normal);
    st=uv;
    vec3 size=vec3(length(frame[0].xyz),length(frame[1].xyz),length(frame[2].xyz));
    span=abs(normal.z)>.5 ? size.xy : abs(normal.x)>.5 ? size.zy : size.xz;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`

const common = `
  varying vec3 p,n;
  varying vec2 st,span;
  uniform samplerCube room;
  float hash(vec2 v){
    vec3 q=fract(v.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 v){
    vec2 i=floor(v),f=fract(v);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float bell(float x){return exp(-x*x);}
  float edge(){
    vec2 d=min(st,1.-st)*span;
    return min(d.x,d.y);
  }
  vec3 ceiling(vec3 r,float rough){
    vec2 hit=p.xz+r.xz*(9.04-p.y)/max(.08,r.y);
    vec2 cell=mod(hit-vec2(20.7,-22.5)+1.2,2.4)-1.2;
    float lamp=bell(length(cell)/(.082+rough));
    float panel=1.-smoothstep(.01,.017,abs(fract(hit.y/.135)-.5));
    return smoothstep(.02,.3,r.y)*vec3(1.,.98,.91)*(.106+.011*panel+lamp*(1.6-rough));
  }
`

// 表面で上下に広がる反射と、ヘアラインに直交する方向の細かな色差を分ける。
export function brushedSteel(room: T.IUniform, tint = 0xd6b899) {
  return new T.ShaderMaterial({
    uniforms: { room, alloy: { value: new T.Color(tint) } },
    vertexShader: vertex,
    fragmentShader:
      common +
      `
      uniform vec3 alloy;
      void main(){
        vec3 V=normalize(cameraPosition-p);
        vec3 r=reflect(-V,n);
        vec3 T=abs(n.y)<.7?vec3(0.,1.,0.):vec3(0.,0.,1.);
        vec2 q=vec2(dot(p,cross(n,T)),dot(p,T));
        float line=hash(vec2(floor(q.x*680.),0.))-.5;
        float grain=noise(q*vec2(280.,3.))-.5;
        float marks=noise(q*vec2(42.,6.))-.5;
        float local=(st.y-.5)*span.y;
        float use=bell((local-.02)/.34)*smoothstep(.24,.38,span.x);
        vec2 wipe=q*vec2(6.,15.);
        wipe.y+=.75*sin(wipe.x*2.);
        // 一枚の表面上での位置。拭き跡の弧に指の腹の小さい曇りを重ねる。
        vec2 at=(st-.5)*span;
        float smear=bell((length((at-vec2(.115,.27))*vec2(.79,1.2))-.29)/.019);
        vec2 finger=at-vec2(.113,.049);
        finger.x+=.33*finger.y;
        float thumb=bell(length(finger/vec2(.012,.019)));
        float palm=bell(length((at-vec2(.076,-.013))/vec2(.055,.093)));
        float soil=use*min(1.,.08+.49*smoothstep(.20,.76,noise(wipe))+.3*smear+.22*palm+.65*thumb);
        float fade=1.-smoothstep(.001,.006,fwidth(q.x));
        float brushed=(grain*.27+line*.16)*fade+marks*.058;
        r=normalize(r+T*brushed*.10);
        float rough=.11+soil*.11;
        vec3 env=textureLod(room,r,2.9+2.*soil).rgb*.36;
        for(int i=1;i<=2;i++){
          vec3 shift=T*rough*float(i);
          env+=(textureLod(room,normalize(r+shift),3.15+soil).rgb+
                textureLod(room,normalize(r-shift),3.15+soil).rgb)*.16;
        }
        float facing=abs(dot(n,V));
        float band=bell((r.y-.255)/.056)+.26*bell((r.y+.013)/.019);
        float bounce=bell((r.y-.346)/.097);
        float carpet=smoothstep(-.409,-.356,r.y)*(1.-smoothstep(-.316,-.272,r.y));
        float glow=bell((r.y+.266)/.132);
        vec3 source=vec3(.24,.243,.265)+.39*min(env,vec3(.75));
        source+=ceiling(r,.31)*.61;
        source+=vec3(.86,.97,1.26)*.72*band+vec3(.47,.45,.41)*bounce;
        source+=vec3(.38,.218,.036)*carpet;
        source+=vec3(.86,.42,.15)*.79*glow;
        source*=.86+.14*cos(18.*r.y+2.*r.x);
        vec3 color=source*alloy;
        color=mix(color,vec3(.277,.235,.203),.68*soil);
        float wide=1.-smoothstep(.0,.005,edge());
        color*=1.+brushed+.18*(1.-facing)+.09*n.x;
        color+=wide*vec3(.115,.101,.081);
        // 扉の上端はまぐさの影、見込みと幅木は周囲の光の遮りを受ける。
        float door=smoothstep(.31,.4,span.x)*smoothstep(1.84,2.,span.y);
        float occlusion=smoothstep(.004,.22,(1.-st.y)*span.y);
        float bottom=smoothstep(.0,.21,st.y*span.y);
        color*=mix(.92,2.16,door)*(.63+.37*bottom)*(.20+.80*occlusion);
        float kick=1.-smoothstep(.11,.16,span.y);
        color+=kick*vec3(.12,.093,.076);
        color+=wide*vec3(.13,.125,.115);
        color+=vec3(.065,.055,.048)*smoothstep(.15,.17,span.x)*(1.-smoothstep(.21,.25,span.x));
        gl_FragColor=vec4(color,1.);
      }`,
  })
}

export function rubber() {
  return new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader:
      common +
      `
    void main(){
      float rim=1.-smoothstep(.0,.003,edge());
      float sheen=pow(1.-clamp(dot(n,normalize(cameraPosition-p)),0.,1.),3.);
      gl_FragColor=vec4(vec3(.014,.014,.018)+.022*rim+.032*sheen,1.);
    }`,
  })
}

export function wiredGlass(room: T.IUniform) {
  return new T.ShaderMaterial({
    uniforms: { room },
    vertexShader: vertex,
    fragmentShader:
      common +
      `
    void main(){
      vec3 r=reflect(normalize(p-cameraPosition),n);
      vec2 uv=span*st;
      vec2 grid=vec2(uv.x+uv.y,uv.x-uv.y)/.025;
      vec2 width=max(fwidth(grid),vec2(.001));
      vec2 lines=1.-smoothstep(vec2(0.),width*.76+.014,abs(fract(grid)-.5));
      float mesh=max(lines.x,lines.y)*(1.-smoothstep(.37,1.1,width.x));
      vec3 cab=mix(vec3(.34,.40,.41),vec3(.165,.322,.494),smoothstep(.13,.71,st.y));
      cab*=.83+.17*bell((st.x-.4)*2.);
      cab+=.19*textureLod(room,r,1.7).rgb+ceiling(r,.046)*.41;
      cab+=vec3(.016,.082,.17);
      cab*=1.-.41*bell((st.y-.048)/.008)-.19*bell((st.y-.21)/.005);
      cab+=vec3(.19,.178,.115)*bell((r.y-.251)/.03);
      cab*=.58+.42*smoothstep(.001,.016,edge());
      gl_FragColor=vec4(1.87*cab*(1.-.29*mesh),1.);
    }`,
  })
}

// 近景だけ、ガラスを外して描いた駅の色と深度を使う。同じ駅を二度描かずに済む。
// 床への映り込み、遠景、ソフトウェア描画は透過と散乱の近似だけで描く。
type Draw = (
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  frame: T.WebGLRenderTarget,
) => void
const glassPass = new WeakMap<T.Scene, Draw>()
export function drawStation(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  frame: T.WebGLRenderTarget,
  software: boolean,
) {
  const draw = !software && glassPass.get(scene)
  if (draw) draw(renderer, camera, frame)
  else renderer.render(scene, camera)
}

export function frostedGlass(room: T.IUniform, floor: number) {
  return new T.ShaderMaterial({
    vertexShader: vertex,
    transparent: true,
    depthWrite: true,
    uniforms: {
      room,
      background: { value: null },
      viewport: { value: new T.Vector2() },
      nearGlass: { value: 0 },
      floorY: { value: floor },
    },
    fragmentShader:
      common +
      `
      uniform sampler2D background;
      uniform vec2 viewport;
      uniform float nearGlass, floorY;
      void main(){
        vec3 v=normalize(cameraPosition-p);
        vec3 r=reflect(-v,n);
        float film=1.-smoothstep(.83,1.95,p.y-floorY);
        float rim=1.-smoothstep(.0,.009,edge());
        vec3 shine=textureLod(room,r,1.45+1.3*film).rgb;
        float angle=1.-clamp(dot(n,v),0.,1.);
        vec3 env=(shine*.58+ceiling(r,.034)*1.34)*(.24+.44*angle*angle);
        // 透明部の正面は反射を弱め、斜めからは照明の映り込みを残す。
        float clear=smoothstep(1.93,2.34,p.y-floorY);
        env*=mix(1.,.18+.62*angle*angle,clear);
        float a=mix(.24,.77,film)*(1.-.79*clear);
        vec3 diffused=vec3(.73);
        if(nearGlass>0. && film>.001){
          vec2 uv=gl_FragCoord.xy/viewport;
          float blur=log2(max(1.,viewport.y*.062/(4.*max(length(cameraPosition-p),.85))));
          vec4 sampleColor=textureLod(background,uv,blur*film+.25);
          // 透明に抜いた手前の面が、背景を黒くにじませないようにする。
          vec3 behind=sampleColor.rgb/max(.005,sampleColor.a);
          float mixIn=nearGlass*smoothstep(.02,.3,sampleColor.a);
          vec3 scatter=.188+1.045*sqrt(max(vec3(.0),behind));
          diffused=mix(diffused,scatter,mixIn);
          a+=mixIn*film*.226;
        }
        // 透明な上端は無色。床の暖色が回り込む白いフィルムだけを青緑に寄せる。
        diffused*=vec3(.801,1.168,1.29);
        vec3 color=mix(vec3(.028),diffused,film)+env*(1.-.59*film)/a;
        color=mix(color,vec3(.056,.226,.18),.78*rim);
        gl_FragColor=vec4(color,mix(a,1.,rim*.5));
      }`,
  })
}

export function registerGlass(scene: T.Scene, glass: T.Mesh, zones: T.Box3[]) {
  const uniforms = (glass.material as T.ShaderMaterial).uniforms
  // 駅は一度だけ描く。手前の掲示や人物を奥行きで除き、ガラスの奥だけを
  // 縦横 1/4 に縮める。色と有効面積を一緒に平均してから元の画面に重ねる。
  const target = new T.WebGLRenderTarget(1, 1, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    depthBuffer: false,
  })
  const projection = new T.Matrix4()
  const sight = new T.Frustum()
  const mask = new T.Scene()
  const surface = new T.Scene()
  function copy(material: T.Material) {
    if (!(glass instanceof T.InstancedMesh))
      return new T.Mesh(glass.geometry, material)
    const mesh = new T.InstancedMesh(glass.geometry, material, glass.count)
    mesh.instanceMatrix = glass.instanceMatrix
    return mesh
  }
  const panes = copy(glass.material as T.Material)
  surface.add(panes)
  const sample = new T.ShaderMaterial({
    uniforms: {
      picture: { value: null },
      depth: { value: null },
      size: { value: new T.Vector2() },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D picture,depth;
      uniform vec2 size;
      void main(){
        vec2 uv=gl_FragCoord.xy/size;
        float front=texture2D(depth,uv).r-gl_FragCoord.z;
        #ifdef USE_REVERSED_DEPTH_BUFFER
          front=-front;
        #endif
        if(front<0.)discard;
        gl_FragColor=vec4(texture2D(picture,uv).rgb,1.);
      }`,
  })
  const sampler = copy(sample)
  mask.add(sampler)
  const clear = new T.Color()
  glassPass.set(scene, (renderer, camera, frame) => {
    camera.updateMatrixWorld()
    sight.setFromProjectionMatrix(
      projection.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    )
    let amount = 0
    for (const area of zones) {
      if (!sight.intersectsBox(area)) continue
      amount = Math.max(
        amount,
        1 - T.MathUtils.smoothstep(area.distanceToPoint(camera.position), 5, 9),
      )
    }
    if (amount === 0) {
      renderer.render(scene, camera)
      return
    }
    glass.visible = false
    try {
      renderer.render(scene, camera)
    } finally {
      glass.visible = true
    }
    target.setSize(Math.ceil(frame.width / 4), Math.ceil(frame.height / 4))
    sample.uniforms.picture.value = frame.texture
    sample.uniforms.depth.value = frame.depthTexture
    sample.uniforms.size.value.set(target.width, target.height)
    renderer.getClearColor(clear)
    const alpha = renderer.getClearAlpha()
    const auto = renderer.autoClear
    try {
      renderer.setClearColor(0, 0)
      renderer.setRenderTarget(target)
      renderer.render(mask, camera)
      renderer.setRenderTarget(frame)
      renderer.autoClear = false
      uniforms.nearGlass.value = amount
      uniforms.background.value = target.texture
      uniforms.viewport.value.set(frame.width, frame.height)
      renderer.render(surface, camera)
    } finally {
      renderer.setRenderTarget(frame)
      renderer.setClearColor(clear, alpha)
      renderer.autoClear = auto
      uniforms.nearGlass.value = 0
      uniforms.background.value = null
    }
  })
  return () => {
    glassPass.delete(scene)
    target.dispose()
    sample.dispose()
    for (const mesh of [panes, sampler])
      if (mesh instanceof T.InstancedMesh) mesh.dispose()
  }
}
