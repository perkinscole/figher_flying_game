"""Models every plane part and writes them to one file. See README, "The models"."""
import sys, os, math, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from kit import Part, finish, along, top, spline

FW, AFT = (-1.75, .74, .84, 0, 2.3), (1.9, .56, .72, .1, 2.3)  # every engine and tail meets every body on these two rings
S2 = (-1, 1)
parts = []
def part(name):
    def go(fn): p = Part(name); fn(p); parts.append(p); return fn
    return go

# ------------------------------------------------------------------ bodies
ROOF = {'courier': .8, 'mule': .98, 'anvil': .9}
def canopy(p, y, tough=False):
    sec = [(.44, -.06), (.43, .3), (.25, .57)]; sec = [(-a, b) for a, b in sec] + [(a, b) for a, b in reversed(sec)]
    st = [(-1.28, .82, .03), (-.78, 1, 1), (-.28, 1.04, 1.08), (.22, 1.02, 1.08), (.7, .96, 1), (1.15, .8, .8)]
    pt = lambda i, j, g=0: Vector((sec[j][0] * st[i][1] * (1 + g), y + sec[j][1] * st[i][2] * (1 + g), st[i][0]))
    for i in range(5):
        for j in range(5): p.face('glass', [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)][::-1], False)
    r = .034 if tough else .024
    for i in range(6): 
        for j in range(5): p.tube([pt(i, j), pt(i, j + 1)], r * 1.1 if i not in (1, 3) else r * 1.9, 'gun', 4)
    for j in range(6):
        for i in range(5): p.tube([pt(i, j), pt(i + 1, j)], r * (1.5 if j in (0, 5) else 1), 'brass' if j in (0, 5) else 'gun', 4)
    # inside
    p.box(.74, .03, 2.1, (0, y + .0, -.1), tone='soot', bevel=0)
    p.box(.5, .5, .06, (0, y + .2, .5), (-.12, 0, 0), .03, 'iron'); p.box(.3, .2, .1, (0, y + .42, .47), tone='leather', bevel=.04)
    p.lathe('works', [(-.2, .2), (.08, .19), (.2, .09)], 10, (0, y + .02, .28), (0, 1, 0), 'leather', scale=(1.1, .8))
    p.ball('works', .125, (0, y + .33, .24), 'leather', 12, (1, 1.12, 1.08)); p.ball('works', .085, (0, y + .31, .17), 'skinf', 8)
    for s in S2: p.lathe('works', [(0, .045), (.03, .04)], 8, (s * .048, y + .35, .115), (0, 0, -1), 'brass')
    p.box(.62, .22, .05, (0, y + .13, -.66), (.2, 0, 0), .02, 'dark')
    for x in (-.2, 0, .2): p.lathe('works', [(0, .065), (.015, .055)], 10, (x, y + .15, -.63), (0, .2, 1), 'cream')
    p.tube([(0, y + .2, -.72), (0, y + .36, -.76)], .02, 'gun', 6); p.box(.11, .09, .015, (0, y + .39, -.78), (.3, 0, 0), 0, 'brass')
def spine(p, y, w=.3, up=.44):
    p.hull('body', [(.98, w + .03, up, y - .0, 2.2), (1.35, w, up * .9, y - .02, 2.2), (1.9, w * .75, up * .55, y - .1, 2.2), (2.5, .05, .06, y - .24, 2)], 16)
    p.tube([(0, y + .36, 1.5), (0, y + .86, 1.72)], [.018, .006], 'gun', 5); p.lathe('works', [(0, .05), (.06, .03)], 8, (0, y + .3, 1.5), (0, 1, .2), 'iron')
def ribs(p, rings, zs, n=28, w=.05, tone=None, bin='body', grow=.012):
    for z in zs: a, b = [at_z(rings, q) for q in (z - w / 2, z + w / 2)]; p.hull(bin, [(a[0] - .006, a[1], a[2], a[3], a[4]), (a[0], a[1] + grow, a[2] + grow, a[3], a[4]), (b[0], b[1] + grow, b[2] + grow, b[3], b[4]), (b[0] + .006, b[1], b[2], b[3], b[4])], n, 1, tone)
def at_z(rings, z):
    r = spline(rings, 12)
    for a, b in zip(r, r[1:]):
        if a[0] <= z <= b[0]: t = (z - a[0]) / (b[0] - a[0]); return tuple(x + (y - x) * t for x, y in zip(a, b))
    return r[0] if z < r[0][0] else r[-1]
def skin(ring, v):  # a point and its outward direction on a body ring, v as in the picture: 0 belly, .5 top
    z, w, h, y, q = ring; a = v * math.tau; s, c, e = -math.sin(a), -math.cos(a), 2 / q
    return Vector((math.copysign(abs(s) ** e * w, s), y + math.copysign(abs(c) ** e * h, c), z)), Vector((s / w, c / h, 0)).normalized()
def plate(p, rings, z, v, l, h, tone='iron', t=.03, bin='works', rivet=True):
    c, n = skin(at_z(rings, z), v); a = math.atan2(n.y, n.x); p.box(t, h, l, c + n * t * .3, (0, 0, a), .01, tone, bin)
    if rivet:
        u = Vector((-n.y, n.x, 0)); k = max(2, int(l / .13))
        for q in S2: e = c + n * (t * .8) + u * q * (h / 2 - .03); p.rivets(e + Vector((0, 0, -l / 2 + .02)), e + Vector((0, 0, l / 2 - .02)), k, n, .014, 'steel')
def steps(p, rings):
    for v in (.3, .7):
        for z in (.75, 1.15): plate(p, rings, z, v, .2, .09, 'dark', .02, rivet=False)
    for v in (.24, .76): plate(p, rings, -1.15, v, .42, .26, None, .018, 'body', False); plate(p, rings, -.95, v, .05, .05, 'brass', .035, rivet=False)
    p.fine = True
    for v, s in ((.36, -1), (.64, 1)):  # a grab rail and a fuel line
        a = [skin(at_z(rings, z), v) for z in (-.9, -.4, .2)]; p.tube([a[0][0], a[0][0] + a[0][1] * .06, a[1][0] + a[1][1] * .07, a[2][0] + a[2][1] * .06, a[2][0]], .014, 'steel', 5)
    p.fine = False

R = {'courier': [FW, (-1.1, .73, .87, .0, 2.4), (0, .71, .87, .02, 2.4), (1, .65, .81, .06, 2.35), AFT],
     'mule': [FW, (-1.15, .9, 1.02, -.05, 2.7), (0, 1, 1.12, -.08, 2.8), (1, .86, 1, -.02, 2.6), AFT],
     'anvil': [FW, (-1.25, .86, .95, 0, 3.3), (0, .88, .98, 0, 3.4), (1, .8, .92, .03, 3), AFT]}
@part('hull.courier')
def _(p):
    r, y = R['courier'], ROOF['courier']; p.hull('body', r); canopy(p, y); spine(p, y); ribs(p, r, (-1.66, 1.8)); ribs(p, r, (-.55,), tone='iron', bin='works', w=.06); steps(p, r)
    p.hull('works', [(-1.1, .16, .1, -.86, 2.4), (-.8, .2, .15, -.9, 2.4), (.3, .18, .13, -.88, 2.4), (.8, .05, .04, -.82, 2)], 12, 2, 'iron'); p.box(.3, .16, .03, (0, -.94, -1.12), tone='soot', bevel=0)
@part('hull.mule')
def _(p):
    r, y = R['mule'], ROOF['mule']; p.hull('body', r); canopy(p, y); spine(p, y, .32, .42); ribs(p, r, (-1.66, 1.8)); ribs(p, r, (-.6, .6), tone='iron', bin='works', w=.08); steps(p, r)
    b = [(-1.55, .3, .14, -.98, 2.6), (-1.15, .8, .5, -1.05, 3.2), (0, .86, .56, -1.1, 3.4), (1.1, .78, .48, -1.02, 3.2), (1.75, .3, .16, -.8, 2.6)]
    p.hull('body', b, 24, 3, caps=(True, True))
    for z in (-1, -.5, 0, .5, 1): ribs(p, b, (z,), 24, .07, 'iron', 'works', .03)
    for s in S2:  # cargo doors, latches and rope
        p.box(.03, .5, .86, (s * .87, -1.08, 0), tone='iron', bevel=.012); p.box(.05, .1, .2, (s * .89, -1.02, .28), tone='brass'); 
        for z in (-.34, .34): p.box(.05, .56, .06, (s * .885, -1.08, z), tone='steel', bevel=.01)
        p.rivets((s * .89, -.86, -.4), (s * .89, -.86, .4), 7, (s, 0, 0)); p.rivets((s * .89, -1.3, -.4), (s * .89, -1.3, .4), 7, (s, 0, 0))
        p.box(.34, .26, .5, (s * .78, .62, .3), (0, 0, -s * .7), .03, 'leather'); p.tube([(s * .55, .84, .2), (s * .84, .84, .2), (s * 1.0, .5, .2)], .02, 'hose', 5)
