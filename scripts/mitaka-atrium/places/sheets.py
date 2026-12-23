"""写真の範囲を切り出した手元用と、改修前後だけの公開用の比較を別の場所に保存する。"""

import json
import math
import sys
from argparse import ArgumentParser
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sheets import font, stats

args = ArgumentParser()
args.add_argument("site")
args.add_argument("--photos", type=Path)
args.add_argument("--survey", action="store_true")
options = args.parse_args()
site = options.site
base = Path(".work") / site
work = base / "review" / "survey" if options.survey else base
recipe = Path("scripts") / ("mitaka-" + site)


def read(path):
    return json.loads(path.read_text())


views = read(recipe / "views.json")
meta = read(recipe / ("survey.json" if options.survey else "report.json"))
out = Path("src/demos/mitaka-station/progress") / meta["stage"]
out.mkdir(parents=True, exist_ok=True)
private = base / "review"
private.mkdir(exist_ok=True)
quality = read(base / "quality.json")
gpu = read(work / "after/gpu.json")
before, after = [read(work / p / "geometry.json") for p in ("before", "after")]
metrics = {}
for phase in ["before", "after"]:
    d = work / phase
    loaded = read(d / "resources.json")
    assert all(amount > 0 for _, amount in loaded)
    metrics[phase] = sum(amount for _, amount in loaded)
    assert read(d / "canvas.json") == [1920, 1080, 0, False, False]
    assert (
        "[error]" not in (d / "console.log").read_text()
        and not (d / "errors.log").read_text().strip()
    )
metrics["added"] = metrics["after"] - metrics["before"]
metrics["oldTriangles"] = (
    before["triangles"] - after["triangles"] + after["part"]["triangles"]
)
metrics["oldCalls"] = before["calls"]
metrics["calls"] = after["calls"]
metrics["partCalls"] = after["part"]["calls"]
metrics["triangles"] = after["part"]["triangles"]
metrics["total"] = [before["triangles"], after["triangles"]]
metrics["materials"] = len(gpu)
metrics["albedo"] = [
    min(v["base"][0] for v in gpu.values()),
    max(v["base"][1] for v in gpu.values()),
]
metrics["rough"] = [op(v["roughnessSD"] for v in gpu.values()) for op in (min, max)]
metrics["light"] = read(work / "after/light.json")
assert (
    metrics["albedo"][0] >= 30
    and metrics["albedo"][1] <= 240
    and metrics["rough"][0] >= 0.04
)
assert all(v["normalSD"] > 0 for v in gpu.values())
# 以前の撮影データには表面で測った値がない。
if any("surfaceSD" in material for material in gpu.values()):
    metrics["surfaceRoughness"] = [
        op(v["surfaceSD"] for v in gpu.values()) for op in (min, max)
    ]
    assert metrics["surfaceRoughness"][0] >= 0.04
assert metrics["light"]["on"] > metrics["light"]["off"]
metrics["clipping"] = {}
pale = "#e8eeeb"
mint = "#85e2bf"
muted = "#adbec3"
line = "#314b55"


