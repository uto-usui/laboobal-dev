"""設定画と数値を一人分のファイルから読む。単体の旧コマンドは 11 番を使う。"""

import json
import os
import re
from functools import cache
from itertools import pairwise
from pathlib import Path

VIEWS = ("front", "three_quarter", "profile")


@cache
def profile(number):
    if not isinstance(number, int) or number < 1:
        raise ValueError("設定画は正の番号で指定してください")
    path = Path(__file__).with_name("profiles") / f"{number:02d}.json"
    data = json.loads(path.read_text())
    if number != data["number"] or not re.fullmatch(r"[a-z][a-z0-9-]*", data["asset"]):
        raise ValueError(f"{path.name} の番号と出力名を確認してください")
    if set(data["crops"]) != set(VIEWS) or set(data["smile"]) - set(VIEWS):
        raise ValueError("顔の向きが不正です")
    for x, y, r, b in data["crops"].values():
        if not (0 <= x < r and 0 <= y < b and r - x == b - y):
            raise ValueError("顔の範囲は設定画内の正方形で指定してください")
    if data["hair"]["style"] not in ("raised", "fringe", "waves", "straight") or data[
        "clothes"
    ] not in (
        "jacket",
        "shirt",
        "winter",
        "wrap",
    ):
        raise ValueError("未対応の髪または衣服です")
    shoe = data.get("heel")
    if data["clothes"] == "wrap" and (
        not shoe
        or not 0 < shoe["stride"] <= 1
        or not shoe["heel"] < 0 < shoe["ball"]
        or shoe["rise"] <= 0
        or not 0 < shoe["pitch"] < 1.57
    ):
        raise ValueError("サンダルの支点と足首の高さ、傾き、歩幅を確認してください")
    if len(data["pose"]) != 3:
        raise ValueError("斜めからの確認用に体と首、頭の角度を指定してください")
    hair = data["hair"]
    if (
        hair["style"] == "fringe"
        and not {"lift", "sweep", "fall", "density", "ends"} <= hair.keys()
    ):
        raise ValueError(
            "前髪の持ち上げ、流れ、襟足の長さ、密度、毛先の座標を指定してください"
        )

    def curve(xs, *rows):
        if not all(b > a for a, b in pairwise(xs)) or any(
            len(xs) != len(row) for row in rows
        ):
            raise ValueError(f"{path.name} の曲線の順序と点数を確認してください")

    iris = data["skin"].get("iris")
    if iris is not None and (len(iris) != 4 or min(iris) <= 0):
        raise ValueError("虹彩の倍率と中心の座標は正の値で指定してください")
    if "envelope" in hair:
        shape = hair["envelope"]
        curve(shape["levels"], shape["volume"])
        if len(shape["levels"]) < 2 or not {"lift", "part"} <= shape.keys():
            raise ValueError(
                "髪の高さと幅を2組以上、頭頂の高さと分け目の位置を指定してください"
            )
    if "curtain" in hair and (
        "envelope" not in hair
        or len(hair["curtain"]) != 13
        or any(len(row) != 3 for row in hair["curtain"])
    ):
        raise ValueError("前髪には分け目の設定と、3次元の座標13点が必要です")
    settings = data.get("inspection", {})
    for key, size in (("eye", 3), ("ears", 5), ("bounds", 2)):
        if key in settings and len(settings[key]) != size:
            raise ValueError(f"検査の {key} に {size} 個の数値を指定してください")
    fit = data["fit"]
    if not fit.get("mouth_scale", 1) > 0:
        raise ValueError("口幅の倍率には正の数を指定してください")
    if not 0 < data.get("inspection", {}).get("shoulder", 0.48) <= 1:
        raise ValueError("肩の手前を測る位置を確認してください")
    if "mouth_anchors" in fit and (
        len(fit.get("oblique_corners", [])) != 4 or fit.get("smile_lift")
    ):
        raise ValueError(
            "笑みを転写するときは斜めの目の4点を指定し、口角の追加補正を外してください"
        )
    curve(*hair["line"])
    if hair["style"] not in ("waves", "straight"):
        curve(*hair["trim" if hair["style"] == "raised" else "ends"])
    brows = data["brows"]
    curve(brows["shadeX"], brows["shade"])
    for side in ("right", "left"):
        curve(brows["knots"], *brows[side])
    return data


# Blender を工程ごとに起動する。親のシェルや別の人物の処理に選択を残さない。
person = profile(int(os.environ.get("MITAKA_SHEET", "11")))


def check_boxes(width, height, boxes):
    # 入力の原寸で検査してから切り出す。Pillow の範囲外の黒い余白を顔に混ぜない。
    if width != height:
        raise ValueError("正方形の設定画を指定してください")
    for x, y, r, b in boxes:
        if not (0 <= x < r <= width and 0 <= y < b <= height):
            raise ValueError(f"{width} 角の設定画から切り出し範囲がはみ出しています")
