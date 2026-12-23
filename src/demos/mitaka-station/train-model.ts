import * as T from 'three'
import { shadeGLSL } from './bridge'

type Point = [number, number, number]
const sides = [-1, 1]
const seal = 0x151b20
const steel = 0xadb4b8
const trim = 0xe2e4df
const frame = 0x40464c
const metal = 1
const inside = 2
const lamp = 3
const pane = 4
const display = 5
const plate = 6
const headlight = 7

// 車種ごとに面をまとめ、透ける窓だけ描画を分ける。
function body() {
  const position: number[] = []
  const paint: number[] = []
  const index: number[] = []
  // 乗降扉だけに左右の引き込み方向と開口の中心を持たせる。
  const leaves: number[] = []
  let shift = 0,
    centre = 0
  function leaf(direction: number, opening = 0) {
    shift = direction
    centre = opening
  }
  const tint = new T.Color()
  function quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    color: number,
    finish = 0,
  ) {
    const i = position.length / 3
    position.push(...a, ...b, ...c, ...d)
    tint.setHex(color)
    for (let j = 0; j < 4; j++) paint.push(tint.r, tint.g, tint.b, finish)
    for (let j = 0; j < 4; j++) leaves.push(shift, centre)
    index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    finish = 0,
    tilt = 0,
  ) {
    const u = (Math.cos(tilt) * w) / 2,
      v = (Math.sin(tilt) * w) / 2
    const r = (Math.cos(tilt) * h) / 2,
      t = (Math.sin(tilt) * h) / 2
    const face = (s: number): Point[] => [
      [x - u + t, y - v - r, z + (s * d) / 2],
      [x + u + t, y + v - r, z + (s * d) / 2],
      [x + u - t, y + v + r, z + (s * d) / 2],
      [x - u - t, y - v + r, z + (s * d) / 2],
    ]
    const a = face(-1),
      b = face(1)
    quad(a[0], a[1], a[2], a[3], color, finish)
    quad(b[0], b[1], b[2], b[3], color, finish)
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4
      quad(a[j], a[k], b[k], b[j], color, finish)
    }
  }
  function geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setAttribute('paint', new T.Float32BufferAttribute(paint, 4))
    g.setAttribute('leaf', new T.Float32BufferAttribute(leaves, 2))
    g.setIndex(index)
    return g
  }
  return { quad, box, geometry, leaf }
}

type Body = ReturnType<typeof body>

