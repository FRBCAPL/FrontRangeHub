"""Pocket reference geometry matching the approved dimension specification.

Coordinates here use the browser convention: x along the table length and
z along the table width. Blender places z on its -Y axis.
"""

import math

INCH = 0.0254

PLAY_LENGTH = 100 * INCH
PLAY_WIDTH = 50 * INCH
HALF_L = PLAY_LENGTH / 2
HALF_W = PLAY_WIDTH / 2

CORNER_MOUTH = 4.5 * INCH
SIDE_MOUTH = 5 * INCH
CORNER_CUT = 142
SIDE_CUT = 104
CORNER_SHELF = 1.75 * INCH
SIDE_SHELF = 0.25 * INCH


def normalize(v):
    length = math.hypot(v[0], v[1]) or 1
    return (v[0] / length, v[1] / length)


def rotate(v, angle):
    c = math.cos(angle)
    s = math.sin(angle)
    return (v[0] * c - v[1] * s, v[0] * s + v[1] * c)


def facing_direction(toward_pocket, outward, cut_angle):
    turn = math.radians(180 - cut_angle)
    cross = toward_pocket[0] * outward[1] - toward_pocket[1] * outward[0]
    signed = turn if cross >= 0 else -turn
    return normalize(rotate(toward_pocket, signed))


def corner_pocket(sx, sz):
    offset = CORNER_MOUTH / math.sqrt(2)
    tip_long = (sx * (HALF_L - offset), sz * HALF_W)
    tip_short = (sx * HALF_L, sz * (HALF_W - offset))
    long_facing = facing_direction((sx, 0), (0, sz), CORNER_CUT)
    short_facing = facing_direction((0, sz), (sx, 0), CORNER_CUT)
    mouth_mid = ((tip_long[0] + tip_short[0]) / 2, (tip_long[1] + tip_short[1]) / 2)
    outward = normalize((sx, sz))
    slate = (mouth_mid[0] + outward[0] * CORNER_SHELF, mouth_mid[1] + outward[1] * CORNER_SHELF)
    return {
        "id": f"corner-{'foot' if sx > 0 else 'head'}-{'north' if sz > 0 else 'south'}",
        "type": "corner",
        "sx": sx,
        "sz": sz,
        "tips": [tip_long, tip_short],
        "facings": [long_facing, short_facing],
        "mouth_mid": mouth_mid,
        "outward": outward,
        "slate": slate,
        "shelf": CORNER_SHELF,
        "mouth": CORNER_MOUTH,
    }


def side_pocket(sz):
    tip_a = (-SIDE_MOUTH / 2, sz * HALF_W)
    tip_b = (SIDE_MOUTH / 2, sz * HALF_W)
    facing_a = facing_direction((1, 0), (0, sz), SIDE_CUT)
    facing_b = facing_direction((-1, 0), (0, sz), SIDE_CUT)
    mouth_mid = (0, sz * HALF_W)
    outward = (0, sz)
    slate = (mouth_mid[0], mouth_mid[1] + sz * SIDE_SHELF)
    return {
        "id": f"side-{'north' if sz > 0 else 'south'}",
        "type": "side",
        "sz": sz,
        "tips": [tip_a, tip_b],
        "facings": [facing_a, facing_b],
        "mouth_mid": mouth_mid,
        "outward": outward,
        "slate": slate,
        "shelf": SIDE_SHELF,
        "mouth": SIDE_MOUTH,
    }


def pockets():
    return [
        corner_pocket(-1, -1),
        corner_pocket(-1, 1),
        corner_pocket(1, -1),
        corner_pocket(1, 1),
        side_pocket(-1),
        side_pocket(1),
    ]


def facing_end(tip, direction, length):
    return (tip[0] + direction[0] * length, tip[1] + direction[1] * length)


def quadratic(a, control, b, segments):
    points = []
    for i in range(segments + 1):
        t = i / segments
        mt = 1 - t
        points.append((
            mt * mt * a[0] + 2 * mt * t * control[0] + t * t * b[0],
            mt * mt * a[1] + 2 * mt * t * control[1] + t * t * b[1],
        ))
    return points


def slate_opening(pocket, segments=24):
    end_a = facing_end(pocket["tips"][0], pocket["facings"][0], 2.0 * INCH)
    end_b = facing_end(pocket["tips"][1], pocket["facings"][1], 2.0 * INCH)
    extra = 1.15 * INCH if pocket["type"] == "corner" else 1.35 * INCH
    back = (
        pocket["slate"][0] + pocket["outward"][0] * extra,
        pocket["slate"][1] + pocket["outward"][1] * extra,
    )
    half = segments // 2
    first = quadratic(end_a, pocket["slate"], back, half)
    second = quadratic(back, pocket["slate"], end_b, segments - half)
    return {"points": first + second[1:], "end_a": end_a, "end_b": end_b, "back": back}
