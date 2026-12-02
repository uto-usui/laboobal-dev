export const groundLook = /* glsl */ `
uniform sampler2D uSlopeLook;

float groundHeight(vec4 field, vec2 uv) {
  return field.r + field.g + sampleGrid(uSlopeLook, uv).r;
}
`

export const waterHeight =
  groundLook +
  /* glsl */ `
float waterSurfaceHeight(vec4 field, vec2 uv) {
  return groundHeight(field, uv) + field.b * smoothstep(0.015, 0.09, field.b);
}
`

export const waterColor = /* glsl */ `
const float WATER_OPACITY = 0.66;
const vec3 WATER_BLUE = vec3(0.236, 0.485, 0.565); // sRGB で #85b9c6

float wetness(float depth) {
  return smoothstep(0.08, 0.28, depth);
}

float shoreCoverage(float wet) {
  float edge = clamp(0.5 * fwidth(wet), 0.035, 0.15);
  return smoothstep(0.5 - edge, 0.5 + edge, wet);
}

vec3 waterBase(float depth) {
  return WATER_BLUE * (1.0 - 0.045 * smoothstep(0.12, 4.0, depth));
}
`

export const waterFlowLook =
  waterColor +
  /* glsl */ `
uniform sampler2D uSurfaceFlow;

float surfaceWetness(vec2 uv) {
  // 線形補間で水か陸に決まる場所では、曲線の補間を省く。
  float wet = texture2D(uSurfaceFlow, uv).g;
  if (wet == 0.0 || wet == 1.0) return wet;
  // 岸の線を曲線でつなぐ。隣り合う重みをまとめ、線形補間 4 回で三次補間する。
  vec2 size = vec2(textureSize(uSurfaceFlow, 0));
  vec2 cell = uv * size - 0.5;
  vec2 f = fract(cell);
  vec2 back = 1.0 - f;
  vec2 a = back * back * back / 6.0;
  vec2 d = f * f * f / 6.0;
  vec2 b = (4.0 + 3.0 * f * f * (f - 2.0)) / 6.0;
  vec2 c = 1.0 - a - b - d;
  vec2 weight = c + d;
  vec2 center = floor(cell) + 0.5;
  vec2 lo = (center - a / (a + b)) / size;
  vec2 hi = (center + 1.0 + d / weight) / size;
  return mix(
    mix(textureLod(uSurfaceFlow, lo, 0.0).g, textureLod(uSurfaceFlow, vec2(hi.x, lo.y), 0.0).g, weight.x),
    mix(textureLod(uSurfaceFlow, vec2(lo.x, hi.y), 0.0).g, textureLod(uSurfaceFlow, hi, 0.0).g, weight.x),
    weight.y
  );
}

vec3 waterTint(float depth, vec2 uv) {
  float streak = (textureLod(uSurfaceFlow, uv, 0.0).r - 0.5) * 0.075;
  return waterBase(depth) * (1.0 + streak);
}
`
