"""MPFB の基準体を、駅の骨格の初期姿勢で用意する（Y 上、正面 +Z、m）。"""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / 'scripts/mitaka-passenger'))
from body import fit


def body():
    p, faces, weights, rig = fit(Path(os.environ.get('HERO_INPUT', '.work/passenger')).resolve())
    used = sorted({i for f in faces for i in f})
    remap = {a: b for b, a in enumerate(used)}
    return p[used], [[remap[i] for i in f] for f in faces], [weights.get(i, {}) for i in used], rig
