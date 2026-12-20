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

// 浅い角度では空に届く前に別の波に当たる。交点自身を拾わないよう、波の高さに少し余裕を持たせる。
fn bounce(p: vec3f, r: vec3f) -> f32 {
  if (r.y > .55 || p.z > 32.) { return 0.; }
  var t = .16;
  var cover = 0.;
  for (var i=0; i<8; i++) {
    let q = p + r * t;
    cover = max(cover, smoothstep(.008, .027 + .012 * t, height(q.xz) - q.y));
    t *= 1.78;
  }
  return cover * (1. - smoothstep(16., 32., p.z));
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
    let n = normalize(raw - d * max(0., dot(raw, d) + .012 * fade(p.xz)));
    let r = reflect(d, n);
    let transmitted = refract(d, n, 1. / 1.333);
    let facing = clamp(dot(n, -d), 0., 1.);
    let fresnel = .0204 + .9796 * pow(1. - facing, 5.);
    let path = max(.25, 1. - p.y) / max(.18, -transmitted.y);
    let water = vec3f(.006, .255, .27) * exp(-vec3f(2., 1.5, 1.16) * path)
      + vec3f(.0, .14, .105) * smoothstep(-.18, .49, p.y) * max(0., dot(-n, sun));
    let cover = bounce(p, r);
    let reflected = mix(sky(r, sun), vec3f(.012, .051, .072) + water * .6, cover);
    let sparkle = 9. * exp(-350. * dot(r - sun, r - sun)) * (1. - cover);
    color = mix(water, reflected, fresnel) + sparkle * vec3f(1., .48, .12);
    color = mix(color, sky(d, sun) * .65, 1. - exp(-.005 * t - .00018 * t * t));
  }
  return vec4f(pow(color / (color + .63), vec3f(.55)), 1.);
}
