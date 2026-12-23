"""南通路の惣菜売り場と、北の窓を背にした荷物預かり。"""

import sys
from pathlib import Path

source = Path(__file__).resolve().parent
sys.path[:0] = [str(source), str(source.parent / "mitaka-atrium" / "places")]
import counters
import lockers
import meals
import workshop as w


def build():
    counters.shared()
    counters.serving_floor()
    meals.arrange()
    counters.tables()
    counters.rice_shop()
    counters.grill()
    lockers.bank()


if __name__ == "__main__":
    w.finish(
        "market",
        build,
        shaded=("Fritter", "Yakitori", "Okowa", "CookBox", "Price", "Lock", "Sprig"),
    )
