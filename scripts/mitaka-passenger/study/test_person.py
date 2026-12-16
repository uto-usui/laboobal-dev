"""python3 -m unittest discover -s scripts/mitaka-passenger/study で実行。"""

import ast
import hashlib
import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import person
from settings import VIEWS, check_boxes, profile


class PersonTest(unittest.TestCase):
    def test_profiles(self):
        names = set()
        for path in (person.HERE / "profiles").glob("*.json"):
            data = profile(int(path.stem))
            self.assertNotIn(data["asset"], names)
            names.add(data["asset"])
            for eye in data["eyes"].values():
                self.assertEqual(eye["upper"][0], eye["lower"][0])
                self.assertEqual(eye["upper"][-1], eye["lower"][-1])

    def test_sizes(self):
        for side in (680, 4096, 6144, 8301):
            check_boxes(side, side, [(0, 0, side, side)])
        with self.assertRaises(ValueError):
            check_boxes(4096, 4095, [])
        with self.assertRaises(ValueError):
            check_boxes(4096, 4096, [(4000, 0, 4100, 100)])

    def test_pair(self):
        selection = profile(18)
        with (
            TemporaryDirectory() as folder,
            patch.object(person, "COLAB", Path(folder)),
        ):
            result = Path(folder) / selection["flame"] / "stage"
            result.mkdir(parents=True)
            for name in ["flame_canonical.ply", "crop.json"]:
                (result / name).touch()
            views = {f"{i:05d}": v for i, v in enumerate(VIEWS)}
            (result / "views.json").write_text(json.dumps(views))
            for key in views:
                (result / f"camera_{key}.json").touch()
                (result / f"posed_{key}.ply").touch()
            meta = {
                "number": 18,
                "boxes_xyxy_in_sheet": {
                    f"face_{k}.jpg": v for k, v in selection["crops"].items()
                },
            }
            (result / "crops.json").write_text(json.dumps(meta))
            self.assertEqual(person.flame_dir(selection), result)
            meta["number"] = 11
            (result / "crops.json").write_text(json.dumps(meta))
            with self.assertRaises(ValueError):
                person.flame_dir(selection)

    def test_inspect(self):
        # 別の人物の画像と混ぜず、採寸に必要な順で外部コマンドへ同じ番号を渡す。
        for number in [18, 33, 35]:
            with TemporaryDirectory() as folder:
                out = Path(folder).resolve() / str(number)
                out.mkdir()
                stamp = hashlib.sha256(
                    json.dumps(profile(number), sort_keys=True).encode()
                ).hexdigest()
                (out / "packed.sha256").write_text(stamp)
                model = Path(folder) / "points.task"
                model.touch()
                args = [
                    "person.py",
                    str(number),
                    "inspect",
                    "--out",
                    folder,
                    "--model",
                    str(model),
                ]
                with (
                    patch.object(sys, "argv", args),
                    patch.object(person, "flame_dir", return_value=out),
                    patch.object(person, "validate_model"),
                    patch.object(subprocess, "run") as command,
                ):
                    person.main()
                    calls = [call.args[0] for call in command.call_args_list]
                    self.assertIn(str(number), calls[0])
                    self.assertTrue(all(out in call for call in calls[:3]))
                    scripts = [
                        arg.name
                        for cmd in calls
                        for arg in cmd
                        if isinstance(arg, Path) and arg.suffix in [".py", ".mjs"]
                    ]
                    expected = ["outline.py", "compare-light.mjs", "measurements.py"]
                    if number in (33, 35):
                        expected.extend(["hair-outline.py", "check-coverage.mjs"])
                    self.assertEqual(scripts, expected)

    def test_notebook(self):
        notebook = json.loads((person.HERE / "flame-fit.ipynb").read_text())
        self.assertEqual(notebook["metadata"]["accelerator"], "GPU")
        self.assertEqual(notebook["metadata"]["colab"]["gpuType"], "L4")
        run = subprocess.run(
            [sys.executable, "-c", "".join(notebook["cells"][1]["source"])],
            env={"PATH": ""},
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertNotEqual(run.returncode, 0)
        self.assertIn("GPU がありません", run.stderr)
        self.assertNotIn("Traceback", run.stderr)
        for cell in notebook["cells"]:
            if cell["cell_type"] == "code":
                self.assertFalse(cell["outputs"])
                self.assertIsNone(cell["execution_count"])
                src = "".join(cell["source"])
                compile(src, cell["id"], "exec")
                # 別環境に書き出す Python 本体も構文を調べる。
                for node in ast.walk(ast.parse(src)):
                    if (
                        isinstance(node, ast.Constant)
                        and isinstance(node.value, str)
                        and "import numpy as np, torch, trimesh" in node.value
                    ):
                        compile(node.value, "export.py", "exec")