function indicators(local: boolean, special: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#0d1118'
  ctx.fillRect(0, 0, 512, 256)
  ctx.textAlign = 'center'
  ctx.fillStyle = local ? '#ff593d' : '#fffbed'
  ctx.font = 'bold 48px monospace'
  ctx.fillText(local ? '1428B' : '1422T', 86, 65)
  ctx.fillStyle = local ? '#ffb739' : '#fc4b1c'
  ctx.fillRect(175, 5, 135, 86)
  ctx.fillStyle = '#fffbe4'
  ctx.font = 'bold 40px sans-serif'
  ctx.fillText(
    local ? '各駅停車' : special ? '中央特快' : '快 速',
    242,
    51,
    124,
  )
  ctx.fillText(local ? '中央・総武線' : '中央線', 408, 51, 182)
  ctx.font = 'bold 23px sans-serif'
  ctx.fillText(local ? 'Local' : special ? 'Special Rapid' : 'Rapid', 242, 79)
  ctx.fillText(local ? 'Chuo-Sobu Line' : 'Chuo Line', 408, 79)
  ctx.fillStyle = '#10111c'
  for (let i = 0; i < 512; i += 4) ctx.fillRect(i, 0, 1, 96)
  for (let j = 0; j < 96; j += 4) ctx.fillRect(0, j, 512, 1)
  ctx.fillStyle = '#41474a'
  ctx.fillRect(0, 112, 512, 144)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 45px sans-serif'
  for (let i = 0; i < 12; i++)
    ctx.fillText(String(i + 1), 32 + 64 * (i % 8), 160 + 64 * Math.floor(i / 8))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// 駅と同じ夕方の光。映り込むホームの梁と照明は反射方向から求め、列車が動いても駅側に残す。
function surface(map: T.Texture, glass: boolean) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: glass,
    forceSinglePass: true,
    depthWrite: !glass,
    uniforms: { board: { value: map } },
    vertexShader: `
      attribute vec4 paint;
      attribute vec2 leaf;
      varying vec4 finish;
      varying vec3 p,car;
      varying vec2 uvBoard;
      varying float pocket;
      void main(){
        mat4 world=modelMatrix*instanceMatrix;
        vec3 moved=position;
        // 最後尾は車体が反転している。ホームを向いた面だけを動かす。
        float fraction=position.z*instanceMatrix[2].z*instanceColor.b>0.?abs(instanceColor.b):0.;
        moved.x+=leaf.x*.652*fraction;
        pocket=(moved.x-leaf.y)*leaf.x;
        p=(world*vec4(moved,1.)).xyz;
        car=position;
        finish=paint;
        if(paint.a==7.)finish=vec4(instanceColor.g>0.?vec3(1.,.005,.001):paint.rgb,3.);
        int k=gl_VertexID%4;
        vec2 st=vec2(k==1||k==2?1.:0.,k>=2?1.:0.);
        float number=instanceColor.r;
        uvBoard=paint.a==6.?(vec2(mod(number,8.),1.-floor(number/8.))+.06+.88*st)*vec2(.125,.25):
          vec2(.01+.98*st.x,.63+.36*st.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D board;
      uniform samplerCube bridgeMap;
      ${shadeGLSL}
      varying vec4 finish;
      varying vec3 p,car;
      varying vec2 uvBoard;
      varying float pocket;
      float band(float x,float width){return exp2(-x*x/(width*width));}
      float grain(vec2 p){
        vec3 q=fract(p.xyx*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z)-.5;
      }
      void main(){
        if(pocket>.656)discard;
        vec3 v=normalize(cameraPosition-p);
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        vec3 r=reflect(-v,n);
        float dist=length(cameraPosition-p);
        float edge=pow(1.-clamp(dot(n,v),0.,1.),4.);
        float bridge=covered(p);
        float openSky=1.-bridge;
        float sun=max(0.,dot(n,normalize(vec3(-1.,.24,-.15))))*openSky;
        vec3 fill=vec3(.51,.63,.83)*(.57+.34*n.y+.12*n.z)+vec3(1.,.89,.73)*.22;
        fill+=vec3(1.,.62,.29)*(.17*openSky+1.25*sun);
        vec3 color=finish.rgb*fill;
        float opacity=1.;
        float mat=round(finish.a);
        float along=abs(car.z);
        bool lining=along>1.38 && n.z*car.z<-.8 && p.y>0.;
        if(lining && (mat==1. || (mat==0. && finish.r>.5))) {
          color=vec3(.41,.42,.38)*(.53+.36*smoothstep(.05,1.84,p.y));
        }else if(mat==1. || mat==4.){
          float h=r.y/max(.16,length(r.xz));
          float bend=sin(car.x*3.4+car.y)*.009+sin(car.x*14.)*.003;
          h+=bend;
          float ray=p.x+r.x*5./max(.2,abs(r.z));
          float post=abs(mod(ray+4.,8.)-4.);
          float stripe=band(h-(4.1-p.y)*(.24*abs(r.z)+.14*abs(r.x)),.012+.016*abs(mat-4.));
          float horizon=h-.021*sin(ray*1.4);
          float skyline=smoothstep(-.04,-.01,horizon)*(1.-smoothstep(.07,.085,horizon));
          float column=abs(mod(ray+1.1,2.2)-1.1);
          float reflection=skyline*band(column,.63);
          float beam=abs(mod(p.x+r.x*(4.1-p.y)/max(.02,r.y)+1.,2.)-1.);
          float shade=.54+.46*smoothstep(.05,.095,beam);
          vec3 sky=mix(vec3(.065,.082,.096),vec3(.34,.48,.62),smoothstep(-.18,.2,h));
          sky*=1.-.8*smoothstep(.12,.14,h)*openSky;
          sky*=mix(1.,shade,smoothstep(.03,.22,h));
          sky+=vec3(1.,.91,.74)*band(post,.16)*.41;
          sky+=vec3(1.,.69,.38)*pow(max(0.,-r.x),16.)*openSky;
          sky+=vec3(1.,.95,.8)*stripe*(.58+.52*openSky);
          sky*=1.-.52*band(post,.27);
          sky+=vec3(.25,.34,.38)*reflection;
          sky*=1.-.34*band(abs(h)-.098,.018);
          vec3 reflected=textureLod(bridgeMap,vec3(r.x,r.y+.015*sin(car.x*8.),abs(r.z)),mat==4.?1.38:2.38).rgb;
          float windowVariation=grain(vec2(floor(car.x/2.25),floor(p.z)));
          sky=mix(sky,reflected*.69+vec3(.64,.62,.52)*stripe*.55+vec3(.01),bridge*.95);
          if(mat==4.){
            opacity=clamp(.67+.21*edge+.18*bridge+.16*windowVariation,.53,.965);
            color=finish.rgb*.32+sky*(.104+.28*edge);
            if(along<1.3){
              float wires=band(h+.03*r.z,.003)+band(h-.056+.03*r.z,.004);
              color+=vec3(.045,.087,.11)*smoothstep(1.05,2.,p.y);
              color*=1.-.37*wires;
              opacity=.82;
            }
            color+=vec3(.44,.51,.55)*stripe*.43;
          }else{
            float brush=grain(floor(vec2(car.x*4.,car.y*480.)));
            float streak=.64+.22*smoothstep(-.15,.58,p.y)+.08*brush;
            streak*=.88-.24*smoothstep(1.48,2.36,p.y)+.16*band(p.y-.75,.115);
            streak*=1.-.26*band(abs(car.x)-9.8,.29);
            color*=streak;
            if(along>1.36){
              float door=1.-smoothstep(1.424,1.439,along);
              color*=1.-.18*door;
              color*=1.-.21*band(p.y-2.059,.09);
              color+=vec3(.17,.14,.096)*band(p.y-.335,.021);
            }
            color+=sky*(.26+.33*edge+.09*brush);
          }
        }else if(mat==2.){
          color=finish.rgb*vec3(.98,.96,.87)*(.52+.38*smoothstep(.05,1.9,p.y)+.19*n.y);
        }else if(mat==3.) color=finish.rgb*2.6;
        else if(mat>=5.) color=texture2D(board,uvBoard).rgb*(mat==5.?2.1:.7);
        else {
          color*=.38+.62*smoothstep(-.78,.24,p.y);
          if(abs(car.z)>1.36)color*=.71+.21*band(p.y-.57,.18)+.09*sin(car.x*1.4);
        }
        if(mat<2.){
          float spot=band(abs(mod(p.x+4.,8.)-4.),1.67);
          color*=.68+.28*spot+.2*n.y;
          if(p.y<0.)color*=.68;
          if(along>1.32 && mat==0. && finish.r>.8)
            color+=vec3(.092,.054,.018)*band(p.y-.43,.032);
          color+=vec3(.73,.8,.86)*edge*.035;
        }
        if(mat==4.)color*=mix(1.,.53,bridge);
        else if(mat==2.)color*=mix(1.,.63,bridge);
        else if(mat!=3.&&mat<5.){
          color*=mix(1.,concourseShadow(p),.89);
          color+=vec3(.054,.05,.042)*bridge*band(p.y-1.7,.68);
        }
        // 西の上屋の蛍光管と、明るいタイルの照り返し。車両の帯にも同じ光を当てる。
        if(p.x< -35. && p.z<9. && p.z> -29. && p.y>-.36 && p.y<3.618){
          float stop=smoothstep(-130.,-119.,p.x)*(1.-smoothstep(-39.,-35.,p.x));
          float line=abs(mod(p.x+.657+1.845,3.69)-1.845);
          float tube=.456+.542*band(line,1.365);
          float face=abs(n.z);
          float reflected=band(p.y-1.772-r.y*.493,.056)+band(p.y-.427,.093);
          if(mat==1.) color+=vec3(.998,.957,.839)*stop*face*(.174+.178*tube+.164*reflected);
          if(mat==4.) color+=vec3(.141,.163,.176)*stop*tube*face;
          if(mat==0. && finish.r>.55 && finish.g<.41){
            color+=stop*face*vec3(.26,.186,.023)*(.686+tube*.533);
          }
        }
        float fog=1.-exp(-dist*dist*.000034);
        color=mix(color,mix(vec3(.32,.394,.535),vec3(.811,.433,.218),smoothstep(.4,1.,v.x)),fog);
        gl_FragColor=vec4(color,opacity);
        #include <colorspace_fragment>
      }
    `,
  })
}

