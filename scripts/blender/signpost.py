"""
The picture of the thesis project: a trail signpost with one word in the six
official languages of the United Nations.

    python scripts/blender/signpost.py <folder with en.png fr.png ...> out.png [samples]

The sign faces come from a browser, because Blender does not join Arabic letters.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector, noise

FACES, OUT = sys.argv[1], sys.argv[2]
SAMPLES = int(sys.argv[3]) if len(sys.argv) > 3 else 96
W, H = 1800, 1245

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


def srgb(value, a=1.0):
    value = value.lstrip("#")
    c = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c], a)


def material(name, colour, rough=0.7, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(colour)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


def mesh(name, verts, faces, mats, index=None, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in mats if isinstance(mats, list) else [mats]:
        me.materials.append(m)
    if index:
        for p, i in zip(me.polygons, index):
            p.material_index = i
    for p in me.polygons:
        p.use_smooth = smooth
    me.update()
    o = bpy.data.objects.new(name, me)
    col.objects.link(o)
    return o


def cylinder(x, y, z, r, h, mat, n=48, axis="z", smooth=True):
    ring = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    if axis == "z":
        v = [(x + a, y + b, z) for a, b in ring] + [(x + a, y + b, z + h) for a, b in ring]
    else:
        v = [(x + a, y, z + b) for a, b in ring] + [(x + a, y + h, z + b) for a, b in ring]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    o = mesh("cyl", v, f, mat, smooth=smooth)
    o.data.polygons[-1].use_smooth = o.data.polygons[-2].use_smooth = False
    return o


# ---- the signpost ----------------------------------------------------------------
steel = material("steel", "#8b9498", 0.38, 0.75)
screw = material("screw", "#6b7478", 0.35, 0.9)
edge = material("edge", "#c79a00", 0.55)
back = material("back", "#b9bfc0", 0.5, 0.4)

POLE = 0.085
cylinder(0, 0, -1.2, POLE, 7.05, steel)
cylinder(0, 0, 5.85, POLE + 0.014, 0.05, steel)


def face_material(key):
    m = bpy.data.materials.new("face-" + key)
    m.use_nodes = True
    n = m.node_tree
    b = n.nodes["Principled BSDF"]
    t = n.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(os.path.join(FACES, key + ".png"))
    t.interpolation = "Cubic"
    n.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.6
    b.inputs["Specular IOR Level"].default_value = 0.18
    return m


LONG, TALL, THICK, TIP = 2.75, 0.56, 0.035, 0.34
ARMS = [  # word, height, points left (-1) or right (1), turned by degrees
    ("en", 5.35, 1, -7),
    ("fr", 4.72, -1, 9),
    ("ru", 4.09, 1, 13),
    ("zh", 3.46, -1, -15),
    ("ar", 2.83, 1, -24),
    ("es", 2.20, -1, 20),
]
for key, z, side, turn in ARMS:
    x0, x1 = -0.32, LONG - 0.32
    outline = [(x0, -TALL / 2), (x1 - TIP, -TALL / 2), (x1, 0), (x1 - TIP, TALL / 2), (x0, TALL / 2)]
    if side < 0:
        outline = [(-x, y) for x, y in outline][::-1]
    n = len(outline)
    front, rear = -POLE - 0.03 - THICK, -POLE - 0.03
    verts = [(x, front, h) for x, h in outline] + [(x, rear, h) for x, h in outline]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    o = mesh("arm-" + key, verts, faces, [face_material(key), back, edge], [0, 1] + [2] * n)
    uv = o.data.uv_layers.new()
    lo = min(x for x, _ in outline)
    for loop in o.data.loops:
        v = o.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = ((v.x - lo) / LONG, (v.z + TALL / 2) / TALL)
    o.location = (0, 0, z)
    o.rotation_euler = (0, 0, math.radians(turn))
    bevel = o.modifiers.new("bevel", "BEVEL")
    bevel.width, bevel.segments = 0.008, 2
    for dx in (-0.13, 0.13):
        for dz in (-0.16, 0.16):
            s = cylinder(dx, front - 0.008, dz, 0.022, 0.012, screw, 16, "y")
            s.location, s.rotation_euler = o.location, o.rotation_euler
    clamp = cylinder(0, 0, z - 0.2, POLE + 0.012, 0.06, screw)
    clamp2 = cylinder(0, 0, z + 0.14, POLE + 0.012, 0.06, screw)

# ---- the land ---------------------------------------------------------------------
random.seed(4)


def ground(x, y):
    p = Vector((x * 0.075, y * 0.075, 3.1))
    near = 1 - math.exp(-(x * x + y * y) / 30)
    return -0.95 + near * (noise.noise(p) * 1.7 + noise.noise(p * 2.3) * 0.5) + max(0, y - 6) * 0.075 - max(0, -y) * 0.02


N, S0, S1 = 260, 70, 90
verts, faces = [], []
for j in range(N + 1):
    for i in range(N + 1):
        x, y = (i / N - 0.5) * S0 * 1.5, -14 + (j / N) ** 1.6 * S1
        verts.append((x, y, ground(x, y)))
for j in range(N):
    for i in range(N):
        a = j * (N + 1) + i
        faces.append((a, a + 1, a + N + 2, a + N + 1))
land = bpy.data.materials.new("land")
land.use_nodes = True
nt = land.node_tree
bsdf = nt.nodes["Principled BSDF"]
bsdf.inputs["Roughness"].default_value = 0.95
geo = nt.nodes.new("ShaderNodeNewGeometry")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(geo.outputs["Position"], sep.inputs[0])


def maths(op, a, b=None, c=None):
    m = nt.nodes.new("ShaderNodeMath")
    m.operation = op
    for k, v in enumerate((a, b, c)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            m.inputs[k].default_value = v
        else:
            nt.links.new(v, m.inputs[k])
    return m.outputs[0]


def contour(step, width):
    f = maths("FRACT", maths("MULTIPLY", sep.outputs["Z"], 1 / step))
    d = maths("ABSOLUTE", maths("SUBTRACT", f, 0.5))
    return maths("GREATER_THAN", d, 0.5 - width)


patch = nt.nodes.new("ShaderNodeTexNoise")
patch.inputs["Scale"].default_value = 0.16
patch.inputs["Detail"].default_value = 2
nt.links.new(geo.outputs["Position"], patch.inputs["Vector"])
mix1 = nt.nodes.new("ShaderNodeMix")
mix1.data_type = "RGBA"
ramp = maths("GREATER_THAN", patch.outputs["Fac"] if "Fac" in patch.outputs else patch.outputs[0], 0.56)
nt.links.new(ramp, mix1.inputs[0])
mix1.inputs[6].default_value, mix1.inputs[7].default_value = srgb("#d9e3a8"), srgb("#a9c984")
mix2 = nt.nodes.new("ShaderNodeMix")
mix2.data_type = "RGBA"
nt.links.new(maths("MULTIPLY", maths("MAXIMUM", maths("MULTIPLY", contour(0.22, 0.045), 0.55), contour(1.1, 0.022)), 0.75), mix2.inputs[0])
nt.links.new(mix1.outputs[2], mix2.inputs[6])
mix2.inputs[7].default_value = srgb("#9c6a3c")
nt.links.new(mix2.outputs[2], bsdf.inputs["Base Color"])
mesh("land", verts, faces, land, smooth=True)

# ---- trees and mountains ----------------------------------------------------------------
green = [material(f"tree{i}", c, 0.9) for i, c in enumerate(("#3f7a50", "#4b8a57", "#356a49"))]
spots = 0
while spots < 210:
    y = random.uniform(5, 60)
    x = random.uniform(-1, 1) * (8 + y * 0.75)
    if noise.noise(Vector((x * 0.09, y * 0.09, 9))) < -0.02 or (abs(x) < 3.4 and y < 13):
        continue
    s = random.uniform(0.8, 1.5)
    n = 6
    t = random.random()
    z = ground(x, y) - 0.05
    v = [(x + 0.55 * s * math.cos(2 * math.pi * (i + t) / n), y + 0.55 * s * math.sin(2 * math.pi * (i + t) / n), z) for i in range(n)] + [(x, y, z + 2.1 * s)]
    mesh("tree", v, [(i, (i + 1) % n, n) for i in range(n)] + [tuple(range(n))[::-1]], random.choice(green))
    spots += 1


def ridge(y, base, height, colour, seed, wide=170, rough=1.0):
    n = 150
    top = []
    for i in range(n + 1):
        x = (i / n - 0.5) * wide
        h = 0.5 + 0.5 * noise.noise(Vector((x * 0.028, seed, 0)))
        h += 0.32 * (1 - abs(noise.noise(Vector((x * 0.075, seed + 4, 0)))) * 2) + 0.1 * rough * noise.noise(Vector((x * 0.3, seed + 9, 0)))
        top.append((x, h * height))
    v, f = [], []
    rows = 14
    for r in range(rows + 1):
        k = r / rows
        for i, (x, h) in enumerate(top):
            jag = noise.noise(Vector((x * 0.16, r * 0.42, seed))) * 5.5 * k * (1.2 - k)
            v.append((x + jag, y - k * height * 0.9 + noise.noise(Vector((x * 0.22, r * 0.5, seed + 2))) * 3.2 * k, base + h * (1 - k) ** 1.15))
    for r in range(rows):
        for i in range(n):
            a = r * (n + 1) + i
            f.append((a, a + n + 1, a + n + 2, a + 1))
    mesh("ridge", v, f, material("rock" + str(seed), colour, 1.0))


ridge(118, 2, 30, "#c3d3df", 1.7, 300)
ridge(86, 2, 17, "#b7cbc8", 5.2, 230)

# ---- light, sky, camera --------------------------------------------------------------------
sun = bpy.data.lights.new("sun", "SUN")
sun.energy, sun.angle, sun.color = 3.1, math.radians(2.2), srgb("#fff0cf")[:3]
so = bpy.data.objects.new("sun", sun)
so.rotation_euler = (math.radians(52), 0, math.radians(-42))
col.objects.link(so)

world = bpy.data.worlds.new("sky")
scene.world = world
world.use_nodes = True
wn = world.node_tree
bg = wn.nodes["Background"]
tc = wn.nodes.new("ShaderNodeTexCoord")
sx = wn.nodes.new("ShaderNodeSeparateXYZ")
cr = wn.nodes.new("ShaderNodeValToRGB")
wn.links.new(tc.outputs["Generated"], sx.inputs[0])
wn.links.new(sx.outputs["Z"], cr.inputs[0])
cr.color_ramp.elements[0].position, cr.color_ramp.elements[0].color = 0.0, srgb("#e6eef1")
cr.color_ramp.elements[1].position, cr.color_ramp.elements[1].color = 0.42, srgb("#8fbdd6")
wn.links.new(cr.outputs["Color"], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 0.9

cam = bpy.data.cameras.new("cam")
cam.lens = 38
cam.dof.use_dof = True
cam.dof.aperture_fstop = 1.0
co = bpy.data.objects.new("cam", cam)
co.location = (-1.15, -8.6, 2.6)
target = Vector((0.06, 0, 3.5))
co.rotation_euler = (target - co.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.focus_distance = (target - co.location).length
col.objects.link(co)
scene.camera = co

scene.render.engine = "CYCLES"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 5
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.resolution_percentage = int(sys.argv[4]) if len(sys.argv) > 4 else 100
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = os.path.abspath(OUT)
bpy.ops.render.render(write_still=True)
