import * as T from 'three'
import { wayfinding } from './wayfinding'
import { height } from './layout'

// 窓の手前で反射した視線に合わせて店外の駅を描く。
// 平面の法線は北向き。鏡の奥には店の壁、客席、グラスがあるので、窓を近クリップ面にする。
export function windowReflection(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  type: T.TextureDataType,
  uniforms: T.ShaderMaterial['uniforms'],
) {
  const pane = 24.833
  const target = new T.WebGLRenderTarget(1, 1, {
    type,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const reflected = new T.PerspectiveCamera()
  const frame = new T.Box3(
    new T.Vector3(-10.375, 6.13, pane - 0.012),
    new T.Vector3(-2.366, 9.228, pane + 0.012),
  )
  const frustum = new T.Frustum()
  const direction = new T.Vector3()
  const plane = new T.Plane()
  const clip = new T.Vector4(),
    far = new T.Vector4()
  const matrix = uniforms.cafeProjection.value as T.Matrix4
  return () => {
    uniforms.cafeMirror.value = null
    uniforms.cafeVisible.value = false
    if (camera.position.z >= pane - 0.04) return
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (!frustum.setFromProjectionMatrix(matrix).intersectsBox(frame)) return
    const { width, height } = renderer.domElement
    target.setSize(width, height)
    reflected.position.copy(camera.position)
    reflected.position.z = pane * 2 - camera.position.z
    camera.getWorldDirection(direction)
    direction.z *= -1
    reflected.lookAt(direction.add(reflected.position))
    reflected.updateMatrixWorld()
    plane.normal.set(0, 0, -1)
    plane.constant = pane - 0.022
    plane.applyMatrix4(reflected.matrixWorldInverse)
    const { x, y, z } = plane.normal
    clip.set(x, y, z, plane.constant)
    far
      .set(Math.sign(x), Math.sign(y), 1, 1)
      .applyMatrix4(camera.projectionMatrixInverse)
    clip.multiplyScalar(2 / clip.dot(far))
    const m = reflected.projectionMatrix.copy(camera.projectionMatrix).elements
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z + 1
    m[14] = clip.w
    reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert()
    matrix.multiplyMatrices(
      reflected.projectionMatrix,
      reflected.matrixWorldInverse,
    )
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, reflected)
    } finally {
      renderer.setRenderTarget(previous)
    }
    uniforms.cafeMirror.value = target.texture
    uniforms.cafeVisible.value = true
  }
}

// 反射用の構内画像には遠くの案内が入らない。窓に映る面を仮定し、視線の反射方向で同じ案内を読む。
export function windowGlass(scene: T.Object3D, room: T.IUniform) {
  const panel = document.createElement('canvas')
  panel.width = 768
  panel.height = 156
  const c = panel.getContext('2d')!
  wayfinding(c, 'stairs-east', 19)
  c.lineWidth = 18
  c.strokeStyle = '#252525'
  c.strokeRect(0, 0, 768, 156)
  const sign = new T.CanvasTexture(panel)
  sign.colorSpace = T.SRGBColorSpace
  sign.anisotropy = 4
  const window = new T.InstancedMesh(
    new T.PlaneGeometry(2.298, 3.085),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { room, sign: { value: sign } },
      vertexShader: `varying vec3 p;
      void main(){
        vec4 point=modelMatrix*instanceMatrix*vec4(position,1.);
        p=point.xyz;
        gl_Position=projectionMatrix*viewMatrix*point;
      }`,
      fragmentShader: `
      varying vec3 p;
      uniform sampler2D sign;
      uniform samplerCube room;
      void main(){
        vec3 v=normalize(p-cameraPosition);
        vec3 r=vec3(v.xy,-v.z);
        vec2 hit=p.xy+4.85*r.xy/max(.12,v.z);
        vec2 uv=(hit-vec2(.32,9.26))/vec2(2.64,.493)+.5;
        vec3 env=textureLod(room,r,1.05).rgb;
        float glint=smoothstep(.965,1.,cos(7.6*hit.y))*smoothstep(.13,.38,v.y);
        vec3 color=.78*min(env,vec3(1.4))+vec3(.071,.119,.173)+glint*.39;
        float weight=.069+.32*pow(1.-clamp(v.z,0.,1.),2.);
        vec2 outside=abs(uv-.5);
        vec3 board=texture2D(sign,vec2(1.-uv.x,uv.y),.62).rgb;
        if(max(outside.x,outside.y)<.5){
          color=board*1.19+env*.082;
          weight+=.64;
        }
        gl_FragColor=vec4(color,weight);
      }`,
    }),
    3,
  )
  for (let i = 0; i < 3; i++)
    window.setMatrixAt(
      i,
      new T.Matrix4()
        .makeRotationY(Math.PI)
        .setPosition(-3.515 - 2.85 * i, height + 1.68, 24.839),
    )
  scene.add(window)
}
