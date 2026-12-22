@group(0) @binding(0) var<uniform> v: View;

// 長波、中間、短波の順に、それぞれ4本を同時に評価する。
fn phase(p: vec2f, x: vec4f, z: vec4f, offset: vec4f) -> vec4f {
  return p.x * x + p.y * z + offset;
}

fn storm() -> f32 { return max(0., v.wind * 2. - 1.); }

fn crest(s: vec4f, c: f32) -> vec4f {
  return s + c * (s * s - .5);
}

fn distanceScale() -> f32 { return 1. + .32 * storm(); }

fn fade(p: vec2f) -> f32 {
  return 1. - smoothstep(14., 65., length(p) / distanceScale());
}

fn height(p: vec2f) -> f32 {
  let a = sin(phase(p, X, Z, v.phase1));
  let b = sin(phase(p, U, W, v.phase2));
  let f = fade(p);
  let c = sin(phase(p, L, M, v.phase0));
  let sharp = v.sharpnessByBand;
  return f * (dot(v.amplitude0, crest(c, sharp.x)) + dot(v.amplitude1, crest(a, sharp.y))
    + f * dot(v.amplitude2, crest(b, sharp.z)));
}

// 全成分の峰が重なる高さを上限にする。目より高い波は上向きの視線でも探す。
fn trace(eye: vec3f, d: vec3f) -> f32 {
  let limit = dot(v.amplitude0 + v.amplitude1 + v.amplitude2, vec4f(1.)) * (1. + .5 * v.sharpnessByBand.x) + .01;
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
    // 遠くの峰を越えやすいのは、水面近くを浅い角度で進む区間。
    let grazing = abs(d.y) < .14 && gap < .42;
    let stride = select(min(.85, t * t * .00025), min(.18, t * t * .00007), grazing);
    t += max(.008 + stride, step);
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

fn slope(q: vec4f, a: vec4f, x: vec4f, z: vec4f, c: f32) -> vec2f {
  let s = a * cos(q) * (1. + 2. * c * sin(q));
  return vec2f(dot(s, x), dot(s, z));
}

fn gradient(p: vec2f) -> vec2f {
  return slope(phase(p, L, M, v.phase0), v.amplitude0, L, M, v.sharpnessByBand.x) + slope(phase(p, X, Z, v.phase1), v.amplitude1, X, Z, v.sharpnessByBand.y);
}

fn normal(p: vec2f, footprint: f32, eyeHeight: f32) -> vec4f {
  let f = fade(p);
  var g = gradient(p) + f * slope(phase(p, U, W, v.phase2), v.amplitude2, U, W, v.sharpnessByBand.z);
  // 画素に収まらない風波は消して、遠くで光が点滅するのを防ぐ。
  let b = .001 + v.wind * .07;
  var lost = 0.;
  var k = 5.3;
  for (var i=0; i<36; i++) {
    let angle = sin(f32(i) * 2.41) * 1.24;
    let dir = vec2f(sin(angle), cos(angle));
    let q = k * dot(p, dir) + sqrt(9.81 * k) * v.time + f32(i) * 17.43;
    let weight = (1. - smoothstep(.55, 2.8, k * footprint));
    lost += 1. - weight * weight;
    g += dir * (weight * b * cos(q) * (1. + .4 * sin(q)));
    k *= 1.127;
  }
  // 風を変えても位相が飛ばないよう、さざ波の向きは固定する。
  // 低い光だけを横に分け、昼の足元では太陽の鏡像を保つ。
  let ripple = (1. - smoothstep(0., .18, v.wind)) * smoothstep(2., 6., length(p));
  let small = ripple * (1. - smoothstep(.2, .65, v.light.y));
  let waveX = vec4f(.43, -1.46, .86, -3.12);
  let waveZ = vec4f(4.7, 8.6, 13.2, 19.4);
  let waveK = sqrt(waveX * waveX + waveZ * waveZ);
  let weight = 1. - smoothstep(vec4f(.55), vec4f(2.8), waveK * footprint);
  let ripples = phase(p, waveX, waveZ, v.time * sqrt(9.81 * waveK));
  g += slope(ripples, small * weight * .011 / waveK, waveX, waveZ, 0.);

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
  // 細波の消えた一次調波の分散。沖の代用法線は主波だけを表す。
  let removed = .5 * b * b * (lost * f * f + 36. * (1. - f * f));
  let variance = removed + .5 * small * small * .011 * .011 * (4. - dot(weight, weight) * f * f);
  return vec4f(normalize(vec3f(-g.x, 1., -g.y)), variance);
}

// 反射方向に幅を持たせる。遠くの波ほど同じ角度差で高さが大きく変わる。
fn bounce(p: vec3f, r: vec3f, sun: vec3f, visibility: f32) -> vec4f {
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
    let light = sky(reflect(r, n), sun, visibility, true);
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

fn sky(d: vec3f, sun: vec3f, visibility: f32, reflected: bool) -> vec3f {
  let a = length(d - sun);
  let h = max(d.y, 0.);
  let radius = mix(.019, .007, v.light.z);
  let edge = mix(.001, .8 * v.pixel, v.light.z);
  let disk = 1. - smoothstep(radius - edge, radius + edge, a);
  // 水面では別に細波の光沢を足すので、月の円盤の重複分を抑える。
  let strength = select(1., 1. - .8 * v.light.z, reflected);
  let glow = v.glow * visibility;
  let horizon = mix(v.horizon, v.haze, exp(-a * 2.8));
  let blue = v.blue;
  return mix(blue, horizon, exp(-h * 13.)) + glow * (.048 / (.015 + a) + 3.5 * exp(-a * 10.))
    + visibility * strength * v.disk * disk;
}

@fragment fn sea(in: FullOut) -> @location(0) vec4f {
  let uv = (in.uv - .5) * vec2f(v.aspect, -1.);
  let d = normalize(vec3f(uv.x, uv.y - .24, 1. + uv.y * .24));
  let sun = normalize(vec3f(clamp(v.light.x, -.155 * v.aspect, .155 * v.aspect), v.light.y, 1.));
  let local = height(vec2f(0.));
  let ride = .28 * dot(v.amplitude0, sin(v.phase0));
  let eye = vec3f(0., max(local + .26, 1.12 + .16 * storm() + ride * storm() + .035 * sin(v.time * 1.8)), 0.);
  // 同じ光源方向の雲を反射の各歩で引き直さない。
  let visibility = 1. - .68 * clouds(sun);
  var color = sky(d, sun, visibility, false);
  if (d.y > 0.) {
    color = mix(color + stars(d), color * .58 + v.cloud, clouds(d));
  }
  let t = trace(eye, d);
  if (t >= 0.) {
    let p = eye + d * t;
    let surface = normal(p.xz, t * v.pixel / max(.22, -d.y), eye.y);
    // 風波で裏を向いた面を視線とほぼ平行に戻す。水平線では平面のままにする。
    let raw = surface.xyz;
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
    // さざ波で明滅しないよう、逆光が透ける斜面は長い波の向きで決める。
    let g = gradient(p.xz);
    let back = smoothstep(.64, .97, dot(d, sun)) * (1. - smoothstep(.18, .55, sun.y));
    let thin = smoothstep(.04, .39, elevation) * smoothstep(.03, .34, dot(g, sun.xz));
    let transmittedLight = vec3f(.002, .14, .095) * back * thin * visibility * (1. - .94 * v.light.z);
    let water = transmittedLight + v.water * exp(-vec3f(2., 1.5, 1.16) * path)
      + v.scatter * smoothstep(-.18, .49, elevation) * max(0., dot(-n, sun));
    let wave = bounce(p, r, sun, visibility);
    // 水平線より下を向いた反射を空の色で一様に塗らず、水中の色に近づける。
    let skyWeight = mix(smoothstep(-.65, .025, r.y), smoothstep(-.06, .13, r.y), .7 * fade(p.xz));
    let horizon = mix(water, sky(r, sun, visibility, true), skyWeight);
    let reflected = horizon * (1. - wave.a) + wave.rgb;
    let noon = smoothstep(.25, .76, v.light.y);
    let nearby = 1. - noon * smoothstep(2., 7., t / distanceScale());
    let distance = t / distanceScale();
    let unresolved = 1. - fade(p.xz);
    // 傾きのばらつきが増えると反射が広がる分、光の中心は弱くなる。
    let variance = surface.w * mix(.012, .29, unresolved);
    let diff = r - sun;
    // 昼の凪では太陽の円盤がそのまま映るので、周囲のきらめきを絞る。
    let calm = noon * (1. - smoothstep(0., .28, v.wind));
    let quiet = 1. - smoothstep(0., .23, v.wind);
    let focus = mix(v.sharpness, mix(1600., 3900., v.light.z), quiet * (1. - noon));
    let sharp = mix(focus, 4500., calm);
    let spreadLight = 1. + sharp * variance;
    let offset = diff * vec3f(1. + unresolved * 1.4, 1., 1.);
    let sparkle = nearby * mix(1., .12, calm) * exp(-sharp * dot(offset, offset) / spreadLight) / sqrt(spreadLight);
    color = mix(water, reflected, fresnel) + visibility * sparkle * v.glint * (1. - wave.a);
    let air = sky(d, sun, visibility, false) * v.fog * .92;
    color = mix(color, air, 1. - exp(-.0035 * distance - .000004 * distance * distance));
  }
  return vec4f(pow(color / (color + .63), vec3f(.55)), 1.);
}
