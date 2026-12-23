"""陳列台の正面を基準にする。右、上、通路へ向かう距離が正。"""

from math import ceil, cos, pi, sin

import numpy as np
import workshop as w
from workshop import Y, Z, m, member, pipe, sheet, unit


def rotate(a=0, tilt=0, roll=0):
    c, s = cos(a), sin(a)
    mat = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    if tilt:
        c, s = cos(tilt), sin(tilt)
        mat = mat @ np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    if roll:
        c, s = cos(roll), sin(roll)
        mat = mat @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return mat


class Front:
    def __init__(self, x=0, y=0, z=0, normal=Z, basis=None):
        self.origin = np.array([x, y, z])
        self.basis = (
            np.column_stack((np.cross(Y, normal), Y, normal))
            if basis is None
            else basis
        )
        self.u, self.up, self.n = self.basis.T

    def __call__(self, x, y, z):
        return self.origin + self.basis @ np.array([x, y, z])

    def local(self, x, y, z, yaw=0, tilt=0, roll=0):
        return Front(*self(x, y, z), basis=self.basis @ rotate(yaw, tilt, roll))

    def box(self, mat, x, y, z, a, b, c, r=0.0025, tint=1, segments=3):
        # 端面を短辺の中央へ置くと木口の模様が正面に出る。長手に沿わせる。
        size = np.array([a, b, c])
        i = int(size.argmax())
        axis = size[i] * 0.5 * self.basis[:, i]
        p = self(x, y, z)
        member(
            mat,
            p - axis,
            p + axis,
            size[(i + 1) % 3],
            size[(i + 2) % 3],
            self.basis[:, (i + 1) % 3],
            r,
            tint=tint,
            segments=segments,
        )

    def beam(self, mat, p, q, width, depth, r=0.0024, axis=Z, tint=1):
        member(mat, self(*p), self(*q), width, depth, self.basis @ axis, r, tint=tint)

    def tube(self, mat, p, q, r, n=0, bevel=0.0012, tint=1):
        pipe(
            mat,
            self(*p),
            self(*q),
            r,
            n or max(16, ceil(pi / np.arccos(1 - min(0.000095 / r, 0.3)))),
            bevel,
            tint,
        )

    def round(self, mat, x, y, z, r, h, axis=Y, n=0, bevel=0.0013, tint=1):
        p = np.array([x, y, z])
        self.tube(mat, p - axis * 0.5 * h, p + axis * 0.5 * h, r, n, bevel, tint)

    def mark(self, mat, x, y, z, a, b, thick=0.004, area=(0, 0, 1, 1), bend=None):
        sheet(
            mat,
            self(x, y, z),
            self.u * a,
            -self.up * b,
            thick=thick,
            area=area,
            bend=bend,
        )

    def sign(
        self,
        mat,
        x,
        y,
        z,
        a,
        b,
        frame="Aluminium",
        depth=0.032,
        edge=0.013,
        glass=False,
    ):
        w.pane(mat, self(x, y, z), a, b, self.n, frame, depth, edge, glazing=glass)

    def place(
        self, name, x, y, z, yaw=0, *, tilt=0, roll=0, scale=(1, 1, 1), tint=(1, 1, 1)
    ):
        m.place(name, self(x, y, z), self.basis @ rotate(yaw, tilt, roll), scale, tint)

    def screw(self, x, y, z, axis=Z, kind="Screw"):
        w.bolt(self(x, y, z), self.basis @ axis, kind)


