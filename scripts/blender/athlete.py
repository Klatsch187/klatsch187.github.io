"""The athlete on the character sheet (public/models/athlete.bin).

The body is mixed from the CC0 shapes of MakeHuman, as they come with MPFB.
Everything else is modelled here: suit, shoes, cap, glasses, watch, the bike and
the barbell. The file holds the points, the bones that move them, how far each
point grows with its level, and the baked shade. src/lib/figure-data.js reads it.

    git clone https://github.com/makehumancommunity/mpfb2
    pip install bpy numpy scipy
    python scripts/blender/athlete.py path/to/mpfb2

`--body 0` is a woman's body, `--body 1` a man's, 0.5 (used here) is in between.
x points to the athlete's left, y up, z forward. Lengths are in metres. A point is
a row of numbers: x y z, one weight per bone, then a growth vector per level.
"""

import argparse, gzip, json, math, os, sys, zlib
import numpy as np
from scipy import sparse
import bpy  # brings mathutils along
import mathutils
from mathutils.bvhtree import BVHTree

ap = argparse.ArgumentParser()
ap.add_argument('mpfb', help='checkout of makehumancommunity/mpfb2')
ap.add_argument('--body', type=float, default=0.5)
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '../../public/models/athlete.bin'))
args = ap.parse_args()
DATA = f'{args.mpfb}/src/mpfb/data'
RIG = f'{DATA}/rigs/standard/'
rad = math.radians

SOLE = 0.032  # the ground is this far below the bare feet
SKIN, SUIT, DARK, WHITE, SIGN, HAIR, RED, STEEL = range(8)  # what a face is made of
NONE, SWIM, BIKE, RUN, POWER = range(5)  # which level colours it


# ---- the body of MakeHuman ----------------------------------------------------------
def load_obj(path):
    verts, faces, groups, g = [], [], [], None
    for line in open(path):
        if line.startswith("v "):
            verts.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("g "):
            g = line.split()[1]
        elif line.startswith("f "):
            faces.append([int(p.split("/")[0]) - 1 for p in line.split()[1:]])
            groups.append(g)
    return np.array(verts), faces, groups


_cache = {}


def target(name, n):
    if name not in _cache:
        d = np.zeros((n, 3))
        p = f"{DATA}/targets/{name}.target.gz"
        if os.path.exists(p):
            for line in gzip.open(p, "rt"):
                if line.startswith("#") or not line.strip():
                    continue
                i, x, y, z = line.split()
                d[int(i)] = (float(x), float(y), float(z))
        else:
            print("missing", name, file=sys.stderr)
        _cache[name] = d
    return _cache[name]


def macro(n, gender=0.5, muscle=0.5, weight=0.5, ideal=0.0, tall=0.0):
    """How far every point moves for a young adult of this build; every slider from 0 to 1."""
    out = np.zeros((n, 3))
    g = {"male": gender, "female": 1 - gender}
    m = {"minmuscle": max(0, 1 - 2 * muscle), "averagemuscle": 1 - abs(2 * muscle - 1), "maxmuscle": max(0, 2 * muscle - 1)}
    w = {"minweight": max(0, 1 - 2 * weight), "averageweight": 1 - abs(2 * weight - 1), "maxweight": max(0, 2 * weight - 1)}
    for gn, gv in g.items():
        if not gv:
            continue
        for race in ("african", "asian", "caucasian"):
            out += gv / 3 * target(f"macrodetails/{race}-{gn}-young", n)
        for mn, mv in m.items():
            for wn, wv in w.items():
                if mv * wv == 0:
                    continue
                out += gv * mv * wv * target(f"macrodetails/universal-{gn}-young-{mn}-{wn}", n)
                if ideal:
                    out += gv * mv * wv * ideal * target(f"macrodetails/proportions/{gn}-young-{mn}-{wn}-idealproportions", n)
                if tall:
                    out += gv * mv * wv * tall * target(f"macrodetails/height/{gn}-young-{mn}-{wn}-maxheight", n)
    return out


# ---- a small mesh kit ---------------------------------------------------------------
class Mesh:
    """Points with everything that hangs on them: rows of `a` are x y z, then bone weights, then four growth vectors."""

    def __init__(self, a, faces):
        self.a, self.f = a, faces  # faces: (n, 3)

    @property
    def p(self):
        return self.a[:, :3]

    @p.setter
    def p(self, v):
        self.a[:, :3] = v


def triangles(faces):
    out = []
    for f in faces:
        out.append((f[0], f[1], f[2]))
        if len(f) == 4:
            out.append((f[0], f[2], f[3]))
    return np.array(out)


def compact(a, faces):
    """Drops points no face uses. Works for quads (list) and triangles (array)."""
    used = np.unique(np.concatenate([np.asarray(f) for f in faces])) if not isinstance(faces, np.ndarray) else np.unique(faces)
    new = -np.ones(len(a), int)
    new[used] = np.arange(len(used))
    return a[used], (new[faces] if isinstance(faces, np.ndarray) else [tuple(new[list(f)]) for f in faces])


def smooth(a, quads):
    """One round of Catmull-Clark on quads, for every column of `a` alike."""
    n, q = len(a), np.array(quads)
    m = len(q)
    face = sparse.csr_matrix((np.full(m * 4, 0.25), (np.repeat(np.arange(m), 4), q.ravel())), (m, n))
    edges, of = {}, []
    for i, f in enumerate(q):
        for k in range(4):
            e = tuple(sorted((f[k], f[(k + 1) % 4])))
            edges.setdefault(e, len(edges))
            of.append((edges[e], i))
    E = np.array(list(edges))
    of = np.array(of)
    ne = len(E)
    mid = sparse.csr_matrix((np.full(ne * 2, 0.5), (np.repeat(np.arange(ne), 2), E.ravel())), (ne, n))
    touch = sparse.csr_matrix((np.ones(len(of)), (of[:, 0], of[:, 1])), (ne, m))
    two = np.asarray(touch.sum(1)).ravel() == 2
    inner = sparse.diags(two * 0.5) @ mid + sparse.diags(two * 0.25) @ touch @ face
    edge = inner + sparse.diags(~two * 1.0) @ mid
    # Points: inner ones move by the usual rule, those on an open edge follow only that edge.
    valence = np.bincount(E.ravel(), minlength=n).astype(float)
    ve = sparse.csr_matrix((np.ones(ne * 2), (E.ravel(), np.repeat(np.arange(ne), 2))), (n, ne))
    vf = sparse.csr_matrix((np.ones(m * 4), (q.ravel(), np.repeat(np.arange(m), 4))), (n, m))
    rim = np.asarray(ve @ (~two * 1.0)).ravel() > 0
    k = np.maximum(valence, 1)
    eye = sparse.identity(n)
    normal = (
        sparse.diags((k - 3) / k) @ eye
        + sparse.diags(2 / k**2) @ ve @ mid
        + sparse.diags(1 / k / np.maximum(1, np.asarray(vf.sum(1)).ravel())) @ vf @ face
    )
    border = sparse.diags(np.full(n, 0.5)) @ eye + sparse.diags(np.full(n, 0.25)) @ ve @ sparse.diags(~two * 1.0) @ mid
    point = sparse.diags(~rim * 1.0) @ normal + sparse.diags(rim * 1.0) @ border
    S = sparse.vstack([point, edge, face]).tocsr()
    out = []
    for i, f in enumerate(q):
        for j in range(4):
            e1 = edges[tuple(sorted((f[j], f[(j + 1) % 4])))]
            e0 = edges[tuple(sorted((f[j - 1], f[j])))]
            out.append((f[j], n + e1, n + ne + i, n + e0))
    return S @ a, out


