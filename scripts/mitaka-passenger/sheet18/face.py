"""旧版の書き出し。新しい手順と同じ目印を使う。"""

from hero.fit import solve
from hero.head import build, sample_sheet
from sheet18.hair import grow, outline
from study.settings import profile


def head(points, faces, weights, arm, sheet):
    build(
        points,
        faces,
        weights,
        arm,
        sample=sample_sheet(sheet, 18),
        fit=solve(profile(18)["fit"]),
        edge=outline,
        hair=grow,
    )
