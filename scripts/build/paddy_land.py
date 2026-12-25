"""The country behind the home footer's harvest, in the same evening light as its people (paddy_crew.py):
  blender -b -P scripts/build/paddy_land.py -- OUT NAME [--scale 1] [--samples 64] [--stills 0,5]
NAME: bank (the far bank, one wide picture), coco, coco2, tal (palms stirring in the wind), nouka, sail, egretfly, egret
(wading), hill (six hills of ripe rice), bund (the path between the plots), cloud (a strip of evening cloud). Each writes OUT/NAME/000.png ... and info.json; paddy_land.mjs packs them.
Models and textures are those of the home films (film/world.py). Metres; the viewer looks toward +Y; clear background."""
import bpy, json, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "film"))
import world as w
from world import *

A_ = sys.argv[sys.argv.index("--") + 1:]; OUT, NAME = A_[:2]; opt = lambda n, d: A_[A_.index(n) + 1] if n in A_ else d
SCALE, SAMPLES = float(opt("--scale", "1")), int(opt("--samples", "64")); STILLS = [int(x) for x in opt("--stills", "").split(",") if x]
sc = w.start(64, 64, SAMPLES, tint=(0.86, 0.82, 0.76), sky=0.60)
sc.view_settings.view_transform = "Standard"; sc.view_settings.look = "None"; sc.render.film_transparent = True; sc.render.image_settings.color_mode = "RGBA"


def light(front=0.0, k=1.0):
    """The three lights of the crew: the low sun behind and to the right, its glow on our side, and the bright sky's edge."""
    for az, el, e, col, soft in ((58, 19, 11.0, (1.0, 0.70, 0.38), 3), (-24, 34, 4.5, (1.0, 0.80, 0.55), 8), (140, 26, 3.4, (1.0, 0.76, 0.50), 8)):
        w.sun(e * k, col, soft, az, el)
    if front:  # and, on things as dark as bark and thatch, the light the river throws back at them
        w.sun(front, (1.0, 0.86, 0.66), 20, -80, 24)


def view(x0, x1, z0, z1, ppm, elev=5.0, far=None):
    """A picture of x0..x1 by z0..z1 metres. far: a real camera that many metres away, for haze by distance."""
    W, H = round((x1 - x0) * ppm * SCALE / 2) * 2, round((z1 - z0) * ppm * SCALE / 2) * 2; sc.render.resolution_x, sc.render.resolution_y = W, H
    c = link(bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))); sc.camera = c; c.data.sensor_fit = "HORIZONTAL"; e = D(elev); back = Vector((0, -math.cos(e), math.sin(e))); up = Vector((0, math.sin(e), math.cos(e)))
    d = far or 60; c.location = Vector(((x0 + x1) / 2, 0, 0)) + up * ((z0 + z1) / 2) + back * d; c.rotation_euler = (-back).to_track_quat("-Z", "Y").to_euler(); c.data.clip_end = 5000
    if far:
        c.data.sensor_width = 36; c.data.lens = 36 * d / (x1 - x0)
    else:
        c.data.type = "ORTHO"; c.data.ortho_scale = x1 - x0
    return dict(w=W, h=H, ppm=W / (x1 - x0), ox=-x0 * W / (x1 - x0), oy=z1 * W / (x1 - x0))