@part('hull.anvil')
def _(p):
    r, y = R['anvil'], ROOF['anvil']; p.hull('body', r); canopy(p, y, True); spine(p, y, .36, .5); ribs(p, r, (-1.66, 1.8), grow=.025); steps(p, r)
    for v in (.25, .75):
        for z in (-1.28, -.48, .32, 1.06): plate(p, r, z, v, .76 if z < 1 else .6, .92, 'gun' if z == -.48 else 'iron', .06)
    for v in (.4, .6):
        for z in (-1.3, 1.2): plate(p, r, z, v, .5, .3, 'gun', .05)
    c = [(-1.72, .5, .3, -1.02, 3), (-1.3, .54, .34, -1.05, 3), (-.2, .46, .26, -1.0, 2.8), (.9, .2, .1, -.9, 2.4)]
    p.hull('body', c, 20, 3, caps=(False, True)); p.hull('works', [(-1.8, .52, .32, -1.02, 3), (-1.7, .55, .35, -1.02, 3), (-1.66, .52, .32, -1.02, 3)], 20, 1, 'steel'); p.hull('works', [(-1.6, .47, .27, -1.02, 3), (-1.58, .4, .2, -1.02, 3)], 20, 1, 'soot', caps=(True, False))
    for x in (-.36, -.18, 0, .18, .36): p.box(.035, .56, .1, (x, -1.02, -1.72), tone='gun', bevel=.008)
    for s in S2: p.hull('body', [(1.0, .1, .2, y + .1, 2.6), (1.3, .13, .24, y + .08, 2.6), (2, .04, .06, y - .1, 2)], 10, 2, x=s * .42, caps=(True, True))

# ------------------------------------------------------------------ engines
def jug(p, at, aim, r=.16, l=.5, fins=7, tone='gun', head='iron'):
    prof = [(0, r * .7)]
    for i in range(fins): z = l * (.08 + .74 * i / fins); d = l * .74 / fins; prof += [(z, r * .68), (z + d * .2, r), (z + d * .6, r), (z + d * .8, r * .68)]
    prof += [(l * .84, r * .8), (l * .97, r * .72), (l, r * .3)]; p.lathe('works', prof, 10, at, aim, tone, caps=(False, False))
def radial(p, n, z, r0, l, r, turn=0, tone='gun', rod='brass', inner=.34, rz=.14):
    for i in range(n):
        a = turn + i / n * math.tau; d = Vector((math.sin(a), math.cos(a), 0)); t = Vector((math.cos(a), -math.sin(a), 0)); c = Vector((0, 0, z)) + d * r0
        jug(p, c, d, r, l, tone=tone); e = c + d * l * .93
        for s in S2:
            p.box(.085, .11, .16, e + t * s * r * .55 + d * .02, (0, 0, -a), .02, 'iron'); p.tube([Vector((0, 0, z - rz)) + d * inner + t * s * .05, e + t * s * r * .55 + Vector((0, 0, -rz * .6))], .017, rod, 6)
def blades(name, R, n, tone='gun', hub='yellow', chord=.34, way=1, cone=.42, rad=.27, back=.16):
    p = Part(name); st = [(.13, .1, 1.15, 1), (.22, .15, 1.0, .5), (.38, .28, .8, .2), (.6, .34, .58, .12), (.8, .32, .44, .09), (.895, .28, .38, .08), (.9, .28, .38, .08), (.96, .22, .34, .07), (1, .1, .32, .06)]
    for b in range(n):
        a = b / n * math.tau; rows = []
        for f, c, tw, th in st:
            c *= chord / .34 * R / 1.8; row = []
            for j in range(10):
                q = j / 10 * math.tau; x, z = math.cos(q) * c / 2, math.sin(q) * c / 2 * th; x, z = x * math.cos(tw) - z * math.sin(tw), (x * math.sin(tw) + z * math.cos(tw)) * way
                row.append(Vector((x * math.cos(a) + f * R * math.sin(a), -x * math.sin(a) + f * R * math.cos(a), z)))
            rows.append(row)
        for i in range(len(rows) - 1): p.grid('works', rows[i:i + 2], 'yellow' if st[i][0] >= .9 else tone, flip=True, caps=(False, i == len(rows) - 2))
        p.lathe('works', [(0, .1), (.1, .1), (.12, .125), (.17, .125), (.19, .09)], 10, (0, 0, 0), (math.sin(a), math.cos(a), 0), 'steel')
    k = cone; p.lathe('works', [(-k, .02), (-k * .97, rad * .22), (-k * .8, rad * .52), (-k * .5, rad * .82), (-k * .15, rad * .98), (0, rad), (back, rad), (back + .02, rad * .9)], 20, tone=hub)
    p.lathe('works', [(-k - .09, .03), (-k - .06, .055), (-k + .05, .06)], 8, tone='gun'); parts.append(p)

@part('engine.pigeon')
def _(p):
    p.hull('body', [(-2.18, .5, .5, 0, 2), (-2.1, .66, .7, 0, 2.1), FW], 28, 2); p.lathe('works', [(-2.2, .5), (-2.19, .0)], 20, tone='soot', caps=(False, False))
    p.lathe('works', [(-2.3, .44), (-2.55, .46), (-2.72, .36), (-2.95, .3), (-3.05, .2), (-3.2, .12)], 18, tone='iron')
    radial(p, 9, -2.62, .36, .42, .155, rod='brass')
    p.lathe('body', [(-2.98, .9), (-2.9, .93), (-2.62, .93), (-2.5, .9), (-2.5, .87), (-2.9, .86)], 32, caps=(False, False), tone=None)
    p.lathe('works', [(-2.9, .85), (-3.0, .83), (-3.06, .86), (-3.04, .91), (-2.95, .935), (-2.88, .935)], 32, tone='steel', caps=(False, False))
    for i in range(9):  # brackets that hold the ring
        a = (i + .5) / 9 * math.tau; d = Vector((math.sin(a), math.cos(a), 0)); p.tube([d * .88 + Vector((0, 0, -2.6)), d * .62 + Vector((0, 0, -2.12))], .022, 'iron', 6)
    ring = [Vector((math.sin(a) * .66, math.cos(a) * .66, -2.34)) for a in (i / 24 * math.tau for i in range(25))]; p.tube(ring, .065, 'burnt', 8, caps=False, smooth=1)
    for s in S2:
        p.tube([(s * .6, -.28, -2.34), (s * .84, -.42, -2.2), (s * .9, -.52, -1.85), (s * .9, -.56, -1.2)], [.07, .085, .09, .095], 'burnt', 10); p.lathe('works', [(0, .1), (.1, .115), (.12, .08)], 10, (s * .9, -.56, -1.24), tone='copper')
        p.lathe('works', [(0, .05), (.03, .09), (.16, .09), (.2, .05)], 10, (s * .17, .1, -3.0), (s * .25, .2, -1), 'brass')
    p.tube([(.1, .28, -2.9), (.3, .5, -2.3), (.28, .7, -1.95)], .03, 'copper', 6); p.hull('works', [(-2.5, .17, .1, -.93, 2.6), (-2.2, .2, .14, -.9, 2.6), (-1.7, .1, .06, -.84, 2)], 10, 2, 'iron', caps=(True, True))
blades('prop.pigeon', 1.75, 3)

