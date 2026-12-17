"""広場の惣菜ショーケースと厨房。北の短辺から時計回りにたどる。"""

import json
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path[:0] = [
    str(here),
    str(here.parent / "mitaka-atrium" / "places"),
    str(here.parent / "mitaka-market"),
]
import cases
import hall
import kitchen
import serve
import workshop as w
from display import Front


def build():
    parts = cases.build()
    serve.display(parts)
    # 各段の皿の向きと値札の接地点を棚板の座標に戻す。
    casts = {
        key: rows
        for key, rows in w.m.instances.items()
        if key.startswith(("Tray", "Bento", "Ticket"))
    }
    Path(".work/deli/contacts.json").write_text(json.dumps(casts))
    f = Front(7.15, 6, 8.69, -w.X)
    hall.build(f)
    kitchen.service(f)
    kitchen.room(f)


if __name__ == "__main__":
    w.finish(
        "deli",
        build,
        shaded=(
            "Egg",
            "Bento",
            "Prawn",
            "Chicken",
            "Croquette",
            "Tomato",
            "Utensil",
            "Penne",
            "Cucumber",
            "Till",
        ),
    )
