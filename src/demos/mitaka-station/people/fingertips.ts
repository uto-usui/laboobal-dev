import * as T from 'three'

// 手首から中指までを縦、示指と小指の付け根の間を横の基準にする。
// 左右の向きをそろえると、手の大きさが変わっても腱と節の位置を共有できる。
function palm(joints: Map<string, T.Vector3>, side: 'r' | 'l') {
  const joint = (name: string) => joints.get(`${name}_${side}`)!
  const wrist = joint('hand')
  const along = joint('middle_01').clone().sub(wrist)
  const across = joint('index_01')
    .clone()
    .sub(joint('pinky_01'))
    .projectOnPlane(along.clone().normalize())
  const back = new T.Vector3().crossVectors(across, along).normalize()
  if (side === 'r') back.negate()
  along.divideScalar(along.lengthSq())
  across.divideScalar(across.lengthSq())
  return { wrist, along, across, back }
}

// 手は顔の UV の隅を共有していて、指ごとに爪を描き分けられない。
// 第一関節から指先へ向かう軸を指ごとに取り、変形前の面に爪と節の位置を記録する。
export function fingertips(
  skin: T.SkinnedMesh,
  joints: Map<string, T.Vector3>,
) {
  const { position, normal, skinIndex, skinWeight } = skin.geometry.attributes
  const bones = skin.skeleton.bones
  const surface = new T.Float32BufferAttribute(
    new Float32Array(position.count * 4),
    4,
  )
  const left = palm(joints, 'l'),
    right = palm(joints, 'r')
  const coordinates = new T.Float32BufferAttribute(
    new Float32Array(position.count * 3),
    3,
  )
  const tips = bones.map((bone) =>
    bone.name.includes('_03_') && joints.has(bone.name)
      ? {
          joint: joints.get(bone.name)!,
          direction: new T.Vector3(),
          side: new T.Vector3(),
          back: bone.name.startsWith('thumb')
            ? new T.Vector3(-0.17 * (bone.name.endsWith('_l') ? 1 : -1), 0, 1)
            : new T.Vector3(bone.name.endsWith('_l') ? 1 : -1, 0, 0.41),
          length: 0,
        }
      : null,
  )
  const point = new T.Vector3()
  const hand: number[] = []
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0.9) continue
    hand.push(i)
    const tip = tips[skinIndex.getX(i)]
    if (tip && skinWeight.getX(i) > 0.85)
      tip.direction.add(point.fromBufferAttribute(position, i).sub(tip.joint))
  }
  for (const tip of tips) {
    if (!tip) continue
    tip.direction.normalize()
    tip.side.crossVectors(tip.direction, tip.back).normalize()
    tip.back.crossVectors(tip.side, tip.direction)
  }
  for (const i of hand) {
    const tip = tips[skinIndex.getX(i)]
    if (!tip) continue
    const v = point.fromBufferAttribute(position, i).sub(tip.joint)
    tip.length = Math.max(tip.length, v.dot(tip.direction))
  }
  const n = new T.Vector3(),
    handPoint = new T.Vector3()
  for (const i of hand) {
    const id = skinIndex.getX(i)
    const p = point.fromBufferAttribute(position, i)
    n.fromBufferAttribute(normal, i)
    const tip = tips[id]
    // 手の甲の節と指の腹の折り目。関節の両側で親子の重みが入れ替わる。
    const bend = Math.max(0, 1 - 2 * Math.abs(skinWeight.getX(i) - 0.5))
    const crease = bend ** 4
    const basis = p.x > 0 ? left : right
    handPoint.subVectors(p, basis.wrist)
    coordinates.setXYZ(
      i,
      handPoint.dot(basis.across),
      handPoint.dot(basis.along),
      n.dot(basis.back),
    )
    surface.setW(i, crease)
    if (!tip || tip.length < 0.01) continue
    const delta = p.sub(tip.joint)
    const length = tip.length
    surface.setXYZ(
      i,
      delta.dot(tip.side) / (0.212 * length),
      (delta.dot(tip.direction) / length - 0.633) / 0.252,
      n.dot(tip.back),
    )
  }
  skin.geometry.setAttribute('fingertip', surface)
  skin.geometry.setAttribute('palm', coordinates)
}

