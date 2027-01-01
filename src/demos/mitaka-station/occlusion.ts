import * as T from 'three'
import { depthGLSL } from './depth'
import { fullscreen } from './fullscreen'
import { FULLSCREEN_VERTEX } from '../../shared/gl'

// 描き終えた奥行きから、天井や周りの面の光がどれだけ遮られるかを求める。
// 部材ごとに焼いた遮蔽には人物や隣の区画が入っていないので、画面上でまとめて補う。
export function occlusion(
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  depthMap: T.IUniform,
) {
  const settings = {
    type: T.HalfFloatType,
    format: T.RGFormat,
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  }
  const rough = new T.WebGLRenderTarget(1, 1, settings)
  const smooth = new T.WebGLRenderTarget(1, 1, settings)
  const uniforms = {
    depthMap,
    source: { value: rough.texture },
    span: { value: new T.Vector2() },
    size: { value: new T.Vector2() },
    subject: { value: new T.Vector3() },
    up: { value: new T.Vector3() },
  }
  const pass = (code: string) =>
    fullscreen(
      new T.ShaderMaterial({
        uniforms,
        vertexShader: FULLSCREEN_VERTEX,
        fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D depthMap,source;
      uniform vec2 span,size;
      ${depthGLSL}
      ${code}`,
      }),
    )
  const horizon = pass(/* glsl */ `
    uniform vec3 subject,up;
    // カメラと主人公の間を横切る人は透かして描くが、深度は残る。輪郭が黒く沈まないよう除く。
    bool veiled(vec3 p){
      vec3 a=subject-up*dot(subject,up),q=p-up*dot(p,up);
      float t=dot(q,a)/max(dot(a,a),1e-4);
      return length(q)<.7||(t<1.-.5/length(a)&&length(q-a*max(t,0.))<.85);
    }
    float depthAt(vec2 uv){
      return eyeDistance(texture2D(depthMap,uv).r);
    }
    vec3 pointAt(vec2 uv){
      // 半分の大きさの画素の中心は、深度の画素の境目に当たる。中心にそろえないと
      // 位置と奥行きがずれ、斜めの壁に縞が出る。
      vec2 full=vec2(textureSize(depthMap,0));
      uv=(floor(uv*full)+.5)/full;
      float z=depthAt(uv);
      return vec3((uv*2.-1.)*span*z,-z);
    }
    // 左右のうち奥行きの差が小さい側を使い、物の縁で面の向きが折れないようにする。
    vec3 slope(vec3 a,vec3 p,vec3 b){
      vec3 l=p-a,r=b-p;
      return abs(l.z)<abs(r.z)?l:r;
    }
    void main(){
      vec3 p=pointAt(vUv);
      if(-p.z>70.||veiled(p)){gl_FragColor=vec4(1.,-p.z,0.,1.);return;}
      vec2 px=1./size;
      vec3 dx=slope(pointAt(vUv-vec2(px.x,0.)),p,pointAt(vUv+vec2(px.x,0.)));
      vec3 dy=slope(pointAt(vUv-vec2(0.,px.y)),p,pointAt(vUv+vec2(0.,px.y)));
      vec3 n=normalize(cross(dx,dy));
      vec3 v=normalize(-p);
      p+=n*(.004-.0014*p.z);
      float radius=1.35;
      float reach=min(radius*.5/(span.y*-p.z),.24);
      float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float jitter=fract(noise*7.13+.37);
      float open=0.;
      const int slices=3,steps=6;
      for(int i=0;i<slices;i++){
        float a=(float(i)+noise)*3.14159265/float(slices);
        vec3 axis=vec3(cos(a),sin(a),0.);
        vec2 way=axis.xy*reach*vec2(size.y/size.x,1.);
        // 視線を含む断面ごとに、法線から左右の水平線までの角度を積分する。
        vec3 across=axis-v*dot(axis,v);
        vec3 plane=normalize(cross(across,v));
        vec3 projected=n-plane*dot(n,plane);
        float lengthOnPlane=length(projected);
        float bend=sign(dot(across,projected))*acos(clamp(dot(projected,v)/max(lengthOnPlane,1e-4),0.,1.));
        vec2 limit=vec2(cos(bend+1.5707963),cos(bend-1.5707963));
        vec2 top=limit;
        for(int j=0;j<steps;j++){
          float t=(float(j)+jitter)/float(steps);
          vec2 offset=way*(t*t+.0025);
          for(int side=0;side<2;side++){
            vec3 d=pointAt(vUv+(side==0?offset:-offset))-p;
            float distanceTo=length(d);
            float fade=clamp(1.-distanceTo*distanceTo/(radius*radius),0.,1.);
            // 平らな面の上の点は遮らない。画素の丸めで少し浮いて見える分も除く。
            if(dot(n,d)<.09*distanceTo||veiled(p+d))continue;
            float h=mix(limit[side],dot(d,v)/max(distanceTo,1e-4),fade);
            top[side]=max(top[side],h);
          }
        }
        float h1=-acos(clamp(top.y,-1.,1.)),h2=acos(clamp(top.x,-1.,1.));
        float c=cos(bend),s=sin(bend);
        open+=lengthOnPlane*.25*(c+2.*h1*s-cos(2.*h1-bend)+c+2.*h2*s-cos(2.*h2-bend));
      }
      gl_FragColor=vec4(clamp(open/float(slices),0.,1.),-p.z,0.,1.);
    }`)
  const blur = pass(/* glsl */ `
    void main(){
      vec2 here=texture2D(source,vUv).rg;
      // 斜めに見た壁では隣の画素でも奥行きが変わる。面の傾きを引いてから差を比べる。
      vec2 px=1./size;
      float l=here.g-texture2D(source,vUv-vec2(px.x,0.)).g,r=texture2D(source,vUv+vec2(px.x,0.)).g-here.g;
      float d=here.g-texture2D(source,vUv-vec2(0.,px.y)).g,u=texture2D(source,vUv+vec2(0.,px.y)).g-here.g;
      vec2 tilt=vec2(abs(l)<abs(r)?l:r,abs(d)<abs(u)?d:u);
      float sum=0.,total=0.;
      for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
        vec2 s=texture2D(source,vUv+vec2(x,y)*px).rg;
        float w=exp(-abs(s.g-here.g-dot(tilt,vec2(x,y)))*34./max(.6,here.g))*(1.-.12*float(x*x+y*y)*.5);
        sum+=s.r*w;
        total+=w;
      }
      gl_FragColor=vec4(sum/total,here.g,0.,1.);
    }`)
  return {
    texture: smooth.texture,
    draw(width: number, height: number, player: T.Vector3) {
      const w = Math.ceil(width / 2),
        h = Math.ceil(height / 2)
      rough.setSize(w, h)
      smooth.setSize(w, h)
      uniforms.size.value.set(w, h)
      const y = Math.tan((camera.fov * Math.PI) / 360)
      uniforms.span.value.set(y * camera.aspect, y)
      const view = camera.matrixWorldInverse
      uniforms.subject.value.copy(player).applyMatrix4(view)
      uniforms.up.value.set(0, 1, 0).transformDirection(view)
      renderer.setRenderTarget(rough)
      renderer.render(horizon.scene, horizon.camera)
      renderer.setRenderTarget(smooth)
      renderer.render(blur.scene, blur.camera)
    },
  }
}

// 半分の大きさで求めた遮蔽を、奥行きが近い画素だけから元の画面に戻す。
export const occlusionGLSL = /* glsl */ `
  uniform sampler2D shadeMap;
  float openness(float distanceToEye){
    vec2 grid=vec2(textureSize(shadeMap,0));
    vec2 at=vUv*grid-.5;
    vec2 base=floor(at),f=at-base;
    float sum=0.,total=0.;
    for(int i=0;i<4;i++){
      vec2 o=vec2(float(i%2),float(i/2));
      vec2 s=texture2D(shadeMap,(base+o+.5)/grid).rg;
      vec2 near=mix(1.-f,f,o);
      float w=near.x*near.y/(.003+abs(s.g-distanceToEye)/distanceToEye)+1e-5;
      sum+=s.r*w;
      total+=w;
    }
    return sum/total;
  }
`
