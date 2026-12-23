import * as T from 'three'
import { cafeShapes } from './cafe-furniture'
import { bakedShell, choux } from './choux'
import { deliShapes, lidLight, roastLight } from './deli-shapes'
import { height, bays } from './layout'

// 店の正面から見て右が +x、手前が +z。面取りと曲面ガラスもこの座標で組む。
export const west = -Math.PI / 2
export const east = Math.PI / 2
export const north = Math.PI
export const south = 0
export const steel = { color: 0xb8b7b0, finish: 'metal' } as const
export const gold = { color: 0xc59848, finish: 'metal' } as const

const shapes = {
  ...deliShapes,
  ...cafeShapes,
  contact: () => new T.PlaneGeometry().rotateX(-Math.PI / 2),
  choux,
  slab: () => new T.BoxGeometry(),
  // 底にマチがあり、口をつぶして封をした菓子袋。
  pouch: () => {
    const pack = new T.CylinderGeometry(0.5, 0.5, 1, 10, 6)
    const a = pack.attributes.position
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i),
        x = a.getX(i),
        z = a.getZ(i)
      const fold = Math.max(0, (y - 0.12) / 0.38)
      a.setXYZ(
        i,
        x * (0.94 + 0.14 * fold),
        y,
        z * (1 - 0.935 * fold) * (0.98 + 0.17 * Math.cos(15 * y + 4 * x)),
      )
    }
    pack.computeVertexNormals()
    return pack
  },
  // 台の縁で留めた布は、裾に近づくほど折り目が深くなる。
  drape: () => {
    const cloth = new T.BoxGeometry(1, 1, 0.08, 96, 6)
    const a = cloth.attributes.position
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i),
        y = a.getY(i),
        drop = 0.5 - y
      const fold =
        Math.sin(x * 63 + drop * 0.43) +
        0.62 * Math.sin(x * 39) +
        0.38 * Math.cos(x * 117)
      a.setXYZ(
        i,
        x,
        y + drop * (0.052 * Math.sin(x * 13) + 0.016 * fold),
        a.getZ(i) + drop * (0.46 + fold * 0.32),
      )
    }
    cloth.computeVertexNormals()
    return cloth
  },
  shade: () => new T.CylinderGeometry(0.2, 0.5, 1, 14),
  corner: () => {
    // 卓上から三角に垂れる布。左右の角を上げ、中央に向かって細いひだを寄せる。
    const g = new T.PlaneGeometry(1, 1, 36, 6)
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i),
        t = 0.5 - a.getY(i)
      a.setXYZ(
        i,
        x,
        0.5 - t * (1 - 1.88 * Math.abs(x)),
        t * (0.34 + 0.25 * Math.sin(55 * x)),
      )
    }
    g.computeVertexNormals()
    return g
  },
  globe: () => new T.SphereGeometry(0.5, 12, 8),
  ring: () => new T.TorusGeometry(0.34, 0.16, 8, 18).rotateX(Math.PI / 2),
  drum: () => new T.CylinderGeometry(0.5, 0.5, 1, 16),
  pane: () => new T.PlaneGeometry(),
}

type Shape = keyof typeof shapes
type Surface = keyof typeof surfaceIndex
const surfaceIndex = {
  paint: 0,
  wood: 1,
  metal: 2,
  light: 3,
  food: 4,
  wrap: 5,
  frost: 1,
  film: 2,
  crust: 6,
  glaze: 7,
  stone: 8,
}
type Part = { matrix: T.Matrix4; color: number; finish: number; recess: number }

