// 三角形を奥行き付きで塗る。p は画面の座標（x 右、y 下、z は手前が大きい）、color は面ごとの表と裏の色。
#include <math.h>

void raster(const float *p, const int *t, int tris, const float *color, int w, int h, float *depth, float *out) {
  for (int k = 0; k < tris; k++) {
    const float *a = p + 3 * t[3 * k], *b = p + 3 * t[3 * k + 1], *c = p + 3 * t[3 * k + 2];
    float area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (fabsf(area) < 1e-9f) continue;
    int x0 = fmaxf(0, ceilf(fminf(a[0], fminf(b[0], c[0])))), x1 = fminf(w - 1, floorf(fmaxf(a[0], fmaxf(b[0], c[0]))));
    int y0 = fmaxf(0, ceilf(fminf(a[1], fminf(b[1], c[1])))), y1 = fminf(h - 1, floorf(fmaxf(a[1], fmaxf(b[1], c[1]))));
    const float *q = color + 6 * k + (area < 0 ? 0 : 3);
    for (int y = y0; y <= y1; y++)
      for (int x = x0; x <= x1; x++) {
        float u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
        float v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        float z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
        int i = y * w + x;
        if (z <= depth[i]) continue;
        depth[i] = z;
        for (int j = 0; j < 3; j++) out[3 * i + j] = q[j];
      }
  }
}