@part('engine.kestrel')
def _(p):
    r = [(-3.78, .5, .6, -.04, 2.5), (-3.3, .55, .68, -.03, 2.5), (-2.5, .66, .78, 0, 2.4), FW]
    hole = lambda z0, z1, v: -3.45 < (z0 + z1) / 2 < -2.1 and .11 < abs(v - .5) < .235
    p.hull('body', r, 36, 5, skip=hole); p.hull('works', [(-3.7, .42, .5, -.04, 2.5), (-2.5, .5, .5, -.1, 2.4), (-1.8, .6, .6, 0, 2.3)], 20, 1, 'soot', caps=(True, True))
    for s in S2:
        for v in (.5 - .11 * s, .5 - .235 * s):
            p.tube([skin(at_z(r, z), v)[0] for z in (-3.5, -3, -2.5, -2.03)], .026, 'iron', 5)
        for z in (-3.5, -2.78, -2.03): p.tube([skin(at_z(r, z), .5 - q * s)[0] for q in (.11, .15, .19, .235)], .026, 'iron', 5)
        m = Vector((s * .33, .42, -2.78)); t = -s * .62
        p.box(.24, .17, 1.42, m, (0, 0, t), .04, 'red'); p.box(.1, .05, 1.36, m + Vector((s * .055, .085, 0)), (0, 0, t), .015, 'steel'); p.box(.3, .1, 1.46, m + Vector((-s * .065, -.1, 0)), (0, 0, t), .02, 'iron')
        for i in range(6):
            z = -3.35 + i * .228; p.lathe('works', [(0, .035), (.05, .035), (.07, .02)], 6, m + Vector((s * .1, .02, z + 2.78)), (s * .8, .55, 0), 'brass')
            p.tube([m + Vector((s * .15, .05, z + 2.78)), m + Vector((s * .22, -.06, z + 2.8)), m + Vector((s * .1, -.2, z + 2.84))], .013, 'hose', 5)
        p.box(.03, .2, 1.5, (s * .635, .12, -2.76), (0, s * .1, 0), .01, 'iron')
        plate(p, r, -2.75, .5 - s * .36, 1.1, .34, None, .02, 'body', False)
        p.rivets((s * .62, -.1, -3.5), (s * .74, -.1, -1.9), 14, (s, 0, 0))
    p.tube([(0, .66, -3.5), (0, .7, -3), (0, .76, -2.4), (0, .8, -1.9)], .05, 'copper', 8)
    f = [(-4.0, .5, .6, -.04, 2.6), (-3.97, .54, .645, -.04, 2.6), (-3.8, .56, .665, -.04, 2.6), (-3.74, .52, .62, -.04, 2.6)]; p.hull('works', f, 32, 1, 'steel'); p.hull('works', [(-3.92, .44, .54, -.04, 2.6), (-4.0, .5, .6, -.04, 2.6)], 32, 1, 'steel', flip=False); p.hull('works', [(-3.9, .46, .56, -.04, 2.6), (-3.88, .4, .5, -.04, 2.6)], 24, 1, 'soot', caps=(True, False))
    for i in range(-4, 5): x = i * .1; h = (1 - (abs(x) / .5) ** 2.6) ** (1 / 2.6) * 1.14; p.box(.026, h, .1, (x, -.04, -3.93), (0, .3, 0), .006, 'iron')
    p.lathe('works', [(0, .07), (.05, .07), (.06, .05), (.1, .05), (.12, .08), (.16, .07), (.2, .02)], 10, (0, .6, -3.86), (0, 1, 0), 'brass'); p.lathe('works', [(-4.1, .2), (-3.85, .22)], 14, tone='gun')
    c = [(-3.45, .28, .17, -.76, 2.8), (-3.0, .34, .24, -.86, 2.8), (-2.2, .28, .18, -.84, 2.6), (-1.5, .1, .06, -.78, 2)]; p.hull('body', c, 16, 2, caps=(False, True)); p.hull('works', [(-3.5, .27, .16, -.76, 2.8), (-3.46, .3, .19, -.76, 2.8), (-3.4, .28, .17, -.76, 2.8)], 16, 1, 'steel'); p.hull('works', [(-3.44, .27, .16, -.76, 2.8), (-3.43, .2, .1, -.76, 2.8)], 16, 1, 'soot', caps=(True, False))
blades('prop.kestrel', 1.85, 4, cone=.72, rad=.33, chord=.38, back=.1)

@part('engine.furnace')
def _(p):
    p.hull('body', [(-2.12, .7, .74, 0, 2), (-2.0, .86, .9, 0, 2.1), (-1.8, .8, .88, 0, 2.2), FW], 32, 2); p.lathe('works', [(-2.14, .72), (-2.1, 0)], 24, tone='soot', caps=(False, False))
    p.lathe('works', [(-2.1, .5), (-2.5, .48), (-3.2, .46), (-3.4, .36), (-3.7, .28), (-3.85, .2)], 20, tone='iron')
    radial(p, 7, -2.42, .4, .54, .2, tone='iron'); radial(p, 7, -2.98, .4, .54, .2, math.pi / 7, rod='copper')
    p.lathe('works', [(-3.28, .8), (-3.4, .74), (-3.5, .76), (-3.52, .86), (-3.44, .96), (-3.3, 1.0), (-3.16, 1.0), (-3.14, .96), (-3.28, .92)], 36, tone='steel', caps=(False, False)); p.lathe('works', [(-2.2, 1.0), (-2.19, 1.03), (-2.04, 1.0), (-2.03, .9)], 36, tone='gun', caps=(False, False))
    for i in range(7):
        a = (i + .5) / 7 * math.tau + .22; d = Vector((math.sin(a), math.cos(a), 0)); p.box(.17, .03, 1.1, d * 1.0 + Vector((0, 0, -2.68)), (0, 0, -a), .01, None, 'body'); p.rivets(d * 1.015 + Vector((0, 0, -3.2)), d * 1.015 + Vector((0, 0, -2.12)), 9, d, .018)
    for i in range(12): a = i / 12 * math.tau; d = Vector((math.sin(a), math.cos(a), 0)); p.box(.05, .34, .05, d * .6 + Vector((0, 0, -3.42)), (0, 0, -a), .01, 'gun')
    for s in S2:
        for i in range(5): z = -3.05 + i * .24; y = .34 - (i % 2) * .08; p.tube([(s * .8, y, z), (s * 1.0, y + .05, z + .03), (s * 1.16, y + .16, z + .12), (s * 1.24, y + .34, z + .24)], [.07, .08, .085, .095], 'burnt', 9); p.lathe('works', [(0, .08), (-.03, 0)], 9, (s * 1.242, y + .345, z + .242), (s * .4, .8, .5), 'soot', caps=(False, False))
        p.tube([(s * .5, -.55, -3.1), (s * .84, -.72, -2.9), (s * .92, -.66, -2.3), (s * .8, -.5, -1.9)], .12, 'copper', 10)
        for z in (-2.9, -2.5): p.lathe('works', [(-.03, .145), (.03, .145)], 10, (s * .9, -.7, z), tone='steel')
    p.lathe('works', [(-.16, .2), (-.1, .3), (.1, .3), (.16, .2)], 16, (0, -.98, -2.5), (1, 0, 0), 'iron'); p.lathe('works', [(.12, .3), (.16, .34), (.2, .3)], 16, (0, -.98, -2.5), (1, 0, 0), 'brass')
blades('prop.furnace', 1.9, 3, hub='red', chord=.44, rad=.3, cone=.5, back=.14); blades('prop.furnace2', 1.9, 3, hub='steel', chord=.44, rad=.31, cone=.16, back=.12, way=-1)

# ------------------------------------------------------------------ wings
WINGS = {
    'plank': [(.4, -.35, -1.55, 2.75, 1.1), (2.2, -.24, -1.42, 2.3, 1), (4.3, -.08, -1.27, 1.9, .95), (5.9, .06, -1.1, 1.45, .9)],
    'crank': [(.4, -.25, -1.65, 2.9, 1.15), (1.1, -.6, -1.64, 2.75, 1.15), (1.85, -.95, -1.6, 2.62, 1.12), (2.5, -.98, -1.55, 2.5, 1.05), (3.2, -.8, -1.47, 2.35, 1), (6.3, .02, -.95, 1.5, .85)],
    'decker': [(.4, -.55, -1.5, 1.85, 1.05), (3, -.5, -1.45, 1.75, 1), (5.5, -.42, -1.4, 1.6, .95)],
    'scythe': [(.4, -.2, -2.1, 3.4, .8), (1.3, -.2, -1.5, 2.8, .82), (2.2, -.2, -.9, 2.3, .85), (6.1, -.1, 1.15, .9, .75)]}
def tipped(st, k=1):
    x, y, z, c, t = st[-1]; return [*st, (x + c * .12 * k, y, z + c * .07, c * .84, t * .8), (x + c * .2 * k, y, z + c * .22, c * .58, t * .55), (x + c * .235 * k, y, z + c * .4, c * .3, t * .4)]
def thick(st): a = st[0]; b = along(st, .85); c = along(st, 1.25); return [(a[0], a[1], a[2] - .06, a[3] + .12, a[4] * 1.75), (b[0], b[1], b[2] - .02, b[3] + .05, b[4] * 1.35), c, *[s for s in st if s[0] > 1.3]]
def lamp(p, x, st, s, r=.1):
    c = along(st, x); p.lathe('works', [(-.02, r * 1.1), (.12, r * 1.25), (.3, r * .5)], 12, (s * x, c[1] + .01, c[2] - .03), tone='steel'); p.lathe('glow', [(-.05, r * .3), (-.03, r * .62)], 12, (s * x, c[1] + .01, c[2] - .03), tone='lamp', caps=(True, False))
def wing(p, st, straps, wide=None, tips=1.0, root=True):
    p.full = wide or tipped(st)[-1][0]; full = tipped(thick(st) if root else st, tips)
    for s in S2:
        p.wing(full, s)
        for x in straps: p.strap(full, x, s)
        for x in (.45, .68, .9):  # hinge fairings below
            X = .5 + (st[-1][0] - .5) * x; c = along(st, X); p.hull('works', [(c[2] + c[3] * .55, .02, .02, c[1] - .03 * c[3], 2), (c[2] + c[3] * .72, .035, .07, c[1] - .055 * c[3], 2.4), (c[2] + c[3] * .98, .015, .015, c[1] - .01, 2)], 8, 2, 'iron', x=s * X)
        t = full[-2]; p.ball('glow', .035, (s * (t[0] + .03), t[1] + .03, t[2] + .05), 'red_light' if s < 0 else 'green_light', 8)
        c = along(st, 1.02); p.fine = True
        p.tube([(s * .82, c[1] + .36, c[2] + c[3] * .2), (s * 1.0, c[1] + top(c, .3) + .05, c[2] + c[3] * .32), (s * 1.3, along(st, 1.3)[1] + top(c, .4) + .03, c[2] + c[3] * .42), (s * 1.62, along(st, 1.62)[1] + top(c, .5) + .01, c[2] + c[3] * .5)], .02, 'hose', 6)
        p.tube([(s * .82, c[1] + .36, c[2] + c[3] * .24), (s * 1.0, c[1] + top(c, .3) + .05, c[2] + c[3] * .36), (s * 1.4, along(st, 1.4)[1] + top(c, .4) + .02, c[2] + c[3] * .5)], .014, 'copper', 6); p.fine = False
    c = along(st, st[-1][0] * .74); p.tube([(c[0], c[1] - .05, c[2] + .2), (c[0], c[1] - .2, c[2]), (c[0], c[1] - .2, c[2] - .5)], .018, 'steel', 6)
    p.ghosting = True; p.hull('body', [(-4, .5, .6, 0, 2), FW, (0, .72, .87, 0, 2.4), AFT, (4.5, .2, .3, .2, 2)], 16, 1); p.ghosting = False
