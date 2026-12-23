import * as T from 'three'

// 同じ仕込みでも衣の角は一切れずつ違う。頂点の順に依存しない凹凸で面の継ぎ目を閉じる。
function cut(power: number, crust: number) {
  const geo = new T.IcosahedronGeometry(1, 2)
  const p = geo.attributes.position
  const squash = (v: number) => Math.sign(v) * Math.abs(v) ** power
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const r =
      0.466 +
      crust *
        (Math.sin(27 * x + 15 * z) * Math.sin(19 * y + 24 * z) +
          0.44 * Math.sin(7 * x - 13 * y))
    p.setXYZ(
      i,
      r * squash(x) + 0.044 * y,
      Math.max(-0.445, r * squash(y)),
      r * squash(z) + 0.073 * x * y,
    )
  }
  geo.computeVertexNormals()
  return geo
}

// 薄い成形容器の断面。底とふたは同じ角丸の外周で合わせ、ふたの縁だけ外に張り出す。
function shell(lid: boolean) {
  const rings = lid
    ? [
        [0, 0.994],
        [0.048, 1],
        [0.084, 0.992],
        [0.107, 0.953],
        [0.74, 0.902],
        [0.873, 0.882],
        [0.956, 0.849],
        [1, 0.811],
        [1, 0.774],
        [0.968, 0.753],
      ]
    : [
        [0, 0.846],
        [0.12, 0.877],
        [0.81, 0.97],
        [0.853, 1],
        [1, 1],
        [1, 0.937],
        [0.29, 0.862],
      ]
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const count = 24
  for (const [j, [h, size]] of rings.entries()) {
    for (let i = 0; i <= count; i++) {
      const corner = Math.floor(i / 6) % 4
      const t = ((corner + (i % 6) / 5) * Math.PI) / 2
      const x =
        (corner === 0 || corner === 3 ? 0.428 : -0.428) + 0.072 * Math.cos(t)
      const z = (corner < 2 ? 0.413 : -0.413) + 0.087 * Math.sin(t)
      xyz.push(x * size, h, z * size)
      uv.push(i / count, h)
      const a = j * (count + 1) + i
      if (i && j)
        indices.push(a - count - 2, a - 1, a, a - count - 2, a, a - count - 1)
    }
  }
  const last = xyz.length / 3 - 1
  for (let i = 1; i < count - 1; i++) {
    indices.push(last - count, last - i, last - i - 1)
    if (!lid) indices.push(0, i, i + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export const deliShapes = {
  crisp: () => cut(0.685, 0.095),
  slice: () => cut(0.337, 0.034),
  mince: () => cut(0.837, 0.042),
  dish: () => shell(false),
  lid: () => shell(true),
}

// 天井の列をふたの上面と肩に映し、型の細い縦筋を側面だけに残す。
export const lidLight = `
 vec3 env=textureLod(room,r,1.82).rgb;
 vec2 hit=p.xz+r.xz*1.7/max(.16,r.y);
 float strip=abs(fract(hit.x*.83+hit.y*.21)-.5);
 float rail=(1.-smoothstep(.016,.075,strip))*smoothstep(.03,.26,r.y);
 float rib=abs(fract((p.x+p.z)*201.)-.5);
 float fold=(1.-smoothstep(.04,.22,rib))*(1.-smoothstep(.001,.004,length(fwidth(p))));
 float side=1.-smoothstep(.25,.84,N.y);
 float seam=1.-smoothstep(.085,.14,st.y);
 float ridge=smoothstep(.68,.98,st.y)*side;
 float lip=smoothstep(.972,.993,st.y);
 float gloss=.052+.41*edge+.83*rail+side*fold*.20+.68*seam+.56*ridge+.64*lip;
 vec3 lit=vec3(.17,.195,.205)+min(env,vec3(1.25))*.52+vec3(1.25,1.17,1.06)*gloss;
 gl_FragColor=vec4(lit,clamp(.043+.21*gloss+.075*edge+.085*seam,.04,.52));
`

export const roastLight = `
 float grain=hash(floor((p.xy+p.z*vec2(.39,1.14))*572.));
 float roast=hash(floor((p.xz+p.y*vec2(1.31,.64))*182.));
 // 焦げ目は細かい油の粒の上に数 mm のまだらを重ねる。
 float blister=sin(412.*p.x+2.6*sin(p.z*74.)+p.y*87.)*sin(251.*p.z+1.2*cos(p.x*101.));
 float charred=smoothstep(.38,.83,.31*roast+.17*grain+.48*blister);
 float detail=1.-smoothstep(.002,.007,length(fwidth(p)));
 grain=mix(.5,grain,detail);
 roast=mix(.5,roast,detail);
 float light=.45+.87*max(0.,dot(N,normalize(vec3(.23,1.,-.48))));
 float fried=float(kind==6.);
 float glint=pow(clamp(dot(r,normalize(vec3(-.4,.91,-.14))),0.,1.),19.);
 glint+=.32*pow(clamp(dot(r,normalize(vec3(.22,.82,.53))),0.,1.),9.);
 float sauce=(1.-.72*fried)*(.63+.62*grain);
 vec3 c=tint*light*(.72+.49*roast+(.21+.48*fried)*(grain-.5))*(1.-.74*charred);
 c+=vec3(1.,.87,.59)*sauce*(.73*glint+.046*edge+.082*max(0.,blister));
 gl_FragColor=vec4(c,1.);
`
