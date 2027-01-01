"""駅の座標は東、上、南の順。格子と床で水平範囲をそろえる。"""

from pathlib import Path

import numpy as np

root = Path(".work/light-bake")
origins = np.array([[-125, 0, -25], [-125, 0, -6]])
spacing = np.array([.5, .5, .5])
size = np.array([210, 10, 24])
step = .1
floor_y = .035
width, height = map(int, np.rint((size * spacing)[[0, 2]] / step))
cells = np.indices(size[::-1])[::-1].reshape(3, -1).T
grid = np.vstack([cells * spacing + origin + spacing / 2 for origin in origins])