@part('wings.plank')
def _(p):
    st = WINGS['plank']; wing(p, st, (1.55, 4.0)); 
    for s in S2: lamp(p, 3.4, st, s, .09)
@part('wings.crank')
def _(p):
    st = WINGS['crank']; wing(p, st, (1.3, 2.95, 4.9)); 
    for s in S2:
        lamp(p, 2.45, st, s, .12); c = along(st, 2.15); p.hull('body', [(c[2] - .18, .08, .08, c[1], 2.2), (c[2] + .15, .24, .24, c[1], 2.4), (c[2] + 1.2, .27, .26, c[1] - .02, 2.4), (c[2] + 2.3, .12, .14, c[1], 2.2), (c[2] + 2.9, .02, .03, c[1] + .02, 2)], 14, 2, x=s * 1.98)
@part('wings.decker')
def _(p):
    st = WINGS['decker']; up = [((0 if i == 0 else x * 1.06), y + 1.98, z - .45, c, t) for i, (x, y, z, c, t) in enumerate(st)]; w = tipped(up)[-1][0]; wing(p, st, (1.6, 3.7), w); f = tipped(up)
    for s in S2:
        p.wing(f, s); p.strap(f, 1.9, s); p.strap(f, 3.95, s)
        for x in (.62, 3.7):
            a, b = along(st, x), along(up, x * 1.04)
            for q in (.2, .72): p.hull  # struts stand in pairs
            for q in (.2, .72):
                lo = Vector((s * x, a[1] + (.02 if x > 1 else .9), a[2] + a[3] * q)); hi = Vector((s * x * 1.02, b[1], b[2] + b[3] * q)); p.tube([lo, lo.lerp(hi, .5), hi], [.04, .062, .04], 'wood' if x > 1 else 'iron', 8)
                for e in (lo, hi): p.box(.14, .07, .16, e, tone='steel', bevel=.015)
            if x > 1: p.tube([(s * x, a[1] + .1, a[2] + a[3] * .2), (s * x, b[1] - .1, b[2] + b[3] * .72)], .012, 'steel', 4)
        p.fine = True
        for q in (.25, .68): a, b, c, d = along(st, .7), along(up, 3.8), along(st, 3.7), along(up, .7); p.tube([(s * .7, a[1] + .1, a[2] + a[3] * q), (s * 3.75, b[1], b[2] + b[3] * q)], .011, 'steel', 4); p.tube([(s * 3.7, c[1], c[2] + c[3] * q), (s * .7, d[1], d[2] + d[3] * q)], .011, 'steel', 4)
        p.fine = False; lamp(p, 2.6, st, s)
    p.hull('works', [(-1.75, .1, .07, 1.5, 2), (-1.4, .26, .14, 1.62, 2.4), (-.6, .26, .14, 1.62, 2.4), (-.1, .05, .05, 1.56, 2)], 14, 2, 'brass')
@part('wings.scythe')
def _(p):
    st = WINGS['scythe']; wing(p, st, (1.7, 3.6), tips=1.5)
    for s in S2:
        for x in (2.9, 4.7): c = along(st, x); p.hull('works', [(c[2] - .12, .012, .03, c[1], 2), (c[2] + .25, .018, .17, c[1] + .1, 2.4), (c[2] + c[3] * .85, .01, .05, c[1] + .08, 2)], 8, 2, 'iron', x=s * x)
        p.hull('body', [(-1.85, .06, .05, -.16, 2), (-1.7, .2, .2, -.16, 2.6), (-.6, .24, .22, -.14, 2.6), (.9, .1, .1, -.16, 2)], 14, 2, x=s * 1.08, caps=(False, True)); p.hull('works', [(-1.78, .15, .15, -.16, 2.6), (-1.74, .1, .1, -.16, 2.6)], 14, 1, 'soot', caps=(True, False)); lamp(p, 2.5, st, s, .08)

# ------------------------------------------------------------------ tails
fin_uv = lambda x0, h: (lambda x, f, d: (.03 + .2 * min(1, f) + (.25 if d > 0 else 0), (2 + .96 - .9 * (x - x0) / h) / 3))
flat_uv = lambda full, s: (lambda x, f, d: (.75 + s * min(x / full, 1) * .24, (2 + .03 + .46 * f + (0 if d > 0 else .48)) / 3))
def fin(p, x, y, z, c, tall, lean=.5, t=.85):
    st = [(y, x, z, c, t), (y + tall * .4, x, z + c * lean * .28, c * .88, t), (y + tall * .78, x, z + c * lean * .62, c * .72, t * .9), (y + tall * .95, x, z + c * lean * .86, c * .56, t * .8), (y + tall, x, z + c * lean * 1.1, c * .34, t * .6)]
    p.wing(st, 1, True, groove=.6, uv=fin_uv(y, tall), n=7)
def flats(p, st, s, lift=0):
    t = tipped(st); p.wing(t, s, groove=.6, uv=flat_uv(t[-1][0], s), n=7)
def tailwheel(p, z, y=-.1):
    p.tube([(0, y, z), (0, y - .22, z + .1), (0, -.5, z + .16)], [.07, .055, .04], 'iron', 8)
    for s in S2: p.box(.03, .2, .09, (s * .075, -.54, z + .18), tone='steel', bevel=.01)
    p.lathe('works', [(-.06, .1), (-.055, .17), (-.03, .2), (.03, .2), (.055, .17), (.06, .1)], 14, (0, -.62, z + .2), (1, 0, 0), 'rubber'); p.lathe('works', [(-.065, .09), (.065, .09)], 10, (0, -.62, z + .2), (1, 0, 0), 'iron')
REAR = [AFT, (2.9, .44, .6, .16, 2.25), (3.9, .28, .44, .23, 2.2), (4.9, .13, .28, .29, 2.1), (5.35, .05, .12, .33, 2)]
def rear(p):
    p.hull('body', REAR, 24, 3, caps=(False, True)); ribs(p, REAR, (2.5, 3.5, 4.3), 24, .05); p.ball('glow', .05, (0, .34, 5.4), 'lamp', 8); p.tube([(0, -.3, 3.1), (0, -.44, 3.5), (0, -.46, 4.0)], [.035, .03, .045], 'gun', 6)
    for v in (.3, .7): plate(p, REAR, 2.25, v, .34, .26, None, .018, 'body', False); plate(p, REAR, 3.15, v, .16, .12, 'iron', .02, rivet=False)
@part('tail.rudder')
def _(p):
    rear(p); fin(p, 0, .3, 3.75, 1.75, 1.85); p.hull('body', [(2.2, .04, .06, .78, 2), (3.2, .09, .22, .76, 2.2), (4.2, .1, .36, .74, 2.4), (4.7, .04, .3, .74, 2.2)], 12, 2); tailwheel(p, 4.3)
    for s in S2:
        flats(p, [(.05, .27, 3.85, 1.5, .9), (1.2, .28, 4.05, 1.25, .8), (2.1, .3, 4.25, .95, .7)], s); p.tube([(s * 1.15, .3, 4.5), (s * .06, 1.25, 4.6)], .022, 'steel', 6); p.tube([(s * 1.1, .24, 4.5), (s * .16, -.1, 4.5)], .024, 'iron', 6)
    p.fine = True; p.tube([(0, 1.5, 1.95), (0, 2.1, 4.75)], .007, 'dark', 4); p.fine = False
@part('tail.vee')
def _(p):
    rear(p); tailwheel(p, 4.3)
    for s in S2:
        k = math.sin(.64), math.cos(.64); base = [(.1, 0, 3.65, 1.75, .9), (1.3, 0, 3.98, 1.4, .8), (2.45, 0, 4.35, .95, .7)]; q = Part('x'); flats(q, base, s)
        for b, pts, *r in q.faces: p.faces.append((b, [Vector((v.x * k[1] - s * v.y * k[0], .36 + abs(v.x) * k[0] + v.y * k[1], v.z)) for v in pts], *r))
        p.hull('body', [(3.4, .03, .04, .5, 2), (4.0, .11, .13, .52, 2.3), (5.1, .03, .05, .48, 2)], 10, 2, x=s * .16)
        p.tube([(s * .95, 1.02, 4.5), (s * .12, .1, 4.5)], .026, 'iron', 6)
