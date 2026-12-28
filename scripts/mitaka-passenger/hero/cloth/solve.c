// 布の計算（XPBD、小刻みな時間で 1 回ずつ解く）。長さは m、重さは kg、時間は秒、Y が上。
// 参考: Macklin ほか "Small Steps in Physics Simulation"（2019）、Bergou ほか "A Quadratic Bending Model for
// Inextensible Surfaces"（2006）
#include <math.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
  float x, y, z;
} V3;
static inline V3 v3(float x, float y, float z) { return (V3){x, y, z}; }
static inline V3 add(V3 a, V3 b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V3 sub(V3 a, V3 b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V3 mul(V3 a, float k) { return v3(a.x * k, a.y * k, a.z * k); }
static inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V3 a) { return sqrtf(dot(a, a)); }
static inline V3 cross(V3 a, V3 b) {
  return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
}
static inline V3 mix(V3 a, V3 b, float t) { return add(a, mul(sub(b, a), t)); }

typedef struct {
  int verts, edges, hinges, tris, frames, hit_verts, hit_tris, substeps;
  float dt, gravity, drag, viscosity, friction, thickness, gap, untangle;
} Info;

// 三角形の上でいちばん近い点の重心座標
static V3 nearest(V3 p, V3 a, V3 b, V3 c) {
  V3 ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  float d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return v3(1, 0, 0);
  V3 bp = sub(p, b);
  float d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return v3(0, 1, 0);
  float vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    float v = d1 / (d1 - d3);
    return v3(1 - v, v, 0);
  }
  V3 cp = sub(p, c);
  float d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return v3(0, 0, 1);
  float vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    float w = d2 / (d2 - d6);
    return v3(1 - w, 0, w);
  }
  float va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    float w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return v3(0, 1 - w, w);
  }
  float s = 1 / (va + vb + vc);
  return v3(1 - (vb + vc) * s, vb * s, vc * s);
}

static inline V3 at(const V3 *x, const int *t, V3 w) {
  return add(add(mul(x[t[0]], w.x), mul(x[t[1]], w.y)), mul(x[t[2]], w.z));
}

static void normals(const V3 *x, int n, const int *t, int tris, V3 *out) {
  memset(out, 0, sizeof(V3) * n);
  for (int k = 0; k < tris; k++) {
    const int *f = t + 3 * k;
    V3 c = cross(sub(x[f[1]], x[f[0]]), sub(x[f[2]], x[f[0]]));
    for (int j = 0; j < 3; j++) out[f[j]] = add(out[f[j]], c);
  }
  for (int i = 0; i < n; i++) out[i] = mul(out[i], 1 / fmaxf(len(out[i]), 1e-12f));
}

// 三角形を、触れるマスすべてに登録する格子
typedef struct {
  int *head, *next, *item, used, room;
  float size;
} Grid;
#define CELLS (1 << 17)
static inline unsigned cell(int x, int y, int z) {
  return ((unsigned)x * 73856093u ^ (unsigned)y * 19349663u ^ (unsigned)z * 83492791u) & (CELLS - 1);
}
static void fill(Grid *g, const V3 *x, const int *t, int tris, float size, float pad) {
  if (!g->head) g->head = malloc(sizeof(int) * CELLS);
  memset(g->head, -1, sizeof(int) * CELLS);
  g->used = 0;
  g->size = size;
  for (int k = 0; k < tris; k++) {
    V3 a = x[t[3 * k]], b = x[t[3 * k + 1]], c = x[t[3 * k + 2]];
    int lo[3], hi[3];
    float A[3] = {a.x, a.y, a.z}, B[3] = {b.x, b.y, b.z}, C[3] = {c.x, c.y, c.z};
    for (int j = 0; j < 3; j++) {
      lo[j] = (int)floorf((fminf(A[j], fminf(B[j], C[j])) - pad) / size);
      hi[j] = (int)floorf((fmaxf(A[j], fmaxf(B[j], C[j])) + pad) / size);
    }
    for (int i = lo[0]; i <= hi[0]; i++)
      for (int j = lo[1]; j <= hi[1]; j++)
        for (int l = lo[2]; l <= hi[2]; l++) {
          if (g->used == g->room) {
            g->room = g->room ? g->room * 2 : 1 << 18;
            g->next = realloc(g->next, sizeof(int) * g->room);
            g->item = realloc(g->item, sizeof(int) * g->room);
          }
          unsigned h = cell(i, j, l);
          g->item[g->used] = k;
          g->next[g->used] = g->head[h];
          g->head[h] = g->used++;
        }
  }
}
static int look(const Grid *g, V3 p) {
  return g->head[cell((int)floorf(p.x / g->size), (int)floorf(p.y / g->size), (int)floorf(p.z / g->size))];
}

