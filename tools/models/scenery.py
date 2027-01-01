"""Models what stands on the ground and hangs in the sky: the airship, airfields, pirate camps, towns and wrecks. In metres."""
import sys, os, math, time, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from kit import Part, finish, spline
S2 = (-1, 1); parts = []; V = Vector
def part(name, reach=6, keep=.3):
    def go(fn): p = Part(name); p.reach = reach; p.keep = keep; random.seed(name); fn(p); parts.append(p); return fn
    return go
def slab(p, w, h, d, at, rot=(0, 0, 0), bin='brick', tone=None, bevel=0): p.box(w, h, d, at, rot, bevel, tone, bin)
def bar(p, a, b, r, tone='iron', n=4): p.tube([a, b], r, tone, n)
def truss(p, a, b, h, n, r=.25, tone='iron', up=V((0, 1, 0))):
    """A girder from a to b: two rails with a zigzag between."""
    a, b = V(a), V(b); bar(p, a, b, r, tone); bar(p, a - up * h, b - up * h, r, tone)
    for i in range(n): q, s = a.lerp(b, i / n), a.lerp(b, (i + 1) / n); m = q.lerp(s, .5) - up * h; bar(p, q, m, r * .6, tone, 3); bar(p, m, s, r * .6, tone, 3); bar(p, q, q - up * h, r * .6, tone, 3)
def railing(p, pts, h=1.1, gap=3, tone='iron'):
    was, p.fine = p.fine, True
    for a, b in zip(pts, pts[1:]):
        a, b = V(a), V(b); n = max(1, int((b - a).length / gap)); u = V((0, h, 0)); bar(p, a + u, b + u, .05, tone, 3); bar(p, a + u / 2, b + u / 2, .035, tone, 3)
        for i in range(n + 1): c = a.lerp(b, i / n); bar(p, c, c + u, .05, tone, 3)
    p.fine = was
def window(p, c, out, w, h, arch=True, tone='window', frame='white', bars=2):
    """out is the way it looks: a unit vector along x or z."""
    c, o = V(c), V(out); s = V((o.z, 0, -o.x)); u = V((0, 1, 0)); box = lambda a, b, t, k, q=.12: p.box(*((b if abs(s.x) > .5 else q), k, (b if abs(s.z) > .5 else q)), a, tone=t, bevel=0)
    top = [c + u * h / 2 + s * w / 2 * math.cos(a) + u * w * (.5 if arch else 0) * math.sin(a) for a in (i / 6 * math.pi for i in range(7))] if arch else [c + u * h / 2 + s * w / 2, c + u * h / 2 - s * w / 2]
    ring = [c - u * h / 2 - s * w / 2, c - u * h / 2 + s * w / 2] + top; q = ring if (ring[1] - ring[0]).cross(ring[2] - ring[1]).dot(o) > 0 else ring[::-1]
    p.face('works', [v + o * .06 for v in q], False, tone)
    k = ring + [ring[0]]
    for a, b in zip(k, k[1:]): p.tube([a + o * .05, b + o * .05], .16 if w > 2.5 else .11, frame, 4)
    box(c - u * (h / 2 + .1) + o * .15, w + .4, frame, .18, .4); was, p.fine = p.fine, True
    for i in range(1, bars): box(c + s * (i / bars - .5) * w + o * .08, .09, 'iron', h); 
    for i in range(1, 3): box(c + u * (i / 3 - .5) * h + o * .08, w, 'iron', .08)
    p.fine = was
def gable(p, z0, z1, x0, x1, y0, y1, bin='tile', tone=None, over=.6, ridge='x'):
    """A pitched roof. ridge 'x' runs along x."""
    zm = (z0 + z1) / 2; a, b = x0 - over, x1 + over; sl = (y1 - y0) / (zm - z0); e0, e1, ye = z0 - over, z1 + over, y0 - over * sl; w = (lambda x, y, z: V((x, y, z))) if ridge == 'x' else (lambda x, y, z: V((-z, y, x)))
    for q in ([w(a, ye, e0), w(a, y1, zm), w(b, y1, zm), w(b, ye, e0)], [w(a, y1, zm), w(a, ye, e1), w(b, ye, e1), w(b, y1, zm)]):
        p.face(bin, q, False, tone); d = V((0, -.35, 0)); p.face(bin, [v + d for v in q[::-1]], False, tone or 'dark')
    for x, f in ((a, 1), (b, -1)):
        for l, r in ((w(x, ye, e0), w(x, y1, zm)), (w(x, y1, zm), w(x, ye, e1))): q = [l, r, r + V((0, -.35, 0)), l + V((0, -.35, 0))]; p.face('works', q if f < 0 else q[::-1], False, 'iron')
    for x in (x0, x1): q = [w(x, y0, z0), w(x, y0, z1), w(x, y1 - .1, zm)]; p.face('brick' if bin != 'plaster' else bin, q if x == x0 else q[::-1], False)
def crate(p, c, s=2.2, turn=0, tone='wood'):
    c = V(c); p.box(s * .94, s * .94, s * .94, c, (0, turn, 0), 0, tone); k = s / 2; co, si = math.cos(turn), math.sin(turn); w = lambda x, y, z: c + V((x * co + z * si, y, -x * si + z * co))
    for y in (-k, k):
        for a in S2: p.box(s, .16, .16, w(0, y * .95, a * k * .95), (0, turn, 0), 0, 'bag'); p.box(.16, .16, s, w(a * k * .95, y * .95, 0), (0, turn, 0), 0, 'bag')
    for a in S2:
        for b in S2: p.box(.16, s, .16, w(a * k * .95, 0, b * k * .95), (0, turn, 0), 0, 'bag')
    p.fine = True
    for a in S2: bar(p, w(-k * .9, -k * .9, a * k), w(k * .9, k * .9, a * k), .07, 'bag'); bar(p, w(a * k, -k * .9, -k * .9), w(a * k, k * .9, k * .9), .07, 'bag')
    p.fine = False
def drum(p, c, tone='rusty', lie=None):
    p.lathe('works', [(0, .56), (.05, .6), (.55, .6), (.58, .64), (.62, .6), (1.15, .6), (1.18, .64), (1.22, .6), (1.7, .6), (1.75, .56)], 10, c, lie or (0, 1, 0), tone)
def bags(p, c, r, a0=0, a1=math.tau, rows=3, size=1.1):
    for k in range(rows):
        n = int((a1 - a0) * r / size)
        for i in range(n): a = a0 + (i + (k % 2) * .5) / n * (a1 - a0); p.ball('works', size * .56, V(c) + V((math.sin(a) * r, .22 + k * .38, math.cos(a) * r)), 'bag', 6, (abs(math.cos(a)) * .5 + .55, .42, abs(math.sin(a)) * .5 + .55))

# ------------------------------------------------------------------ airfield
@part('field.hangar')
def _(p):  # 48 deep, 40 wide. The big door looks along -x
    X, Z, H, T = 23, 19, 9.5, 16
    slab(p, X * 2, 1, Z * 2 + .6, (0, .4, 0), bin='works', tone='stone')
    for z in S2: slab(p, X * 2, H, 1, (0, H / 2, z * (Z - .5)))
    for z in S2: slab(p, 1, H, Z - 8.6, (-X + .5, H / 2, z * (Z + 8.6) / 2))
    slab(p, 1, H, Z * 2, (X - .5, H / 2, 0)); slab(p, 1, 2.2, 17.4, (-X + .5, H - 1.1, 0))
    gable(p, -Z, Z, -X + 1, X, H, T - .8, tone='red', over=.3); 
    st = [(Z + .5, H + 1), (14.6, H + 2.8), (10.2, H + 4.8), (5.8, H + 6.6), (2.6, H + 7.6)]  # the stepped front
    for (w, h), (w2, _) in zip(st, st[1:] + [(0, 0)]): slab(p, 1.4, h - H + 1.2, (w - w2) if w2 else w, (-X + .5, H - 1.2 + (h - H + 1.2) / 2, (w + w2) / 2)); slab(p, 1.4, h - H + 1.2, (w - w2) if w2 else w, (-X + .5, H - 1.2 + (h - H + 1.2) / 2, -(w + w2) / 2)); [slab(p, 1.9, .4, w - w2 + .5, (-X + .5, h + .15, s * (w + w2) / 2), bin='works', tone='stone') for s in S2]
    o = (-1, 0, 0); f = -X - .05; p.lathe('works', [(0, 2.1), (.2, 2.1), (.25, 1.8)], 20, (f + .1, H + 4.1, 0), o, 'stone'); p.lathe('works', [(.2, 1.75), (.26, 1.7)], 20, (f + .1, H + 4.1, 0), o, 'dark')
    # sliding doors, one half open
    p.box(.3, 7.1, 8.4, (-X + .2, 3.7, 4.3), tone='green', bevel=0); p.box(.3, 7.1, 8.4, (-X - .15, 3.7, 9.6), tone='green', bevel=0); p.face('works', [V((-X + 2, .9, -8.6)), V((-X + 2, .9, 8.6)), V((-X + 2, 7.4, 8.6)), V((-X + 2, 7.4, -8.6))], False, 'soot'); p.box(.5, .5, 22, (-X - .1, 7.5, 2), tone='iron', bevel=0)
    for z in (.9, 2.6, 4.3, 6, 7.7): p.box(.12, 7, .2, (-X, 3.7, z), tone='iron', bevel=0)
    for z in (6, 7.8, 9.6, 11.4, 13.2): p.box(.12, 7, .2, (-X - .34, 3.7, z), tone='iron', bevel=0)
    for z in S2:
        for y in (3, 6.9): 
            if not (z > 0 and y == 3): window(p, (-X - .02, y, z * 15.3), o, 1.5, 1.8)
            if y > 5: window(p, (-X - .02, y, z * 11.8), o, 1.5, 1.8)
        for i in range(6):
            x = -17.5 + i * 7; window(p, (x, 3, z * (Z + .02)), (0, 0, z), 3.4, 3.2, frame='stone', tone='window' if i % 3 else 'dark', bars=3); window(p, (x - 1.3, 7.6, z * (Z + .02)), (0, 0, z), 1.3, 1.5); window(p, (x + 1.3, 7.6, z * (Z + .02)), (0, 0, z), 1.3, 1.5)
        for i in range(7): slab(p, .9, H - .5, .5, (-21 + i * 7, H / 2, z * (Z + .2))); 
        slab(p, X * 2 + .5, .45, .5, (0, H, z * (Z + .15)), bin='works', tone='stone'); slab(p, X * 2, .3, .3, (0, 5.6, z * (Z + .1)), bin='works', tone='stone')
    slab(p, 32, 2.6, 7, (1, T + .2, 0), bin='works', tone='red'); gable(p, -3.5, 3.5, -15, 17, T + 1.5, T + 3.2, tone='red')  # light roof
    for z in S2:
        for i in range(8): p.box(3, 1.4, .1, (-12 + i * 3.8, T + .5, z * 3.55), tone='window', bevel=0)
    for x in (-9, 3, 13): p.lathe('works', [(0, .6), (1.6, .6), (1.7, 1), (2.1, .9), (2.5, .1)], 8, (x, T + 2.6, 0), (0, 1, 0), 'iron')
    slab(p, 1.8, 9, 1.8, (17, 15, 12)); slab(p, 2.3, .5, 2.3, (17, 19.4, 12), bin='works', tone='stone')
    for z, y in ((-14, 0), (-12.6, 0), (16.5, 0)): drum(p, (-X - 2, .8, z), 'rusty' if z < -13 else 'blue')
