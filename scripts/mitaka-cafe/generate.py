"""カフェと隣接するアトレ口。窓を通して見える店内も同じ座標から組む。"""

import subprocess
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path[:0] = [str(here), str(here.parent / "mitaka-atrium" / "places")]
import drinks
import furniture
import room
import storefront
import workshop as w
from display import Front


def build():
    f = Front(0, 6, 24.8, -w.Z)
    if "--draft" not in sys.argv or not Path(".work/cafe/drinks.png").exists():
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
                here / "studio.py",
            ],
            check=True,
        )
    drinks.make()
    furniture.seating(f)
    storefront.awning(f)
    storefront.windows(f)
    storefront.foliage(f)
    storefront.cabinet(f)
    storefront.directory(f)
    storefront.flyers(f)
    storefront.path(f)
    room.decor(f)
    room.service(f)


if __name__ == "__main__":
    w.finish(
        "cafe",
        build,
        shaded=("Bentwood", "Cappuccino", "Mocha", "OakTop", "Footing", "Espresso"),
    )