// 細い縁やトレーの中身まで形ごとにまとめて描く。
export function shopParts(scene: T.Object3D, cube: T.IUniform) {
  const groups = new Map<Shape, Part[]>()
  const part = new T.Object3D()
  function face(x: number, z: number, yaw: number) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    function place(
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      d: number,
      pitch = 0,
      roll = 0,
      spin = 0,
    ) {
      part.position.set(x + c * u + s * v, height + y, z - s * u + c * v)
      part.rotation.set(pitch, yaw + spin, roll, 'YXZ')
      part.scale.set(w, h, d)
      part.updateMatrix()
    }
    function add(
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      d: number,
      coating: number | { color: number; finish: Surface },
      finish: Surface = typeof coating === 'number' ? 'paint' : coating.finish,
      shape: Shape = 'slab',
      pitch = 0,
      roll = 0,
      spin = 0,
    ) {
      place(u, y, v, w, h, d, pitch, roll, spin)
      let group = groups.get(shape)
      if (!group) {
        group = []
        groups.set(shape, group)
      }
      group.push({
        matrix: part.matrix.clone(),
        color: typeof coating === 'number' ? coating : coating.color,
        finish: surfaceIndex[finish],
        recess: Math.max(0, -v),
      })
    }
    function glass(
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      pitch = 0,
      frost = false,
    ) {
      add(u, y, v, w, h, 1, 0xf2ffff, frost ? 'frost' : 'paint', 'pane', pitch)
    }
    function picture(
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      draw: (ctx: CanvasRenderingContext2D) => void | Promise<void>,
      bright = 1,
      density = 430,
      depth = 0,
      bow = 0,
    ) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.min(3072, Math.ceil(w * density))
      canvas.height = Math.ceil(h * density)
      const ctx = canvas.getContext('2d')!
      ctx.scale(canvas.width / w, canvas.height / h)
      const pending = draw(ctx)
      const map = new T.CanvasTexture(canvas)
      pending?.then(() => {
        map.needsUpdate = true
      })
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 8
      const material = new T.MeshBasicMaterial({
        map,
        alphaTest: 0.22,
        color: new T.Color(bright, bright, bright),
      })
      if (depth) {
        // 正面の切り抜きを同じ描画命令の中で重ね、小口に影を付ける。
        const relief = new T.InstancedMesh(new T.PlaneGeometry(), material, 9)
        for (let i = 0; i < 9; i++) {
          place(u, y, v - (depth * i) / 8, w, h, 1)
          relief.setMatrixAt(i, part.matrix)
          relief.setColorAt(i, new T.Color().setScalar(i ? 0.22 : 1))
        }
        scene.add(relief)
      } else {
        const sheet = new T.PlaneGeometry(1, 1, 1, bow ? 12 : 1)
        if (bow) {
          // 紙の上下を留めると、中央だけがわずかに手前にたわむ。
          const p = sheet.attributes.position
          for (let i = 0; i < p.count; i++)
            p.setZ(i, bow * (1 - 4 * p.getY(i) ** 2))
        }
        const mesh = new T.Mesh(sheet, material)
        place(u, y, v, w, h, 1)
        mesh.applyMatrix4(part.matrix)
        scene.add(mesh)
      }
    }
    return { add, glass, picture }
  }
  function finish() {
    for (const [shape, items] of groups) {
      const transparent =
        shape === 'pane' || shape === 'lid' || shape === 'contact'
      const geometry = shapes[shape]()
      geometry.setAttribute(
        'surface',
        new T.InstancedBufferAttribute(
          new Float32Array(items.map((i) => i.finish)),
          1,
        ),
      )
      // 店ごとに異なる間口の向きから、軒を基準に奥行きを求めておく。
      geometry.setAttribute(
        'recess',
        new T.InstancedBufferAttribute(
          new Float32Array(items.map((i) => i.recess)),
          1,
        ),
      )
      const material = new T.ShaderMaterial({
        uniforms: { room: cube },
        transparent,
        depthWrite: !transparent,
        vertexShader: `
          attribute float surface,recess;
          flat varying float kind,distanceInside;
          varying vec3 p,n,tint;
          varying vec2 st;
          void main(){
            mat3 m=mat3(instanceMatrix);
            vec3 scale2=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
            n=normalize(m*(normal/scale2));
            p=(instanceMatrix*vec4(position,1.)).xyz;
            kind=surface;
            distanceInside=recess;
            tint=instanceColor;
            st=uv;
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
          }`,
        fragmentShader: `
          uniform samplerCube room;
          flat varying float kind,distanceInside;
          varying vec3 p,n,tint;
          varying vec2 st;
          float hash(vec2 v){return fract(52.982*fract(dot(v,vec2(.06711,.00584))));}
          void main(){
            vec3 N=normalize(n);
            vec3 view=normalize(cameraPosition-p);
            vec3 r=reflect(-view,N);
            float edge=pow(1.-clamp(dot(view,N),0.,1.),3.);
            ${
              shape === 'contact'
                ? `
                float r2=dot(st-.5,st-.5);
                gl_FragColor=vec4(tint,.33*exp(-17.*r2)+.24*exp(-53.*r2));
              `
                : shape === 'choux'
                  ? bakedShell
                  : shape === 'lid'
                    ? lidLight
                    : shape === 'slice' ||
                        shape === 'crisp' ||
                        shape === 'mince'
                      ? roastLight
                      : transparent
                        ? `
              // 印刷面を覆うフィルムは、斜めから見たときにだけ通路の光が広く映り込む。
              if(kind==2.) {
                float grazing=1.-clamp(dot(view,N),0.,1.);
                vec3 diffuse=textureLod(room,r,5.).rgb;
                gl_FragColor=vec4(tint*(.55+.24*diffuse),min(.29,10.*grazing*grazing));
                return;
              }
              float rim=1.-smoothstep(.0,.009,min(st.x,1.-st.x));
              vec3 env=textureLod(room,r,1.45+kind*4.).rgb;
              vec3 c=env*vec3(.81,.93,1.)+vec3(.055,.085,.087)+rim*.3;
              float strip=fract((p.x+p.z+1.7*r.x+2.4*r.z)*.47);
              c+=vec3(1.,.95,.84)*.84*smoothstep(.94,1.,strip)*smoothstep(.05,.24,r.y);
              c+=kind*(.42+.055*sin(p.y*390.));

              gl_FragColor=vec4(c,.115+.43*edge+rim*.24+kind*.67);
            `
                        : `
              float h=p.y-6.;
              float a=p.x+p.z;
              float fleck=hash(floor(vec2(a,p.y)*530.))-.5;
              // 通路の天井には列状の照明が反射する。店のスポットの斜め縞を通路まで延ばさない。
              float center=p.z<0.?-10.3:3.76;
              float across=abs(p.z-center);
              bool aisle=h>3.1&&p.x>7.14&&p.x<20.45&&across<1.9;
              float spots=aisle?.27+.62*smoothstep(.95,1.75,across):pow(.5+.5*cos(a*5.4),3.);
              float inside=smoothstep(.29,3.95,distanceInside);
              float counter=exp(-3.4*abs(h-1.04))*smoothstep(.13,.52,distanceInside);
              float pool=spots*smoothstep(1.25,2.55,h);
              float light=.68+.29*N.y+.086*N.z-.064*N.x+.43*pool;
              light+=.31*smoothstep(.51,.68,h)*(1.-smoothstep(1.1,1.45,h));
              light*=.62+.38*smoothstep(.0,.45,h);
              vec3 c=tint*light*vec3(1.11,.955,.78);
              c+=tint*vec3(.56,.34,.15)*(pool*.65+counter);
              if(aisle && kind==0.) c*=vec3(.94,1.02,1.2);
              if(kind==1.){
                float grain=sin(420.*p.y+sin(a*3.+11.*p.y)*3.+sin(a*11.));
                c*=.97+.082*grain+.06*sin(90.*p.y+a)+fleck*.105;
              }else if(kind==2.){
                vec3 env=textureLod(room,r,2.85).rgb;
                float line=pow(.5+.5*cos(16.*r.y+2.*r.x),6.);
                c=tint*(.25+env*.56+line*.53+edge*.41+fleck*.12);
              }else if(kind==3.){
                c=tint*vec3(5.4,4.42,3.21);
              }else if(kind==4.){
                c*=1.21+.52*fleck+.23*spots;
                c+=vec3(.41,.31,.18)*pow(max(0.,dot(r,normalize(vec3(-.3,.88,.2)))),16.);
              }
              if(kind==5.){
                float seal=step(.456,abs(st.y-.5));
                float weight=fract(dot(tint,vec3(41.1,27.54,52.8)));
                float label=1.-smoothstep(.042+.152*weight,.059+.152*weight,abs(st.y-.4-weight*.27));
                if(weight<.31)label*=1.-smoothstep(.23,.3,abs(st.x-.5));
                float motif=step(.33,cos(37.*st.x+4.*sin(8.*st.y)));
                c*=.81+.13*motif+.29*seal+.18*fleck;
                vec3 paper=mix(vec3(.86,.62,.33),vec3(.96,.91,.82),weight);
                c=mix(c,paper*light,.88*label);
                c*=1.-.69*label*step(.43,sin(st.x*83.))*step(.72,sin(st.y*62.));
                c+=vec3(.33,.24,.13)*pow(max(0.,r.y),12.);
              }
              if(p.x>11.05&&p.x<17.7&&p.z>5.37&&p.z<9.69){
                inside*=.28;
                c+=tint*vec3(.43,.54,.67);
              }
              if(p.x>11.05&&p.x<20.56&&p.z>5.37&&p.z<9.1){
                float warm=.63+.37*pow(.5+.5*cos(7.35*p.x),3.);
                c+=tint*vec3(.44,.29,.13)*warm*exp(-.88*abs(h-1.15));
              }
              if(p.z>5.14&&p.z<5.68&&p.x>15.58&&p.x<17.1&&h<.805){
                float wool=sin(440.*p.x+3.*sin(27.*p.y))*sin(420.*p.y)*(1.-smoothstep(.002,.007,length(fwidth(p))));
                c*=vec3(.86,.94,1.075)*(.93+.19*fleck+.13*wool);
              }
              if(kind==8.){
                float stone=hash(floor(vec2(a,p.y)*92.));
                c=tint*(.89+.22*smoothstep(.14,2.9,h)+.11*fleck+.045*stone);
                if(p.x>28.65)c*=vec3(.55,.7,.89);
              }
              // 作業台の上の白い照明。奥の棚もガラス越しに見える。
              if(p.x>23.1 && p.x<25.8 && abs(p.z+10.25)<2.81){
                inside*=.25;
                if(kind==2.){
                  float stripe=sin(19.*p.z+2.5*r.z);
                  c+=tint*(.32+.21*stripe+.17*r.y);
                }else if(kind!=3.) c+=tint*vec3(.31,.39,.54);
              }
              if(p.z>24.5 && p.x>-11. && p.x<3.) {
                if(p.x < -1.89 && p.z>24.8){
                  // ガラスの向こうの客席。照明の直下と奥のカウンターの明るさを分ける。
                  vec2 lamp=mod(p.xz-vec2(-3.55,25.53)+vec2(.926,.91),vec2(1.852,1.82))-vec2(.926,.91);
                  float warm=exp(-1.67*dot(lamp,lamp));
                  float bounce=.43+.38*warm+.44*smoothstep(28.,30.,p.z);
                  if(kind!=3.){
                    c*=vec3(.72,.72,.76)*(.63+.37*smoothstep(0.,.56,h));
                    c+=tint*vec3(.86,.65,.48)*bounce*(.47+.53*N.y);
                    if(kind==1.){
                      float grain=sin(520.*(p.x+.004*sin(13.*p.z)+.001*sin(8.*p.x)));
                      c*=1.+.064*grain*(1.-smoothstep(.002,.008,length(fwidth(p))));
                    }
                  }
                  if(h>3.28 && N.y<-.9 && kind!=3.){
                    c=tint*vec3(1.31,1.04,.89)*(.57+.63*warm+.05*fleck);
                  }
                  if(N.y>.95&&h>.4&&h<.78){
                    c+=vec3(.26,.2,.132)*pow(max(0.,r.y),4.);
                  }
                  inside*=.34;
                }else{
                  c+=tint*vec3(.33,.28,.19);
                  inside*=.36;
                }
              }
              if(p.z>5.9 && p.z<16.84 && p.x>7.1 && p.x<11.2 && h<2.51) {
                c+=tint*vec3(.45,.42,.4);
                inside*=.49;
              }
              c*=mix(1.,kind==3.?.48:.29,inside);
              // 北壁前の誘導シートは店の奥行きによる減光から外す。
              if(h<.028&&p.z< -20.&&p.x<0.) c=tint*1.14;
              gl_FragColor=vec4(c*(1.+.036*fleck),1.);
            `
            }
          }`,
      })
      const mesh = new T.InstancedMesh(geometry, material, items.length)
      if (shape === 'contact') mesh.renderOrder = -1
      const tint = new T.Color()
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, tint.setHex(color))
      })
      scene.add(mesh)
    }
  }
  return { face, finish }
}
export type Face = ReturnType<ReturnType<typeof shopParts>['face']>