@part('tail.fork')
def _(p):
    st = [AFT, (2.2, .46, .6, .12, 2.2), (2.45, .34, .44, .13, 2.1)]; p.hull('body', st, 24, 2); p.hull('works', [(2.4, .36, .46, .13, 2.1), (2.46, .38, .48, .13, 2.1), (2.5, .34, .43, .13, 2.1)], 24, 1, 'steel')
    p.hull('glass', [(2.47, .33, .42, .13, 2), (2.72, .29, .37, .13, 2), (2.9, .17, .22, .13, 2), (2.98, .03, .04, .13, 2)], 12, 1); p.hull('works', [(2.46, .32, .41, .13, 2), (2.47, .2, .2, .13, 2)], 12, 1, 'dark', caps=(False, True))
    for a in range(6): a = a / 6 * math.tau; p.tube([(math.sin(a) * r * .8, .13 + math.cos(a) * r, z) for z, r in ((2.47, .42), (2.72, .37), (2.9, .22), (2.98, .05))], .016, 'iron', 4)
    for s in S2:
        b = [(-1.35, .05, .06, -.1, 2), (-1.1, .2, .22, -.1, 2.2), (0, .31, .34, -.1, 2.3), (1.4, .26, .3, -.03, 2.2), (3, .18, .22, .07, 2.1), (4.7, .12, .18, .17, 2.1), (5.3, .04, .08, .2, 2)]
        p.hull('body', b, 18, 3, x=s * 1.72, caps=(True, True)); p.hull('works', [(-1.42, .1, .11, -.1, 2), (-1.3, .15, .165, -.1, 2), (-1.12, .215, .235, -.1, 2.2)], 18, 1, 'steel', x=s * 1.72, caps=(True, False))
        for z in (-.75, .9, 2.4): r = at_z(b, z); p.hull('works', [(z - .04, r[1] + .004, r[2] + .004, r[3], r[4]), (z - .03, r[1] + .018, r[2] + .018, r[3], r[4]), (z + .03, r[1] + .018, r[2] + .018, r[3], r[4]), (z + .04, r[1] + .004, r[2] + .004, r[3], r[4])], 18, 1, 'iron', x=s * 1.72)
        p.hull('body', [(-.9, .05, .42, -.5, 3), (0, .1, .45, -.5, 3), (1.1, .04, .42, -.5, 3)], 12, 2, x=s * 1.72, caps=(True, True))
        fin(p, s * 1.72, .05, 3.85, 1.5, 1.75); fin(p, s * 1.72, .2, 4.1, 1.0, -.75, .3)
        p.tube([(s * 1.72, 1.6, 4.75), (s * 1.2, 1.72, 4.75), (0, 1.74, 4.75)], .05, None, 8, 'body'); p.tube([(s * 1.72, .9, 4.7), (s * .9, 1.72, 4.75)], .026, 'iron', 6); p.ball('glow', .05, (s * 1.72, .22, 5.36), 'lamp', 8)
        f = flat_uv(1.72, s); p.wing([(0, .42, 4.1, 1.05, .8), (1.72, .42, 4.1, 1.05, .8)], s, groove=.6, uv=f, n=7)
    tailwheel(p, 1.95, -.4)

# ------------------------------------------------------------------ guns. Pods hang from the wing at their own 0,0,0
def barrel(p, x, y, z, r, l, tone='gun', rings=7, brake=True, n=12):
    """z is where it starts, and it runs forward by l."""
    pr = [(0, r * 1.7), (-l * .05, r * 1.7)]; a, b = l * .07, l * .62
    for i in range(rings): q = a + (b - a) * i / rings; d = (b - a) / rings; pr += [(-q, r * 1.15), (-q - d * .15, r * 1.6), (-q - d * .6, r * 1.6), (-q - d * .75, r * 1.15)]
    pr += [(-b, r * 1.1), (-b - l * .02, r * .8), (-l * .86, r * .74)]
    if brake: pr += [(-l * .87, r * 1.3), (-l * .9, r * 1.3), (-l * .905, r * .9), (-l * .93, r * .9), (-l * .935, r * 1.3), (-l, r * 1.2)]
    else: pr += [(-l, r * .7)]
    p.lathe('works', pr, n, (x, y, z), tone=tone, caps=(True, False)); p.lathe('works', [(-l, r * (1.2 if brake else .7)), (-l - .002, r * .5), (-l + .05, r * .45)], n, (x, y, z), tone='soot', caps=(False, False))
@part('guns.twin30')
def _(p):
    for s in S2:
        p.hull('body', [(-1.95, .1, .09, .9, 2.4), (-1.75, .15, .15, .88, 2.4), (-1.2, .13, .12, .86, 2.4), (-.95, .03, .03, .84, 2)], 12, 2, x=s * .3, caps=(True, True)); barrel(p, s * .3, .93, -1.9, .048, 1.15); p.box(.16, .07, .3, (s * .3, 1.0, -1.72), tone='gun'); p.tube([(s * .42, .96, -1.7), (s * .56, .88, -1.62), (s * .62, .7, -1.5)], .04, 'brass', 6)
@part('guns.quad50')
def _(p):
    p.hull('works', [(-.62, .24, .17, -.4, 3.2), (-.45, .32, .23, -.4, 3.4), (.5, .32, .23, -.4, 3.4), (.85, .2, .13, -.36, 3)], 20, 2, 'gun', caps=(True, True)); p.box(.16, .3, .9, (0, -.14, .1), tone='iron')
    for z in (-.3, .12, .52): p.hull('works', [(z - .03, .325, .235, -.4, 3.4), (z - .025, .34, .25, -.4, 3.4), (z + .025, .34, .25, -.4, 3.4), (z + .03, .325, .235, -.4, 3.4)], 20, 1, 'steel')
    for s in S2:
        for y in (-.31, -.5): barrel(p, s * .14, y, -.58, .046, 1.25, rings=6)
        for z in (-.1, .32): p.box(.03, .2, .26, (s * .33, -.4, z), tone='soot', bevel=.01); p.box(.04, .03, .3, (s * .335, -.29, z), tone='iron', bevel=.008)
        p.box(.03, .05, .14, (s * .34, -.55, -.35), tone='yellow', bevel=.005)
@part('guns.cannon')
def _(p):
    p.box(.16, .26, 1.3, (0, -.16, .35), tone='iron', bevel=.03); p.box(.34, .36, 1.15, (0, -.44, .55), tone='gun', bevel=.05); p.box(.36, .12, .5, (0, -.3, .6), tone='red', bevel=.02); p.lathe('works', [(-.1, .24), (-.08, .27), (.08, .27), (.1, .24)], 18, (0, -.5, .9), (1, 0, 0), 'brass')
    p.lathe('works', [(0, .15), (-.1, .17), (-.5, .17), (-.55, .12), (-1.5, .1), (-1.52, .15), (-1.6, .17), (-1.63, .11), (-1.72, .11), (-1.74, .17), (-1.86, .165), (-1.88, .1)], 14, (0, -.46, 0), tone='gun'); p.lathe('works', [(0, .09), (.05, .07)], 12, (0, -.46, -1.885), tone='soot', caps=(True, False))
    c = [(0.0 + math.cos(a) * .19, -.46 + math.sin(a) * .19, -.05 - a * .0135) for a in (i / 8 * math.tau for i in range(57))]; p.fine = True; p.tube(c, .02, 'copper', 5, smooth=1); p.fine = False
    for s in S2: p.tube([(s * .13, -.6, .3), (s * .13, -.6, -.7)], [.045, .045], 'steel', 8); p.box(.34, .07, .09, (0, -.6, -.72), tone='iron')
    p.tube([(.1, -.25, .9), (.24, -.3, .5), (.2, -.36, .1)], .035, 'hose', 6)

# ------------------------------------------------------------------ wheels. They fold about 0,0,0
@part('gear.leg')
def _(p):
    for s in S2: pass
    p.lathe('works', [(-.5, .06), (-.1, .075), (0, .1), (.15, .1)], 10, (0, -.5, 0), (0, 1, 0), 'steel'); p.lathe('works', [(0, .1), (.5, .1)], 10, (0, -.5, 0), (0, 1, 0), 'iron')
    p.box(.3, .74, .5, (.07, -.42, .0), (0, 0, .04), .05, None, 'body'); p.box(.05, .62, .42, (.235, -.42, 0), (0, 0, .04), .02, 'steel')
    for y in (-.24, -.42, -.6): p.box(.06, .035, .36, (.255, y, 0), (0, 0, .04), .008, 'gun')
    p.rivets((.27, -.16, -.17), (.255, -.7, -.17), 6, (1, 0, 0)); p.rivets((.27, -.16, .17), (.255, -.7, .17), 6, (1, 0, 0))
    p.tube([(-.05, 0, .5), (-.02, -.6, .08)], .035, 'iron', 6)
@part('gear.wheel')
def _(p):
    p.box(.06, .5, .14, (-.19, .2, 0), tone='iron'); p.box(.34, .08, .16, (-.03, .46, 0), tone='iron')
    p.lathe('works', [(-.13, .28), (-.15, .36), (-.12, .45), (-.05, .48), (.05, .48), (.12, .45), (.15, .36), (.13, .28)], 24, (0, 0, 0), (1, 0, 0), 'rubber'); p.lathe('works', [(-.14, .29), (-.12, .2), (.1, .18), (.1, .24), (.145, .29)], 18, (0, 0, 0), (1, 0, 0), 'steel', caps=(True, True)); p.lathe('works', [(-.2, .07), (.15, .08), (.18, .05)], 10, (0, 0, 0), (1, 0, 0), 'brass')
    p.fine = True
    for i in range(20): a = i / 20 * math.tau; p.box(.24, .03, .05, (0, math.cos(a) * .48, math.sin(a) * .48), (a, 0, 0), .006, 'rubber')
    p.fine = False

