import { BASE_INFLOW, FLOOD_REFERENCE_INFLOW } from '../discharge'

const grid = /* glsl */ `
uniform sampler2D uField;
uniform sampler2D uFlux;
uniform float uStep;
uniform float uCell;
uniform sampler2D uInlet;
uniform float uInletRate;

const ivec2 WEST = ivec2(-1, 0);
const ivec2 EAST = ivec2(1, 0);
const ivec2 NORTH = ivec2(0, -1);
const ivec2 SOUTH = ivec2(0, 1);

bool inside(ivec2 p) {
  return all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, textureSize(uField, 0)));
}

float inlet(ivec2 p) {
  return texelFetch(uInlet, p, 0).r * uInletRate;
}

vec4 incoming(ivec2 p) {
  return vec4(
    inside(p + WEST) ? texelFetch(uFlux, p + WEST, 0).g : 0.0,
    inside(p + EAST) ? texelFetch(uFlux, p + EAST, 0).r : 0.0,
    inside(p + NORTH) ? texelFetch(uFlux, p + NORTH, 0).a : 0.0,
    inside(p + SOUTH) ? texelFetch(uFlux, p + SOUTH, 0).b : 0.0
  );
}
`

export const flux =
  grid +
  /* glsl */ `
uniform float uOutletDrop;
uniform float uDischarge;
float channelCurrent(ivec2 p) {
  float q = max(0.0, (uDischarge - ${BASE_INFLOW}.0) / ${FLOOD_REFERENCE_INFLOW - BASE_INFLOW}.0);
  return (0.7 + 1.5 * sqrt(q) + 2.95 * q) * texelFetch(uInlet, p, 0).g;
}
out vec4 result;

float pipe(ivec2 p, float ground, float head, float oldFlux, bool outlet) {
  bool neighbor = inside(p);
  if (!neighbor && !outlet) return 0.0;
  float otherGround = ground - uOutletDrop;
  float otherHead = head - uOutletDrop;
  if (neighbor) {
    vec4 other = texelFetch(uField, p, 0);
    otherGround = other.r + other.g;
    otherHead = otherGround + other.b + uStep * inlet(p);
  }

  // 隣の川底より上にある水だけが、その境を越えられる。
  float area = clamp(head - max(ground, otherGround), 0.0, 5.0);
  if (area <= 0.0) return 0.0;
  float channelDrag = mix(0.34, 0.075, smoothstep(1.55, 3.35, area));
  float drag = mix(2.4, channelDrag, smoothstep(0.035, 0.7, area));
  float pipeSpeed = oldFlux * uCell / max(0.08, area);
  float submergedRoughness = smoothstep(1.68, 3.02, area);
  drag += mix(8.0, 0.39, submergedRoughness) *
    max(0.0, pipeSpeed - mix(0.85, 3.17, submergedRoughness));
  return max(0.0, (oldFlux + uStep * 9.81 * area * (head - otherHead) / (uCell * uCell)) / (1.0 + uStep * drag));
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 field = texelFetch(uField, p, 0);
  vec4 old = texelFetch(uFlux, p, 0);
  float available = field.b + uStep * inlet(p);
  if (available <= 0.0) {
    result = vec4(0.0);
    return;
  }
  float ground = (field.r + field.g);
  float head = ground + available;

  vec4 flow = vec4(
    pipe(p + WEST, ground, head, old.r, false),
    pipe(p + EAST, ground, head, old.g, false),
    pipe(p + NORTH, ground, head, old.b, false),
    pipe(p + SOUTH, ground, head, old.a, true)
  );
  // 川筋の流れを下流へ寄せ、増水時の流速の差を出す。
  float current = channelCurrent(p);
  float bedAhead = ground;
  if (inside(p + SOUTH)) {
    vec4 next = texelFetch(uField, p + SOUTH, 0);
    bedAhead = next.r + next.g;
  }
  float south = current * max(0.0, head - max(ground, bedAhead)) / uCell;
  float weight = 0.8 * smoothstep(0.03, 0.27, current);
  flow.a = mix(flow.a, south, weight);
  flow.b *= 1.0 - weight;
  // 流出の合計を、そのマスにある水の量で止める。
  float requested = dot(flow, vec4(1.0));
  float capacity = available * min(7.5, 1.5 * sqrt(9.81 * available)) / uCell;
  result = flow * min(1.0, min(available / uStep, capacity) / max(requested, 1e-8));
}
`

