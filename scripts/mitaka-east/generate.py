"""東の横通路と、北・南の通路が合流する所にある売り場。"""

import sys
from pathlib import Path

source = Path(__file__).resolve().parent
sys.path[:0] = [str(source), str(source.parent / "mitaka-atrium" / "places")]
import bakery
import bakings
import equipment
import lifts
import passage
import workshop as w


def build():
    passage.templates()
    equipment.templates()
    bakings.build()
    lifts.build()
    passage.hall()
    bakery.build()


if __name__ == "__main__":
    w.finish(
        "east",
        build,
        (
            "Cabin",
            "LiftPortal",
            "Dome",
            "Grille",
            "Vent",
            "Umbrella",
            "HotOven",
            "ShopScale",
            "BakerCase",
            "Register",
            "Reader",
            "BakingTray",
        ),
    )
