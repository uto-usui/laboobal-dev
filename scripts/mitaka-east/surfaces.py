"""昇降路、石と天井材、店舗、内部の明かり。"""

import sys
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
import limestone
import signage
from coatings import build, crust, surface, woven
from counter_print import prints
from paper import common
from shop_print import prints as storefront

palette = {
    **common,
    "BackGlass": surface("glass", "738e9d", 0.212, 0.327),
    "CounterRail": surface("paint", "67878a", 0.22, 0.281),
    "EntryMat": surface("woven", "8d8598", 0.04, 0.672, density=2300),
    "ShelfSteel": surface("drawn", "7d8383", 0.611, 0.329),
    "FishFat": surface("paint", "e9c9ad", 0.017, 0.25),
    "PrawnBand": surface("crust", "e1bc91", 0.015, 0.239, density=2594),
    "Lacquer": surface("paint", "423937", 0.192, 0.156),
    "Roe": surface("glass", "d45f38", 0, 0.118),
    "WhiteLacquer": surface("paint", "d3ccba", 0.079, 0.215),
    "CoolMachine": surface("drawn", "98a8b3", 0.626, 0.183),
    "SushiPost": surface("drawn", "afa899", 0.824, 0.263),
    "CoolPane": surface("glass", "a6c3cd", 0.111, 0.117, alpha=0.13),
    "CeilingCase": surface("glass", "bcbdb1", 0.111, 0.163, alpha=0.154),
    "SteelLetter": surface("drawn", "acb1ad", 0.669, 0.352),
    "ServiceTread": surface("granite", "a49084", 0.076, 0.4),
    "Seam": surface("drawn", "8c8b84", 0.521, 0.446),
    "CherryWood": surface("timber", "bc8761", 0.142, 0.236),
    "BlueSteel": surface("drawn", "607580", 0.678, 0.426),
    "RiceAsh": surface("timber", "b39078", 0.02, 0.412),
    "MistPane": surface("glass", "9caead", 0.13, 0.46, alpha=0.769),
    "LunchTrim": surface("drawn", "56545a", 0.69, 0.338),
    "Accent": surface("paint", "c9693b", 0.167, 0.245),
    "Confection": surface("granite", "cdbda3", 0.046, 0.273),
    "SilkBlack": surface("woven", "46424b", 0.058, 0.641, density=2320),
    "Tinsel": surface("drawn", "c6c8c7", 0.871, 0.476),
    "SeaFoam": surface("paint", "6eb6b5", 0.073, 0.217),
    "CoralEdge": surface("paint", "e0bb9e", 0.063, 0.351),
    "MarineTube": surface("glass", "bad8d8", 0.065, 0.2, emission=[0.651, 2.53, 2.91]),
    "CocoaCard": surface("silk", "423e47", 0.067, 0.363),
    "MintChip": surface("crust", "87ac67", 0, 0.5, density=2730),
    "LinenStone": surface("granite", "c3bfb8", 0.046, 0.296),
    "Brush": surface("drawn", "b9b3a8", 0.84, 0.412),
    "Frame": surface("drawn", "c6c1b6", 0.653, 0.215),
    "Polish": surface("drawn", "c9c9c3", 0.913, 0.271),
    "LiftSteel": surface("drawn", "b1aba4", 0.865, 0.327),
    "LiftPanel": surface("drawn", "a29c98", 0.755, 0.443),
    "LiftGlass": surface("glass", "92b6bc", 0.06, 0.139, alpha=0.197),
    "ClearDoor": surface("glass", "97a8a9", 0.07, 0.108, alpha=0.124),
    "DoorPane": surface("glass", "8e9290", 0.2, 0.23, alpha=0.551),
    "StreetGlass": surface("glass", "86adb9", 0.314, 0.188, alpha=0.381),
    "Gasket": surface("rubber", "444246", 0.03, 0.547),
    "EndFilm": surface("glass", "97a0ac", 0.21, 0.698),
    "BoardLens": surface("glass", "87979c", 0.31, 0.156, alpha=0.096),
    "ShaftDark": surface("drawn", "4b4d53", 0.571, 0.371),
    "Cable": surface("rubber", "34383a", 0.06, 0.61),
    "Stanchion": surface("drawn", "5d6267", 0.464, 0.437),
    "Grout": surface("porcelain", "7a746d", 0.03, 0.58),
    "LightTile": surface("porcelain", "d1cdc3", 0.02, 0.339),
    "WarmWall": surface("porcelain", "d7cdc2", 0.066, 0.394),
    "Plastic": surface("paint", "e0dacc", 0.01, 0.457),
    "Gutter": surface("drawn", "918e88", 0.712, 0.538),
    "WalnutCase": surface("timber", "72573d", 0.03, 0.31),
    "SignalRed": surface("paint", "b23d3c", 0.06, 0.326),
    "Coal": surface("paint", "41404a", 0.19, 0.317),
    "BoltIron": surface("drawn", "71645a", 0.68, 0.441),
    "Halo": surface("glass", "e5c972", 0.053, 0.212, emission=[0.65, 0.557, 0.117]),
    "LightDot": surface("silk", "d0d8c7", 0.079, 0.259, emission=[0.713, 0.864, 0.836]),
    "NightPane": surface("glass", "46566b", 0.126, 0.29),
    "DrinksLED": surface(
        "glass", "4d92bf", 0.142, 0.317, emission=[0.165, 0.561, 0.876]
    ),
    "IndicatorLED": surface(
        "glass", "60af8d", 0.09, 0.298, emission=[0.14, 0.672, 0.311]
    ),
    "BayWall": surface("paint", "a2b1bd", 0.09, 0.396),
    "CeilingStrip": surface("paint", "c4bdba", 0.081, 0.26),
    "Slat": surface("paint", "d5cdc1", 0.144, 0.227),
    "AisleStone": surface("limestone", "b69574", 0.038, 0.411, density=1792),
}

