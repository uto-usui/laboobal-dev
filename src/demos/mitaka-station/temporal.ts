import * as T from 'three'
import { FULLSCREEN_VERTEX } from '../../shared/gl'
import { treadWidth, type BeltPath } from './belt'
import { depthGLSL, fullscreen } from './depth'
import { occlusionGLSL } from './occlusion'

// 1 画素より細い梁や棚板は、1 コマだけでは写ったり消えたりする。画素の中で少しずつ
// 位置をずらして描き、前のコマの同じ場所と重ねて、何コマ分もの細かさで平均する。
const offsets = Array.from({ length: 16 }, (_, i) => {
  const radical = (n: number, base: number) => {
    let value = 0
    for (let part = 1 / base; n > 0; part /= base, n = Math.floor(n / base))
      value += (n % base) * part
    return value - 0.5
  }
  return [radical(i + 1, 2), radical(i + 1, 3)]
})

// 列車は形が変わらないので、進んだ分だけ戻した所に前のコマの同じ場所がある。
export const trains = Array.from({ length: 6 }, () => ({
  x: 0,
  z: 0,
  half: 0,
}))

// エスカレーターの段も、進んだ分だけ戻す。段の黄色い線は 1 画素ほどで、
// 戻さずに平均すると消えてしまう。
export const belts: {
  x: number
  y: number
  z: number
  sign: number
  path: BeltPath
  travel: number
}[] = []

// 人は手足や髪がばらばらに動き、前のコマの場所を求められない。描いた画素の不透明度を
// 0 にして印を付け、前のコマを重ねない。色の混ぜ方は元のまま変えない。
export function skipHistory(material: T.Material, mixed: boolean) {
  material.blending = T.CustomBlending
  material.blendSrc = mixed ? T.SrcAlphaFactor : T.OneFactor
  material.blendDst = mixed ? T.OneMinusSrcAlphaFactor : T.ZeroFactor
  material.blendSrcAlpha = T.ZeroFactor
  material.blendDstAlpha = T.ZeroFactor
}

