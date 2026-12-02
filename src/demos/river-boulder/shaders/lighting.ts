export const fieldSampling = /* glsl */ `
uniform sampler2D uField;

vec4 sampleGrid(sampler2D grid, vec2 uv) {
  vec2 size = vec2(textureSize(grid, 0));
  vec2 cell = clamp(uv * size - 0.5, vec2(0.0), size - 1.0);
  ivec2 lo = ivec2(cell);
  ivec2 hi = min(lo + 1, ivec2(size) - 1);
  vec2 f = fract(cell);
  return mix(
    mix(texelFetch(grid, lo, 0), texelFetch(grid, ivec2(hi.x, lo.y), 0), f.x),
    mix(texelFetch(grid, ivec2(lo.x, hi.y), 0), texelFetch(grid, hi, 0), f.x), f.y
  );
}
`

export const sunlight = /* glsl */ `
const vec3 SUN = vec3(-0.58, 0.69, -0.43);
`

export const HILL_SUN = [-0.79, 0.57, -0.23] as const

export const terrainLight = /* glsl */ `
uniform sampler2D uGroundLook;
const vec3 HILL_SUN = vec3(${HILL_SUN.join(', ')});
`