export const water =
  grid +
  /* glsl */ `
uniform sampler2D uInitialField;
uniform float uDischarge;
out vec4 result;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 field = texelFetch(uField, p, 0);
  vec4 inflow = incoming(p);
  vec4 outgoing = texelFetch(uFlux, p, 0);
  float added = inlet(p);
  float depth = max(0.0, field.b + uStep * (added + dot(inflow - outgoing, vec4(1.0))));

  float soak = 0.0016 * (1.0 - smoothstep(0.025, 0.12, depth));
  // 増水分は、板の外につながる河原の砂礫層へも抜ける。
  float baseline = texelFetch(uInitialField, p, 0).b;
  soak += (1.0 - smoothstep(21.0, 195.0, uDischarge)) * max(0.0, depth - baseline - 0.26) * 0.19;
  result = vec4(field.rg, max(0.0, depth - soak * uStep), field.a);
}
`

export const velocity =
  grid +
  /* glsl */ `
uniform sampler2D uPreviousField;
out vec4 result;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 flow = texelFetch(uFlux, p, 0);
  vec4 reverse = incoming(p);
  float depth = texelFetch(uField, p, 0).b;
  float before = texelFetch(uPreviousField, p, 0).b + uStep * inlet(p);
  float average = (depth + before) * 0.5;
  vec2 net = vec2(
    flow.g - reverse.g + reverse.r - flow.r,
    flow.a - reverse.a + reverse.b - flow.b + inlet(p)
  ) * 0.5;
  vec2 speed = uCell * net / max(0.045, average);
  // 水がほとんどないセルで、割り算だけで流速が跳ね上がるのを防ぐ。
  float limit = min(7.0, 1.32 * sqrt(9.81 * max(0.0, average)));
  speed *= min(1.0, limit / max(0.0001, length(speed)));
  result = vec4(speed, 0.0, 0.0);
}
`

export const copy = /* glsl */ `
uniform sampler2D uSource;
out vec4 result;

void main() {
  result = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0);
}
`

export const measure = /* glsl */ `
uniform sampler2D uField;
uniform sampler2D uFlux;
uniform sampler2D uMotion;
out vec4 result;

bool invalid(vec4 value) {
  return any(isnan(value)) || any(isinf(value));
}
vec4 combine(vec4 a, vec4 b) {
  return vec4(a.r + b.r, max(a.gba, b.gba));
}

vec4 cell(ivec2 p) {
  vec4 field = texelFetch(uField, p, 0);
  vec4 flow = texelFetch(uFlux, p, 0);
  vec4 motion = texelFetch(uMotion, p, 0);
  float speed = length(motion.rg);
  if (invalid(field) || invalid(flow) || invalid(motion) || isinf(speed)) {
    return vec4(0.0, 0.0, 0.0, 1.0);
  }
  return vec4(field.b, field.b, speed, 0.0);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2;
  result = combine(
    combine(cell(p), cell(p + ivec2(1, 0))),
    combine(cell(p + ivec2(0, 1)), cell(p + ivec2(1, 1)))
  );
}
`

export const reduce = /* glsl */ `
uniform sampler2D uSource;
out vec4 result;

vec4 combine(vec4 a, vec4 b) {
  return vec4(a.r + b.r, max(a.gba, b.gba));
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2;
  ivec2 size = textureSize(uSource, 0);
  vec4 a = texelFetch(uSource, p, 0);
  vec4 b = size.x > 1 ? texelFetch(uSource, p + ivec2(1, 0), 0) : vec4(0.0);
  vec4 c = size.y > 1 ? texelFetch(uSource, p + ivec2(0, 1), 0) : vec4(0.0);
  vec4 d = size.x > 1 && size.y > 1
    ? texelFetch(uSource, p + ivec2(1, 1), 0)
    : vec4(0.0);
  result = combine(combine(a, b), combine(c, d));
}
`

export const sampleFlow = /* glsl */ `
uniform sampler2D uField;
uniform sampler2D uMotion;
out vec4 result;

vec4 sampleCell(ivec2 p) {
  vec4 field = texelFetch(uField, p, 0);
  float depth = field.b;
  float surface = (field.r + field.g) + depth;
  vec2 velocity = texelFetch(uMotion, p, 0).rg;
  return vec4(surface * depth, depth, velocity * depth);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2;
  vec4 sum = sampleCell(p) + sampleCell(p + ivec2(1, 0))
    + sampleCell(p + ivec2(0, 1)) + sampleCell(p + 1);
  result = vec4(sum.x / max(0.0001, sum.y), sum.y * 0.25, sum.zw / max(0.0001, sum.y));
}
`