def make(key, source, frames):
    extra = 0
    if source is not None:
        ref = meta.get("reference", {}).get(key, key)
        if options.survey:
            # 日付ごとの写真には縦横の両方があり、端末の回転は EXIF に入っている。
            (path,) = source.glob(f"2026-12-17-*/IMG_{ref}.*")
            photo = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
            if ref == "0898":
                photo = photo.transpose(Image.Transpose.ROTATE_270)
            number = ref
        else:
            date, number = ref.rsplit("-", 1)
            photo = Image.open(
                source
                / (
                    ("2026-12-16-" if date in ["beardpapa", "cafe"] else "2026-12-15-")
                    + date
                )
                / (number + ".jpg")
            ).convert("RGB")
        extra = (1080 if photo.width < photo.height else 675) + 104
    board = Image.new("RGB", (3960, 1624 + extra), "#10222b")
    draw = ImageDraw.Draw(board)

    def put(x, y, label, size=32, color=pale, end=False):
        f = font(size, 6 if size > 28 else 4)
        assert draw.textlength(label, font=f) < (x if end else board.width - x)
        draw.text((x, y), label, font=f, fill=color, anchor="rm" if end else "lm")

    put(40, 66, "三鷹駅　" + meta["name"], 42, mint)
    put(1100, 66, meta["labels"][key], 51)
    put(3920, 66, "同じ視点で比較　　1920 × 1080 px", 32, muted, True)
    draw.line((40, 129, 3920, 129), line, 2)
    if source is not None:
        if photo.width < photo.height:
            y = views[ref][-1]
            photo = photo.resize((1200, 1600), Image.Resampling.LANCZOS).crop(
                (0, y, 1200, y + 1080)
            )
            pictures = [photo, *[frame.crop((360, 0, 1560, 1080)) for frame in frames]]
            heading = "写真から画角を推定し、画面中央の 1200 px を比較。"
        else:
            photo = photo.resize((1920, 1440), Image.Resampling.LANCZOS).crop(
                (0, 180, 1920, 1260)
            )
            pictures = [
                pic.resize((1200, 675), Image.Resampling.LANCZOS)
                for pic in [photo, *frames]
            ]
            heading = "写真の上下を切り、画面全体を同じ比率で縮小。"
        assert pictures[0].height + 104 == extra
        if ref != key:
            heading = "同じ場所の参考写真。歩行中のカメラと撮影位置は異なる。"
        put(3920, 173, heading, 25, muted, True)
        for j, (tag, pic) in enumerate(
            zip(["写真 " + number, "改修前", "改修後"], pictures)
        ):
            put(120 + j * 1260, 173, tag, 34, mint if j == 2 else pale)
            board.paste(pic, (120 + j * 1260, 213))
    for i, pic in enumerate(frames):
        x = 40 + 1960 * i
        put(x, 176 + extra, ["改修前", "改修後"][i], 38, [muted, mint][i])
        q = metrics["clipping"][key][i]
        put(
            x + 1918,
            176 + extra,
            f"白飛び {q['white']:.4f}%　黒つぶれ {q['black']:.4f}%",
            29,
            muted,
            True,
        )
        board.paste(pic, (x, 216 + extra))
    y = 1331 + extra
    draw.line((40, y, 3920, y), line, 2)
    sag = math.ceil(quality["sagittaPx"][key] * 1000) / 1000
    srgb = metrics["albedo"]
    rough = metrics["rough"]
    tex = math.floor(min(quality["texelsPerMetre"].values()))
    data = [
        (
            40,
            "部材の形と密度",
            f"面取り 1〜5 mm　弦のずれの上限 {sag:.3f} px",
            f"三角形 {metrics['oldTriangles']:,} → {metrics['triangles']:,}　対象の描画 {metrics['partCalls']} 回",
        ),
        (
            1015,
            "素材の検査",
            f"{len(gpu)} 材質　色 {srgb[0]}〜{srgb[1]}　{tex:,} px/m 以上",
            f"粗さの標準偏差 {rough[0]:.3f}〜{rough[1]:.3f}　照明による輝度差 +{metrics['light']['increase']:.1f}%",
        ),
        (
            2005,
            "ページを開いたときの読み込み量",
            f"{metrics['before'] / 1e6:.2f} → {metrics['after'] / 1e6:.2f} MB　差 {metrics['added'] / 1e6:+.2f} MB",
            f"駅全体の描画 {metrics['oldCalls']} → {metrics['calls']} 回　　反射用の再描画を除く",
        ),
        (
            2985,
            "写真と比べた自己採点（各 10 点満点）",
            "　".join(
                f"{a} {v:.1f}"
                for a, v in zip(["形", "細部", "質感", "光", "空気感"], meta["scores"])
            ),
            "白飛びと黒つぶれは圧縮前の RGB 全成分で集計。",
        ),
    ]
    for x, label, value, note in data:
        put(x, y + 59, label, 30, mint)
        put(x, y + 134, value, 32)
        put(x, y + 204, note, 25, muted)
    target = (
        private / f"{site}-{key}-photo.webp"
        if source is not None
        else out / f"{site}-{key}.webp"
    )
    board.save(target, "WEBP", quality=93, method=5)
    print(target, flush=True)


for key in meta["labels"]:
    file = "page" if key == "start" else key
    frames = [
        Image.open(work / phase / (file + ".png")).convert("RGB")
        for phase in ["before", "after"]
    ]
    current = metrics["clipping"][key] = [stats(p) for p in frames]
    assert current[1]["white"] <= 0.5 and current[1]["black"] <= 0.5
    make(key, None, frames)
    if options.photos:
        make(key, options.photos, frames)
(work / "result.json").write_text(json.dumps(metrics, indent=2))
print(json.dumps(metrics, indent=2))
