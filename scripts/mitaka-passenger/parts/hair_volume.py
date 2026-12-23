"""髪の外形を決める。頭の中心からの位置と、毛を持ち上げる量は mm。"""

from typing import NamedTuple

from mathutils import Vector
from mesh import ease


class Crown(NamedTuple):
    top: float
    temple: float
    back: float
    front: float


# 前髪をすでに起こした型は後ろに厚みを足し、寝かせた型は頭頂から起こす。
CROWNS = {
    "two-block": Crown(11.5, 12, 17, 5),
    "comb-over": Crown(8, 8, 21, 4),
    "side-part": Crown(13, 11, 20, 5),
    "center-part": Crown(15, 12, 21, 6),
    "base": Crown(13, 12, 18, 4),
    "brush-up": Crown(4, 7, 15, 4),
    "salt-pepper": Crown(13, 10, 24, 6),
    "fade": Crown(12, 13, 23, 6),
    "thinning": Crown(1.5, 5, 9, 1),
    "long": Crown(14, 7, 24, 8),
    "lob": Crown(12, 7, 24, 6),
    "half-up": Crown(12, 7, 25, 7),
    "bob": Crown(13, 8, 24, 7),
    "low-bun": Crown(6.5, 6, 19, 4),
    "ponytail": Crown(7, 5, 24, 5),
    "pixie": Crown(10, 9, 22, 5),
}


class Overlap(NamedTuple):
    fall: float
    fringe: float
    side: float
    fade: float
    base_lift: float = 0


# 刈り跡に重なる長い毛の下がり方と、地肌から下毛へ移る濃さの曲線。
# 短い毛を重ねる型では頭頂が透けやすいので、内側の毛も高くする。
OVERLAPS = {
    "two-block": Overlap(7, 5, 4, 0.89),
    "comb-over": Overlap(15, 6, 11, 0.66),
    "side-part": Overlap(15, 7, 9, 0.72),
    "center-part": Overlap(12, 7, 12, 0.70),
    "base": Overlap(11, 5, 9, 0.80),
    "brush-up": Overlap(13, 7, 11, 0.70),
    "salt-pepper": Overlap(18, 9, 17, 0.59, 10),
    "fade": Overlap(8, 6, 8, 0.90, 4),
    "thinning": Overlap(6, 0, 6, 0.89),
}


class Ends(NamedTuple):
    width: float
    depth: float
    fall: float
    middle: float = 0


ENDS = {
    "long": Ends(11, 38, 27, 158),
    "lob": Ends(11, 32, 16, 121),
    "half-up": Ends(9, 37, 17, 143),
    "bob": Ends(13, 30, 16, 110),
    "low-bun": Ends(28, 20, -3),
    "ponytail": Ends(40, 23, 11),
}


