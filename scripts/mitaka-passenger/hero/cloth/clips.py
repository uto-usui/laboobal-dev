# /// script
# requires-python = ">=3.12"
# ///
"""matching/cloth.md の表にある全部の範囲を、simulate.py に渡す形で 1 行に 1 つ書き出す。

    uv run clips.py <名前の頭> [<何番目の組>/<組の数>]

ロックを長く持たないように分けて計算するときは、組を指定する。どの組も秒数がほぼ同じになる。
"""

import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve()
TABLE = HERE.parents[2] / "matching/cloth.md"
MOTION = HERE.parents[4] / "src/demos/mitaka-station/next/motion/matching.json"
# 1 本だけ変える設定（収録の名前、左右反転）。82_12 は、旋回で右の裾が袖口に引っかかり、前身頃が開いたままになる
CHANGE = {("82_12", False): dict(thickness=0.005, gap=0.004)}


def ranges():
    """収録の名前、始まり、終わり（秒）"""
    motion = json.loads(MOTION.read_text())
    long = {c["id"]: (c["frames"] - 1) / motion["fps"] for c in motion["clips"]}
    out = []
    for line in TABLE.read_text().splitlines():
        cells = [c.strip() for c in line.strip("|").split("|")]
        spans = re.findall(r"([\d.]+)〜([\d.]+)", cells[-1])
        name = cells[0].strip("`")
        if name not in long or not spans:
            continue
        for a, b in spans:
            # 表は 0.1 秒に丸めてあるので、収録より長い終わりは収録の長さにそろえる
            if float(b) > long[name] + 0.1:
                raise SystemExit(f"{name} の {b} 秒は収録（{long[name]:.2f} 秒）より後です")
            out.append((name, float(a), min(float(b), long[name])))
    missing = set(re.findall(r"^\| `?([\w-]+)`? .*[\d.]+〜[\d.]+ *\|$", TABLE.read_text(), re.M)) - set(long)
    if missing:
        raise SystemExit(f"matching.json に無い収録が表にあります: {sorted(missing)}")
    return out


if __name__ == "__main__":
    head, *part = sys.argv[1:]
    k, n = map(int, part[0].split("/")) if part else (1, 1)
    # 長い順に、いちばん軽い組へ入れる
    groups = [[] for _ in range(n)]
    for name, a, b in sorted(ranges(), key=lambda r: r[1] - r[2]):
        min(groups, key=lambda g: sum(q - p + 1.25 for _, p, q in g)).append((name, a, b))
    for name, a, b in groups[k - 1]:
        for mirrored in (False, True):
            opt = dict(clip=name, start=a, end=round(b, 4), **({"mirrored": True} if mirrored else {}), **CHANGE.get((name, mirrored), {}))
            print(f"{head}-{name}-{a:g}{'-m' if mirrored else ''}={json.dumps(opt, separators=(',', ':'))}")
