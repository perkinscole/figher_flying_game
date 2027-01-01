"""Shapes for the plane parts. Everything is written in the game's axes: x right, y up, nose along -z.

A Part collects faces in bins. 'body' and 'wing' get the painted pictures, 'works' carries its own colour and finish
(bare metal, rubber, brass), 'glass' and 'glow' speak for themselves."""
import math, bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

def lin(h):
    return tuple((c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
# colour, metalness, roughness
TONE = {k: (lin(c), m, r) for k, (c, m, r) in {
    'steel': ('#85827a', .92, .36), 'iron': ('#56544e', .85, .45), 'gun': ('#3b3c3e', .85, .36), 'dark': ('#1d1c1b', .3, .7), 'soot': ('#0d0c0c', 0, .95),
    'brass': ('#8f6a38', .95, .32), 'copper': ('#7d4629', .9, .4), 'burnt': ('#54392c', .75, .55), 'red': ('#9c2f22', .25, .45), 'yellow': ('#d99a1c', .15, .4),
    'rubber': ('#191817', 0, .88), 'leather': ('#5d3a22', 0, .75), 'primer': ('#59603f', .2, .6), 'cream': ('#e6d8b4', 0, .6), 'skinf': ('#b98a68', 0, .7), 'hose': ('#4a2018', .1, .6), 'wood': ('#7a5532', 0, .7),
    'stone': ('#b8a88a', 0, .85), 'bag': ('#9a8560', 0, .95), 'canvas': ('#5a5a40', 0, .95), 'rusty': ('#6e4028', .35, .8), 'slate': ('#4a5054', .3, .6), 'window': ('#1c2a30', .6, .15), 'lit': ('#ffce7a', 0, .4), 'orange': ('#c4552a', .1, .6), 'white': ('#d8d2c2', 0, .6), 'green': ('#4f6048', .2, .6), 'blue': ('#4a6578', .2, .6), 'hull': ('#8d8676', .55, .5), 'hulld': ('#5b5a54', .6, .5),
    'ember': ('#ff7a26', 0, .5), 'chrome': ('#7d7a72', .97, .2), 'red_light': ('#ff4a28', 0, .3), 'green_light': ('#6dffa8', 0, .3), 'lamp': ('#ffe9b8', 0, .2)}.items()}

class Part:
    def __init__(s, name): s.name = name; s.faces = []; s.ghosts = []; s.fine = False; s.full = 6.4; s.ghosting = False  # a face: (bin, points, smooth, tone, uvs, fine)
    def face(s, bin, pts, smooth=True, tone=None, uvs=None):
        (s.ghosts if s.ghosting else s.faces).append((bin, pts, smooth, tone, uvs, s.fine))

    # --- grids and everything made from them
    def grid(s, bin, rows, tone=None, closed=True, skip=None, uv=None, caps=(False, False), flip=False, smooth=True):
        n = len(rows[0])
        for i in range(len(rows) - 1):
            for j in range(n if closed else n - 1):
                if skip and skip(i, j): continue
                k = (j + 1) % n; q = [(i, j), (i, k), (i + 1, k), (i + 1, j)]
                if flip: q.reverse()
                s.face(bin, [rows[a][b] for a, b in q], smooth, tone, [uv(a, b if not (k == 0 and b == 0 and closed) else n) for a, b in q] if uv else None)
        for end, c in ((0, caps[0]), (-1, caps[1])):
            if c:
                r = list(rows[end]); r = r if (end == 0) == flip else r[::-1]
                s.face(bin, r, False, tone)
    def hull(s, bin, rings, n=28, step=3, tone=None, skip=None, caps=(False, False), x=0, flip=True, grow=0):
        """A body through rings of (z, half width, half height, y, squareness)."""
        rs = spline(rings, step); rows = []
        for z, w, h, y, q in rs:
            row = []
            for j in range(n):
                a = j / n * math.tau; sn, c, e = -math.sin(a), -math.cos(a), 2 / q
                row.append(Vector((x + math.copysign(abs(sn) ** e, sn) * (w + grow), y + math.copysign(abs(c) ** e, c) * (h + grow), z)))
            rows.append(row)
        own = bin == 'body' and abs(x) > 1
        s.grid(bin, rows, tone, uv=(lambda i, j: ((rs[i][0] + 4.1) / 9.4, 1 - j / n)) if own else None, skip=(lambda i, j: skip(rs[i][0], rs[i + 1][0], (j + .5) / n)) if skip else None, caps=caps, flip=flip)
    def lathe(s, bin, prof, n=16, at=(0, 0, 0), aim=(0, 0, 1), tone='steel', caps=(True, True), scale=(1, 1), turn=0, smooth=True, uv=None):
        """Turned on a lathe: prof is (distance along the axis, radius)."""
        m = Vector((0, 0, 1)).rotation_difference(Vector(aim)).to_matrix(); at = Vector(at)
        rows = [[at + m @ Vector((math.sin(a) * max(r, 1e-4) * scale[0], math.cos(a) * max(r, 1e-4) * scale[1], z)) for a in (turn + j / n * math.tau for j in range(n))] for z, r in prof]
        s.grid(bin, rows, tone, caps=tuple(c and prof[i][1] > .002 for i, c in zip((0, -1), caps)), flip=True, smooth=smooth, uv=uv)
    def ball(s, bin, r, at, tone='steel', n=10, squash=(1, 1, 1), half=False):
        k = max(3, n // 2); rows = []
        for i in range(k + 1):
            t = i / k * (math.pi / 2 if half else math.pi); rows.append([Vector(at) + Vector((math.sin(t) * math.cos(a) * r * squash[0], math.cos(t) * r * squash[1], math.sin(t) * math.sin(a) * r * squash[2])) for a in (j / n * math.tau for j in range(n))])
        s.grid(bin, rows, tone)
    def tube(s, path, r, tone='iron', n=8, bin='works', caps=True, smooth=3):
        """A pipe along a path. r is one radius or one for each point of the path."""
        rr = r if isinstance(r, (list, tuple)) else [r] * len(path)
        p = [(*a, b) for a, b in zip(path, rr)]; p = spline(p, smooth) if len(p) > 2 else p
        pts = [Vector(q[:3]) for q in p]; rows = []; up = None
        for i, c in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if up is None: up = d.orthogonal().normalized()
            up = (up - d * up.dot(d)).normalized(); side = d.cross(up)
            rows.append([c + (up * math.cos(a) + side * math.sin(a)) * p[i][3] for a in ((j + .5) / n * math.tau for j in range(n))])
        s.grid(bin, rows, tone, caps=(caps, caps))
    def box(s, w, h, d, at, rot=(0, 0, 0), bevel=.02, tone='iron', bin='works', taper=1):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: k = taper if v.co.z > 0 else 1; v.co = Vector((v.co.x * w * k, v.co.y * h * k, v.co.z * d))
        if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, w * .3, h * .3, d * .3), segments=1, affect='EDGES', profile=.5)
        m = Matrix.Translation(at) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        for f in bm.faces: s.face(bin, [m @ v.co for v in f.verts], False, tone)
        bm.free()
    def rivets(s, a, b, n, out, r=.016, tone='steel'):
        was, s.fine = s.fine, True
        for i in range(n):
            c = Vector(a).lerp(Vector(b), (i + .5) / n); s.lathe('works', [(0, r), (r * .55, r * .7), (r * .75, .0)], 5, c, out, tone, caps=(False, False))
        s.fine = was
    def rail(s, path, w, h, tone='steel', bin='works'): # a flat strap that follows points
        s.tube(path, [w] * len(path), tone, 4, bin)

    # --- wings
    def wing(s, st, side=1, upright=False, bin='wing', groove=.73, n=9, uv=None, lift=0, span=None, tone=None, slots=()):
        """Stations of (x, y, front edge z, chord, thickness). upright stands it up as a fin."""
        up = [i / n for i in range(n + 1)]; up = sorted({round(1 - math.cos(u * math.pi / 2), 4) for u in up})
        if groove: up = sorted([u for u in up if abs(u - groove) > .035] + [groove - .012, groove - .006, groove + .006, groove + .012])
        prof = [(f, 1) for f in reversed(up)] + [(f, -1) for f in up[1:]]
        thick = lambda f: 5 * .12 * (.2969 * math.sqrt(f) - .126 * f - .3516 * f * f + .2843 * f ** 3 - .1015 * f ** 4) + (.0018 if f > .9 else 0)
        rows = []
        for x, y, z, c, t in st:
            row = []
            for f, d in prof:
                h = thick(f) * t * (1.15 if d > 0 else .75) * d * c + d * lift
                if groove and abs(f - groove) < .008: h *= .62
                row.append(Vector((h + y, x, z + f * c)) if upright else Vector((side * x, y + h, z + f * c)))
            rows.append(row)
        full = span or s.full
        def at(i, j):
            j = min(j, len(prof) - 1) if j < len(prof) else 0; f, d = prof[j]; x = st[i][0]
            if uv: return uv(x, f, d)
            return (.5 + side * x / full * .5, (f * .5 if d > 0 else .5 + f * .5) * 2 / 3)
        flip = (side > 0) != upright
        s.grid(bin, rows, tone, uv=at, flip=flip, caps=(False, False))
        # square off the tip
        e = rows[-1]; m = len(up); cap = lambda k: e[k]
        for k in range(m - 1):
            a, b, c2, d2 = k, k + 1, (2 * m - 2) - k - 1, (2 * m - 2) - k
            q = [a, b, c2 % len(e), d2 % len(e)] if k else [a, b, c2]
            q = [v for v in dict.fromkeys(q)]
            if len(q) < 3: continue
            if not flip: q.reverse()
            s.face(bin, [cap(v) for v in q], True, tone, [at(len(st) - 1, v) for v in q])
    def strap(s, st, x, side=1, w=.07, tone='steel', lift=.014, rivets=True):
        a, b = along(st, x - w / 2), along(st, x + w / 2); s.wing([a, b], side, bin='works', groove=None, n=6, lift=lift, tone=tone, uv=None)
        if rivets:
            for q in (-.3, .3):
                c = along(st, x + q * w)
                for f in (.1, .2, .3, .4, .5, .6, .7, .8, .9): s.rivets(*[(side * c[0], c[1] + top(c, f) + lift, c[2] + f * c[3])] * 2, 1, (0, 1, 0), .013, 'iron')
def top(c, f): return 5 * .12 * (.2969 * math.sqrt(f) - .126 * f - .3516 * f * f + .2843 * f ** 3 - .1015 * f ** 4) * c[4] * 1.15 * c[3]
def along(st, x):
    for a, b in zip(st, st[1:]):
        if x <= b[0]: t = (x - a[0]) / (b[0] - a[0]); return tuple(p + (q - p) * t for p, q in zip(a, b))
    return st[-1]
def spline(p, n):
    out = []; L = len(p); at = lambda i: p[max(0, min(L - 1, i))]
    for i in range(L - 1):
        for j in range(n):
            t = j / n; out.append(tuple(.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3) for a, b, d, e in zip(at(i - 1), at(i), at(i + 1), at(i + 2))))
    return out + [tuple(p[-1])]

