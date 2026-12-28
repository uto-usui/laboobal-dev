import type { PlatformLight } from '../../render'

const sunGLSL = /* glsl */ `
  uniform sampler2D sunShadow;
  uniform mat4 sunMatrix;

  float sunMask(vec3 point, vec3 normal){
    vec3 coord = (sunMatrix*vec4(point+.056*normal,1.)).xyz*.5+.5;
    vec2 texel = 1./vec2(textureSize(sunShadow,0));
    float shadow = 0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      shadow += step(coord.z-.00059,texture(sunShadow,coord.xy+vec2(i,j)*texel).r);
    }
    return shadow/9.;
  }

  vec3 platformSun(vec3 position,vec3 normal){
    vec3 sun = normalize(vec3(-1.,.17,.14));
    float cosine = max(dot(sun,normal),0.);
    if(cosine<=0.)return vec3(0.);
    return vec3(1.,.628,.31)*7.8*cosine*sunMask(position,normal);
  }
`

const illumination = /* glsl */ `
  if(world.x< -20. && world.z<6. && world.z> -25. && world.y>-.06
     && opacity==1. && all(equal(emission,vec3(0.)))){
    float side=lane(world.z,19.);
    float tube=bell((side-3.54)/1.398);
    float nearTube=bell((world.y-3.54)/.76);
    float lamp=.023+.074*tube+.085*tube*nearTube;
    bounce*=.033;
    incoming*=lamp;
    environment*=.094+.154*tube;
    sheen*=lamp;
    bounce+=platformSun(world,n);
  }
`

export function setup(): PlatformLight {
  return {
    place(surface) {
      // 床の材質が incoming と bounce を上書きしたあと、拡散色を求める直前に光を替える。
      const marker = 'float trans=opacity;'
      if (!surface.fragmentShader.includes(marker))
        throw new Error('ホームの材質に光を渡せません')
      surface.fragmentShader = surface.fragmentShader.replace(
        marker,
        illumination + marker,
      )
    },
    sunMask(surface, station) {
      const { sunShadow, sunMatrix } = station.uniforms
      Object.assign(surface.uniforms, { sunShadow, sunMatrix })
      surface.fragmentShader = sunGLSL + surface.fragmentShader
    },
  }
}
