import * as T from 'three'

// 順に糸の間隔 (mm)、毛羽の反射、細かい折りじわの深さ、糸の濃淡。
// 色を替える乗客の上着は、同じ材質名でも型紙ごとに生地が異なる。
export const yarn: Record<string, T.Vector4> = {
  woven: new T.Vector4(0.94, 0.014, 0.45, 0.12),
  wool: new T.Vector4(1.25, 0.026, 0.24, 0.15),
  nylon: new T.Vector4(0.72, 0.007, 0.88, 0.09),
  denim: new T.Vector4(1.64, 0.013, 0.56, 0.19),
  knit: new T.Vector4(2.58, 0.038, 0.21, 0.19),
}

export function textile(part: string, material: string) {
  switch (material) {
    case 'Shell':
      if (part === 'blouson') return 'nylon'
      if (part === 'knit' || part === 'cardigan') return 'knit'
      if (part === 'blouse' || part === 'tee') return 'woven'
      return 'wool'
    case 'Nylon':
      return 'nylon'
    case 'Ivory':
    case 'OatKnit':
      return 'knit'
    case 'Indigo':
    case 'Canvas':
    case 'Chambray':
    case 'BagCloth':
      return 'denim'
    case 'Wool':
    case 'Tweed':
    case 'Crepe':
      return 'wool'
    case 'Jersey':
    case 'Poplin':
    case 'Cotton':
    case 'Lining':
    case 'Chino':
    case 'WaistCloth':
    case 'Topstitch':
      return 'woven'
  }
}

// 三角形ごとに陰を付けると四角い斑点が残る。隣の面がこちらへ折れる角度を
// 縫い合わせた状態で頂点に集め、谷に入る間接光の量を決める。
function valleys(geometry: T.BufferGeometry) {
  const index = geometry.index
  if (!index || geometry.hasAttribute('foldShade')) return
  const { position, normal } = geometry.attributes
  const amount = new Float32Array(position.count)
  const counts = new Uint16Array(position.count)
  const edge = new T.Vector3(),
    n = new T.Vector3(),
    p = new T.Vector3()
  for (let i = 0; i < index.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index.getX(i + j),
        b = index.getX(i + ((j + 1) % 3))
      edge
        .fromBufferAttribute(position, b)
        .sub(p.fromBufferAttribute(position, a))
        .normalize()
      const bend = n
        .fromBufferAttribute(normal, a)
        .sub(p.fromBufferAttribute(normal, b))
      const shade = Math.max(0, edge.dot(bend))
      amount[a] += shade
      amount[b] += shade
      counts[a]++
      counts[b]++
    }
  }
  for (let i = 0; i < amount.length; i++)
    amount[i] = T.MathUtils.smoothstep(
      amount[i] / Math.max(1, counts[i]),
      0.018,
      0.29,
    )
  geometry.setAttribute('foldShade', new T.BufferAttribute(amount, 1))
}

const vary =
  'varying vec2 weaveUv; varying vec3 panelPoint; varying float occlusion;\n'
export const wrinkles = `
float ridge(float t) {
  return exp(-t*t);
}
// 光に当たる山と、すぐ隣に落ちる短い陰。
float pleat(float t) {
  return ridge(t)-.76*ridge((t-.98)*1.41);
}
float threadNoise(vec2 point){
  vec3 p=fract(point.xyx*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z)-.5;
}
float slub(vec2 p){
  vec2 f=fract(p), i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(threadNoise(i),threadNoise(i+vec2(1.,0.)),f.x),
             mix(threadNoise(i+vec2(0.,1.)),threadNoise(i+vec2(1.)),f.x),f.y);
}
// しわを付ける前の UV と形を使い、腕を振っても柄と縫い目を同じ点に残す。
float wrinkles(vec3 p) {
  float x=abs(p.x);
  float hip=p.y-1050.;
  float sleeve=smoothstep(143.,202.,x);
  float inside=smoothstep(-16.,87.,p.z);
  float bend=hip-27.*sin(.031*p.x+.028*p.z)-.53*(x-186.);
  float elbow=ridge((hip-21.)/108.);
  float ruffle=pleat(bend/6.)+.66*pleat((bend+28.+.34*p.z)/5.3)
    -.43*pleat((bend-41.-.27*p.z)/4.);
  float tension=hip+29.+.65*x+18.*sin(.019*p.x)-.3*p.z;
  float side=pleat(tension/6.2)-.69*pleat((tension+26.+.41*p.x)/5.);
  float yoke=p.y-1273.+14.*sin(p.x*.019)+.47*x;
  float back=pleat(yoke/8.4)+.6*pleat((yoke-51.+.37*p.x)/4.3);
  float trunk=ridge((x-107.)/69.)*(side+back*(1.-inside));
  float leg=pleat((p.y-476.-.26*x-.53*p.z)/8.7)
          -.67*pleat((p.y-495.-.42*x+.49*p.z)/4.7);
  float cloth=mix(trunk,elbow*ruffle,sleeve)+.58*leg;
  // 斜めの短い折れを重ね、同じ間隔で裾を一周する線を作らない。
  vec2 q=vec2(p.x+.33*p.z,p.y+.71*p.z);
  float warp=slub(.039*q);
  float weave=slub(q*vec2(.047,.153)+vec2(.8,warp));
  return cloth+.55*warp+.43*weave;
}
`
const thread = `
uniform vec4 yarn;${wrinkles}`

