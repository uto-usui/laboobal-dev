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

// 風を変えても位相は同じ時間から求め、長い波と短い波の比率を変える。
const L = vec4f(.17, -.35, .21, -.09);
const M = vec4f(.42, .25, .33, .48);
fn storm() -> f32 { return max(0., v.wind * 2. - 1.); }
fn longWaves() -> vec4f {
  return vec4f(.32, .15, .12, .08) * (storm() + .12 * max(0., 1. - v.wind * 2.));
}
fn swell() -> vec4f {
  return A * (min(1., .09 + 1.82 * v.wind) + .57 * storm());
}
fn steepness() -> f32 { return .05 + .38 * v.wind; }

fn crest(s: vec4f) -> vec4f {
  return s + steepness() * (s * s - .5);
}

fn distanceScale() -> f32 { return 1. + .32 * storm(); }

fn fade(p: vec2f) -> f32 {
  return 1. - smoothstep(14., 65., length(p) / distanceScale());
}

fn height(p: vec2f) -> f32 {
  let a = sin(phase(p, X, Z));
  let b = sin(phase(p, U, W));
  let f = fade(p);
  let c = sin(phase(p, L, M));
  return f * (dot(longWaves(), crest(c)) + dot(swell(), crest(a)) + f * 2. * v.wind * dot(B, crest(b)));
}

// 全成分の峰が重なる高さを上限にする。目より高い波は上向きの視線でも探す。
fn trace(eye: vec3f, d: vec3f) -> f32 {
  let limit = dot(longWaves() + swell() + 2. * v.wind * B, vec4f(1.)) * (1. + .5 * steepness()) + .01;
  if (d.y >= 0. && eye.y >= limit) { return -1.; }
  var t = max(0., (eye.y - limit) / max(-d.y, .000001));
  var lo = t;
  let edge = 65. * distanceScale() / length(d.xz);
  // 浅い角度では歩数が足りなくなる。交差した画素から抜け、未交差の視線だけ先を探す。
  for (var i=0; i<384; i++) {
    let p = eye + d * t;
    if (t >= edge && p.y > 0.) {
      if (d.y >= 0.) { return -1.; }
      return eye.y / -d.y;
    }
    if (d.y >= 0. && p.y >= limit * fade(p.xz)) { return -1.; }
    let gap = p.y - height(p.xz);
    if (gap <= 0.) { break; }
    lo = t;
    let step = gap / (.48 + .8 * storm() + max(0., -d.y));
    t += max(.008 + min(.85, t * t * .00025), step);
  }
  if (t == lo || eye.y + d.y * t > height(eye.xz + d.xz * t)) { return -1.; }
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
  let s = a * cos(q) * (1. + 2. * steepness() * sin(q));
  return vec2f(dot(s, x), dot(s, z));
}

fn gradient(p: vec2f) -> vec2f {
  return slope(phase(p, L, M), longWaves(), L, M) + slope(phase(p, X, Z), swell(), X, Z);
}

