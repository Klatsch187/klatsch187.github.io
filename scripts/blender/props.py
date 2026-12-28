"""
Everything that stands, walks or floats in the homepage landscape and on the
Lake Thun model.

    pip install bpy                                  (or run inside Blender)
    python scripts/blender/props.py                  writes public/models/*.glb
    blender --background --python scripts/blender/props.py -- --blend props.blend

Each model is one object, named the way src/scripts/props.js asks for it. The
runner is made of parts that hang on each other at the joints, so the browser
can make him run. Faces painted with glow=True light up in the dark theme.
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import Shape, empty  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
option = lambda name, default=None: args[args.index(name) + 1] if name in args else default
OUT = option("--out", os.path.join(ROOT, "public", "models"))
FONT = option("--font", os.path.join(HERE, "Hind-Bold.ttf"))

bpy.ops.wm.read_factory_settings(use_empty=True)

YELLOW, BLACK, WHITE, RED = "#ffc800", "#1a1a18", "#f8f6ef", "#d8232a"
GLASS, STONE, WOOD = "#33454f", "#b3aa9b", "#8c5d3b"


# ---- the runner ---------------------------------------------------------------
def runner():
    """1.8 m tall, joints as separate nodes: hips > torso > arms, hips > legs."""
    skin, hair, shirt, shorts, shoe = "#e0ac86", "#3a2a20", YELLOW, "#24272b", RED
    root = empty("runner")
    s = Shape()
    s.box(0, 0, -0.10, 0.30, 0.20, 0.20, shorts, top=0.94)
    hips = s.build("hips", root, (0, 0, 0.94))

    s = Shape()
    s.box(0, 0, 0, 0.27, 0.18, 0.22, shirt, top=1.12)
    s.box(0, 0, 0.22, 0.30, 0.20, 0.24, shirt, top=1.22, topd=1.0)
    s.box(0, 0, 0.46, 0.366, 0.20, 0.06, shirt, top=0.55, topd=0.8)
    s.box(0, 0.102, 0.14, 0.17, 0.012, 0.20, WHITE)                 # race number, seen from behind
    s.box(0, 0.110, 0.19, 0.10, 0.008, 0.10, BLACK)
    s.cyl(0, 0, 0.50, 0.055, 0.10, skin, n=6)
    torso = s.build("torso", hips, (0, 0, 0.08))

    s = Shape()
    s.ball(0, 0, 0.13, 0.135, skin, n=8, m=6, sx=0.92, sz=1.08)
    s.ball(0, 0.018, 0.165, 0.145, hair, n=8, m=6, sx=0.97, sz=0.92)
    s.ball(0, -0.012, 0.20, 0.142, WHITE, n=8, m=6, sx=1.0, sz=0.72)  # cap
    s.box(0, -0.17, 0.185, 0.19, 0.14, 0.022, RED, top=0.9)
    s.build("head", torso, (0, 0, 0.55))

    for side, x in (("L", 1), ("R", -1)):
        s = Shape()
        s.ball(0, 0, 0, 0.07, shirt, n=6, m=4)
        s.cyl(0, 0, -0.29, 0.042, 0.29, skin, n=6, r2=0.056)
        arm = s.build("arm" + side, torso, (x * 0.215, 0, 0.43))
        s = Shape()
        s.cyl(0, 0, -0.25, 0.032, 0.26, skin, n=6, r2=0.043)
        s.ball(0, 0, -0.29, 0.052, skin, n=6, m=4)
        if side == "L":
            s.cyl(0, 0, -0.225, 0.043, 0.05, BLACK, n=6)             # the watch that recorded the run
        s.build("fore" + side, arm, (0, 0, -0.28))

        s = Shape()
        s.cyl(0, 0, -0.24, 0.098, 0.27, shorts, n=6, r2=0.108)
        s.cyl(0, 0, -0.44, 0.058, 0.24, skin, n=6, r2=0.078)
        leg = s.build("leg" + side, hips, (x * 0.092, 0, -0.03))
        s = Shape()
        s.ball(0, 0, 0, 0.06, skin, n=6, m=4)
        s.cyl(0, 0, -0.40, 0.040, 0.40, skin, n=6, r2=0.060)
        s.cyl(0, 0, -0.41, 0.045, 0.13, WHITE, n=6, r2=0.052)
        shin = s.build("shin" + side, leg, (0, 0, -0.43))
        s = Shape()
        s.box(0, -0.055, -0.075, 0.10, 0.27, 0.05, WHITE)
        s.box(0, -0.035, -0.03, 0.095, 0.22, 0.075, shoe, top=0.8, topd=0.72, shift=(0, 0.03))
        s.build("foot" + side, shin, (0, 0, -0.41))


# ---- buildings ----------------------------------------------------------------
def windows(s, xs, z, w, h, y, shutter=None):
    for x in xs:
        s.pane(x, z, w, h, GLASS, y=y, glow=True)
        if shutter:
            for d in (-1, 1):
                s.box(x + d * (w / 2 + 0.11), y - 0.02, z - 0.03, 0.17, 0.05, h + 0.06, shutter)


def flag(s, x, y, z, height, size=0.9):
    """Swiss flag on a pole."""
    s.rod((x, y, z), (x, y, z + height), 0.035, "#8b9094")
    a, b = size, size * 0.2
    with s.at(x + 0.05, y, z + height - a - 0.05):
        for d in (-0.012, 0.012):
            s.face([(0, d, 0), (a, d, 0), (a, d, a), (0, d, a)], RED)
            e = d * 2
            s.face([(a / 2 - b / 2, e, a * 0.2), (a / 2 + b / 2, e, a * 0.2), (a / 2 + b / 2, e, a * 0.8), (a / 2 - b / 2, e, a * 0.8)], WHITE)
            s.face([(a * 0.2, e, a / 2 - b / 2), (a * 0.8, e, a / 2 - b / 2), (a * 0.8, e, a / 2 + b / 2), (a * 0.2, e, a / 2 + b / 2)], WHITE)


def castle():
    """Thun castle: a tall keep between four round towers."""
    wall, roof, dark = "#f0e8d6", "#a34a35", "#8a3b2a"
    s = Shape()
    s.box(0.3, 0.2, -4, 7.6, 5.4, 4.05, STONE, top=0.94)
    s.box(0, 0, 0, 4.4, 3.4, 5.2, wall)
    s.hip(0, 0, 5.2, 4.4, 3.4, 3.6, 1.7, roof)
    for x in (-1, 1):
        for y in (-1, 1):
            s.cyl(x * 2.15, y * 1.65, 0, 0.74, 5.9, wall, n=10)
            s.cyl(x * 2.15, y * 1.65, 5.9, 0.92, 2.5, roof, n=10, r2=0)
            s.rod((x * 2.15, y * 1.65, 8.3), (x * 2.15, y * 1.65, 8.85), 0.04, YELLOW, n=4)
    windows(s, (-0.95, 0, 0.95), 3.9, 0.42, 0.62, -1.715)
    windows(s, (-0.95, 0.95), 2.5, 0.42, 0.62, -1.715)
    s.pane(0, 0, 0.95, 1.5, "#5d4632", y=-1.72)
    for x in (-2.15, 2.15):
        s.pane(x, 4.5, 0.22, 0.6, GLASS, y=-2.4, glow=True)
        s.pane(x, 2.2, 0.22, 0.6, GLASS, y=-2.4, glow=True)
    for x in (-0.7, 0.7):                                             # dormers
        s.box(x, -1.28, 5.62, 0.56, 0.9, 0.6, wall)
        with s.at(x, -1.28, 6.22, rz=90):
            s.gable(0, 0, 0, 0.9, 0.56, 0.36, dark, wall, over=0.1, thick=0.05)
        s.pane(x, 5.74, 0.3, 0.36, GLASS, y=-1.745, glow=True)
    # the lower wing
    s.box(4.0, 0.3, 0, 2.7, 2.5, 2.4, wall)
    s.gable(4.0, 0.3, 2.4, 2.7, 2.5, 1.5, roof, wall)
    windows(s, (3.45, 4.5), 1.0, 0.4, 0.6, -0.965, shutter=RED)
    flag(s, 0, 0, 8.7, 2.3, 1.1)
    s.build("castle")


def minster():
    """Two towers of the Grossmünster, the landmark of Zurich."""
    stone, roof, cap = "#ddd0b4", "#8f4d3b", "#77857f"
    s = Shape()
    s.box(0, 1.6, -4, 5.2, 8.0, 4.05, STONE, top=0.94)
    s.box(0, 2.6, 0, 3.3, 5.6, 3.2, stone)
    with s.at(0, 2.6, 3.2, rz=90):
        s.gable(0, 0, 0, 5.6, 3.3, 1.9, roof, stone, over=0.15)
    for x in (-1.12, 1.12):
        s.box(x, -0.7, 0, 1.62, 1.62, 6.3, stone)
        for z in (2.1, 4.2, 6.3):
            s.box(x, -0.7, z - 0.09, 1.76, 1.76, 0.12, "#c9bb9d")
        s.pane(x, 4.55, 0.62, 1.35, GLASS, y=-1.52, glow=True)
        s.pane(x, 2.6, 0.3, 0.8, GLASS, y=-1.52, glow=True)
        s.cyl(x, -0.7, 6.4, 0.86, 1.0, cap, n=8)
        for i in range(4):
            a = math.pi / 4 + i * math.pi / 2
            s.cyl(x + 0.92 * math.cos(a) * 0.86, -0.7 + 0.92 * math.sin(a) * 0.86, 6.4, 0.11, 0.55, stone, n=4, r2=0)
        s.lathe(x, -0.7, [(0.92, 7.4), (0.8, 7.85), (0.5, 8.3), (0.2, 8.6), (0.09, 9.0), (0, 9.7)], cap, n=8)
        s.ball(x, -0.7, 9.35, 0.12, YELLOW, n=6, m=4)
    s.pane(0, 0, 0.8, 1.5, "#5d4632", y=-0.21)
    s.pane(0, 2.0, 0.7, 0.7, GLASS, y=-0.21, glow=True)
    s.build("minster")


def hut():
    """A mountain hut that doubles as the workshop."""
    s = Shape()
    s.box(0, 0, -3.5, 5.0, 4.0, 3.55, STONE, top=0.93)
    s.box(0, 0, 0, 4.4, 3.4, 1.1, "#c2b9aa")
    s.box(0, 0, 1.1, 4.5, 3.5, 1.7, WOOD)
    for z in (1.45, 1.85, 2.25, 2.62):
        s.box(0, 0, z, 4.55, 3.55, 0.045, "#74492c")
    s.gable(0, 0, 2.8, 4.5, 3.5, 1.7, "#5c6165", WOOD, over=0.45, thick=0.16)
    windows(s, (-1.35, 0, 1.35), 1.62, 0.5, 0.66, -1.80, shutter=RED)
    s.pane(-0.9, 0.0, 0.7, 1.05, "#6b4226", y=-1.715)
    windows(s, (0.75,), 0.35, 0.9, 0.5, -1.715)
    # solar panels lie on the front slope
    slope = math.degrees(math.atan2(1.7, 1.75))
    for x in (-1.45, 0, 1.45):
        with s.at(x, -1.02, 3.62, rx=slope):
            s.box(0, 0, 0, 1.25, 1.35, 0.06, "#e8e8e4")
            for i in (-1, 1):
                for j in (-1, 1):
                    s.box(i * 0.295, j * 0.32, 0.06, 0.55, 0.6, 0.02, "#1d3b63")
    s.box(1.5, 0.75, 3.5, 0.5, 0.5, 1.4, "#c2b9aa")
    s.box(1.5, 0.75, 4.9, 0.62, 0.62, 0.1, "#5c6165")
    s.rod((-1.9, 0.5, 3.6), (-1.9, 0.5, 6.2), 0.04, "#8b9094")        # antenna
    for z, w in ((6.0, 0.35), (5.7, 0.5), (5.4, 0.65)):
        s.rod((-1.9 - w, 0.5, z), (-1.9 + w, 0.5, z), 0.025, "#8b9094", n=4)
    # terrace with a table and a laptop
    s.box(3.35, -1.3, -3, 2.0, 2.2, 3.05, "#a77a50")
    s.box(3.4, -1.35, 0.55, 1.0, 0.7, 0.07, WOOD)
    for x in (3.0, 3.8):
        s.box(x, -1.35, 0.05, 0.08, 0.5, 0.5, "#74492c")
    s.box(3.35, -1.3, 0.62, 0.46, 0.32, 0.03, "#c9ced1")
    with s.at(3.35, -1.15, 0.65, rx=-14):
        s.box(0, 0, 0, 0.46, 0.025, 0.32, "#c9ced1")
        s.pane(0, 0.02, 0.40, 0.27, "#9fd4ef", y=-0.016, glow=True)
    flag(s, 4.15, -0.4, 0, 3.6)
    s.build("hut")


# ---- things people leave by a trail ---------------------------------------------
def van():
    """The camper from the road trips, parked with everything out."""
    low, high = "#2f8f9d", "#f6f1e3"
    s = Shape()
    for x in (-1.35, 1.4):
        for y in (-0.82, 0.82):
            with s.at(x, y, 0.4, rx=90):
                s.cyl(0, 0, -0.14, 0.42, 0.28, BLACK, n=12)
                s.cyl(0, 0, -0.16, 0.2, 0.32, "#d5d8d8", n=8)
    s.box(0, 0, 0.42, 4.5, 1.86, 0.86, low, top=0.99)
    s.box(0, 0, 1.28, 4.46, 1.86, 0.09, WHITE)
    s.box(0.12, 0, 1.37, 4.2, 1.82, 0.98, high, top=0.90, topd=0.92, shift=(0.12, 0))
    s.box(0.1, 0, 0.3, 4.5, 1.8, 0.14, BLACK)
    for x, w in ((-1.42, 0.62), (-0.52, 0.92), (0.62, 0.92), (1.62, 0.7)):
        s.pane(x, 1.52, w, 0.55, GLASS, y=-0.905, glow=True)
    s.pane(-0.52, 0.5, 0.96, 0.78, "#2a828f", y=-0.945)               # sliding door
    s.box(-0.02, -0.95, 0.95, 0.12, 0.03, 0.05, "#d5d8d8")
    s.face([(-2.0, -0.78, 1.42), (-2.0, 0.78, 1.42), (-1.78, 0.74, 2.26), (-1.78, -0.74, 2.26)], GLASS)
    for y in (-0.62, 0.62):
        with s.at(-2.26, y, 0.86, ry=-90):
            s.cyl(0, 0, 0, 0.14, 0.04, "#fff4c4", n=8, glow=True)
    # pop-up roof
    s.box(0.2, 0, 2.35, 3.5, 1.5, 0.09, high)
    s.face([(-1.4, -0.7, 2.44), (1.9, -0.7, 2.44), (1.9, -0.7, 3.25)], "#e9b64a")
    s.face([(-1.4, 0.7, 2.44), (1.9, 0.7, 2.44), (1.9, 0.7, 3.25)], "#e9b64a")
    s.face([(1.9, -0.7, 2.44), (1.9, 0.7, 2.44), (1.9, 0.7, 3.25), (1.9, -0.7, 3.25)], "#d9a43a")
    with s.at(-1.42, 0, 2.46, ry=-13.6):
        s.box(1.75, 0, 0, 3.6, 1.56, 0.1, high)
        s.box(1.6, -0.25, 0.14, 2.9, 0.62, 0.07, YELLOW, top=0.95)   # surfboard
        s.box(1.6, -0.25, 0.2, 2.75, 0.06, 0.02, RED)
    # awning
    for i in range(6):
        x = -0.98 + i * 0.4
        s.face([(x, -0.9, 2.28), (x + 0.4, -0.9, 2.28), (x + 0.4, -2.5, 1.9), (x, -2.5, 1.9)], RED if i % 2 else WHITE)
        s.face([(x, -2.5, 1.9), (x + 0.4, -2.5, 1.9), (x + 0.4, -2.5, 1.74), (x, -2.5, 1.74)], RED if i % 2 else WHITE)
    for x in (-0.95, 1.39):
        s.rod((x, -2.46, 0), (x, -2.46, 1.92), 0.03, "#8b9094", n=4)
    # two chairs, a table and the espresso pot
    for x, turn in ((-0.55, 24), (1.15, -28)):
        with s.at(x, -2.0, 0, rz=turn):
            s.box(0, 0, 0.4, 0.5, 0.46, 0.05, "#2b5f86")
            with s.at(0, 0.24, 0.42, rx=-14):
                s.box(0, 0, 0, 0.5, 0.05, 0.55, "#2b5f86")
            for a in (-0.22, 0.22):
                for b in (-0.18, 0.2):
                    s.rod((a, b, 0), (-a * 0.8, b, 0.4), 0.018, "#8b9094", n=4)
    s.cyl(0.32, -2.0, 0.52, 0.32, 0.05, "#d8cbb0", n=8)
    s.rod((0.32, -2.0, 0), (0.32, -2.0, 0.52), 0.03, "#8b9094", n=4)
    s.cyl(0.32, -2.0, 0.57, 0.075, 0.11, "#c9ced1", n=6, r2=0.05)
    s.cyl(0.32, -2.0, 0.68, 0.05, 0.12, "#c9ced1", n=6, r2=0.075)
    s.build("van")


def bench():
    """The red bench every Swiss viewpoint has, with a chess board."""
    s = Shape()
    for y, z in ((-0.17, 0.46), (0.0, 0.46), (0.17, 0.46)):
        s.box(0, y, z, 2.0, 0.14, 0.06, RED)
    with s.at(0, 0.27, 0.52, rx=-14):
        for z in (0.12, 0.32, 0.52):
            s.box(0, 0, z, 2.0, 0.06, 0.14, RED)
        for x in (-0.75, 0.75):
            s.box(x, 0.05, -0.1, 0.09, 0.06, 0.8, "#3b3f42")
    for x in (-0.75, 0.75):
        s.box(x, 0, 0, 0.1, 0.5, 0.46, "#3b3f42", topd=0.9)
    with s.at(1.95, -0.15, 0, rz=12):
        s.cyl(0, 0, 0, 0.16, 0.66, STONE, n=6, r2=0.12)
        s.box(0, 0, 0.66, 1.0, 1.0, 0.08, STONE)
        for i in range(6):
            for j in range(6):
                s.face([(-0.42 + i * 0.14, -0.42 + j * 0.14, 0.745), (-0.28 + i * 0.14, -0.42 + j * 0.14, 0.745), (-0.28 + i * 0.14, -0.28 + j * 0.14, 0.745), (-0.42 + i * 0.14, -0.28 + j * 0.14, 0.745)], BLACK if (i + j) % 2 else WHITE)
        for x, y, c in ((-0.35, -0.35, WHITE), (-0.07, -0.21, WHITE), (0.21, -0.35, WHITE), (0.07, 0.07, BLACK), (-0.21, 0.35, BLACK), (0.35, 0.21, BLACK)):
            s.cyl(x, y, 0.745, 0.05, 0.15, c, n=6, r2=0.02)
            s.ball(x, y, 0.91, 0.035, c, n=6, m=4)
    s.build("bench")


def arch():
    """The finish: a gate in the colours of the trail signs."""
    s = Shape()
    for x in (-3.0, 3.0):
        s.box(x, 0, -2.5, 0.72, 0.72, 2.5, BLACK)
        s.box(x, 0, 0, 0.66, 0.66, 3.8, BLACK)
        s.box(x, 0, 1.0, 0.68, 0.68, 0.34, WHITE)
        s.box(x, 0, 1.34, 0.68, 0.68, 0.34, RED)
        s.box(x, 0, 1.68, 0.68, 0.68, 0.34, WHITE)
    s.box(0, 0, 3.55, 6.9, 0.62, 1.25, YELLOW, plain=True)
    s.box(0, 0, 3.47, 6.96, 0.66, 0.09, BLACK)
    s.box(0, 0, 4.8, 6.96, 0.66, 0.09, BLACK)
    s.text("FINISH", FONT, 1.35, 0.03, BLACK, y=-0.33, z=4.13)
    s.build("arch")


# ---- animals, water, air ----------------------------------------------------------
def cow(name, coat, patch, spots):
    """Grazing, head to the left. `spots` lists the painted patches of the body."""
    s = Shape()
    ring = lambda x, z, w, h: [(x, y * w, z + q * h) for y, q in ((-0.62, -1), (0.62, -1), (1, -0.35), (0.92, 0.55), (0.42, 1), (-0.42, 1), (-0.92, 0.55), (-1, -0.35))]
    body = [ring(-0.72, 0.98, 0.17, 0.24), ring(-0.6, 0.94, 0.28, 0.34), ring(-0.22, 0.9, 0.33, 0.37), ring(0.24, 0.88, 0.35, 0.38), ring(0.62, 0.94, 0.31, 0.33), ring(0.78, 0.98, 0.18, 0.23)]
    s.loft(body, lambda k, i: patch if (k, i) in spots else coat)
    s.ball(0.42, 0, 0.54, 0.14, "#e8b3a4", n=6, m=4)
    for x, bend in ((-0.5, -0.02), (0.6, 0.03)):
        for y in (-0.19, 0.19):
            s.cyl(x, y, 0.1, 0.062, 0.62, coat, n=5, r2=0.095)
            s.cyl(x, y, 0, 0.078, 0.11, "#4b3b30", n=5, r2=0.066)
    # the neck reaches down for the grass
    neck = lambda x, z, w, h, tilt: [(x + q * h * math.sin(tilt), y * w, z + q * h * math.cos(tilt)) for y, q in ((-0.7, -1), (0.7, -1), (1, 0), (0.6, 1), (-0.6, 1), (-1, 0))]
    s.loft([neck(-0.62, 1.0, 0.19, 0.27, 0.35), neck(-0.88, 0.78, 0.145, 0.2, 0.75), neck(-1.04, 0.54, 0.12, 0.155, 1.0)], patch)
    s.loft([neck(-1.02, 0.52, 0.135, 0.16, 1.05), neck(-1.16, 0.34, 0.125, 0.14, 1.05), neck(-1.26, 0.16, 0.085, 0.095, 1.05)], WHITE if coat == WHITE else "#c9b8a4")
    s.ball(-1.28, 0, 0.13, 0.085, "#e8b3a4", n=6, m=4)
    for y in (-1, 1):
        s.box(-1.0, y * 0.22, 0.6, 0.07, 0.17, 0.09, patch, topd=0.6)
        s.rod((-1.04, y * 0.09, 0.68), (-1.10, y * 0.19, 0.86), 0.024, "#efe6cf", n=4)
    s.rod((-0.80, -0.13, 0.62), (-0.80, 0.13, 0.62), 0.03, "#5d4632", n=4)
    s.cyl(-0.80, -0.17, 0.42, 0.095, 0.17, YELLOW, n=6, r2=0.06)
    s.rod((0.79, 0, 1.12), (0.9, 0, 0.5), 0.022, patch, n=4)
    s.ball(0.9, 0, 0.47, 0.05, patch, n=5, m=3)
    s.build(name)


def boat():
    s = Shape()
    deck = [(-1.35, 0), (-0.7, 0.42), (0.5, 0.45), (1.1, 0.3), (1.1, -0.3), (0.5, -0.45), (-0.7, -0.42)]
    keel = [(x * 0.82 + 0.05, y * 0.6) for x, y in deck]
    for i in range(len(deck)):
        j = (i + 1) % len(deck)
        s.face([(*keel[i], -0.1), (*keel[j], -0.1), (*deck[j], 0.42), (*deck[i], 0.42)], WHITE)
        s.face([(deck[i][0] * 1.01, deck[i][1] * 1.02, 0.3), (deck[j][0] * 1.01, deck[j][1] * 1.02, 0.3), (deck[j][0] * 1.01, deck[j][1] * 1.02, 0.4), (deck[i][0] * 1.01, deck[i][1] * 1.02, 0.4)], RED)
    s.face([(x, y, 0.42) for x, y in deck], "#b98d5f")
    s.rod((-0.15, 0, 0.4), (-0.15, 0, 3.9), 0.035, "#8b9094", n=5)
    s.face([(-0.1, 0.02, 0.72), (1.15, 0.22, 0.72), (0.62, 0.18, 2.3), (-0.1, 0.02, 3.8)], WHITE)
    s.face([(-0.22, 0, 3.4), (-0.22, 0.02, 0.7), (-1.3, 0.1, 0.55)], "#ffe9a6")
    s.build("boat")


def gondola():
    """Cable car cabin. Its origin is the point on the cable."""
    s = Shape()
    s.box(0, 0, -0.12, 0.7, 0.16, 0.2, "#4b5256")
    s.rod((0, 0, -0.1), (0, 0, -1.0), 0.05, "#4b5256")
    s.box(0, 0, -1.08, 1.5, 1.2, 0.1, "#4b5256")
    s.box(0, 0, -1.24, 1.9, 1.5, 0.16, RED, top=0.88)
    s.box(0, 0, -1.9, 1.86, 1.46, 0.66, GLASS)
    for x in (-0.92, 0, 0.92):
        for y in (-0.72, 0.72):
            s.box(x, y, -1.9, 0.1, 0.1, 0.66, RED)
    s.pane(-0.46, -1.86, 0.74, 0.58, "#bfe0ee", y=-0.735, glow=True)
    s.pane(0.46, -1.86, 0.74, 0.58, "#bfe0ee", y=-0.735, glow=True)
    s.box(0, 0, -2.6, 1.8, 1.42, 0.7, RED, top=1.05)
    s.box(0, -0.735, -2.36, 0.42, 0.02, 0.14, WHITE)
    s.box(0, -0.737, -2.5, 0.14, 0.02, 0.42, WHITE)
    s.build("gondola")


def pylon():
    """8 units tall; the cable rests on both ends of the cross-bar."""
    grey = "#6f787c"
    s = Shape()
    s.box(0, 0, -3, 2.0, 2.0, 3.05, STONE, top=0.8)
    for x in (-1, 1):
        for y in (-1, 1):
            s.rod((x * 0.6, y * 0.6, 0), (x * 0.18, y * 0.18, 7.6), 0.07, grey, n=4)
    for i in range(5):
        a, b = 0.6 - i * 0.084, 0.6 - (i + 1) * 0.084
        z, w = i * 1.52, (i + 1) * 1.52
        for q in ((1, 1, -1, 1), (-1, -1, 1, -1), (1, -1, 1, 1), (-1, 1, -1, -1)):
            s.rod((q[0] * a, q[1] * a, z), (q[2] * b, q[3] * b, w), 0.035, grey, n=3)
    s.box(0, 0, 7.6, 3.0, 0.34, 0.24, RED)
    for x in (-1.35, 1.35):
        s.box(x, 0, 7.84, 0.26, 0.7, 0.16, "#4b5256")
    s.build("pylon")


def balloon():
    """Hot-air balloon, striped like a trail marker."""
    n = 14
    s = Shape()
    profile = [(0.42, 1.15), (0.78, 1.75), (1.5, 2.75), (1.98, 3.75), (2.05, 4.55), (1.78, 5.35), (1.2, 5.98), (0.55, 6.3), (0, 6.38)]
    s.lathe(0, 0, profile, lambda k, i: BLACK if k == 0 else (WHITE if k == 3 else RED if k == 4 else (YELLOW if i % 2 else "#ffd84d")), n=n)
    s.box(0, 0, 0, 0.62, 0.62, 0.5, "#9a6a3f", top=1.12)
    s.box(0, 0, 0.5, 0.74, 0.74, 0.07, "#74492c")
    for x in (-1, 1):
        for y in (-1, 1):
            s.rod((x * 0.32, y * 0.32, 0.55), (x * 0.29, y * 0.29, 1.2), 0.014, "#4b5256", n=3)
    s.cyl(0, 0, 0.92, 0.05, 0.14, "#ff9d2e", n=5, r2=0, glow=True)
    s.build("balloon")


def marmot():
    """Stands guard, as marmots do."""
    fur, belly, dark = "#8f7355", "#c4a67c", "#5a4632"
    s = Shape()
    s.lathe(0, 0, [(0, 0.0), (0.17, 0.02), (0.205, 0.16), (0.18, 0.36), (0.125, 0.56), (0.105, 0.66), (0, 0.68)], lambda k, i: belly if i in (6, 7) and k < 5 else fur, n=9)
    ring = lambda y, z, w, h: [(x * w, y, z + q * h) for x, q in ((-0.6, -1), (0.6, -1), (1, 0), (0.55, 1), (-0.55, 1), (-1, 0))]
    s.loft([ring(0.12, 0.74, 0.075, 0.07), ring(0.04, 0.745, 0.115, 0.095), ring(-0.06, 0.735, 0.105, 0.085), ring(-0.17, 0.71, 0.055, 0.05)], lambda k, i: belly if k == 2 else fur)
    s.box(0, -0.18, 0.705, 0.05, 0.025, 0.03, BLACK)
    s.box(0, -0.172, 0.655, 0.035, 0.014, 0.035, WHITE)
    for x in (-1, 1):
        s.box(x * 0.088, -0.075, 0.755, 0.016, 0.034, 0.034, BLACK)
        s.ball(x * 0.108, 0.045, 0.80, 0.03, dark, n=5, m=3)
        s.rod((x * 0.13, -0.05, 0.52), (x * 0.075, -0.21, 0.40), 0.032, fur, n=5)
        s.box(x * 0.095, -0.13, 0, 0.085, 0.19, 0.05, dark)
    s.rod((0, 0.16, 0.05), (0, 0.44, 0.10), 0.05, dark, n=5)
    s.build("marmot")


def bale():
    s = Shape()
    with s.at(0, 0, 0.55, rx=90):
        s.cyl(0, 0, -0.55, 0.6, 1.1, "#dcb95f", n=12)
        for z in (-0.555, 0.555):
            s.cyl(0, 0, z - 0.004, 0.36, 0.008, "#c29b43", n=10)
    s.build("bale")


def limb(s, points, radii, colour, n=6):
    for i in range(len(points) - 1):
        p, q = points[i], points[i + 1]
        axis = [q[k] - p[k] for k in range(3)]
        s.rod(p, q, (radii[i] + radii[i + 1]) / 2, colour, n=n)
        s.ball(*q, radii[i + 1], colour, n=6, m=4)


def swimmer():
    """Front crawl, heading left; the water line is z = 0."""
    skin, suit = "#e0ac86", "#24272b"
    s = Shape()
    s.ball(-0.62, 0, 0.06, 0.15, YELLOW, n=8, m=6, sx=1.1)
    s.box(-0.75, 0, 0.02, 0.05, 0.24, 0.06, BLACK)
    s.loft([[(x, y * w, z + q * h) for y, q in ((-1, -0.6), (1, -0.6), (0.8, 0.6), (-0.8, 0.6))] for x, w, z, h in ((-0.46, 0.16, 0.0, 0.1), (-0.25, 0.27, 0.05, 0.14), (0.2, 0.2, 0.0, 0.13), (0.55, 0.17, -0.03, 0.11))], suit)
    limb(s, [(-0.3, -0.24, 0.1), (-0.42, -0.36, 0.52), (-0.95, -0.3, 0.42)], [0.075, 0.06, 0.05], skin)
    limb(s, [(-0.3, 0.24, 0.02), (-0.1, 0.34, -0.25)], [0.075, 0.06], skin)
    limb(s, [(0.55, -0.09, -0.02), (1.0, -0.1, 0.03), (1.42, -0.1, -0.06)], [0.085, 0.065, 0.05], skin)
    limb(s, [(0.55, 0.09, -0.05), (1.0, 0.1, -0.1), (1.42, 0.1, 0.05)], [0.085, 0.065, 0.05], skin)
    for x, y, r in ((-1.05, -0.3, 0.13), (-0.93, -0.16, 0.09), (1.45, 0.0, 0.16), (1.62, 0.12, 0.1), (1.6, -0.16, 0.12)):
        s.cyl(x, y, -0.02, r, r * 1.9, WHITE, n=5, r2=0)
    s.build("swimmer")


def cyclist():
    """Time-trial position, heading left."""
    skin, suit, frame = "#e0ac86", "#24272b", RED
    s = Shape()
    front, back, crank, seat, head = (-1.0, 0, 0.62), (0.98, 0, 0.62), (0.12, 0, 0.52), (0.42, 0, 1.62), (-0.72, 0, 1.42)
    for c in (front, back):
        n = 18
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            for y, r1, r2 in ((-0.035, 0.52, 0.62), (0.035, 0.52, 0.62)):
                s.face([(c[0] + r1 * math.cos(a), y, c[2] + r1 * math.sin(a)), (c[0] + r1 * math.cos(b), y, c[2] + r1 * math.sin(b)), (c[0] + r2 * math.cos(b), y, c[2] + r2 * math.sin(b)), (c[0] + r2 * math.cos(a), y, c[2] + r2 * math.sin(a))], BLACK)
            s.face([(c[0] + 0.62 * math.cos(a), -0.035, c[2] + 0.62 * math.sin(a)), (c[0] + 0.62 * math.cos(b), -0.035, c[2] + 0.62 * math.sin(b)), (c[0] + 0.62 * math.cos(b), 0.035, c[2] + 0.62 * math.sin(b)), (c[0] + 0.62 * math.cos(a), 0.035, c[2] + 0.62 * math.sin(a))], BLACK)
        for i in range(6):
            a = math.pi * i / 6
            s.rod((c[0] + 0.53 * math.cos(a), 0, c[2] + 0.53 * math.sin(a)), (c[0] - 0.53 * math.cos(a), 0, c[2] - 0.53 * math.sin(a)), 0.009, "#c9ced1", n=3)
    for p, q, r in ((crank, seat, 0.045), (crank, head, 0.055), (seat, head, 0.045), (crank, back, 0.03), (seat, back, 0.028), (head, front, 0.038)):
        s.rod(p, q, r, frame)
    s.box(0.45, 0, 1.68, 0.46, 0.15, 0.06, BLACK)
    s.rod((-0.74, -0.24, 1.55), (-0.74, 0.24, 1.55), 0.028, BLACK)
    s.rod((-0.74, 0, 1.55), (-1.28, 0, 1.68), 0.03, BLACK)
    s.loft([[(x + q * h * 0.55, y * w, z + q * h) for y, q in ((-0.7, -1), (0.7, -1), (1, 0), (0.6, 1), (-0.6, 1), (-1, 0))] for x, z, w, h in ((0.5, 1.88, 0.17, 0.15), (0.12, 2.16, 0.18, 0.16), (-0.35, 2.32, 0.22, 0.16), (-0.52, 2.32, 0.15, 0.11))], lambda k, i: suit if k == 0 else YELLOW)
    s.ball(-0.76, 0, 2.42, 0.145, skin, n=8, m=6)
    s.loft([[(x, y * w, z + q * h) for y, q in ((-1, -0.3), (1, -0.3), (0.7, 0.8), (-0.7, 0.8))] for x, w, z, h in ((-0.93, 0.1, 2.5, 0.08), (-0.76, 0.175, 2.5, 0.16), (-0.5, 0.13, 2.5, 0.12), (-0.24, 0.03, 2.5, 0.05))], WHITE)
    for y in (-1, 1):
        limb(s, [(-0.42, y * 0.2, 2.24), (-0.72, y * 0.18, 1.78), (-1.22, y * 0.07, 1.74)], [0.07, 0.055, 0.045], skin)
    limb(s, [(0.45, -0.12, 1.82), (-0.1, -0.14, 1.52), (0.12, -0.13, 0.86)], [0.115, 0.075, 0.05], skin)
    limb(s, [(0.45, 0.12, 1.82), (0.16, 0.14, 1.1), (0.24, 0.13, 0.3)], [0.115, 0.075, 0.05], skin)
    for x, y, z in ((0.05, -0.13, 0.8), (0.17, 0.13, 0.24)):
        s.box(x, y, z - 0.05, 0.32, 0.1, 0.1, WHITE)
    s.build("cyclist")


# ---- two files: the homepage, and the figures for the Lake Thun model ----------------
SPOTS = {(1, 2), (1, 3), (1, 4), (2, 3), (2, 4), (2, 5), (3, 6), (3, 5), (4, 2), (4, 3), (4, 6), (1, 7), (1, 6), (2, 7), (4, 7), (3, 7)}
runner(); castle(); minster(); hut(); van(); bench(); arch()
cow("cow", WHITE, "#9b5a35", SPOTS)
cow("cowGrey", "#a8937c", "#86705b", {(0, i) for i in range(8)} | {(1, 0), (1, 1)})
boat(); gondola(); pylon(); balloon(); marmot(); bale(); swimmer(); cyclist()

SETS = {
    "props": ["runner", "castle", "minster", "hut", "van", "bench", "arch", "cow", "cowGrey", "boat", "gondola", "pylon", "balloon", "marmot", "bale"],
    "thun": ["runner", "castle", "boat", "swimmer", "cyclist"],
}
if option("--blend"):
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(option("--blend")))
os.makedirs(OUT, exist_ok=True)
for file, names in SETS.items():
    chosen = set()
    for name in names:
        chosen |= {bpy.data.objects[name], *bpy.data.objects[name].children_recursive}
    for thing in bpy.data.objects:
        thing.select_set(thing in chosen)
    path = os.path.join(OUT, file + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_normals=False, export_texcoords=False, export_materials="NONE",
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_animations=False)
    print("wrote", path, len(names), "models,", round(os.path.getsize(path) / 1024), "KB")
