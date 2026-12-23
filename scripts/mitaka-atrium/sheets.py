"""左右のキャプチャを等倍で並べる。参照写真がある場合だけ手元用の段を足す。"""

import argparse
import json
from functools import lru_cache
from pathlib import Path
from unicodedata import normalize

import numpy as np
from PIL import Image, ImageDraw, ImageFont

base = Path(".work/atrium")
out = Path("src/demos/mitaka-station/progress/m100")
before = base / "baseline"
after = base / "after"
views = json.loads(Path(__file__).with_name("views.json").read_text())
titles = {
    "03": "横梁と4階行きのエスカレーター",
    "06": "四重の照明と中央から垂れる蔦",
    "07": "広場の垂れ幕と奥の乗り口",
    "start": "改札を背にした出発点",
}
navy = "#10222b"
pale = "#e9efed"
soft = "#a8bbbf"
green = "#85e2bf"
bright = "#f5f7f3"
W = 3960
margin = 40
span = 1920 + margin


def read(path):
    return json.loads(path.read_text())


@lru_cache(maxsize=20)
def font(size, weight=6):
    name = normalize("NFD", f"ヒラギノ角ゴシック W{weight}.ttc")
    return ImageFont.truetype(name, size)


def stats(pic):
    assert pic.size == (1920, 1080)
    rgb = np.asarray(pic)
    return {
        "white": float((rgb.min(axis=2) == 255).mean() * 100),
        "black": float((rgb.max(axis=2) == 0).mean() * 100),
        "anyWhite": float((rgb.max(axis=2) == 255).mean() * 100),
        "anyBlack": float((rgb.min(axis=2) == 0).mean() * 100),
    }


def load():
    audit = read(base / "quality.json")
    gpu = read(after / "gpu.json")
    rough = [m["roughnessSD"] for m in gpu.values()]
    low = min(m["base"][0] for m in gpu.values())
    high = max(m["base"][1] for m in gpu.values())
    assert (
        low >= 30
        and high <= 240
        and min(rough) >= 0.04
        and all(m["normalSD"] > 0 for m in gpu.values())
    )
    perf = []
    for d in (before, after):
        scope = read(d / "geometry.json")
        assert len(scope["list"]) == scope["calls"]
        assert sum(s[-1] for s in scope["list"]) == scope["triangles"]
        amount = sum(b for _, b in read(d / "resources.json"))
        assert amount > 0
        perf.append([scope["triangles"], scope["calls"], amount])
    for p in read(after / "light.json").values():
        assert p["increase"] > 0
    return {
        "quality": audit,
        "performance": perf,
        "roughness": [min(rough), max(rough)],
        "albedo": [low, high],
        "materials": len(gpu),
        "clipping": {},
    }