fn normal(p: vec2f, footprint: f32, eyeHeight: f32) -> vec3f {
  let f = fade(p);
  var g = gradient(p) + f * 2. * v.wind * slope(phase(p, U, W), B, U, W);
  // 画素に収まらない風波は消して、遠くで光が点滅するのを防ぐ。
  var k = 5.3;
  for (var i=0; i<36; i++) {
    let angle = sin(f32(i) * 2.41) * 1.24;
    let dir = vec2f(sin(angle), cos(angle));
    let q = k * dot(p, dir) + sqrt(9.81 * k) * v.time + f32(i) * 17.43;
    let weight = (1. - smoothstep(.55, 2.8, k * footprint));
    g += dir * (weight * (.001 + v.wind * .07) * cos(q) * (1. + .4 * sin(q)));
    k *= 1.127;
  }
  // 遠くで一画素に重なる波は、平均面上の一帯を代表する傾きにまとめる。
  let radius = length(p);
  let bearing = p.x / max(.1, p.y);
  let cell = vec2f(bearing * 125., 620. / max(.1, radius)) + vec2f(.27, -.53) * v.time;
  let rough = vec2f(noise(cell), noise(cell + 37.)) - .5;
  // 水平線付近で縦一画素に入るセル数を、平均水面までの距離の逆数から見積もる。
  let cells = 620. * v.pixel / (1.0576 * eyeHeight);
  let detail = .68 * (1. - smoothstep(.45, 2.4, 2.4 * cells));
  let attenuation = 1. - .42 * smoothstep(45., 155., radius);
  let average = (rough + detail * (noise(2.4 * cell) - .5)) * (.009 + .155 * v.wind) * attenuation;
  g = mix(average, g, f);
  return normalize(vec3f(-g.x, 1., -g.y));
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
    let g = gradient(q.xz);
    let n = normalize(vec3f(-g.x, 1., -g.y));
    let light = sky(reflect(r, n), sun);
    sum += weight * (mix(vec3f(.012, .08, .1), v.water * .3, v.light.z) * max(.1, 1. + h) + .22 * min(light, vec3f(1.5)));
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

fn stars(d: vec3f) -> vec3f {
  if (v.light.z == 0. || d.y < 0.) { return vec3f(0.); }
  let p = d.xy / max(.2, d.z) * 32.;
  let id = floor(p);
  let seed = dot(id, vec2f(91.57, 37.13));
  let rand = fract(sin(seed + vec3f(0., 21., 47.)) * 3275.);
  let dist = length(fract(p) - (.16 + rand.xy * .68));
  let intensity = smoothstep(.7, 1., rand.z);
  let width = .025 + .045 * intensity;
  return v.light.z * vec3f(.8, .91, 1.) * intensity * exp(-3. * dist * dist / (width * width)) * smoothstep(.02, .11, d.y);
}

fn sky(d: vec3f, sun: vec3f) -> vec3f {
  let a = length(d - sun);
  let h = max(d.y, 0.);
  let glow = v.glow;
  let horizon = mix(v.horizon, v.haze, exp(-a * 2.8));
  let blue = v.blue;
  return mix(blue, horizon, exp(-h * 13.)) + glow * (.048 / (.015 + a) + 3.5 * exp(-a * 10.))
    + v.disk * (1. - smoothstep(.018, .020, a));
}

@fragment fn sea(in: FullOut) -> @location(0) vec4f {
  let uv = (in.uv - .5) * vec2f(v.aspect, -1.);
  let d = normalize(vec3f(uv.x, uv.y - .24, 1. + uv.y * .24));
  let sun = normalize(vec3f(clamp(v.light.x, -.155 * v.aspect, .155 * v.aspect), v.light.y, 1.));
  let local = height(vec2f(0.));
  let ride = .28 * dot(longWaves(), sin(phase(vec2f(0.), L, M)));
  let eye = vec3f(0., max(local + .26, 1.12 + .16 * storm() + ride * storm() + .035 * sin(v.time * 1.8)), 0.);
  var color = sky(d, sun);
  if (d.y > 0.) {
    color = mix(color + stars(d), color * .58 + v.cloud, clouds(d));
  }
  let t = trace(eye, d);
  if (t >= 0.) {
    let p = eye + d * t;
    let raw = normal(p.xz, t * v.pixel / max(.22, -d.y), eye.y);
    // 風波で裏を向いた面を視線とほぼ平行に戻す。水平線では平面のままにする。
    let facingRaw = dot(raw, -d);
    let spread = mix(.018 + .052 * v.wind, .11, fade(p.xz));
    let correction = .5 * (sqrt(facingRaw * facingRaw + spread * spread) - facingRaw);
    let n = normalize(raw - d * correction);
    let r = reflect(d, n);
    let transmitted = refract(d, n, 1. / 1.333);
    let facing = clamp(dot(n, -d), 0., 1.);
    let fresnel = .0204 + .9796 * pow(1. - facing, 5.);
    let elevation = p.y / (1. + 1.4 * storm());
    let path = max(.25, 1. - elevation) / max(.18, -transmitted.y);
    let water = v.water * exp(-vec3f(2., 1.5, 1.16) * path)
      + v.scatter * smoothstep(-.18, .49, elevation) * max(0., dot(-n, sun));
    let wave = bounce(p, r, sun);
    // 水平線より下を向いた反射を空の色で一様に塗らず、水中の色に近づける。
    let skyWeight = mix(smoothstep(-.65, .025, r.y), smoothstep(-.06, .13, r.y), .7 * fade(p.xz));
    let horizon = mix(water, sky(r, sun), skyWeight);
    let reflected = horizon * (1. - wave.a) + wave.rgb;
    let noon = smoothstep(.25, .76, v.light.y);
    let nearby = 1. - noon * smoothstep(2., 7., t / distanceScale());
    let distance = t / distanceScale();
    let unresolved = 1. - fade(p.xz);
    // 傾きのばらつきが増えると反射が広がる分、光の中心は弱くなる。
    let variance = unresolved * (.0004 + .014 * v.wind);
    let diff = r - sun;
    // 昼の凪では太陽の円盤がそのまま映るので、周囲のきらめきを絞る。
    let calm = noon * (1. - smoothstep(0., .28, v.wind));
    let focus = mix(v.sharpness, 4500., calm);
    let spreadLight = 1. + focus * variance;
    let offset = diff * vec3f(1. + unresolved * 1.4, 1., 1.);
    let sparkle = nearby * mix(1., .12, calm) * exp(-focus * dot(offset, offset) / spreadLight) / sqrt(spreadLight);
    color = mix(water, reflected, fresnel) + sparkle * v.glint * (1. - wave.a);
    let air = sky(d, sun) * v.fog * .92;
    color = mix(color, air, 1. - exp(-.0035 * distance - .000004 * distance * distance));
  }
  return vec4f(pow(color / (color + .63), vec3f(.55)), 1.);
}