// 四隅を丸めた開口。外板からゴム、ガラスまで少しずつ奥へ落とす。
function windowPanel(
  shell: Body,
  glass: Body,
  s: number,
  left: number,
  right: number,
  bottom: number,
  top: number,
  w: number,
  h: number,
  y: number,
  door = false,
) {
  const x = (left + right) / 2
  const z = door ? 1.417 : 1.44
  const radius = Math.min(w * 0.16, 0.135)
  const rect = (dx: number, dy: number, depth: number): Point => [
    x + dx,
    y + dy,
    s * depth,
  ]
  const arc = (i: number, inset: number, depth: number) => {
    const corner = Math.floor(i / 4)
    const a = ((corner + (i % 4) / 3) * Math.PI) / 2
    return rect(
      (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius) +
        (radius - inset) * Math.cos(a),
      (corner < 2 ? 1 : -1) * (h / 2 - radius) + (radius - inset) * Math.sin(a),
      depth,
    )
  }
  const outer = (i: number): Point => [
    i < 4 || i >= 12 ? right : left,
    i < 8 ? top : bottom,
    z * s,
  ]
  for (let i = 0; i < 16; i++) {
    const j = (i + 1) % 16
    const a = arc(i, 0, z),
      b = arc(j, 0, z)
    const c = arc(i, 0.015, z + 0.009),
      d = arc(j, 0.015, z + 0.009)
    const e = arc(i, 0.041, z - 0.025),
      f = arc(j, 0.041, z - 0.025)
    shell.quad(a, b, outer(j), outer(i), steel, metal)
    shell.quad(a, b, d, c, trim, metal)
    shell.quad(c, d, f, e, seal)
    if (i > 0 && i < 15)
      glass.quad(arc(0, 0.041, z - 0.025), e, f, f, 0x123132, pane)
  }
}