export function temporal(
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  frame: T.WebGLRenderTarget,
  shade: T.Texture,
) {
  const settings = { type: T.HalfFloatType, depthBuffer: false }
  let last = new T.WebGLRenderTarget(1, 1, settings)
  let next = new T.WebGLRenderTarget(1, 1, settings)
  const uniforms = {
    picture: { value: frame.texture },
    depthMap: { value: frame.depthTexture },
    past: { value: last.texture },
    shadeMap: { value: shade },
    texel: { value: new T.Vector2() },
    jitter: { value: new T.Vector2() },
    toPast: { value: new T.Matrix4() },
    toWorld: { value: new T.Matrix4() },
    keep: { value: 0 },
    movers: { value: trains.map(() => new T.Vector4()) },
    beltAt: { value: belts.map((b) => new T.Vector4(b.x, b.y, b.z, b.sign)) },
    beltPath: {
      value: belts.map(({ path }) => new T.Vector4(path.span, path.rise, 0, 0)),
    },
  }
  const pass = fullscreen(
    new T.ShaderMaterial({
      uniforms,
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D picture,depthMap,past;
      uniform vec2 texel,jitter;
      uniform mat4 toWorld,toPast;
      uniform float keep;
      uniform vec4 movers[6],beltAt[${belts.length}],beltPath[${belts.length}];
      ${depthGLSL}
      ${occlusionGLSL}
      float bright(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
      // 照明の縁で明るい側だけが勝たないよう、明るさを詰めてから平均する。
      vec3 squeeze(vec3 c){return c/(1.+bright(c));}
      vec3 expand(vec3 c){return c/max(1e-3,1.-bright(c));}
      // 双線形で読み続けると 1 コマごとにぼけるので、山を保つ補間で読む。
      vec4 sharp(sampler2D map,vec2 uv){
        vec2 at=uv/texel-.5,base=floor(at),f=at-base;
        vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f);
        vec2 w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f);
        vec2 w12=w1+w2;
        vec2 p0=(base-.5)*texel,p1=(base+.5+w2/w12)*texel,p3=(base+2.5)*texel;
        vec4 sum=texture2D(map,vec2(p1.x,p0.y))*w12.x*w0.y
          +texture2D(map,vec2(p0.x,p1.y))*w0.x*w12.y
          +texture2D(map,p1)*w12.x*w12.y
          +texture2D(map,vec2(p3.x,p1.y))*w3.x*w12.y
          +texture2D(map,vec2(p1.x,p3.y))*w12.x*w3.y;
        return max(vec4(0.),sum/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y));
      }
      void main(){
        ivec2 at=ivec2(gl_FragCoord.xy),limit=textureSize(picture,0)-1;
        vec4 center=texelFetch(picture,at,0);
        float raw=texelFetch(depthMap,at,0).r;
        float front=1e4,back=0.,closest=raw;
        vec3 low=vec3(1e4),high=vec3(-1e4),mean=vec3(0.),square=vec3(0.);
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
          ivec2 q=clamp(at+ivec2(x,y),ivec2(0),limit);
          vec3 c=squeeze(texelFetch(picture,q,0).rgb);
          mean+=c;square+=c*c;
          float r=texelFetch(depthMap,q,0).r,d=eyeDistance(r);
          if(d<front){front=d;closest=r;}
          back=max(back,d);
        }
        mean/=9.;
        vec3 spread=sqrt(max(vec3(0.),square/9.-mean*mean));
        float distanceTo=eyeDistance(raw);
        float open=1.;
        if(!isEmpty(raw)){
          open=openness(distanceTo);
          open=mix(1.,open*open*.35+open*.65,1.-smoothstep(22.,60.,distanceTo));
        }
        // 位置をずらした分だけ戻して読む。前のコマを重ねない画素はこの色をそのまま使う。
        vec4 fresh=jitter==vec2(0.)?center:sharp(picture,vUv+jitter);
        // 照明や内照の看板は自分で光るので、周りに遮られても暗くならない。
        float lit=smoothstep(1.05,1.7,max(center.r,max(center.g,center.b)));
        float shade=mix(open,1.,lit);
        float still=step(.99,center.a);
        // 照明と背景を分けて届く前の場所を求める。細い物の縁では手前の物に合わせる。
        vec4 world=toWorld*vec4(vUv*2.-1.,clipDepth(closest),1.);
        world/=world.w;
        for(int i=0;i<6;i++){
          vec4 m=movers[i];
          if(m.w!=0.&&abs(world.x-m.x)<m.z&&abs(world.z-m.y)<1.75&&world.y>-1.2&&world.y<5.)
            world.x-=m.w;
        }
        for(int i=0;i<${belts.length};i++){
          vec4 b=beltAt[i],path=beltPath[i];
          float along=(world.x-b.x)*b.w;
          if(along<0.||along>path.x||abs(world.z-b.z)>${treadWidth / 2})continue;
          float down=(along-path.x*.5)*.57735+path.y*.5;
          float above=world.y-b.y-path.y+clamp(down,0.,path.y);
          if(abs(above)>.3)continue;
          bool slope=down>0.&&down<path.y;
          world.xy-=path.z*(slope?vec2(.86603*b.w,-.5):vec2(b.w,0.));
        }
        vec4 then=toPast*world;
        vec2 uv=then.xy/then.w*.5+.5;
        float weight=keep*still;
        if(any(lessThan(uv,texel))||any(greaterThan(uv,1.-texel))||then.w<=0.)weight=0.;
        if(weight>0.){
          // 前のコマで別の物が写っていた所は使わない。奥行きは周りの画素の範囲まで認める。
          float change=then.w/max(front,1e-3);
          ivec2 base=ivec2(uv/texel-.5);
          vec4 seen=vec4(texelFetch(past,base,0).a,texelFetch(past,base+ivec2(1,0),0).a,
            texelFetch(past,base+ivec2(0,1),0).a,texelFetch(past,base+1,0).a);
          vec4 near=step(vec4(front*change*.985),seen)*step(seen,vec4(back*change*1.015+.01));
          if(near==vec4(0.)||any(lessThan(seen,vec4(.01))))weight=0.;
        }
        vec3 color=fresh.rgb*shade;
        if(weight>0.){
          vec3 old=squeeze(sharp(past,uv).rgb);
          vec3 middle=squeeze(expand(mean)*shade);
          vec3 reach=spread*SPREAD+.004;
          vec3 offset=old-middle;
          vec3 unit=abs(offset)/reach;
          float over=max(unit.x,max(unit.y,unit.z));
          if(over>1.)old=middle+offset/over;
          color=expand(mix(squeeze(center.rgb*shade),old,weight));
        }
        gl_FragColor=vec4(color,still*distanceTo);
      }`.replace('SPREAD', '1.4'),
    }),
  )
  const original = new T.Matrix4()
  const current = new T.Matrix4()
  const previous = new T.Matrix4()
  const places = trains.map(() => 0)
  const travels = belts.map(() => 0)
  const eye = new T.Vector3()
  const facing = new T.Quaternion()
  let moving = false
  let count = 0
  let valid = false
  return {
    // 描く間だけ投影をずらす。止まった絵では前のコマと重ねないので、ずらさない。
    aim(width: number, height: number, active: boolean) {
      if (last.width !== width || last.height !== height) {
        last.setSize(width, height)
        next.setSize(width, height)
        valid = false
      }
      if (!active) valid = false
      // カメラが止まっている間は、ずらさずに平均した絵を保つ。ずらし続けると人の輪郭が震える。
      const pixel = (camera.fov * Math.PI) / 180 / height
      moving =
        camera.position.distanceTo(eye) / 3 +
          camera.quaternion.angleTo(facing) >
        pixel * 0.02
      eye.copy(camera.position)
      facing.copy(camera.quaternion)
      const [x, y] =
        active && moving ? offsets[count++ % offsets.length] : [0, 0]
      uniforms.jitter.value.set(x / width, y / height)
      original.copy(camera.projectionMatrix)
      camera.projectionMatrix.elements[8] -= (x * 2) / width
      camera.projectionMatrix.elements[9] -= (y * 2) / height
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    },
    restore() {
      camera.projectionMatrix.copy(original)
      camera.projectionMatrixInverse.copy(original).invert()
    },
    draw(width: number, height: number, active: boolean) {
      current.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      )
      uniforms.toWorld.value.copy(current).invert()
      uniforms.toPast.value.copy(previous)
      previous.copy(current)
      trains.forEach(({ x, z, half }, i) => {
        const moved = x - places[i]
        places[i] = x
        uniforms.movers.value[i].set(x, z, half, half ? moved : 0)
      })
      belts.forEach(({ travel }, i) => {
        const moved = travel - travels[i]
        travels[i] = travel
        uniforms.beltPath.value[i].z = Math.abs(moved) < 0.2 ? moved : 0
      })
      uniforms.texel.value.set(1 / width, 1 / height)
      uniforms.keep.value = active && valid ? 0.9 : 0
      uniforms.past.value = last.texture
      valid = active
      renderer.setRenderTarget(next)
      renderer.render(pass.scene, pass.camera)
      ;[last, next] = [next, last]
      return last.texture
    },
  }
}
