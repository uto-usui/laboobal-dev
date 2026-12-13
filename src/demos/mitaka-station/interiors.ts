import * as T from 'three'
import type { Box } from './boxes'
import { height, type Block } from './layout'

// 店内の見通しを残すため、手前のガラスには淡い反射だけを描く。
export function glassFronts(scene: T.Scene, cube: T.IUniform) {
  const geometry = new T.PlaneGeometry()
  const material = new T.ShaderMaterial({
    uniforms: { room: cube },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 p;
      varying vec2 st;
      void main(){
        st=uv;
        p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform samplerCube room;
      varying vec3 p;
      varying vec2 st;
      void main(){
        vec3 view=normalize(cameraPosition-p);
        vec3 r=reflect(-view,vec3(-1.,0.,0.));
        vec3 tint=textureLod(room,r,1.82).rgb;
        float rim=1.-smoothstep(.0,.012,min(st.x,1.-st.x));
        vec3 color=tint*vec3(.8,1.,1.1)+vec3(.01,.02,.019)+rim*.14;
        gl_FragColor=vec4(color,.105+.36*pow(1.-abs(view.x),3.)+rim*.28);
      }`,
  })
  for (const z of [-10.5, 10.5]) {
    for (let i = -4; i <= 4; i++) {
      const glass = new T.Mesh(geometry, material)
      glass.position.set(7.275, height + 1.426, z + i)
      glass.rotation.y = -Math.PI / 2
      glass.scale.set(0.99, 2.79, 1)
      scene.add(glass)
    }
  }
}

export function interior(b: Block, box: Box) {
  const floor = height
  const counter = b.x - 3.7
  const cafe = b.z > 0
  const wood = cafe ? 0x634333 : 0x704829
  box(b.x, floor + 0.009, b.z, b.w, 0.018, b.d, 0x69544b)
  box(b.x, floor + 2.969, b.z, b.w, 0.171, b.d, 0x342b28)
  box(b.x + 5.29, floor + 1.6, b.z, 0.25, 3.19, b.d, 0x271f1c)
  for (const s of [-1, 1]) {
    box(7.74, 7.44, b.z + s * 1.42, 0.36, 2.85, 0.21, wood)
    box(7.45, 7.42, b.z + s * 1.39, 0.072, 2.83, 0.046, 0x44362d)
    box(7.39, 7.44, b.z + s * 0.9, 0.07, 2.85, 0.061, 0x393730)
    box(7.26, 7.22, b.z + s * 0.16, 0.055, 0.76, 0.048, 0xb2b6ae, 0, 0, 'post')
    for (let i = 0; i < 3; i++) {
      const x = 11 + i * 2.4,
        z = b.z + 2.64 * s
      box(x, 7.04, z, 0.47, 2.04, 2.93, wood)
      for (let j = 0; j < 4; j++) {
        const y = 6.36 + j * 0.46
        box(x - 0.28, y, z, 0.42, 0.041, 2.93, 0xad8263)
        for (let k = 0; k < 11; k++) {
          const tone = [
            0xc1ad97, 0x573b28, 0x533e39, 0x774e38, 0xb56d37, 0x49717b,
          ][(i * 7 + j * 3 + k * 5) % 6]
          box(
            x - 0.28,
            y + 0.155,
            z - 1.29 + k * 0.258,
            0.19,
            0.247,
            0.17,
            tone,
          )
        }
      }
    }
  }
  for (const x of [9, 12, 15, 17]) {
    for (const s of [-1, 1]) {
      box(
        x,
        floor + 2.85,
        b.z + s * 1.32,
        0.276,
        0.07,
        0.276,
        0x785138,
        0,
        0,
        'post',
      )
      box(
        x,
        floor + 2.81,
        b.z + s * 1.32,
        0.16,
        0.037,
        0.16,
        0xffcf84,
        0,
        0,
        'post',
      )
    }
  }
  for (let i = -4; i <= 4; i += 2) {
    const z = b.z + i * 0.82
    box(counter, 8.61, z, 0.017, 0.55, 0.017, 0x2c302e)
    box(counter, 8.304, z, 0.38, 0.221, 0.38, 0x2e2a29, 0, 0, 'post')
    box(counter, 8.185, z, 0.33, 0.037, 0.33, 0xffce7b, 0, 0, 'post')
    if (!cafe && i !== 0) continue
    box(counter, 6.553, z, 0.76, 1.056, 1.64, wood)
    box(counter, 7.108, z, 0.88, 0.112, 1.66, 0xce9d6b)
    box(counter - 0.15, 7.21, z, 0.123, 0.18, 0.082, 0xe4d5bb, 0, 0, 'post')
    box(counter - 0.225, 7.14, z, 0.215, 0.027, 0.214, 0xe4d5bb, 0, 0, 'post')
    if (i === 0) {
      box(counter + 0.05, 7.35, z + 0.31, 0.086, 0.42, 0.347, 0x202325, 0, 0.16)
      box(counter - 0.01, 7.38, z + 0.31, 0.012, 0.23, 0.287, 0x66848d)
    }
  }
  box(16.56, 7.16, b.z, 0.69, 2.32, 6.7, wood)
  for (let i = 0; i < 4; i++) {
    box(16.13, 6.47 + i * 0.47, b.z, 0.35, 0.043, 6.71, 0xaa7859)
    for (let k = -14; k <= 14; k++)
      box(
        16.11,
        6.65 + i * 0.47,
        b.z + 0.22 * k,
        0.19,
        0.31,
        0.16,
        k % 3 === 0 ? 0xcf996b : 0x646059,
      )
  }
}