#define NEAR 10
#define TOUCH 8
typedef struct {
  int tri[NEAR], count, best[2];
} Near;
typedef struct {
  int tri[TOUCH], count;
  float side[TOUCH];
} Touch;

static void edges(const Info *in, V3 *x, const float *w, const int *edge, const float *length, const float *stretch,
                  const float *squash, float scale, int back) {
  for (int q = 0; q < in->edges; q++) {
    int k = back ? in->edges - 1 - q : q, i = edge[2 * k], j = edge[2 * k + 1];
    V3 d = sub(x[i], x[j]);
    float l = len(d), c = l - length[k], sum = w[i] + w[j];
    if (sum == 0 || l < 1e-9f) continue;
    d = mul(d, -c / (l * (sum + (c > 0 ? stretch[k] : squash[k]) * scale)));
    x[i] = add(x[i], mul(d, w[i]));
    x[j] = sub(x[j], mul(d, w[j]));
  }
}

static void hinges(const Info *in, V3 *x, const float *w, const int *hinge, const float *bend, const float *soft,
                   float scale, int back) {
  for (int q = 0; q < in->hinges; q++) {
    int k = back ? in->hinges - 1 - q : q;
    const int *i = hinge + 4 * k;
    const float *c = bend + 4 * k;
    V3 e = v3(0, 0, 0);
    float sum = 0;
    for (int j = 0; j < 4; j++) e = add(e, mul(x[i[j]], c[j])), sum += w[i[j]] * c[j] * c[j];
    if (sum == 0) continue;
    float g = -1 / (sum + soft[k] * scale);
    for (int j = 0; j < 4; j++) x[i[j]] = add(x[i[j]], mul(e, g * c[j] * w[i[j]]));
  }
}

