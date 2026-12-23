"""シューの生地を先に作り、陳列とメニューの撮影に共用する。"""

import subprocess
import sys
from pathlib import Path

source = Path(__file__).resolve().parent
sys.path[:0] = [str(source), str(source.parent / "mitaka-atrium" / "places")]
import front
import kitchen
import puffs
import workshop as w
from display import Front
from shell import source as baked


def build():
    puffs.prototypes()
    if "--draft" not in sys.argv or not (baked / "catalogue.png").exists():
        subprocess.run(["python3", source / "shell.py"], check=True)
        # Cycles でサンプルを足す順序が揺れないよう、撮影は専用プロセスで行う。
        subprocess.run(
            [
                w.bpy.app.binary_path,
                "--background",
                "--factory-startup",
                "--threads",
                "1",
                "--python-exit-code",
                "1",
                "--python",
                source / "studio.py",
            ],
            check=True,
        )
    f = Front(23.15, 6, -10.25, -w.X)
    front.facade(f)
    front.paving()
    puffs.basket(f)
    kitchen.build(f)


if __name__ == "__main__":
    w.finish("choux", build, shaded=("Speak", "Bun", "BakingTray"))