# ------------------------------------------------------------------ machinery: what turns an old fighter into a diesel one
def more(name):
    def go(fn): fn(next(p for p in parts if p.name == name)); return fn
    return go
def flange(p, c, aim, r, tone='brass'): p.lathe('works', [(-.035, r * 1.05), (-.03, r * 1.4), (.03, r * 1.4), (.035, r * 1.05)], 10, c, aim, tone, caps=(False, False))
def pipe(p, pts, r, tone='copper', joints=(), n=8, mouth=False):
    """A pipe with flanges at some of its points, and a flared burnt mouth if it lets out smoke."""
    p.tube(pts, r, tone, n)
    for i in joints: a, b = V(pts[max(0, i - 1)]), V(pts[min(len(pts) - 1, i + 1)]); flange(p, pts[i], b - a, r if not isinstance(r, list) else r[i])
    if mouth: e, d = V(pts[-1]), (V(pts[-1]) - V(pts[-2])).normalized(); q = r if not isinstance(r, list) else r[-1]; p.lathe('works', [(-q * 1.2, q * 1.05), (-q, q * 1.3), (q * .5, q * 1.45), (q * .55, q * 1.2), (-q * .2, q * .9)], 12, e, d, 'chrome', caps=(False, False)); p.lathe('works', [(-.01, q * 1.1), (0, .002)], 10, e, d, 'soot', caps=(False, False))
def porthole(p, rings, z, v, r=.12, lit=False):
    c, n = skin(at_z(rings, z), v); p.lathe('works', [(-.02, r * 1.3), (.035, r * 1.3), (.045, r * 1.15), (.03, r)], 14, c, n, 'brass', caps=(False, False)); p.lathe('glow' if lit else 'works', [(.015, r * 1.02), (.022, .002)], 12, c, n, 'lit' if lit else 'window', caps=(False, False))
    p.fine = True
    for i in range(6): a = i / 6 * math.tau; u = V((0, 0, 1)); w = n.cross(u).normalized(); p.lathe('works', [(0, .016), (.02, .01)], 5, c + (u * math.cos(a) + w * math.sin(a)) * r * 1.2 + n * .04, n, 'steel')
    p.fine = False
def strakes(p, rings, z0, z1, vs, h=.045, tone='chrome', w=.018):
    """Long raised lines along the body, each a little shorter than the one before."""
    for i, v in enumerate(vs):
        for side in (v, 1 - v):
            e = z1 - i * (z1 - z0) * .16; pts = []
            for k in range(6): c, n = skin(at_z(rings, z0 + (e - z0) * k / 5), side); pts.append(c + n * h * (.1 if k in (0, 5) else .7))
            p.tube(pts, [w * .4, w, w, w, w, w * .4], tone, 5, smooth=1)
def stack(p, x, y0, z, h, r, rake=.28, tone='burnt'):
    """A funnel, as on a locomotive."""
    d = V((math.copysign(.1, x), 1, rake)).normalized(); p.lathe('works', [(-.1, r * 1.5), (.02, r * 1.5), (.05, r * 1.1), (h * .28, r), (h * .29, r * 1.18), (h * .33, r * 1.18), (h * .34, r), (h * .8, r), (h * .86, r * 1.35), (h * .98, r * 1.5), (h, r * 1.42), (h * .97, r * 1.1), (h * .85, r * .9)], 16, (x, y0, z), d, tone, caps=(False, False))
    p.lathe('works', [(h * .84, r * 1.38), (h * .88, r * 1.5), (h * .92, r * 1.52), (h * .93, r * 1.44)], 16, (x, y0, z), d, 'brass', caps=(False, False)); p.lathe('glow', [(h * .88, r), (h * .881, .002)], 12, (x, y0, z), d, 'ember', caps=(False, False))
def bottle(p, c, l, r, tone='orange'):  # a pressure tank, strapped on
    c = V(c); p.lathe('works', [(-l / 2, .03), (-l / 2 + r * .25, r * .65), (-l / 2 + r * .8, r), (l / 2 - r * .8, r), (l / 2 - r * .25, r * .65), (l / 2, .03)], 14, c, tone=tone); p.lathe('works', [(0, .05), (.06, .05), (.07, .08), (.1, .08), (.11, .02)], 8, c - V((0, 0, l / 2)), (0, 0, -1), 'brass')
    for q in (-.27, .27): p.lathe('works', [(-.04, r * 1.01), (-.035, r * 1.07), (.035, r * 1.07), (.04, r * 1.01)], 14, c + V((0, 0, l * q)), tone='steel', caps=(False, False))
def cog(p, c, r, aim=(0, 0, 1), teeth=18, tone='brass', w=.07):
    p.lathe('works', [(-w / 2, r * .3), (-w / 2, r * .9), (w / 2, r * .9), (w / 2, r * .3)], 20, c, aim, tone); m = V((0, 0, 1)).rotation_difference(V(aim)); p.fine = True
    for i in range(teeth): a = i / teeth * math.tau; p.box(r * .16, r * .2, w * .9, V(c) + m @ V((math.sin(a) * r * .97, math.cos(a) * r * .97, 0)), (m @ V((0, 0, 1)) and (0, 0, -a)), 0, tone)
    p.fine = False
def louvres(p, c, n, l, h, k, tone='iron'):
    """Slanted slats in a frame, on a side that looks left or right."""
    s = math.copysign(1, n); p.box(.03, h, l, c, tone='soot', bevel=0)
    for i in range(k): p.box(.06, h * .92, l / k * .55, (c[0] + s * .02, c[1], c[2] - l / 2 + l * (i + .5) / k), (0, s * .6, 0), 0, tone)
    for q in S2: p.box(.06, .035, l + .05, (c[0], c[1] + q * h / 2, c[2]), tone='steel', bevel=0); p.box(.06, h, .035, (c[0], c[1], c[2] + q * l / 2), tone='steel', bevel=0)
V = Vector

def plumbing(p, r, off=.07):
    for side, tone in ((.19, 'copper'), (.225, 'iron')):
        for v in (side, 1 - side):
            pts = []
            for z in (-1.6, -1.5, -.9, -.2, .5, 1.2, 1.7, 1.8): c, n = skin(at_z(r, z), v); pts.append(c + n * (off if -1.6 < z < 1.8 else -.05))
            pipe(p, pts, .034 if tone == 'copper' else .026, tone, (2, 4, 6), 6)
    porthole(p, r, 1.28, .345); porthole(p, r, 1.28, .655); porthole(p, r, 1.62, .345, lit=True); porthole(p, r, 1.62, .655, lit=True)
def ventilator(p, x, y, z): p.lathe('works', [(0, .07), (.18, .065), (.2, .13), (.25, .14), (.32, .09), (.35, .0)], 10, (x, y, z), (0, 1, 0), 'brass')
@more('hull.courier')
def _(p):
    plumbing(p, R['courier']); strakes(p, R['courier'], -1.55, .9, (.375, .345, .315)); y = ROOF['courier']
    for x in S2: ventilator(p, x * .2, y + .24, 1.55)
@more('hull.mule')
def _(p):
    r, y = R['mule'], ROOF['mule']; plumbing(p, r)
    for s in S2: bottle(p, (s * 1.12, -.34, .05), 1.9, .2, 'orange' if s < 0 else 'green'); ventilator(p, s * .22, y + .22, 1.55); pipe(p, [(s * 1.12, -.34, 1.05), (s * 1.12, -.1, 1.25), (s * .95, .1, 1.3)], .03, 'copper', (1,), 6)
    p.lathe('works', [(0, .2), (.05, .22), (.12, .2), (.14, .1)], 12, (0, -1.62, -.9), (0, -1, 0), 'iron')
@more('hull.anvil')
def _(p):
    r, y = R['anvil'], ROOF['anvil']; plumbing(p, r, .11); strakes(p, r, -1.5, .6, (.41, .38), .07, 'gun', .03)
    p.box(.95, .06, .62, (0, y + .14, -1.42), (-.55, 0, 0), .02, 'gun')  # a plate before the windscreen
    for s in S2: p.rivets((s * .42, y + .06, -1.66), (s * .42, y + .32, -1.2), 5, (0, 1, -.4), .024); p.box(.05, .34, 1.5, (s * .53, y + .1, -.05), (0, 0, s * .12), .015, 'iron'); p.rivets((s * .565, y + .2, -.75), (s * .565, y + .2, .65), 9, (s, 0, 0), .018)
    c = V((0, y + .42, 1.55)); cog(p, c, .34, (0, 1, 0), 22, 'iron', .08); p.lathe('works', [(0, .32), (.1, .32), (.2, .28), (.3, .17), (.34, .0)], 14, c, (0, 1, 0), 'gun')  # a turret that looks back
    for s in S2: barrel(p, s * .1, c.y + .14, 1.72, .03, -.95, rings=5, brake=False, n=8)

