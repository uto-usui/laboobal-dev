@group(0) @binding(0) var<uniform> v: View;

// 水平方向を xz、奥を +z とする。波数ベクトルの長さから角周波数を決める。
const X = vec4f(.29, -.56, .94, -.25);
const Z = vec4f(.69, .83, .35, 1.63);
const A = vec4f(.23, .125, .064, .065);
const U = vec4f(1.28, -2.4, .8, -3.28);
const W = vec4f(1.72, 1.1, 3.65, 3.5);
const B = vec4f(.044, .028, .019, .013);

fn phase(p: vec2f, x: vec4f, z: vec4f) -> vec4f {
  return p.x * x + p.y * z + v.time * sqrt(9.81 * sqrt(x * x + z * z));
}

fn crest(s: vec4f) -> vec4f {
  return s + .24 * (s * s - .5);
}

fn fade(p: vec2f) -> f32 {
  return 1. - smoothstep(14., 65., length(p));
}

fn height(p: vec2f) -> f32 {
  let a = sin(phase(p, X, Z));
  let b = sin(phase(p, U, W));
  let f = fade(p);
  return f * (dot(A, crest(a)) + f * dot(B, crest(b)));
}

// 先に波の最高点まで進める。遠くは振幅がゼロになるので平面との交点を使う。
fn trace(eye: vec3f, d: vec3f) -> f32 {
  let far = eye.y / -d.y;
  var t = (eye.y - .72) / -d.y;
  if (t > 66.) { return far; }
  var lo = t;
  for (var i=0; i<24; i++) {
    let p = eye + d * t;
    let gap = p.y - height(p.xz);
    if (gap <= 0.) { break; }
    lo = t;
    t += max(.006 + t * t * .0013, gap / (.31 - d.y));
  }
  for (var i=0; i<4; i++) {
    let mid = (lo + t) * .5;
    let p = eye + d * mid;
    if (p.y > height(p.xz)) { lo = mid; } else { t = mid; }
  }
  let a = eye + d * lo;
  let b = eye + d * t;
  let da = a.y - height(a.xz);
  let db = b.y - height(b.xz);
  return mix(lo, t, clamp(da / max(.00001, da - db), 0., 1.));
}

fn slope(q: vec4f, a: vec4f, x: vec4f, z: vec4f) -> vec2f {
  let s = a * cos(q) * (1. + .48 * sin(q));
  return vec2f(dot(s, x), dot(s, z));
}

fn normal(p: vec2f, footprint: f32) -> vec3f {
  let f = fade(p);
  var g = slope(phase(p, X, Z), A, X, Z) + f * slope(phase(p, U, W), B, U, W);
  // 画素に収まらない風波は消して、遠くで光が点滅するのを防ぐ。
  var k = 5.3;
  for (var i=0; i<36; i++) {
    let angle = sin(f32(i) * 2.41) * 1.24;
    let dir = vec2f(sin(angle), cos(angle));
    let q = k * dot(p, dir) + sqrt(9.81 * k) * v.time + f32(i) * 17.43;
    let weight = (1. - smoothstep(.55, 2.8, k * footprint));
    g += dir * (weight * .036 * cos(q) * (1. + .4 * sin(q)));
    k *= 1.127;
  }
  return normalize(vec3f(-g.x * f, 1., -g.y * f));
}

// 反射方向に幅を持たせる。遠くの波ほど同じ角度差で高さが大きく変わる。
fn bounce(p: vec3f, r: vec3f, sun: vec3f) -> vec4f {
  let range = 1. - smoothstep(6., 25., length(p));
  if (r.y >= .15 || range == 0.) { return vec4f(0.); }
  var t = .16;
  var cover = 0.;
  var sum = vec3f(0.);
  for (var i=0; i<8; i++) {
    let q = p + r * t;
    let h = height(q.xz);
    let depth = h - q.y;
    let width = .035 + .22 * t;
    let hit = smoothstep(-.18 * width, width, depth) / (1. + .23 * t);
    // 最初に遮られた分だけを足し、奥の波に視線が移るときの色の飛びを防ぐ。
    let weight = max(0., hit - cover);
    let g = slope(phase(q.xz, X, Z), A, X, Z);
    let n = normalize(vec3f(-g.x, 1., -g.y));
    let light = sky(reflect(r, n), sun);
    sum += weight * (vec3f(.012, .08, .1) * (1. + h) + .22 * min(light, vec3f(1.5)));
    cover += weight;
    t *= 1.78;
  }
  let strength = range * (1. - smoothstep(-.1, .15, r.y));
  return vec4f(sum, cover) * strength;
}

fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let x = fract(p);
  let w = x * x * (3. - 2. * x);
  let m = vec4f(i.x + i.y * 151.) + vec4f(0., 1., 151., 152.);
  let h = fract(sin(m * 47.73) * 1542.35);
  let rows = mix(h.xz, h.yw, w.x);
  return mix(rows.x, rows.y, w.y);
}

fn clouds(d: vec3f) -> f32 {
  var p = d.xz / max(.015, d.y) * vec2f(.63, 1.3);
  var c = 0.;
  var a = .55;
  for (var i=0; i<6; i++) {
    c += a * noise(p);
    p = p * 2.12 + 7.;
    a *= .51;
  }
  return smoothstep(.43, .8, c) * smoothstep(.015, .12, d.y);
}

fn sky(d: vec3f, sun: vec3f) -> vec3f {
  let a = length(d - sun);
  let h = max(d.y, 0.);
  let glow = vec3f(1., .42, .115);
  let horizon = mix(vec3f(.78, .84, .91), vec3f(1.6, .78, .38), exp(-a * 2.8));
  let blue = vec3f(.032, .158, .32);
  return mix(blue, horizon, exp(-h * 13.)) + glow * (.048 / (.015 + a) + 3.5 * exp(-a * 10.))
    + vec3f(28., 23., 15.) * (1. - smoothstep(.018, .020, a));
}

@fragment fn sea(in: FullOut) -> @location(0) vec4f {
  let uv = (in.uv - .5) * vec2f(v.aspect, -1.);
  let d = normalize(vec3f(uv.x, uv.y - .24, 1. + uv.y * .24));
  let sun = normalize(vec3f(min(.19, .155 * v.aspect), .097, 1.));
  let eye = vec3f(0., 1.12 + .035 * sin(v.time * 1.8), 0.);
  var color = sky(d, sun);
  if (d.y > 0.) {
    color = mix(color, color * .58 + vec3f(.64, .41, .28), clouds(d));
  }
  if (d.y < 0.) {
    let t = trace(eye, d);
    let p = eye + d * t;
    let raw = normal(p.xz, t * v.pixel / max(.22, -d.y));
    // 風波で裏を向いた面を視線とほぼ平行に戻す。水平線では平面のままにする。
    let facingRaw = dot(raw, -d);
    let spread = .11 * fade(p.xz);
    let correction = .5 * (sqrt(facingRaw * facingRaw + spread * spread) - facingRaw);
    let n = normalize(raw - d * correction);
    let r = reflect(d, n);
    let transmitted = refract(d, n, 1. / 1.333);
    let facing = clamp(dot(n, -d), 0., 1.);
    let fresnel = .0204 + .9796 * pow(1. - facing, 5.);
    let path = max(.25, 1. - p.y) / max(.18, -transmitted.y);
    let water = vec3f(.006, .255, .27) * exp(-vec3f(2., 1.5, 1.16) * path)
      + vec3f(.0, .14, .105) * smoothstep(-.18, .49, p.y) * max(0., dot(-n, sun));
    let wave = bounce(p, r, sun);
    // 水平線より下を向いた反射を空の色で一様に塗らず、水中の色に近づける。
    let horizon = mix(water, sky(r, sun), smoothstep(-.65, .025, r.y));
    let reflected = horizon * (1. - wave.a) + wave.rgb;
    let sparkle = 9. * exp(-350. * dot(r - sun, r - sun)) * (1. - wave.a);
    color = mix(water, reflected, fresnel) + sparkle * vec3f(1., .48, .12);
    color = mix(color, sky(d, sun) * .65, 1. - exp(-.005 * t - .00018 * t * t));
  }
  return vec4f(pow(color / (color + .63), vec3f(.55)), 1.);
}