for kind, colors, depth in [
    (
        "crust",
        {
            "Pastry": "e2af63",
            "PotatoSkin": "8b4b47",
            "EggGlaze": "e6c956",
            "Dough": "e1c793",
            "Chocolate": "744337",
            "Sponge": "e3b76e",
            "Strawberry": "d1534b",
            "SalmonSlice": "e08956",
            "TunaSlice": "d46261",
            "Prawn": "e59a72",
            "RiceGrains": "e1dfcb",
            "HerbLeaf": "589048",
            "Laver": "444f43",
            "Pickle": "d4a74a",
            "BerrySkin": "ac3945",
            "Sesame": "5e4534",
        },
        0.544,
    ),
    (
        "woven",
        {
            "Mat": "847789",
            "Runner": "b33440",
            "Belt": "c3443b",
            "Basket": "bf955a",
            "Rattan": "ceab73",
        },
        0.517,
    ),
    (
        "timber",
        {
            "BakeryWall": "d0b289",
            "Birch": "ccac89",
            "RiceWall": "b69881",
            "Shutter": "795449",
            "OakLip": "93643a",
            "TeaWood": "cca165",
        },
        0.288,
    ),
    (
        "paint",
        {
            "Fascia": "d9dbd3",
            "Trim": "b2a996",
            "Rib": "454247",
            "CaseFoot": "393738",
            "SweetBlue": "488d87",
            "ServiceDoor": "e1dacc",
            "CoolWhite": "d3dce3",
            "BakeRed": "a63638",
            "CaseShell": "39393a",
            "Apron": "d9d5c8",
            "GreenCrate": "305144",
            "PaperBox": "d4bc94",
            "Chest": "9e644e",
            "Plate": "dfd5c1",
            "Foam": "ded9cf",
            "Blossom": "e39b9f",
            "BottleCork": "9d814e",
        },
        0.324,
    ),
    (
        "glass",
        {
            "Bottle": "3e4940",
            "RoseBottle": "794342",
            "FrostShelf": "738b91",
            "Syrup": "c6844c",
            "Cooler": "637279",
            "Mousse": "dec9a9",
            "BakerLens": "4a4c53",
        },
        0.225,
    ),
]:
    for name, tint in colors.items():
        palette[name] = surface(
            kind, tint, 0, depth, density=2594 if kind in ("crust", "woven") else 2048
        )

palette.update(
    {
        "Sleeve": surface("glass", "c2c8cb", 0.066, 0.151, alpha=0.079),
        "Package": surface("glass", "c1c8d0", 0.113, 0.313, alpha=0.106),
        "CaseGlass": surface("glass", "c4d6de", 0.136, 0.117, alpha=0.159),
        "ChilledGlass": surface("glass", "acc6ca", 0.109, 0.161, alpha=0.27),
        "WarmGlobe": surface(
            "glass", "e1cd90", 0.054, 0.236, emission=[2.66, 2.275, 1.33]
        ),
        "WarmShade": surface(
            "glass", "d95635", 0.076, 0.172, emission=[1.45, 0.179, 0.068]
        ),
        "ColdTube": surface(
            "silk", "d3dae0", 0.066, 0.217, emission=[2.31, 2.87, 3.03]
        ),
        "AmberStrip": surface(
            "silk", "e6c889", 0.034, 0.24, emission=[2.904, 2.149, 1.37]
        ),
        "GoldFoil": surface("drawn", "c4a357", 0.77, 0.44),
        "RoseFoil": surface("drawn", "c9827f", 0.61, 0.361),
    }
)

build(
    "east",
    palette,
    {**signage.boards, **prints, **storefront},
    {"crust": crust, "woven": woven, "limestone": limestone.finish},
)