@part('field.tower')
def _(p):
    slab(p, 9, 11, 9, (0, 5.5, 0)); slab(p, 9.8, .6, 9.8, (0, 11.2, 0), bin='works', tone='stone'); slab(p, 7, 5, 7, (0, 13.8, 0)); slab(p, 9.6, .6, 9.6, (0, 1, 0), bin='works', tone='stone'); slab(p, 11.4, .5, 11.4, (0, 16.4, 0), bin='works', tone='iron')
    for o in ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1)):
        for s in S2:
            for y in (4, 8.4): window(p, V(o) * 4.52 + V((o[2], 0, o[0])) * s * 2.1 + V((0, y, 0)), o, 1.5, 1.8)
        window(p, V(o) * 3.52 + V((0, 13.8, 0)), o, 2, 1.8)
    R = 4.1; ring = lambda r, y: [V((math.sin(a) * r, y, math.cos(a) * r)) for a in ((i + .5) / 8 * math.tau for i in range(8))]
    p.grid('works', [ring(R, 16.6), ring(R, 17.7)][::-1], 'green', smooth=False, flip=True); p.grid('works', [ring(R, 17.7), ring(R + .7, 20.6)], 'window', smooth=False, flip=False); p.grid('works', [ring(R + 1.5, 20.6), ring(R + 1.5, 21.1), ring(.5, 22.6)], 'slate', smooth=False, caps=(True, True), flip=False)
    for a, b in zip(ring(R + .04, 17.7), ring(R + .75, 20.6)): bar(p, a, b, .16, 'white')
    railing(p, [(-5.5, 16.6, -5.5), (5.5, 16.6, -5.5), (5.5, 16.6, 5.5), (-5.5, 16.6, 5.5), (-5.5, 16.6, -5.5)], gap=2.2, tone='white')
    bar(p, (0, 22, 0), (0, 31, 0), .14); 
    for y, l in ((26, 2.6), (28, 1.8), (30, 1)): bar(p, (-l, y, 0), (l, y, 0), .07); bar(p, (0, y, -l), (0, y, l), .07)
    p.lathe('works', [(0, .5), (.3, 1), (.9, 1.1), (1.1, .9)], 10, (3.6, 21.6, -2.5), (-.6, .3, -1), 'iron'); p.lathe('glow', [(1.0, 0.01), (1.02, .85)], 10, (3.6, 21.6, -2.5), (-.6, .3, -1), 'lamp', caps=(False, False))
    for i in range(12): p.box(1.4, .18, .6, (5.2, .6 + i * .75, -4 + i * .68), tone='iron', bevel=0)
