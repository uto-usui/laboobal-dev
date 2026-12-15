"""python3 -m unittest discover -s scripts/mitaka-passenger/study で実行。"""

import ast
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import person
from settings import VIEWS, profile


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

    def test_notebook(self):
        notebook = json.loads((person.HERE / "flame-fit.ipynb").read_text())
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