function flank(
  shell: Body,
  glass: Body,
  s: number,
  local: boolean,
  cab: boolean,
  deck: boolean,
) {
  const { box, quad } = shell
  const line = local ? 0xffd40a : 0xf56112
  const side = (
    a: number,
    b: number,
    y: number,
    h: number,
    color: number,
    z = 1.44,
    finish = metal,
    base = z,
  ) => {
    const l: Point = [a, y, s * base],
      r: Point = [b, y, s * base]
    quad(l, r, [b, y + h, s * z], [a, y + h, s * z], color, finish)
  }
  const bottom = (a: number, b: number, z = 1.44) => {
    side(a, b, -0.13, 0.47, steel, z - 0.01, metal, z - 0.08)
    side(a, b, 0.34, 0.36, line, z, 0, z - 0.01)
    side(a, b, 0.7, 0.035, trim, z)
    side(a, b, -0.13, 0.025, frame, z - 0.075, 0, z - 0.079)
  }
  const end = cab ? 9.23 : 9.8
  const edge = deck ? 2.94 : 2.37
  function door(x: number, crew = false) {
    const half = crew ? 0.36 : 0.68
    const a = x - half,
      b = x + half
    for (const dx of [a, b]) {
      box(dx, 1.034, s * 1.404, 0.043, 2.073, 0.092, frame)
      box(dx, 1.034, s * 1.448, 0.012, 2.073, 0.003, trim, metal)
    }
    box(x, 0.008, s * 1.38, half * 2, 0.046, 0.135, trim, metal)
    box(x, 2.047, s * 1.426, half * 2, 0.044, 0.042, seal)
    if (crew) {
      bottom(a, b, 1.417)
      windowPanel(shell, glass, s, a, b, 0.735, 2.03, 0.51, 0.85, 1.48, true)
      box(x - 0.26, 0.95, s * 1.432, 0.024, 0.18, 0.035, trim, metal)
    } else {
      for (const k of sides) {
        shell.leaf(k, x)
        glass.leaf(k, x)
        const l = x + k * 0.328 - 0.318,
          r = l + 0.636
        bottom(l, r, 1.417)
        windowPanel(shell, glass, s, l, r, 0.735, 2.03, 0.436, 0.97, 1.35, true)
        side(l + 0.23, l + 0.405, 1.5, 0.113, 0xf0efe0, 1.398, inside)
        side(l + 0.24, l + 0.395, 1.57, 0.03, 0x458682, 1.399, inside)
        for (let row = 0; row < 3; row++) {
          side(
            l + 0.25,
            l + 0.382 - row * 0.018,
            1.551 - row * 0.018,
            0.006,
            0x525853,
            1.399,
            inside,
          )
        }
        side(l + 0.08, l + 0.56, 0.038, 0.022, trim, 1.378)
        side(l + 0.177, l + 0.46, 0.093, 0.007, frame, 1.386)
        side(l + 0.177, l + 0.46, 0.102, 0.007, trim, 1.387)
        box(x + k * 0.006, 1.015, s * 1.379, 0.012, 2.026, 0.088, seal)
        box(x + k * 0.019, 1.371, s * 1.419, 0.009, 1.258, 0.005, trim, metal)
      }
      shell.leaf(0)
      glass.leaf(0)
      box(x, 0.014, s * 1.448, 1.27, 0.014, 0.003, 0xeaba39)
    }
  }
  function bay(a: number, b: number, wide = false) {
    bottom(a, b)
    windowPanel(
      shell,
      glass,
      s,
      a,
      b,
      0.735,
      2.065,
      wide ? 2.56 : Math.min(1.1, b - a - 0.18),
      1.07,
      1.34,
    )
    if (wide) box((a + b) / 2, 1.34, 1.415 * s, 0.043, 1.008, 0.039, seal)
  }
  if (deck) {
    for (const k of sides) {
      const x = k * 7.32
      door(x)
      bay(Math.min(8 * k, 9.8 * k), Math.max(8 * k, 9.8 * k))
      side(x - 0.68, x + 0.68, 2.065, 0.875, steel)
      side(
        Math.min(8 * k, 9.8 * k),
        Math.max(8 * k, 9.8 * k),
        2.065,
        0.875,
        steel,
      )
    }
    side(-6.64, 6.64, -0.6, 0.5, steel, 1.44, metal, 1.24)
    side(-6.64, 6.64, 0.8, 0.13, steel)
    side(-6.64, 6.64, 0.93, 0.7, line, 1.44, 0)
    side(-6.64, 6.64, 1.63, 0.11, steel)
    for (let j = 0; j < 7; j++) {
      const a = -6.64 + (13.28 * j) / 7,
        b = -6.64 + (13.28 * (j + 1)) / 7
      windowPanel(shell, glass, s, a, b, -0.1, 0.8, 1.78, 0.84, 0.35)
      windowPanel(shell, glass, s, a, b, 1.74, edge, 1.78, 0.94, 2.26)
    }
  } else {
    const first = cab ? -7.16 : -6.75
    const last = first + 13.5
    bay(-9.8, first - 0.68)
    for (let i = 0; i < 4; i++) {
      const x = first + 4.5 * i
      door(x)
      if (i < 3) bay(x + 0.68, x + 3.82, true)
    }
    if (cab) {
      bay(last + 0.68, 7.86)
      door(8.22, true)
      bottom(8.58, end)
      windowPanel(shell, glass, s, 8.58, end, 0.735, 2.065, 0.53, 0.68, 1.65)
    } else bay(last + 0.68, end)
    side(-9.8, end, 2.065, 0.043, steel)
    side(-9.8, end, 2.108, 0.18, line, 1.44, 0)
    side(-9.8, end, 2.288, 0.082, steel)
    box(
      cab ? -0.285 : 0,
      2.363,
      s * 1.44,
      19.58 - (cab ? 0.57 : 0),
      0.035,
      0.018,
      frame,
      metal,
    )
    const x = first + 6.75
    side(x - 0.45, x + 0.45, 2.093, 0.208, seal, 1.445, 0)
    side(x - 0.415 * s, x + 0.415 * s, 2.112, 0.166, 0, 1.447, display)
    box(x + 1.09, 2.19, s * 1.444, 0.094, 0.062, 0.011, 0x882e22)
  }
  const badge = deck ? -8.175 : cab ? -7.975 : -7.63
  side(badge - 0.087 * s, badge + 0.087 * s, 1.82, 0.174, 0, 1.448, plate)
}