@part('field.depot')
def _(p):  # what raiders come for
    for i in range(22):
        a, b, y = i % 5, i // 5 % 4, 2.3 if i > 13 else 0; crate(p, (-6 + a * 2.8 + random.random() * .5, 1.12 + y, -5 + b * 3 + random.random() * .4), 2.2, random.random() * .3, ['wood', 'wood', 'green', 'wood', 'orange'][i % 5])
    for i in range(12): drum(p, (-11 + i % 2 * 1.5, 0, -8 + i // 2 * 1.6), ['rusty', 'blue', 'green', 'orange'][i % 4])
    for i in range(3): drum(p, (-13.5, .62, -4 + i * 1.35), 'rusty', (1, 0, 0))
    p.grid('works', [[V((7 + math.cos(a) * 2.4, max(0, math.sin(a)) * (3 + .3 * math.sin(z * 2)), z)) for a in (i / 7 * math.pi for i in range(8))] for z in (1, 2.2, 3.5, 5, 6)], 'canvas', closed=False, caps=(True, True))
    for s in S2:  # gantry crane
        for z in S2: bar(p, (9 * s, 0, -12 + z * 2.4), (9 * s, 10, -12), .24, 'yellow')
    truss(p, (-10, 10.4, -12), (10, 10.4, -12), 1.3, 8, .2, 'yellow'); p.box(1.6, 1.1, 1.4, (2, 8.9, -12), tone='iron'); bar(p, (2, 8.4, -12), (2, 4.6, -12), .05, 'dark'); crate(p, (2, 3.4, -12), 2.2)
@part('field.flak')
def _(p):
    p.lathe('works', [(0, 5.4), (.25, 5.2)], 18, (0, 0, 0), (0, 1, 0), 'stone'); bags(p, (0, .2, 0), 5); p.lathe('works', [(0, 2), (.5, 1.9), (.9, 1.2), (1.6, .9)], 12, (0, .2, 0), (0, 1, 0), 'iron'); d = V((0, .62, -1)).normalized()
    p.box(2.6, 1.4, 1.8, (0, 2.5, 0), (.5, 0, 0), .12, 'green')
    for s in S2:
        c = V((s * .6, 2.9, -.4)); p.lathe('works', [(0, .3), (1.6, .28), (1.7, .18), (5.4, .13), (5.45, .24), (5.9, .24), (5.95, .1)], 10, c, d, 'gun'); p.box(1.15, 1.8, .12, (s * 1, 3, -1.5), (-.15, 0, 0), .04, 'green')
        p.lathe('works', [(0, .5), (.12, .5)], 10, (s * 1.45, 2.2, .6), (s, 0, 0), 'steel'); p.box(.5, .12, .5, (s * 1.3, 1.6, 1.5), tone='leather'); crate(p, (s * 2.9, .75, 2.2), 1)
@part('field.truck')
def _(p):
    p.box(2.4, .3, 8, (0, 1.1, 0), tone='dark'); p.box(2.2, 1.1, 2, (0, 1.8, -3), tone='green', bevel=.2); p.box(2.3, 2, 1.5, (0, 2.2, -1.3), tone='green', bevel=.15); p.box(2.34, .7, .9, (0, 2.7, -1.3), tone='window', bevel=.02); p.box(1.9, .7, .06, (0, 2.7, -2.07), tone='window', bevel=0)
    p.lathe('works', [(-2.5, .8), (-2.4, 1.1), (2.1, 1.1), (2.2, .8)], 14, (0, 2.4, 1.9), (0, 0, 1), 'orange', scale=(1.1, .95)); p.box(.9, .3, .9, (0, 3.5, 1.9), tone='iron')
    for s in S2:
        for z in (-2.9, 1.2, 2.9): p.lathe('works', [(-.2, .4), (-.2, .62), (.2, .62), (.2, .4)], 12, (s * 1.15, .62, z), (1, 0, 0), 'rubber'); p.lathe('works', [(-.22, .36), (.22, .36)], 8, (s * 1.15, .62, z), (1, 0, 0), 'iron')
        p.box(.7, .12, 1.5, (s * 1.05, 1.35, -2.9), tone='green'); p.lathe('works', [(0, .2), (.2, .1)], 8, (s * .8, 1.8, -4.05), (0, 0, 1), 'lamp')
    p.box(1.3, .9, .08, (0, 1.75, -4.02), tone='iron', bevel=.02)

# ------------------------------------------------------------------ town. Houses are tinted one by one in the game
def house(p, w, d, h, r, dormer=False, shop=False):
    slab(p, w, h, d, (0, h / 2, 0), bin='plaster'); gable(p, -d / 2, d / 2, -w / 2, w / 2, h, h + r, bin='tile', over=.5)
    for x in (-w / 2, w / 2): q = [V((x, h, -d / 2)), V((x, h, d / 2)), V((x, h + r - .1, 0))]; p.face('plaster', [v + V((math.copysign(.03, x), 0, 0)) for v in (q if x < 0 else q[::-1])], False)
    fl = max(1, int(h / 3.2)); n = max(2, int(w / 3))
    for s in S2:
        for f in range(fl):
            for i in range(n):
                x = (i - (n - 1) / 2) * w / n
                if f == 0 and i == n // 2: p.box(1.3, 2.4, .2, (x, 1.2, s * (d / 2 + .02)), tone='green', bevel=0); continue
                window(p, (x, 1.7 + f * 3.2, s * (d / 2 + .02)), (0, 0, s), 1.2, 1.5, False)
        window(p, (s * (w / 2 + .04), h - 1.4, 0), (s, 0, 0), 1.2, 1.5, False)
    slab(p, 1.2, 3.4, 1.2, (w * .28, h + r - .2, d * .1)); p.lathe('works', [(0, .25), (.7, .2)], 6, (w * .28, h + r + 1.4, d * .1), (0, 1, 0), 'orange')
@part('town.a')
def _(p): house(p, 11, 9, 6.6, 4.2)
@part('town.b')
def _(p): house(p, 8, 10, 10, 4.6)
@part('town.c')
def _(p): house(p, 16, 10, 7, 4.4)
@part('town.water')
def _(p):
    for i in range(8): a = i / 8 * math.tau; bar(p, (math.sin(a) * 4.6, 0, math.cos(a) * 4.6), (math.sin(a) * 2.4, 22, math.cos(a) * 2.4), .35, 'stone', 5)
    p.lathe('works', [(0, 1), (22, 1)], 8, (0, 0, 0), (0, 1, 0), 'stone'); p.lathe('works', [(21.5, 2.2), (23, 4.6), (23.4, 5), (28, 5), (28.2, 5.6), (28.7, 5.6)], 16, (0, 0, 0), (0, 1, 0), 'white'); p.lathe('works', [(28.7, 5.6), (30.5, 4.4), (31.6, 2), (32, .4), (33.5, .2)], 16, (0, 0, 0), (0, 1, 0), 'orange')
    for y in (8, 15): r = 4.6 - y * .1; ring = [V((math.sin(a) * r, y, math.cos(a) * r)) for a in (i / 8 * math.tau for i in range(9))]; p.tube(ring, .2, 'stone', 4, smooth=1, caps=False)
@part('town.works')
def _(p):
    slab(p, 26, 11, 16, (0, 5.5, 0))
    for i in range(4):  # saw-tooth roof
        x = -13 + i * 6.5; a = [V((x, 11, -8)), V((x, 11, 8)), V((x, 14.4, 8)), V((x, 14.4, -8))]; p.face('works', a, False, 'window'); p.face('tile', [V((x, 14.4, -8)), V((x, 14.4, 8)), V((x + 6.5, 11, 8)), V((x + 6.5, 11, -8))], False)
        for s in S2: q = [V((x, 11, s * 8)), V((x + 6.5, 11, s * 8)), V((x, 14.4, s * 8))]; p.face('brick', q if s > 0 else q[::-1], False)
        for s in S2: window(p, (x + 3.2, 4.6, s * 8.03), (0, 0, s), 3, 4.4, bars=3)
    for x, h in ((17, 34), (22, 28)): p.lathe('brick', [(0, 2.3), (h * .9, 1.5), (h * .91, 1.8), (h, 1.7)], 12, (x, 0, -3), (0, 1, 0), None, uv=lambda i, j: (j / 3, -[0, .9, .91, 1][i] * 8)); p.lathe('works', [(h - .1, 1.5), (h + .02, 0)], 10, (x, 0, -3), (0, 1, 0), 'soot', caps=(False, False))
    p.lathe('works', [(0, 7), (9, 7), (10, 6), (10.6, 0)], 20, (-24, 0, 0), (0, 1, 0), 'rusty')
    for i in range(10): a = i / 10 * math.tau; bar(p, (-24 + math.sin(a) * 7.5, 0, math.cos(a) * 7.5), (-24 + math.sin(a) * 7.5, 13, math.cos(a) * 7.5), .2)
    p.tube([(-24 + math.sin(a) * 7.5, 13, math.cos(a) * 7.5) for a in (i / 20 * math.tau for i in range(21))], .22, 'iron', 4, smooth=1, caps=False)

# ------------------------------------------------------------------ pirates
@part('camp.hut')
def _(p):  # 48 by 40, the same room as a hangar
    R, L = 21, 18; arc = [(math.cos(a) * R, math.sin(a) * 12.5) for a in (i / 14 * math.pi for i in range(15))]
    for k in range(9):
        z = -L + k * 4; t = random.choice(['rusty', 'iron', 'slate', 'rusty', 'hulld'])
        for i in range(14): a, b = arc[i], arc[i + 1]; g = .25 * (k % 2); q = [V((a[0] * (1 + g * .02), a[1] + g, z)), V((b[0] * (1 + g * .02), b[1] + g, z)), V((b[0] * (1 + g * .02), b[1] + g, z + 4.1)), V((a[0] * (1 + g * .02), a[1] + g, z + 4.1))]; p.face('works', q, True, t if random.random() > .25 else random.choice(['rusty', 'green', 'orange', 'iron']))
        p.tube([(x * 1.012, y * 1.015 + .1, z) for x, y in arc], .28, 'iron', 4, smooth=1)
    for s in S2:
        z = s * L; q = [V((x, y, z)) for x, y in arc]; p.face('works', q if s > 0 else q[::-1], False, 'hulld')
        for i in range(-4, 5): h = 12.3 * math.sqrt(1 - (i * 4.4 / 21) ** 2); p.box(3.6, h, .25, (i * 4.4, h / 2, z + s * .15), (0, 0, random.uniform(-.02, .02)), 0, random.choice(['wood', 'rusty', 'iron', 'rusty']))
        p.box(11, 7.5, .3, (0, 3.7, z + s * .4), tone='soot', bevel=0); p.box(12, .6, .6, (0, 7.6, z + s * .5), tone='wood')
    p.box(.5, 8, 14, (-20.6, 4, 0), tone='soot', bevel=0); p.box(.6, .7, 15, (-20.8, 8.2, 0), tone='wood'); p.lathe('works', [(0, .8), (7, .7), (7.2, 1), (7.6, .9)], 8, (9, 10, 6), (0, 1, 0), 'rusty')
    for i in range(8): p.box(.3, 2.6, .3, (-23, 1.3, -14 + i * 4), (0, 0, .5 * (-1) ** i), 0, 'wood')
@part('camp.tower')
def _(p):
    for a in S2:
        for b in S2: bar(p, (a * 4, 0, b * 4), (a * 2.9, 20, b * 2.9), .32, 'wood')
    for y in (1, 7, 13):
        k = 4 - y * .055; m = 4 - (y + 6) * .055
        for s in S2: bar(p, (-k, y, s * k), (m, y + 6, s * m), .18, 'wood'); bar(p, (s * k, y, k), (s * m, y + 6, -m), .18, 'wood'); bar(p, (-k, y, s * k), (k, y, s * k), .2, 'wood'); bar(p, (s * k, y, -k), (s * k, y, k), .2, 'wood')
    p.box(8.6, .5, 8.6, (0, 20, 0), tone='wood', bevel=0)
    for s in S2: p.box(8.6, 2, .25, (0, 21.3, s * 4.2), tone='rusty', bevel=0); p.box(.25, 2, 8.6, (s * 4.2, 21.3, 0), tone='iron', bevel=0); [bar(p, (s * 3.9, 20, t * 3.9), (s * 3.9, 24.6, t * 3.9), .18, 'wood') for t in S2]
    p.lathe('works', [(24.2, 6.6), (24.5, 6.6), (27, .3)], 4, (0, 0, 0), (0, 1, 0), 'rusty', turn=math.pi / 4, smooth=False); p.lathe('works', [(0, .6), (.3, 1), (1, 1.1)], 10, (-3.6, 22.9, -3.6), (-1, -.3, -1), 'iron'); p.lathe('glow', [(.95, 0.01), (.96, 1)], 10, (-3.6, 22.9, -3.6), (-1, -.3, -1), 'lamp', caps=(False, False))
@part('camp.junk')
def _(p):
    for i in range(26):
        a, r = random.random() * 6.28, random.random() ** .7 * 7; c = (math.cos(a) * r, max(.3, 3.6 - r * .5) * random.random() + .2, math.sin(a) * r); t = random.choice(['rusty', 'iron', 'slate', 'rusty', 'orange', 'hulld']); p.box(random.uniform(1, 4), random.uniform(.1, .6), random.uniform(1, 3), c, [random.uniform(-.9, .9) for _ in range(3)], .05, t)
    for i in range(7): a = random.random() * 6.28; drum(p, (math.cos(a) * 7.5, .6, math.sin(a) * 7.5), 'rusty', (math.cos(a * 3), random.choice([0, 0, 3]), math.sin(a * 3)))
    for i in range(3): p.lathe('works', [(-.3, .5), (-.3, 1), (.3, 1), (.3, .5)], 12, (-3 + i * 2.5, 1 + i * .5, 5), (.4, 1 - i * .3, .3), 'rubber')
    p.tube([(-5, 0, -3), (-3, 5, -2), (2, 6, 0), (5, 2, 2)], .2, 'rusty', 5)
@part('camp.tent')
def _(p):
    for s in S2: p.face('works', [V((s * 3.6, 0, -4)), V((0, 4.4, -4)), V((0, 4.4, 4)), V((s * 3.6, 0, 4))][::s], False, 'canvas'); p.face('works', [V((s * 3.6, 0, -4)), V((0, 4.4, -4)), V((0, 4.4, 4)), V((s * 3.6, 0, 4))][::-s], False, 'soot')
    p.face('works', [V((-3.5, 0, 3.9)), V((3.5, 0, 3.9)), V((0, 4.3, 3.9))], False, 'canvas'); bar(p, (0, 0, -4.1), (0, 4.9, -4.1), .1, 'wood'); bar(p, (0, 0, 4.1), (0, 4.9, 4.1), .1, 'wood'); crate(p, (4.6, .6, -2), 1.1, .4); bags(p, (0, 0, -6.5), 4, -1, 1, 2)
    for s in S2: bar(p, (0, 4.5, s * 4), (s, 0, s * 7), .03, 'bag')

# ------------------------------------------------------------------ wrecks
@part('wreck.bits', 3)
def _(p):  # round a crashed plane: a burnt body with its ribs bare, a torn wing, an engine, panels and crates
    for i in range(8):
        z = i * 1.5; r = 1.25 - i * .09; c = V((13 + i * .25, r * .75, -7 + z)); ring = [c + V((math.cos(a) * r, math.sin(a) * r * 1.1, 0)) for a in (k / 12 * math.tau for k in range(13))]; p.tube(ring if i % 3 else ring[:9], .07, 'rusty', 4, smooth=1, caps=False)
    for a in (0, .9, 1.9, 2.9, 3.9, 5): p.tube([(13 + i * .25 + math.cos(a) * (1.25 - i * .09), (1.25 - i * .09) * .75 + math.sin(a) * (1.25 - i * .09) * 1.1, -7 + i * 1.5) for i in range(0, 8 if a < 3 else 5)], .055, 'burnt', 4, smooth=1)
    p.grid('works', [[V((13 + i * .25 + math.cos(a) * (1.3 - i * .09), (1.3 - i * .09) * .75 + math.sin(a) * (1.3 - i * .09) * 1.1, -7 + i * 1.5)) for a in (k / 6 * 2.6 - .6 for k in range(7))] for i in range(3, 8)], 'hulld', closed=False, flip=False); p.grid('works', [[V((13 + i * .25 + math.cos(a) * (1.28 - i * .09), (1.28 - i * .09) * .75 + math.sin(a) * (1.28 - i * .09) * 1.1, -7 + i * 1.5)) for a in (k / 6 * 2.6 - .6 for k in range(7))] for i in range(3, 8)], 'soot', closed=False, flip=True)
    m = V((-13, .4, 4))  # the wing
    for i in range(7): c = m + V((i * 1.05, i * .16, i * .3)); p.box(.07, .34, 2.6, c, (.03 * i, .28, .12), .01, 'iron')
    for z in (-.7, .5): bar(p, m + V((-.6, .1, z)), m + V((7.4, 1.25, z + 2)), .08, 'iron')
    p.box(4.2, .06, 2.5, m + V((1.6, .42, .5)), (0, .28, .15), 0, 'orange'); p.box(1.6, .05, 2.2, m + V((5.6, 1.05, 1.8)), (.15, .3, .3), 0, 'hull')
    e = V((4, .9, -13)); p.lathe('works', [(0, .8), (.7, .8), (1, .45), (1.5, .4)], 14, e, (.3, .25, -1), 'iron')
    for i in range(9): a = i / 9 * math.tau; d = V((math.sin(a), math.cos(a), .3)); p.lathe('works', [(0, .2), (.3, .32), (.4, .22), (.5, .32), (.6, .22), (.7, .32), (.9, .2)], 8, e + d * .6, d, 'gun')
    p.box(.4, 3.2, .12, e + V((.7, 1.4, -1.6)), (.3, .3, .5), .04, 'dark'); p.box(.4, 2.6, .12, e + V((-.8, -.3, -1.6)), (.3, .3, 1.4), .04, 'dark')
    for i in range(18): a, r = random.random() * 6.28, random.uniform(8, 21); p.box(random.uniform(.8, 3), .07, random.uniform(.5, 1.8), (math.cos(a) * r, random.uniform(.1, .5), math.sin(a) * r), (random.uniform(-.6, .6), a, random.uniform(-.6, .6)), 0, random.choice(['rusty', 'hull', 'iron', 'hulld', 'orange']))
    for i in range(6): a = i * 1.1 + .4; crate(p, (math.cos(a) * 10.5, .8, math.sin(a) * 10.5), 1.7, a, 'wood'); 
    for i in range(4): a = i * 1.5 + 1; drum(p, (math.cos(a) * 13, .6, math.sin(a) * 13), 'rusty', (math.sin(a), 0, math.cos(a)))
@part('crate', 2)
def _(p): crate(p, (0, 0, 0), 2.6)
@part('crate.gold', 2)
def _(p): crate(p, (0, 0, 0), 2.6, tone='orange')

# ------------------------------------------------------------------ the airship
HR = lambda z: math.sqrt(max(0, 1 - (abs(z) / 235) ** 2.4)) * 38
W, L = 34, 165
@part('ship.hull', 24)
def _(p):  # the right one of the two gas hulls. Its middle is 0,0,0
    zs = [-235, -233, -228, -218, -204] + [z + d for z in range(-190, 191, 19) for d in (-3.5, 3.5)] + [204, 218, 228, 233, 235]
    cut = lambda lo, hi, tone: (lambda q: p.lathe('hull', [(z, HR(z)) for z in q], 40, (0, 0, 0), (0, 0, 1), tone, caps=(False, False), uv=lambda i, j: (q[i] / 24, j / 40 * 10)))([z for z in zs if lo <= z <= hi])
    for lo, hi, tone in ((-235, -174.5, 'slate'), (-174.5, -110.5, None), (-110.5, -79.5, 'red'), (-79.5, 117.5, None), (117.5, 148.5, 'red'), (148.5, 174.5, None), (174.5, 235, 'slate')): cut(*[min(zs, key=lambda z: abs(z - q)) for q in (lo, hi)], tone)  # each colour meets the next under a ring
    for z in range(-190, 191, 19): r = HR(z); big = z % 38 == 0; p.lathe('works', [(z - .7, r - .2), (z - .5, r + (1.1 if big else .55)), (z + .5, r + (1.1 if big else .55)), (z + .7, r - .2)], 40, tone='hulld' if big else 'hull', caps=(False, False))
    for s, t in ((-1, 'hulld'), (1, 'hulld')): q = [(s * a, HR(a) + .5) for a in (235.5, 233, 228, 222)]; q = q if s < 0 else q[::-1]; p.lathe('works', q if s < 0 else q, 32, tone=t, caps=(False, False))
    p.lathe('works', [(-246, .4), (-240, 1.2), (-236, 3), (-232, 11)], 14, tone='iron'); p.lathe('glow', [(236, .1), (236.5, 1)], 8, tone='lamp')
    path = [(0, HR(z) + 1.3, z) for z in range(-200, 201, 10)]; p.tube([(x, y - .1, z) for x, y, z in path], [1.2] * len(path), 'iron', 4, smooth=1)  # walkway along the top
    for s in S2: railing(p, [(s * 1.5, y, z) for x, y, z in path[::2]], 1.4, 7)
    for z in range(-171, 172, 38):
        for s in S2: a = .5 * s; r = HR(z); p.lathe('works', [(-.4, 2.2), (.6, 2.2), (.8, 1.7)], 12, (math.sin(a) * r, math.cos(a) * r, z + 9), (math.sin(a), math.cos(a), 0), 'iron'); a = .95 * s; r = HR(z + 9); p.box(5, 1, 7, (math.sin(a) * r, math.cos(a) * r, z + 9), (0, 0, -a), .2, 'hulld')
    for z in (-120, 0, 120): p.lathe('works', [(0, 4), (1.2, 4), (1.3, 3.2), (2.6, 2.8), (3, 1.2)], 14, (0, HR(z) + .8, z), (0, 1, 0), 'iron'); [p.lathe('works', [(0, .3), (6, .2)], 6, (x, HR(z) + 3, z - 1), (0, .5, -1), 'gun') for x in (-.7, .7)]
    def fin(at, d, span, n):  # ribbed tail planes
        d, n = V(d), V(n); t = lambda u, k: (1.9 - u * 1.3) * (1 if 0 < k < 3 else .12); ch = [(0, 0), (.3, 1), (.7, 1), (1, 0)]; rows = []
        for u in (0, .25, .5, .75, 1): z0, z1 = 166 + u * 32, 224 + u * 10; k = [V(at) + d * (span * u) + V((0, 0, z0 + (z1 - z0) * f)) + n * s * t(u, i) for s, seq in ((1, list(enumerate(f for f, _ in ch))), (-1, list(enumerate(f for f, _ in ch))[::-1])) for i, f in seq]; rows.append(k)
        for i, (a, b) in enumerate(zip(rows, rows[1:])): p.grid('hull', [a, b], None, smooth=False, caps=(False, i == 3), flip=n.cross(V((0, 0, 1))).dot(d) < 0, uv=lambda q, j, i=i: ((i + q) * .6, j * .5))
        for i in range(1, 9): z = .1 + i / 10; [bar(p, V(at) + d * span * .1 + V((0, 0, 170 + 54 * z)) + n * s * 1.9, V(at) + d * span * .97 + V((0, 0, 198 + 36 * z)) + n * s * .7, .22, 'hulld', 3) for s in S2]
        for s in S2: bar(p, V(at) + d * 2 + V((0, 0, 208)) + n * 2 * s, V(at) + d * span + V((0, 0, 227)) + n * .7 * s, .35, 'dark')
    fin((0, 16, 0), (.12, 1, 0), 40, (1, 0, 0)); fin((0, -16, 0), (.1, -1, 0), 26, (1, 0, 0)); fin((16, 0, 0), (1, 0, 0), 42, (0, 1, 0))
    for z in (-92, 38):  # engine pods, outboard
        c = V((49, -8, z)); p.hull('works', [(z - 13, 3.4, 3.4, -8, 2), (z - 11, 5.2, 5.2, -8, 2.2), (z + 4, 5, 5.6, -8, 2.4), (z + 14, 1.4, 1.8, -7, 2)], 18, 2, 'hulld', x=49); p.lathe('works', [(-14, 4.2), (-13.4, 4.8), (-12, 5), (-11.6, 4.6)], 20, c, tone='steel', caps=(False, False)); p.lathe('works', [(-13, 4.2), (-12.8, 0)], 16, c, tone='soot', caps=(False, False))
        for i in range(9): a = i / 9 * math.tau; d = V((math.sin(a), math.cos(a), 0)); p.lathe('works', [(0, .5), (.5, .8), (.8, .5), (1.1, .8), (1.4, .5), (1.7, .8), (2.1, .5)], 7, c + V((0, 0, -12.8)) + d * 1.9, d, 'gun')
        for y in S2: p.tube([(HR(z) * .86, 0 + y * 6 - 6, z - 3), (45, -8 + y * 2, z - 2)], .9, 'iron', 6); p.tube([(HR(z) * .86, y * 6 - 6, z + 7), (45, -8 - y * 2, z + 2)], .6, 'iron', 6)
        for i in range(4): p.tube([(49 + 3.5, -4.6, z - 6 + i * 2.6), (53.6, -2.4, z - 5.6 + i * 2.6), (54, .4, z - 4 + i * 2.6)], .55, 'burnt', 7)
@part('ship.prop', 4)
def _(p):
    for i in range(4):
        a = i * math.pi / 2; rows = []
        for f, c, tw in ((1.5, 1.2, 1.1), (4, 2.6, .8), (8, 2.8, .5), (11, 2.2, .36), (12.4, .9, .3)): rows.append([V((x * math.cos(a) + f * math.sin(a), -x * math.sin(a) + f * math.cos(a), z)) for x, z in ((c / 2 * math.cos(tw), c / 2 * math.sin(tw)), (0, .22), (-c / 2 * math.cos(tw), -c / 2 * math.sin(tw)), (0, -.22))])
        for k in range(4): p.grid('works', rows[k:k + 2], 'wood' if k < 3 else 'yellow', flip=False, caps=(False, k == 3)); 
    p.lathe('works', [(-3.4, .1), (-2.6, 1.1), (-1, 1.8), (.8, 1.9)], 14, tone='orange')
@part('ship.deck', 16)
def _(p):  # everything between the hulls but the painted deck itself. The deck is y 0
    p.box(W * 2 + 1, 2.4, L * 2, (0, -1.35, 0), tone='hulld', bevel=0); 
    for e in S2: p.box(W * 2 + 1.4, 3.6, 1.4, (0, -1.9, e * L), tone='dark', bevel=.3); p.lathe('works', [(-W, 1.9), (W, 1.9)], 12, (0, -1.9, e * (L - .4)), (1, 0, 0), 'hulld')
    for s in S2:
        truss(p, (s * W, -2.6, -L), (s * W, -2.6, L), 12, 22, .55); truss(p, (s * 14, -2.6, -L), (s * 14, -2.6, L), 12, 22, .45)
        for z in range(-150, 151, 30):
            bar(p, (s * W, -3, z), (s * 48, -7, z), .8); bar(p, (s * W, -14.6, z), (s * 46, -20, z), .8); bar(p, (s * W, -3, z), (s * 46, -20, z), .5); bar(p, (s * W, -14.6, z), (s * 45, -5, z + 14), .4); bar(p, (-W * s, -14.6, z), (s * 14, -3, z), .4)
        for z in range(-140, 141, 40): p.box(6, .4, 22, (s * (W + 3.4), -2, z), tone='iron', bevel=0); railing(p, [(s * (W + 6.3), -1.8, z - 11), (s * (W + 6.3), -1.8, z + 11)], 1.3, 3.5); [bar(p, (s * (W + 6), -2, z + k), (s * W, -7, z + k), .25) for k in (-9, 0, 9)]
        for z in range(-155, 156, 15): p.lathe('works', [(0, .5), (.5, .35)], 6, (s * (W - .8), 0, z), (0, 1, 0), 'iron'); p.ball('glow', .42, (s * (W - .8), .7, z), 'lamp', 6)
        for z in (-120, 100):  # gun tubs
            c = V((s * (W + 5.5), -3, z + 20)); p.lathe('works', [(-1.5, 2), (0, 4.4), (1.8, 4.6), (1.8, 4.2), (.2, 4)], 14, c, (0, 1, 0), 'hulld', caps=(True, True)); [p.lathe('works', [(0, .28), (2, .25), (2.1, .16), (6, .12)], 8, c + V((x, 1.6, 0)), (s * .7, .6, 0), 'gun') for x in (-.5, .5)]
    for z in range(-150, 151, 30): bar(p, (-W, -14.6, z), (W, -14.6, z), .6); bar(p, (-W, -3, z), (W, -3, z), .6)
    for z in (-118, -106, -94): bar(p, (-W + 4, .22, -z), (W - 4, .22, -z), .09, 'dark')  # wires that catch a plane
    # rooms hung below
    p.box(24, 15, 92, (0, -12, 4), tone='slate', bevel=1.2); p.box(18, 7, 60, (0, -22, -2), tone='hulld', bevel=1); p.box(12, 4, 24, (0, -27, -14), tone='hulld', bevel=.8)
    for s in S2:
        for i in range(12):
            z = -36 + i * 7.2; p.lathe('works', [(0, 1.9), (.3, 1.9), (.35, 1.5)], 12, (s * 12, -10, z), (s, 0, 0), 'iron'); p.lathe('glow' if i % 3 == 0 else 'works', [(.3, .01), (.36, 1.45)][::-1], 12, (s * 12, -10, z), (s, 0, 0), 'lit' if i % 3 == 0 else 'window', caps=(False, False)); p.box(.3, .5, 3, (s * 12.05, -14.5, z), tone='iron', bevel=0)
        for i in range(14): p.box(.25, 1.6, 2.6, (s * 9.05, -21.4, -29 + i * 4.1), tone='lit' if i % 4 == 1 else 'window', bevel=0)
        for i in range(6): p.box(.25, 1.6, 2.6, (s * 6.05, -26.8, -24 + i * 4), tone='window', bevel=0)
    for e, z in ((1, 50), (-1, -42)):
        for x in (-7, 0, 7): p.lathe('works', [(0, 2.8), (.4, 2.8), (.5, 2.2)], 14, (x, -11, z), (0, 0, e), 'iron'); p.lathe('works', [(.42, 2.2), (.44, .01)], 14, (x, -11, z), (0, 0, e), 'window', caps=(False, False))
    # the island: bridge, funnel, mast
    x, z = 41.5, 28; p.box(13, 9, 30, (x, 4.5, z), tone='white', bevel=.3); p.box(11, 5, 22, (x, 11.4, z - 1), tone='white', bevel=.3); p.box(12.4, 4, 15, (x, 15.8, z - 3), tone='slate', bevel=.4); p.box(14.5, .5, 18, (x, 18, z - 3), tone='iron', bevel=.1); p.box(7, 2.6, 8, (x, 19.4, z - 2), tone='white', bevel=.2); p.box(15, .5, 32, (x, 9, z), tone='iron', bevel=.1)
    for i in range(7):
        for y, d in ((3, 6.55), (6.5, 6.55)): p.box(.2, 1.3, 2.1, (x - d, y, z - 11.5 + i * 3.8), tone='lit' if (i * 3 + int(y)) % 5 == 0 else 'window', bevel=0)
        p.box(.2, 1.7, 2.3, (x - 5.55, 11.6, z - 10 + i * 2.9), tone='window', bevel=0)
    for i in range(6): p.box(.2, 1.9, 2.1, (x - 6.25, 16.2, z - 9 + i * 2.4), tone='lit' if i in (1, 4) else 'window', bevel=0)
    for i in range(5): p.box(1.9, 1.9, .2, (x - 4.8 + i * 2.4, 16.2, z - 10.55), tone='window', bevel=0)
    railing(p, [(x - 7.3, 9.2, z - 15.8), (x - 7.3, 9.2, z + 15.8), (x + 7.3, 9.2, z + 15.8)]); railing(p, [(x - 7, 18.2, z + 5.8), (x - 7, 18.2, z - 11.8), (x + 7, 18.2, z - 11.8)])
    p.lathe('works', [(0, 4), (14, 3.6), (14.2, 4), (15.4, 4), (15.5, 3.5), (21, 3.3), (21.1, 3.7), (22, 3.7), (22, 3.1), (20, 3)], 18, (x + 1, 4, z + 21), (0, 1, .06), 'rusty', caps=(True, True), scale=(.75, 1.2)); p.tube([(x - 2.6, 4, z + 18), (x - 2.6, 24, z + 19)], .35, 'copper', 6)
    for a in S2:
        for b in S2: bar(p, (x + a * 1.9, 20, z + 2 + b * 1.9), (x + a * .35, 47, z + 2 + b * .35), .2)
    for i in range(7):
        k, m = 1.9 - i * .22, 1.9 - (i + 1) * .22; y = 20 + i * 3.8
        for s in S2: bar(p, (x - k, y, z + 2 + s * k), (x + m, y + 3.8, z + 2 + s * m), .1, n=3); bar(p, (x + s * k, y, z + 2 - k), (x + s * m, y + 3.8, z + 2 + m), .1, n=3)
    for y, l in ((34, 6), (39, 8), (44, 4)): bar(p, (x - l, y, z + 2), (x + l, y, z + 2), .14); bar(p, (x, y, z + 2 - l * .6), (x, y, z + 2 + l * .6), .1); [bar(p, (x + s * l, y, z + 2), (x + s * l, y + 2, z + 2), .06) for s in S2]
    bar(p, (x, 47, z + 2), (x, 54, z + 2), .1); p.ball('glow', .5, (x, 54, z + 2), 'red_light', 6); p.lathe('works', [(0, .3), (.5, 1.6), (1.2, 2.4), (1.1, 2.2), (.5, 1.3)], 14, (x - 2, 22.4, z - 4), (-.6, .25, -1), 'iron', caps=(True, True)); p.lathe('works', [(0, .5), (.8, 1), (1.4, 1)], 10, (x - 4, 19.4, z - 9), (-.5, .1, -1), 'iron'); p.lathe('glow', [(1.3, .01), (1.35, .9)][::-1], 10, (x - 4, 19.4, z - 9), (-.5, .1, -1), 'lamp', caps=(False, False))
    for s in S2: bar(p, (x, 44, z + 2), (x + s * 3, 0, z + 2 - s * 52), .05, 'dark', 3)
    # deck crane and stores, kept off the runway
    c = V((38, 0, -28)); p.lathe('works', [(0, 2), (3, 1.6), (3.2, 2.1), (4.6, 2.1)], 12, c, (0, 1, 0), 'yellow'); truss(p, c + V((0, 5.5, 0)), c + V((-6, 17, -17)), 1.4, 7, .2, 'yellow'); p.box(3, 2.6, 3, c + V((1, 5.6, 2)), tone='yellow', bevel=.2); bar(p, c + V((-6, 17, -17)), c + V((-6, 7, -17)), .07, 'dark')
    for i in range(7): crate(p, (30.5 + i % 2 * 2.5, 1.1 + (2.3 if i > 4 else 0), 62 + i % 5 // 2 * 2.6), 2.2, i * .1, ['wood', 'green', 'orange'][i % 3])
    for i in range(6): drum(p, (-31 + i % 2 * 1.5, 0, 58 + i // 2 * 1.6), ['rusty', 'blue'][i % 2])

# ------------------------------------------------------------------ the machinery: iron, steam and fire on top of everything above
def more(name):
    def go(fn): p = next(q for q in parts if q.name == name); random.seed(name + '+'); fn(p); return fn
    return go
def flange(p, c, aim, r, tone='brass'): p.lathe('works', [(-r * .3, r), (-r * .3, r * 1.4), (r * .3, r * 1.4), (r * .3, r)], 10, c, aim, tone, caps=(False, False))
def pipe(p, pts, r, tone='copper', joints=(), n=7):
    p.tube(pts, r, tone, n)
    for i in joints: a, b = V(pts[max(0, i - 1)]), V(pts[min(len(pts) - 1, i + 1)]); flange(p, pts[i], b - a, r)
def funnel(p, at, h, r, tone='burnt', rake=0, band='red', n=16, base=True):
    """A smokestack with a flared crown, and fire down inside it."""
    d = V((0, 1, rake)).normalized(); prof = ([(0, r * 1.5), (h * .06, r * 1.5), (h * .1, r * 1.05)] if base else [(0, r)]) + [(h * .45, r), (h * .46, r * 1.12), (h * .5, r * 1.12), (h * .51, r), (h * .84, r * .96), (h * .9, r * 1.3), (h * .98, r * 1.42), (h, r * 1.34), (h * .96, r * 1.05), (h * .8, r * .85)]
    p.lathe('works', prof, n, at, d, tone, caps=(False, False)); p.lathe('works', [(h * .62, r * 1.03), (h * .74, r * 1.02)], n, at, d, band, caps=(False, False)); p.lathe('works', [(h * .9, r * 1.33), (h * .93, r * 1.45), (h * .965, r * 1.45)], n, at, d, 'brass', caps=(False, False)); p.lathe('glow', [(h * .9, r * .98), (h * .901, .002)], 12, at, d, 'ember', caps=(False, False))
def cog(p, c, r, aim, teeth=16, w=.5, tone='brass', hub='iron'):
    """A gear wheel with spokes, facing along aim."""
    c, m = V(c), V((0, 0, 1)).rotation_difference(V(aim)); at = lambda a, q, z=0: c + m @ V((math.sin(a) * q, math.cos(a) * q, z)); p.lathe('works', [(-w / 2, r * .7), (-w / 2, r * .9), (w / 2, r * .9), (w / 2, r * .7), (-w / 2, r * .7)], 24, c, aim, tone, caps=(False, False)); p.lathe('works', [(-w * .6, r * .22), (w * .6, r * .22), (w * .9, r * .1)], 10, c, aim, hub)
    for i in range(6): a = i / 6 * math.tau; p.tube([at(a, r * .18), at(a, r * .74)], r * .06, tone, 4)
    for i in range(teeth):
        a = i / teeth * math.tau; h = math.pi / teeth * .5; lo, hi = [at(a + k * h, r * .88, z * w / 2) for k, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [at(a + k * h * .65, r * 1.08, z * w / 2) for k, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; p.grid('works', [lo, hi], tone, smooth=False, caps=(False, True), flip=False)
def hazard(p, a, b, h, out, n, t=.12):
    """A striped warning board from a to b, h tall."""
    a, b, o = V(a), V(b), V(out); u = o.cross(b - a).normalized() * h; e = (b - a) / n; k = e * .5; o = o * t
    p.face('works', [a + o, b + o, b + u + o, a + u + o], False, 'yellow')
    for i in range(n): q = a + e * i + o * 1.25; p.face('works', [q, q + k, q + k * (2 if i < n - 1 else 1) + u, q + k * (1 if i < n - 1 else 0) + u], False, 'dark')
def boiler(p, c, l, r, aim, tone='rusty', fire=True):
    """A riveted pressure drum with iron bands, a fire door at its front end and a dial."""
    c, d = V(c), V(aim).normalized(); p.lathe('works', [(-l / 2 - r * .35, r * .3), (-l / 2 - r * .2, r * .75), (-l / 2, r), (l / 2, r), (l / 2 + .05, r * 1.06), (l / 2 + r * .12, r * 1.06), (l / 2 + r * .14, r * .9)], 18, c, d, tone)
    for i in range(4): q = (i / 3 - .5) * l * .86; p.lathe('works', [(q - r * .06, r), (q - r * .05, r * 1.06), (q + r * .05, r * 1.06), (q + r * .06, r)], 18, c, d, 'iron', caps=(False, False))
    e = c + d * (l / 2 + r * .14); 
    if fire: p.lathe('works', [(0, r * .42), (r * .1, r * .42), (r * .1, r * .32)], 12, e - V((0, r * .3, 0)), d, 'iron', caps=(False, False)); p.lathe('glow', [(r * .05, .002), (r * .051, r * .34)][::-1], 12, e - V((0, r * .3, 0)), d, 'ember', caps=(False, False))
    p.lathe('works', [(0, r * .22), (r * .1, r * .22), (r * .1, r * .17)], 12, e + V((0, r * .45, 0)), d, 'brass', caps=(False, False)); p.lathe('works', [(r * .05, r * .18), (r * .06, .002)], 12, e + V((0, r * .45, 0)), d, 'white', caps=(False, False))
def horn(p, c, aim, r): p.lathe('works', [(0, r * .2), (r * .8, r * .25), (r * 1.5, r * .5), (r * 1.9, r), (r * 1.85, r * .9), (r * 1.3, r * .3)], 12, c, aim, 'brass', caps=(True, False))
def lamp(p, c, aim, r): p.lathe('works', [(-r * .8, r * .4), (-r * .5, r * .9), (r * .3, r), (r * .4, r * 1.1), (r * .5, r)], 12, c, aim, 'iron'); p.lathe('glow', [(r * .5, r * .9), (r * .55, .002)], 12, c, aim, 'lamp', caps=(False, False))
def coil(p, at, h, r):
    """A Tesla coil: a copper winding under a brass ring."""
    at = V(at); p.lathe('works', [(0, r * 1.2), (h * .1, r * 1.2), (h * .12, r * .5)] + [(h * (.14 + i * .05 + k * .025), r * (.5 if k else .62)) for i in range(13) for k in (0, 1)], 12, at, (0, 1, 0), 'copper'); p.lathe('works', [(h * .84, r * .5), (h * .8, r * 1.3), (h * .86, r * 1.7), (h * .94, r * 1.3), (h * .9, r * .5)], 16, at, (0, 1, 0), 'brass'); p.ball('glow', r * .42, at + V((0, h, 0)), 'lamp', 8)

@more('field.hangar')
def _(p):
    X, Z, H, T = 23, 19, 9.5, 16; f = -X - .02
    cog(p, (f - .25, H + 4.1, 0), 3.1, (-1, 0, 0), 22, .4); hazard(p, (f, 7.9, -8.6), (f, 7.9, 8.6), .8, (-1, 0, 0), 14, .55)
    for s in S2:
        p.box(.5, 7.8, .5, (f - .15, 3.9, s * 8.9), tone='iron', bevel=.05); lamp(p, (f - .5, 9.3, s * 5.6), (-1, -.5, 0), .5); horn(p, (f - .2, H + 5.6, s * 4.1), (-1, .1, s * .3), .55)
        w = s * (Z + .75); pipe(p, [(-21, 6.3, w), (-8, 6.3, w), (6, 6.3, w), (19, 6.3, w), (20.4, 5.2, w), (20.4, 0, w)], .34, 'copper', (1, 2, 3)); pipe(p, [(-21, .2, w), (-21, 5, w), (-19.6, 5.4, w), (-2, 5.4, w), (12, 5.4, w), (17.6, 5.4, w), (18.6, 4.4, w), (18.6, 0, w)], .2, 'iron', (3, 4, 5))
        for x in (-14, 0, 14): cog(p, (x, 6.3, w + s * .42), .62, (0, 0, s), 10, .16, 'red')  # valve wheels
        for x in (-20.7, 21): p.box(1, H, 1, (x, H / 2, s * (Z + .25)), tone='iron', bevel=.08)
    for x, r, h in ((-16, 1.25, 8.5), (18.6, 1.5, 11), (14.2, 1.1, 9)): funnel(p, (x, T - 4 if x < 0 else T - 5.5, 6.4 if x < 0 else -8), h, r, band='yellow')
    boiler(p, (X + 2.4, 3, -5), 13, 2.2, (0, 0, 1)); pipe(p, [(X + 2.4, 5, -9), (X + 2.4, 8, -9), (X + 1.4, 9, -9), (18.6, 11.6, -8)], .5, 'copper', (1, 2)); [p.box(3.4, 1.2, .8, (X + 2.4, .6, z), tone='iron', bevel=0) for z in (-9, -1)]
@more('field.tower')
def _(p):
    for a in S2:
        for b in S2: p.box(.9, 11.2, .9, (a * 4.4, 5.6, b * 4.4), tone='iron', bevel=.08); lamp(p, (a * 5.3, 17.2, b * 5.3), (a, -.35, b), .45)
    pipe(p, [(-4.9, 0, 2.8), (-4.9, 5, 2.8), (-4.9, 10.2, 2.8), (-4, 12.4, 2.8), (-3.8, 16, 2.8)], .26, 'copper', (1, 2)); pipe(p, [(-4.9, 0, 3.5), (-4.9, 5.6, 3.5), (-4.9, 10.2, 3.5), (-3.9, 12.6, 3.4), (-3.8, 16, 3.4)], .15, 'iron', (1, 2))
    for o in ((-1, 0, 0), (0, 0, 1), (0, 0, -1)): c = V(o) * 4.6 + V((0, 6.2, 0)); cog(p, c, 1.35, o, 16, .25); p.lathe('glow', [(.12, .95), (.13, .002)], 16, c, o, 'lit', caps=(False, False)); k = V((o[2], 0, -o[0])); bar(p, c + V(o) * .2, c + V(o) * .2 + V((0, .8, 0)), .06, 'dark', 3); bar(p, c + V(o) * .2, c + V(o) * .2 + k * .55, .07, 'dark', 3)  # clocks
    coil(p, (-2.2, 21.4, 2.2), 6, .9); funnel(p, (3.4, 11, 3.4), 13.5, .62, band='yellow'); [horn(p, (0, 24.4, 0), (math.sin(a), .1, math.cos(a)), .6) for a in (.6, 2.7, 4.8)]
@more('field.depot')
def _(p):
    boiler(p, (-10.5, 2.3, 6), 7, 1.9, (0, 0, -1), 'green', False); pipe(p, [(-10.5, 4.2, 7), (-10.5, 5.6, 7), (-9.4, 6, 7), (-8.2, 5.4, 7), (-8.2, 0, 7)], .26, 'copper', (1, 3)); cog(p, (-10.5, 5.2, 4), .8, (0, 1, 0), 10, .16, 'red'); bar(p, (-10.5, 4, 4), (-10.5, 5.2, 4), .12, 'brass')
    for s in S2: cog(p, (2 + s * 1.15, 9.1, -12), .95, (s, 0, 0), 14, .25); hazard(p, (9 * s - .5, .1, -8.9), (9 * s + .5, .1, -8.9), 2.4, (0, 0, 1), 2)
@more('field.flak')
def _(p):
    for s in S2: cog(p, (s * 1.5, 2.5, 0), 1.05, (s, 0, 0), 16, .2)
    for i in range(8): a = i / 8 * math.tau; p.box(1.5, .5, .2, (math.sin(a) * 5.25, .32, math.cos(a) * 5.25), (0, a, 0), 0, 'yellow' if i % 2 else 'dark')
@more('field.truck')
def _(p):
    p.lathe('works', [(-.1, .05), (0, .62), (1.9, .74), (2, .6)], 12, (0, 1.95, -4.15), (0, 0, 1), 'green')
    for i in range(5): p.box(.07, 1.05 - abs(i - 2) * .14, .1, ((i - 2) * .2, 1.9, -4.24), tone='brass', bevel=0)
    for s in S2:
        pipe(p, [(s * 1.3, 1.2, -2), (s * 1.3, 1.2, -.5), (s * 1.3, 1.8, -.35), (s * 1.3, 4, -.35)], .13, 'burnt', (1, 3)); p.lathe('glow', [(.02, .1), (.021, .002)], 8, (s * 1.3, 4.02, -.35), (0, 1, 0), 'ember', caps=(False, False)); hazard(p, (s * 1.24 - .9 if s > 0 else -2.14 + .9, .75, 4.05), (s * 1.24 if s > 0 else -.34, .75, 4.05), .4, (0, 0, 1), 3)
@more('town.water')
def _(p):
    for y in (24.5, 26.4): p.lathe('works', [(y, 5), (y, 5.14), (y + .4, 5.14), (y + .4, 5)], 16, (0, 0, 0), (0, 1, 0), 'iron', caps=(False, False))
    for i in range(3): pipe(p, [(1.3 + i * .1, 0, .5 - i * .6), (1.3, 11, .5 - i * .6), (1.3, 21.5, .5 - i * .6)], .26, 'copper' if i != 1 else 'iron', (1,))
@more('town.works')
def _(p):
    for z, x in ((8.9, 4), (-8.9, -6)):
        s = math.copysign(1, z); cog(p, (x, 8.4, z), 2.7, (0, 0, s), 20, .5); cog(p, (x + 4.1, 7.3, z), 1.6, (0, 0, s), 12, .5, 'iron', 'brass')
    for i, x in enumerate((-9, -2.5, 4, 10.5)): funnel(p, (x, 10.6, -5 if i % 2 else 4), 9 + i % 2 * 3, 1, band='yellow')
    for y, t, r in ((8.2, 'copper', .5), (6.9, 'iron', .35)): pipe(p, [(-17, y, 2 + r), (-15, y, 2 + r), (-13.2, y, 2 + r)], r, t, (0, 1)); pipe(p, [(13, y, 0), (15, y, 0), (17, y, -1), (17, y, -2)], r, t, (1,))
    boiler(p, (4, 3, 12.4), 15, 2.6, (-1, 0, 0)); [p.box(1, 1.4, 4, (x, .7, 12.4), tone='iron', bevel=0) for x in (-1, 9)]; pipe(p, [(8, 5.4, 12.4), (8, 8.6, 12.4), (8, 9.4, 11), (8, 9.4, 7.8)], .5, 'copper', (1, 2))
@more('camp.hut')
def _(p):
    for x, z, h, r in ((-9, -8, 9, 1.3), (-7, 9, 11, 1.5), (4, -3, 8, 1)): funnel(p, (x, 10, z), h, r, 'rusty', band='red')
    f = -21.1
    for i in range(9): z = -6.6 + i * 1.65; p.lathe('works', [(0, .55), (2.1 - (i % 2) * .5, .02)], 4, (f, 7.9, z), (-.15, -1, 0), 'steel', smooth=False)  # teeth over the door
    c = (f - .1, 10.2, 0); cog(p, c, 2.5, (-1, 0, 0), 14, .3, 'rusty'); p.lathe('glow', [(.16, 1.1), (.17, .002)], 14, c, (-1, 0, 0), 'ember', caps=(False, False))
    for s in S2:
        hazard(p, (f - .2, .2, s * 8 - .7), (f - .2, .2, s * 8 + .7), 7.6, (-1, 0, 0), 1); lamp(p, (f - .6, 9.4, s * 6.8), (-1, -.4, 0), .6)
        for i in range(3): bar(p, (-22.5, 0, s * (10 + i * 2.4)), (-25.2, 4.6, s * (10.4 + i * 2.5)), .2, 'rusty')
    for k in range(5): z = -16 + k * 8; p.lathe('works', [(0, .4), (3, .02)], 5, (0, 12.7, z), (0, 1, 0), 'iron', smooth=False)
    boiler(p, (23.4, 2.6, 0), 9, 2, (0, 0, 1))
@more('camp.tower')
def _(p):
    for i in range(8): a = (i + .5) / 8 * math.tau; d = V((math.sin(a), 0, math.cos(a))); p.lathe('works', [(0, .22), (3, .02)], 4, d * 4.4 + V((0, 20.4, 0)), d + V((0, .55, 0)), 'rusty', smooth=False)
    horn(p, (3.4, 23.6, 3.4), (1, .2, 1), 1); horn(p, (3.4, 23.6, -3.4), (1, .2, -1), 1); p.lathe('works', [(0, 1), (1.2, 1.1), (1.3, 1)], 10, (0, 20.3, 0), (0, 1, 0), 'rusty'); p.lathe('glow', [(1.1, .9), (1.11, .002)], 10, (0, 20.3, 0), (0, 1, 0), 'ember', caps=(False, False))
@more('ship.hull')
def _(p):
    for a in (.62, 1.15, 1.95, 2.45):  # armour belts from nose to tail, with lit portholes along the one by the deck
        for s in S2: p.tube([(math.sin(a) * s * (HR(z) + .35), math.cos(a) * (HR(z) + .35), z) for z in range(-205, 206, 20)], .7 if a in (1.15, 1.95) else .45, 'hulld', 4, smooth=1)
    for i in range(18):
        for s in S2: z = -170 + i * 20; a = 1.36; d = V((math.sin(a) * s, math.cos(a), 0)); c = d * HR(z) + V((0, 0, z)); p.lathe('works', [(-.3, 2), (.5, 2), (.55, 1.5)], 12, c, d, 'brass', caps=(False, False)); p.lathe('glow' if i % 3 else 'works', [(.4, 1.55), (.42, .002)], 12, c, d, 'lit' if i % 3 else 'window', caps=(False, False))
    for s in S2:  # steam mains under the outer skin's shoulder
        for a, t, r in ((1.62, 'copper', .8), (1.72, 'iron', .5)): pts = [(math.sin(a) * s * (HR(z) + 1.1), math.cos(a) * (HR(z) + 1.1), z) for z in range(-150, 151, 30)]; pipe(p, pts, r, t, range(1, 10, 2))
    for z in (-62, -44, 62, 80, 98): funnel(p, (0, HR(z) - 1, z), 17 if z < 0 else 15, 2.3, 'burnt', .25, 'red'); pipe(p, [(0, HR(z) + 1.4, z), (6, HR(z) + 1.2, z + 4), (12, HR(z) * .94 + .6, z + 5), (17, HR(z) * .87, z + 5)], .7, 'copper', (1, 2))
    for i in range(12): a = i / 12 * math.tau; p.tube([(math.sin(a) * (HR(z) + .6), math.cos(a) * (HR(z) + .6), z) for z in (-234.4, -232, -226, -216, -205)], [.3, .5, .6, .6, .4], 'brass', 4, smooth=1)  # ribs of the prow
    for z in (-92, 38):
        c = V((49, -8, z)); p.lathe('works', [(-14.3, 4.3), (-14.5, 4.9), (-13.6, 5.3), (-12.9, 5.2)], 24, c, tone='brass', caps=(False, False)); cog(p, c + V((0, 0, -13.2)), 3.6, (0, 0, -1), 20, .5); p.lathe('works', [(-5, 5.5), (-4.9, 5.75), (-3.9, 5.75), (-3.8, 5.5)], 20, c, tone='iron', caps=(False, False))
        for i in range(3): funnel(p, (49, -3.6, z - 6 + i * 4.4), 8.5, 1, 'burnt', .5, 'yellow', 12)
        p.lathe('works', [(12.5, 1.7), (15.5, 2.3), (15.6, 1.9), (13, 1.4)], 14, c + V((0, .8, 0)), tone='burnt', caps=(False, False)); p.lathe('glow', [(14.01, 1.7), (14, .002)], 12, c + V((0, .8, 0)), tone='ember', caps=(False, False))
@more('ship.deck')
def _(p):
    for e in S2: hazard(p, (-e * W, -3.3, e * (L + .7)), (e * W, -3.3, e * (L + .7)), 2.6, (0, 0, e), 26, .15)
    for s in S2:
        for y, t, r in ((-5.3, 'copper', .55), (-6.9, 'iron', .4), (-8.1, 'copper', .3)): pipe(p, [(s * (W + .9), y, z) for z in range(-150, 151, 25)], r, t, range(1, 12, 2))
        for z in (-26, -4, 18, 40): boiler(p, (s * 15, -17.5, z), 13, 2.3, (0, 0, -1)); pipe(p, [(s * 15, -15.2, z + 3), (s * 15, -12.6, z + 3), (s * 13.6, -11.8, z + 3), (s * 11.6, -11.8, z + 3)], .5, 'copper', (1, 2))
        for z in (-36, 50): cog(p, (s * 9.6, -22, z - 7), 3.1, (s, 0, 0), 18, .6)
        for z in (-165.9, 165.9): lamp(p, (s * (W - 3), -5.4, z), (0, -.15, z), 1.3)
    for i in range(4): x = -4.5 + i * 3; p.lathe('works', [(0, .9), (6, .9), (7, 1.35), (7.05, 1), (5.5, .8)], 12, (x, -18, 51), (0, -.35, 1), 'burnt', caps=(False, False)); p.lathe('glow', [(6.01, .95), (6, .002)], 10, (x, -18, 51), (0, -.35, 1), 'ember', caps=(False, False))
    x, z = 41.5, 28  # the island
    for k in (9.5, 13.6): funnel(p, (x + 1.6, 9, z + k), 15, 1.15, 'rusty', .06, 'yellow')
    for y, t in ((1.3, 'copper'), (7.9, 'iron')): pipe(p, [(x - 6.75, y, z + k) for k in (-14.5, -7, 0, 7, 14.5)], .24, t, (1, 2, 3))
    cog(p, (x - 6.8, 13.6, z + 7.4), 1.7, (-1, 0, 0), 16, .35); p.lathe('glow', [(.2, 1.15), (.21, .002)], 16, (x - 6.8, 13.6, z + 7.4), (-1, 0, 0), 'lit', caps=(False, False)); bar(p, (x - 5.4, 13.6, z + 7.4), (x - 6.9, 13.6, z + 7.4), .3)
    for s in S2: horn(p, (x + s * 3, 21, z - 6.4), (s * .3, .1, -1), 1.1); coil(p, (x + s * 5, 18.2, z + 3.4), 5.5, .8)
    hazard(p, (x - 6.55, .1, z - 15), (x - 6.55, .1, z + 15), .8, (-1, 0, 0), 20, .1)
    cog(p, (38 - 2.3, 5.4, -28), 1.5, (-1, 0, 0), 14, .3)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; only = a[1:]; bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time()
    for p in parts:
        if only and not any(p.name.startswith(o) for o in only): continue
        for lod in (0, 1):
            k = sum(sum(len(q.vertices) - 2 for q in o.data.polygons) for o in finish(p, lod, 32, p.keep, p.reach)); print(f'{p.name:16}{lod} {k:6}  {time.time() - t:.0f}s', flush=True)
    bpy.ops.export_scene.gltf(filepath=a[0], export_format='GLB', export_yup=True, export_apply=False, export_materials='NONE', export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_animations=False, export_skins=False, export_morph=False)
