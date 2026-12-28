// 計算した布の検査。solve.c と同じ格子を使う。
#include "solve.c"

static int crosses(V3 a, V3 b, V3 p, V3 q, V3 r, float *at) {
  V3 d = sub(b, a), u = sub(q, p), v = sub(r, p), h = cross(d, v);
  float det = dot(u, h);
  if (fabsf(det) < 1e-14f) return 0;
  float f = 1 / det;
  V3 o = sub(a, p);
  float s = f * dot(o, h);
  if (s < 0 || s > 1) return 0;
  V3 g = cross(o, u);
  float t = f * dot(d, g);
  if (t < 0 || s + t > 1) return 0;
  *at = f * dot(v, g);
  return *at >= 0;
}

// 布の辺が布の面を貫く組。頂点を共有する組は除く。pair に辺と面の番号を書き、組の数を返す。
int pierce(const V3 *x, const int *edge, int edges, const int *tri, int tris, int *pair, int room) {
  Grid g = {0};
  int *seen = malloc(sizeof(int) * tris), found = 0;
  memset(seen, -1, sizeof(int) * tris);
  fill(&g, x, tri, tris, 0.02f, 0);
  for (int e = 0; e < edges; e++) {
    int i = edge[2 * e], j = edge[2 * e + 1];
    V3 a = x[i], b = x[j];
    int lo[3], hi[3];
    float A[3] = {a.x, a.y, a.z}, B[3] = {b.x, b.y, b.z};
    for (int k = 0; k < 3; k++) lo[k] = (int)floorf(fminf(A[k], B[k]) / 0.02f), hi[k] = (int)floorf(fmaxf(A[k], B[k]) / 0.02f);
    for (int u = lo[0]; u <= hi[0]; u++)
      for (int v = lo[1]; v <= hi[1]; v++)
        for (int w = lo[2]; w <= hi[2]; w++)
          for (int c = g.head[cell(u, v, w)]; c >= 0; c = g.next[c]) {
            int k = g.item[c];
            const int *t = tri + 3 * k;
            if (seen[k] == e) continue;
            seen[k] = e;
            float s;
            if (t[0] == i || t[1] == i || t[2] == i || t[0] == j || t[1] == j || t[2] == j) continue;
            if (!crosses(a, b, x[t[0]], x[t[1]], x[t[2]], &s) || s > 1) continue;
            if (found < room) pair[2 * found] = e, pair[2 * found + 1] = k;
            found++;
          }
  }
  free(seen), free(g.head), free(g.next), free(g.item);
  return found;
}

// 点から向き way へ進んで、どの面にも当たらない点に 1 を書く。外から直接見える所。
// 向きごとに面を平面へ投影し、格子で候補を絞る。
void bare(const V3 *p, int points, const V3 *way, int ways, const V3 *x, int verts, const int *tri, int tris,
          unsigned char *out) {
  Grid g = {0};
  V3 *flat = malloc(sizeof(V3) * verts);
  memset(out, 0, points);
  for (int w = 0; w < ways; w++) {
    V3 d = mul(way[w], 1 / len(way[w])), u = cross(d, fabsf(d.y) < 0.9f ? v3(0, 1, 0) : v3(1, 0, 0));
    u = mul(u, 1 / len(u));
    V3 v = cross(d, u);
    for (int i = 0; i < verts; i++) flat[i] = v3(dot(x[i], u), dot(x[i], v), 0);
    fill(&g, flat, tri, tris, 0.01f, 0);
    for (int i = 0; i < points; i++) {
      if (out[i]) continue;
      V3 b = add(p[i], mul(d, 5));
      int hit = 0;
      float s;
      for (int c = look(&g, v3(dot(p[i], u), dot(p[i], v), 0)); c >= 0 && !hit; c = g.next[c]) {
        const int *t = tri + 3 * g.item[c];
        hit = crosses(p[i], b, x[t[0]], x[t[1]], x[t[2]], &s) && s <= 1;
      }
      out[i] = !hit;
    }
  }
  free(flat), free(g.head), free(g.next), free(g.item);
}

// 面を格子に広げ、いちばん外の面までの値を残す。p は格子の座標 x, y と値
void outer(const float *p, const int *t, int tris, int w, int h, float *out) {
  for (int k = 0; k < tris; k++) {
    const float *a = p + 3 * t[3 * k], *b = p + 3 * t[3 * k + 1], *c = p + 3 * t[3 * k + 2];
    float area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (fabsf(area) < 1e-9f) continue;
    int x0 = fmaxf(0, ceilf(fminf(a[0], fminf(b[0], c[0])))), x1 = fminf(w - 1, floorf(fmaxf(a[0], fmaxf(b[0], c[0]))));
    int y0 = fmaxf(0, ceilf(fminf(a[1], fminf(b[1], c[1])))), y1 = fminf(h - 1, floorf(fmaxf(a[1], fmaxf(b[1], c[1]))));
    for (int y = y0; y <= y1; y++)
      for (int x = x0; x <= x1; x++) {
        float u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
        float v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        float z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
        if (z > out[y * w + x]) out[y * w + x] = z;
      }
  }
}
