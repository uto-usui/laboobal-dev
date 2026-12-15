"""設定画、顔の当てはめ結果、Blender の各段階と配布データを一人ずつ結ぶ。"""

import argparse
import hashlib
import json
import os
import shutil
import struct
import subprocess
import sys
from pathlib import Path

from settings import VIEWS, check_boxes, profile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
WORK = ROOT / ".work"
SHEETS = WORK / "people-sheets"
COLAB = WORK / "colab"
MODELS = ROOT / "src/demos/mitaka-station/people"


def prepare(data, sheet, out):
    from PIL import Image

    out.mkdir(exist_ok=True, parents=True)
    boxes = {f"face_{k}.jpg": v for k, v in data["crops"].items()}
    with Image.open(sheet) as im:
        check_boxes(*im.size, boxes.values())
        for name, box in boxes.items():
            im.crop(box).convert("RGB").resize(
                (1024, 1024), Image.Resampling.LANCZOS
            ).save(out / name, quality=98, subsampling=0)
    (out / "crops.json").write_text(
        json.dumps({"number": data["number"], "boxes_xyxy_in_sheet": boxes}, indent=2)
        + "\n"
    )
    print(out)


def flame_dir(data):
    base = COLAB / data["flame"]
    found = list(base.rglob("flame_canonical.ply"))
    if len(found) != 1:
        raise ValueError(
            f"{base} に flame_canonical.ply のある結果を 1 組だけ置いてください"
        )
    folder = found[0].parent
    meta = json.loads((folder / "crops.json").read_text())
    if meta.get("number", data["number"]) != data["number"] or any(
        meta["boxes_xyxy_in_sheet"][f"face_{k}.jpg"] != v
        for k, v in data["crops"].items()
    ):
        raise ValueError("設定と FLAME の入力範囲が一致しません")
    views = json.loads((folder / "views.json").read_text())
    if len(views) != 3 or set(views.values()) != set(VIEWS):
        raise ValueError("当てはめには正面・斜め・真横が必要です")
    for path in [
        "crop.json",
        *(
            f"{kind}_{i}.{ext}"
            for i in views
            for kind, ext in [("posed", "ply"), ("camera", "json")]
        ),
    ]:
        if not (folder / path).is_file():
            raise FileNotFoundError(folder / path)
    return folder


def validate_model(path, data):
    with path.open("rb") as file:
        magic, version, size, length, kind = struct.unpack("<4sIII4s", file.read(20))
        if (
            (magic, version, kind) != (b"glTF", 2, b"JSON")
            or size != path.stat().st_size
            or size >= 100_000_000
        ):
            raise ValueError("GLB の形式かサイズを確認してください")
        doc = json.loads(file.read(length))
    if doc["asset"]["extras"].get("heel") != data.get("heel"):
        raise ValueError("配布用の靴の設定と人物の設定が一致しません")
    marker = doc["asset"]["extras"]["portrait"]
    if marker != {
        "version": 1,
        "skin": data["skin"]["response"],
        "trim": [data["hair"]["temple"], data["hair"]["nape"]],
    }:
        raise ValueError("描画用の設定が GLB と一致しません")
    if len(doc["skins"][0]["joints"]) != 56 or not doc.get("animations"):
        raise ValueError("骨格と歩行の記録を確認してください")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("number", type=int)
    parser.add_argument(
        "stage", choices=["prepare", "build", "install", "preview", "pack", "inspect"]
    )
    parser.add_argument(
        "--input", type=Path, default=WORK / "passenger", help="MPFB と歩行データ"
    )
    parser.add_argument(
        "--out", type=Path, default=WORK / "portraits", help="番号別の作業フォルダの親"
    )
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--model", type=Path, default=WORK / "face_landmarker.task")
    parser.add_argument("--origin", default="http://localhost:5317")
    args = parser.parse_args()
    data = profile(args.number)
    num = f"{args.number:02d}"
    sheet = SHEETS / "hires" / f"{num}.jpg"
    if args.stage == "prepare":
        prepare(data, sheet, COLAB / "input" / num)
        return
    source = args.input.resolve()
    out = args.out.resolve() / num
    out.mkdir(parents=True, exist_ok=True)
    name = data["asset"] + ".glb"
    packed = out / "packed" / name
    # 初回の計算が終わっていない別の設定を、前回のシーンや GLB に混ぜない。
    stamp = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()

    def check(stage):
        if (out / f"{stage}.sha256").read_text() != stamp:
            raise ValueError("設定変更後は build から実行してください")

    if args.stage == "install":
        check("packed")
        validate_model(packed, data)
        shutil.copyfile(packed, MODELS / name)
        # 個別の作り直しでも共通バッファと近景用の差分を更新する。
        subprocess.run(["node", HERE.parent / "distribute.mjs"], check=True, cwd=ROOT)
        print(MODELS / name)
        return
    flame = flame_dir(data)
    env = {**os.environ, "MITAKA_SHEET": num}

    def run(*cmd):
        subprocess.run(cmd, check=True, cwd=ROOT, env=env)

    def blender(label, scene, *params):
        load = [scene] if scene else []
        run(
            "blender",
            "-b",
            "--factory-startup",
            *load,
            "--python-exit-code",
            "1",
            "-P",
            HERE / (label + ".py"),
            "--",
            *params,
        )

    if args.stage == "inspect":
        check("packed")
        if not args.model.is_file():
            parser.error("顔の検出モデルを --model で指定してください")
        validate_model(MODELS / name, data)
        blender("outline", None, num, out)
        run("node", HERE / "compare-light.mjs", out, args.origin)
        run(sys.executable, HERE / "measurements.py", out, args.model.resolve())
        inspection = data.get("inspection", {})
        if data["hair"]["style"] in ("waves", "straight") or "bounds" in inspection:
            run(
                sys.executable,
                HERE / "hair-outline.py",
                out,
                "--bounds",
                *map(str, inspection.get("bounds", [0, 1300])),
                "--threshold",
                str(inspection.get("threshold", 113)),
            )
        if "eye" in inspection or "ears" in inspection:
            run("node", HERE / "check-coverage.mjs", num, args.origin)
        return

    fit = out / "fit"
    pictures = out / "pics"
    if args.stage != "pack":
        (out / "preview.sha256").write_text("")
        (out / "packed.sha256").write_text("")
        fit.mkdir(exist_ok=True)
        blender("build", None, source, SHEETS / f"{num}.jpg", sheet, out)
        blender("transfer", out / "body.blend", flame, fit, sheet)
        raised = ["--raised"] if data["hair"]["style"] == "raised" else []
        blender("assemble", fit / "body.blend", *raised, out)
        blender(
            "render",
            out / "strands.blend",
            pictures,
            "--size",
            "640",
            "--frame",
            str(data.get("inspection", {}).get("target", 1.58)),
            str(data.get("inspection", {}).get("span", 0.335)),
            "--samples",
            str(args.samples),
            "--save",
        )
        (out / "preview.sha256").write_text(stamp)
        print("確認用の4方向", pictures)
    if args.stage == "preview":
        return
    check("preview")
    blender("export", pictures / "portrait.blend", source, flame, out, "--finish")
    run("node", HERE.parent / "compress.mjs", out, "--portrait", num)
    validate_model(packed, data)
    (out / "packed.sha256").write_text(stamp)
    print(packed, packed.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
