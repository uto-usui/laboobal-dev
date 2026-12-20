"""東の通路の石。空隙と石灰質の粒、曇った研磨跡を同じ高さ分布から焼く。"""

import numpy as np
from coatings import textures


def finish():
    n = 1024
    rng = np.random.default_rng(1729)

    def field(width, height):
        return textures.periodic(rng, n, width, height)

    bed = field(6, 9)
    cloud = field(18, 21)
    sand = field(76, 103)
    mineral = field(231, 263)
    shells = field(466, 539)
    pores = rng.standard_normal((n, n))
    # 小さな穴が一様に出ないよう、層が細かい所に集める。
    chalk = np.clip((mineral + 0.53 * sand + 0.26 * cloud - 0.82) * 0.621, 0, 1)
    vein = np.exp(
        -np.square(
            (0.631 * bed + 0.442 * cloud + 0.224 * sand + 0.073 * mineral - 0.21)
            / 0.123
        )
    )
    void = np.clip((-mineral - 0.539 * shells + 0.343 * cloud - 1.02) * 0.824, 0, 1)
    pit = np.clip(-pores - 0.31 * sand - 0.317 * shells - 1.283, 0, 1)
    scar = field(46, 4)
    scuff = field(149, 17)
    luma = 202 + 4.1 * bed + 5.9 * cloud + 7.1 * sand + 10.9 * shells + 9.4 * pores
    luma += 17.8 * chalk + 10.3 * vein - 41.1 * void - 33.1 * pit
    clay = 0.71 * cloud + 0.292 * mineral + 0.234 * sand
    rgb = np.stack([luma + 4 * clay, luma, luma - 5.82 * clay], axis=-1)
    height = (
        0.114 * sand
        + 0.075 * mineral
        + 0.104 * pores
        + 0.154 * shells
        - 0.47 * void
        - 0.36 * pit
        + 0.038 * scuff
    )
    slope = [np.roll(height, 1, i) - np.roll(height, -1, i) for i in (1, 0)]
    normal = np.stack([*slope, np.ones_like(bed) * 2.327], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    polish = (
        0.226 * scar
        + 0.273 * scuff
        + 0.355 * cloud
        + 0.441 * sand
        + 0.573 * mineral
        + 0.755 * void
        + 0.46 * pores
    )
    rough = np.clip(0.413 + 0.095 * textures.norm(polish), 0.136, 0.871)
    occlusion = np.clip(0.978 - 0.133 * void - 0.167 * pit, 0.612, 1.0)
    orm = np.stack([occlusion, rough, np.ones_like(rough)], axis=-1)
    return np.clip(rgb, 142, 232), 127.5 * (1 + normal), orm * 255
