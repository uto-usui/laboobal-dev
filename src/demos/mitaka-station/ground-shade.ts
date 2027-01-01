import * as T from 'three'
import { height } from './layout'
import { inMirror, transient } from './reflection'

const span = 18
const size = 768

// 天井全体が光る駅では、人の影は一方向に伸びず、足元ほど濃く腰の高さほど広くぼける。
// 床下から見上げて一番低い体の部位の高さを記録し、高さごとに違う幅でぼかして床に落とす。
// keepLights: 照明まで隠すと、three は照明の数が変わったとみなし、人の材質の準備を毎コマやり直す。
// この影は照明を使わないので、残しても絵は変わらない。
export function groundShade(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  keepLights = false,
) {
  const target = new T.WebGLRenderTarget(size, size, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const half = span / 2
  const camera = new T.OrthographicCamera(-half, half, half, -half, 0, 2.1)
  camera.up.set(0, 0, 1)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      varying float level;
      void main(){
        #include <begin_vertex>
        #include <morphinstance_vertex>
        #include <morphtarget_vertex>
        #include <skinbase_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        level=max(0.,-mvPosition.z-.06);
      }`,
    fragmentShader: /* glsl */ `
      varying float level;
      void main(){
        gl_FragColor=vec4(exp(-level*17.),exp(-level*3.1),exp(-level*.95),1.);
      }`,
  })
  const people = new WeakSet<T.Object3D>()
  const isPerson = (root: T.Object3D) => {
    if (people.has(root)) return true
    let found = false
    root.traverse((node) => {
      found ||= node instanceof T.SkinnedMesh
    })
    if (found) people.add(root)
    return found
  }
  const area = { value: new T.Vector4(0, 0, span, -100) }
  const clear = new T.Color()
  return {
    texture: target.texture,
    area,
    draw(center: T.Vector3) {
      const floor = center.y > height - 0.5 ? height : center.y < 0.5 ? 0 : NaN
      // 階段の途中では足の下に水平な床がない。
      if (Number.isNaN(floor)) {
        area.value.w = -100
        return
      }
      // 画素の区切りに合わせて動かし、歩いても影の縁が揺れないようにする。
      const step = (span / size) * 32
      const x = Math.round(center.x / step) * step
      const z = Math.round(center.z / step) * step
      area.value.set(x, z, span, floor)
      camera.position.set(x, floor - 0.06, z)
      camera.lookAt(x, floor + 1, z)
      const hidden: T.Object3D[] = []
      const toggles: ((active: boolean) => void)[] = []
      for (const child of scene.children) {
        if (!child.visible || (keepLights && child instanceof T.Light)) continue
        if (transient.has(child) && isPerson(child)) {
          const toggle = inMirror.get(child)
          if (toggle) {
            toggle(true)
            toggles.push(toggle)
          }
        } else {
          child.visible = false
          hidden.push(child)
        }
      }
      const override = scene.overrideMaterial
      const alpha = renderer.getClearAlpha()
      renderer.getClearColor(clear)
      try {
        scene.overrideMaterial = material
        renderer.setClearColor(0, 0)
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
      } finally {
        renderer.setClearColor(clear, alpha)
        scene.overrideMaterial = override
        for (const toggle of toggles) toggle(false)
        for (const child of hidden) child.visible = true
      }
    },
  }
}

export const groundShadeGLSL = /* glsl */ `
  uniform sampler2D groundMap;
  uniform vec4 groundArea;
  vec4 groundTap(vec2 uv,float lod){
    // ミップの四角い継ぎ目が出ないよう、同じ段を半画素ずらして重ねる。
    float d=exp2(lod)*.5/768.;
    return .25*(textureLod(groundMap,uv+vec2(d,d*.4),lod)+textureLod(groundMap,uv+vec2(-d*.4,d),lod)
      +textureLod(groundMap,uv+vec2(-d,-d*.4),lod)+textureLod(groundMap,uv+vec2(d*.4,-d),lod));
  }
  float underPeople(vec3 world){
    float above=world.y-groundArea.w;
    // 点字ブロックまでを床とみなす。靴底は暗くしない。
    float ground=1.-smoothstep(.012,.022,abs(above));
    if(ground==0.)return 1.;
    vec2 uv=(world.xz-groundArea.xy)/groundArea.z;
    float inside=1.-smoothstep(.44,.5,max(abs(uv.x),abs(uv.y)));
    if(inside==0.)return 1.;
    uv+=.5;
    float sole=groundTap(uv,1.1).r;
    float shin=groundTap(uv,3.3).g;
    float body=.6*groundTap(uv,4.6).b+.4*groundTap(uv,5.7).b;
    float light=(1.-.72*min(1.,sole*1.25))*(1.-.62*min(1.,shin*1.5))*(1.-.66*min(1.,body*1.35));
    return mix(1.,light,inside*ground);
  }
`
