import * as T from 'three'
import paperUrl from './assets/lift-paper.ktx2?url'
import { passengerDecoder } from './people/decoder'
import { blocks, height } from './layout'

// 掲示とポケットの紙は自作の図柄。案内、枠の内側、チラシで同じ一枚を使う。
export function liftPaper(scene: T.Group, room: T.IUniform) {
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    gloss: number[] = []
  function put(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    side: boolean,
    u: number,
    v: number,
    sw: number,
    sh: number,
  ) {
    const i = vertices.length / 3
    const leaflet = sw === 72
    const n = leaflet ? 6 : 1
    for (let row = 0; row <= n; row++) {
      const b = row / n
      const curve = leaflet ? 0.012 * Math.sin(b * Math.PI) : 0
      for (const a of [0, 1]) {
        const across = w * (a - 0.5)
        vertices.push(
          x + (side ? 0 : across),
          y + h * (b - 0.5),
          z + (side ? across : curve),
        )
        uv.push(
          (u + 1 + a * (sw - 2)) / 1024,
          (v + 1 + (1 - b) * (sh - 2)) / 1024,
        )
        // 艶のある額、白いパンフレット、扉の案内を分ける。
        gloss.push(side ? 0 : leaflet ? 0.08 : 1)
      }
      if (row) {
        const k = i + row * 2
        indices.push(k - 2, k - 1, k + 1, k - 2, k + 1, k)
      }
    }
  }
  for (const b of blocks) {
    if (b.kind !== 'lift') continue
    const { x, z, w, d } = b
    const wall = x - w / 2
    if (z <= 0) {
      for (const k of [0, 1])
        put(
          x + (k - 0.5) * 0.812,
          height + 1.796,
          z + d / 2 + 0.104,
          0.745,
          0.98,
          false,
          k * 470,
          0,
          460,
          600,
        )
      for (let i = 0; i < 8; i++)
        put(
          x + (i - 3.5) * 0.191,
          height + 1.175 + 0.009 * Math.sin(i * 7.8),
          z + d / 2 + 0.136,
          0.163,
          0.198,
          false,
          396 + i * 78,
          632,
          72,
          125,
        )
    }
    put(
      wall - 0.014,
      height + 1.51,
      z + 1.035,
      0.645,
      0.976,
      true,
      0,
      620,
      360,
      400,
    )
    put(
      wall - 0.014,
      height + 1.403,
      z - 0.932,
      0.333,
      0.454,
      true,
      400,
      790,
      239,
      216,
    )
    put(
      wall + 0.004,
      height + 1.406,
      z + 0.502,
      0.055,
      0.206,
      true,
      668,
      800,
      108,
      188,
    )
    put(
      wall + 0.002,
      height + 0.962,
      z + 0.502,
      0.04,
      0.04,
      true,
      797,
      804,
      85,
      85,
    )
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  shape.setAttribute('gloss', new T.Float32BufferAttribute(gloss, 1))
  shape.setIndex(indices)
  const decoder = passengerDecoder()
  decoder
    .texture(paperUrl)
    .then((map) => {
      if (!scene.parent) {
        map.dispose()
        shape.dispose()
        return
      }
      scene.addEventListener('removed', () => map.dispose())
      map.anisotropy = 4
      scene.add(
        new T.Mesh(
          shape,
          new T.ShaderMaterial({
            uniforms: { sheet: { value: map }, room },
            vertexShader: `attribute float gloss;
        varying float polish;
        varying vec3 p;
        varying vec2 st;
        void main(){
          polish=gloss; p=position;st=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
            fragmentShader: `uniform sampler2D sheet;
        uniform samplerCube room;
        varying float polish;
        varying vec3 p;
        varying vec2 st;
        void main(){
          vec3 c=texture2D(sheet,st).rgb;
          if(polish>0.){
            vec3 r=reflect(normalize(p-cameraPosition),vec3(0.,0.,1.));
            vec3 env=min(textureLod(room,r,1.2).rgb,vec3(1.5));
            float rail=smoothstep(.968,1.,cos(9.*p.y+19.*r.y));
            c*=mix(1.41,1.08,polish);
            c+=polish*(vec3(.012,.017,.023)+env*.054+rail*.087);
          }
          gl_FragColor=vec4(c,1.);
        }`,
          }),
        ),
      )
    })
    .catch(() => shape.dispose())
    .finally(decoder.dispose)
}