@more('engine.pigeon')
def _(p):
    cog(p, (0, 0, -3.0), .33); cog(p, (.33, .3, -2.98), .15, teeth=10, tone='steel')
    for s in S2:
        pipe(p, [(s * .5, .5, -2.34), (s * .72, .76, -2.3), (s * .8, .98, -2.0), (s * .82, 1.06, -1.5), (s * .84, 1.14, -1.1)], [.09, .1, .105, .11, .115], 'burnt', (1, 3), 10, True); p.fine = True
        for i in range(5): p.box(.02, .05, .07, (s * .93, 1.02 + i * .016, -1.9 + i * .13), (0, 0, 0), 0, 'soot')
        p.fine = False; bottle(p, (s * .52, -.84, -2.05), .8, .13, 'brass')
    for i in range(18):  # a skirt of iron petals behind the ring
        a = (i + .5) / 18 * math.tau; d = V((math.sin(a), math.cos(a), 0)); p.box(.26, .025, .34, d * .985 + V((0, 0, -2.4)), (0, 0, -a), .008, 'iron'); p.rivets(d * 1.0 + V((0, 0, -2.52)), d * 1.0 + V((0, 0, -2.44)), 1, d, .022, 'brass')
@more('engine.kestrel')
def _(p):
    for s in S2:
        for k, (y, e) in enumerate(((.16, -.95), (.02, -1.1), (-.12, -1.25))):  # three long pipes a side, two cylinders each
            x = .78; pipe(p, [(s * .5, .2, -3.3 + k * .42), (s * .7, y + .04, -3.2 + k * .42), (s * (x + .06), y, -2.95 + k * .42), (s * (x + .16), y, -1.9), (s * (x + .26), y + .03, e)], [.06, .072, .076, .078, .08], 'burnt', (2, 3), 9, True)
        for z in (-2.05, -1.55): p.box(.05, .5, .06, (s * (.93 if z < -1.8 else .99), .02, z), tone='steel')
        for i in range(6): p.lathe('works', [(0, .05), (.16, .05), (.24, .075), (.28, .1), (.27, .085), (.18, .035)], 9, (s * .12, .74 + i * .012, -3.3 + i * .2), (s * .2, 1, -.12), 'chrome', caps=(False, False)); p.fine = True; p.ball('works', .03, (s * .17, .76, -3.2 + i * .2), 'brass', 6); p.fine = False
        for i in range(3): p.box(.03, .05, 1.0 - i * .22, (s * (.575 + i * .006), .3 - i * .0 + .0 - i * .09 - .42, -3.28 + i * .02), (0, s * .1, 0), .01, 'chrome')
    p.box(.42, .3, .34, (0, .83, -1.98), tone='iron', bevel=.05); cog(p, (0, .88, -2.18), .13, teeth=12)
    p.hull('works', [(-4.08, .03, .62, .02, 2), (-4.0, .06, .7, .03, 2.4), (-3.7, .07, .74, .03, 2.4), (-3.3, .02, .7, .03, 2)], 10, 1, 'chrome')  # a prow down the grille
@more('engine.furnace')
def _(p):
    for s in S2:
        stack(p, s * .55, .72, -1.95, 1.05, .15); louvres(p, (s * .89, -.28, -1.93), s, .3, .4, 4)
        for i in range(4): p.box(.05, .035, .24, (s * .9, .02 + i * .07, -1.93), tone='iron', bevel=0); p.box(.02, .035, .22, (s * .885, .055 + i * .07, -1.93), tone='ember', bin='glow', bevel=0)  # the firebox
        pipe(p, [(s * .3, .98, -3.2), (s * .36, 1.16, -2.9), (s * .4, 1.14, -2.3), (s * .45, .98, -2.0)], .06, 'brass', (1, 2)); bottle(p, (s * .34, -1.08, -2.55), 1.0, .14, 'red')
    cog(p, (0, 0, -3.56), .42, teeth=24); ring = [V((math.sin(a) * .9, math.cos(a) * .9, -3.5)) for a in (i / 28 * math.tau for i in range(29))]; p.tube(ring, .035, 'brass', 6, caps=False, smooth=1)
    for i in range(14): a = i / 14 * math.tau; d = V((math.sin(a), math.cos(a), 0)); p.box(.1, .05, .16, d * 1.02 + V((0, 0, -3.25)), (0, 0, -a), .01, 'gun')

def battens(p, st, x0, x1, n, side, f0=.12, f1=.66, tone=None):
    """Ribs pressed into the wing skin."""
    for i in range(n): x = x0 + (x1 - x0) * i / (n - 1); c = along(st, x); p.tube([(side * x, c[1] + top(c, f) + (.004 if 0 < k < 4 else -.012), c[2] + f * c[3]) for k, f in enumerate(f0 + (f1 - f0) * q / 4 for q in range(5))], .021, tone, 4, 'wing' if tone is None else 'works', smooth=1)
def edge(p, st, x0, x1, side, tone='iron'):
    """A steel guard bolted over the front edge."""
    rows = []
    for i in range(5):
        c = along(st, x0 + (x1 - x0) * i / 4); rows.append([V((side * c[0], c[1] + (top(c, max(f, .0001)) + .014 if d > 0 else -top(c, max(f, .0001)) * .65 - .014), c[2] + f * c[3] - (.02 if f < .01 else 0))) for f, d in ((.13, 1), (.07, 1), (.025, 1), (0, 1), (.025, -1), (.08, -1))])
    p.grid('works', rows, tone, closed=False, flip=side > 0)
    for i in range(1, 12): c = along(st, x0 + (x1 - x0) * i / 12); p.rivets(*[(side * c[0], c[1] + top(c, .1) + .014, c[2] + .1 * c[3])] * 2, 1, (0, 1, 0), .018, 'steel')
def turbine(p, x, y, z0, z1, r):  # a blower: fan in front, fire behind
    c = V((x, y, z0)); p.lathe('works', [(0, r * .92), (-.06, r), (-.03, r * 1.12), (.1, r * 1.16), (.16, r * 1.08)], 16, c, tone='chrome', caps=(False, False)); p.lathe('works', [(.05, r * .95), (.06, .002)], 14, c, tone='soot', caps=(False, False)); p.lathe('works', [(-.14, .002), (-.06, r * .2), (.05, r * .3)], 10, c, tone='brass')
    for i in range(9): a = i / 9 * math.tau; d = V((math.sin(a), math.cos(a), 0)); p.box(r * .2, r * .62, .025, c + d * r * .6, (.0, .5, -a), 0, 'steel')
    e = V((x, y, z1)); p.lathe('works', [(-.2, r * .8), (0, r * .74), (.1, r * .6), (.06, r * .5)], 14, e, tone='burnt', caps=(False, False)); p.lathe('glow', [(.02, r * .55), (.021, .002)][::-1], 10, e, tone='ember', caps=(False, False)); p.lathe('works', [(.0, r * .28), (.2, .01)], 8, e, tone='burnt', caps=(False, False))
def truss_root(p, st, s):  # bare girders where the wing meets the body
    for a, b in ((1.28, .62), (1.62, .4)): c = along(st, a); p.tube([(s * .66, .5 * b + .1, c[2] + .55), (s * a, c[1] + top(c, .3) + .02, c[2] + .3 * c[3])], .034, 'gun', 6)
@more('wings.plank')
def _(p):
    st = WINGS['plank']
    for s in S2:
        battens(p, st, 1.85, 3.7, 5, s); battens(p, st, 4.35, 5.5, 4, s); edge(p, st, 1.0, 5.85, s); truss_root(p, st, s); c = along(st, 2.9); p.hull('works', [(c[2] + .35, .36, .1, c[1] - .2, 3), (c[2] + .6, .4, .15, c[1] - .2, 3), (c[2] + 1.5, .36, .06, c[1] - .12, 3)], 14, 1, 'iron', x=s * 2.9, caps=(True, True)); [p.box(.04, .2, .06, (s * (2.9 + i * .11), c[1] - .2, c[2] + .33), tone='brass', bevel=0) for i in range(-3, 4)]
@more('wings.crank')
def _(p):
    st = WINGS['crank']
    for s in S2: battens(p, st, 3.25, 4.6, 4, s); battens(p, st, 5.2, 6.0, 3, s); edge(p, st, 2.5, 6.25, s); c = along(st, 2.15); turbine(p, s * 1.98, c[1] + .02, c[2] - .2, c[2] + 2.75, .3); truss_root(p, st, s)
@more('wings.decker')
def _(p):
    st = WINGS['decker']; up = [((0 if i == 0 else x * 1.06), y + 1.98, z - .45, c, t) for i, (x, y, z, c, t) in enumerate(st)]
    for s in S2: battens(p, st, 2.0, 5.1, 7, s); battens(p, up, .6, 5.5, 11, s); edge(p, st, .9, 5.4, s); edge(p, up, .3, 5.7, s, 'brass'); [p.lathe('works', [(-.12, .05), (-.08, .1), (.08, .1), (.12, .05)], 8, (s * 3.76, y, -1.05), (0, 1, 0), 'brass') for y in (.1, .95)]
    for z in (-1.2, -.6): p.lathe('works', [(-.05, .27), (.05, .27)], 14, (0, 1.62, z), tone='iron', scale=(1, .56))