// edge: 頂点 2 つ、長さ、伸びと縮みの柔らかさ。hinge: 頂点 4 つ、重み 4 つ、柔らかさ。
// room: 体の頂点ごと、コマごとの、布を離しておく距離。
// layer: 0 身頃、1 身頃の脇より下、2 袖の付け根、3 袖、4 フード。hit_layer: 0 胴、1 腕、2 パンツ。
int solve(const Info *in, V3 *x, const float *w, const int *edge, const float *length, const float *stretch,
          const float *squash, const int *hinge, const float *bend, const float *soft, const int *tri, const float *area,
          const V3 *rest, const int *layer, const float *hold, const V3 *goal, const int *hit_tri, const int *hit_layer,
          const V3 *hit, const float *room, V3 *out) {
  int n = in->verts;
  V3 *old = malloc(sizeof(V3) * n), *v = calloc(n, sizeof(V3)), *nor = malloc(sizeof(V3) * n);
  V3 *body = malloc(sizeof(V3) * in->hit_verts), *body0 = malloc(sizeof(V3) * in->hit_verts);
  V3 *bn = malloc(sizeof(V3) * in->hit_verts);
  Near *near = calloc(n, sizeof(Near));
  Touch *touch = calloc(n, sizeof(Touch));
  Grid big = {0}, small = {0};
  float h = in->dt / in->substeps, ih2 = 1 / (h * h);
  // 骨の動きに乗った速さから始める
  for (int f = 0; f < in->frames; f++) {
    const V3 *b0 = hit + (size_t)in->hit_verts * (f ? f - 1 : 0), *b1 = hit + (size_t)in->hit_verts * f;
    const float *r0 = room + (size_t)in->hit_verts * (f ? f - 1 : 0), *r1 = room + (size_t)in->hit_verts * f;
    const V3 *g0 = goal + (size_t)n * (f ? f - 1 : 0), *g1 = goal + (size_t)n * f;
    float reach = 0.035f;
    fill(&big, b0, hit_tri, in->hit_tris, 0.03f, reach);
    for (int i = 0; i < n; i++) {
      Near *q = near + i;
      float far[NEAR];
      q->count = 0;
      for (int e = look(&big, x[i]); e >= 0; e = big.next[e]) {
        int k = big.item[e];
        const int *t = hit_tri + 3 * k;
        int seen = 0;
        for (int j = 0; j < q->count; j++) seen |= q->tri[j] == k;
        if (seen) continue;
        float d = len(sub(x[i], at(b0, t, nearest(x[i], b0[t[0]], b0[t[1]], b0[t[2]]))));
        if (d > reach || (q->count == NEAR && d >= far[NEAR - 1])) continue;
        int j = q->count < NEAR ? q->count++ : NEAR - 1;
        for (; j > 0 && far[j - 1] > d; j--) far[j] = far[j - 1], q->tri[j] = q->tri[j - 1];
        far[j] = d;
        q->tri[j] = k;
      }
      q->best[0] = q->best[1] = -1;
    }
    for (int s = 0; s < in->substeps; s++) {
      float t0 = (float)s / in->substeps, t1 = (float)(s + 1) / in->substeps;
      for (int i = 0; i < in->hit_verts; i++) body0[i] = mix(b0[i], b1[i], t0), body[i] = mix(b0[i], b1[i], t1);
      if (s % 5 == 0) {
        normals(body, in->hit_verts, hit_tri, in->hit_tris, bn);
        normals(x, n, tri, in->tris, nor);
      }
      if (s % 5 == 0 && in->gap > 0) {
        float r = 0.012f;
        fill(&small, x, tri, in->tris, 0.02f, r);
        for (int i = 0; i < n; i++) {
          Touch *q = touch + i, was = *q;
          float far[TOUCH];
          q->count = 0;
          if (w[i] == 0) continue;
          for (int e = look(&small, x[i]); e >= 0; e = small.next[e]) {
            int k = small.item[e];
            const int *t = tri + 3 * k;
            if (t[0] == i || t[1] == i || t[2] == i) continue;
            int same = (layer[i] == 4) == (layer[t[0]] == 4);
            V3 c = mul(add(add(rest[t[0]], rest[t[1]]), rest[t[2]]), 1 / 3.f);
            if (same && len(sub(c, rest[i])) < 0.01f) continue;
            int seen = 0;
            for (int j = 0; j < q->count; j++) seen |= q->tri[j] == k;
            if (seen) continue;
            V3 b = nearest(x[i], x[t[0]], x[t[1]], x[t[2]]);
            V3 d = sub(x[i], at(x, t, b));
            float m = len(d);
            if (m > r || (q->count == TOUCH && m >= far[TOUCH - 1])) continue;
            int j = q->count < TOUCH ? q->count++ : TOUCH - 1;
            for (; j > 0 && far[j - 1] > m; j--) far[j] = far[j - 1], q->tri[j] = q->tri[j - 1], q->side[j] = q->side[j - 1];
            far[j] = m;
            q->tri[j] = k;
            float turn = dot(d, at(nor, t, b)) < 0 ? -1 : 1;
            // 袖と身頃は必ず表どうしが向き合う。裏へ抜けていたら戻す
            if ((layer[i] == 3 && layer[t[0]] < 2) || (layer[i] < 2 && layer[t[0]] == 3)) turn = 1;
            // 前から近くにある面は、初めに決めた側を保つ。決め直すと、すれ違ったあとの向きを正しいとみなす
            for (int l = 0; l < was.count; l++)
              if (was.tri[l] == k) turn = was.side[l];
            q->side[j] = turn;
          }
        }
      }
      for (int i = 0; i < n; i++) {
        old[i] = x[i];
        if (w[i] == 0) {
          x[i] = mix(g0[i], g1[i], t1);
          continue;
        }
        // 空気は面を押す向きにだけ効かせる
        float vn = dot(v[i], nor[i]);
        float a = in->drag * area[i] * w[i] * fabsf(vn);
        v[i] = sub(v[i], mul(nor[i], vn * (1 - 1 / (1 + a * h))));
        v[i].y -= in->gravity * h;
        x[i] = add(x[i], mul(v[i], h));
      }
      for (int i = 0; i < n; i++) {
        if (hold[i] <= 0 || w[i] == 0) continue;
        float a = ih2 * hold[i];
        x[i] = add(x[i], mul(sub(mix(g0[i], g1[i], t1), x[i]), w[i] / (w[i] + a)));
      }
      // 決まった順に 1 回だけ解くと、順番の偏りで揺れが育つ。同じ刻みの中で往復して打ち消す
      edges(in, x, w, edge, length, stretch, squash, 2 * ih2, 0);
      hinges(in, x, w, hinge, bend, soft, 2 * ih2, 0);
      hinges(in, x, w, hinge, bend, soft, 2 * ih2, 1);
      edges(in, x, w, edge, length, stretch, squash, 2 * ih2, 1);
      if (in->gap > 0)
        for (int i = 0; i < n; i++) {
          Touch *q = touch + i;
          for (int j = 0; j < q->count; j++) {
            const int *t = tri + 3 * q->tri[j];
            V3 b = nearest(x[i], x[t[0]], x[t[1]], x[t[2]]);
            V3 p = at(x, t, b), d = sub(x[i], p);
            V3 m = mul(cross(sub(x[t[1]], x[t[0]]), sub(x[t[2]], x[t[0]])), q->side[j]);
            float ml = len(m);
            if (ml < 1e-12f) continue;
            m = mul(m, 1 / ml);
            float depth = in->gap - dot(d, m);
            // 三角形の外側で横に離れているときは触れていない
            if (depth <= 0 || len(sub(d, mul(m, dot(d, m)))) > 0.003f) continue;
            depth = fminf(depth, in->untangle);
            float sum = w[i] + w[t[0]] * b.x * b.x + w[t[1]] * b.y * b.y + w[t[2]] * b.z * b.z;
            float close = -dot(sub(sub(x[i], old[i]), sub(p, at(old, t, b))), m);
            float extra = fmaxf(0, depth - fmaxf(0, close)) / sum;
            old[i] = add(old[i], mul(m, extra * w[i]));
            old[t[0]] = sub(old[t[0]], mul(m, extra * w[t[0]] * b.x));
            old[t[1]] = sub(old[t[1]], mul(m, extra * w[t[1]] * b.y));
            old[t[2]] = sub(old[t[2]], mul(m, extra * w[t[2]] * b.z));
            m = mul(m, depth / sum);
            x[i] = add(x[i], mul(m, w[i]));
            x[t[0]] = sub(x[t[0]], mul(m, w[t[0]] * b.x));
            x[t[1]] = sub(x[t[1]], mul(m, w[t[1]] * b.y));
            x[t[2]] = sub(x[t[2]], mul(m, w[t[2]] * b.z));
          }
        }
      for (int i = 0; i < n; i++) {
        Near *q = near + i;
        if (!q->count || w[i] == 0) continue;
        // 脇では腕と胴の両方に触れるので、いちばん近い面を腕と腕以外で 1 つずつ選ぶ
        if (s % 4 == 0) {
          float low[2] = {1e9f, 1e9f};
          q->best[0] = q->best[1] = -1;
          for (int j = 0; j < q->count; j++) {
            const int *t = hit_tri + 3 * q->tri[j];
            int c = hit_layer[q->tri[j]] == 1;
            float d = len(sub(x[i], at(body, t, nearest(x[i], body[t[0]], body[t[1]], body[t[2]]))));
            if (d < low[c]) low[c] = d, q->best[c] = j;
          }
        }
        for (int c = 0; c < 2; c++) {
          if (q->best[c] < 0) continue;
          const int *t = hit_tri + 3 * q->tri[q->best[c]];
          V3 b = nearest(x[i], body[t[0]], body[t[1]], body[t[2]]);
          V3 p = at(body, t, b), d = sub(x[i], p), m = at(bn, t, b);
          m = mul(m, 1 / fmaxf(len(m), 1e-6f));
          float away = 0;
          for (int j = 0; j < 3; j++) away += (&b.x)[j] * (r0[t[j]] + (r1[t[j]] - r0[t[j]]) * t1);
          // 身頃から見た腕、袖から見た胴との間には、もう 1 枚の布が入る
          if (c ? layer[i] < 2 : layer[i] == 3 && hit_layer[q->tri[q->best[c]]] == 0) away += in->gap;
          // 筒の切り口や鋭い角では、面の向きと離れた向きが合わない。触れていないとみなす
          if (len(d) > fabsf(away) && fabsf(dot(d, m)) < 0.5f * len(d)) continue;
          float depth = away - dot(d, m);
          if (depth <= 0) continue;
          V3 slide = sub(sub(x[i], old[i]), sub(p, at(body0, t, b)));
          // 前からのめり込みを戻す分まで速度に入れると、布が跳ねて震え続ける
          float extra = depth - fmaxf(0, -dot(slide, m));
          if (extra > 0) old[i] = add(old[i], mul(m, extra));
          x[i] = add(x[i], mul(m, depth));
          // 体の面に対して横へ滑った分を、押し戻した深さに応じて止める
          slide = sub(slide, mul(m, dot(slide, m)));
          float sl = len(slide);
          if (sl > 1e-9f) x[i] = sub(x[i], mul(slide, fminf(1, in->friction * depth / sl)));
        }
      }
      for (int i = 0; i < n; i++) v[i] = mul(sub(x[i], old[i]), 1 / h);
      float k = 0.5f * (1 - expf(-in->viscosity * h));
      for (int q = 0; q < in->edges; q++) {
        int i = edge[2 * q], j = edge[2 * q + 1];
        float sum = w[i] + w[j];
        if (sum == 0) continue;
        V3 d = mul(sub(v[j], v[i]), k / sum);
        v[i] = add(v[i], mul(d, w[i]));
        v[j] = sub(v[j], mul(d, w[j]));
      }
    }
    memcpy(out + (size_t)n * f, x, sizeof(V3) * n);
    for (int i = 0; i < n; i++)
      if (!isfinite(x[i].x)) return f + 1;
  }
  free(old), free(v), free(nor), free(body), free(body0), free(bn), free(near), free(touch);
  free(big.head), free(big.next), free(big.item), free(small.head), free(small.next), free(small.item);
  return 0;
}