def rings(mat, grid, error, tint=1, closed=False):
    # 輪の継ぎ目だけ頂点を複製し、そこで法線の補間と木目が切れないようにする。
    rows, cols, _ = grid.shape
    s = grid[:, :-1]
    tang = np.roll(s, -1, 1) - np.roll(s, 1, 1)
    tangent = np.concatenate([tang, tang[:, :1]], axis=1)
    along = np.gradient(grid, axis=0)
    if closed:
        along[0] = along[-1] = grid[1] - grid[-2]
    normal = unit(np.cross(tangent, along))

    # 変形したところでも密度が不足しないよう、各区間で最も長く伸びる位置を使う。
    def steps(axis):
        spans = np.linalg.norm(np.diff(grid, axis=axis), axis=2)
        return np.r_[0, np.cumsum(spans.max(axis=1 - axis))]

    uv = np.stack(np.meshgrid(steps(1), steps(0)), axis=-1)
    m.add(mat, grid, normal, m.grid(rows, cols), uv * 1.15, tint)
    m.curve_extent(grid, error)
    if not closed:
        for layer, sign in ((0, -1), (-1, 1)):
            rim = grid[layer, :-1] - grid[layer, :-1].mean(axis=0)
            t = unit(np.cross(rim, np.roll(rim, -1, axis=0)).sum(axis=0)) * sign
            m.disc(mat, grid[layer], t)