const vary = 'varying vec4 finger; varying vec3 handPoint;\n'
const contours = `
  float tendon(float u,float v,float bone,float end){
    float across=(u-bone*(.54+.48*v)+.054*(1.-v))/.059;
    float along=(v-end)/.114;
    float ridge=exp(-1.5*across*across)*smoothstep(.12,.53,v)*(1.-smoothstep(end-.17,end,v));
    float joint=exp(-.226*across*across-along*along);
    return .48*ridge+joint;
  }
`

export function handMaterial(mat: T.MeshStandardMaterial) {
  const shade = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => `fingers-${key}`
  mat.onBeforeCompile = (program, renderer) => {
    shade.call(mat, program, renderer)
    program.vertexShader = `${vary}attribute vec4 fingertip; attribute vec3 palm;\n${program.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n finger=fingertip; handPoint=palm;',
    )}`
    program.fragmentShader =
      vary +
      contours +
      program.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
      if(handPoint.y>0.){
        // 肌の画像は幅の狭い UV から拾った縞だけを抑え、指先の血色は関節と一緒に動かす。
        float u=handPoint.x, v=handPoint.y;
        float distal=smoothstep(.0,.54,v);
        float back=smoothstep(.02,.81,handPoint.z);
        float crease=finger.w*smoothstep(.26,.84,v);
        float relief=back*(tendon(u,v,.36,.91)+tendon(u,v,0.,.94)
                          +tendon(u,v,-.35,.89)+tendon(u,v,-.64,.82));
        float palm=distal*smoothstep(.03,.79,-handPoint.z);
        float line=v-.826-.071*u+.27*u*u;
        float fold=exp(-line*line*2900.)+exp(-(line+.101)*(line+.101)*2800.);
        vec3 dermis=mix(diffuseColor.rgb,vec3(.62,.33,.244),.41*distal);
        dermis*=1.-palm*(.23+.11*fold);
        dermis*=mix(vec3(1.),vec3(.82,.7,.67),crease);
        dermis*=mix(vec3(1.),vec3(1.,.929,.907),distal);
        dermis*=1.+relief*vec3(.091,-.039,-.063);
        // 皮下の血色は面に沿って緩やかに変え、手のひらの付け根と指先は少し赤くする。
        float color=.61*sin(19.*u+11.*v)*cos(13.*v-2.*u)+.39*sin(31.*v+5.*sin(16.*u));
        dermis*=1.+vec3(.026,.045,.051)*distal*color;
        float edge = length(vec2(finger.x*(1.+.075*finger.y*finger.y),finger.y));
        float area = smoothstep(.23,.69,finger.z);
        float width = clamp(fwidth(edge),.05,.55);
        float nail = (1.-smoothstep(1.-width,1.+width,edge))*area;
        float rim = exp(-45.*(edge-1.)*(edge-1.))*area;
        vec3 plate = dermis * vec3(1.16,1.024,1.17) + vec3(.016,.008,.009);
        plate += vec3(.145,.123,.1)*smoothstep(.71,.91,finger.y);
        diffuseColor.rgb = mix(dermis,plate,nail)*(1.-.19*rim);
        roughnessFactor = mix(.59,.33,nail);
        // 甲の腱と指の関節の小さな起伏。指先は爪の丸みと際の溝で光を分ける。
        float height=.00129*relief-.000165*crease-.00014*fold*palm+
                     .00034*nail-.000075*rim;
        vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
        vec3 a=cross(py,nonPerturbedNormal),b=cross(nonPerturbedNormal,px);
        float determinant=dot(px,a);
        vec3 slope=(a*dFdx(height)+b*dFdy(height))*sign(determinant)/max(abs(determinant),1.e-10);
        slope*=min(1.,.46/max(.0001,length(slope)));
        float near=1.-smoothstep(.0012,.004,max(length(px),length(py)));
        normal=normalize(mix(normal,nonPerturbedNormal,.95)-slope*near);
      }
      #include <lights_physical_fragment>
      `,
      )
  }
}