// 元の床の映り込みと汚れを残して、売場の石だけ長方形の馬踏み目地にする。
export function paving(scene: T.Scene, cross: T.Object3D) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 p;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        p=world.xz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `varying vec2 p;
    float cloud(vec2 p){
      vec2 i=floor(p),t=fract(p);
      t=t*t*(3.-2.*t);
      vec4 h=fract(sin(dot(i,vec2(63.78,12.11))+vec4(0.,63.78,12.11,75.89))*1037.);
      return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y);
    }
    void main(){
      vec2 q=p/vec2(.61,.305);
      q.x+=.5*mod(floor(q.y),2.);
      vec2 d=min(fract(q),1.-fract(q))/max(fwidth(p/vec2(.61,.305)),vec2(.001));
      float seam=1.-smoothstep(.1,.87,min(d.x,d.y));
      float v=fract(sin(dot(floor(q),vec2(23.2,79.1)))*3191.);
      float grain=fract(52.982*fract(dot(floor(p*220.),vec2(.06711,.00584))));
      vec3 c=vec3(.277,.149,.067)*(.7+.45*v+.22*grain-.31*seam);
      // 惣菜側だけは柱の奥から明るい正方形タイル。軒下の光は奥のケースへ続く。
      if(p.x>11.05&&p.x<17.7&&p.y>2.12&&p.y<=4.92)
        c=vec3(.64,.396,.232)*(.69+.51*v+.19*(grain-.5)+.28*(cloud(p*7.)-.5)-.39*seam);
      if(p.x>11.05&&p.x<17.7&&p.y>4.92){
        vec2 line=min(fract(p/.305),1.-fract(p/.305))/max(fwidth(p/.305),vec2(.001));
        c=vec3(1.16,1.04,.89)*(.94+.06*grain-.5*(1.-smoothstep(.1,.86,min(line.x,line.y))));
      }else if(p.x>10.97&&p.x<20.6&&p.y>5.38){
        vec2 q=(p-vec2(11.05,5.38))/.453;
        vec2 line=min(fract(q),1.-fract(q))/max(fwidth(q),vec2(.001));
        float edge=1.-smoothstep(.1,.96,min(line.x,line.y));
        float glare=pow(.5+.5*cos(7.35*p.x+.045*grain),11.);
        float strip=exp(-3.8*abs(p.y-6.28));
        c=vec3(.73,.64,.49)*(.73+.15*v+.039*grain-.43*edge);
        c+=vec3(.69,.60,.41)*strip*(.2+.72*glare);
      }
      if(p.x<7.15){
        // 小口を半枚ずらし、灰色の床から店先の暖かい石へ切り替える。
        c=vec3(.71,.434,.301)*(.66+.54*v+.27*(grain-.5)+.32*(cloud(p*6.)-.5)-.4*seam);
        if(p.y>22.9)c*=vec3(1.22,1.39,1.46);
      }
      if(p.x>20.6 || (p.x>18.2 && abs(p.y+10.3)<1.9)){
        // 東の通路は半枚ずつずれる薄茶の石。タイルの個体差、細かな斑点、通行の擦れ。
        vec2 spot=vec2(p.x-23.,mod(p.y+9.5,19.)-9.5);
        vec2 ll=abs(spot)-vec2(1.215,1.44);
        float ao=smoothstep(.0,.42,length(max(ll,0.)));
        float powder=fract(sin(dot(floor(p*52.),vec2(73.,23.)))*1623.);
        // 南北の人の流れと、囲いの角で東に曲がる踏み跡を重ねる。
        vec2 offset=vec2(spot.x+1.65,abs(spot.y)-2.34);
        vec2 drift=offset+.09*sin(p.yx*4.+.6*sin(p*7.));
        float worn=max(exp(-3.*drift.x*drift.x),exp(-2.*drift.y*drift.y));
        float vein=cloud(p*3.5)*.61+cloud(p*17.)*.39;
        float mottling=.29*(grain-.5)+.26*(powder-.5)+.43*(vein-.5);
        c=vec3(1.28,.804,.578)*(.735+.56*v+mottling-.41*seam);
        float patchiness=smoothstep(.24,.63,.58*vein+.42*cloud(p*1.15));
        c*=(.58+.42*ao)*(1.-worn*patchiness*vec3(.44,.51,.55));
        // 掲示面の直下には上の照明が当たる。
        vec2 light=(spot-vec2(-.42,1.82))*vec2(1.1,2.3);
        c+=vec3(.93,.57,.28)*exp(-dot(light,light));
        float shop=smoothstep(17.9,20.4,p.x)*(1.-smoothstep(2.7,5.4,abs(p.y+10.25)));
        c*=mix(vec3(1.),vec3(.58,.64,.54),shop);
        float base=length(vec2(p.x-22.66,abs(p.y+10.25)-1.425));
        c*=1.-.71*shop*exp(-6.*base);
        c+=vec3(.49,.29,.025)*shop*exp(-1.7*abs(p.x-22.97));
      }
      gl_FragColor=vec4(c,.644);
    }`,
  })
  const temporary = mat.clone()
  // 広場の石と誘導ブロックは残し、店先の柱を越えた通路で茶色の石に切り替える。
  // 階段と上階行きエスカレーターの開口をまたがない。
  for (const [left, right, near, far] of [
    [-11, 2.2, 23.36, 24.8],
    [4.92, 7, -8.4, 5.38],
    [5.53, 7.15, 5.38, 16.84],
    [5.31, 7, 16.84, 21.55],
    [7.15, 16.1, -16.84, -5.65],
    [16.1, 19.12, -16.84, -2.12],
    [7.15, 19.12, 2.12, 16.84],
    [19.12, 25.8, -24.75, 16.84],
    ...bays.map(({ east, north, south }) => [
      25.8,
      east - 0.2,
      north + 0.2,
      south - 0.2,
    ]),
    [20.6, 25.8, 16.84, 24.75],
  ]) {
    const east = left >= 19.12
    const floor = new T.Mesh(
      new T.PlaneGeometry(right - left, far - near),
      east ? temporary : mat,
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.set((left + right) / 2, height + 0.005, (near + far) / 2)
    if (east) cross.add(floor)
    else scene.add(floor)
  }
}
