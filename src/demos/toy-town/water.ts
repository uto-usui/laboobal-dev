import * as T from 'three'
import { light, noise, scene as look } from './look'

const level = -2.25

/** 運河の水面。向こう岸の家や橋、灯りを実際に映す。 */
export function canal(scene: T.Scene) {
  const target = new T.WebGLRenderTarget(1, 1, {
    samples: 2,
    type: T.HalfFloatType,
  })
  const mirror = new T.OrthographicCamera()
  const project = new T.Matrix4()
  const uniforms = {
    ...look,
    uMirror: { value: target.texture },
    uProject: { value: project },
  }
  const geometry = new T.BufferGeometry()
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `attribute float shore; uniform mat4 uShadowMatrix,uProject;
varying vec3 vPos,vNor; varying vec4 vShade,vSeen; varying float vShore;
void main(){ vPos=position; vNor=vec3(0.0,1.0,0.0); vShore=shore;
  vShade=uShadowMatrix*vec4(position,1.0); vSeen=uProject*vec4(position,1.0);
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D uMirror; varying vec4 vSeen; varying float vShore;
${noise}
${light}
float swell(vec2 p){
  return noise(p/vec2(0.9,0.6)+vec2(uTime*0.22,-uTime*0.31),360.0)*0.6
    +noise(p/0.36-vec2(uTime*0.5,uTime*0.24),100.0)*0.4;
}
void main(){
  vec2 p=vPos.xz;
  float h=swell(p);
  vec2 slope=vec2(swell(p+vec2(0.09,0.0))-h,swell(p+vec2(0.0,0.09))-h);
  float edge=5.0-abs(vShore);
  float s=lit();
  vec2 at=vSeen.xy/vSeen.w*0.5+0.5;
  vec3 seen=texture2D(uMirror,at+slope*vec2(0.035,0.075)).rgb;
  // 岸の近くは底の砂が透け、真ん中ほど深い。
  vec3 deep=mix(vec3(0.045,0.32,0.36),vec3(0.13,0.52,0.5),smoothstep(3.4,0.2,edge+slope.x*4.0));
  vec3 body=deep*(uSunColor*(0.4+0.45*s)+uSky*0.75)*(0.9+0.55*(h-0.5));
  vec3 c=mix(body,seen,0.44+0.3*clamp(slope.y*2.5,-0.5,0.5));
  // 風下へ流れる光の筋。
  float vein=abs(noise(p/vec2(1.8,1.2)+slope*1.8+vec2(uTime*0.07,-uTime*0.05),20.0)-0.5);
  c+=(uSunColor*0.09+uSky*0.05)*s*smoothstep(0.045,0.0,vein);
  float spark=smoothstep(0.84,0.99,noise(p/vec2(0.3,0.1)+slope*3.0+vec2(uTime*0.35,uTime*0.12),360.0))
    *smoothstep(0.42,0.7,noise(p/3.0-uTime*0.09,12.0));
  c+=uSunColor*spark*s*0.42*(1.0-uNight*0.6);
  // 岸に寄せる細い泡。
  float lap=0.015+0.025*sin(uTime*1.5+p.y*1.9)+0.11*noise(p/0.6+uTime*0.12,60.0);
  float foam=1.0-smoothstep(lap,lap+0.05,edge);
  float second=smoothstep(0.05,0.0,abs(edge-lap-0.24))*step(0.45,noise(p/0.9,40.0));
  c=mix(c,uSunColor*0.42*(0.5+0.5*s)+uSky*0.72,max(foam*0.7,second*0.35));
  c+=lamps(vec3(0.0,1.0,0.0))*0.07;
  gl_FragColor=vec4(grade(c),1.0);
  #include <colorspace_fragment>
}`,
    }),
  )
  mesh.frustumCulled = false
  scene.add(mesh)
  let wet = false
  const clear = new T.Color(),
    before = new T.Color(),
    size = new T.Vector2(),
    aim = new T.Vector3()
  return {
    /** 岸の折れ線に沿って水面を張り直す。水のない一帯では何も描かない。 */
    span(shore: { x: number; z: number }[]) {
      wet = shore.length > 1
      if (!wet) return
      const pos: number[] = [],
        side: number[] = []
      for (let i = 1; i < shore.length; i++) {
        const a = shore[i - 1],
          b = shore[i]
        for (const [p, s] of [
          [a, -5],
          [b, -5],
          [b, 5],
          [a, -5],
          [b, 5],
          [a, 5],
        ] as const) {
          pos.push(p.x + s, level, p.z)
          side.push(s)
        }
      }
      geometry.dispose()
      geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geometry.setAttribute('shore', new T.Float32BufferAttribute(side, 1))
    },
    /** 水の下から見上げた街を先に描く。画面に水が入るときだけ呼ぶ。 */
    reflect(
      renderer: T.WebGLRenderer,
      camera: T.OrthographicCamera,
      center: T.Vector3,
    ) {
      mesh.visible = wet
      if (!wet) return
      renderer.getDrawingBufferSize(size).multiplyScalar(0.5).floor()
      target.setSize(size.x, size.y)
      mirror.copy(camera)
      mirror.position.y = 2 * level - camera.position.y
      mirror.layers.set(0)
      mirror.lookAt(aim.set(center.x, 2 * level - center.y, center.z))
      mirror.updateMatrixWorld()
      project.multiplyMatrices(
        mirror.projectionMatrix,
        mirror.matrixWorldInverse,
      )
      const output = renderer.getRenderTarget()
      const background = scene.background
      mesh.visible = false
      scene.background = null
      renderer.getClearColor(before)
      // 何も映らない所には、空の色が映る。
      renderer.setClearColor(
        clear.copy(uniforms.uSky.value).lerp(uniforms.uSunColor.value, 0.12),
      )
      renderer.setRenderTarget(target)
      renderer.render(scene, mirror)
      renderer.setRenderTarget(output)
      renderer.setClearColor(before)
      scene.background = background
      mesh.visible = true
      // 影の絵は今描いたものを本番でも使う。
      renderer.shadowMap.autoUpdate = false
    },
    hide() {
      mesh.visible = false
    },
  }
}