# --- from faces to Blender
def body_uv(p, ref=None):
    v = (math.atan2(-p.x, -p.y) / math.tau) % 1
    if abs(p.x) < 1e-4 and p.y < 0: v = 0 if ref is None or ref < .5 else 1
    if ref is not None: v += round(ref - v)
    return ((p.z + 4.1) / 9.4, 1 - v)
TILED = {'hull': 24, 'brick': 4, 'tile': 6, 'plaster': 5, 'plank': 4}  # metres for one picture
def tiled(pts, size):
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0]); a = [abs(c) for c in n]
    if a[1] > max(a[0], a[2]) * 2.2: return [(p.x / size, p.z / size) for p in pts]
    return [((p.z if a[0] > a[2] else p.x) / size, -p.y / size) for p in pts]
def finish(part, lod, rays=40, keep=.22, reach=1.3):
    """Makes one Blender object for each bin, with shade from nearby surfaces baked into the points."""
    bins = {}
    for f in part.faces:
        if lod and f[5]: continue
        bins.setdefault(f[0], []).append(f)
    V, F = [], []
    for f in part.faces + part.ghosts:
        if f[0] in ('glass', 'glow'): continue
        F.append(range(len(V), len(V) + len(f[1]))); V += f[1]
    tree = BVHTree.FromPolygons(V, [list(f) for f in F]); rng = np.random.default_rng(3); g = (1 + 5 ** .5) / 2
    dirs = [Vector((math.cos(math.tau * i / g) * math.sqrt(1 - z * z), math.sin(math.tau * i / g) * math.sqrt(1 - z * z), z)) for i, z in ((i, math.sqrt(1 - (i + .5) / rays)) for i in range(rays))]
    out = []
    for bin, fs in bins.items():
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); col = bm.verts.layers.float_color.new('Color') ; fin = bm.verts.layers.float_vector.new('fin')
        for _, pts, smooth, tone, uvs, _f in fs:
            vs = [bm.verts.new((p.x, -p.z, p.y)) for p in pts]; t = TONE.get(tone)
            f = bm.faces.new(vs); f.smooth = smooth
            for v in vs:
                v[col] = (*t[0], 1) if t else (1, 1, 1, 1); v[fin] = (t[1], t[2], 0) if t else (0, 0, 0)
            if bin == 'body' and not uvs:
                mid = sum(pts, Vector()) / len(pts); ref = (math.atan2(-mid.x, -mid.y) / math.tau) % 1
                uvs = [body_uv(p, ref) for p in pts]
            elif bin in TILED and not uvs: uvs = tiled(pts, TILED[bin])
            elif bin == 'wing' and not uvs: uvs = [(.5 + p.x / part.full * .5, .1) for p in pts]
            elif bin in ('works', 'glow', 'glass'): uvs = [(t[1], t[2]) if t else (0, 0)] * len(pts)
            for l, u in zip(f.loops, uvs): l[uvl].uv = (u[0], 1 - u[1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0002)
        # points at one spot with two colours must not melt together: distance is tiny, so only real neighbours do
        bm.faces.ensure_lookup_table(); bmesh.ops.dissolve_degenerate(bm, dist=.0001, edges=bm.edges)
        me = bpy.data.meshes.new(part.name); bm.to_mesh(me); bm.free()
        name = f'{part.name}.{bin}.{lod}'; o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        if lod and bin != 'glow':
            m = o.modifiers.new('less', 'DECIMATE'); m.ratio = keep; m.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me2; me = me2
        me.validate(); me.name = name; me.set_sharp_from_angle(angle=math.radians(38 if not lod else 50))
        if bin not in ('glass', 'glow'):
            c = me.attributes['Color'].data; nr = me.vertex_normals
            for i, v in enumerate(me.vertices):
                p, n = Vector((v.co.x, v.co.z, -v.co.y)), nr[i].vector; n = Vector((n.x, n.z, -n.y))
                if n.length < .1: continue
                m = Vector((0, 0, 1)).rotation_difference(n).to_matrix(); p = p + n * .009 * reach; lit = 0
                for d in dirs:
                    h = tree.ray_cast(p, m @ d, reach)
                    lit += 1 if h[0] is None else min(1, h[3] / reach) ** .8 * .75
                a = .16 + .84 * (lit / rays) ** 1.25; q = c[i].color; c[i].color = (q[0] * a, q[1] * a, q[2] * a, 1)
        for a in [a.name for a in me.attributes if a.name == 'fin']: me.attributes.remove(me.attributes[a])
        me.color_attributes.active_color = me.color_attributes['Color']; me.color_attributes.render_color_index = 0
        out.append(o)
    return out
