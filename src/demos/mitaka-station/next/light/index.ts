import type { PlatformLight } from '../../render'
import { actor } from './actor'
import { loadLight } from './field'
import { architecture, place, replace } from './station'
import { extendBallast, platformBoxes, viewGLSL } from './track'
import { trains } from './trains'

const sunGLSL = /* glsl */ `

  float sunMask(vec3 point, vec3 normal){
    vec3 coord=(sunMatrix*vec4(point+.022*normal,1.)).xyz*.5+.5;
    ivec2 size=textureSize(sunShadow,0);
    vec2 pixel=clamp(coord.xy*vec2(size)-.5,vec2(1.),vec2(size)-2.001);
    vec2 center=floor(pixel);
    vec2 sum=vec2(0.),total=vec2(0.);
    float blocker=0.;
    float slope=normal.y>.95 ? (74./float(size.y))*(length(vec2(230.,32.))/39.)/469. : 0.;
    for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++){
      vec2 offset=vec2(i,j)-fract(pixel);
      vec2 wx=clamp(vec2(1.25,2.)-abs(offset.x),0.,1.);
      vec2 wy=clamp(vec2(1.25,2.)-abs(offset.y),0.,1.);
      vec2 weight=wx*wy;
      float depth=texelFetch(sunShadow,ivec2(center)+ivec2(i,j),0).r;
      // 西日が低いため、各画素を床に投影した分だけ比較する深度をずらす。
      float gap=coord.z+offset.y*slope-depth;
      sum+=weight*(1.-smoothstep(.00016,.0004,gap));
      total+=weight;
      blocker+=weight.y*smoothstep(.001,.04,gap);
    }
    vec2 shadow=sum/total;
    return mix(shadow.x,shadow.y,smoothstep(0.,.28,blocker/total.y));
  }

  vec3 platformSun(vec3 position,vec3 normal){
    vec3 sun = normalize(vec3(-1.,.17,.14));
    float cosine = max(dot(sun,normal),0.);
    if(cosine<=0.)return vec3(0.);
    return vec3(1.,.628,.31)*7.8*cosine*sunMask(position,normal);
  }
`

export async function setup(): Promise<PlatformLight> {
  const start = performance.now()
  const field = await loadLight()
  performance.measure('mitaka.loadLight', { start })
  return {
    platformBoxes,
    sky(material) {
      // 線路の奥の白さは、霧のほかに東の稜線の色からも来る。
      material.fragmentShader =
        viewGLSL +
        replace(
          material.fragmentShader,
          'vec3(.265,.292,.36)',
          'vec3(.265,.292,.36)*(1.-.42*coveredView()*smoothstep(.45,.92,ray.x))',
        )
    },
    architecture(surface) {
      architecture(surface, field, sunGLSL)
    },
    place(surface) {
      place(surface, field)
    },
    trains(scene, station) {
      extendBallast(scene)
      trains(scene, field, station, sunGLSL)
    },
    actor(_mesh, material) {
      return actor(field, material.defines?.PASSENGER_SKIN === 1)
    },
    sunMask(surface, station) {
      const { sunShadow, sunMatrix } = station.uniforms
      Object.assign(surface.uniforms, { sunShadow, sunMatrix })
      surface.fragmentShader = `uniform sampler2D sunShadow;
        uniform mat4 sunMatrix;
        ${sunGLSL}${surface.fragmentShader}`
    },
  }
}
