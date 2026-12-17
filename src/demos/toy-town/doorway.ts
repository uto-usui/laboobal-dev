import * as T from 'three'

// 外と内で同じ部品と描画先を使い回す。二つの絵が要るのは戸口を通る間だけ。
export function doorway(renderer: T.WebGLRenderer) {
  const outside = new T.WebGLRenderTarget(1, 1)
  const inside = new T.WebGLRenderTarget(1, 1)
  const camera = new T.Camera()
  const scene = new T.Scene()
  const uniforms = {
    exterior: { value: outside.texture },
    interior: { value: inside.texture },
    size: { value: new T.Vector2() },
    center: { value: new T.Vector2() },
    progress: { value: 0 },
    reduced: { value: false },
  }
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec2 vUv;
     void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
      fragmentShader: `varying vec2 vUv;
     uniform sampler2D exterior,interior;
     uniform float progress;
     uniform bool reduced;
     uniform vec2 center,size;
     void main(){
       float t=smoothstep(0.0,1.0,progress);
       vec3 town=texture2D(exterior,vUv).rgb;
       vec3 room=texture2D(interior,vUv).rgb;
       float reveal=t;
       if(!reduced){
          vec2 halfSize=mix(vec2(0.02,0.03),vec2(0.68),t)*size;
          vec2 q=abs((vUv-center)*size)-halfSize+0.045;
          float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-0.045;
          reveal=1.0-smoothstep(-0.012,0.012,d);
          town*=1.0-0.69*t;
       }
       gl_FragColor=vec4(mix(town,room,reveal),1.0);
       #include <colorspace_fragment>
     }`,
    }),
  )
  quad.frustumCulled = false
  scene.add(quad)
  return (
    progress: number,
    reduced: boolean,
    drawOutside: () => T.Vector3,
    drawInside: () => void,
  ) => {
    const dims = renderer.getDrawingBufferSize(uniforms.size.value)
    outside.setSize(dims.x, dims.y)
    inside.setSize(dims.x, dims.y)
    dims.divideScalar(Math.min(dims.x, dims.y))
    renderer.setRenderTarget(outside)
    const point = drawOutside()
    uniforms.center.value.set(point.x * 0.5 + 0.5, point.y * 0.5 + 0.5)
    renderer.setRenderTarget(inside)
    drawInside()
    renderer.setRenderTarget(null)
    uniforms.progress.value = progress
    uniforms.reduced.value = reduced
    renderer.render(scene, camera)
  }
}