export function fabric(mesh: T.SkinnedMesh, mat: T.MeshStandardMaterial) {
  const [, part] = mesh.name.split('__')
  const kind = textile(part, mat.name)
  if (!kind) return
  valleys(mesh.geometry)
  const shade = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => `cloth-${kind}-${key}`
  mat.onBeforeCompile = (program, renderer) => {
    shade.call(mat, program, renderer)
    program.uniforms.yarn = { value: yarn[kind] }
    const vertex = `${vary}attribute float foldShade;\n`
    program.vertexShader =
      vertex +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nweaveUv=uv*160.;panelPoint=position*1000.;occlusion=foldShade;',
      )
    program.fragmentShader =
      vary +
      thread +
      program.fragmentShader
        .replace(
          '#include <lights_physical_fragment>',
          `
        vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
        float mm=1000.*max(length(px),length(py));
        // 織り目が一画素より細くなれば、糸を束ねたときの濃淡だけを残す。
        vec2 row=weaveUv/yarn.x;
        float fine=1.-smoothstep(.23,.71,max(fwidth(row.x),fwidth(row.y)));
        float strand=slub(row*vec2(.25,.081));
        vec2 t=6.2831853*row;
        float twill=${kind === 'knit' ? 'cos(t.x+.85*sin(t.y))*.6+.4*sin(t.y+1.5*cos(t.x))' : kind === 'denim' ? 'cos(t.x+.62*t.y+.52*strand)' : '.53*sin(t.x)+.47*sin(t.y)'};
        float nap=(twill*fine+.86*strand*(1.-smoothstep(1.9,4.8,mm)))*yarn.w;
        float fold=wrinkles(panelPoint)*yarn.z;
        // 法線には画面微分を含まない高さを使う。糸の濃淡は投影後の幅で調整する。
        float height=fold*.00105;
        vec3 r1=cross(py,normal),r2=cross(normal,px);
        float det=dot(px,r1);
        vec3 slope=(r1*dFdx(height)+r2*dFdy(height))*sign(det)/max(abs(det),1e-10);
        slope*=min(1.,.56/max(length(slope),1e-4));
        normal=normalize(normal-slope*(1.-smoothstep(2.6,7.5,mm)));
        diffuseColor.rgb*=max(.56,1.+nap+.115*fold-.19*occlusion);
        roughnessFactor=clamp(roughnessFactor-.28*nap-.042*fold+.096*occlusion,.50,.96);
        #include <lights_physical_fragment>
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        #if NUM_HEMI_LIGHTS > 0
          vec3 facing=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
          float edge=1.-clamp(dot(facing,normal),0.,1.);
          float pile=edge*edge*(.35+.65*edge);
          float sky=dot(normal,hemisphereLights[0].direction);
          float fuzz=yarn.y*(.21+.79*pile)*(.71+.29*sky)*(1.-.57*occlusion);
          outgoingLight+=hemisphereLights[0].skyColor*fuzz*(.69+.31*sqrt(max(diffuseColor.rgb,vec3(0.))));
        #endif
        #include <opaque_fragment>
      `,
        )
  }
}