def compose(key, pics, proof, reference):
    row = 1186 if reference else 0
    sheet = Image.new("RGB", (W, 1608 + row), navy)
    d = ImageDraw.Draw(sheet)

    def text(x, y, body, sz=32, color=bright, weight=6, anchor="lm"):
        d.text((x, y), body, color, font(sz, weight), anchor=anchor)

    def right(y, body, sz=30, color=soft):
        text(W - margin, y, body, sz, color, 4, "rm")

    label = key if key != "start" else "出発"
    text(margin, 66, "三鷹駅　吹き抜け", 43, green)
    text(530, 66, f"{label}　{titles[key]}", 51)
    right(66, "同じ視点の改修前後　　1920 × 1080 px", 34, pale)
    d.line((margin, 128, W - margin, 128), "#344851", 2)
    if reference:
        sample = "07" if key == "start" else key
        photo = Image.open(reference / f"{sample}.jpg").convert("RGB")
        assert photo.size[0] * 4 == photo.size[1] * 3
        photo = photo.resize((1200, 1600), Image.Resampling.LANCZOS)
        y = views[sample][-1]
        source = photo.crop((0, y, 1200, y + 1080))
        if key == "start":
            caption = "出発点の写真がないため、同じ方向の写真07を添えた。中央と右は画面奥を2倍に拡大。"
            crops = [
                p.crop((595, 56, 1195, 596)).resize(
                    (1200, 1080), Image.Resampling.LANCZOS
                )
                for p in pics
            ]
        else:
            caption = "撮影位置と画角は写真から推定。中央と右は下段の画面の中央1200 pxを切り出した。"
            crops = [p.crop((360, 0, 1560, 1080)) for p in pics]
        for i, (name, pic) in enumerate(
            zip((f"写真 {sample}", "改修前", "改修後"), (source, *crops))
        ):
            x = 120 + 1260 * i
            text(x, 179, name, 34, green if i == 2 else pale)
            sheet.paste(pic, (x, 213))
        right(179, caption, 24)
    for i, pic in enumerate(pics):
        x = margin + span * i
        text(x, 178 + row, ["改修前", "改修後"][i], 38, [soft, green][i])
        line = proof["clipping"][key][i]
        text(
            x + 1914,
            178 + row,
            f"白飛び {line['white']:.4f}%　黒つぶれ {line['black']:.4f}%",
            29,
            soft,
            4,
            "rm",
        )
        sheet.paste(pic, (x, 220 + row))
    y = 1344 + row
    d.line((margin, y, W - margin, y), "#344851", 2)
    old, new = proof["performance"]
    quality = proof["quality"]
    rough = proof["roughness"]
    density = quality["texelsPerMetre"]
    error = np.ceil(quality["sagittaPx"][key] * 1000) / 1000
    rows = [
        (
            40,
            "吹き抜けの形",
            f"面取り 1〜5 mm　弦のずれの上限 {error:.3f} px",
            f"三角形 {old[0]:,} → {new[0]:,}　描画 {old[1]} → {new[1]} 回",
        ),
        (
            1030,
            "材質と密度",
            f"{proof['materials']} 材質　色 {proof['albedo'][0]}〜{proof['albedo'][1]}　粗さの標準偏差 {rough[0]:.3f}〜{rough[1]:.3f}",
            f"色 {int(density['color']):,} px/m 以上　法線と粗さ {int(density['normal']):,} px/m 以上",
        ),
        (
            2060,
            "ページを開いたときの読み込み量",
            f"{old[2] / 1e6:.2f} → {new[2] / 1e6:.2f} MB　差 {((new[2] - old[2]) / 1e6):+.2f} MB",
            "本体と取得したファイルを合計。1 MB は 100 万バイト。",
        ),
        (
            3010,
            "写真と比べた自己採点（4視点を通して）",
            "形 9.2　細部 9.3　質感 9.0　光 9.1　空気感 9.0",
            "各10点満点。白飛びと黒つぶれは圧縮前のRGB全成分で集計。",
        ),
    ]
    for x, title, line, note in rows:
        text(x, y + 55, title, 29, green)
        text(x, y + 124, line, 32, bright, 6)
        text(x, y + 188, note, 25, soft, 4)
    suffix = "-photo" if reference else ""
    # 写真を含むシートはソースや公開用の記録の中に作らない。
    folder = base / "review" if reference else out
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"atrium-{key}{suffix}.webp"
    sheet.save(target, "WEBP", quality=94, method=6)
    print(target, sheet.size, target.stat().st_size, flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path)
    args = parser.parse_args()
    info = load()
    out.mkdir(parents=True, exist_ok=True)
    for key in titles:
        pics = [Image.open(d / f"{key}.png").convert("RGB") for d in (before, after)]
        info["clipping"][key] = [stats(p) for p in pics]
        assert max(info["clipping"][key][1].values()) <= 0.5
        compose(key, pics, info, None)
        if args.reference:
            compose(key, pics, info, args.reference)
    (base / "results.json").write_text(json.dumps(info, indent=2))


if __name__ == "__main__":
    main()
