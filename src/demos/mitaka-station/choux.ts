import * as T from 'three'

// 皮がふくらんだ山と割れ目を同じ座標で作り、割れたところに薄い生地の色を残す。
export function choux() {
  const g = new T.SphereGeometry(1, 28, 19)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const folds =
      Math.sin(6 * x + 2 * z + Math.sin(6 * y)) +
      0.8 * Math.cos(7 * z - 3 * y) +
      0.55 * Math.sin(8 * y + 5 * x)
    const crack = Math.exp(-8 * folds * folds)
    const bump = Math.sin(19 * x - 9 * z) * Math.sin(17 * y + 8 * z)
    const r = 0.49 + 0.043 * Math.abs(folds) - 0.059 * crack + 0.038 * bump
    const waist = 1 - 0.14 * y * y - 0.09 * y
    p.setXYZ(
      i,
      x * r * waist,
      Math.max(-0.38, y * r + 0.02 * bump),
      z * r * waist,
    )
    uv.setXY(i, crack, y)
  }
  g.computeVertexNormals()
  return g
}

export const bakedShell = `
  vec2 q=p.xy+vec2(.43,.86)*p.z;
  float crumb=hash(floor(q*824.));
  float spot=hash(floor(q*273.));
  float closeUp=1.-smoothstep(.001,.005,length(fwidth(p)));
  float crust=mix(.5,.53*crumb+.47*spot,closeUp);
  float blister=sin(p.y*461.+4.*sin(117.*p.z))*sin(392.*p.z+cos(154.*p.x));
  float pale=smoothstep(.22,.89,st.x+.71*(crust-.5)+.25*blister*closeUp);
  vec3 dough=mix(tint,vec3(1.,.62,.24),pale);
  float light=.49+.81*max(0.,dot(N,normalize(vec3(-.42,.91,.23))));
  float bottom=smoothstep(-.77,.34,st.y);
  vec3 color=dough*light*(.36+.97*bottom)*(.27+1.51*crust+.23*blister*closeUp);
  color+=vec3(.51,.38,.21)*smoothstep(.75,.93,crust)*bottom;
  gl_FragColor=vec4(color,1.);
`