function fittings(shell: Body, local: boolean, cab: boolean, deck: boolean) {
  const { box, quad } = shell
  const ceiling = deck ? 2.895 : 2.29
  box(
    cab ? -0.32 : 0,
    ceiling,
    0,
    cab ? 18.88 : 19.52,
    0.09,
    2.79,
    0xedeae1,
    inside,
  )
  for (const s of sides) {
    for (let i = 0; i < (cab ? 9 : 10); i++)
      box(
        -8.82 + i * 1.96,
        ceiling - 0.07,
        s * 0.63,
        1.89,
        0.036,
        0.126,
        0xfff8df,
        lamp,
      )
    if (deck) {
      box(0, 1.28, s * 0.62, 13.2, 0.044, 0.107, 0xffefcc, lamp)
      for (const y of [-0.51, 1.42]) {
        for (let i = 0; i < 13; i++) {
          const x = i - 6
          for (const z of [0.55, 1.04]) {
            box(x, y + 0.4, s * z, 0.49, 0.123, 0.46, 0x575677, inside)
            box(
              x - 0.24,
              y + 0.76,
              s * z,
              0.114,
              0.81,
              0.46,
              0x47445b,
              inside,
              0.115,
            )
            box(
              x - 0.274,
              y + 1.064,
              s * z,
              0.12,
              0.19,
              0.312,
              0xf0eadc,
              inside,
              0.115,
            )
          }
          box(x, y + 0.48, s * 0.296, 0.45, 0.076, 0.048, frame, inside)
        }
      }
      continue
    }
    for (const end of sides) {
      if (end > 0 && cab) continue
      const x = end < 0 && cab ? -8.794 : end * 8.72
      const w = end < 0 && cab ? 1.52 : 1.72
      box(x, 0.3, s * 1.12, w, 0.22, 0.47, frame, inside)
      box(x, 0.435, s * 1.12, w, 0.11, 0.51, 0x476381, inside)
      box(x, 0.684, s * 1.296, w, 0.459, 0.112, 0x526f92, inside)
      box(x - (end * w) / 2, 0.574, s * 1.13, 0.042, 1.076, 0.512, trim, inside)
      box(
        x - (end * w) / 2,
        1.428,
        s * 0.868,
        0.036,
        1.182,
        0.036,
        0xf2b245,
        inside,
      )
    }
    const seat = local ? 0x9d3455 : 0xb04a25
    box(
      cab ? -0.9 : 0,
      2.025,
      s * 0.77,
      cab ? 17.4 : 19.2,
      0.031,
      0.031,
      steel,
      metal,
    )
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 4.5 - (cab ? 0.41 : 0)
      box(x, 0.246, s * 1.16, 3.02, 0.29, 0.44, frame, inside)
      box(x, 0.67, s * 1.336, 3.04, 0.48, 0.105, seat, inside)
      for (let k = -3; k <= 3; k++) {
        const dx = x + k * 0.43
        box(dx, 0.429, s * 1.12, 0.419, 0.121, 0.501, seat, inside)
        box(
          dx,
          0.738,
          s * 1.278,
          0.419,
          0.468,
          0.067,
          k % 2 === 0 ? seat : local ? 0xb34262 : 0xc25833,
          inside,
        )
        const strap = (
          x: number,
          y: number,
          w: number,
          h: number,
          angle: number,
        ) => {
          const u = (Math.cos(angle) * w) / 2,
            v = (Math.sin(angle) * w) / 2
          const r = (Math.cos(angle) * h) / 2,
            t = (Math.sin(angle) * h) / 2
          quad(
            [x - u + t, y - v - r, s * 0.77],
            [x + u + t, y + v - r, s * 0.77],
            [x + u - t, y + v + r, s * 0.77],
            [x - u - t, y - v + r, s * 0.77],
            trim,
            inside,
          )
        }
        strap(dx, 1.91, 0.026, 0.245, 0)
        for (const m of sides)
          strap(dx + 0.029 * m, 1.741, 0.018, 0.127, 0.49 * m)
        strap(dx, 1.687, 0.121, 0.022, 0)
      }
      for (const k of sides) {
        box(x + 1.53 * k, 0.61, s * 1.12, 0.042, 0.96, 0.52, trim, inside)
        box(x + 1.53 * k, 1.42, s * 0.865, 0.032, 1.22, 0.032, 0xffb435, inside)
        box(x + 0.64 * k, 1.26, s * 0.824, 0.024, 1.53, 0.024, steel, metal)
      }
      box(x, 1.83, s * 1.156, 3.13, 0.032, 0.452, steel, metal)
      box(x, 1.85, s * 0.924, 3.13, 0.045, 0.04, trim, inside)
    }
  }
  if (deck) {
    box(0, -0.555, 0, 13.28, 0.09, 2.52, frame)
    box(0, 1.36, 0, 13.28, 0.118, 2.86, 0x8a8079, inside)
    for (const s of sides) {
      box(s * 8.22, -0.06, 0, 3.16, 0.12, 2.76, frame)
      box(s * 6.61, 1.23, 0, 0.06, 3.51, 2.84, 0xb0a79b, inside)
    }
  } else
    box(
      cab ? -0.29 : 0,
      -0.062,
      0,
      cab ? 19 : 19.58,
      0.124,
      2.7,
      0x6a7071,
      inside,
    )
}

