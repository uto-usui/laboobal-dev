import * as T from 'three'
import {
  beltSpeed,
  pitch,
  railSpacing,
  treadWidth,
  type BeltPath,
} from './belt'
import { escalator, height, ramps } from './layout'
import { entrance, upperBelt } from './atrium-layout'
import { belts } from './temporal'

// 本体は上端を原点に +X へ下る。乗り場の平板の下に、折り返した段が戻る空間を残す。
function machine(
  scene: T.Object3D,
  path: BeltPath,
  top: number,
  z: number,
  sign: number,
  bottom: number,
  up: boolean,
) {
  const root = new T.Group()
  root.rotation.y = sign < 0 ? Math.PI : 0
  root.position.set(top, bottom, z)
  scene.add(root)
  const { span, rise, length } = path
  const motion = { value: 0 }
  const matrix = new T.Object3D()
  const boxes: { matrix: T.Matrix4; color: number; kind: number }[] = []
  function place(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    matrix.position.set(x, y, z)
    matrix.rotation.z = angle
    matrix.scale.set(w, h, d)
    matrix.updateMatrix()
    return matrix.matrix
  }
  function panel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    angle = 0,
    kind = 0,
  ) {
    boxes.push({ matrix: place(x, y, z, w, h, d, angle).clone(), color, kind })
  }
  const edge = railSpacing / 2
  for (const s of [-1, 1]) {
    const x = s === 1 ? span : 0,
      y = s === 1 ? 0 : rise
    panel(x + s * 0.48, y + 0.007, 0, 0.968, 0.023, 1.15, 0x949fa4, 0, 2)
    panel(x + s * 0.034, y + 0.022, 0, 0.104, 0.021, 1.004, 0xe9ad30, 0, 3)
    for (const k of [-1, 1]) {
      panel(x + s * 0.414, y + 0.011, k * 0.646, 0.85, 0.026, 0.167, 0x737c81)
      panel(x + s * 0.441, y + 0.033, k * 0.495, 0.88, 0.022, 0.022, 0xdfb145)
    }
  }
  // 小口を丸めた欄干を2本。床側の幅木とガラス、押縁で反射の幅を分ける。
  const handrail = new T.BufferGeometry()
  const xyz: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const radius = 0.345,
    extra = 0.14,
    sides = 12
  const points: { x: number; y: number; a: number; d: number }[] = []
  const arc = Math.PI * radius
  const rim = length + 2 * extra
  for (const back of [false, true]) {
    const begin = back ? rim + arc : 0
    for (let i = 0; i <= 110; i++) {
      const d = (rim * i) / 110
      const t = path.floor((back ? rim - d : d) - extra)
      points.push({
        x: t.x,
        y: t.y + 0.96 - (back ? radius * 2 : 0),
        a: t.angle - (back ? Math.PI : 0),
        d: begin + d,
      })
    }
    for (let i = 1; i < 24; i++) {
      const a = (Math.PI * i) / 24
      points.push({
        x: back
          ? -extra - radius * Math.sin(a)
          : span + extra + radius * Math.sin(a),
        y:
          (back ? rise : 0) +
          0.96 -
          radius +
          (back ? -1 : 1) * radius * Math.cos(a),
        a: -a - (back ? Math.PI : 0),
        d: begin + rim + radius * a,
      })
    }
  }
  points.push({ ...points[0], d: 2 * (rim + arc) })
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    for (let j = 0; j < sides; j++) {
      const v = (2 * Math.PI * j) / sides
      const n = Math.cos(v),
        w = Math.sin(v),
        dx = -Math.sin(p.a) * n,
        dy = Math.cos(p.a) * n
      xyz.push(p.x + 0.036 * dx, p.y + 0.036 * dy, 0.052 * w)
      normals.push(dx, dy, w)
      uv.push(p.d, j / sides)
      if (i) {
        const a = sides * (i - 1) + j,
          b = sides * (i - 1) + ((j + 1) % sides)
        indices.push(a, b, b + sides, a, b + sides, a + sides)
      }
    }
  }
  handrail.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  handrail.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  handrail.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  handrail.setIndex(indices)
  const rubber = new T.ShaderMaterial({
    uniforms: { shift: motion },
    vertexShader: `
   varying vec3 N,P;
   varying float axis;
   void main(){
    axis=uv.x;
    P=(modelMatrix*vec4(position,1.)).xyz;
    N=mat3(modelMatrix)*normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
   }`,
    fragmentShader: `
   uniform float shift;
   varying vec3 N,P;
   varying float axis;
   void main(){
    vec3 eye=normalize(cameraPosition-P);
    vec3 r=reflect(-eye,normalize(N));
    float strip=smoothstep(.66,1.,r.y);
    float u=axis+shift;
    float joint=abs(fract(u/1.2)-.5);
    float mark=1.-smoothstep(.005,.009+fwidth(u)*.25,joint);
    float grain=sin(u*130.)*.002*(1.-smoothstep(.003,.02,fwidth(u)));
    vec3 c=vec3(.017,.022,.027)+grain+vec3(.13,.124,.11)*strip+vec3(.05,.07,.073)*max(r.z,0.);
    gl_FragColor=vec4(c+mark*vec3(.27,.28,.24),1.);
   }`,
  })
  for (const side of [-1, 1]) {
    const rail = new T.Mesh(handrail, rubber)
    rail.position.z = side * edge
    root.add(rail)
    const u = side * edge
    const shell = new T.Shape()
    // 輪郭に沿う化粧板。両端の半円だけ細分し、踏段側に手すりの下端を隠す。
    shell.moveTo(-extra, rise + 0.91)
    for (let i = 0; i <= 80; i++) {
      const p = path.floor((length * i) / 80)
      shell.lineTo(p.x, p.y + 0.91)
    }
    shell.lineTo(span + extra, 0.91)
    shell.absarc(span + extra, 0.615, 0.295, Math.PI / 2, -Math.PI / 2, true)
    for (let i = 80; i >= 0; i--) {
      const p = path.floor((length * i) / 80)
      shell.lineTo(p.x, p.y + 0.2)
    }
    shell.lineTo(-extra, rise + 0.32)
    shell.absarc(-extra, rise + 0.615, 0.295, -Math.PI / 2, Math.PI / 2, true)
    const pane = new T.Mesh(
      new T.ExtrudeGeometry(shell, {
        depth: 0.054,
        bevelEnabled: false,
        curveSegments: 18,
      }),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: `
          varying vec3 world;
          void main(){
            world=(modelMatrix*vec4(position,1.)).xyz;
            gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
          }`,
        fragmentShader: `
          varying vec3 world;
          void main(){
            vec3 eye=normalize(cameraPosition-world);
            float edge=pow(1.-clamp(abs(eye.z),0.,1.),3.);
            float shine=smoothstep(.88,1.,cos(9.*eye.y+world.x*.32));
            vec3 glass=vec3(.22,.32,.30)+.06*eye.y+.11*shine+.085*edge;
            // 4階行きの黒い欄干は透明な側板の向こうに見える。
            float atrium=${bottom > 0 ? '1.' : '0.'};
            gl_FragColor=vec4(glass+atrium*(vec3(.29,.258,.22)+.14*shine),mix(.48,.26,atrium)+.4*edge);
          }`,
      }),
    )
    pane.position.z = u - 0.027
    root.add(pane)
    for (const end of [0, 1]) {
      const x = end ? span : 0,
        y = end ? 0 : rise
      panel(x, y + 0.146, u, 0.39, 0.29, 0.14, 0x657078)
      panel(x, y + 0.321, u, 0.394, 0.034, 0.159, 0xabb5b5)
      panel(
        x + (end ? 1 : -1) * 0.204,
        y + 0.165,
        u,
        0.018,
        0.036,
        0.09,
        up === !!end ? 0x64d695 : 0xe96647,
      )
    }
  }
  // 可視部の曲率が変わる所で分割し、金属の縁と幅木を途切れなくつなぐ。
  const divisions = Math.ceil(length / 0.15)
  for (let i = 0; i < divisions; i++) {
    const a = path.floor((i * length) / divisions),
      b = path.floor(((i + 1) * length) / divisions)
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2,
      slope = Math.atan2(b.y - a.y, b.x - a.x)
    const w = length / divisions + 0.002
    if (y > 0.19)
      panel(
        x,
        y * 0.5 - 0.104,
        0,
        b.x - a.x + 0.001,
        y - 0.166,
        1.61,
        0xd4d0c6,
        0,
        4,
      )
    for (const side of [-1, 1]) {
      panel(
        x,
        y - 0.115,
        side * 0.789,
        w,
        0.43,
        0.083,
        bottom > 0 ? 0x272329 : 0x667374,
        slope,
      )
      panel(x, y + 0.013, side * 0.54, w, 0.42, 0.074, 0x51585b, slope)
      panel(
        x,
        y + 0.158,
        side * 0.69,
        w,
        0.135,
        0.29,
        bottom > 0 ? 0x332e32 : 0x85918f,
        slope,
      )
      panel(x, y + 0.24, side * edge, w, 0.16, 0.095, 0x536366, slope)
      panel(x, y + 0.89, side * edge, w, 0.055, 0.093, 0x708183, slope)
      panel(x, y + 0.224, side * 0.563, w, 0.016, 0.052, 0xc5ceca, slope)
    }
  }
  const geo = new T.BoxGeometry()
  const kind = new Float32Array(boxes.length + path.count)
  geo.setAttribute('part', new T.InstancedBufferAttribute(kind, 1))
  const mat = new T.ShaderMaterial({
    vertexShader: `
    attribute float part;
    flat varying float kind;
    varying vec3 p,local,tint,n;
    void main(){
     kind=part;local=position;tint=instanceColor;
     vec4 m=instanceMatrix*vec4(position,1.);
     p=m.xyz;
     n=normalize(mat3(instanceMatrix)*normal);
     gl_Position=projectionMatrix*modelViewMatrix*m;
    }`,
    fragmentShader: `
    flat varying float kind;
    varying vec3 p,local,tint,n;
    float ribs(float u){
     float aa=fwidth(u);
     return (1.-smoothstep(.21,.64,aa))*(.5+.5*cos(6.283185*u));
    }
    void main(){
     vec3 color=tint*(.57+.32*n.y+.09*n.x+.06*n.z);
     float along=p.x;
     float glint=pow(.5+.5*sin(3.2*along+.4),5.);
     float light=.74+.19*smoothstep(.0,1.,p.y)+.065*glint;
     if(kind==1.){
       // くし板より奥の折り返しは床下の点検空間に隠れる。
       if(p.x<-.01||p.x>${span + 0.01})discard;
       float edge=abs(local.z);
       float groove=ribs(local.z*110.);
       float border=max(smoothstep(.475,.48,edge),smoothstep(.438,.445,local.x));
       vec3 graphite=vec3(.079,.093,.106)*(.51+.56*max(0.,n.y)+.34*glint);
       color=mix(graphite,vec3(1.,.56,.029),border*max(0.,n.y));
       color*=1.13-.51*groove;
       color*=1.-.34*smoothstep(.43,.505,edge);
     }else if(kind==2.){
       color*=.87+.29*ribs(p.z*95.)+.21*glint;
       color*=1.-.44*smoothstep(.49,.5,abs(local.x));
     }else if(kind==3.){
       float tooth=abs(fract(p.z*110.)-.5);
       float slot=1.-smoothstep(.08,.11+fwidth(tooth),tooth);
       color*=.86+.24*ribs(p.z*110.)-.68*slot*smoothstep(.14,.43,abs(local.x));
     }else if(kind==4.){
       float joint=abs(fract(p.x/.91)-.5);
       color*=.75+.2*smoothstep(.0,.42,p.y)-.29*(1.-smoothstep(.002,.007+fwidth(joint),joint));
     }else{
       color+=vec3(.109,.12,.115)*glint*(.35+.65*abs(n.y));
     }
     gl_FragColor=vec4(color*light,1.);
    }`,
  })
  const mesh = new T.InstancedMesh(geo, mat, kind.length)
  const color = new T.Color()
  boxes.forEach((b, i) => {
    mesh.setMatrixAt(i, b.matrix)
    mesh.setColorAt(i, color.setHex(b.color))
    kind[i] = b.kind
  })
  for (let i = boxes.length; i < kind.length; i++) {
    mesh.setColorAt(i, color.setHex(0x595f65))
    kind[i] = 1
  }
  root.add(mesh)
  const belt = { x: top, y: bottom, z, sign, path, travel: 0 }
  belts.push(belt)
  return (time: number) => {
    motion.value = (up ? 1 : -1) * time * beltSpeed
    belt.travel = -motion.value
    for (let i = 0; i < path.count; i++) {
      const p = path.chain(i * pitch - motion.value)
      mesh.setMatrixAt(
        boxes.length + i,
        place(p.x, p.y - 0.107, 0, pitch - 0.001, 0.22, treadWidth, p.angle),
      )
    }
    mesh.instanceMatrix.clearUpdateRanges()
    mesh.instanceMatrix.addUpdateRange(boxes.length * 16, path.count * 16)
    mesh.instanceMatrix.needsUpdate = true
  }
}

export function escalators(scene: T.Scene) {
  const units = ramps
    .filter((r) => r.belt)
    .map((r) => machine(scene, escalator, r.top, r.z, r.sign, 0, true))
  return (time: number) => {
    for (const update of units) update(time)
  }
}

export function upperEscalators(scene: T.Object3D) {
  const units = [-1, 1].map((side) =>
    machine(
      scene,
      upperBelt,
      entrance.x + upperBelt.span,
      entrance.z + entrance.distance * 0.5 * side,
      -1,
      height,
      side === -1,
    ),
  )
  return (time: number) => {
    for (const update of units) update(time)
  }
}