def wading():
    """An egret in the shallows: long black legs, folded wings, a neck it draws back and darts forward."""
    e = link(bpy.data.objects.new("egret", None)); white, bill, leg = lin("#f6f3ea"), lin("#e0a326"), lin("#26231f"); m = mat("feather", rough=0.6, attr="col", trans=0.12); b = Build(3); R = random.Random(2)
    prof = [(-0.30, .006, .42), (-0.24, .030, .435), (-0.15, .062, .455), (-0.04, .082, .475), (0.06, .074, .495), (0.13, .046, .52), (0.16, .026, .54)]
    b.tube([(x, 0, z) for x, r, z in prof], [r for x, r, z in prof], white, 18)
    for s in (-1, 1):
        for row, (x0, z0, L, n) in enumerate(((0.07, .520, .16, 7), (0.03, .505, .20, 8), (-0.03, .490, .25, 9))):  # the folded wing, in rows of feathers
            for i in range(n):
                t = i / (n - 1); p = Vector((x0 - 0.02 * t, s * (0.055 + 0.026 * math.sin(math.pi * (0.25 + 0.7 * t)) + 0.004 * (3 - row)), z0 + 0.045 - 0.10 * t)); d = Vector((-1, -s * 0.10, -0.16 - 0.10 * (1 - t))).normalized(); up = Vector((0, 0, 1)); v = len(b.v); k = R.uniform(0.88, 1.05); c = [q * k for q in white]
                for j in range(7):
                    u = j / 6; ww = 0.021 * math.sin(math.pi * min(1, 0.2 + 0.75 * u)) ** 0.6; q = p + d * L * u; b.v += [q - up * ww, q + up * ww]; b.c += [c, c]
                    if j:
                        a = v + 2 * j; b.f.append((a - 2, a - 1, a + 1, a))
        x = 0.012 if s > 0 else -0.045; b.tube([(x - 0.01, s * 0.03, 0.44), (x + 0.02, s * 0.032, 0.30)], [0.022, 0.010], white, 10); b.tube([(x + 0.02, s * 0.032, 0.32), (x - 0.012, s * 0.032, 0.17), (x + 0.012, s * 0.032, 0.0)], [0.0075, 0.0085, 0.006], leg, 8)
        for a in (-0.5, 0, 0.5, 3.1):
            b.tube([(x + 0.012, s * 0.032, 0.006), (x + 0.012 + 0.065 * math.cos(a), s * 0.032 + 0.065 * math.sin(a), 0.003)], [0.005, 0.002], leg, 5)
    b.done("body", m).parent = e; neck = []
    def go(u):
        for o in neck:
            bpy.data.objects.remove(o, do_unlink=True)
        neck.clear(); dart = ss(.50, .53, u) * (1 - ss(.58, .66, u)); low = ss(.18, .36, u) * (1 - ss(.80, .97, u)); g = 0.012 * math.sin(TAU * 2 * u)
        # three shapes of the neck: at rest in an S, stretched low over the water, and the strike
        rest = [(.13, .53), (.20, .56), (.215, .63), (.165, .70), (.150, .77), (.185, .825), (.225, .835)]; hunt = [(.13, .53), (.22, .53), (.29, .57), (.325, .62), (.36, .655), (.405, .655), (.44, .635)]; hit = [(.13, .53), (.23, .49), (.32, .43), (.395, .355), (.445, .275), (.480, .205), (.500, .165)]
        P = [[lerp(lerp(a[i], h_[i], low), t[i], dart) for i in (0, 1)] for a, h_, t in zip(rest, hunt, hit)]; P = [(x + g * i / 6, 0, z) for i, (x, z) in enumerate(P)]
        Q = []
        for i in range(37):  # a smooth line through the points
            t = i / 36 * 6; k = min(5, int(t)); f = t - k; p0, p1, p2, p3 = (Vector(P[clamp_(k + j)]) for j in (-1, 0, 1, 2)); Q.append(0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
        b = Build(4); b.tube(Q, [lerp(0.038, 0.0165, (i / 36) ** 0.5) + 0.008 * math.exp(-((i - 33) / 2.2) ** 2) for i in range(37)], white, 14); d = (Q[-1] - Q[-3]).normalized()
        d = (d + Vector((0.5, 0, -0.25 - 0.5 * dart))).normalized(); b.tube([Q[-1] - d * 0.01, Q[-1] + d * 0.05, Q[-1] + d * 0.125], [0.0125, 0.0075, 0.0012], bill, 8)
        for s in (-1, 1):
            c = Q[-2] + Vector((0.006, s * 0.017, 0.006)); b.tube([c - Vector((.004, 0, 0)), c, c + Vector((.004, 0, 0))], [.0005, .0045, .0005], lin("#1a1712"), 6)
        o = b.done("neck", m); o.parent = e; neck.append(o)
    TICKS.append(go); go(0)


def ripe(seed):
    """A hill of ripe rice as the harvester meets it: leaves still green at the foot, gold above, and full ears bowed over."""
    R = random.Random(seed); b = Build(seed); C = lambda h, k=1.0: [x * k for x in lin(h)]
    for j in range(64):
        a, r = R.uniform(0, TAU), 0.10 * math.sqrt(R.random()); k = R.uniform(0.7, 1.25); hot = R.choice(["#c2c04c", "#a8b444", "#dcc65a", "#86a63c"]); b.blade((r * math.cos(a), r * math.sin(a), 0), a + R.uniform(-.7, .7), R.uniform(0.52, 0.92), 0.0085 * R.uniform(.7, 1.2), R.uniform(0.5, 1.9), C("#2f5a22", k), C(hot, k), 8, R.uniform(.02, .22))
    for j in range(17):
        a, r = R.uniform(0, TAU), 0.09 * math.sqrt(R.random()); o = Vector((math.cos(a), math.sin(a), 0)); q = o * r; H = R.uniform(0.70, 0.94); lean = R.uniform(.10, .40); stem = [q + o * lean * t * t * H + Vector((0, 0, H * t)) for t in (0, .35, .7, 1)]; gold = R.choice(["#f0cc62", "#e2b84c", "#f6dc86", "#ead070"]); shade = R.uniform(.62, 1.18); b.tube(stem, [.0032, .003, .0024, .002], C("#8f8a3c"), 5)
        p = stem[-1]; v = Vector((o.x * .55, o.y * .55, .8)); L = R.randint(32, 42)
        for t in range(L):  # the ear: an axis that bows under its grain, with short branches all round it
            u = t / (L - 1); v = (v + Vector((o.x * .055, o.y * .055, -.150))).normalized(); p = p + v * 0.0088; sd = v.orthogonal(); sd.rotate(Quaternion(v, t * 2.4)); wd = 0.017 * math.sin(math.pi * min(1, .16 + .80 * u))
            for s_ in (-1, 1, .4):
                b.grain(p + sd * wd * s_ + Vector((0, 0, -abs(s_) * wd * .6)), v * 1.1 + sd * .45 * s_ + Vector((0, 0, -.25)), .0118, .0056, C(gold, shade * R.uniform(.80, 1.18)))
    return b.done("hill", mat("rice", rough=0.55, attr="col", trans=0.34))


def leafy(seed, H, wide, tone, low=0.30, n=26000):
    """A village tree (mango, jackfruit, rain tree), leaf by leaf: boughs that fork, and masses of leaves round their ends."""
    r = np.random.default_rng(seed); R = random.Random(seed); b = Build(seed); bark = lin("#5b4632"); ends = []
    def bough(p, d, L, rad, deep):
        P = [p]; q, v = p.copy(), d.copy()
        for i in range(5):
            v = (v + Vector((R.gauss(0, .13), R.gauss(0, .13), .05))).normalized(); q = q + v * L / 5; P.append(q.copy())
        b.tube(P, [lerp(rad, rad * .55, i / 5) for i in range(6)], bark, 9 if deep < 2 else 5)
        if deep == 3:
            ends.append(q); return
        for k in range(3 if deep else 5):
            a = R.uniform(0, TAU) if deep else k * TAU / 5 + R.uniform(-.4, .4); s_ = R.uniform(.5, .95) if deep else R.uniform(.55, 1.15); bough(q if deep else P[-1 - k % 3], (v * (0.75 if deep else 0.55) + Vector((math.cos(a), math.sin(a), .12)) * s_).normalized(), L * R.uniform(.62, .82), rad * .52, deep + 1)
    bough(Vector((0, 0, -.2)), Vector((R.gauss(0, .06), R.gauss(0, .06), 1)), H * low, H * .028, 0); E_ = np.array([tuple(e) for e in ends]); E_[:, :2] *= wide / max(1e-3, np.abs(E_[:, :2]).max()); z = E_[:, 2]; E_[:, 2] = H * (low + .10) + (z - z.min()) / np.ptp(z) * H * (.80 - low)
    E_[:, 2] -= .16 * H * (np.hypot(E_[:, 0], E_[:, 1]) / wide) ** 2; k = r.integers(0, len(E_), n); u = r.normal(size=(n, 3)); u /= np.linalg.norm(u, axis=1, keepdims=True); size = H * r.uniform(.075, .125, len(E_)); c = E_[k] + u * (size[k] * r.uniform(.55, 1.05, n) ** .6)[:, None] * [1.25, 1.25, .85]; mid = np.array([0, 0, E_[:, 2].mean()])
    out = c - mid; out /= np.linalg.norm(out, axis=1, keepdims=True); nor = u * .5 + out * .5 + r.normal(0, .45, (n, 3)) + [0, 0, .35]; nor /= np.linalg.norm(nor, axis=1, keepdims=True); ax = np.cross(nor, r.normal(size=(n, 3))) + [0, 0, -.25]; ax /= np.linalg.norm(ax, axis=1, keepdims=True); sd = np.cross(nor, ax); L = (r.uniform(.11, .19, n) * (H / 8) ** .5)[:, None]; W_ = L * .40
    V = np.stack([c - ax * L, c + sd * W_, c + ax * L, c - sd * W_], 1).reshape(-1, 3); lo, hi = np.array(lin(tone[0])), np.array(lin(tone[1])); clump = r.uniform(0, 1, len(E_))[k]; t = np.clip(.25 * clump + .30 * r.random(n) + .45 * ((u[:, 2] + 1) / 2) , 0, 1)[:, None]; col = np.repeat((lo + (hi - lo) * t) * r.uniform(.8, 1.2, (n, 1)), 4, 0); m0 = len(b.v)
    b.v += [tuple(x) for x in V]; b.c += [tuple(x) for x in col]; b.f += [(m0 + 4 * i, m0 + 4 * i + 1, m0 + 4 * i + 2, m0 + 4 * i + 3) for i in range(n)]
    return b.done("tree", mat("tree leaf", rough=0.5, attr="col", trans=0.42))


clamp_ = lambda i: max(0, min(6, i)); info, n, T = {}, 1, 1
if NAME == "bank":
    # x = 0 stands under the sun; the page lays the picture so. Homes: middle, width, roof, wall, turn.
    X0, X1 = -192, 76; R = random.Random(11); HOMES = [(-171, 6.4, "tin", "bamboo_wall", .2), (-150, 5.6, "straw", "brown_mud_03", -.25), (-127, 6.6, "straw", "bamboo_wall", .25), (-97, 6.2, "straw", "brown_mud_03", .15), (-88, 7.0, "tin", "bamboo_wall", -.2), (-52, 6.0, "tin", "bamboo_wall", .3), (-42, 6.4, "straw", "brown_mud_03", -.15), (18.5, 6.2, "straw", "bamboo_wall", -.25), (28.5, 6.8, "tin", "bamboo_wall", .2), (59, 6.2, "straw", "brown_mud_03", .2)]
    PALMS = [(-178, "coco"), (-160, "tal"), (-141, "coco2"), (-119, "coco"), (-108, "tal"), (-103.5, "coco2"), (-79.5, "coco"), (-66, "tal"), (-60, "coco2"), (-34.5, "coco"), (-26, "coco2"), (11.5, "coco2"), (36.5, "coco"), (48, "tal"), (68, "coco2")]
    near_home = lambda x, r: min(abs(x - h[0]) for h in HOMES) < r
    H_ = lambda x, y: 0.75 * ss(-0.6, 1.6, y) - 0.55 + 0.06 * waves(x, y, 3, 4, 7); w.land((300, 246), 1.0, H_, pbr("leafy_grass", 3.0, (0.95, 0.92, 0.52), second=("grass_path_2", 0.8, 9)), (-58, 119))
    P = strew(9000, X0, X1, -0.45, 2.6, H_, 1); scatter(turf("green", 8, 4, 0.20), P, 1.5, seed=1, vary=0.4); scatter(turf("wet", 6, 7, 0.34, "reeds"), strew(2600, X0, X1, -0.6, 0.2, H_, 2, keep=lambda x, y: waves(x, y * 0, 9, 4, 11) > 0.1), 1.8, seed=2, vary=0.4)
    scatter(paddy("ripe", 5, 3), field(X0, X1, 30, 62, 0.75, 0.2, 5, H_), 2.0, seed=5)  # the plots behind the village
    TONE = [("#3b5c1c", "#95a63a"), ("#36541e", "#7f9136"), ("#47651f", "#a9ab43"), ("#3c5a26", "#8c9c42")]; big = hide([leafy(70 + i, 8, (3.6, 4.4, 3.2, 4.8, 3.9, 2.9)[i], TONE[i % 4], (.26, .22, .32, .20, .28, .36)[i]) for i in range(6)], "village trees"); bush = hide([leafy(90 + i, 2.0, 1.5, TONE[i], .06, 5000) for i in range(3)], "bushes")
    def stand(n, y0, y1, s, seed, keep):
        q = strew(n, X0 - 6, X1 + 6, y0, y1, H_, seed, keep); scatter(big, q, s, seed=seed, vary=0.24, lean=0.03); return q
    clear = lambda x, y: np.abs(x + 1) > 13; clump = lambda x, y: waves(x, y * 0, 21, 4, 34) > -0.35
    stand(120, 9, 22, 1.0, 4, lambda x, y: clear(x, y) & clump(x, y)); stand(44, 5, 9, 0.78, 8, lambda x, y: clear(x, y) & np.array([not near_home(v, 6.5) for v in x], bool)); stand(230, 95, 120, 0.62, 6, lambda x, y: np.abs(x - 58 * y / 900) > 15); stand(300, 200, 235, 0.72, 7, lambda x, y: np.abs(x - 58 * y / 900) > 13)  # a gap where the sun is seen (the camera stands at -58 m)
    scatter(bush, strew(330, X0, X1, 2.6, 9, H_, 9, lambda x, y: np.array([not near_home(v, 4.6) for v in x], bool) & (np.abs(x + 1) > 7)), 0.9, seed=9, vary=0.4)
    for i, (x, wd, roof, wall, turn) in enumerate(HOMES):
        h = house(wd, 4.2, 2.3, roof, wall, 30 + i); h.location = (x, 4.6, 0.12); h.rotation_euler[2] = turn; s = 1 if i % 2 else -1
        for k in range(4):
            b = banana(60 + i * 5 + k, R.uniform(2.0, 3.1)); b.location = (x + s * (wd / 2 + 1.2 + k * 0.85), R.uniform(3.2, 6.0), 0.15)
        if i % 3 != 1:  # a stack of straw round its pole
            b = Build(i); cx = x - s * (wd / 2 + 2.3); top = 3.3 + 0.5 * R.random(); v0 = [(0, 0, t * top) for t in (0, .12, .35, .6, .8, .93, 1)]; b.tube(v0, [1.15, 1.32, 1.42, 1.22, 0.80, 0.36, 0.05], lin("#b98d42"), 26)
            for j in range(7000):
                t = R.random() ** 0.9; rad = np.interp(t, (0, .12, .35, .6, .8, .93, 1), (1.15, 1.32, 1.42, 1.22, .80, .36, .05)); a = R.uniform(0, TAU); o = Vector((math.cos(a), math.sin(a), 0)); k = R.uniform(0.6, 1.15); c = [q * k for q in lin(R.choice(["#c99a48", "#dcb460", "#a87c36", "#e6c67c"]))]
                b.blade(tuple(o * (rad - 0.02) + Vector((0, 0, t * top))), a + R.uniform(-.8, .8), R.uniform(0.25, 0.55), 0.011, 2.4, c, c, 3, 0.8)
            q = b.done("stack", mat("straw", rough=0.8, attr="col")); q.location = (cx, 4.2, 0.12); c, f = tube_vf([(cx, 4.2, top), (cx, 4.2, top + 0.9)], [0.05, 0.03], 8); mesh("pole", c, f, mat("post", "#5a4028", 0.75))
    for x, hd, s in ((-136, 0.3, 1), (-110, math.pi - .2, 2), (-73, 0.15, 3), (-70, math.pi + .3, 4), (-15, math.pi - .1, 5), (43, 0.2, 6)):
        w.cow((x, 2.1, 0.18), hd, "graze", s, hair=0.02)
    light(2.6); w.HAZE[:] = [903, 1060, tuple(lin("#efd59a")), 0.90]; info = view(X0, X1, -1.0, 13.0, 26, 0.9, 900); info.update(homes=[h[0] for h in HOMES], palms=PALMS)
elif NAME in ("coco", "coco2", "tal"):
    n, T = 24, 4.8; kind = "tal" if NAME == "tal" else "coconut"; H, seed, lean = dict(coco=(10.6, 5, 0.07), coco2=(8.8, 12, 0.13), tal=(9.4, 7, 0.02))[NAME]; palm(kind, H, seed, lean); light(3.2); info = view(-4.6, 4.6, -0.2, H + 3.4, 30, 0.9)
elif NAME == "nouka":
    e, g = nouka(6.8, 1.35, True, rock=0); e.rotation_euler[2] = -0.24; light(); info = view(-3.7, 3.7, -0.35, 1.9, 90, 7)
elif NAME == "sail":
    # Bow to the right, running before the evening wind, which blows to the right as it does over the rice. Its people are drawn by the page.
    n, T = 16, 5.0; boat, g = nouka(8.6, 1.5, False, rock=0); wood, rope = mat("mast", "#6a4a2c", 0.7), mat("rope", "#b79a63", 0.8); nx, nz, FOOT, TOP = 110, 140, 1.50, 6.15; yaw = Matrix.Rotation(D(38), 3, "Z"); MAST = Vector((0.55, 0, 0)); R = random.Random(3)
    def rod_(name, P, r0, r1, m):
        c, f = tube_vf([tuple(p) for p in P], [lerp(r0, r1, i / (len(P) - 1)) for i in range(len(P))], 10); mesh(name, c, f, m, parent=boat).visible_shadow = False  # a mast behind a lit sail draws a dark bow across it
    rod_("mast", [MAST + Vector((0, 0, 0.0)), MAST + Vector((0.04, 0, 6.75))], 0.085, 0.045, wood); wide = lambda t: lerp(4.3, 3.5, t)
    def at(a, t, u):  # a across (0 the edge toward the stern), t up the sail, u the loop
        full = (0.24 + 0.76 * math.sin(math.pi * a)) * math.sin(math.pi * t) ** 0.8; breath = 1 + 0.10 * math.sin(TAU * u) + 0.05 * math.sin(TAU * 2 * u + 1); belly = 1.45 * full * breath + 0.030 * math.sin(TAU * (2.2 * a + 1.3 * t) - TAU * u) * full
        pleat = 0.022 * math.sin(a * 46) * (1 - t) ** 3 + 0.030 * math.sin(a * 38 + 1) * t ** 5; q = Vector(((a - 0.47) * wide(t), -0.10 - belly - pleat, lerp(FOOT, TOP, t) - 0.10 * math.sin(math.pi * a) * t ** 6 + 0.12 * math.sin(math.pi * a) * (1 - t) ** 6)); w_ = yaw @ Vector((q.x, q.y, 0)); return MAST + Vector((w_.x, w_.y, q.z))
    PATCH = [(0.20, 0.27, 0.085, 0.060, 0.10, "#85603f"), (0.71, 0.60, 0.075, 0.070, -0.14, "#5c3a2e"), (0.42, 0.80, 0.060, 0.045, 0.06, "#8a6748"), (0.83, 0.18, 0.055, 0.050, 0.05, "#6f4c36")]; tone = [R.uniform(0.92, 1.07) for _ in range(9)]
    def dye(a, t):  # narrow lengths of cloth sewn side by side, faded by the sun, darker where it was wet, with a few mended places
        k = tone[min(7, int(a * 8))] * (1 - 0.20 * (abs((a * 8) % 1 - 0.5) > 0.475)) * (1 - 0.13 * (abs((t * 4) % 1 - 0.5) > 0.488)); k *= 0.90 + 0.17 * t + 0.06 * math.sin(9 * a + 3 * math.sin(5 * t)) * math.sin(7 * t + 2); c = lin("#74412f")
        for x, z, w0, h0, r, col in PATCH:
            dx, dz = (a - x) * math.cos(r) + (t - z) * math.sin(r), (t - z) * math.cos(r) - (a - x) * math.sin(r)
            if abs(dx) < w0 and abs(dz) < h0:
                c = lin(col); k *= 0.72 if abs(dx) > w0 - 0.008 or abs(dz) > h0 - 0.006 else 1.0
        return [x * k for x in c]
    f = [(k - nx - 2, k - nx - 1, k, k - 1) for j in range(1, nz + 1) for i in range(1, nx + 1) for k in (j * (nx + 1) + i,)]; grid = [(i / nx, j / nz) for j in range(nz + 1) for i in range(nx + 1)]
    sail = mesh("sail", [tuple(at(a, t, 0)) for a, t in grid], f, mat("sailcloth", rough=0.9, attr="col", trans=0.30), [dye(a, t) for a, t in grid], parent=boat); TICKS.append(lambda u: (sail.data.vertices.foreach_set("co", [c for a, t in grid for c in at(a, t, u)]), sail.data.update()))
    for t in (0, 1):
        A, B_ = at(0, t, 0), at(1, t, 0); d = (B_ - A).normalized(); rod_("yard", [A - d * 0.22, B_ + d * 0.22], 0.048, 0.036, wood)
    top = MAST + Vector((0.04, 0, 6.6)); slack = lambda A, B_, k: [A.lerp(B_, i / 14) - Vector((0, 0, 4 * k * (i / 14) * (1 - i / 14))) for i in range(15)]
    for A, B_, k in ((at(1, 1, 0), Vector((4.1, 0, 0.95)), .05), (top, Vector((-3.9, 0, 0.80)), .10), (at(0, 0, 0), Vector((-3.0, -0.35, 0.50)), .16), (at(1, 0, 0), Vector((2.2, -0.5, 0.45)), .05), (at(0, 1, 0), top, 0), (at(1, 1, 0), top, 0)):
        rod_("line", slack(A, B_, k), 0.013, 0.013, rope)
    for i, (x, y, z, r) in enumerate(((-0.75, -.18, .42, .2), (-0.20, -.10, .44, -.1), (0.98, -.16, .42, .15), (1.52, -.10, .43, -.2), (-0.48, -.12, .72, .05), (1.25, -.12, .71, .1))):  # sacks of paddy round the mast
        v, f = [], []  # a full sack: a pillow with two pinched, ruffled ends
        for j in range(25):
            u = j / 24 * 2 - 1; q = (1 - abs(u) ** 3.2) ** 0.5
            for k in range(28):
                b_ = TAU * k / 28; m = q * (1 + 0.05 * math.sin(3 * b_ + i) + 0.10 * abs(u) ** 5 * math.sin(9 * b_)) + 0.10 * (abs(u) > 0.93); v.append((u * 1.0, m * math.copysign(abs(math.cos(b_)) ** 0.75, math.cos(b_)), m * math.copysign(abs(math.sin(b_)) ** 0.75, math.sin(b_)) * (1 if math.sin(b_) > 0 else 0.8)))
                if j:
                    f.append(((j - 1) * 28 + k, (j - 1) * 28 + (k + 1) % 28, j * 28 + (k + 1) % 28, j * 28 + k))
        o = mesh("sack", v, f, mat("jute" + str(i % 2), ("#7d6540", "#6c5535")[i % 2], 0.95)); o.scale = (0.40, 0.24, 0.17); o.location = (x, y, z); o.rotation_euler = (0.1 * r, r * 0.6, r); o.parent = boat
    boat.rotation_euler[2] = -0.20; light(1.2); info = view(-4.7, 4.7, -0.35, 7.0, 42, 4)
elif NAME == "egretfly":
    n, T = 18, 0.62; e, flap = w.bird("egret", 0.95, 2); e.rotation_euler = (0.10, -0.03, 0.22); TICKS.append(lambda u: (flap(u), setattr(e.location, "z", -0.030 * math.sin(TAU * u - 0.4)))); light(2.4); info = view(-0.62, 0.62, -0.42, 0.52, 110, 2)
elif NAME == "egret":
    n, T = 96, 6.4; wading(); light(); info = view(-0.40, 0.72, -0.03, 0.92, 150, 5)
elif NAME == "hill":
    n, T = 6, 1; S = [ripe(40 + i) for i in range(n)]
    def go(u):
        for i, o in enumerate(S):
            o.location.y = 0 if i == round(u * 6) % 6 else -900 - 9 * i  # the others wait behind the camera
    TICKS.append(go); light(); info = view(-0.62, 0.62, -0.05, 1.12, 250, 7)
elif NAME == "bund":
    # The trodden earth path between the plots (আইল), bare in the middle, with grass and straw along its edges.
    h_ = lambda x, y: 0.17 * (1 - ss(.30, .72, np.abs(y + 0.10 * waves(x, y * 0, 5, 4, 3.4)))) + 0.018 * waves(x, y, 8, 5, .7) - 0.02 * ss(0, .25, .16 - np.abs(y - .02)); w.land((50, 2.2), .05, h_, pbr("brown_mud_03", 1.1, (1.0, 0.86, 0.66), second=("grass_path_2", .7, 1.4)))
    edge_ = lambda x, y: (np.abs(np.abs(y + 0.10 * waves(x, y * 0, 5, 4, 3.4)) - .56) < .22 + .14 * waves(x, y, 14, 3, 2.1)); scatter(turf("green", 8, 4, .15), strew(9500, -24.5, 24.5, -.82, .80, h_, 1, edge_), 1.0, seed=1, vary=.45); scatter(turf("dry", 6, 9, .12), strew(2600, -24.5, 24.5, -.75, .70, h_, 2, edge_), .9, seed=2, vary=.4)
    b = Build(6); R = random.Random(6)
    for i in range(1500):
        x, y = R.uniform(-24.4, 24.4), R.uniform(-.45, .45); c = [q * R.uniform(.7, 1.1) for q in lin("#d6b468")]; a = R.uniform(0, TAU); L = R.uniform(.05, .20); z = float(h_(np.array(x), np.array(y))) + .008; b.tube([(x, y, z), (x + L * math.cos(a), y + L * math.sin(a), z + .004)], [.0022, .0018], c, 4)
    b.done("litter", mat("straw", rough=.8, attr="col")); light(1.6); info = view(-24, 24, -0.32, 0.42, 150, 15)
elif NAME == "cloud":
    # An evening sky of thin, broken cloud, 270 by 17 m of the bank's scale, whose two ends join so that it can drift for
    # ever. Lit from below and from the sun's side: gold on the edges that face it, rose-grey behind.
    ppm = 13; WW, HH = 270 * ppm, 17 * ppm; rg = np.random.default_rng(12); yy, xx = np.mgrid[0:HH, 0:WW]; up = 1 - yy / HH; X, Y = xx / WW, 2.6 * np.log(up + 0.16)  # flatter and closer together toward the horizon
    def noise(x, y, nx, sy, seed):
        g = np.random.default_rng(seed).random((64, nx)); a, b = x * nx, y * sy + 20; i, j = np.floor(a).astype(int), np.floor(b).astype(int); u, v = a - i, b - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); G_ = lambda p, q: g[q % 64, p % nx]
        return (G_(i, j) * (1 - u) + G_(i + 1, j) * u) * (1 - v) + (G_(i, j + 1) * (1 - u) + G_(i + 1, j + 1) * u) * v
    fbm = lambda x, y, k, o, seed: sum(noise(x, y, k * 2 ** i, 1.5 * 2 ** i, seed + i) * 0.55 ** i for i in range(o)) / sum(0.55 ** i for i in range(o))
    wx, wy = fbm(X, Y, 9, 4, 50) - .5, fbm(X, Y, 9, 4, 70) - .5; dens = lambda dx, dy: ss(.50, .74, 0.62 * fbm(X + wx * .030 + dx, Y + wy * .9 + dy, 11, 7, 3) + 0.38 * fbm(X + wx * .012 + dx, Y + wy * .5 + dy, 34, 5, 30) + 0.10 * (fbm(X, Y * .4, 4, 2, 90) - .5))
    d, toward = dens(0, 0), dens(0.0016, -0.10); lit = np.clip(0.62 + 1.5 * (d - toward), 0, 1)[..., None]; col = np.array([222, 158, 132.]) * (1 - lit) + np.array([255, 244, 214.]) * lit; al = d ** .8 * 0.80 * ss(.02, .16, up) * (1 - ss(.62, .98, up))
    im = bpy.data.images.new("cloud", WW, HH, alpha=True); im.pixels.foreach_set(np.concatenate([col / 255, al[..., None]], -1)[::-1].astype(np.float32).ravel()); im.alpha_mode = "STRAIGHT"; info = dict(w=WW, h=HH, ppm=ppm, ox=0, oy=HH)
    os.makedirs(os.path.join(OUT, NAME), exist_ok=True); im.filepath_raw = os.path.join(OUT, NAME, "000.png"); im.file_format = "PNG"; im.save()
w.air() if NAME == "bank" else None
os.makedirs(os.path.join(OUT, NAME), exist_ok=True)
for f in [] if NAME == "cloud" else (STILLS or range(n)):
    p = os.path.join(OUT, NAME, f"{f:03d}.png")
    for t in TICKS:
        t(f / n)
    sc.cycles.seed = f + 1; sc.render.filepath = p; bpy.ops.render.render(write_still=True); print("FRAME", NAME, f, flush=True)
json.dump(dict(info, n=n, T=T), open(os.path.join(OUT, NAME, "info.json"), "w")); print("DONE", NAME, flush=True)