class HairVolume:
    def __init__(self, key, origin):
        self.key = key
        self.origin = origin
        self.crown = CROWNS[key]
        self.overlap = OVERLAPS.get(key)
        self.ends = ENDS.get(key)
        self.fill = 0.95 if key in ("fade", "salt-pepper", "thinning") else 0.8

    def undercoat(self, p, shade):
        raised = self.shape(p, shade, lining=True)
        if self.overlap:
            # 後頭部で外の毛が頭皮を離れるところまで、刈り跡の陰をつなげる。
            # 下端と耳の前は地肌の色を保つ。
            back = ease((4 - (p.z - self.origin.z) * 1000) / 86)
            depth = min(1, max(0, (0.924 - shade) / 0.472))
            tone = 0.924 - 0.472 * depth**self.overlap.fade
            shade += back * (tone - shade)
        return raised, shade

    def shape(self, p, v, lining=False):
        x, y, z = (p - self.origin) * 1000
        front = ease((z - 14) / 82)
        back = ease((4 - z) / 86)
        crown = self.crown
        # 内側の毛に根元を埋めて、そこから束ごとに外へ出す。生え際では
        # 下毛を頭皮に戻し、分け目はもとの毛流れのくぼみを残す。
        if lining:
            lift = self.fill * ease((0.935 - v) / 0.27)
        else:
            root = self.fill * 0.91
            lift = root + (1 - root) * ease((v - 0.004) / 0.25)

        drop = fringe = support = 0
        if self.overlap:
            cut = self.overlap
            # 耳の上から後ろに回るにつれてふくらみの頂点を下げる。
            # もみあげと襟足の下端には、上の毛と同じ幅を足さない。
            upper = ease((y + 7 + 30 * back) / 93)
            rise = ease((y - 4) / 98)
            width = crown.temple * upper
            width += (
                cut.side * ease((-z - 1) / 47) * ease((y + 33) / 62) * ease((94 - y) / 51)
            )
            depth = crown.back * upper
            drop = cut.fall * back * ease((y + 37) / 49) * ease((94 - y) / 72)
            fringe = cut.fringe * front * ease((y + 31) / 21) * ease((74 - y) / 25)
            if self.key == "two-block":
                # 額にある分け目が後頭部まで深く続かないように、つむじで左右をつなぐ。
                ridge = ease((y - 56) / 38) * ease((65 - z) / 55)
                fringe += 6 * ridge * ease((46 - abs(x + 5)) / 39)
            if lining:
                support = cut.base_lift * ease((y - 11) / 70)
        else:
            upper = ease((y + 33 + 20 * back) / 100)
            rise = ease((y + 5) / 114)
            width = crown.temple * upper
            depth = crown.back * upper
            ends = self.ends
            if self.key == "pixie":
                drop = 12 * back * ease((y + 84) / 31) * ease((71 - y) / 64)
                width += 2 * back * ease((y + 57) / 39) * ease((77 - y) / 50)
                fringe = 5 * front * ease((y + 32) / 25) * ease((74 - y) / 25)
            elif self.key in ("ponytail", "low-bun"):
                # 結び目へ集まったところから、束の根元と先を一緒に動かす。
                knot = ease((-z - 79) / 43)
                width += knot * (ends.width - width)
                depth += (1 - upper) * ends.depth * knot
                lift += knot * (1 - lift)
                if self.key == "low-bun":
                    # 輪の上は膨らませ、下側は内へ巻く。振り向いたときも
                    # 襟とリュックの持ち手の間に収まるようにする。
                    width += (
                        5 * back * ease((63 - y) / 64)
                        * ease((y + 80) / 34) * (1 - knot)
                    )
                    depth -= 16 * ease((-y - 35) / 57) * knot
                    drop = (ends.fall - 0.2 * (y + 46)) * knot
                else:
                    drop = ends.fall * ease((-y - 57) / 141) * knot
            else:
                # 耳の下からは横幅と背中側の厚みを分ける。顔の脇は短く残し、
                # 背中に下りる房だけをのばして、元の毛先の長短を保つ。
                lower = ease((4 - y) / 102)
                width = crown.temple + (ends.width - crown.temple) * lower
                depth = crown.back + (ends.depth - crown.back) * lower
                # 毛先の断面でも厚みを出す。中ほどの束を境に、背中に近い毛は
                # 残し、外側の毛ほど後ろへ張り出す。
                spread = -z - ends.middle
                if self.key == "bob":
                    # 内巻きの毛先は狭い範囲に集まる。首の近くと外側で
                    # 広がり方を弱めて、先端で急に向きが変わるのを防ぐ。
                    depth += lower * 42 * (ease(0.5 + spread / 44) - 0.5)
                else:
                    depth += 0.55 * lower * min(24, max(-32, spread))
                if self.key in ("half-up", "bob"):
                    fringe = 3 * front * ease((y + 32) / 25) * ease((74 - y) / 25)
                if self.key == "half-up":
                    depth *= 0.85 + 0.15 * ease((abs(x) - 11) / 29)
                drop = ends.fall * ease((-y - 39) / 88) * ease((-z - 65) / 79)
                if self.key in ("lob", "bob"):
                    drop *= 0.4 + 0.6 * ease((98 - abs(x)) / 63)
                if self.key == "bob":
                    # 肩へ広がった横の房だけを、リュックの肩ひもより手前で返す。
                    shoulder = ease((abs(x) - 44) / 22) * ease((z + 69) / 35)
                    drop -= 6 * shoulder * ease((-y - 82) / 48)
        dx = x / 93 * (width * (1 - 0.32 * front) + 0.45 * support)
        dy = (crown.top + support) * rise * (1 - 0.19 * front) + fringe - drop
        dz = crown.front * front * ease((y + 19) / 71) - (depth + 0.45 * support) * back
        if lining and self.overlap and self.overlap.base_lift:
            # 頭頂を厚くした下毛が、横から見た額の上で角張らないように
            # 高さを保ったまま、細い前髪の内側に収める。
            dz -= 1.5 * crown.front * front * ease((97 - y) / 44)
        return p + Vector((dx, dy, dz)) * (0.001 * lift)