function cabFace(shell: Body, glass: Body, local: boolean) {
  const { quad, box } = shell
  const line = local ? 0xffd51a : 0xfc6518
  const width = local ? 1.266 : 1.18
  const x = (y: number) =>
    9.88 - Math.max(0, y - 0.73) * (local ? 0.035 : 0.121)
  const face = (z: number, y: number, offset = 0): Point => [
    x(y) + offset,
    y,
    z,
  ]
  function panel(
    left: number,
    right: number,
    bottom: number,
    top: number,
    color: number,
    finish = 0,
    offset = 0,
  ) {
    quad(
      face(left, bottom, offset),
      face(right, bottom, offset),
      face(right, top, offset),
      face(left, top, offset),
      color,
      finish,
    )
  }
  box(8.1, 1.1, 0, 0.095, 2.23, 2.76, 0x24292a)
  box(9.21, 2.19, 0, 0.68, 0.24, 2.44, seal)
  box(8.155, 1.44, -0.41, 0.027, 0.81, 0.55, 0x10191f)
  box(9.175, 1.037, 0.65, 0.31, 0.127, 0.84, frame)
  box(9.335, 1.067, 0.65, 0.018, 0.046, 0.34, seal)
  box(8.726, 1.29, 0.74, 0.086, 0.305, 0.444, seal)
  box(9.32, 0.85, 0, 0.7, 0.25, 2.35, seal)
  box(8.74, 0.95, 0.72, 0.24, 0.89, 0.51, frame)
  panel(width, -width, -0.13, 0.34, local ? trim : steel, metal)
  panel(width, -width, 0.34, 0.7, local ? line : trim, local ? 0 : metal)
  panel(width, -width, 0.7, 1.026, 0x111619)
  glass.quad(
    face(width, 1.026),
    face(-width, 1.026),
    face(-width, 2.04),
    face(width, 2.04),
    0x081a22,
    pane,
  )
  panel(width, -width, 2.04, 2.37, 0x101519)
  panel(0.705, -0.705, 2.105, 2.327, 0, display, 0.012)
  for (const s of sides) {
    // 側面から前面へ回り込む角。快速は帯の中央を白く抜く。
    const levels = [-0.13, 0.34, 0.7, 1.026, 2.04, 2.37]
    const corner = (y: number, t: number): Point => {
      const z = y < 0.34 ? 1.36 : y === 0.34 ? 1.43 : 1.44
      return [
        9.23 + (x(y) - 9.23) * Math.sin(t),
        y,
        s * (width + (z - width) * Math.cos(t)),
      ]
    }
    for (let i = 0; i < 5; i++) {
      const a = levels[i],
        b = levels[i + 1]
      for (let j = 0; j < 6; j++) {
        const u = (j * Math.PI) / 12,
          v = ((j + 1) * Math.PI) / 12
        quad(
          corner(a, u),
          corner(b, u),
          corner(b, v),
          corner(a, v),
          !local && i === 1 ? line : i === 0 && !local ? steel : trim,
          i === 1 && !local ? 0 : metal,
        )
      }
    }
    for (let j = 0; j < 6; j++) {
      quad(
        corner(2.37, (j * Math.PI) / 12),
        corner(2.37, ((j + 1) * Math.PI) / 12),
        [9.23, 2.37, s * 1.44],
        [9.23, 2.37, s * 1.44],
        trim,
        metal,
      )
    }
    for (let i = 0; i < 6; i++) {
      const z0 = (i * width) / 6,
        z1 = ((i + 1) * width) / 6
      const crown = (z: number) => face(s * z, 2.56 - 0.19 * (z / width) ** 2)
      quad(
        face(s * z0, 2.37),
        face(s * z1, 2.37),
        crown(z1),
        crown(z0),
        local ? trim : seal,
        metal,
      )
      quad(
        crown(z0),
        crown(z1),
        [9.23, 2.37 + 0.196 * (1 - (z1 / width) ** 2), (s * z1 * 1.44) / width],
        [9.23, 2.37 + 0.196 * (1 - (z0 / width) ** 2), (s * z0 * 1.44) / width],
        steel,
        metal,
      )
    }
    const y = local ? 0.148 : 2.21
    const z = s * (local ? 0.923 : 0.969)
    if (local) {
      panel(0.5 * s, 1.17 * s, 0.021, 0.27, steel, metal, 0.006)
      panel(0.52 * s, 1.15 * s, 0.041, 0.25, seal, 0, 0.009)
      panel(0.754 * s, 0.769 * s, 0.055, 0.236, steel, metal, 0.012)
    }
    for (const rad of [0.094, 0.067, 0.049]) {
      for (let j = 0; j < 12; j++) {
        const pt = (k: number) =>
          face(
            z + rad * Math.cos((k * Math.PI) / 6),
            y + rad * Math.sin((k * Math.PI) / 6),
            0.029 - rad * 0.16,
          )
        const center = face(z, y, 0.029 - rad * 0.16)
        quad(
          center,
          pt(j),
          pt(j + 1),
          center,
          rad > 0.08 ? frame : rad > 0.05 ? trim : 0xfff8cd,
          rad > 0.05 ? metal : headlight,
        )
      }
    }
    const pivot = s * 0.39 - 0.117
    quad(
      face(pivot, 0.969, 0.034),
      face(pivot + 0.015, 0.994, 0.034),
      face(pivot + 0.51, 1.146, 0.034),
      face(pivot + 0.51, 1.123, 0.034),
      seal,
    )
    panel(pivot + 0.77, pivot + 0.08, 1.128, 1.151, seal, 0, 0.039)
    box(9.867, -0.087, s * 0.855, 0.062, 0.048, 0.878, steel, metal)
    box(9.396, -0.32, s * 0.73, 0.314, 0.38, 0.237, frame)
    const nose = (z: number, y: number): Point => [
      9.866 + Math.min(0, y + 0.61) * 0.59 - 0.081 * z * z,
      y,
      s * z,
    ]
    quad(
      nose(0.72, -0.34),
      nose(1.296, -0.34),
      nose(1.247, -0.794),
      nose(0.337, -0.794),
      trim,
      metal,
    )
    quad(
      nose(1.296, -0.34),
      [9.16, -0.34, s * 1.31],
      [9.16, -0.754, s * 1.25],
      nose(1.247, -0.794),
      steel,
      metal,
    )
  }
  if (local) {
    box(9.79, -0.687, 0, 0.13, 0.205, 0.98, trim, metal)
    for (const s of sides)
      box(9.733, -0.376, s * 0.805, 0.134, 0.357, 0.228, trim, metal)
  } else {
    for (const y of [-0.439, -0.517])
      quad(
        [9.8, y, 0.927],
        [9.77, y, 1.107],
        [9.77, y - 0.03, 1.107],
        [9.8, y - 0.03, 0.927],
        seal,
      )
  }
  box(9.215, -0.409, 0, 0.56, 0.528, 2.28, seal)
  box(9.746, -0.704, 0, 0.084, 0.17, 0.86, seal)
  box(9.788, -0.272, 0, 0.39, 0.19, 0.204, frame, metal)
  box(9.94, -0.268, 0, 0.12, 0.248, 0.302, 0x292c2e)
  box(9.996, -0.268, 0, 0.008, 0.14, 0.178, seal)
  box(8.82, 2.678, 0, 0.062, 0.285, 0.06, steel, metal)
}

