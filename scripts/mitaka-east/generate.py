"""東の横通路と、北・南の通路が合流する所にある売り場。"""

import sys
from pathlib import Path

source = Path(__file__).resolve().parent
sys.path[:0] = [str(source), str(source.parent / "mitaka-atrium" / "places")]
import bakery
import bakings
import confection
import equipment
import lifts
import pantry
import passage
import rice
import shopfitting
import supermarket
import sushi
import workshop as w


def build():
    passage.templates()
    equipment.templates()
    pantry.produce()
    shopfitting.kiosk()
    bakings.build()
    lifts.build()
    passage.hall()
    bakery.build()
    supermarket.build()
    sushi.build()
    rice.build()
    confection.build()


if __name__ == "__main__":
    w.finish(
        "east",
        build,
        (
            "Wine",
            "ColdShelf",
            "PantryShelf",
            "Checkout",
            "Parcel",
            "BasketRack",
            "Crate",
            "CookieStack",
            "BreadBasket",
            "SushiCase",
            "Salmon",
            "Shrimp",
            "Tuna",
            "TrayStack",
            "FishTray",
            "CucumberRoll",
            "CaseLamp",
            "SushiFold",
            "Musubi",
            "RiceCase",
            "SweetCase",
            "ColdWindow",
            "PastryStand",
            "Tart",
            "CreamCake",
            "Chestnut",
            "CakeCaddy",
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
