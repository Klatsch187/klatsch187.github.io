"""
Small modelling kit for Blender: builds flat, low-poly shapes from code and
paints every face with a vertex colour. Used by props.py.

Blender's axes: x to the right, y away from the viewer, z up. Models face the
viewer (-y). The glTF exporter turns that into three.js axes by itself.
"""
import math
import bpy
from mathutils import Matrix, Vector


def rgb(value):
    """'#rrggbb' to the sRGB triple Blender's byte colours expect."""
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))


class Shape:
    def __init__(self):
        self.faces = []  # (points, colour, alpha); alpha says how the browser lights it
        self.stack = [Matrix.Identity(4)]

    # ---- placing -----------------------------------------------------------
    def at(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
        """`with shape.at(...):` moves and turns everything built inside."""
        m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rz), 4, "Z") \
            @ Matrix.Rotation(math.radians(ry), 4, "Y") @ Matrix.Rotation(math.radians(rx), 4, "X") @ Matrix.Scale(s, 4)
        shape = self

        class Frame:
            def __enter__(self):
                shape.stack.append(shape.stack[-1] @ m)

            def __exit__(self, *_):
                shape.stack.pop()

        return Frame()

    def face(self, points, colour, glow=False, plain=False):
        """`glow` lights up in the dark theme, `plain` keeps its colour without shading."""
        m = self.stack[-1]
        self.faces.append(([m @ Vector(p) for p in points], rgb(colour), 0.0 if glow else 0.5 if plain else 1.0))

    # ---- shapes ------------------------------------------------------------
    def box(self, x, y, z, w, d, h, colour, top=1.0, topd=None, shift=(0, 0), plain=False):
        """Box standing on z, centred on x/y. `top` narrows the upper end."""
        td = top if topd is None else topd
        a = [(x + sx * w / 2, y + sy * d / 2, z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        b = [(x + shift[0] + sx * w / 2 * top, y + shift[1] + sy * d / 2 * td, z + h) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for i in range(4):
            j = (i + 1) % 4
            self.face([a[i], a[j], b[j], b[i]], colour, plain=plain)
        self.face(b, colour, plain=plain)
        self.face(a[::-1], colour, plain=plain)

    def cyl(self, x, y, z, r, h, colour, n=8, r2=None, cap=True, turn=0.5, glow=False):
        """Upright cylinder, or a cone if r2 is 0."""
        r2 = r if r2 is None else r2
        ring = lambda rad, zz: [(x + rad * math.cos(2 * math.pi * (i + turn) / n), y + rad * math.sin(2 * math.pi * (i + turn) / n), zz) for i in range(n)]
        a, b = ring(r, z), ring(r2, z + h)
        for i in range(n):
            j = (i + 1) % n
            self.face([a[i], a[j], b[j], b[i]] if r2 > 1e-6 else [a[i], a[j], (x, y, z + h)], colour, glow)
        if cap:
            if r2 > 1e-6:
                self.face(b, colour, glow)
            self.face(a[::-1], colour, glow)

    def lathe(self, x, y, profile, colours, n=10):
        """Turns a list of (radius, z). `colours(ring, side)` paints each patch."""
        ring = lambda r, z: [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
        rings = [ring(max(r, 1e-4), z) for r, z in profile]
        for k in range(len(rings) - 1):
            for i in range(n):
                j = (i + 1) % n
                quad = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]]
                if profile[k][0] < 1e-3: quad = quad[1:]
                elif profile[k + 1][0] < 1e-3: quad = quad[:3]
                self.face(quad, colours(k, i) if callable(colours) else colours)

    def loft(self, rings, colour, caps=True):
        """Joins rings with the same number of points. `colour(ring, side)` paints each patch."""
        n = len(rings[0])
        paint = colour if callable(colour) else (lambda k, i: colour)
        for k in range(len(rings) - 1):
            for i in range(n):
                j = (i + 1) % n
                self.face([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]], paint(k, i))
        if caps:
            self.face(rings[0][::-1], paint(0, 0))
            self.face(rings[-1], paint(len(rings) - 2, 0))

    def ball(self, x, y, z, r, colour, n=8, m=5, sx=1, sy=1, sz=1):
        with self.at(x, y, z):
            pts = [[(r * sx * math.sin(math.pi * k / m) * math.cos(2 * math.pi * i / n), r * sy * math.sin(math.pi * k / m) * math.sin(2 * math.pi * i / n), -r * sz * math.cos(math.pi * k / m)) for i in range(n)] for k in range(m + 1)]
            for k in range(m):
                for i in range(n):
                    j = (i + 1) % n
                    q = [pts[k][i], pts[k][j], pts[k + 1][j], pts[k + 1][i]]
                    if k == 0: q = [pts[0][0], pts[1][j], pts[1][i]]
                    if k == m - 1: q = [pts[k][i], pts[k][j], pts[m][0]]
                    self.face(q, colour(k, i) if callable(colour) else colour)

    def gable(self, x, y, z, w, d, h, colour, wall=None, over=0.25, thick=0.12):
        """Pitched roof with the ridge along x. `wall` fills the two triangles."""
        W, D = w / 2 + over, d / 2 + over * 0.8
        drop = h * over * 0.8 / (d / 2)
        for s in (-1, 1):
            a = [(x - W, y + s * D, z - drop), (x + W, y + s * D, z - drop), (x + W, y, z + h), (x - W, y, z + h)]
            b = [(p[0], p[1], p[2] + thick) for p in a]
            self.face(b, colour)
            self.face(a[::-1], colour)
            self.face([a[0], a[1], b[1], b[0]], colour)
            for e in ((0, 3), (1, 2)):
                self.face([a[e[0]], a[e[1]], b[e[1]], b[e[0]]], colour)
        if wall:
            for s in (-1, 1):
                self.face([(x + s * w / 2, y - d / 2, z), (x + s * w / 2, y + d / 2, z), (x + s * w / 2, y, z + h)], wall)

    def hip(self, x, y, z, w, d, h, ridge, colour, over=0.18):
        """Hipped roof: four slopes up to a short ridge along x."""
        W, D = w / 2 + over, d / 2 + over
        a, b, c, e = (x - W, y - D, z), (x + W, y - D, z), (x + W, y + D, z), (x - W, y + D, z)
        r, s = (x - ridge / 2, y, z + h), (x + ridge / 2, y, z + h)
        for f in ([a, b, s, r], [b, c, s], [c, e, r, s], [e, a, r], [e, c, b, a]):
            self.face(f, colour)

    def pane(self, x, z, w, h, colour, y=0.0, glow=False):
        """Flat rectangle on a wall that faces the viewer."""
        self.face([(x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, y, z + h), (x - w / 2, y, z + h)], colour, glow)

    def rod(self, p, q, r, colour, n=5):
        """Thin round bar from p to q."""
        p, q = Vector(p), Vector(q)
        axis = q - p
        m = Matrix.Translation(p) @ axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
        self.stack.append(self.stack[-1] @ m)
        self.cyl(0, 0, 0, r, axis.length, colour, n=n)
        self.stack.pop()

    def text(self, words, font, size, depth, colour, x=0, y=0, z=0):
        """Raised letters facing the viewer, centred on x/z."""
        curve = bpy.data.curves.new("text", "FONT")
        curve.body, curve.size, curve.extrude = words, size, depth
        curve.align_x, curve.align_y = "CENTER", "CENTER"
        curve.resolution_u = 2
        curve.font = bpy.data.fonts.load(font, check_existing=True)
        holder = bpy.data.objects.new("text", curve)
        bpy.context.scene.collection.objects.link(holder)
        bpy.context.view_layer.update()
        mesh = holder.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        for polygon in mesh.polygons:
            pts = [mesh.vertices[v].co for v in polygon.vertices]
            self.face([(x + p.x, y - p.z, z + p.y) for p in pts], colour, plain=True)
        bpy.data.objects.remove(holder, do_unlink=True)

    # ---- to Blender --------------------------------------------------------
    def build(self, name, parent=None, location=(0, 0, 0)):
        """Shares points between faces of one colour, so the file stays small."""
        index, points, colours, faces = {}, [], [], []
        for pts, colour, alpha in self.faces:
            paint = (*colour, alpha)
            face = []
            for p in pts:
                key = (round(p.x, 4), round(p.y, 4), round(p.z, 4), paint)
                if key not in index:
                    index[key] = len(points)
                    points.append((p.x, p.y, p.z))
                    colours.append(paint)
                if index[key] not in face:
                    face.append(index[key])
            if len(face) > 2:
                faces.append(face)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(points, [], faces)
        layer = mesh.color_attributes.new("Color", "BYTE_COLOR", "POINT")
        for i, c in enumerate(colours):
            layer.data[i].color_srgb = c
        mesh.color_attributes.active_color = layer
        mesh.validate()
        thing = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(thing)
        thing.location = location
        if parent:
            thing.parent = parent
        return thing


def empty(name, parent=None, location=(0, 0, 0)):
    thing = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(thing)
    thing.location = location
    if parent:
        thing.parent = parent
    return thing