def oval(mat, at, radii, shape=0, seed=0, basis=None, power=1, limit=0.000143):
    """焼き縮みと膨らみを持つ塊。表皮と中身をつなぎ、半分の刻みでも輪郭を照合する。"""
    rx, ry, rz = radii
    basis = np.eye(3) if basis is None else basis
    radius = max(rx, ry, rz)

    def profile(n):
        a, b = np.meshgrid(
            np.linspace(0, 2 * pi, n + 1),
            np.linspace(-pi / 2 + 0.039, pi / 2 - 0.039, n // 2 + 1),
        )
        c = np.cos(b)
        x, z = c * np.cos(a), -c * np.sin(a)
        y = np.sin(b)
        if shape:
            f = shape * (
                0.47 * np.sin(x * 4.8 + seed + y) * np.cos(z * 6.7 - seed)
                + 0.18 * np.cos(z * 9.0 + seed + y * 5)
                + 0.22 * np.sin(y * 6.0 + x * 4.0 - seed)
            )
            x = x * (1 + f)
            z = z * (1 + f)
            y = y * (1 + c * c * f)
        if power != 1:
            # 軸上で導関数が発散しないよう、つぶした楕円の中央をなだらかにする。
            x, y, z = (p * (0.027 + p * p) ** ((power - 1) * 0.5) for p in (x, y, z))
        surface = np.stack([rx * x, ry * y, rz * z], axis=-1)
        return surface

    n = max(12, 4 * ceil(0.25 * pi / np.arccos(1 - min(limit / radius, 0.4))))
    while True:
        fine = profile(n * 2)
        p = fine[::2, ::2]
        err = max(
            np.linalg.norm(sample - (a + b) / 2, axis=-1).max()
            for sample, a, b in (
                (fine[::2, 1::2], p[:, :-1], p[:, 1:]),
                (fine[1::2, ::2], p[:-1], p[1:]),
                (fine[1::2, 1::2], p[1:, :-1], p[:-1, 1:]),
            )
        )
        if err < limit:
            break
        n += max(4, 4 * ceil(((err / limit) ** 0.5 - 1) * n / 4))
        assert n <= 340, (mat, err, radii)
    p[:, -1] = p[:, 0]
    rings(mat, at + p @ basis.T, max(err, radius * 0.00092))


def bead(mat, center, r, rim, axis=Y):
    # つなぎ目のない巻き縁。中心線の誤差と断面の誤差を別々に見積もる。
    n, k = (
        max(16, ceil(pi / np.arccos(1 - min(0.000074 / z, 0.32)))) for z in (r, rim)
    )
    a = np.linspace(0, 2 * pi, n + 1)
    base = m.frame(axis)
    radial = np.cos(a[:, None]) * base[:, 1] + np.sin(a[:, None]) * base[:, 2]
    path = center + radial * r
    m.sweep(
        mat,
        path,
        np.cross(axis, radial),
        radial,
        m.round_section(rim, k),
        0,
        path_error=(r + rim) * (1 - cos(pi / n)),
    )


def downlight(name="PotLight"):
    m.part = name
    f = Front()
    f.round("Steel", 0, 0.002, 0, 0.072, 0.023)
    f.round("Ivory", 0, -0.007, 0, 0.066, 0.016)
    f.round("Lens", 0, -0.014, 0, 0.057, 0.014)
    f.round("Aluminium", 0, -0.021, 0, 0.05, 0.008)
    f.round("Lamp", 0, -0.024, 0, 0.043, 0.008)
    bead("Satin", -0.013 * Y, 0.063, 0.0035)


def cloth(f, x, y, z, width, drop, colour, point=True):
    """表裏がつながった織布。布の中央から裾へ行くほど折り目を深くする。"""
    axis = f.u
    amplitude = 0.0032 if point else 0.0047
    folds = 6 if point else 16
    n = folds * 42

    def section(u):
        h = (
            drop * (1 - 0.916 * (np.hypot(u, 0.048) - 0.048))
            if point
            else drop + 0.0027 * np.sin(u * 14)
        )
        a, b = np.meshgrid(np.linspace(0, pi / 2, 6), np.arange(4))
        phi = (a + b * pi / 2).ravel()
        cosines, sines = np.cos(phi), np.sin(phi)
        base = np.repeat([[0, 1], [-1, 1], [-1, -1], [0, -1]], 6, axis=0)
        r = 0.0021
        sy = (h[:, None] - 2 * r) * base[:, 0] + r * (cosines - 1)
        sz = base[:, 1] * (0.003 - r) + r * sines
        ripple = np.sin(u * pi * folds + np.sin(u * 14) * 0.36) + 0.24 * np.sin(
            (u + 0.28) * folds * 5.3
        )
        at = sz + amplitude * ripple[:, None] * (0.35 - 0.65 * sy / h[:, None])
        p = (
            f(x, y, z)
            + u[:, None, None] * width * 0.5 * axis
            + sy[:, :, None] * f.up
            + at[:, :, None] * f.n
        )
        return np.concatenate((p, p[:, :1]), axis=1)

    u = np.linspace(-1, 1, n * 2 + 1)
    full = section(u)
    grid = full[::2]
    delta = np.linalg.norm(full[1::2] - (grid[1:] + grid[:-1]) * 0.5, axis=2).max()
    # 表と裏の縫い目も一周させる。端には裾と同じ生地を張る。
    rings(colour, grid, delta + 0.0021 * (1 - cos(pi / 20)))


def medallion(f, mat, x, y, z, r, depth=0.009, n=204):
    """円盤の小口は巻き、表裏は正面から版を当てる。"""
    group = (m.part, mat)
    middle = f(x, y, z)
    direction = depth * 0.5 * f.n
    m.sweep(
        mat,
        [middle - direction, middle + direction],
        f.n,
        f.u,
        m.round_section(r, n),
        min(depth * 0.35, 0.0016),
        uv_scale=1.6,
    )
    for index in [-1, -2]:
        p, _normal, _tri, uv, _tint = m.arrays[group][index]
        uv[:] = 0.5 + ((p - middle) @ np.stack([f.u, -f.up], axis=1)) / (2 * r)


def turned(mat, profile, center=(0, 0, 0), sides=100, edge_error=0.000053):
    """縦断面を回す。始点を終点に戻す器だけ内側の壁を持つ。"""
    y, r = np.asarray(profile).T
    theta = np.linspace(0, 2 * pi, sides + 1)
    p = np.stack(
        (
            r[:, None] * np.cos(theta),
            y[:, None] * np.ones_like(theta),
            -r[:, None] * np.sin(theta),
        ),
        axis=2,
    )
    p[:, -1] = p[:, 0]
    rings(
        mat,
        p + center,
        r.max() * (1 - cos(pi / sides)) + edge_error,
        closed=profile[0] == profile[-1],
    )