@more('wings.scythe')
def _(p):
    st = WINGS['scythe']
    for s in S2: battens(p, st, 2.0, 3.3, 4, s, .14); battens(p, st, 3.9, 5.5, 5, s, .14); edge(p, st, 1.3, 6.0, s, 'steel'); turbine(p, s * 1.08, -.16, -1.86, .95, .2); truss_root(p, st, s)

def fin_bars(p, x, y, z, c, tall, lean, out=S2, n=4):  # stepped bars, like the front of a picture house
    for s in out:
        for i in range(2): h = tall * (.07 + i * .09); l = c * (.62 - i * .1); z0 = z + lean * c * h / tall * .9 + c * .12; p.box(.03, .035, l, (x + s * (.085 - i * .012) * c / 1.6, y + h, z0 + l / 2), tone='chrome', bevel=.01)
def stinger(p, z, y):  # a gunner's cage at the very end
    p.ball('works', .17, (0, y, z), 'gun', 12); cog(p, (0, y, z - .1), .2, teeth=14, tone='brass', w=.05)
    for s in S2: barrel(p, s * .06, y, z + .1, .026, -.62, rings=4, brake=False, n=8)
@more('tail.rudder')
def _(p): strakes(p, REAR, 2.0, 4.5, (.36, .33, .30)); fin_bars(p, 0, .3, 3.75, 1.75, 1.85, .5); stinger(p, 5.34, .33); p.box(.2, .12, .9, (0, .75, 3.0), (-.0, 0, 0), .04, 'iron'); [p.box(.21, .13, .04, (0, .78, 2.7 + i * .15), tone='brass', bevel=0) for i in range(5)]
@more('tail.vee')
def _(p):
    strakes(p, REAR, 2.0, 4.4, (.33, .30)); stinger(p, 5.34, .33); louvres(p, (-.4, .1, 2.75), -1, .5, .3, 5); louvres(p, (.4, .1, 2.75), 1, .5, .3, 5)
    for s in S2: pipe(p, [(s * .3, .62, 2.3), (s * .34, .78, 2.8), (s * .24, .82, 3.5)], .05, 'burnt', (1,), 7, True)
@more('tail.fork')
def _(p):
    for s in S2: fin_bars(p, s * 1.72, .05, 3.85, 1.5, 1.75, .5); p.tube([(s * 1.72, .4, 2.2), (s * .9, .5, 2.05), (s * .4, .4, 1.9)], .05, 'gun', 6); turbine(p, s * 1.72, -.1, -1.44, -.6, .17)
    for i in range(7): x = -1.2 + i * .4; p.tube([(x, 1.73, 4.72), (x + .2 * (1 if i % 2 else -1), 1.5, 4.72)], .018, 'iron', 4)
    p.tube([(-1.45, 1.5, 4.72), (1.45, 1.5, 4.72)], .03, 'iron', 5); ring = [V((math.cos(a) * .2, 1.98 + math.sin(a) * .2, 4.75)) for a in (i / 14 * math.tau for i in range(15))]; p.tube(ring, .018, 'brass', 5, caps=False, smooth=1); p.tube([(0, 1.7, 4.75), (0, 1.8, 4.75)], .03, 'brass', 6)
@more('guns.twin30')
def _(p):
    for s in S2: p.lathe('works', [(0, .17), (.02, .2), (.09, .2), (.11, .16), (.13, .05), (.17, .05)], 16, (s * .3, 1.03, -1.95), (0, 1, 0), 'brass')
@more('guns.quad50')
def _(p):
    p.lathe('works', [(-.16, .2), (-.14, .25), (.14, .25), (.16, .2)], 16, (0, -.72, .1), (1, 0, 0), 'brass'); p.box(.46, .5, .05, (0, -.42, -.66), tone='iron', bevel=.02); [p.rivets((s * .2, -.62, -.69), (s * .2, -.22, -.69), 4, (0, 0, -1), .018, 'brass') for s in S2]
@more('guns.cannon')
def _(p):
    p.box(.62, .56, .06, (0, -.44, -.08), (.15, 0, 0), .03, 'iron'); cog(p, (.2, -.3, .1), .13, (1, 0, 0), 12); [p.lathe('works', [(-z, .12), (-z - .03, .145), (-z - .07, .145), (-z - .1, .12)], 12, (0, -.46, 0), tone='brass', caps=(False, False)) for z in (.7, .95, 1.2)]
@more('gear.leg')
def _(p): p.lathe('works', [(-.02, .1), (.02, .115), (.16, .1), (.22, .04)], 12, (.07, -.24, -.3), tone='brass'); p.lathe('glow', [(-.025, .002), (-.02, .085)], 10, (.07, -.24, -.3), tone='lamp', caps=(False, False)); p.tube([(-.1, -.1, .2), (-.14, -.5, .24), (-.1, -.85, .1)], .02, 'copper', 5)

@part('gear.brake')
def _(p):  # an air brake: hinged at 0,0,0, flat along +z when shut
    for i in range(5): p.box(.84, .035, .07, (0, .02, .06 + i * .115), tone='iron', bevel=.008)
    for x in (-.4, -.13, .13, .4): p.box(.05, .05, .58, (x, .015, .29), tone='gun', bevel=.01); p.rivets((x, .04, .05), (x, .04, .53), 4, (0, 1, 0), .016, 'steel')
    p.lathe('works', [(-.44, .035), (.44, .035)], 8, (0, 0, 0), (1, 0, 0), 'brass')
    for s in S2: p.tube([(s * .26, -.02, .3), (s * .26, -.16, .02)], .025, 'steel', 6)

@part('trim.pirate')  # what pirates weld on, whatever the plane was
def _(p):
    r = [(-1.75, .78, .86, 0, 2.3), (0, .9, .98, 0, 2.6), (1.9, .58, .74, .1, 2.3)]
    for i, (z, v, l, h, t) in enumerate(((-.9, .28, .9, .5, 'rusty'), (.35, .31, .7, .6, 'iron'), (1.25, .24, .8, .42, 'orange'), (-1.1, .73, .7, .56, 'iron'), (.1, .69, .9, .46, 'rusty'), (1.3, .76, .6, .5, 'slate'), (-.3, .2, .6, .3, 'slate'))): plate(p, r, z, v, l, h, t, .05)
    for i in range(6): z = 2.1 + i * .3; p.lathe('works', [(0, .07 - i * .006), (.1, .06 - i * .005), (.42 - i * .04, .0)], 6, (0, .86 - i * .05, z), (0, 1, .5), 'steel')
    for s in S2:
        p.lathe('works', [(0, .13), (.12, .11), (.35, .1), (1.0, .0)], 8, (s * .84, -.25, -1.72), (s * .28, .05, -1), 'rusty'); flange(p, (s * .87, -.24, -1.82), (s * .28, .05, -1), .12, 'iron')  # tusks
        p.fine = True
        for i in range(12): z = -1.4 + i * .24; c = V((s * (1.0 + .02 * math.sin(i)), -.28 - math.sin(i / 11 * math.pi) * .3, z)); p.box(.05 if i % 2 else .11, .11 if i % 2 else .05, .2, c, (0, 0, 0), .015, 'rusty')
        p.fine = False
    p.tube([(0, 1.2, 1.9), (0, 2.5, 2.15)], .03, 'wood', 6); g = [[V((.05 * math.sin(i * 1.3 + j), 2.42 - j * .22 - .03 * i, 2.15 + i * .28)) for j in range(4)] for i in range(5)]; p.grid('works', g, 'soot', closed=False); p.grid('works', g, 'soot', closed=False, flip=True)
@part('trim.blade')  # a saw on the wing
def _(p):
    p.box(.5, .05, .5, (0, .0, .2), tone='rusty', bevel=.01); p.rivets((-.18, .03, .1), (.18, .03, .1), 3, (0, 1, 0), .025)
    for i in range(4): x = -.36 + i * .24; p.face('works', [V((x - .12, .012, 0)), V((x, .012, -.34)), V((x + .12, .012, 0))], False, 'steel'); p.face('works', [V((x - .12, -.012, 0)), V((x, -.012, -.34)), V((x + .12, -.012, 0))][::-1], False, 'steel')

if __name__ == '__main__':
    out = sys.argv[sys.argv.index('--') + 1]; only = sys.argv[sys.argv.index('--') + 2:] if '--' in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time(); total = [0, 0]
    for p in parts:
        if only and not any(p.name.startswith(o) for o in only): continue
        for lod in (0, 1):
            k = sum(sum(len(q.vertices) - 2 for q in o.data.polygons) for o in finish(p, lod)); total[lod] += k; print(f'{p.name:16}{lod} {k:6}  {time.time() - t:.0f}s', flush=True)
    print('triangles', total)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False, export_materials='NONE', export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_animations=False, export_skins=False, export_morph=False)
    json.dump({'wings': {k: tipped(v) for k, v in WINGS.items()}, 'roof': ROOF}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/src/mounts.json'), 'w'))
