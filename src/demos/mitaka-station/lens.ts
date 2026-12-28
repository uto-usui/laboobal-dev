import * as T from 'three'
import { FULLSCREEN_VERTEX } from '../../shared/gl'
import { fullscreen } from './fullscreen'

// 画面中央を重めに測光し、発光する看板や黒い柱が入っても一瞬で明るさが変わらないようにする。
// テクスチャを読み戻さず、1画素のバッファを交互に使って前の露出を保持する。
export function meter(
  renderer: T.WebGLRenderer,
  picture: T.Texture,
  type: T.TextureDataType,
) {
  const settings = { type, depthBuffer: false }
  let previous = new T.WebGLRenderTarget(1, 1, settings)
  let next = new T.WebGLRenderTarget(1, 1, settings)
  const uniforms = {
    picture: { value: picture },
    last: { value: previous.texture },
    fraction: { value: 1 },
  }
  const pass = fullscreen(
    new T.ShaderMaterial({
      uniforms,
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: /* glsl */ `
      uniform sampler2D picture,last;
      uniform float fraction;
      void main(){
        float sum=0.,weight=0.;
        for(int y=0;y<9;y++){
          for(int x=0;x<13;x++){
            vec2 q=(vec2(float(x),float(y))+.5)/vec2(13.,9.);
            vec3 c=texture2D(picture,q).rgb;
            float light=dot(c,vec3(.2126,.7152,.0722));
            vec2 d=q-vec2(.5,.53);
            float w=1.-min(.78,2.2*dot(d,d));
            sum+=log2(clamp(light,.027,1.1))*w;
            weight+=w;
          }
        }
        float ev=clamp((log2(.155)-sum/weight)*.65,-.48,.87);
        float stop=mix(texture2D(last,vec2(.5)).r,(ev+.54)/1.46,fraction);
        gl_FragColor=vec4(stop,0.,0.,1.);
      }
    `,
    }),
  )
  let lastTime = 0
  return (still: boolean, elapsed?: number) => {
    const now =
      elapsed === undefined ? performance.now() : lastTime + elapsed * 1000
    if (lastTime === 0 && elapsed !== undefined) {
      // 新旧の録画はどちらも露出補正 0 段から始める。
      const target = renderer.getRenderTarget()
      const color = renderer.getClearColor(new T.Color())
      const alpha = renderer.getClearAlpha()
      renderer.setRenderTarget(previous)
      renderer.setClearColor(new T.Color(0.54 / 1.46, 0, 0), 1)
      renderer.clearColor()
      renderer.setClearColor(color, alpha)
      renderer.setRenderTarget(target)
    }
    uniforms.last.value = previous.texture
    uniforms.fraction.value =
      still || (lastTime === 0 && elapsed === undefined)
        ? 1
        : 1 - Math.exp(-Math.min(100, now - lastTime) / 410)
    lastTime = now
    renderer.setRenderTarget(next)
    renderer.render(pass.scene, pass.camera)
    ;[previous, next] = [next, previous]
    return previous.texture
  }
}

export const lensGLSL = /* glsl */ `
  uniform sampler2D exposure;
  // 前景の縁に遠景の色が回り込まないよう、奥行きの差が大きい点は混ぜない。
  vec3 focus(float distanceToEye,vec2 shift,vec3 base){
    // すれ違う人の目や手前の案内板までぼけないよう、前ぼけはレンズの直前に限る。
    float coc=smoothstep(14.,82.,distanceToEye)*1.63+2.7*(1.-smoothstep(.13,.49,distanceToEye));
    coc*=clamp(.00114/texel.y,.8,1.6);
    if(coc<.2&&length(shift/texel)<.3)return base;
    vec3 sum=base;
    float weight=1.;
    for(int i=0;i<9;i++){
      float t=(float(i)+.5)/9.;
      float angle=float(i)*2.39996;
      vec2 offset=vec2(sin(angle),cos(angle))*texel*coc*sqrt(t)+shift*(t-.5)*1.53;
      float depth=depthAt(vUv+offset);
      float k=1.-smoothstep(.15,.65,abs(distanceToEye-depth)/max(.15,distanceToEye));
      sum+=texture2D(picture,vUv+offset).rgb*k;
      weight+=k;
    }
    return sum/weight;
  }
  vec3 filmColor(vec3 c,float radial){
    float stops=texture2D(exposure,vec2(.5)).r*1.46-.54;
    c*=exp2(stops)*(.916-.58*radial);
    float light=dot(c,vec3(.2126,.7152,.0722));
    c*=mix(vec3(.965,.992,1.035),vec3(1.04,1.,.96),smoothstep(.07,.73,light));
    c=max(vec3(0.),c-.0037);
    // 白い壁と点いている照明の差が残るよう、明るい側をゆるやかに詰めて白を照明のために空ける。
    vec3 curve=(c*(2.30*c+.055))/(c*(2.30*c+1.02)+.215);
    float y=dot(curve,vec3(.2126,.7152,.0722));
    curve=mix(vec3(y),curve,.901-.17*smoothstep(.65,.99,y));
    return curve+vec3(.0013,.0022,.0036);
  }
`
