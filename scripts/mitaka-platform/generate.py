"""駅の西側のホーム。軌道をはさんだ向かいの待合室も同じ座標に置く。"""

import sys
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
sys.path.insert(0, str(Path(__file__).resolve().parent))
import canopy
import deck
import dispenser
import seats
import shelter
import track
import workshop as w
from detail import fixture
from display import Front
from workshop import X, m


def build():
    dispenser.templates()
    m.part = "LampTube"
    fixture(Front(), 2.441)
    seats.seat()
    seats.fixtures()
    shelter.room()
    shelter.office()
    shelter.spiral()
    canopy.build()
    deck.templates()
    track.build()
    for island in (-19, 0):
        deck.lay(island)
        shelter.room_at(-67.86, island)
        shelter.spiral_at(-73.423, island)
        m.place("Pod", (-47.18, 0, island - 0.576))
        for x in [-44, -94.2]:
            dispenser.cabinet(Front(x, 0, island, X))
    for island in (-19, 0, 19):
        for x in ((-60 if island == 19 else -53.57), 60):
            seats.bench(Front(x, 0.001, island))
    m.place("Sample7", (-53.737, 0.008, -20.047))


if __name__ == "__main__":
    w.finish(
        "platform",
        build,
        (
            "Arm",
            "Seat",
            "Pedestal",
            "Chair",
            "SideTable",
            "Sample",
            "Canopy",
            "WaitingRoom",
            "Crossbar",
            "DownPipe",
            "ColumnPier",
            "Winding",
            "AdFrame",
            "RoundPier",
            "Pod",
            "DeckEnd",
            "PostLight",
            "Speaker",
            "TrackSleeper",
            "Stone0",
            "Stone1",
        ),
    )