def clip(mesh, field):
    """The part of a mesh where `field` (one number per point) is positive, cut exactly along the zero line. Returns it and the cut edges."""
    a, f = mesh.a, mesh.f
    s = np.where(np.abs(field) < 1e-9, 1e-9, field)
    pos = s > 0
    k = pos[f].sum(1)
    faces = [tuple(t) for t in f[k == 3]]
    extra, memo, cut = [], {}, []

    def mid(i, j):
        key = (min(i, j), max(i, j))
        if key not in memo:
            t = s[i] / (s[i] - s[j])
            memo[key] = len(a) + len(extra)
            extra.append(a[i] * (1 - t) + a[j] * t)
        return memo[key]

    for t in f[(k == 1) | (k == 2)]:
        t = list(t)
        while not (pos[t[0]] and not pos[t[2]]):
            t = t[1:] + t[:1]
        i, j, l = t
        if pos[j]:
            x, y = mid(j, l), mid(i, l)
            faces += [(i, j, x), (i, x, y)]
            cut.append((x, y))
        else:
            x, y = mid(i, j), mid(i, l)
            faces.append((i, x, y))
            cut.append((x, y))
    b = np.vstack([a, extra]) if extra else a
    used = np.unique(np.array(faces))
    new = -np.ones(len(b), int)
    new[used] = np.arange(len(used))
    return Mesh(b[used], new[np.array(faces)]), (new[np.array(cut)] if cut else np.zeros((0, 2), int))


def normals(p, f):
    n = np.zeros_like(p)
    c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], c)
    return n / np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]


