"""
The doyel (দোয়েল, Oriental magpie-robin, Copsychus saularis; the male), built feather by feather and rendered to frames:
glossy blue-black above and on the breast, white belly, the long white bar on the wing, and a long black tail with white
outer feathers. scripts/build/paddy_crew.mjs packs the frames; the footer landscape and the home page's typed line use them.

  blender -b -P scripts/build/doyel.py -- OUT_DIR doyelfly|doyelperch [--frames 0,9] [--ppm 14]

Lengths are centimetres: x forward, y to the bird's left, z up. doyelfly holds one wing beat, then the wings closing for the
dip between two bursts; doyelperch is a loop on a perch, feet at the origin: it looks about, flicks its tail, and sings.
"""
import bpy, bmesh, sys, os, json, math, random
from mathutils import Vector, Quaternion, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
OUT, WHO = args[0], args[1]
opt = lambda name, d: args[args.index(name) + 1] if name in args else d
ONLY = [int(x) for x in opt("--frames", "").split(",") if x]
PPM = float(opt("--ppm", "14"))  # pixels to a centimetre
D = math.radians; TAU = math.pi * 2
lerp = lambda a, b, k: a + (b - a) * k
clamp = lambda x, a=0.0, b=1.0: min(b, max(a, x))
smooth = lambda x: (lambda k: k * k * (3 - 2 * k))(clamp(x))
FLY = WHO == "doyelfly"
BEAT, CLOSE = 24, 10  # frames in a beat, and in the closing of the wings
C = dict(n=BEAT + CLOSE, T=0.2, yaw=30, elev=13, box=(13.5, 12.5, 11.0, 14.5)) if FLY else dict(n=112, T=7.466, yaw=24, elev=7, box=(11.5, 9.0, 2.0, 15.5))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
R = random.Random(7)


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def plumage(name, rough=0.42, gloss=True, bump=0.0):
    """Feather: the colour painted on the mesh, and on the dark ones a cold blue gloss where the surface turns to the light."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "col"
    nt.links.new(at.outputs[0], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = rough
    if gloss:
        b.inputs["Sheen Weight"].default_value = 0.05; b.inputs["Sheen Tint"].default_value = (0.45, 0.62, 1, 1); b.inputs["Sheen Roughness"].default_value = 0.4
        b.inputs["Specular Tint"].default_value = (0.50, 0.68, 1.0, 1); b.inputs["Specular IOR Level"].default_value = 0.42
    if bump:
        co = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.1, 3.2, 3.2)
        vo = nt.nodes.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = 1.5; bu = nt.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = bump; bu.inputs["Distance"].default_value = 0.12
        nt.links.new(co.outputs["Object"], mp.inputs[0]); nt.links.new(mp.outputs[0], vo.inputs["Vector"]); nt.links.new(vo.outputs["Distance"], bu.inputs["Height"]); nt.links.new(bu.outputs[0], b.inputs["Normal"])
    return m


def solid(name, col, rough, spec=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(col), 1); b.inputs["Roughness"].default_value = rough; b.inputs["Specular IOR Level"].default_value = spec
    return m


INK, INK2, SOOT, WHITE, CREAM = lin("#06070c"), lin("#0a0e1a"), lin("#101116"), lin("#e4e2da"), lin("#cfccc2")
mixc = lambda a, b, k: [lerp(x, y, k) for x, y in zip(a, b)]
COAT = plumage("coat", 0.46)
BODY, FEATHER = plumage("body", 0.44, bump=0.22), plumage("feather", 0.42)
SKULL = plumage("skull", 0.50, bump=0.10)  # the short close feathers of the head shine less


def mesh(name, v, f, cols, mat, parent=None):
    """cols: one colour to a vertex."""
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    at = me.color_attributes.new("col", "FLOAT_COLOR", "POINT"); at.data.foreach_set("color", [x for c in cols for x in (*c, 1.0)])
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.parent = parent; o.rotation_mode = "QUATERNION"
    return o


def surface(st):
    """The smooth skin through stations (x, z of the middle, half width, half height): u along it, a round it, to a point."""
    def at(u, a):
        i = max(0, min(len(st) - 2, int(u))); t = u - i; p = [st[max(0, i - 1)], st[i], st[i + 1], st[min(len(st) - 1, i + 2)]]
        x, z, w, h = [0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3) for k in range(4)]
        return Vector((x, math.cos(a) * max(w, 0.01), z + math.sin(a) * max(h, 0.01)))
    return at


def loft(name, st, paint, mat, seg=48, sub=8):
    at = surface(st); v, f, c = [], [], []; n = (len(st) - 1) * sub
    for i in range(n + 1):
        for j in range(seg):
            a = j / seg * TAU; p = at(i / sub, a); v.append(p); c.append(paint(p, a))
            if i:
                f.append(((i - 1) * seg + j, (i - 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg, i * seg + j))
    return mesh(name, v, f, c, mat)


def coat(name, st, paint, parent, L, w, skip=lambda p: False, lift=0.16, ends=(0.3, 0.3)):
    """The small feathers of the body: rows of them from tail to head, each lying back over the ones behind it, soft at the
    tip where the barbs part. L, w: length and width of one at a point."""
    at = surface(st); V, F, Cc = [], [], []; u, row, top = ends[0], 0, len(st) - 1 - ends[1]
    while u < top:
        c0 = at(u, 0); mid = at(u, math.pi / 2); girth = sum((at(u, k / 24 * TAU) - at(u, (k + 1) / 24 * TAU)).length for k in range(24)); wide = w(c0)
        n = max(6, int(girth / (wide * 0.62)))
        for k in range(n):
            a = (k + 0.5 * (row % 2) + R.uniform(-0.22, 0.22)) / n * TAU; uu = u + R.uniform(-0.05, 0.05); p = at(uu, a)
            if skip(p):
                continue
            back = (at(uu - 0.04, a) - p).normalized(); side = (at(uu, a + 0.05) - at(uu, a - 0.05)).normalized(); nn = side.cross(back)
            nn = nn if nn.dot(p - Vector((p.x, 0, mid.z * 0 + (at(uu, math.pi / 2).z + at(uu, -math.pi / 2).z) / 2))) > 0 else -nn
            nn.normalize(); turn_ = R.uniform(-0.16, 0.16); back = (back + side * turn_).normalized(); side = nn.cross(back).normalized()
            l = L(p) * R.uniform(0.85, 1.18); base = p - nn * 0.02 - back * l * 0.25; col = paint(p + back * l * 0.4, a); tone = R.uniform(0.82, 1.16); b0 = len(V); nx, ny = 6, 6
            for i in range(nx + 1):
                q = i / nx; ww = wide * R.uniform(0.96, 1.04) * 0.5 * math.sin(math.pi * min(1, 0.18 + q * 0.62)) ** 0.8
                for j in range(ny + 1):
                    t = j / ny * 2 - 1; tip = (0.16 * l * (R.random() - 0.35) if i == nx else 0) - 0.30 * l * t * t * q  # rounded, and frayed at the end
                    V.append(base + back * (q * l + tip) + side * (t * ww) + nn * (lift * l * (0.25 + 0.6 * math.sin(q * 2.1)) * 0.55 - 0.05 * l * t * t))
                    shade = (0.62 + 0.38 * smooth(q * 1.6)) * tone * (0.90 + 0.10 * math.cos(j * math.pi)) * (1.18 if j == ny // 2 else 1); Cc.append([min(1, x * shade) for x in col])
                    if i and j < ny:
                        z = b0 + (i - 1) * (ny + 1) + j; F.append((z, z + 1, z + ny + 2, z + ny + 1))
        u += L(c0) * 0.30 / max(0.05, (at(min(u + 0.5, top), math.pi / 2) - at(max(0, u - 0.5), math.pi / 2)).length); row += 1
    o = mesh(name, V, F, Cc, COAT, parent); print("COAT", name, len(F)); return o


bird = bpy.data.objects.new("bird", None); sc.collection.objects.link(bird); bird.rotation_mode = "QUATERNION"


def paint_body(p, a):
    # black bib to a ragged line across the breast; white from there back, up to the flanks
    rag = 0.16 * math.sin(p.y * 7 + p.x * 3) + 0.10 * math.sin(p.z * 11 + p.x * 9) + R.uniform(-0.05, 0.05)
    front = smooth((1.75 + rag - p.x - 0.25 * max(0, p.z + 1)) / 0.35); low = smooth((-0.05 + rag - p.z + 0.06 * (p.x + 1)) / 0.30)
    k = front * low
    return mixc(mixc(INK, INK2, clamp(0.5 + 0.5 * math.sin(a))), mixc(CREAM, WHITE, smooth((p.z + 2.3) / 1.4)), k)


BODY_ST = [(-5.5, 0.35, 0.10, 0.08), (-5.0, 0.30, 0.62, 0.42), (-4.0, 0.16, 1.05, 0.86), (-2.6, -0.02, 1.52, 1.42), (-1.0, -0.12, 1.84, 1.82), (0.6, -0.06, 1.92, 1.94), (2.0, 0.12, 1.70, 1.76), (3.2, 0.42, 1.36, 1.42), (4.2, 0.72, 1.12, 1.16), (4.9, 0.9, 0.7, 0.75), (5.1, 0.92, 0.05, 0.05)]
body = loft("body", BODY_ST, paint_body, BODY)
body.parent = bird
head = bpy.data.objects.new("head", None); sc.collection.objects.link(head); head.parent = bird; head.rotation_mode = "QUATERNION"
SKULL_ST = [(-1.75, -0.35, 0.10, 0.10), (-1.5, -0.32, 0.72, 0.80), (-0.8, -0.12, 1.14, 1.18), (0.1, 0.06, 1.24, 1.24), (0.9, 0.06, 1.12, 1.10), (1.5, -0.04, 0.80, 0.76), (1.95, -0.14, 0.42, 0.42), (2.15, -0.16, 0.20, 0.22)]
skull = loft("skull", SKULL_ST, lambda p, a: mixc(INK, INK2, clamp(0.5 + 0.5 * math.sin(a))), SKULL)
skull.parent = head
NECK_ST = [(-1.9, -0.75, 0.10, 0.10), (-1.5, -0.6, 0.85, 0.85), (-0.5, -0.22, 1.22, 1.24), (0.4, 0.0, 1.14, 1.16), (1.1, 0.15, 0.6, 0.6), (1.2, 0.15, 0.05, 0.05)]
neck = loft("neck", NECK_ST, lambda p, a: INK, SKULL); neck.parent = bird; neck.rotation_mode = "QUATERNION"
BILL = solid("bill", "#15161a", 0.28, 0.6)


def bill(up):
    st = [(1.75, 0.30, 0.22), (2.3, 0.24, 0.19), (3.0, 0.15, 0.13), (3.55, 0.07, 0.07), (3.85, 0.012, 0.012)]; v, f = [], []; n = 14
    for i, (x, w, h) in enumerate(st):
        for j in range(n + 1):
            a = math.pi * j / n; v.append((x, math.cos(a) * w, (math.sin(a) * h if up else -math.sin(a) * h * 0.8) - (0.10 * ((x - 1.75) / 2.1) ** 2)))
            if i and j < n:
                q = (i - 1) * (n + 1) + j; f.append((q, q + 1, q + n + 2, q + n + 1))
    o = mesh("bill", v, f, [INK] * len(v), BILL, head); o.location = (0, 0, -0.17); return o


upper, lower = bill(True), bill(False)


def eye(s):
    """A dark brown eye with a black pupil, seated in the head behind its lids, and one small light in it: the sky, high
    and to the front. No mirror shine: several lights in so small an eye make it look like a glass bead."""
    hold = bpy.data.objects.new("eye", None); sc.collection.objects.link(hold); hold.parent = head; hold.rotation_mode = "QUATERNION"
    n = Vector((0.26, s, 0.07)).normalized(); f = (Vector((1, 0, -0.05)) - n * n.x).normalized(); hold.location = (1.02, s * 0.925, 0.20)
    hold.rotation_quaternion = Matrix((f, n.cross(f), n)).transposed().to_quaternion(); hold.scale = (1, 0.92, 1)  # its own +Z looks out
    v, fa, c = [], [], []; rings, seg = 16, 32
    for i in range(rings + 1):
        th = i / rings * D(88)
        for k in range(seg):
            a = k / seg * TAU; r = 0.285 * math.sin(th); v.append((r * math.cos(a), r * math.sin(a), 0.225 * math.cos(th) - 0.02)); q = r / 0.285
            iris = mixc(lin("#2e190b"), lin("#170b05"), smooth((q - 0.62) / 0.3)); c.append(mixc(lin("#020202"), iris, smooth((q - 0.52) / 0.10)))
            if i:
                fa.append(((i - 1) * seg + k, (i - 1) * seg + (k + 1) % seg, i * seg + (k + 1) % seg, i * seg + k))
    o = mesh("ball", v, fa, c, EYE, hold)
    # the lids: a rim of bare dark skin, a little heavier above, drawn to a point at the front and back
    v, fa, c = [], [], []; m = 10
    for k in range(48):
        a = k / 48 * TAU; top = math.sin(a) * (1 if s * 1 > 0 else -1) > 0; w = 0.050 + (0.022 if top else 0); R0 = 0.292 + 0.030 * abs(math.cos(a)) ** 6
        for j in range(m):
            b = j / m * TAU; r = R0 + math.cos(b) * w; v.append((r * math.cos(a), r * math.sin(a), 0.035 + math.sin(b) * 0.055)); c.append(mixc(lin("#1b1a1c"), lin("#08080b"), 0.5 + 0.5 * math.cos(b)))
            fa.append((k * m + j, ((k + 1) % 48) * m + j, ((k + 1) % 48) * m + (j + 1) % m, k * m + (j + 1) % m))
    mesh("lids", v, fa, c, LID, hold)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.043, segments=12, ring_count=8); g = bpy.context.object; g.parent = head; g.data.materials.append(GLINT); g.scale = (1.15, 0.4, 0.9)
    g.location = hold.location + n * 0.195 + f * 0.085 + Vector((0, 0, 0.105))


EYE, LID = plumage("iris", 0.30, gloss=False), plumage("lid", 0.55, gloss=False)
EYE.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.10
GLINT = solid("glint", "#dfe6ee", 0.4); b = GLINT.node_tree.nodes["Principled BSDF"]; b.inputs["Emission Color"].default_value = (0.9, 0.95, 1, 1); b.inputs["Emission Strength"].default_value = 0.55
for s in (-1, 1):
    eye(s)
gloss = lambda p, a: mixc(INK, INK2, clamp(0.5 + 0.5 * math.sin(a)))
coat("coat", BODY_ST, paint_body, body, lambda p: lerp(1.05, 0.72, smooth((p.x + 1) / 5)), lambda p: lerp(0.78, 0.55, smooth((p.x + 1) / 5)), ends=(0.6, 0.9))
coat("ruff", NECK_ST, gloss, neck, lambda p: 0.62, lambda p: 0.46, ends=(1.1, 1.4))
coat("cap", SKULL_ST, gloss, head, lambda p: lerp(0.52, 0.26, smooth((p.x + 0.2) / 1.8)), lambda p: lerp(0.38, 0.20, smooth((p.x + 0.2) / 1.8)), lift=0.10, ends=(0.9, 0.35),
     skip=lambda p: ((p.x - 1.02) / 0.40) ** 2 + ((p.z - 0.20) / 0.36) ** 2 < 1)
for s in (-1, 1):  # nostrils, and the bristles at the corner of the bill
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05, segments=10, ring_count=6, location=(2.12, s * 0.235, -0.09)); o = bpy.context.object; o.scale = (1.9, 0.5, 0.7); o.parent = head; o.data.materials.append(solid("nostril", "#020202", 0.9, 0.1))
    v, f = [], []
    for k in range(6):
        a = Vector((1.72 - 0.05 * k, s * (0.42 + 0.05 * k), -0.30 + 0.05 * k)); d = Vector((1, s * (0.35 + 0.07 * k), -0.42 + 0.13 * k)).normalized(); z = len(v)
        for q in range(5):
            m = a + d * 0.55 * q / 4 + Vector((0, 0, -0.10 * (q / 4) ** 2)); r = 0.014 * (1 - q / 4.4); v += [m + Vector((0, 0, r)), m + Vector((0, s * r, -r)), m + Vector((0, -s * r, -r))]
            if q:
                f += [(z + (q - 1) * 3 + e, z + (q - 1) * 3 + (e + 1) % 3, z + q * 3 + (e + 1) % 3, z + q * 3 + e) for e in range(3)]
    mesh("bristles", v, f, [INK] * len(v), LID, head)


def feather(name, L, w, col, edge=None, tip=0.75, camber=0.05, lead=0.38):
    """A vane from the origin along +X, its face to +Z: narrow at the root, rounded at the end, the pale shaft nearer the
    leading side (+Y), barbs running out from it at a slant, parted here and there, and the margin a little worn.
    edge: another colour along one side of it, (colour, from, to) across the vane."""
    v, f, c = [], [], []; big = L > 4; nx, ny = (44, 14) if big else (16, 8); split = [(R.uniform(0.35, 0.9), R.choice((0, 1)), R.uniform(0.012, 0.03)) for _ in range(3 if big else 1)]
    ts = [j / ny for j in range(ny + 1)]; ts = sorted(ts + [lead - 0.028, lead, lead + 0.028]); m = len(ts)
    for i in range(nx + 1):
        u = i / nx; wide = w * (0.45 + 0.55 * smooth(u / 0.28)) * (math.sqrt(max(0.0, 1 - ((u - tip) / (1 - tip)) ** 2)) if u > tip else 1)
        for j, t in enumerate(ts):
            q = abs(t - lead); far = q / (lead if t < lead else 1 - lead); shaft = q < 0.03; x = u + 0.05 * far * smooth((1 - u) / 0.16)  # barbs slant to the tip
            y = wide * (lead - t); z = camber * w * (1 - (2 * t - 1) ** 2) - 0.035 * L * u * u
            for at_, side_, gap in split:  # a parting: the barbs before and after it draw away from each other
                if (t > lead) == bool(side_) and abs(u - at_ - 0.05 * far) < 0.05:
                    e = u - at_ - 0.05 * far; x += math.copysign(gap * far * (1 - abs(e) / 0.05), e); z -= 0.03 * far * (1 - abs(e) / 0.05)
            v.append((min(1.02, x) * L, y, z + (0.030 * (1 - 0.7 * u) if q < 0.004 else 0.0))); k = 0
            if edge:
                k = smooth((t - edge[1]) / 0.08) * (1 - smooth((t - edge[2]) / 0.08))
            base = mixc(col, edge[0] if edge else col, k); barb = 0.84 + 0.16 * math.sin(i * math.pi) + 0.16 * (0.5 + 0.5 * math.cos(i * math.pi)); worn = smooth((far - 0.86) / 0.14) * 0.10 * (1 - k)
            pale = lin("#4a4642") if sum(base) < 1 else lin("#d8d2c4"); c.append(mixc([x_ * barb for x_ in base], pale, 0.55 if shaft else worn))
            if i and j < m - 1:
                a = (i - 1) * m + j; f.append((a, a + 1, a + m + 1, a + m))
    return mesh(name, v, f, c, FEATHER, bird)


# ---------------------------------------------------------------- the wing: every feather knows its place open and closed
PRIM, SEC = 10, 9
WING = {}
for s in (-1, 1):
    W = WING[s] = []
    for i in range(PRIM):  # 0 the outermost
        W.append(("p", i, feather("p", [5.6, 7.0, 7.6, 7.7, 7.5, 7.2, 6.8, 6.4, 6.1, 5.9][i], 1.12, SOOT, (INK2, 0.0, 0.36))))
    for i in range(SEC):  # 0 next to the primaries; the innermost edged white, which makes the long bar of the closed wing
        W.append(("s", i, feather("s", 5.7 - 0.09 * i, 1.30, SOOT, (WHITE, 0.0, 0.62) if i >= 5 else (INK2, 0.0, 0.4))))
    for i in range(11):  # greater coverts
        W.append(("g", i, feather("g", 2.7, 1.12, WHITE if i >= 4 else INK, tip=0.6)))
    for i in range(11):  # median coverts
        W.append(("m", i, feather("m", 1.9, 1.10, WHITE if i >= 5 else INK, tip=0.55)))
    for i in range(12):  # the small ones along the front of the wing
        W.append(("l", i, feather("l", 1.45, 1.15, INK2, tip=0.5)))
ARM = {s: loft(f"arm{s}", [(0, 0, 0.05, 0.05), (0.15, 0, 0.5, 0.34), (1.6, 0, 0.50, 0.30), (3.2, 0, 0.42, 0.24), (4.4, 0, 0.34, 0.18), (4.8, 0, 0.05, 0.03)], lambda p, a: INK2, BODY, 20, 5) for s in WING}
HAND = {s: loft(f"hand{s}", [(-0.3, 0, 0.05, 0.03), (0, 0, 0.36, 0.18), (1.4, 0, 0.26, 0.13), (2.6, 0, 0.05, 0.03)], lambda p, a: INK2, BODY, 16, 5) for s in WING}
for d in (ARM, HAND):
    for o in d.values():
        o.parent = bird

TAIL = [(i, feather("t", [9.3, 9.2, 8.9, 8.2, 7.4, 6.5][i // 2], 1.12, INK if i < 6 else WHITE, None if i < 6 else (WHITE, 0, 1), tip=0.84, camber=0.03, lead=0.5)) for i in range(12)]


def put(o, base, d, n):
    """Stand a feather at base, running along d, its face toward n."""
    d = d.normalized(); n = (n - d * n.dot(d)).normalized(); o.location = base; o.rotation_quaternion = Matrix((d, n.cross(d), n)).transposed().to_quaternion()


def wing(s, arm, hand, spread, fold):
    """arm, hand: degrees above level of the inner and the outer half; spread: how far the hand is stretched; fold: 0 open, 1 closed on the body."""
    up = Vector((0, 0, 1)); out = Vector((0, s, 0)); fwd = Vector((1, 0, 0))
    S = Vector((1.9, s * 1.25, 0.95))
    da = (out * math.cos(D(arm)) + up * math.sin(D(arm)) + fwd * lerp(0.05, 0.22, 1 - spread)).normalized(); wrist = S + da * 4.5 * lerp(0.72, 1, spread)
    dh = (out * math.cos(D(hand)) + up * math.sin(D(hand)) + fwd * lerp(-0.75, 0.02, spread)).normalized(); tip = wrist + dh * 2.4
    na = (up * math.cos(D(arm)) - out * math.sin(D(arm))); nh = (up * math.cos(D(hand)) - out * math.sin(D(hand)))
    cw, cs = Vector((2.55, s * 1.62, 0.35)), Vector((1.3, s * 1.45, 1.25))  # wrist and shoulder of the closed wing
    side = Vector((-0.10, s, 0.42)).normalized(); k = smooth(fold)
    for kind, i, o in WING[s]:
        if kind == "p":
            q = i / (PRIM - 1); a = lerp(8, 74, q ** 0.85) + (1 - spread) * 14; base = tip.lerp(wrist, q); d = (dh * math.cos(D(a)) - fwd * math.sin(D(a))); n = nh; off = 0.035 * (PRIM - i)
            cb, cd, co = cw + Vector((-0.5 - 0.10 * (PRIM - i), 0, -0.05 - 0.05 * i)), Vector((-1, -s * 0.16, -0.02 - 0.012 * i)), 0.02 * i
        elif kind == "s":
            q = i / (SEC - 1); base = wrist.lerp(S, q * 0.94) - fwd * 0.05; a = lerp(74, 96, q); d = (da * math.cos(D(a)) - fwd * math.sin(D(a))); n = na; off = -0.03 * i
            cb, cd, co = cw.lerp(cs, 0.15 + 0.75 * q) + Vector((-0.55, 0, 0)), Vector((-1, -s * 0.17, 0.02 - 0.10 * q)), 0.22 + 0.03 * i
        else:
            m = {"g": 10, "m": 10, "l": 11}[kind]; q = i / m; lift = {"g": 0.10, "m": 0.17, "l": 0.24}[kind]; ahead = {"g": 0.10, "m": 0.24, "l": 0.42}[kind]
            base = (tip.lerp(wrist, q / 0.28) if q < 0.28 else wrist.lerp(S, (q - 0.28) / 0.72 * 0.98)) + fwd * ahead; e = q > 0.28
            a = lerp(52, 95, q); d = ((da if e else dh) * math.cos(D(a)) - fwd * math.sin(D(a))); n = (na if e else nh) + fwd * 0.10; off = lift - 0.008 * i
            cb = cw.lerp(cs, 0.05 + 0.9 * q) + Vector(({"g": -0.35, "m": 0.0, "l": 0.35}[kind], 0, 0)); cd = Vector((-1, -s * 0.10, 0.03 - 0.12 * q)); co = {"g": 0.52, "m": 0.60, "l": 0.68}[kind] + 0.01 * i
        put(o, (base + n * off).lerp(cb + side * co * 0.5, k), d.normalized().lerp(cd.normalized(), k), n.lerp(side + Vector((0, 0, 0.05)), k))
    put(ARM[s], S, da.lerp((cw - cs), k), na.lerp(side, k)); ARM[s].location = S.lerp(cs - side * 0.35, k); ARM[s].scale = (wrist - S).length / 4.8 * lerp(1, 0.36, k), 1, 1
    for o in [ARM[s], HAND[s]] + [o for kind, i, o in WING[s] if kind == "l"]:  # tucked in among the back feathers
        o.hide_render = k > 0.3
    put(HAND[s], wrist.lerp(cw - side * 0.35, k), dh.lerp(Vector((-1, -s * 0.15, 0)), k), nh.lerp(side, k))


def tail(cock, spread):
    for i, o in TAIL:
        s = 1 if i % 2 else -1; q = (i // 2 + 0.5) / 6; a = D(spread * q) * s; c, e = math.cos(D(cock)), math.sin(D(cock))
        d = Vector((-math.cos(a) * c, math.sin(a), math.cos(a) * e)); put(o, Vector((-4.3, s * 0.30 * q, 0.42 - 0.085 * (i // 2))), d, Vector((e, 0, c)))


def limb(name, pts, rad, ring, col, mat, seg=14):
    """A scaled leg or toe: a tube along pts, rad its thickness, ring how many plates of horn overlap along it."""
    n = max(24, ring * 5); P = []
    for i in range(n + 1):
        u = i / n * (len(pts) - 1); k = min(len(pts) - 2, int(u)); t = u - k; q = [pts[max(0, k - 1)], pts[k], pts[k + 1], pts[min(len(pts) - 1, k + 2)]]
        P.append(0.5 * (2 * q[1] + (q[2] - q[0]) * t + (2 * q[0] - 5 * q[1] + 4 * q[2] - q[3]) * t * t + (3 * q[1] - q[0] - 3 * q[2] + q[3]) * t ** 3))
    v, f, c = [], [], []; ref = Vector((0, 1, 0.01))
    for i, p in enumerate(P):
        d = (P[min(n, i + 1)] - P[max(0, i - 1)]).normalized(); a = (ref - d * ref.dot(d)).normalized(); b = d.cross(a); u = i / n; g = frac(u * ring) if ring else 0
        r = rad(u) * (1 + (0.10 * (1 - g) if ring else 0))  # each plate stands proud of the next
        for j in range(seg):
            w = j / seg * TAU; v.append(p + (a * math.cos(w) + b * math.sin(w)) * r); c.append([x * (0.55 + 0.6 * (1 - g) if ring else 1) for x in col])
            if i:
                f.append(((i - 1) * seg + j, (i - 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg, i * seg + j))
    f += [tuple(range(seg)), tuple(range(n * seg, (n + 1) * seg))]
    return mesh(name, v, f, c, mat)


frac = lambda x: x - math.floor(x)
if not FLY:
    SKIN, CLAW = plumage("skin", 0.48, gloss=False), plumage("claw", 0.22, gloss=False); shin, horn = lin("#3a3536"), lin("#0c0a0a")
    for s in (-1, 1):
        f = Vector((0.15 * s, s * 0.55, 0.16)); ank = f + Vector((-0.80, 0, 2.35))
        limb("tarsus", [f + Vector((-0.30, 0, 3.4)), ank, f + Vector((-0.38, 0, 1.1)), f + Vector((0, 0, 0.02))], lambda u: 0.135 - 0.03 * math.sin(math.pi * u) + 0.03 * math.exp(-((u - 0.34) / 0.06) ** 2), 13, shin, SKIN)
        for a, l in ((-26, 0.95), (0, 1.2), (26, 0.95), (180, 0.80)):  # three toes forward, one behind, each ending in a hooked claw
            d = Vector((math.cos(D(a)), math.sin(D(a)), 0)); z = Vector((0, 0, 1)); e = f + d * l * 0.92 - z * 0.16
            limb("toe", [f - z * 0.02, f + d * l * 0.35 + z * 0.08, f + d * l * 0.68 + z * 0.02, e], lambda u: 0.100 - 0.030 * u + 0.012 * math.cos(u * 3 * TAU), 7, shin, SKIN)
            limb("claw", [e - d * 0.05 + z * 0.03, e + d * 0.20 + z * 0.05, e + d * 0.37 - z * 0.07, e + d * 0.43 - z * 0.25], lambda u: 0.070 * (1 - u) ** 0.75 + 0.004, 0, horn, CLAW, 10)
        thigh = [(-0.9, 0, 0.12, 0.12), (-0.6, 0, 0.42, 0.40), (0.0, 0, 0.62, 0.62), (0.8, 0, 0.66, 0.66), (1.2, 0, 0.1, 0.1)]  # the feathered thigh
        t = bpy.data.objects.new("thigh", None); sc.collection.objects.link(t); t.rotation_mode = "QUATERNION"; t.location = f + Vector((-0.45, 0, 3.45)); t.rotation_quaternion = Vector((1, 0, 0)).rotation_difference(Vector((0.25, 0, 1)))
        o = loft("thigh", thigh, lambda p, a: CREAM, BODY); o.parent = t; coat("down", thigh, lambda p, a: mixc(CREAM, WHITE, R.random()), t, lambda p: 0.62, lambda p: 0.36, ends=(0.5, 0.5))

curve = lambda keys, t: next((lerp(a[1], b[1], smooth((t - a[0]) / (b[0] - a[0]))) for a, b in zip(keys, keys[1:]) if t <= b[0]), keys[-1][1])
rot = lambda yaw=0, pitch=0, roll=0: Quaternion((0, 0, 1), D(yaw)) @ Quaternion((0, 1, 0), D(pitch)) @ Quaternion((1, 0, 0), D(roll))


def pose(i):
    if FLY:
        ph = i / BEAT if i < BEAT else 0.0; k = 0 if i < BEAT else smooth((i - BEAT + 1) / CLOSE)
        up = math.cos(TAU * ph); late = math.cos(TAU * (ph - 0.11)); down = math.sin(TAU * ph) > 0  # top of the stroke at 0
        spread = lerp(1.0, 0.50, clamp(-math.sin(TAU * (ph - 0.04))) ** 1.2)  # drawn in on the way up
        for s in (-1, 1):
            wing(s, 14 + 46 * up, 10 + 56 * late, spread, k)
        bird.location = (0, 0, lerp(-0.45 * math.cos(TAU * (ph - 0.12)), 0, k)); bird.rotation_quaternion = rot(0, -7 + 1.5 * math.sin(TAU * ph), 0)
        tail(-3 + 2.5 * math.sin(TAU * (ph - 0.2)), lerp(34 + 8 * math.sin(TAU * ph), 12, k))
        head.location = (5.15, 0, 1.30); neck.location = (4.25, 0, 0.95); neck.rotation_quaternion = rot(0, -14, 0); head.rotation_quaternion = rot(0, 6, 0); lower.rotation_quaternion = rot()
        return
    t = i * C["T"] / C["n"]
    flick = sum(math.exp(-((t - c) / 0.16) ** 2) * a for c, a in ((0.75, 1), (1.15, 0.7), (3.0, 1), (6.35, 0.9), (6.7, 0.6)))
    song = smooth((t - 3.7) / 0.35) * (1 - smooth((t - 5.7) / 0.3)); gape = song * max(0.0, math.sin((t - 3.7) * 15.5)) ** 0.7
    look = curve([(0, 4), (0.55, 4), (0.68, -30), (1.5, -30), (1.63, 16), (2.35, 16), (2.48, 44), (3.3, 44), (3.55, -6), (5.9, -6), (6.05, -34), (6.9, -34), (7.05, 4), (7.5, 4)], t)
    nod = curve([(0, 0), (1.5, 0), (1.6, 8), (2.4, 8), (2.5, -3), (3.5, -3), (3.8, -20), (5.6, -20), (6.0, 2), (6.9, 2), (7.05, 0), (7.5, 0)], t)
    tilt = curve([(0, 0), (0.6, 0), (0.7, 7), (1.5, 7), (1.65, -9), (2.4, -9), (2.5, 0), (7.5, 0)], t)
    br = math.sin(TAU * t / C["T"] * 9) * 0.5 + gape * 1.2
    q = rot(0, -44 - 4 * song + 3 * flick, 0); bird.rotation_quaternion = q; bird.location = Vector((0.15, 0, 4.55)) - q @ Vector((-0.6, 0, -0.2)); body.scale = (1, 1 + 0.012 * br, 1 + 0.012 * br)
    for s in (-1, 1):
        wing(s, 0, 0, 1, 1)
    tail(24 + 38 * flick + 5 * song, 5 + 24 * flick)
    want = rot(look, nod, tilt); neck.location = (4.1, 0, 1.0); neck.rotation_quaternion = rot(0, 4, 0); head.location = (4.95, 0, 1.30); head.rotation_quaternion = q.inverted() @ want; lower.rotation_quaternion = rot(0, 17 * gape, 0)


# ---------------------------------------------------------------- light, camera, film: as for the crew, a little whiter
yaw = D(-C["yaw"]); TURN = Quaternion((0, 0, 1), -yaw); turn = lambda d: TURN @ d


def sun(az, el, energy, col, ang):
    a, e = D(az), D(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); l = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    l.data.energy = energy; l.data.color = col; l.data.angle = D(ang); l.rotation_mode = "QUATERNION"; l.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(turn(d)); sc.collection.objects.link(l)


sun(40, 42, 6.0, (1.0, 0.86, 0.66), 4); sun(-62, 38, 4.2, (0.92, 0.96, 1.0), 14); sun(150, 30, 3.0, (0.72, 0.84, 1.0), 10); sun(-80, -35, 0.9, (1.0, 0.92, 0.78), 30)
wd = bpy.data.worlds.new("sky"); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.74, 0.84, 1.0, 1); bg.inputs[1].default_value = 0.62
L, Rt, B, U = C["box"]; W, H = round((L + Rt) * PPM / 2) * 2, round((B + U) * PPM / 2) * 2; EL = D(C["elev"])
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = "ORTHO"; cam.data.sensor_fit = "HORIZONTAL"; cam.data.ortho_scale = W / PPM; cam.data.clip_end = 300
right, back = Vector((1, 0, 0)), Vector((0, math.cos(EL), -math.sin(EL))); up = Vector((0, math.sin(EL), math.cos(EL)))
cam.matrix_world = Matrix.Translation(turn(right * ((Rt - L) / 2) + up * ((U - B) / 2) - back * 80)) @ Matrix((turn(right), turn(up), turn(-back))).transposed().to_4x4()
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.film_transparent = True; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "Standard"; sc.render.engine = "BLENDER_EEVEE"; sc.eevee.taa_render_samples = int(opt("--samples", "32"))
os.makedirs(os.path.join(OUT, WHO), exist_ok=True)
for i in range(C["n"]):
    if ONLY and i not in ONLY:
        continue
    pose(i); sc.render.filepath = os.path.join(OUT, WHO, f"{i:03d}.png"); bpy.ops.render.render(write_still=True)
info = dict(n=C["n"], T=C["T"], w=W, h=H, ppm=PPM * 100, ox=round(L * PPM, 2), oy=round(U * PPM, 2), tall=0.2, speed=0)  # ppm: to the metre, as for the crew
if FLY:
    info["beat"] = BEAT
json.dump(info, open(os.path.join(OUT, WHO, "info.json"), "w"))
print("DONE", WHO, C["n"], W, H)
