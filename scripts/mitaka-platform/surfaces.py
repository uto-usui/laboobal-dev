"""成形樹脂、塗料、砕石と案内板。"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
import drink_art
import printing
from coatings import build, ink, surface, text, textures
from paper import black, common, label, navy, red, register, teal, white
from PIL import ImageFont

palette = {
    **common,
    **drink_art.finishes,
    "SignalLamp": surface(
        "glass", "72bc8d", 0.09, 0.21, emission=[0.367, 1.172, 0.567]
    ),
    "Rock": surface("granite", "aaa497", 0.068, 0.89),
    "StoneBed": surface("granite", "a5a098", 0.061, 0.91),
    "SleepWood": surface("timber", "746359", 0.04, 0.824),
    "TiePlate": surface("drawn", "5c5245", 0.61, 0.746),
    "TrackBolt": surface("drawn", "62584c", 0.737, 0.716),
    "TrackSteel": surface("drawn", "978c7f", 0.86, 0.421),
    "RailWear": surface("drawn", "705444", 0.754, 0.731),
    "RailHead": surface("drawn", "a39d92", 0.896, 0.414),
    "Rust": surface("porcelain", "7e4b33", 0.41, 0.76),
    "Reed": surface("paint", "627143", 0.008, 0.683),
    "Twig": surface("paint", "667541", 0.018, 0.619),
    "Retaining": surface("porcelain", "928d7a", 0.021, 0.814),
    "StationTile": surface("porcelain", "898078", 0.058, 0.627),
    "BrickTrim": surface("porcelain", "827668", 0.064, 0.641),
    "GlowingPane": surface(
        "glass", "b6b8a4", 0.14, 0.232, emission=[1.22, 1.016, 0.726]
    ),
    "BluePane": surface("glass", "4a5262", 0.37, 0.214, emission=[0.027, 0.042, 0.083]),
    "Paving": surface("granite", "c7c1b4", 0.032, 0.657),
    "Cement": surface("granite", "a8a299", 0.02, 0.736),
    "Coping": surface("granite", "ada99b", 0.08, 0.618),
    "DeckEdge": surface("granite", "aaa89c", 0.027, 0.597),
    "WearMetal": surface("drawn", "97928a", 0.72, 0.68),
    "SafetyOchre": surface("paint", "ac8e50", 0.08, 0.652),
    "BedJoint": surface("porcelain", "59534b", 0.019, 0.547),
    "GreenPaint": surface("paint", "459356", 0.157, 0.453),
    "Smoke": surface("glass", "6c7376", 0.146, 0.412, alpha=0.472),
    "Pillar": surface("oldpaint", "d9d6c8", 0.115, 0.631),
    "ColumnBase": surface("paint", "b7a17b", 0.128, 0.794),
    "PipeSkin": surface("oldpaint", "d5d1c2", 0.217, 0.441),
    "Oxide": surface("porcelain", "86634c", 0.164, 0.868),
    "StrapMetal": surface("drawn", "b0a581", 0.79, 0.461),
    "BeamPaint": surface("oldpaint", "d1ceba", 0.191, 0.539),
    "BeamEdge": surface("paint", "c0b999", 0.346, 0.537),
    "Corrugated": surface("paint", "938f79", 0.211, 0.443),
    "Channel": surface("paint", "787667", 0.371, 0.497),
    "Cable": surface("rubber", "414440", 0.037, 0.712),
    "IronPaint": surface("paint", "77665b", 0.107, 0.536),
    "Gutter": surface("drawn", "8a8278", 0.617, 0.628),
    "Flashing": surface("drawn", "b1a891", 0.729, 0.614),
    "DarkGrout": surface("porcelain", "615b53", 0, 0.754),
    "Coal": surface("drawn", "3e4146", 0.14, 0.483),
    "LightMetal": surface("drawn", "d1cbb9", 0.67, 0.629),
    "AlarmPanel": surface("grooves", "66404a", 0.102, 0.786),
    "NameFilm": surface("glass", "a6b7bc", 0.127, 0.158, alpha=0.095),
    "AlarmRing": surface("paint", "e3ab4a", 0.157, 0.402),
    "SunVisor": surface("drawn", "aeaa8e", 0.637, 0.52),
    "FrameWhite": surface("drawn", "dfdfdd", 0.425, 0.322),
    "ThresholdLine": surface("porcelain", "857e73", 0.07, 0.34),
    "GlazedPaver": surface("porcelain", "d1c7b7", 0.07, 0.294),
    "FrostFilm": surface("glass", "c7dcde", 0.03, 0.167, alpha=0.646),
    "ClearRoom": surface("glass", "a2c1b9", 0.08, 0.129, alpha=0.139),
    "FrostDots": surface("glass", "ced8d4", 0.05, 0.205, alpha=0.547),
    "MilkLens": surface("glass", "dfd6ba", 0.01, 0.16, emission=[0.638, 0.546, 0.392]),
    "WoodPod": surface("timber", "5e463d", 0.027, 0.483),
    "RoomFilm": surface("glass", "acbed7", 0.023, 0.231, alpha=0.647),
    "StairPaint": surface("paint", "cdcdb6", 0.04, 0.372),
    "StairInner": surface("paint", "4a6858", 0.042, 0.482),
    "PodStone": surface("granite", "a8a799", 0.044, 0.517),
    "Tarmac": surface("rubber", "52555c", 0.13, 0.665),
    "Polish": surface("drawn", "c0c4c6", 0.914, 0.17),
    "Brush": surface("drawn", "bcbeb9", 0.873, 0.53),
    "SeatBead": surface("paint", "dbd2b9", 0.189, 0.074),
    "Moulding": surface("paint", "dad1bd", 0.033, 0.086),
    "ShellBack": surface("paint", "beb393", 0.013, 0.33),
    "NameSlot": surface("paint", "948a73", 0.088, 0.4),
    "BaseIron": surface("drawn", "46464a", 0.628, 0.56),
    "Stanchion": surface("drawn", "5b636a", 0.518, 0.42),
    "RubberPad": surface("rubber", "454136", 0.023, 0.77),
    "Alloy": surface("drawn", "a5a299", 0.704, 0.44),
    "ArmPorcelain": surface("paint", "d5cbad", 0.164, 0.421),
    "CafeOrange": surface("paint", "d37c49", 0.092, 0.281),
    "ApronSteel": surface("drawn", "b3b4b5", 0.83, 0.42),
    "BoltIron": surface("drawn", "776e62", 0.68, 0.371),
    "OrangeBand": surface("paint", "d4672c", 0.099, 0.36),
}


def waiting():
    p, d = ink((1152, 1536), white)
    d.rectangle((104, 103, 1048, 928), navy)
    # 絵柄はベンチの記号だけにする。
    d.rounded_rectangle((232, 322, 917, 544), 56, white)
    d.rounded_rectangle((199, 587, 955, 667), 23, white)
    for x in (267, 813):
        d.rectangle((x, 659, x + 72, 766), white)
    for x in (444, 673):
        d.line((x, 319, x, 546), navy, 21)
    text(d, 576, 1103, "待合室", 239, navy)
    text(d, 576, 1298, "Waiting Room", 119, navy, 4)
    d.text(
        (403, 1439),
        "候车室",
        font=ImageFont.truetype("STHeiti Medium.ttc", 80),
        fill=navy,
        anchor="mm",
    )
    text(d, 741, 1439, "대합실", 80, navy, "AppleGothic")
    return p


art = {
    **drink_art.art,
    **printing.art,
    "Recycling": register(
        label("分別回収", "資源ごみ", size=(704, 416), bg=white, color=teal)
    ),
    "Fire": register(
        label("消火器", "Fire Extinguisher", size=(640, 416), color=white, bg=red)
    ),
    "Waiting": register(waiting, 0.153),
    "Slide": register(label("自動 →", bg=white, color=black, size=(576, 192))),
    "RoomRules": register(
        label(
            "待合室のご案内",
            "ご協力をお願いします",
            bg=white,
            color=teal,
            size=(672, 856),
        )
    ),
    "PodName": register(
        label("STATION  WORK", "PRIVATE  BOOTH", size=(2640, 656), bg="#564339"), 0.292
    ),
    "PodPanel": register(label("空 室", "予約受付", size=(448, 512), bg=teal), 0.386),
    "StaffOnly": register(
        label("関係者専用", "Staff only", size=(672, 384), bg=white, color=red)
    ),
}


def old_enamel():
    # 露出した下地の縁がわずかに盛り上がる。表裏の剥離と粉を同じ乱数場から作る。
    n = 1024
    rng = np.random.default_rng(8801)
    fat = textures.periodic(rng, n, 32, 21)
    chips = textures.periodic(rng, n, 122, 109)
    grain = textures.periodic(rng, n, 556, 485)
    thin = textures.periodic(rng, n, 213, 27)
    speck = rng.normal(size=(n, n))
    layer = 0.682 * fat + 0.463 * chips + 0.443 * grain + 0.192 * thin
    exposed = np.clip((layer - 1.588) * 7.6, 0, 1)
    chalk = np.clip((layer - 1.248) * 2.49, 0, 1) - exposed
    dust = fat * 3.5 + chips * 3.8 + grain * 4.2 + thin * 1.95 + speck * 2.9
    base = np.stack((214 + dust, 210 + dust, 202 + dust), axis=-1)
    metal = np.stack((104 + dust * 0.42, 114 + dust * 0.32, 129 + dust * 0.58), axis=-1)
    pigment = base + (metal - base) * exposed[:, :, None] + chalk[:, :, None] * 13
    depth = (
        0.046 * grain + 0.049 * speck + 0.11 * chips - 0.51 * exposed + 0.124 * chalk
    )
    normal = np.stack(
        [np.roll(depth, 1, k) - np.roll(depth, -1, k) for k in (1, 0)]
        + [np.ones_like(depth) * 1.82],
        axis=-1,
    )
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    channels = np.stack(
        [
            0.974 - 0.151 * exposed,
            0.509 + 0.075 * chips + 0.043 * speck + 0.062 * fat - 0.159 * exposed,
            0.391 + 0.58 * exposed,
        ],
        axis=-1,
    )
    return (
        np.clip(pigment, 76, 226),
        127.5 * (normal + 1),
        255 * np.clip(channels, 0.05, 1.0),
    )


build("platform", palette, art, {"oldpaint": old_enamel})