function chassis(shell: Body, cab: boolean, deck: boolean) {
  const { box, quad } = shell
  for (const s of sides) {
    if (!cab || s < 0) {
      box(
        s * 9.766,
        deck ? 1.415 : 1.119,
        0,
        0.068,
        deck ? 3.074 : 2.488,
        2.794,
        steel,
        metal,
      )
      for (const side of sides) {
        box(s * 9.815, 1.049, side * 1.306, 0.087, 2.201, 0.146, frame)
        box(s * 9.886, 1.049, side * 1.299, 0.065, 2.186, 0.122, seal)
      }
      box(s * 9.9, 1.042, 0, 0.2, 2.18, 1.434, seal)
      for (let i = 0; i < 4; i++)
        box(s * (9.825 + i * 0.05), 1.04, 0, 0.021, 2.219, 1.47, frame)
      box(s * 9.76, -0.278, 0, 0.48, 0.175, 0.36, frame)
    }
    const x = s * 6.97
    box(x, -0.305, 0, 3.41, 0.31, 1.93, seal)
    for (const k of sides) {
      const axis = x + k * 1.05
      box(axis, -0.487, 0, 0.127, 0.134, 2.11, frame)
      for (const m of sides) {
        const rim = (i: number, r: number, z: number): Point => [
          axis + Math.cos((i * Math.PI) / 8) * r,
          -0.47 + Math.sin((i * Math.PI) / 8) * r,
          m * z,
        ]
        for (let i = 0; i < 16; i++) {
          for (const [a, b, z, w, c, finish] of [
            [0.41, 0.41, 0.469, 0.609, steel, metal],
            [0.41, 0.344, 0.609, 0.61, frame, 0],
            [0.344, 0, 0.61, 0.632, seal, 0],
          ]) {
            quad(
              rim(i, a, z),
              rim(i + 1, a, z),
              rim(i + 1, b, w),
              rim(i, b, w),
              c,
              finish,
            )
          }
        }
        box(axis, -0.469, m * 1.054, 0.266, 0.229, 0.14, frame)
        box(axis, -0.469, m * 1.132, 0.151, 0.163, 0.026, 0x616361, metal)
        for (const j of sides)
          box(axis + j * 0.16, -0.358, m * 1.008, 0.06, 0.324, 0.116, 0x33383a)
      }
      box(x, -0.354, k, 2.74, 0.155, 0.157, 0x343b42)
      for (let j = 0; j < 4; j++)
        box(x, -0.163 - j * 0.057, k * 1.069, 0.46, 0.04, 0.197, frame)
      if (!deck) {
        box(s * 2.53, -0.384, k * 0.694, 4.64, 0.462, 0.89, 0x323537)
        for (let i = 0; i < 7; i++) {
          const dx = s * (0.454 + i * 0.68)
          box(
            dx,
            -0.395,
            k * 1.144,
            0.641,
            0.432,
            0.071,
            i % 3 === 1 ? 0x373a3c : 0x555656,
          )
          if (i % 3 === 1)
            for (let j = 0; j < 5; j++)
              box(dx, -0.271 - j * 0.06, k * 1.183, 0.54, 0.028, 0.018, seal)
          else box(dx, -0.258, k * 1.187, 0.1, 0.03, 0.02, steel)
        }
      }
    }
  }
  const y = deck ? 2.94 : 2.37
  const roof = (i: number, x: number): Point => [
    x,
    y + 0.196 * (1 - (i / 6) ** 2),
    i * 0.24,
  ]
  for (let i = -6; i < 6; i++) {
    const x = cab ? 9.23 : 9.8
    for (const end of sides) {
      if (cab && end > 0) continue
      const edge = end * 9.8
      quad(
        roof(i, edge),
        roof(i + 1, edge),
        [edge, y - 0.018, (i + 1) * 0.24],
        [edge, y - 0.018, i * 0.24],
        steel,
        metal,
      )
    }
    quad(
      roof(i, -9.8),
      roof(i + 1, -9.8),
      roof(i + 1, x),
      roof(i, x),
      0x72777b,
      metal,
    )
  }
  for (const s of sides) {
    const x = deck ? s * 8.174 : s * 1.21
    box(x, y + 0.26, 0, 2.413, 0.24, 1.71, 0x757d81, metal)
    box(x, y + 0.39, 0, 2.28, 0.027, 1.534, frame)
    for (let i = -8; i <= 8; i++)
      box(x + i * 0.131, y + 0.408, 0, 0.07, 0.018, 1.47, 0x86898d)
  }
}