def rot(axis, deg):
    c, s = math.cos(rad(deg)), math.sin(rad(deg))
    x, y, z = axis
    return np.array(
        [
            [c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
            [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
            [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)],
        ]
    )


X, Y, Z = np.eye(3)


def swing(a, b):
    """The shortest turn that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    axis = np.cross(a, b)
    s = np.linalg.norm(axis)
    return np.eye(3) if s < 1e-9 else rot(axis / s, math.degrees(math.atan2(s, a @ b)))


# ---- the athlete, once without and once with all the muscles -------------------------
V, F, G = load_obj(DATA + '/3dobjs/base.obj')
N = len(V)
SKIN_POINTS = 13380  # the points after these belong to clothes and helpers
low = V + macro(N, args.body, 0.42, 0.40, 0.7)
high = V + macro(N, args.body, 1.0, 0.42, 0.7)
scale = 1.80 / (low[:SKIN_POINTS, 1].max() - low[:SKIN_POINTS, 1].min())
low, high = low * scale, high * scale
low[:, 1] -= low[:SKIN_POINTS, 1].min()
high[:, 1] -= high[:SKIN_POINTS, 1].min()

rig = json.load(open(RIG + 'rig.game_engine.json'))
rig = rig.get('bones', rig)
cubes = json.load(open(DATA + '/mesh_metadata/basemesh_vertex_groups.json'))


def cube(name):
    """The middle of one of the small helper cubes that mark the joints."""
    return low[np.concatenate([np.arange(a, b + 1) for a, b in cubes[name]])].mean(0)


names = []


def order(p):
    for k, b in rig.items():
        if b['parent'] == p:
            names.append(k)
            order(k)


order(None if any(b['parent'] is None for b in rig.values()) else '')
parent = {k: rig[k]['parent'] or None for k in names}
raw = json.load(open(RIG + 'weights.game_engine.json'))['weights']
W = np.zeros((N, len(names)))
for j, k in enumerate(names):
    for i, w in raw.get(k, []):
        W[i, j] = w
W /= np.maximum(1e-9, W.sum(1))[:, None]
H = {k: cube(rig[k]['head']['cube_name']) for k in names}
BALL = {s: cube(rig['ball_' + s]['tail']['cube_name']) for s in 'lr'}


# ---- from the arms-out pose of MakeHuman to standing upright --------------------------
def direction(k, child):
    return H[child] - H[k]


def unit(v):
    v = np.array(v, float)
    return v / np.linalg.norm(v)


def neutral():
    """World rotation of every bone that takes the A-pose to arms down, legs straight."""
    g = {k: np.eye(3) for k in names}

    def set_(k, r):
        g[k] = r
        for c in names:
            if parent[c] == k:
                set_(c, r)

    for s, x in (('l', 1), ('r', -1)):
        c = rot(Z, -5 * x)
        set_('clavicle_' + s, c)
        up = swing(c @ direction('upperarm_' + s, 'lowerarm_' + s), unit((0.135 * x, -1, -0.05))) @ c
        set_('upperarm_' + s, up)
        # a small turn of the upper arm brings the inside of the elbow forward
        up = rot(unit((0.135 * x, -1, -0.05)), -12 * x) @ up
        set_('upperarm_' + s, up)
        fd = unit((0.10 * x, -1, 0.16))
        fo = swing(up @ direction('lowerarm_' + s, 'hand_' + s), fd) @ up
        fo = rot(fd, 14 * x) @ fo
        set_('lowerarm_' + s, fo)
        hd = unit((0.045 * x, -1, 0.13))
        ha = swing(fo @ direction('hand_' + s, 'middle_01_' + s), hd) @ fo
        ha = rot(hd, 5 * x) @ ha
        set_('hand_' + s, ha)
        # fingers: curl around the axis across the palm
        across = unit(ha @ (H['pinky_01_' + s] - H['index_01_' + s]))
        for f, (a, b, e) in {'index': (8, 16, 12), 'middle': (12, 20, 14), 'ring': (16, 24, 16), 'pinky': (20, 26, 18)}.items():
            r = ha
            straight = unit(ha @ (H['middle_01_' + s] - H['hand_' + s]))
            r = (
                swing(
                    r @ direction(f'{f}_01_{s}', f'{f}_02_{s}'),
                    unit(straight + 0.10 * (across * ({'index': -1, 'middle': -0.3, 'ring': 0.3, 'pinky': 1}[f]))),
                )
                @ r
            )
            for n, d in ((1, a), (2, b), (3, e)):
                r = rot(across, d * x) @ r
                set_(f'{f}_0{n}_{s}', r)
        r = ha
        r = rot(hd, -18 * x) @ r
        set_('thumb_01_' + s, r)
        ld = unit((0.012 * x, -1, 0.0))
        le = swing(direction('thigh_' + s, 'calf_' + s), ld)
        set_('thigh_' + s, le)
        sd = unit((0.0 * x, -1, -0.035))
        sh = swing(le @ direction('calf_' + s, 'foot_' + s), sd) @ le
        set_('calf_' + s, sh)
        toe = BALL[s] - H['foot_' + s]
        yaw = math.degrees(math.atan2(toe[0], toe[2]))
        set_('foot_' + s, rot(Y, 9 * x - yaw))
    return g


def pose(g):
    """Where every joint ends up."""
    p = {}
    for k in names:
        p[k] = H[k] if parent[k] is None else p[parent[k]] + g[parent[k]] @ (H[k] - H[parent[k]])
    return p


def bend(v, g, p):
    """Points carried along by the bones."""
    out = np.zeros_like(v)
    for j, k in enumerate(names):
        w = W[:, j]
        if w.any():
            out += w[:, None] * ((v - H[k]) @ g[k].T + p[k])
    return out


def turn_only(d, g):
    """The same for directions."""
    out = np.zeros_like(d)
    for j, k in enumerate(names):
        w = W[:, j]
        if w.any():
            out += w[:, None] * (d @ g[k].T)
    return out


# ---- the figure ----------------------------------------------------------------------
class Figure:
    def __init__(self):
        self.rows, self.faces, self.n = [], [], 0

    def add(self, a, n, f, part, stuff):
        """a: position, weights, growth; n: normals; part and stuff: one number or one per point."""
        k = len(a)
        one = lambda q: np.full((k, 1), q, float) if np.ndim(q) == 0 else np.asarray(q, float)[:, None]
        self.rows.append(np.hstack([a, n, one(part), one(stuff)]))
        self.faces.append(np.asarray(f) + self.n)
        self.n += k


def sheet(grid, closed=False):
    """Triangles between the rows of a grid of points; `closed` joins the last column to the first."""
    r, c = len(grid), len(grid[0])
    f = []
    for i in range(r - 1):
        for j in range(c if closed else c - 1):
            a, b, d, e = i * c + j, i * c + (j + 1) % c, (i + 1) * c + j, (i + 1) * c + (j + 1) % c
            f += [(a, b, e), (a, e, d)]
    return np.array([p for row in grid for p in row], float), np.array(f)


def build():
    fig = Figure()
    g = neutral()
    p = pose(g)
    lift = -bend(low, g, p)[:SKIN_POINTS, 1].min() + SOLE
    BONES = [('hips', ['Root', 'pelvis']), ('spine', ['spine_01', 'spine_02']), ('chest', ['spine_03']), ('neck', ['neck_01']), ('head', ['head'])]
    PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
    for s, S in (('l', 'L'), ('r', 'R')):
        fingers = [k for k in names if k.endswith('_' + s) and k.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb')]
        for n, src, par in (
            ('cla', ['clavicle_' + s], 'chest'),
            ('arm', ['upperarm_' + s], 'cla' + S),
            ('fore', ['lowerarm_' + s], 'arm' + S),
            ('hand', ['hand_' + s] + fingers, 'fore' + S),
            ('leg', ['thigh_' + s], 'hips'),
            ('shin', ['calf_' + s], 'leg' + S),
            ('foot', ['foot_' + s, 'ball_' + s], 'shin' + S),
        ):
            BONES.append((n + S, src))
            PARENT[n + S] = par
    for n in ('bike', 'crank', 'wheelF', 'wheelB', 'bell'):
        BONES.append((n, []))
        PARENT[n] = None
    bn = [b for b, _ in BONES]
    ix = {k: i for i, k in enumerate(bn)}
    B = len(bn)
    w = np.stack([W[:, [names.index(s) for s in src]].sum(1) for _, src in BONES], 1)
    first = {'hips': 'pelvis', 'spine': 'spine_01'}
    at = {b: p[first.get(b, src[0])] + np.array([0, lift, 0]) for b, src in BONES if src}
    at.update(bike=np.zeros(3), crank=np.array([0, 0.27, 0]), wheelF=np.array([0, 0.335, 0.60]), wheelB=np.array([0, 0.335, -0.42]), bell=np.zeros(3))
    v = bend(low, g, p) + np.array([0, lift, 0])
    d = high - low
    has = lambda *ks: w[:, [ix[k] for k in ks]].sum(1)[:, None]
    masks = [
        has('armL', 'armR', 'foreL', 'foreR', 'handL', 'handR'),
        has('legL', 'legR', 'hips'),
        has('shinL', 'shinR'),
        has('spine', 'chest', 'claL', 'claR') + has('neck') * 0.7,
    ]
    grow = [turn_only(m * d, g) for m in masks]
    a = np.concatenate([v, w] + grow, 1)
    C = a.shape[1]
    pick = lambda *n: [f for f, k in zip(F, G) if k in n]
    col = lambda a, *ks: a[:, [3 + ix[k] for k in ks]].sum(1)

    def along(q, bone, child):
        o, u = at[bone], at[child] - at[bone]
        return ((q[:, :3] - o) @ u) / (u @ u)

    # the middle between the eyes
    ey = (v[14598:14670].mean(0) + v[14670:14742].mean(0)) / 2
    ey[0] = 0
    body = v[:SKIN_POINTS]

    BELT = at['legL'][1] + 0.055

    # ---- which level a point belongs to: by the bone that moves it most, cut exactly half way
    def split(m, n, stuff):
        full = Mesh(np.hstack([m.a, n]), m.f)
        arm = lambda q: col(q, 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR') - 0.5
        leg = lambda q: BELT - q[:, 1]
        shin = lambda q: at['shinL'][1] - q[:, 1]
        head = lambda q: q[:, 1] - collar_y(q)

        def give(part, *tests):
            q = full
            for t in tests:
                if not len(q.f):
                    return
                q = cut(q, t(q.a))
            if len(q.f):
                fig.add(q.a[:, :-3], q.a[:, -3:], q.f, part, stuff)

        no = lambda t: (lambda q: -t(q))
        give(SWIM, arm)
        give(RUN, no(arm), shin)
        give(BIKE, no(arm), no(shin), leg)
        give(NONE, no(arm), no(leg), head)
        give(POWER, no(arm), no(leg), no(head))

    collar_y = lambda q: np.full(len(q), at['neck'][1] + 0.012) - 0.30 * (q[:, 2] - at['neck'][2])

    def cut(m, field):
        if (field > 0).all():
            return m
        if (field <= 0).all():
            return Mesh(m.a[:0], m.f[:0])
        return clip(m, field)[0]

    # ---- suit: the smooth shell that comes with the body, one step finer
    ta, tq = compact(a, pick('helper-tights'))
    ta, tq = smooth(ta, tq)
    suit = Mesh(ta, triangles(tq))
    n = normals(suit.p, suit.f)
    suit.p = suit.p + n * 0.0035
    c = at['neck'] + np.array([0, 0.012, 0.004])

    def opening(q):
        round_ = (
            np.sqrt((q[:, 0] / 0.096) ** 2 + ((q[:, 2] - c[2]) / 0.092) ** 2 + (np.minimum(0, q[:, 1] - c[1] + 0.3 * (q[:, 2] - c[2])) / 0.070) ** 2)
            - 1
        )
        return np.minimum(round_, (c[1] + 0.012 - q[:, 1]) * 12)

    SLEEVE, HEM = 0.42, 0.57

    def cloth(q, extra=0):
        f = opening(q) * 0.08 + extra
        for s in 'LR':
            # towards the armpit, where the arm turns into the chest, the edge runs out softly
            arm = col(q, 'arm' + s, 'fore' + s, 'hand' + s)
            f = np.minimum(f, (SLEEVE - along(q, 'arm' + s, 'fore' + s)) * 0.28 + np.clip(0.97 - arm, 0, 1) * 0.5 + extra)
            f = np.where(col(q, 'leg' + s, 'shin' + s, 'foot' + s) > 0.5, np.minimum(f, (HEM - along(q, 'leg' + s, 'shin' + s)) * 0.42 + extra), f)
        return f

    suit, edge = clip(suit, cloth(suit.a))
    n = normals(suit.p, suit.f)
    ring = np.unique(edge)
    inner = suit.a[ring].copy()
    inner[:, :3] -= n[ring] * 0.007
    to = {r: len(suit.a) + i for i, r in enumerate(ring)}
    rim = [t for x, y in edge for t in ((y, x, to[x]), (y, to[x], to[y]))]
    split(Mesh(np.vstack([suit.a, inner]), np.vstack([suit.f, rim])), np.vstack([n, n[ring]]), SUIT)

    # ---- skin: head, arms and legs that look out of the suit
    ba, bq = compact(a, pick('body'))
    skin = Mesh(ba, triangles(bq))
    sn = normals(skin.p, skin.f)
    skin = Mesh(np.hstack([skin.a, sn]), skin.f)
    skin = cut(skin, -cloth(skin.a, -0.012))
    skin = cut(skin, skin.a[:, 1] - 0.092)
    split(Mesh(skin.a[:, :-3], skin.f), skin.a[:, -3:], SKIN)

    # ---- things that hang on one bone
    def solid(points, faces, bone, part, stuff, n=None):
        q = np.zeros((len(points), C))
        q[:, :3] = points
        q[:, 3 + ix[bone]] = 1
        fig.add(q, normals(points, faces) if n is None else n, faces, part, stuff)

    def outward(points, faces, centre):
        """Turns the faces so that they look away from `centre`."""
        m = points[faces].mean(1)
        c_ = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
        return faces if ((m - centre) * c_).sum() > 0 else faces[:, ::-1]

    # shoes
    U = np.array([0, 0.02, 0.06, 0.12, 0.2, 0.28, 0.37, 0.46, 0.55, 0.64, 0.72, 0.79, 0.86, 0.92, 0.965, 1])
    pr = lambda xs, ys: np.interp(U, xs, ys)
    wide = pr(
        [0, 0.02, 0.06, 0.15, 0.3, 0.45, 0.6, 0.72, 0.82, 0.9, 0.96, 1],
        [0.012, 0.022, 0.032, 0.0385, 0.0385, 0.0385, 0.043, 0.0475, 0.045, 0.038, 0.028, 0.013],
    )
    off = pr([0, 0.3, 0.5, 0.72, 0.86, 1], [0, 0, 0.001, -0.001, -0.006, -0.012])
    tall = pr(
        [0, 0.03, 0.08, 0.16, 0.3, 0.4, 0.5, 0.6, 0.72, 0.84, 0.93, 1],
        [0.052, 0.070, 0.078, 0.078, 0.090, 0.086, 0.073, 0.060, 0.049, 0.040, 0.031, 0.014],
    )
    under = pr([0, 0.06, 0.14, 0.7, 0.85, 1], [0.010, 0.003, 0, 0, 0.006, 0.018])
    foam = pr([0, 0.3, 0.7, 0.9, 1], [0.035, 0.032, 0.027, 0.025, 0.026])
    for s, x in (('L', 1), ('R', -1)):
        i = [k for k in range(SKIN_POINTS) if w[k, ix['foot' + s]] > 0.5]
        q = body[i]
        fwd = unit((math.sin(rad(9)) * x, 0, math.cos(rad(9))))
        out = np.array([fwd[2], 0, -fwd[0]]) * 1.0
        if out[0] * x < 0:
            out = -out
        lo, hi = (q @ fwd).min() - 0.011, (q @ fwd).max() + 0.013
        mid = ((q @ out).min() + (q @ out).max()) / 2
        P = lambda u, side, y: fwd * (lo + (hi - lo) * u) + out * (mid + side) + np.array([0, y, 0])
        rows = []
        for k, u in enumerate(U):
            row = []
            for j in range(15):
                phi = math.pi * j / 14
                cx, sy = math.cos(phi), math.sin(phi)
                row.append(P(u, off[k] + wide[k] * math.copysign(abs(cx) ** 0.8, cx), foam[k] - 0.003 + tall[k] * sy**0.72))
            rows.append(row)
        pts, f = sheet(rows)
        f = outward(pts, f, P(0.45, 0, 0.03))
        heel = [(0, j, j + 1) for j in range(1, 14)]
        toe_ = (len(rows) - 1) * 15
        tip = [(toe_, toe_ + j + 1, toe_ + j) for j in range(1, 14)]
        solid(pts, np.vstack([f, outward(pts, np.array(heel), P(0.3, 0, 0.05)), outward(pts, np.array(tip), P(0.6, 0, 0.04))]), 'foot' + s, RUN, SUIT)
        rows = []
        for k, u in enumerate(U):
            stretch = 1.02
            round_ = min(1, 0.25 + min(u, 1 - u) / 0.06)
            e = [q_ * round_ for q_ in (0.0025, 0.0065, 0.0072, 0.0045, 0.001)]
            h = [1, 0.72, 0.4, 0.12, 0]
            up, bottom = foam[k], under[k]
            uu = (u - 0.5) * stretch + 0.5
            left = [P(uu, off[k] + wide[k] + q_, bottom + (up - bottom) * hh_) for q_, hh_ in zip(e, h)]
            right = [P(uu, off[k] - wide[k] - q_, bottom + (up - bottom) * hh_) for q_, hh_ in zip(e, h)][::-1]
            rows.append(left + right)
        pts, f = sheet(rows, closed=True)
        f = outward(pts, f, P(0.45, 0, 0.015))
        caps = []
        for r in (0, len(rows) - 1):
            c0 = r * 10
            for j in range(4):
                caps += [(c0 + j, c0 + j + 1, c0 + 8 - j), (c0 + j, c0 + 8 - j, c0 + 9 - j)]
        solid(pts, np.vstack([f, np.array(caps)]), 'foot' + s, RUN, WHITE)
        # sock
        ankle = Mesh(np.hstack([ba, sn]), triangles(bq))
        leg = ankle.a[:, 3 + ix['shin' + s]] + ankle.a[:, 3 + ix['foot' + s]]
        ankle = cut(ankle, np.minimum(leg - 0.5, np.minimum(0.158 - ankle.a[:, 1], ankle.a[:, 1] - 0.092)))
        qn = ankle.a[:, -3:]
        qa = ankle.a[:, :-3].copy()
        qa[:, :3] += qn * 0.0032
        fig.add(qa, qn, ankle.f, RUN, WHITE)

    # ---- cap, glasses and watch
    hc = np.array([0, 0, (body[body[:, 1] > ey[1]][:, 2].min() + body[(body[:, 1] > ey[1] + 0.03)][:, 2].max()) / 2])
    brim = lambda q: ey[1] + 0.046 + (q[:, 2] - hc[2]) * 0.13
    q = Mesh(np.hstack([ba, sn]), triangles(bq))
    head = cut(q, q.a[:, 1] - ey[1])
    capf, edge = clip(head, head.a[:, 1] - brim(head.a))

    def hair(q):
        t = np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 2] - hc[2]))
        line = np.interp(t, [0, 52, 62, 74, 84, 100, 125, 180], [0.2, 0.2, 0.030, -0.012, -0.014, 0.012, -0.040, -0.058])
        ear = np.sqrt(((q[:, 1] - ey[1] + 0.010) / 0.040) ** 2 + ((q[:, 2] - hc[2] + 0.006) / 0.027) ** 2) - 1
        return np.minimum(np.minimum(q[:, 1] - ey[1] - line, brim(q) + 0.006 - q[:, 1]), np.where(np.abs(q[:, 0]) > 0.05, ear * 0.03, 1))

    hq = cut(q, np.minimum(hair(q.a), (q.a[:, 3 + ix['head']] + q.a[:, 3 + ix['neck']] - 0.5)))
    hn = hq.a[:, -3:]
    hp = hq.a[:, :3] + hn * 0.0030
    solid(hp, hq.f, 'head', NONE, HAIR, normals(hp, hq.f))
    P3 = capf.a[:, :3]
    N3 = capf.a[:, -3:]
    pts = P3 + N3 * 0.0085
    pts[:, 1] += 0.004 * np.clip((P3[:, 1] - ey[1] - 0.05) / 0.06, 0, 1)
    solid(pts, capf.f, 'head', NONE, SIGN, normals(pts, capf.f))
    ring = np.unique(edge)
    to = {r: len(ring) + i for i, r in enumerate(ring)}
    no_ = {r: i for i, r in enumerate(ring)}
    rp = np.vstack([pts[ring], pts[ring] - N3[ring] * 0.009])
    solid(rp, np.array([t for x, y in edge for t in ((no_[y], no_[x], to[x]), (no_[y], to[x], to[y]))]), 'head', NONE, SIGN)
    rim_ = pts[ring]
    ang = np.degrees(np.arctan2(rim_[:, 0], rim_[:, 2] - hc[2]))
    o = np.argsort(ang)
    edge_at = lambda t: np.array([np.interp(t, ang[o], rim_[o][:, k]) for k in range(3)])
    rows_top, rows_low = [], []
    TH = np.linspace(-66, 66, 25)
    for r in np.linspace(0, 1, 6):
        top_, low_ = [], []
        for t in TH:
            e = edge_at(t)
            k = max(0, math.cos(rad(t * 90 / 66.01))) ** 0.6
            reach = 0.076 * k * r
            y = e[1] - 0.002 - (0.012 + 0.022 * (t / 66) ** 2) * r * k + 0.005 * math.sin(math.pi * r) * k
            x_ = e[0] * (1 - 0.06 * r)
            z_ = e[2] - 0.004 + reach
            top_.append((x_, y + 0.0014, z_))
            low_.append((x_, y - 0.0014, z_))
        rows_top.append(top_)
        rows_low.append(low_)
    pts, f = sheet(rows_top)
    f = f if normals(pts, f)[:, 1].mean() > 0 else f[:, ::-1]
    solid(pts, f, 'head', NONE, DARK)
    pts, f = sheet(rows_low)
    f = f if normals(pts, f)[:, 1].mean() < 0 else f[:, ::-1]
    solid(pts, f, 'head', NONE, DARK)
    # glasses: one curved lens
    face = body[(np.abs(body[:, 1] - ey[1]) < 0.022) & (body[:, 2] > hc[2] - 0.01) & (w[:SKIN_POINTS, ix['head']] > 0.5)]
    side = np.abs(face[np.abs(face[:, 2] - hc[2] - 0.01) < 0.02][:, 0]).max() + 0.004
    brow = body[(np.abs(body[:, 1] - ey[1] - 0.022) < 0.008) & (np.abs(body[:, 0]) < 0.03)][:, 2].max() + 0.006 - hc[2]
    T_ = np.linspace(-84, 84, 41)
    rows = []
    up = lambda t: np.interp(abs(t), [0, 12, 30, 55, 75, 84], [0.017, 0.019, 0.021, 0.017, 0.010, 0.008])
    dn = lambda t: np.interp(abs(t), [0, 7, 14, 30, 48, 64, 84], [0.002, 0.008, 0.020, 0.026, 0.021, 0.008, 0.001])
    for r in np.linspace(0, 1, 6):
        row = []
        for t in T_:
            y = ey[1] + up(t) - (up(t) + dn(t)) * r
            bulge = 0.003 * math.sin(math.pi * r)
            c_, s_ = math.cos(rad(t)), math.sin(rad(t))
            row.append(
                (side * math.copysign(abs(s_) ** 0.86, s_) * (1 + bulge / side), y, hc[2] + 0.004 + (brow + bulge) * c_**0.86 - 0.010 * r * c_)
            )
        rows.append(row)
    pts, f = sheet(rows)
    f = outward(pts, f, np.array([0, ey[1], hc[2]]))
    solid(pts, f, 'head', NONE, DARK)
    solid(pts - normals(pts, f) * 0.002, f[:, ::-1], 'head', NONE, DARK)
    temple = body[(np.abs(body[:, 1] - ey[1] - 0.006) < 0.012) & (w[:SKIN_POINTS, ix['head']] > 0.5)]

    def beside(z):
        near = temple[np.abs(temple[:, 2] - hc[2] - z) < 0.010]
        return (np.abs(near[:, 0]).max() if len(near) else side) + 0.0022

    for x in (1, -1):
        rows = []
        for z_, y_, h_ in ((0.040, 0, 0.0050), (0.022, 0, 0.0045), (0.004, 0.0005, 0.0036), (-0.010, 0.0005, 0.0034), (-0.022, -0.002, 0.003)):
            X = max(beside(z_), beside(z_ + 0.01)) if z_ > -0.02 else beside(z_) - 0.002
            m = ey[1] + 0.0055 + y_
            rows.append(
                [
                    (x * (X + 0.0002), m + h_, hc[2] + z_),
                    (x * (X + 0.0018), m, hc[2] + z_),
                    (x * (X + 0.0002), m - h_, hc[2] + z_),
                    (x * (X - 0.003), m, hc[2] + z_),
                ]
            )
        pts, f = sheet(rows, True)
        f = outward(pts, f, pts.mean(0))
        solid(pts, f, 'head', NONE, DARK)
    # the watch that counts all this
    ax = at['handL'] - at['foreL']
    L_ = np.linalg.norm(ax)
    ax /= L_
    side_ = unit(np.cross(ax, (0, 0, 1)))
    front = np.cross(side_, ax)
    if side_[0] < 0:
        side_ = -side_
    o_ = at['foreL'] + ax * L_ * 0.865
    near = ba[(ba[:, 3 + ix['foreL']] + ba[:, 3 + ix['handL']] > 0.5) & (np.abs((ba[:, :3] - o_) @ ax) < 0.012)][:, :3] - o_
    cs, cf = (near @ side_), (near @ front)
    m_ = np.array([(cs.max() + cs.min()) / 2, (cf.max() + cf.min()) / 2])
    rs, rf = (cs.max() - cs.min()) / 2 + 0.003, (cf.max() - cf.min()) / 2 + 0.003
    P2 = lambda t, h, extra=0: o_ + ax * h + side_ * (m_[0] + (rs + extra) * math.cos(t)) + front * (m_[1] + (rf + extra) * math.sin(t))
    rows = [[P2(2 * math.pi * j / 20, h, e) for j in range(20)] for h, e in ((-0.011, -0.002), (-0.010, 0.001), (0.010, 0.001), (0.011, -0.002))]
    pts, f = sheet(rows, True)
    f = outward(pts, f, o_)
    solid(pts, f, 'foreL', NONE, DARK)
    c0 = o_ + side_ * (m_[0] + rs + 0.001) + front * m_[1]
    disc = lambda r, h: [c0 + side_ * h + ax * r * math.cos(2 * math.pi * j / 18) + front * r * math.sin(2 * math.pi * j / 18) for j in range(18)]
    pts, f = sheet([disc(0.0205, -0.004), disc(0.0215, 0.005), disc(0.0195, 0.0085), disc(0.0001, 0.0085)], True)
    f = outward(pts, f, c0)
    solid(pts, f, 'foreL', NONE, DARK)
    gear(solid, at)
    return fig, bn, PARENT, at


def gear(solid, at):
    """The bike and the barbell. Forward is +z, and the pedals turn around `crank`."""

    def put(points, faces, bone, stuff):
        solid(points, faces, bone, NONE, stuff)

    def tube(a, b, ra, rb, bone, stuff, n=8, flat=1.0):
        """A round bar from a to b; `flat` squeezes it sideways like an aero tube."""
        a, b = np.array(a, float), np.array(b, float)
        d = unit(b - a)
        u = unit(np.cross(d, (1, 0, 0))) if abs(d[0]) < 0.9 else np.array([0, 1.0, 0])
        v_ = np.cross(d, u)
        side = lambda c, r: [c + (u * math.cos(2 * math.pi * k / n) + v_ * math.sin(2 * math.pi * k / n) * flat) * r for k in range(n)]
        pts, f = sheet([[a] * n, side(a, ra), side(b, rb), [b] * n], True)
        m = pts[f].mean(1)
        c_ = np.cross(pts[f[:, 1]] - pts[f[:, 0]], pts[f[:, 2]] - pts[f[:, 0]])
        t = ((m - a) @ d)[:, None]
        f = f if ((m - a - t * d) * c_).sum() > 0 else f[:, ::-1]
        put(pts, f, bone, stuff)

    def spun(profile, centre, bone, stuff, n=40):
        """A profile of (radius, x) turned around the x axis."""
        c = np.array(centre, float)
        rows = [[c + np.array([x, r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)]) for k in range(n)] for r, x in profile]
        pts, f = sheet(rows, True)
        put(pts, f, bone, stuff)

    BB, F, R_ = at['crank'], at['wheelF'], at['wheelB']
    tyre = lambda c, b: spun([(0.322 + 0.013 * math.cos(t), -0.012 * math.sin(t)) for t in np.linspace(math.pi, -math.pi, 9)], c, b, DARK, 48)
    tyre(F, 'wheelF')
    tyre(R_, 'wheelB')
    spun([(0.0, -0.022), (0.03, -0.022), (0.312, -0.007), (0.312, 0.007), (0.03, 0.022), (0.0, 0.022)], R_, 'wheelB', SUIT, 40)  # a disc at the back
    spun([(0.262, 0), (0.285, -0.0115), (0.313, -0.009), (0.313, 0.009), (0.285, 0.0115), (0.262, 0)], F, 'wheelF', SUIT, 48)  # a deep rim in front
    for k in range(3):
        t = 2 * math.pi * k / 3
        d = np.array([0, math.cos(t), math.sin(t)])
        tube(F, F + d * 0.275, 0.032, 0.026, 'wheelF', SUIT, 8, 0.3)
    tube(F - (0.04, 0, 0), F + (0.04, 0, 0), 0.014, 0.014, 'wheelF', DARK)
    seat, top = np.array([0, 0.74, -0.165]), np.array([0, 0.82, 0.40])
    crown = np.array([0, 0.69, 0.445])
    for a, b, ra, rb in (
        (BB, seat, 0.030, 0.022),
        (BB, crown, 0.032, 0.030),
        (seat - (0, 0.03, 0), top - (0, 0.02, 0), 0.021, 0.024),
        (top, crown, 0.027, 0.029),
    ):
        tube(a, b, ra, rb, 'bike', SIGN, 8, 0.5)
    for x in (1, -1):
        tube(BB + (0.02 * x, 0, -0.02), R_ + (0.030 * x, 0, 0), 0.014, 0.010, 'bike', SIGN, 6, 0.6)
        tube(seat + (0.012 * x, -0.05, 0), R_ + (0.030 * x, 0, 0), 0.011, 0.008, 'bike', SIGN, 6, 0.6)
        tube(crown + (0.024 * x, -0.01, 0), F + (0.030 * x, 0, 0), 0.017, 0.010, 'bike', SIGN, 6, 0.6)
        tube((0.05 * x, 0.985, 0.33), (0.05 * x, 1.0, 0.70), 0.010, 0.010, 'bike', DARK, 6)  # extensions
        tube((0.105 * x, 0.965, 0.30), (0.105 * x, 0.975, 0.30), 0.045, 0.045, 'bike', DARK, 12)  # arm pads
        tube((0.105 * x, 0.90, 0.42), (0.105 * x, 0.968, 0.30), 0.010, 0.010, 'bike', DARK, 6)
        tube((0.19 * x, 0.865, 0.42), (0.19 * x, 0.86, 0.57), 0.012, 0.014, 'bike', DARK, 6)
    tube((-0.20, 0.865, 0.42), (0.20, 0.865, 0.42), 0.013, 0.013, 'bike', DARK, 8)
    tube(top, (0, 0.865, 0.42), 0.020, 0.018, 'bike', DARK, 8)
    tube(seat - (0, 0.02, 0), (0, 0.925, -0.215), 0.014, 0.014, 'bike', DARK, 8, 0.6)
    # saddle
    rows = [
        [(w_ * math.cos(t), 0.935 + h_ * math.sin(t), z_) for t in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
        for z_, w_, h_ in (
            (-0.315, 0.004, 0.004),
            (-0.31, 0.066, 0.017),
            (-0.24, 0.068, 0.020),
            (-0.16, 0.034, 0.018),
            (-0.05, 0.018, 0.014),
            (-0.035, 0.004, 0.004),
        )
    ]
    pts, f = sheet(rows, True)
    f = f if ((pts[f].mean(1) - pts.mean(0)) * np.cross(pts[f[:, 1]] - pts[f[:, 0]], pts[f[:, 2]] - pts[f[:, 0]])).sum() > 0 else f[:, ::-1]
    put(pts, f, 'bike', DARK)
    # chainring, cranks, pedals: straight up and down at rest
    spun([(0.0, 0.040), (0.092, 0.040), (0.092, 0.047), (0.0, 0.047)], BB, 'crank', DARK, 28)
    for x in (1, -1):
        tube(BB, BB + (0.075 * x, 0, 0), 0.014, 0.014, 'crank', DARK)
        tube(BB + (0.075 * x, 0, 0), BB + (0.085 * x, 0.17 * x, 0), 0.013, 0.009, 'crank', STEEL, 6)
        e = BB + (0.085 * x, 0.17 * x, 0)
        tube(e, e + (0.085 * x, 0, 0), 0.010, 0.010, 'crank', DARK, 6)
    # barbell, turned around its middle
    tube((-0.92, 0, 0), (0.92, 0, 0), 0.0135, 0.0135, 'bell', STEEL, 10)
    for x in (1, -1):
        for r, a, b, stuff in (
            (0.225, 0.60, 0.645, RED),
            (0.225, 0.652, 0.69, SIGN),
            (0.10, 0.697, 0.715, WHITE),
            (0.032, 0.585, 0.60, STEEL),
            (0.024, 0.715, 0.92, STEEL),
        ):
            a, b = (a, b) if x > 0 else (-b, -a)
            spun(
                [(0.0, a), (r - 0.004, a), (r, a + 0.004), (r, b - 0.004), (r - 0.004, b), (0.0, b)], (0, 0, 0), 'bell', stuff, 36 if r > 0.05 else 12
            )


# ---- shade and packing -----------------------------------------------------------------
def rays(n):
    """Directions into the half ball above a face, denser towards its middle."""
    i = np.arange(n) + 0.5
    r = np.sqrt(i / n)
    t = math.pi * (1 + 5**0.5) * i
    return np.stack([r * np.cos(t), r * np.sin(t), np.sqrt(np.maximum(0, 1 - i / n))], 1)


def frame(n):
    a = np.where(np.abs(n[:, :1]) > 0.8, np.array([[0, 1, 0]]), np.array([[1, 0, 0]]))
    u = np.cross(a, n)
    u /= np.linalg.norm(u, axis=1)[:, None]
    return u, np.cross(n, u)


def write(out):
    fig, names_, parents, at = build()
    a = np.vstack(fig.rows)
    f = np.vstack(fig.faces).astype(int)
    B = len(names_)
    P = a[:, :3]
    N = a[:, 3 + B + 12 : 3 + B + 15].copy()
    N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]
    part, stuff = a[:, -2].astype(int), a[:, -1].astype(int)
    V = [mathutils.Vector(p) for p in P.tolist()]
    # the body, the bike and the barbell never shade each other here, because they lie on top of each other in the file
    w_all = a[:, 3 : 3 + B]
    group = np.zeros(len(P), int)
    for k, n_ in enumerate(names_):
        if n_ in ('bike', 'crank', 'wheelF', 'wheelB', 'bell'):
            group[w_all[:, k] > 0.5] = 2 if n_ == 'bell' else 1
    trees = lambda f_, by, n_: [BVHTree.FromPolygons(V, f_[by[f_[:, 0]] == g_].tolist()) for g_ in range(n_)]
    # arms and legs move away from the body, so what they cover now may be seen later
    limb = group.copy()
    for k_, ks in enumerate((('armL', 'foreL', 'handL'), ('armR', 'foreR', 'handR'), ('legL', 'shinL', 'footL'), ('legR', 'shinR', 'footR'))):
        limb[w_all[:, [names_.index(b_) for b_ in ks]].sum(1) > 0.5] = 3 + k_
    T3 = trees(f, limb, 7)
    # faces that no ray can leave
    fc = P[f].mean(1)
    fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])
    size = np.linalg.norm(fn, axis=1)
    ok = size > 1e-12
    fn[ok] /= size[ok][:, None]
    fn[~ok] = (0, 1, 0)
    D = rays(40)
    u, v = frame(fn)
    keep = np.zeros(len(f), bool)
    for i in range(len(f)):
        if not ok[i]:
            continue
        tree = T3[limb[f[i, 0]]]
        o = mathutils.Vector(fc[i] + fn[i] * 0.0008)
        for d in D:
            if tree.ray_cast(o, mathutils.Vector(u[i] * d[0] + v[i] * d[1] + fn[i] * d[2]))[0] is None:
                keep[i] = True
                break
    # three rows more under every hem, so that nothing gapes when a joint bends
    for _ in range(3):
        near = np.zeros(len(P), bool)
        near[f[keep]] = True
        keep |= near[f].any(1) & ok
    f = f[keep]
    used = np.unique(f)
    shade = np.ones(len(P))
    D = rays(72)
    u, v = frame(N)
    REACH = 0.34
    T3 = trees(f, group, 3)
    T7 = trees(f, limb, 7)
    for i in used:
        tree = T3[group[i]]
        own = T7[limb[i]]
        o = P[i] + N[i] * 0.0016
        ov = mathutils.Vector(o)
        s = 0
        for d in D:
            w_ = u[i] * d[0] + v[i] * d[1] + N[i] * d[2]
            hit = tree.ray_cast(ov, mathutils.Vector(w_), REACH)[3]
            if w_[1] < -1e-3 and group[i] < 2:
                g_ = o[1] / -w_[1]
                if g_ < REACH and (hit is None or g_ < hit):
                    hit = max(g_, 0)
            open_ = 1 if hit is None else (hit / REACH) ** 0.8
            # shade from another limb counts half, because it goes away with it
            if hit is not None and group[i] == 0 and own.ray_cast(ov, mathutils.Vector(w_), REACH)[3] is None and w_[1] >= -1e-3:
                open_ = 0.5 + 0.5 * open_
            s += open_
        shade[i] = s / len(D)
    # numbering by first use: neighbours stay neighbours, which packs well
    order = {}
    for i in f.ravel().tolist():
        order.setdefault(i, len(order))
    old = np.array(list(order))
    f = np.array([order[i] for i in f.ravel().tolist()])
    P, N, part, stuff, shade, a = P[old], N[old], part[old], stuff[old], shade[old], a[old]
    w = a[:, 3 : 3 + B]
    grow = a[:, 3 + B : 3 + B + 12].reshape(-1, 4, 3)
    # three bones per point are enough; their weights add up to 255. The weight of the
    # fourth is taken off all three, so nothing jumps where the third one changes.
    top = np.argsort(-w, 1)[:, :4]
    tw = np.take_along_axis(w, top, 1)
    tw, top = tw[:, :3] - tw[:, 3:] + 1e-6, top[:, :3]
    tw /= tw.sum(1)[:, None]
    q = np.round(tw * 255).astype(int)
    q[:, 0] += 255 - q.sum(1)
    top = np.where(q > 0, top, top[:, :1])
    # one growth vector: the share of each sport follows from the bones
    G = grow.sum(1)
    gstep = np.abs(G).max() / 127
    planes = []
    zig = lambda x: np.where(x < 0, -2 * x - 1, 2 * x).astype(int)

    def delta(x, bits):
        d = np.diff(x, prepend=0)
        if bits == 8:
            planes.append((d & 255).astype('u1'))
        else:
            z = zig(d)
            assert z.max() < 65536
            planes.append((z & 255).astype('u1'))
            planes.append((z >> 8).astype('u1'))

    low_ = P.min(0)
    step = 0.0001
    for k in range(3):
        delta(np.round((P[:, k] - low_[k]) / step).astype(int), 16)
    o = N / np.abs(N).sum(1)[:, None]
    ox, oy = o[:, 0].copy(), o[:, 1].copy()
    neg = o[:, 2] < 0
    sx, sy = np.where(ox >= 0, 1, -1), np.where(oy >= 0, 1, -1)
    ox[neg], oy[neg] = ((1 - np.abs(oy)) * sx)[neg], ((1 - np.abs(ox)) * sy)[neg]
    delta(np.round(ox * 127).astype(int), 8)
    delta(np.round(oy * 127).astype(int), 8)
    for k in range(3):
        delta(top[:, k], 8)
    for k in (1, 2):
        delta(q[:, k], 8)
    for k in range(3):
        delta(np.round(G[:, k] / gstep).astype(int), 8)
    delta(np.round(np.clip(shade, 0, 1) * 255).astype(int), 8)
    delta(part + stuff * 8, 8)
    hwm = 0
    code = np.empty(len(f), int)
    for k, i in enumerate(f.tolist()):
        code[k] = hwm - i
        if i == hwm:
            hwm += 1
    planes += [(code & 255).astype('u1'), (code >> 8).astype('u1')]
    reach = {
        n: [round(float(P[part == k][:, 1].min()), 4), round(float(P[part == k][:, 1].max()), 4)]
        for n, k in (('swim', SWIM), ('bike', BIKE), ('run', RUN), ('strength', POWER))
    }
    head = dict(
        points=len(P),
        corners=len(f),
        low=[round(float(x), 5) for x in low_],
        step=step,
        grow=round(float(gstep), 7),
        reach=reach,
        bones=[[n, names_.index(parents[n]) if parents[n] else -1, *[round(float(x), 4) for x in at[n]]] for n in names_],
    )
    j = json.dumps(head, separators=(',', ':')).encode()
    raw = len(j).to_bytes(4, 'little') + j + b''.join(p_.tobytes() for p_ in planes)
    z = zlib.compress(raw, 9)
    open(out, 'wb').write(z)
    print(f'{len(P)} points, {len(f) // 3} faces, {len(z) / 1024:.0f} KB')


if __name__ == '__main__':
    write(args.out)