function pantograph(shell: Body) {
  const { box } = shell
  box(5.7, 2.61, 0, 1.82, 0.164, 1.34, frame)
  for (const s of sides) {
    box(6.32, 2.675, s * 0.32, 0.151, 0.146, 0.12, steel)
    box(5.6, 3.061, s * 0.32, 1.65, 0.059, 0.062, frame, 0, -0.49)
    box(5.62, 3.788, s * 0.32, 1.65, 0.041, 0.042, frame, 0, 0.42)
    box(6.346 + s * 0.098, 4.17, 0, 0.053, 0.058, 1.81, frame)
  }
  box(6.33, 4.12, 0, 0.293, 0.074, 0.98, seal)
}

export function trainModel(local: boolean, special = false): T.Group {
  const train = new T.Group()
  const count = local ? 10 : 12
  const map = indicators(local, special)
  const solid = surface(map, false)
  const glass = surface(map, true)
  function add(shape: Body, material: T.Material, cars: number[]) {
    const mesh = new T.InstancedMesh(shape.geometry(), material, cars.length)
    cars.forEach((car, i) => {
      const centre = (count + 1 - 2 * car) * 10
      const matrix = new T.Matrix4()
      if (car === count) matrix.makeRotationY(Math.PI)
      mesh.setMatrixAt(i, matrix.setPosition(centre, 0, 0))
      // 同じ形の先頭車を両端で使うため、号車の添字と尾灯の切り替えを渡す。
      mesh.setColorAt(i, new T.Color(car - 1, car === count ? 1 : 0, 0))
    })
    if (cars[0] === 1) mesh.name = 'cab'
    train.add(mesh)
  }
  function build(cars: number[], cab = false, deck = false) {
    const shell = body(),
      windows = body()
    for (const s of sides) flank(shell, windows, s, local, cab, deck)
    fittings(shell, local, cab, deck)
    chassis(shell, cab, deck)
    if (cab) cabFace(shell, windows, local)
    add(shell, solid, cars)
    add(windows, glass, cars)
  }
  build([1, count], true)
  build(local ? [2, 3, 4, 5, 6, 7, 8, 9] : [2, 3, 6, 7, 8, 9, 10, 11])
  if (!local) build([4, 5], false, true)
  const collector = body()
  pantograph(collector)
  add(collector, solid, local ? [2, 5, 8] : [2, 6, 10])
  return train
}

// 号車の並びを維持したまま、折り返しと上下線で前照灯と尾灯を交換する。
export function headlights(group: T.Group, east: boolean) {
  for (const mesh of group.children) {
    if (
      mesh.name !== 'cab' ||
      !(mesh instanceof T.InstancedMesh) ||
      !mesh.instanceColor
    )
      continue
    mesh.instanceColor.setY(0, east ? 0 : 1)
    mesh.instanceColor.setY(1, east ? 1 : 0)
    mesh.instanceColor.needsUpdate = true
  }
}

// 車体と窓の両方を同じ量だけ動かす。B 成分の符号が開く側、絶対値が開き具合。
export function slideDoors(train: T.Group, amount: number) {
  for (const mesh of train.children) {
    if (!(mesh instanceof T.InstancedMesh) || !mesh.instanceColor) continue
    for (let i = 0; i < mesh.count; i++) mesh.instanceColor.setZ(i, amount)
    mesh.instanceColor.needsUpdate = true
  }
}
