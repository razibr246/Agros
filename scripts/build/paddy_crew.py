"""
The harvest crew of the home page's footer landscape: real rigged people, posed, dressed, lit and rendered to frames.

build_people.py makes the bodies (MakeHuman, CC0) from paddy_crew.json. This script gives each one a looped piece of
work (walking under a shoulder pole, walking with a head load, cutting paddy, poling a boat, flying a kite), lets
Blender's cloth solver hang the lungi and the sari on the moving body, models the paddy they carry, and renders every
frame with a clear background. scripts/build/paddy_crew.mjs packs the frames into the sheets the page loads.

  blender -b -P scripts/build/paddy_crew.py -- GLB_DIR OUT_DIR who [--frames 0,9,18] [--ppm 136] [--draft]

The home page's films (scripts/build/film/) use the same people in their own work: caller (a farmer photographing a leaf),
officer (at a tablet), kolshi (carrying water on the hip), umbrella (standing in the flood). With --bake DIR nothing is
rendered: every garment, hand and prop is written out frame by frame, for a scene with its own light and camera.

Person space is (forward, left, up) in metres, feet at 0. The body faces right on screen, turned a little to the viewer.
"""
import bpy, bmesh, sys, os, json, math, random
from mathutils import Vector, Quaternion, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
GLB, OUT, SELF = args[0], args[1], args[2]
WHO = SELF.rstrip("23")  # carrier2 is another person at the carrier's work
opt = lambda name, d: args[args.index(name) + 1] if name in args else d
ONLY = [int(x) for x in opt("--frames", "").split(",") if x]
PPM = float(opt("--ppm", "136"))
TAU = math.pi * 2
D = math.radians
lerp = lambda a, b, k: a + (b - a) * k
clamp = lambda x, a=0.0, b=1.0: min(b, max(a, x))
smooth = lambda x: (lambda k: k * k * (3 - 2 * k))(clamp(x))
frac = lambda x: x - math.floor(x)

# box: metres seen left, right, down, up of the feet. sheet frames n over T seconds.
CREW = {
    "carrier": dict(T=0.98, n=54, stride=1.04, yaw=17, box=(1.16, 1.20, 0.10, 1.86)),
    "headload": dict(T=1.14, n=58, stride=1.0, yaw=17, box=(0.80, 0.80, 0.10, 1.98)),
    "cutter": dict(T=5.6, n=132, step=0.34, yaw=24, box=(0.66, 1.12, 0.12, 1.40)),  # step: metres gained on the crop each round
    "cutwoman": dict(T=5.6, n=132, step=0.34, yaw=24, box=(0.66, 1.12, 0.12, 1.36)),
    "boatman": dict(T=5.2, n=78, yaw=12, box=(0.85, 1.10, 0.10, 2.35)),
    "helmsman": dict(T=5.2, n=52, yaw=14, box=(1.75, 0.75, 0.85, 1.95)),  # at the steering oar of the sailing boat
    "passenger": dict(T=6.4, n=64, yaw=38, box=(0.55, 0.75, 0.10, 1.45)),  # sitting in a boat, looking about
    "stook": dict(T=1.0, n=3, yaw=0, box=(0.54, 0.54, 0.08, 1.26)),  # sheaves stood up to dry: three of them, not a loop
    "laid": dict(T=1.0, n=3, yaw=24, box=(0.16, 1.16, 0.16, 0.36)),  # the handful a cutter has just put down, where it was put
    "child": dict(T=4.8, n=96, yaw=20, box=(0.55, 0.75, 0.08, 1.75)),
    "kite": dict(T=4.8, n=96, yaw=0, box=(0.85, 1.55, 1.36, 0.85)),  # its middle at the origin, not standing on the ground
    "caller": dict(T=4.8, n=96, yaw=30, box=(0.6, 0.7, 0.10, 1.85)),
    "officer": dict(T=4.8, n=96, yaw=50, box=(0.6, 0.7, 0.10, 1.95)),
    "umbrella": dict(T=4.8, n=96, yaw=30, box=(0.8, 0.8, 0.10, 2.35)),
    "kolshi": dict(T=1.2, n=40, stride=0.92, yaw=17, box=(0.80, 0.80, 0.10, 1.98)),
}
BODY = {"caller": "farmer", "umbrella": "boatman", "kolshi": "headload"}  # the villagers at other work (the farmer and the officer are in film/people.json)
BAKE = opt("--bake", "")
THINGS = ("stook", "kite", "laid")  # no person in these
C = CREW[WHO]
ELEV = D(5)


def V(f, l, u):
    """Person space to the rig's own space (it faces -Y, its left is +X)."""
    return Vector((l, -f, u))


def curve(keys, u):
    """Periodic monotone cubic through (u, v) keys, u in 0..1: no overshoot, no corner."""
    n = len(keys)
    ks = [(keys[-1][0] - 1, keys[-1][1])] + list(keys) + [(keys[0][0] + 1, keys[0][1]), (keys[1][0] + 1, keys[1][1])]
    ks = [(keys[-2][0] - 1, keys[-2][1])] + ks
    u = frac(u)
    for i in range(1, len(ks) - 2):
        if ks[i][0] <= u < ks[i + 1][0]:
            def sl(j):
                a = (ks[j][1] - ks[j - 1][1]) / (ks[j][0] - ks[j - 1][0]); b = (ks[j + 1][1] - ks[j][1]) / (ks[j + 1][0] - ks[j][0])
                return 0.0 if a * b <= 0 else 2 * a * b / (a + b)
            h = ks[i + 1][0] - ks[i][0]; t = (u - ks[i][0]) / h
            m0, m1 = sl(i), sl(i + 1)
            return (2 * t ** 3 - 3 * t ** 2 + 1) * ks[i][1] + (t ** 3 - 2 * t ** 2 + t) * h * m0 + (3 * t ** 2 - 2 * t ** 3) * ks[i + 1][1] + (t ** 3 - t ** 2) * h * m1
    return keys[0][1]


# ---------------------------------------------------------------- scene and person
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(GLB, f"{'carrier' if WHO in THINGS else SELF if SELF != WHO else BODY.get(WHO, WHO)}.glb"))
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
meshes = [o for o in bpy.data.objects if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
for o in list(bpy.data.objects):
    if o is not rig and o not in meshes:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()
RB = {b.name: rig.matrix_world @ b.matrix_local for b in rig.data.bones}  # rest, in world = person's rig space
RQ = {n: m.to_quaternion() for n, m in RB.items()}
RH = {n: m.to_translation() for n, m in RB.items()}
PAR = {b.name: (b.parent.name if b.parent else None) for b in rig.data.bones}
WQ = rig.matrix_world.to_quaternion()
part = lambda *keys: next((o for o in meshes if any(k in (o.name + " " + " ".join(s.material.name for s in o.material_slots if s.material)).lower() for k in keys)), None)
body = part(" skin"); lower = part("cloth_low"); top = part("cloth_top"); pallu = part("cloth_pallu"); scarf = part("cloth_scarf")
print("PARTS", [(o.name, [s.material.name for s in o.material_slots], len(o.data.vertices)) for o in meshes])
HEAD_TOP = max((body.matrix_world @ v.co).z for v in body.data.vertices)
FEM = pallu is not None


def edit(o, fn):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); fn(bm)
    bm.transform(o.matrix_world.inverted()); bm.normal_update(); bm.to_mesh(o.data); bm.free(); o.data.update()


def cut_below(o, z):
    edit(o, lambda bm: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, -1), clear_outer=True))


for o in meshes:  # the exporter splits a mesh at its seams: sew it up, or cloth would tear there
    edit(o, lambda bm: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5))
    for p in o.data.polygons:
        p.use_smooth = True
KNEE = RH["calf_r"].z
if WHO in ("carrier", "cutter", "boatman", "umbrella", "helmsman"):
    cut_below(lower, KNEE - (0.05 if WHO not in ("boatman", "helmsman") else 0.16))  # a lungi hitched up for work
if WHO == "officer" and top:  # a half-sleeved shirt: the cuffs of the long one go
    far = [(RH[f"lowerarm_{s}"].lerp(RH[f"hand_{s}"], 0.45), (RH[f"hand_{s}"] - RH[f"lowerarm_{s}"]).normalized()) for s in "lr"]
    edit(top, lambda bm: bmesh.ops.delete(bm, geom=[v for v in bm.verts if any(0 < (v.co - p).dot(d) < 0.3 and ((v.co - p) - d * (v.co - p).dot(d)).length < 0.075 for p, d in far)], context="VERTS"))
    cut_below(top, min((top.matrix_world @ v.co).z for v in top.data.vertices) + 0.016)  # an even hem
if WHO == "child":  # his own loose clothes are cut below, from his own shape
    for o in (top, lower):
        meshes.remove(o); bpy.data.objects.remove(o, do_unlink=True)
if scarf:  # her head cloth is made as real cloth below, not a cap on the skull
    hair = part("hair")
    if hair:  # only the parting shows in front of the cloth
        edit(hair, lambda bm: bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > RH["head"].y - 0.005 or v.co.z < HEAD_TOP - 0.16], context="VERTS"))
    meshes.remove(scarf); SCARF_MAT = scarf.material_slots[0].material; bpy.data.objects.remove(scarf, do_unlink=True)
if WHO == "carrier" and top:  # bare to the waist under the pole
    meshes.remove(top); bpy.data.objects.remove(top, do_unlink=True); top = None

# ---------------------------------------------------------------- posing
ORDER = []
def _walk(b):
    ORDER.append(b.name)
    for c in b.children:
        _walk(c)
for b in rig.data.bones:
    if not b.parent:
        _walk(b)


def swing(a, b):
    return a.normalized().rotation_difference(b.normalized())


def rot(yaw=0.0, pitch=0.0, roll=0.0):
    """Turn left, bend forward, lean right, in degrees."""
    return Quaternion((0, 0, 1), D(yaw)) @ Quaternion((1, 0, 0), D(pitch)) @ Quaternion((0, 1, 0), D(roll))


class Pose:
    """Forward kinematics in rig space. q[b] is the turn of a bone from its rest; p[b] where its head is."""

    def __init__(s):
        s.q, s.p = {}, {}

    def root(s, pos, q):
        for n in ("Root",):
            s.q[n], s.p[n] = Quaternion(), RH[n].copy()
        s.q["pelvis"], s.p["pelvis"] = q, pos

    def put(s, n, q=None):
        par = PAR[n]
        s.p[n] = s.p[par] + s.q[par] @ (RH[n] - RH[par])
        s.q[n] = s.q[par] if q is None else q

    def aim(s, n, child, d):
        par = PAR[n]
        s.put(n)
        s.q[n] = swing(s.q[par] @ (RH[child] - RH[n]), d) @ s.q[par]

    def limb(s, a, b, c, target, pole):
        """Two bones a, b reach so that joint c lands on target, bending toward pole. Returns how far it fell short."""
        s.put(a)
        A = s.p[a]; l1 = (RH[b] - RH[a]).length; l2 = (RH[c] - RH[b]).length
        d = target - A; r = d.length; m = (l1 + l2) * 0.998; short = max(0.0, r - m)
        r = clamp(r, abs(l1 - l2) + 1e-3, m); u = d.normalized()
        ca = clamp((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1)
        w = (pole - u * pole.dot(u)).normalized()
        j = A + u * (l1 * ca) + w * (l1 * math.sqrt(1 - ca * ca))
        s.aim(a, b, j - A); s.aim(b, c, (A + u * r) - j)
        return short

    def fill(s):
        for n in ORDER:
            if n not in s.q:
                s.put(n)

    def key(s, f):
        s.fill()
        for n in ORDER:
            pb = rig.pose.bones[n]; pb.rotation_mode = "QUATERNION"; par = PAR[n]
            rq = RQ[n]
            qp = s.q[par] if par else Quaternion()
            pb.rotation_quaternion = (rq.inverted() @ qp.inverted() @ s.q[n] @ rq).normalized()
            if n in LASTQ and LASTQ[n].dot(pb.rotation_quaternion) < 0:
                pb.rotation_quaternion.negate()
            LASTQ[n] = pb.rotation_quaternion.copy()
            pb.keyframe_insert("rotation_quaternion", frame=f)
            if n == "pelvis":
                off = s.p[n] - RH[n]
                pb.location = rq.inverted() @ off; pb.keyframe_insert("location", frame=f)


LASTQ = {}


def hand_axes(side):
    """At rest: the way the fingers point, and the way the palm faces."""
    w, i, p, m = (RH[f"{n}_{side}"] for n in ("hand", "index_01", "pinky_01", "middle_01"))
    f = (m - w).normalized(); n = (i - w).cross(p - w).normalized()  # right hand, palm side found from the thumb's root
    th = RH[f"thumb_02_{side}"] - (w + (m - w) * 0.45)
    n = n if n.dot(th) > 0 else -n
    n = (n - f * n.dot(f)).normalized()
    return f, n


def frame3(f, n):
    f = f.normalized(); n = (n - f * n.dot(f)).normalized()
    return Matrix((f, n, f.cross(n))).transposed()


def set_hand(P, side, f, n, curl=0.0, thumb=0.0):
    """Turn the hand so its fingers point along f with the palm toward n, share the twist with the forearm, close it."""
    rf, rn = hand_axes(side)
    Q = (frame3(f, n) @ frame3(rf, rn).transposed()).to_quaternion()
    fa, h = f"lowerarm_{side}", f"hand_{side}"
    axis = (P.q[fa] @ (RH[h] - RH[fa])).normalized()
    rel = Q @ P.q[fa].inverted()
    tw = 2 * math.atan2(Vector((rel.x, rel.y, rel.z)).dot(axis), rel.w)
    tw = (tw + math.pi) % TAU - math.pi
    P.q[fa] = Quaternion(axis, tw * 0.5) @ P.q[fa]
    P.put(h, Q)
    ax = rf.cross(rn).normalized()  # turning about this closes a finger toward the palm
    for fi in ("index", "middle", "ring", "pinky"):
        a = 0.0
        for j, k in ((1, 0.95), (2, 1.25), (3, 0.8)):
            a += curl * k
            P.put(f"{fi}_0{j}_{side}", Q @ Quaternion(ax, a))
    for j in (1, 2, 3):
        d = Q @ rn
        b = f"thumb_0{j}_{side}"; P.put(b)
        P.q[b] = Quaternion(((Q @ rf).cross(d)).normalized(), thumb * 0.45 * j) @ P.q[f"hand_{side}"]


def turn_wrist(P, side, Q):
    """The hand turned to Q, the forearm sharing the twist."""
    fa, h = f"lowerarm_{side}", f"hand_{side}"; axis = (P.q[fa] @ (RH[h] - RH[fa])).normalized(); rel = Q @ P.q[fa].inverted()
    tw = (2 * math.atan2(Vector((rel.x, rel.y, rel.z)).dot(axis), rel.w) + math.pi) % TAU - math.pi; P.q[fa] = Quaternion(axis, tw * 0.5) @ P.q[fa]; P.put(h, Q)


class Hand:
    """A hand's own skin, closed on a flat thing by feel: each finger bends until its skin meets the thing and no further, so
    that nothing passes through anything. Worked out once with the hand at rest; every frame then carries it along."""

    def __init__(s, side):
        import numpy as np
        s.np, s.side, s.h = np, side, f"hand_{side}"; s.f, s.n = hand_axes(side); s.ax = s.f.cross(s.n).normalized(); s.bones = [s.h] + [f"{x}_0{j}_{side}" for x in ("thumb", "index", "middle", "ring", "pinky") for j in (1, 2, 3)]
        gi = {body.vertex_groups[b].index: i for i, b in enumerate(s.bones) if b in body.vertex_groups}; X, W = [], []
        for v in body.data.vertices:
            w = [0.0] * len(s.bones)
            for g in v.groups:
                if g.group in gi:
                    w[gi[g.group]] = g.weight
            if sum(w) > 0.6:
                X.append(body.matrix_world @ v.co); W.append(w)
        s.X = np.array([tuple(x) for x in X]); s.W = np.array(W); s.W /= s.W.sum(1, keepdims=True); s.turn = {b: Quaternion() for b in s.bones}

    def joints(s):
        q, p = {s.h: Quaternion()}, {s.h: RH[s.h].copy()}
        for b in s.bones[1:]:
            a = PAR[b]; a = a if a in q else s.h; p[b] = p[a] + q[a] @ (RH[b] - RH[a]); q[b] = q[a] @ s.turn[b]
        return q, p

    def skin(s, only=None):
        np = s.np; q, p = s.joints(); m = slice(None) if only is None else only; X, W = s.X[m], s.W[m]; out = np.zeros_like(X)
        for i, b in enumerate(s.bones):
            k = W[:, i] > 1e-4
            if k.any():
                out[k] += W[k, i:i + 1] * ((X[k] - np.array(RH[b])) @ np.array(q[b].to_matrix()).T + np.array(p[b]))
        return out

    def seg(s, *names):
        return s.W[:, [s.bones.index(f"{n}_{s.side}") for n in names]].sum(1) > 0.5

    def bend(s, b, a):
        s.turn[f"{b}_{s.side}"] = Quaternion(s.ax, a)

    def thumb_to(s, aim, inside, seed=2):
        """The thumb laid with its pad on a point, by trying many ways and keeping the best."""
        np = s.np; r = np.random.default_rng(seed); T = s.seg("thumb_01", "thumb_02", "thumb_03"); tip = s.seg("thumb_03")[T]; far = (s.X[T] - np.array(RH[f"thumb_03_{s.side}"])); pad = tip & (np.linalg.norm(far, axis=1) > np.quantile(np.linalg.norm(far[tip], axis=1), 0.45)); mu, sd = np.zeros(9), np.array([.5] * 3 + [.3] * 6); lim = np.array([.95] * 3 + [.6] * 6); best = (9e9, mu)
        for _ in range(14):
            C = []
            for x in np.clip(mu + sd * r.normal(size=(90, 9)), -lim, lim):
                for j in range(3):
                    v = Vector(x[3 * j:3 * j + 3]); s.turn[f"thumb_0{j + 1}_{s.side}"] = Quaternion(v, v.length) if v.length > 1e-6 else Quaternion()
                y = s.skin(T); C.append((float(np.linalg.norm(y[pad].mean(0) - aim) * 40 + 0.25 * inside(y).sum() + 0.10 * (x * x).sum()), x))
            C.sort(key=lambda z: z[0]); top_ = np.array([x for _, x in C[:12]]); mu, sd = top_.mean(0), top_.std(0) + 0.015; best = min(best, C[0], key=lambda z: z[0])
        for j in range(3):
            v = Vector(best[1][3 * j:3 * j + 3]); s.turn[f"thumb_0{j + 1}_{s.side}"] = Quaternion(v, v.length)
        y = s.skin(T); print("THUMB", s.side, "off by %.1f mm," % (1000 * np.linalg.norm(y[pad].mean(0) - aim)), int(inside(y).sum()), "points inside")

    def hold(s, size, knuckle, slant, thumb):
        """A flat thing of this size (his right, up, thick) lying on the palm. knuckle: where on it the middle knuckle is; slant:
        how far the fingers lean from its up toward his right; thumb: the point of its face the thumb lies on."""
        np = s.np; a = D(slant); t = s.n.cross(s.f); up = (s.f * math.cos(a) + t * math.sin(a)).normalized(); side = up.cross(s.n).normalized(); s.E = Matrix((side, up, s.n)).transposed(); E = np.array(s.E); half = np.array(size) / 2 + 0.0008
        k = RH[f"middle_01_{s.side}"]; base = k - side * knuckle[0] - up * knuckle[1]; loc = lambda y: (y - np.array(s.c)) @ E; inside = lambda y: (np.abs(loc(y)) < half).all(1)
        palm = ~s.seg("thumb_02", "thumb_03", *[f"{x}_0{j}" for x in ("index", "middle", "ring", "pinky") for j in (1, 2, 3)]); s.c = base; y = loc(s.skin(palm)); on = (np.abs(y[:, :2]) < half[:2]).all(1); s.c = base + s.n * (max(0.012, y[on, 2].max() if on.any() else 0.012) + half[2])
        for x in ("index", "middle", "ring", "pinky"):
            for j, lo, hi in ((1, -0.45, 0.55), (2, 0.0, 1.35), (3, 0.0, 0.8)):
                rest = s.seg(*[f"{x}_0{i}" for i in range(j, 4)]); g = lo; s.bend(f"{x}_0{j}", g)
                while g < hi:
                    s.bend(f"{x}_0{j}", g + 0.03)
                    if inside(s.skin(rest)).any():
                        s.bend(f"{x}_0{j}", g); break
                    g += 0.03
        s.thumb_to(np.array(s.c) + E @ np.array([thumb[0], thumb[1], size[2] / 2 + 0.009]), inside); print("GRIP", s.side, int(inside(s.skin()).sum()), "of", len(s.X), "points of the hand inside the thing"); return s

    def point(s):
        """The first finger out to touch, the others folded, the thumb against them."""
        for x, q in (("index", (0.20, 0.30, 0.15)), ("middle", (0.75, 0.95, 0.5)), ("ring", (0.90, 1.05, 0.6)), ("pinky", (0.95, 1.05, 0.6))):
            for j in (1, 2, 3):
                s.bend(f"{x}_0{j}", q[j - 1])
        _, p = s.joints(); s.thumb_to(s.np.array(p[f"middle_03_{s.side}"] + s.n * 0.018), lambda y: s.np.zeros(len(y), bool)); s.finger = s.skin(s.seg("index_03")); return s

    def lay(s, P, Q):
        for b in s.bones[1:]:
            a = PAR[b]; P.put(b, P.q[a] @ s.turn[b])


HANDS = {}


def spine(P, pel, q_chest, q_neck, q_head):
    """Pelvis to chest in an even curve, then neck and head."""
    P.root(*pel)
    for n, k in (("spine_01", 0.34), ("spine_02", 0.7), ("spine_03", 1.0)):
        P.put(n, pel[1].slerp(q_chest, k))
    P.put("neck_01", q_neck); P.put("head", q_head)


def grip_wrist(c, f, n):
    f = f.normalized(); n = (n - f * n.dot(f)).normalized()
    return c - f * 0.088 - n * 0.03


ANK = RH["foot_r"].z; BALL = Vector((-(RH["ball_r"].y - RH["foot_r"].y), 0, RH["ball_r"].z - ANK)); HEEL = Vector((-0.05, 0, -ANK))
STANCE = 0.62


def gait_foot(p, S):
    """One foot of a walk at phase p: ankle forward and height in the body's frame, sole pitch (toe down +) and toe bend
    in degrees. It lands on the heel, rolls flat, and leaves over the ball; while it is down it goes back exactly as
    fast as the body goes forward, so it never slides."""
    p = frac(p); L = STANCE * S

    def down(k):
        x = L * (0.47 - k)
        strike = -17 * (1 - smooth(k / 0.16)); rise = 46 * max(0.0, (k - 0.52) / 0.48) ** 1.6
        ang = strike + rise; piv = HEEL if strike < 0 else BALL
        a = D(ang); v = -piv  # from the pivot to the ankle
        r = (v.x * math.cos(a) + v.z * math.sin(a), -v.x * math.sin(a) + v.z * math.cos(a))
        zp = 0.0 if strike < 0 else ANK + BALL.z
        return x + piv.x + r[0], zp + r[1], ang
    if p < STANCE:
        x, z, ang = down(p / STANCE)
        return x, z, ang, max(0.0, ang), True
    v = (p - STANCE) / (1 - STANCE)
    x0, z0, a0 = down(1.0); x1, z1, a1 = down(0.0)
    dur = 1 - STANCE; m = -S * dur  # leaves and lands moving with the ground
    h = lambda t, a, ma, b, mb: (2 * t ** 3 - 3 * t * t + 1) * a + (t ** 3 - 2 * t * t + t) * ma + (3 * t * t - 2 * t ** 3) * b + (t ** 3 - t * t) * mb
    x = h(v, x0, m * 0.55, x1, m * 0.8)
    z = h(v, z0, 0.10, z1, -0.05) + 0.035 * math.sin(math.pi * v) ** 2
    ang = curve_open([(0, a0), (0.16, 55), (0.45, 22), (0.72, -8), (0.92, -19), (1, a1)], v)
    toe = max(0.0, a0 * (1 - v / 0.35))
    return x, z, ang, toe, False


def curve_open(keys, t):
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if t <= b:
            return lerp(x, y, smooth((t - a) / (b - a)))
    return keys[-1][1]


def legs_walk(P, ph, S, wide=0.075):
    worst = 0
    for side, sgn, off in (("r", -1, 0.0), ("l", 1, 0.5)):
        x, z, ang, toe, _ = gait_foot(ph + off, S)
        worst = max(worst, P.limb(f"thigh_{side}", f"calf_{side}", f"foot_{side}", V(x, sgn * wide, z), V(1, sgn * 0.10, 0)))
        P.put(f"foot_{side}", rot(sgn * 6, ang)); P.put(f"ball_{side}", rot(sgn * 6, ang - toe))
    return worst


def legs_stand(P, feet):
    worst = 0
    for side, sgn in (("r", -1), ("l", 1)):
        f, l, heel, lift = (*feet[side], 0)[:4]
        a = D(heel); v = -BALL; r = (v.x * math.cos(a) + v.z * math.sin(a), -v.x * math.sin(a) + v.z * math.cos(a))
        worst = max(worst, P.limb(f"thigh_{side}", f"calf_{side}", f"foot_{side}", V(f + BALL.x + r[0], l, ANK + BALL.z + r[1] + lift), V(1, sgn * 0.32, 0)))
        P.put(f"foot_{side}", rot(sgn * 14, heel)); P.put(f"ball_{side}", rot(sgn * 14, 0))
    return worst


def arm_free(P, side, sh, el, out=6, hand_curl=0.35):
    """A hanging arm: shoulder and elbow angles in degrees forward of straight down."""
    sgn = 1 if side == "l" else -1
    P.put(f"clavicle_{side}")
    o = math.sin(D(out)) * sgn
    P.aim(f"upperarm_{side}", f"lowerarm_{side}", V(math.sin(D(sh)), o, -math.cos(D(sh))))
    P.aim(f"lowerarm_{side}", f"hand_{side}", V(math.sin(D(sh + el)), o * 0.2, -math.cos(D(sh + el))))
    d = V(math.sin(D(sh + el + 8)), 0, -math.cos(D(sh + el + 8)))
    set_hand(P, side, d, V(-0.25, -sgn, 0), hand_curl, 0.3)


PROPS = {}
u100 = lambda v: v * HEAD_TOP / 100


def pose_walk(t, load):
    ph = t / C["T"]; S = C.get("stride", 0.6); P = Pose()
    c, s = math.cos(TAU * ph), math.sin(TAU * ph)
    bob = math.cos(2 * TAU * (ph - 0.31))
    hip = RH["thigh_r"].z - (0.052 if load == "pole" else 0.043) + 0.014 * bob
    pel = V(0.0, -0.018 * math.sin(TAU * (ph + 0.02)), hip + RH["pelvis"].z - RH["thigh_r"].z)
    lean = 8 if load == "pole" else 2.5
    qp = rot(6 * c, lean * 0.7 + 1.2 * math.cos(2 * TAU * (ph - 0.05)), -3.6 * math.sin(TAU * ph))
    k = 0.45 if load == "pole" else 0.8
    qc = rot(-7 * c * k, lean, 1.8 * math.sin(TAU * ph) + (-2.5 if load == "pole" else 0))
    qh = rot(-1.5 * c * k + (4 if load == "pole" else 0), (3 if load == "pole" else -1) + 1.0 * bob, 0.8 * s)
    spine(P, (pel, qp), qc, qc.slerp(qh, 0.5), qh)
    short = legs_walk(P, ph, S)
    if load == "pole":
        P.put("clavicle_r", qc @ rot(0, 0, 9))
        nk, sh = P.p["neck_01"], P.p["clavicle_r"] + P.q["clavicle_r"] @ (RH["upperarm_r"] - RH["clavicle_r"])
        rest = lerp(nk, sh, 0.52) + V(-0.01, 0, 0.072)
        spring = 0.030 * math.cos(2 * TAU * (ph - 0.31) - 1.25); tip = 0.022 * math.sin(TAU * ph - 0.5)
        pole = lambda f: rest + V(f, -0.02, -0.055 * f * f * (1 + 0) + spring * f * f * 1.5 + tip * f + 0.012 * f)
        PROPS["pole"] = pole
        PROPS["swing"] = (5.5 * math.sin(TAU * ph - 1.1), 5.5 * math.sin(TAU * ph - 1.9), 3 * math.sin(TAU * ph - 0.4))
        c0 = pole(0.33)
        f, n = V(0.45, 0.25, 0.86), V(0.0, 1.0, -0.25)
        P.limb("upperarm_r", "lowerarm_r", "hand_r", grip_wrist(c0, f, n), V(0.15, -0.5, -1))
        set_hand(P, "r", f, n, 1.05, 1.1)
        arm_free(P, "l", 1 + 15 * c, 20 + 10 * (0.5 + 0.5 * c), 11, 0.55)
    elif load == "pot":  # a brass kolshi on the hip, the arm round its neck
        c1 = P.p["pelvis"] + P.q["pelvis"] @ V(0.035, 0.265, 0.115); PROPS["pot"] = (c1, qp)
        P.put("clavicle_l", qc @ rot(0, 0, 5)); f, n = V(0.80, -0.45, -0.30), V(-0.45, -0.75, -0.3)
        P.limb("upperarm_l", "lowerarm_l", "hand_l", c1 + V(0.075, 0.125, 0.095), V(-0.7, 1.0, 0.1)); set_hand(P, "l", f, n, 0.55, 0.4)
        arm_free(P, "r", 2 - 19 * c, 14 + 12 * (0.5 - 0.5 * c), 13, 0.5)
    else:
        top_h = P.p["head"] + P.q["head"] @ (Vector((0, RH["head"].y, HEAD_TOP)) - RH["head"])
        PROPS["load"] = (top_h + V(0.0, 0, 0.115 + 0.004 * math.cos(2 * TAU * (ph - 0.31) - 0.8)), 1.6 * math.sin(2 * TAU * ph - 0.6), 1.4 * math.sin(TAU * ph - 0.5))
        P.put("clavicle_l", qc @ rot(0, 0, -16))
        f, n = V(-0.15, -0.35, 0.93), V(0.1, -1, -0.1)
        P.limb("upperarm_l", "lowerarm_l", "hand_l", top_h + V(0.17, 0.20, 0.0) , V(0.55, 1.0, 0.1))
        set_hand(P, "l", f, n, 0.45, 0.4)
        arm_free(P, "r", 1 - 17 * c, 14 + 12 * (0.5 - 0.5 * c), 10, 0.62)
    return P, short


REAP = {  # one round of the cut: take a hill and draw the sickle through it, then the next one, lift the bunch clear, lay it down, step on
    "lean": [(0, 61), (0.10, 71), (0.17, 70), (0.27, 63), (0.36, 76), (0.43, 73), (0.54, 50), (0.68, 64), (0.73, 63), (0.87, 53)],
    "twist": [(0, -2), (0.10, -8), (0.18, 9), (0.27, 0), (0.36, -9), (0.44, 12), (0.54, 6), (0.68, -14), (0.82, -4)],
    "hf": [(0, -0.09), (0.10, -0.08), (0.27, -0.07), (0.37, -0.02), (0.44, -0.05), (0.54, -0.11), (0.68, -0.09), (0.86, -0.07)],
    "hz": [(0, 0.415), (0.10, 0.39), (0.18, 0.392), (0.27, 0.41), (0.36, 0.383), (0.43, 0.39), (0.54, 0.46), (0.68, 0.402), (0.78, 0.43), (0.88, 0.44)],
    "gf": [(0, 0.40), (0.09, 0.50), (0.13, 0.51), (0.18, 0.47), (0.26, 0.46), (0.34, 0.67), (0.38, 0.68), (0.44, 0.61), (0.54, 0.44), (0.68, 0.29), (0.74, 0.29), (0.87, 0.36)],
    "gl": [(0, 0.10), (0.09, 0.02), (0.18, 0.03), (0.26, 0.07), (0.34, 0.02), (0.44, 0.03), (0.54, 0.06), (0.68, -0.16), (0.75, -0.13), (0.88, 0.06)],
    "gz": [(0, 0.42), (0.09, 0.35), (0.13, 0.34), (0.18, 0.37), (0.26, 0.48), (0.34, 0.35), (0.38, 0.34), (0.44, 0.40), (0.54, 0.62), (0.68, 0.17), (0.74, 0.19), (0.87, 0.42)],
    "sf": [(0, 0.34), (0.08, 0.42), (0.125, 0.50), (0.18, 0.31), (0.26, 0.32), (0.33, 0.55), (0.375, 0.66), (0.43, 0.42), (0.55, 0.30), (0.76, 0.30)],
    "sl": [(0, -0.21), (0.125, -0.15), (0.18, -0.18), (0.26, -0.21), (0.375, -0.15), (0.43, -0.18), (0.55, -0.26), (0.76, -0.27)],
    "sz": [(0, 0.35), (0.08, 0.21), (0.125, 0.17), (0.18, 0.20), (0.26, 0.31), (0.33, 0.20), (0.375, 0.17), (0.43, 0.20), (0.55, 0.40), (0.76, 0.41)],
    "tilt": [(0, 0), (0.13, 0), (0.18, 6), (0.26, 13), (0.34, 4), (0.38, 2), (0.44, 8), (0.54, 18), (0.68, 76), (0.74, 70), (0.88, 8)],
    "look": [(0, 6), (0.10, 16), (0.18, 13), (0.27, 4), (0.37, 16), (0.45, 9), (0.55, -14), (0.70, 22), (0.80, 4), (0.90, -8)],
}
CUTS, FREE = (0.165, 0.415), 0.715  # when each hill comes away, and when the bunch is let go
LAID = lambda H: V(0.29 * H, -0.16, 0.17 * H)


def pose_reap(t):
    n = math.floor(t / C["T"] + 1e-6); u = max(0.0, t / C["T"] - n); r = {k: curve(v, u) for k, v in REAP.items()}; P = Pose()
    H = HEAD_TOP / 1.62; S = C["step"]
    bite = lambda a: smooth((u - a + 0.045) / 0.012) * (1 - smooth((u - a) / 0.012))
    saw = math.sin(u * 5.6 * 26) * (bite(CUTS[0]) + bite(CUTS[1]))  # short strokes just before a hill comes away
    go = n * S + S * smooth((u - 0.735) / 0.235); at = V(go, 0, 0)  # the body moves on once the bunch is down
    PROPS["go"] = go
    sr, sl = clamp((u - 0.75) / 0.085), clamp((u - 0.865) / 0.095)  # front foot, then back foot
    pel = at + V(r["hf"], 0.022 * (math.sin(math.pi * sl) - math.sin(math.pi * sr)), r["hz"] * HEAD_TOP + 0.01)
    qp = rot(r["twist"] * 0.3, r["lean"] * 0.52, 2.5 * (math.sin(math.pi * sr) - math.sin(math.pi * sl)))
    qc = rot(r["twist"], r["lean"] + 0.7 * saw, 0)
    qh = rot(r["twist"] * 0.6 - 3, r["lean"] * 0.45 + r["look"] * 0.5, 0)
    spine(P, (pel, qp), qc, qc.slerp(qh, 0.45), qh)
    short = legs_stand(P, {"r": (n * S + 0.13 * H + S * smooth(sr), -0.15, 14 * math.sin(math.pi * sr), 0.075 * math.sin(math.pi * sr)),
                           "l": (n * S - 0.24 * H + S * smooth(sl), 0.15, 26 + 22 * math.sin(math.pi * sl), 0.060 * math.sin(math.pi * sl))})
    P.put("clavicle_l"); P.put("clavicle_r")
    tl = D(r["tilt"]); stem = V(math.sin(tl), -0.25 * math.sin(tl), math.cos(tl))  # the way the cut stalks point
    f = V(0.30, -0.95, 0.0); f = f - stem * f.dot(stem); nn = f.cross(stem)
    nn = nn if nn.dot(V(-1, 0, 0)) > 0 or r["tilt"] > 45 else -nn
    c = at + V(r["gf"] * H, r["gl"], r["gz"] * H + 0.004 * saw)
    P.limb("upperarm_l", "lowerarm_l", "hand_l", grip_wrist(c, f, nn), V(-0.4, 1, 0.5))
    close = smooth((u - 0.095) / 0.035) * (1 - smooth((u - FREE + 0.01) / 0.04)) * (1 - 0.55 * smooth((u - 0.29) / 0.03) * (1 - smooth((u - 0.35) / 0.03)))
    set_hand(P, "l", f, nn, 0.3 + 0.75 * close, 0.3 + 0.8 * close)
    PROPS["fist"] = (c, stem, "one" if CUTS[0] <= u < CUTS[1] else "two" if CUTS[1] <= u < FREE else None)
    c2 = at + V(r["sf"] * H + 0.016 * saw, r["sl"], r["sz"] * H)
    f2, n2 = V(0.72, -0.38, -0.52), V(-0.35, 0.25, -0.9)
    P.limb("upperarm_r", "lowerarm_r", "hand_r", grip_wrist(c2, f2, n2), V(-0.7, -1, 0.3))
    set_hand(P, "r", f2, n2, 1.12, 1.1)
    return P, short


def pose_pole(t):
    u = frac(t / C["T"]); push = u < 0.6; k = smooth(u / 0.6) if push else smooth((u - 0.6) / 0.4)
    tf = lerp(0.42, -0.62, k) if push else lerp(-0.62, 0.42, k)
    tz = -0.42 + (0 if push else math.sin(math.pi * k) * 0.34)
    lean = curve([(0, 0), (0.15, 8), (0.42, 24), (0.58, 20), (0.8, 2)], u)
    P = Pose(); pel = V(lerp(-0.02, 0.09, lean / 24), 0, RH["pelvis"].z - 0.055 - 0.035 * lean / 24)
    qc = rot(-8, lean * 1.15, 0)
    spine(P, (pel, rot(-4, lean * 0.45, 0)), qc, rot(-4, lean * 0.7, 0), rot(-6, lean * 0.3 + 4, 0))
    short = legs_stand(P, {"r": (0.20, -0.11, 0), "l": (-0.27, 0.12, 4 + lean * 0.9)})
    P.put("clavicle_l"); P.put("clavicle_r")
    sh = P.p["clavicle_r"] + P.q["clavicle_r"] @ (RH["upperarm_r"] - RH["clavicle_r"])
    tip = V(tf, -0.30, tz)
    hold = sh + V(curve([(0, 0.33), (0.3, 0.27), (0.56, 0.12), (0.8, 0.26)], u), 0.10, curve([(0, 0.03), (0.3, -0.03), (0.56, -0.24), (0.8, -0.05)], u))
    d = (hold - tip).normalized(); low = hold - d * 0.30
    for side, c, n0 in (("r", hold, V(0, 1, 0)), ("l", low, V(0, -1, 0))):
        n = n0 - d * n0.dot(d); f = (d.cross(n) if side == "l" else n.cross(d)).normalized()
        f = f if f.dot(V(1, 0, 0)) > 0 else -f
        P.limb(f"upperarm_{side}", f"lowerarm_{side}", f"hand_{side}", grip_wrist(c, f, n), V(-0.4, -0.5 if side == "r" else 0.6, -1))
        set_hand(P, side, f, n, 1.05, 1.1)
    PROPS["rod"] = (tip - d * (1.5 if BAKE else 0), hold + d * 0.75)  # the footer's water hides the lower end; in the films it is seen going in
    return P, short


def pose_helm(t):
    """At the stern with both hands on the long steering oar (হাল), easing it to and fro, his eyes on the water ahead."""
    a = TAU * frac(t / C["T"]); s, c = math.sin(a), math.cos(a)
    P = Pose(); pel = V(-0.01 + 0.030 * s, 0.012 * c, RH["pelvis"].z - 0.045 - 0.008 * c)
    spine(P, (pel, rot(-6 - 3 * s, 3 + 2 * s, 0)), rot(-14 - 5 * s, 8 + 4 * s, 0), rot(2, 5 + 2 * s, 0), rot(9 + 7 * math.sin(a + 1.1), 2, 0))
    short = legs_stand(P, {"r": (0.17, -0.12, 0), "l": (-0.22, 0.13, 5)})
    P.put("clavicle_l"); P.put("clavicle_r")
    sh = P.p["clavicle_r"] + P.q["clavicle_r"] @ (RH["upperarm_r"] - RH["clavicle_r"])
    tip = V(-1.62, -0.42 - 0.10 * s, -0.78); hold = sh + V(0.27 + 0.05 * s, 0.06 + 0.03 * s, -0.27 + 0.015 * c); d = (hold - tip).normalized(); low = hold - d * 0.27
    for side, q, n0 in (("r", low, V(0, 1, 0)), ("l", hold, V(0, -1, 0))):
        n = n0 - d * n0.dot(d); f = (d.cross(n) if side == "l" else n.cross(d)).normalized(); f = f if f.dot(V(1, 0, 0)) > 0 else -f
        P.limb(f"upperarm_{side}", f"lowerarm_{side}", f"hand_{side}", grip_wrist(q, f, n), V(-0.5, -0.6 if side == "r" else 0.6, -1)); set_hand(P, side, f, n, 1.05, 1.1)
    PROPS["rod"] = (tip, hold + d * 0.22)
    return P, short


def pose_sit(t):
    """Sitting on a thwart with the hands on the knees, the head turning slowly to the bank and back."""
    a = TAU * frac(t / C["T"]); s = math.sin(a); k = HEAD_TOP / 1.62
    P = Pose(); pel = V(-0.10, 0, 0.50 * k); look = curve([(0, -4), (0.22, -4), (0.40, -34), (0.62, -30), (0.82, 8)], a / TAU)
    spine(P, (pel, rot(0, -8, 1.0 * s)), rot(look * 0.12, 9 + 1.2 * math.sin(2 * a), 1.2 * s), rot(look * 0.5, 6, 0), rot(look, 3 + 2 * s, 0))
    short = legs_stand(P, {"r": (0.33 * k, -0.11, 0), "l": (0.27 * k, 0.11, 0)})
    for side, sg in (("r", -1), ("l", 1)):
        P.put(f"clavicle_{side}"); knee = P.p[f"calf_{side}"]; f, n = V(0.80, -sg * 0.28, -0.42), V(-0.35, 0, -0.9)
        P.limb(f"upperarm_{side}", f"lowerarm_{side}", f"hand_{side}", knee + V(-0.13, -sg * 0.015, 0.095), V(-0.5, sg * 0.8, -0.5)); set_hand(P, side, f, n, 0.35, 0.3)
    return P, short


TUG = [(0, 0.0), (0.10, 0.10), (0.20, 1.0), (0.32, 0.55), (0.42, 0.95), (0.56, 0.12), (0.70, 0.0), (0.78, 0.7), (0.88, 0.2)]  # quick pulls, then letting line run out


def pose_kite(t):
    u = frac(t / C["T"]); a = TAU * u; tug = curve(TUG, u); sway = math.sin(a)
    P = Pose(); s = HEAD_TOP / 1.62
    pel = V(-0.01 - 0.055 * tug, 0.025 * sway, RH["pelvis"].z - 0.018 - 0.040 * tug)
    qc = rot(-10 + 14 * tug, -5 - 11 * tug, 2.5 * sway)
    spine(P, (pel, rot(-3 + 5 * tug, -2 - 4 * tug, 3 * sway)), qc, rot(-6 + 3 * sway, -11 - 2 * tug, 0), rot(-7 + 7 * sway, -19 - 3 * math.sin(a + 1), 3 + 3 * sway))
    short = legs_stand(P, {"r": (0.15 * s, -0.09, 0), "l": (-0.20 * s, 0.09, 5 + 13 * (1 - tug))})
    P.put("clavicle_r", qc @ rot(0, 0, 10 * (1 - tug))); P.put("clavicle_l")
    sh = P.p["clavicle_r"] + P.q["clavicle_r"] @ (RH["upperarm_r"] - RH["clavicle_r"])
    c1 = sh + V(lerp(0.36, 0.20, tug) * s, 0.05, lerp(0.30, -0.10, tug) * s)  # the pulling hand: up along the line, then down to the chest
    f, n = V(0.45, 0.35, 0.82), V(-0.3, 0.9, -0.2)
    P.limb("upperarm_r", "lowerarm_r", "hand_r", grip_wrist(c1, f, n), V(-0.1, -0.7, -0.9)); set_hand(P, "r", f, n, 1.05, 1.05)
    sl = P.p["clavicle_l"] + P.q["clavicle_l"] @ (RH["upperarm_l"] - RH["clavicle_l"])
    c2 = sl + V((0.27 + 0.02 * sway) * s, -0.12, (-0.25 + 0.03 * tug) * s)  # the other holds the reel (লাটাই) out from the belly
    f, n = V(0.45, -0.85, 0.15), V(-0.85, -0.45, 0.1)
    P.limb("upperarm_l", "lowerarm_l", "hand_l", grip_wrist(c2, f, n), V(-0.3, 0.7, -1)); set_hand(P, "l", f, n, 1.05, 1.0)
    PROPS["string"] = c1 + V(0.03, -0.01, 0.03); PROPS["reel"] = (c2, a * 3)
    return P, short


SHOT = [(0, 0.0), (0.16, 0.25), (0.34, 1.0), (0.52, 1.0), (0.72, 0.35), (0.88, 0.05)]  # leaning in for the picture, holding still, looking at it


def pose_screen(t, big):
    """Standing with a phone (or a tablet) in the left hand, the right one working it, breathing and shifting weight."""
    u = frac(t / C["T"]); a = TAU * u; k = curve(SHOT, u); sway = math.sin(a); br = math.sin(2 * a); P = Pose(); s = HEAD_TOP / 1.66; lean = (5 + 3 * k) if big else (4 + 6 * k)
    pel = V(-0.02 - 0.02 * k, 0.018 * sway, RH["pelvis"].z - 0.012 - 0.012 * k)
    qc = rot(-4 * k + 1.5 * sway, lean + 0.6 * br, 1.2 * sway); spine(P, (pel, rot(1.0 * sway, lean * 0.35, 1.6 * sway)), qc, rot(0, lean + 9, 0), rot(-3 + 3 * sway, lean + (27 if big else 9) - 3 * k, 1.5 * sway))
    short = legs_stand(P, {"r": (0.09 * s, -0.10, 0), "l": (-0.10 * s, 0.11, 0)}); P.put("clavicle_l"); P.put("clavicle_r")
    up = V(math.sin(D(50 if big else 26)), 0, math.cos(D(50 if big else 26))); face = V(-up.z, 0, -up.y)  # square to it, the way the screen looks
    c = P.p["spine_03"] + V((0.41 if big else 0.31 + 0.05 * k) * s, 0.045 if big else 0.04, (-0.06 if big else 0.17 + 0.05 * k) * s + 0.004 * br); PROPS["screen"] = (c, up, face)
    if not HANDS:
        HANDS["l"] = Hand("l").hold((0.17, 0.245, 0.0095), (-0.050, -0.030), 62, (-0.052, 0.012)) if big else Hand("l").hold((0.074, 0.156, 0.0095), (-0.012, -0.022), 40, (-0.022, 0.026)); HANDS["r"] = Hand("r").point() if big else None
    G = HANDS["l"]; Q = (Matrix((up.cross(face), up, face)).transposed() @ G.E.transposed()).to_quaternion()  # it lies in the left palm, which faces the reader
    P.limb("upperarm_l", "lowerarm_l", "hand_l", c + Q @ (RH["hand_l"] - G.c), V(-0.55, 0.85, -0.9)); turn_wrist(P, "l", Q); G.lay(P, Q)
    if not big:  # the other hand is lowered into the paddy, holding the leaves aside
        h = P.p["pelvis"] + V(0.24 + 0.03 * k, -0.30, -0.02 + 0.01 * br); f = V(0.75, -0.25, -0.45); P.limb("upperarm_r", "lowerarm_r", "hand_r", h, V(-0.8, -0.5, -0.4)); set_hand(P, "r", f, V(-0.2, 0.75, -0.6), 0.45, 0.3); return P, short
    tap = max(0.0, math.sin(5 * a)) ** 5 if big else math.exp(-((u - 0.43) / 0.018) ** 2); slide = math.sin(2 * a) * (0.05 if big else 0.012)
    f2 = (up * 0.45 + V(0.42, 0.42, 0) - face * 0.45).normalized(); tip = c + V(0, 1, 0) * (slide - (0.01 if big else 0.0)) + up * (0.02 * math.cos(3 * a) if big else -0.045) + face * (0.0055 + 0.022 * (1 - tap))
    G = HANDS["r"]; Q = (frame3(f2, -face) @ frame3(G.f, G.n).transposed()).to_quaternion(); touch = min((Vector(x) for x in G.finger), key=lambda x: (Q @ x).dot(face))  # the skin that meets the glass
    P.limb("upperarm_r", "lowerarm_r", "hand_r", tip - Q @ (touch - RH["hand_r"]), V(-0.15, -1.3, -0.55)); turn_wrist(P, "r", Q); G.lay(P, Q)
    return P, short


def pose_umbrella(t):
    u = frac(t / C["T"]); a = TAU * u; sway = math.sin(a); P = Pose(); pel = V(-0.01, 0.015 * sway, RH["pelvis"].z - 0.016)
    qc = rot(3 * sway, 7 + 0.8 * math.sin(2 * a), 1.5 * sway); spine(P, (pel, rot(1.5 * sway, 2, 1.5 * sway)), qc, rot(6 * sway, 8, 0), rot(14 * math.sin(a + 0.6), 7 + 4 * math.sin(a), 0))
    short = legs_stand(P, {"r": (0.07, -0.12, 0), "l": (-0.09, 0.12, 0)}); P.put("clavicle_l"); P.put("clavicle_r")
    c = P.p["spine_03"] + V(0.25, -0.09, 0.03 + 0.008 * math.sin(2 * a)); d = V(-0.16 + 0.03 * math.sin(2 * a + 1), 0.10 + 0.02 * sway, 1).normalized()
    n = V(-0.15, 1, 0); n = (n - d * n.dot(d)).normalized(); f = n.cross(d).normalized(); f = f if f.dot(V(1, 0, 0)) > 0 else -f
    P.limb("upperarm_r", "lowerarm_r", "hand_r", grip_wrist(c, f, n), V(-0.4, -0.6, -1)); set_hand(P, "r", f, n, 1.05, 1.1)
    c2 = P.p["spine_03"] + V(0.20, 0.03, -0.16); f, n = V(0.35, -0.9, 0.2), V(-0.9, -0.3, 0); P.limb("upperarm_l", "lowerarm_l", "hand_l", c2 - f.normalized() * 0.09, V(-0.4, 0.8, -1)); set_hand(P, "l", f, n, 0.30, 0.2)
    PROPS["brolly"] = (c, d); return P, short


POSE = {"caller": lambda t: pose_screen(t, False), "officer": lambda t: pose_screen(t, True), "umbrella": pose_umbrella, "kolshi": lambda t: pose_walk(t, "pot"), "carrier": lambda t: pose_walk(t, "pole"), "headload": lambda t: pose_walk(t, "head"), "cutter": pose_reap, "cutwoman": pose_reap,
        "boatman": pose_pole, "helmsman": pose_helm, "passenger": pose_sit, "child": pose_kite, "stook": lambda t: pose_walk(t, "none"), "laid": lambda t: pose_walk(t, "none"), "kite": lambda t: pose_walk(t, "none")}[WHO]

# ---------------------------------------------------------------- materials
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def principled(name, col=None, rough=0.6, attr=None, trans=0.0, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if col:
        b.inputs["Base Color"].default_value = (*lin(col), 1)
    if attr:
        a = m.node_tree.nodes.new("ShaderNodeVertexColor"); a.layer_name = attr; m.node_tree.links.new(a.outputs["Color"], b.inputs["Base Color"])
    if trans:
        b.inputs["Subsurface Weight"].default_value = trans; b.inputs["Subsurface Radius"].default_value = (0.02, 0.012, 0.004); b.inputs["Subsurface Scale"].default_value = 0.4
    return m


for o in meshes:
    for s in o.material_slots:
        m = s.material
        if not m or not m.use_nodes:
            continue
        b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not b:
            continue
        n = m.name.lower()
        if n.startswith("skin"):
            b.inputs["Roughness"].default_value = 0.56; b.inputs["Subsurface Weight"].default_value = 0.12
            b.inputs["Subsurface Radius"].default_value = (0.012, 0.004, 0.002); b.inputs["Subsurface Scale"].default_value = 0.5
        elif n.startswith("cloth"):
            for l in list(b.inputs["Roughness"].links):
                m.node_tree.links.remove(l)
            b.inputs["Roughness"].default_value = 0.88; b.inputs["Sheen Weight"].default_value = 0.25; b.inputs["Specular IOR Level"].default_value = 0.2
            m.use_backface_culling = False

# ---------------------------------------------------------------- the child's clothes
def woven(name, W, paint):
    """A cloth texture, one metre square, thread by thread: paint(x, y) gives the dyed colour at each point."""
    import numpy as np
    y, x = np.mgrid[0:W, 0:W] / W; rng = np.random.default_rng(3)
    slub = lambda ax: np.repeat(rng.random((W, 1) if ax else (1, W)), W, ax)  # no two threads are equally thick
    im = paint(np, x, y) * (0.93 + 0.07 * np.sin(x * TAU * W / 4) * np.sin(y * TAU * W / 4) + 0.10 * (slub(0) - 0.5) + 0.10 * (slub(1) - 0.5) + 0.05 * (rng.random((W, W)) - 0.5))[..., None]
    fade = sum(np.sin(TAU * (a * x + b * y) + c) for a, b, c in ((1, 2, 0.4), (3, -1, 2.0), (-2, 3, 4.0))) / 3
    im = im * (1 + 0.07 * fade)[..., None]  # washed many times, and dried in the sun
    px = np.ones((W, W, 4), dtype=np.float32); px[..., :3] = np.clip(im, 0, 1)
    i = bpy.data.images.new(name, W, W, float_buffer=True); i.colorspace_settings.name = "Linear Rec.709"; i.pixels.foreach_set(px.ravel()); i.update()
    m = principled(name, rough=0.92); b = m.node_tree.nodes["Principled BSDF"]; t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = i
    m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"]); b.inputs["Sheen Weight"].default_value = 0.3; b.inputs["Specular IOR Level"].default_value = 0.15
    return m


def sew(name, mat, keep, cuts, ease, smooth_n):
    """Cut a garment out of the wearer's own shape, so it sits as cloth does: take the skin it covers, trim it along
    clean lines (cuts: point, direction to throw away, which part), round off the body's detail and stand it off by ease."""
    o = body.copy(); o.data = body.data.copy(); o.name = name; sc.collection.objects.link(o); o.data.materials.clear(); o.data.materials.append(mat)
    gi = {g.index: g.name for g in o.vertex_groups}; ARM = ("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky")
    def arm(v, dl):
        w = v[dl]; return sum(k for g, k in w.items() if gi[g].startswith(ARM)) > 0.5
    def fn(bm):
        dl = bm.verts.layers.deform.verify(); on = {}
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(v.co, arm(v, dl))], context="VERTS")
        for co, no, where in cuts:
            vs = {v for v in bm.verts if where(v.co, arm(v, dl))}
            bmesh.ops.bisect_plane(bm, geom=[*vs, *(e for e in bm.edges if e.verts[0] in vs and e.verts[1] in vs), *(f for f in bm.faces if all(v in vs for v in f.verts))], plane_co=co, plane_no=no, clear_outer=True)
        bm.normal_update()
        inner = [v for v in bm.verts if not v.is_boundary]
        for _ in range(smooth_n):
            bmesh.ops.smooth_vert(bm, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.normal_update(); mv = [(v, v.normal * ease(v.co, arm(v, dl))) for v in bm.verts]
        for v, d in mv:
            v.co += d
        uv = bm.loops.layers.uv.verify()
        for f in bm.faces:
            c = f.calc_center_median(); al = arm(f.verts[0], dl)
            for lo in f.loops:
                p = lo.vert.co
                if al:
                    sd = "l" if c.x > 0 else "r"; ax = (RH[f"lowerarm_{sd}"] - RH[f"upperarm_{sd}"]).normalized(); q = p - RH[f"upperarm_{sd}"]; r = q - ax * q.dot(ax)
                    lo[uv].uv = (math.atan2(r.y, r.x) * 0.06, -q.dot(ax))
                else:
                    a = math.atan2(p.x, -p.y); ca = math.atan2(c.x, -c.y); a += TAU * round((ca - a) / TAU); lo[uv].uv = (a * 0.14, p.z)
    edit(o, fn); meshes.append(o)
    e = o.modifiers.new("hem", "SOLIDIFY"); e.thickness = 0.003; e.offset = 1; e.show_viewport = False
    return o


if WHO == "child":
    c3 = lambda np, h: np.array(lin(h)); sho = RH["upperarm_r"].z; hip = RH["pelvis"].z
    def stripes(np, x, y):  # a striped jersey, blue on cream with a thin red line
        k = (y / 0.0625) % 1; im = np.where((k < 0.52)[..., None], c3(np, "#2f719f"), c3(np, "#f3e7cd"))
        return np.where((abs(k - 0.76) < 0.07)[..., None], c3(np, "#b8392c"), im)
    reach = lambda p: (lambda s: (p - RH[f"upperarm_{s}"]).dot((RH[f"lowerarm_{s}"] - RH[f"upperarm_{s}"]).normalized()) / (RH[f"lowerarm_{s}"] - RH[f"upperarm_{s}"]).length)("l" if p.x > 0 else "r")
    slv = [(RH[f"upperarm_{s}"].lerp(RH[f"lowerarm_{s}"], 0.70), (RH[f"lowerarm_{s}"] - RH[f"upperarm_{s}"]).normalized(), (lambda sg: lambda p, a: a and p.x * sg > 0)(1 if s == "l" else -1)) for s in "lr"]
    nk = RH["neck_01"]; hem_t = hip - 0.055
    top = sew("cloth_tee", woven("tee", 1024, stripes), lambda p, a: (reach(p) < 0.95) if a else hem_t - 0.04 < p.z < nk.z + 0.05,
              [(Vector((0, nk.y, nk.z + 0.002)), Vector((0, -0.42, 0.9)).normalized(), lambda p, a: not a), (Vector((0, 0, hem_t)), Vector((0, 0, -1)), lambda p, a: not a), *slv],
              lambda p, a: lerp(0.007, 0.022, clamp(reach(p) / 0.7)) if a else lerp(0.030, 0.007, clamp((p.z - hem_t) / (sho - hem_t)) ** 0.8), 9)
    lower = sew("cloth_shorts", woven("shorts", 512, lambda np, x, y: np.where(((x / 0.03 % 1 < 0.12) | (y / 0.03 % 1 < 0.12))[..., None], c3(np, "#a5603f"), c3(np, "#74402b"))),
                lambda p, a: not a and KNEE - 0.02 < p.z < hip + 0.10, [(Vector((0, 0, KNEE + 0.045)), Vector((0, 0, -1)), lambda p, a: True), (Vector((0, 0, hip + 0.06)), Vector((0, 0, 1)), lambda p, a: True)],
                lambda p, a: lerp(0.026, 0.006, clamp((p.z - KNEE) / (hip - KNEE))), 6)

# ---------------------------------------------------------------- the paddy they carry
STRAW = ["#8f6a2a", "#b98f43", "#d8b264", "#ecd08c", "#a7853a"]
GREENISH = ["#8f8f3e", "#a99a45", "#c7a850", "#7f8a3c"]
GRAIN = ["#a86f18", "#cc8f25", "#e2ab3e", "#f2c964", "#b87d1d"]
_unit = None


def grain_mesh():
    global _unit
    if _unit is None:
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0); _unit = ([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces]); bm.free()
    return _unit


class Paddy:
    """Collects straws and ripe panicles into one coloured mesh."""

    def __init__(s, seed):
        s.v, s.f, s.c = [], [], []; s.r = random.Random(seed)

    def tube(s, pts, r0, r1, col):
        base = len(s.v); n = len(pts)
        for i, p in enumerate(pts):
            d = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized(); a = d.orthogonal().normalized(); b = d.cross(a); r = lerp(r0, r1, i / (n - 1))
            for j in range(4):
                s.v.append(p + (a * math.cos(j * TAU / 4) + b * math.sin(j * TAU / 4)) * r)
            if i:
                for j in range(4):
                    s.f.append((base + (i - 1) * 4 + j, base + (i - 1) * 4 + (j + 1) % 4, base + i * 4 + (j + 1) % 4, base + i * 4 + j)); s.c.append(col)

    def grain(s, p, d, l, w, col):
        vs, fs = grain_mesh(); q = Vector((0, 0, 1)).rotation_difference(d); base = len(s.v)
        s.v += [p + q @ Vector((v.x * w, v.y * w, v.z * l)) for v in vs]; s.f += [tuple(base + i for i in f) for f in fs]; s.c += [col] * len(fs)

    def ear(s, p, d, size=1.0):
        """A ripe panicle: it leaves along d and hangs over under its own weight, a few branches of close-set grains."""
        r = s.r; L = 0.19 * size * r.uniform(0.85, 1.15)
        for b in range(5):
            q = p.copy(); v = (d.normalized() + Vector((r.uniform(-.35, .35), r.uniform(-.35, .35), r.uniform(-.2, .3)))).normalized(); n = 15 - b
            for i in range(n):
                v = (v + Vector((0, 0, -0.20 - 0.012 * i))).normalized(); q = q + v * (L / n)
                side = v.orthogonal().normalized(); side.rotate(Quaternion(v, r.uniform(0, TAU)))
                s.grain(q + side * 0.0055 * size, (v * 1.2 + side * 0.55).normalized(), 0.0092 * size, 0.0044 * size, r.choice(GRAIN))

    def done(s, name, parent=None):
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); me.update()
        at = me.color_attributes.new("col", "FLOAT_COLOR", "CORNER"); data = []
        for p, c in zip(me.polygons, s.c):
            data += [*lin(c), 1.0] * p.loop_total
        at.data.foreach_set("color", data)
        for p in me.polygons:
            p.use_smooth = True
        o = bpy.data.objects.new(name, me); me.materials.append(principled(name, rough=0.62, attr="col", trans=0.10)); sc.collection.objects.link(o); o.parent = parent
        return o


def band(name, r, z, w, col, parent, squash=1.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=w, location=(0, 0, z), major_segments=36, minor_segments=8)
    o = bpy.context.object; o.name = name; o.scale.y = squash; o.data.materials.append(principled(name, col, 0.8)); o.parent = parent
    return o


def hanging_sheaf(seed):
    """Hangs from the origin: stalks up, tied at the waist, ears spilling out below."""
    p = Paddy(seed); r = p.r; hold = bpy.data.objects.new("sheaf", None); sc.collection.objects.link(hold)
    for i in range(420):
        a = r.uniform(0, TAU); k = math.sqrt(r.random()); c, s = math.cos(a), math.sin(a)
        R = lambda z: (0.062 + 0.085 * smooth((z + 0.16) / 0.26) if z > -0.16 else 0.062 + 0.105 * smooth((-0.16 - z) / 0.34)) * k
        z0, z1 = r.uniform(0.05, 0.13), r.uniform(-0.56, -0.44)
        p.tube([Vector((c * R(z), s * R(z), z)) for z in (z0, -0.02, -0.1, -0.16, -0.24, -0.36, z1)], 0.0032, 0.0026, r.choice(STRAW))
        if i % 2 == 0:
            p.ear(Vector((c * R(z1), s * R(z1), z1 + r.uniform(0, 0.17))), Vector((c * (0.25 + 0.8 * k), s * (0.25 + 0.8 * k), -0.25)), 1.12)
    p.done("paddy", hold); band("tie", 0.060, -0.16, 0.010, "#8a6a30", hold)
    return hold


def stook(seed):
    """A sheaf stood on its cut ends to dry: tied above the middle, a loose crown of ears spilling over all round, no two alike."""
    p = Paddy(seed); r = p.r; hold = bpy.data.objects.new("stook", None); sc.collection.objects.link(hold); tilt = Vector((r.uniform(-.05, .05), r.uniform(-.05, .05), 0)); lobes = [r.uniform(0, TAU) for _ in range(3)]
    for i in range(480):
        a = r.uniform(0, TAU); k = math.sqrt(r.random()); c, s = math.cos(a), math.sin(a); full = 1 + 0.22 * math.sin(2 * a + lobes[0]) + 0.14 * math.sin(3 * a + lobes[1]); z1 = r.uniform(0.60, 1.00) - 0.12 * k
        R = lambda z: (0.07 + 0.13 * smooth((0.46 - z) / 0.46) if z < 0.46 else 0.07 + 0.125 * full * smooth((z - 0.46) / 0.46)) * k
        P_ = [Vector((c * R(z), s * R(z), z)) + tilt * max(0, z - 0.46) * 3 for z in (0.0, 0.12, 0.26, 0.38, 0.46, 0.56, 0.68, max(0.72, z1))]
        p.tube(P_, 0.0036, 0.0024, r.choice(STRAW))
        if i % 5 == 0 or i % 11 == 1:
            p.ear(P_[-1], Vector((c * (0.25 + k * full), s * (0.25 + k * full), 0.75)), r.uniform(1.2, 1.7))
        elif i % 5 < 3:  # a dry leaf bent over among them
            q = P_[-2]; o = Vector((c, s, 0)); L = r.uniform(0.16, 0.34); p.tube([q, q + o * L * 0.35 + Vector((0, 0, L * 0.5)), q + o * L * 0.8 + Vector((0, 0, L * 0.35)), q + o * L * 1.05 + Vector((0, 0, -L * 0.25))], 0.0050, 0.0010, r.choice(STRAW + ["#a2a24a"]))
    p.done("paddy", hold); band("tie", 0.069, 0.46, 0.010, "#8a6a30", hold)
    return hold


def head_bundle(seed):
    p = Paddy(seed); r = p.r; hold = bpy.data.objects.new("bundle", None); sc.collection.objects.link(hold)
    for i in range(520):
        a = r.uniform(0, TAU); k = math.sqrt(r.random()); yy, zz = math.cos(a) * 0.135 * k, math.sin(a) * 0.105 * k; e = r.choice((-1, 1)); L = r.uniform(0.40, 0.54)
        pts = []
        for x in (-0.44 * e, -0.22 * e, 0, 0.22 * e, L * e):
            sp = 1 - 0.16 * math.exp(-((abs(x) - 0.2) / 0.05) ** 2) + 0.35 * max(0, abs(x) - 0.3)
            pts.append(Vector((zz * 0 + yy * sp, x, zz * sp - 0.30 * x * x)))
        p.tube(pts, 0.0033, 0.0027, r.choice(STRAW))
        if i % 3 == 0:
            p.ear(pts[-1] - Vector((0, e * r.uniform(0, 0.10), 0)), Vector((yy * 3, e, 0.05 + zz * 3)), 1.1)
    p.done("paddy", hold)
    for x in (-0.2, 0.2):
        b = band("tie", 0.112, 0, 0.009, "#8a6a30", hold); b.rotation_euler = (math.pi / 2, 0, 0); b.location = (0, x, -0.012); b.scale = (1.0, 0.82, 1)
    return hold


def fistful(seed, n=46):
    """Cut stalks held in the hand at the origin, pointing up +Z."""
    p = Paddy(seed); r = p.r; hold = bpy.data.objects.new("fist", None); sc.collection.objects.link(hold)
    for i in range(n):
        a = r.uniform(0, TAU); k = math.sqrt(r.random()); c, s = math.cos(a), math.sin(a); up = r.uniform(0.40, 0.54)
        R = lambda z: (0.017 + 0.20 * max(0, z) ** 1.5 + 0.05 * max(0, -z)) * k
        pts = [Vector((c * R(z), s * R(z), z)) for z in (-0.17, -0.05, 0.05, 0.2, 0.33, up)]
        p.tube(pts, 0.0034, 0.0022, r.choice(GREENISH if i % 3 else STRAW))
        p.ear(pts[-1], Vector((c, s, 0.5)), 1.1)
        if i % 2:
            z = r.uniform(0.1, 0.25); b = Vector((c * R(z), s * R(z), z)); d = Vector((c, s, 1.2)).normalized()
            p.tube([b, b + d * 0.1, b + d * 0.18 + Vector((c, s, 0)) * 0.05, b + d * 0.2 + Vector((c, s, -0.4)) * 0.12], 0.004, 0.0008, r.choice(["#7f9440", "#a2a24a", "#5f7a33"]))
    p.done("paddy", hold)
    return hold


def rod(name, col, r, n=2):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True
    sp = cu.splines.new("POLY"); sp.points.add(n - 1); sp.use_smooth = True
    o = bpy.data.objects.new(name, cu); cu.materials.append(principled(name, col, 0.45)); sc.collection.objects.link(o)
    return o


def set_rod(o, pts):
    for q, p in zip(o.data.splines[0].points, pts):
        q.co = (*p, 1)


def sickle():
    """Handle along +Z from the fist, blade curving out toward +X."""
    hold = bpy.data.objects.new("sickle", None); sc.collection.objects.link(hold)
    h = rod("handle", "#6d4422", 0.014); set_rod(h, [Vector((0, 0, -0.07)), Vector((0, 0, 0.075))]); h.parent = hold
    bm = bmesh.new(); prev = None
    for i in range(25):
        a = i / 24; th = lerp(-0.5, 2.55, a); R = 0.115; c = Vector((0.098 - math.cos(th) * R * 1.0 + 0.02 * a, 0, 0.13 + math.sin(th) * R)); n = Vector((-math.cos(th), 0, math.sin(th)))
        w = 0.040 * math.sin(math.pi * min(1, 0.22 + a * 0.78)) ** 0.7 + 0.0006
        q = [bm.verts.new(c + n * w * 0.35 + Vector((0, 0.0014, 0))), bm.verts.new(c - n * w * 0.65), bm.verts.new(c + n * w * 0.35 - Vector((0, 0.0014, 0)))]
        if prev:
            for j in range(3):
                bm.faces.new((prev[j], prev[(j + 1) % 3], q[(j + 1) % 3], q[j]))
        prev = q
    me = bpy.data.meshes.new("blade"); bm.normal_update(); bm.to_mesh(me); bm.free(); b = bpy.data.objects.new("blade", me)
    me.materials.append(principled("steel", "#b4bfc4", 0.30, metal=0.7)); sc.collection.objects.link(b); b.parent = hold
    return hold


def mathal():
    """The farmer's wide hat of split bamboo and palm leaf."""
    bm = bmesh.new(); N, prof = 48, [(0.0, 0.150), (0.03, 0.142), (0.075, 0.098), (0.125, 0.060), (0.19, 0.028), (0.262, 0.0), (0.268, -0.008), (0.258, -0.006), (0.12, 0.045), (0.07, 0.085)]
    rings = [[bm.verts.new((math.cos(j * TAU / N) * max(r, 1e-4), math.sin(j * TAU / N) * max(r, 1e-4), z + (0.0012 if j % 2 else 0) * (r > 0.03))) for j in range(N)] for r, z in prof]
    cols = []
    for i in range(len(rings) - 1):
        for j in range(N):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % N], rings[i + 1][(j + 1) % N], rings[i + 1][j])); cols.append(["#c99a4e", "#b58440", "#d9b064", "#a87838"][(j + i * 2) % 4] if i != 4 else "#8a5f2c")
    me = bpy.data.meshes.new("mathal"); bm.normal_update(); bm.to_mesh(me); bm.free()
    at = me.color_attributes.new("col", "FLOAT_COLOR", "CORNER"); at.data.foreach_set("color", [x for p, c in zip(me.polygons, cols) for x in [*lin(c), 1.0] * p.loop_total])
    me.materials.append(principled("mathal", rough=0.75, attr="col")); o = bpy.data.objects.new("mathal", me); sc.collection.objects.link(o)
    return o


OBJ = {}
if WHO == "carrier":
    OBJ["pole"] = rod("bank", "#b98a48", 0.0165, 25); OBJ["a"], OBJ["b"] = hanging_sheaf(3), hanging_sheaf(8)
    pad = band("pad", 0.05, 0, 0.022, "#b0302b", None); OBJ["pad"] = pad
if WHO == "stook":
    for i in range(3):
        OBJ[f"s{i}"] = stook(20 + i)
    for o in meshes:
        o.hide_render = True
if WHO == "laid":
    for i in range(3):
        o = OBJ[f"s{i}"] = fistful(40 + i, 44); tl = D(84 - 2 * i); H = 1.0
        o.rotation_mode = "QUATERNION"; o.location = LAID(H) + V(0, 0, 0.055 - 0.17 * H)
        o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(V(math.sin(tl), (-0.25 + 0.12 * (i - 1)) * math.sin(tl), math.cos(tl)))
    for o in meshes:
        o.hide_render = True
if WHO == "headload":
    OBJ["load"] = head_bundle(5); OBJ["pad"] = band("pad", 0.062, 0, 0.024, "#e8b84a", None)
def screen(big):
    """A phone or a tablet: dark body, a lit picture of the field on it."""
    w, h, d = (0.17, 0.245, 0.0085) if big else (0.074, 0.156, 0.0085); e = bpy.data.objects.new("screen", None); sc.collection.objects.link(e)
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (w, h, d); o.parent = e; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); q = o.modifiers.new("b", "BEVEL"); q.width = 0.004; q.segments = 3; o.data.materials.append(principled("phone", "#14171a", 0.25))
    v, f, c = [], [], []; W, H = 14, 24; R = random.Random(4)
    for j in range(H):
        for i in range(W):
            b = len(v); x0, y0 = (i / W - .5) * w * .93, (j / H - .5) * h * .94; v += [(x0, y0, d / 2 + 5e-4), (x0 + w * .93 / W, y0, d / 2 + 5e-4), (x0 + w * .93 / W, y0 + h * .94 / H, d / 2 + 5e-4), (x0, y0 + h * .94 / H, d / 2 + 5e-4)]; f.append((b, b + 1, b + 2, b + 3)); top_ = j / H
            k = R.uniform(.8, 1.2); c.append([x * k for x in (lin("#eef4ee") if j < 4 or j > 21 else lin("#e0a63a") if big and (i - 8) ** 2 + (j - 12) ** 2 < 9 else lin("#5f9a35" if (i + j // 2) % 3 else "#87b84a"))])
    me = bpy.data.meshes.new("lit"); me.from_pydata(v, [], f); at = me.color_attributes.new("col", "FLOAT_COLOR", "CORNER"); at.data.foreach_set("color", [q for k in c for q in [*k, 1.0] * 4]); m = principled("screen lit", rough=0.15, attr="col"); b = m.node_tree.nodes["Principled BSDF"]; m.node_tree.links.new(b.inputs["Base Color"].links[0].from_socket, b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 1.1
    me.materials.append(m); o = bpy.data.objects.new("lit", me); sc.collection.objects.link(o); o.parent = e; return e


def lathe(name, prof, m, N=48, parent=None):
    v = [(math.cos(j * TAU / N) * r, math.sin(j * TAU / N) * r, z) for r, z in prof for j in range(N)]; f = [((i - 1) * N + j, (i - 1) * N + (j + 1) % N, i * N + (j + 1) % N, i * N + j) for i in range(1, len(prof)) for j in range(N)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.parent = parent; return o


def brolly():
    """A black cotton umbrella: eight ribs, the cloth drawn tight between them and scalloped at the edge."""
    e = bpy.data.objects.new("brolly", None); sc.collection.objects.link(e); v, f = [], []; N, M, R0 = 96, 14, 0.56
    for i in range(M + 1):
        t = i / M
        for j in range(N):
            a = j * TAU / N; k = abs(math.sin(a * 4)); r = R0 * t * (1 - 0.085 * k * t); v.append((math.cos(a) * r, math.sin(a) * r, 0.93 - 0.27 * t ** 1.9 - 0.022 * k * t * (1 - t) * 2 + 0.006 * k * t))
    f = [((i - 1) * N + j, i * N + j, i * N + (j + 1) % N, (i - 1) * N + (j + 1) % N) for i in range(1, M + 1) for j in range(N)]; me = bpy.data.meshes.new("canopy"); me.from_pydata(v, [], f)
    for p in me.polygons:
        p.use_smooth = True
    m = principled("canopy", "#1b1d22", 0.5); m.node_tree.nodes["Principled BSDF"].inputs["Sheen Weight"].default_value = 0.4; me.materials.append(m); o = bpy.data.objects.new("canopy", me); sc.collection.objects.link(o); o.parent = e; q = o.modifiers.new("t", "SOLIDIFY"); q.thickness = 0.0015
    st = principled("steel", "#b9bcc0", 0.3, metal=1.0); lathe("shaft", [(0.001, -0.16), (0.005, -0.16), (0.005, 0.965), (0.003, 1.0), (0.0005, 1.0)], st, 12, e); lathe("grip", [(0.001, -0.19), (0.013, -0.185), (0.014, -0.10), (0.012, 0.06), (0.005, 0.07)], principled("grip", "#3a2415", 0.4), 16, e)
    for j in range(8):
        a = j * TAU / 8 ; d = V(math.cos(a), math.sin(a), 0)
        for p, q in ((Vector((0, 0, 0.55)), Vector((-0, 0, 0)) + Vector((math.cos(a) * 0.30, math.sin(a) * 0.30, 0.835))),):
            o = rod("stay", "#8d9094", 0.0017, 2); set_rod(o, [p, q]); o.parent = e
    return e


if WHO in ("caller", "officer"):
    OBJ["screen"] = screen(WHO == "officer")
if WHO == "umbrella":
    OBJ["brolly"] = brolly()
if WHO == "kolshi":
    m = principled("brass", "#b98a3a", 0.34, metal=1.0)
    OBJ["pot"] = lathe("kolshi pot", [(0.001, -0.150), (0.055, -0.148), (0.105, -0.120), (0.146, -0.060), (0.156, -0.005), (0.142, 0.050), (0.105, 0.090), (0.062, 0.112), (0.050, 0.128), (0.049, 0.150), (0.064, 0.170), (0.080, 0.178), (0.078, 0.183), (0.058, 0.172), (0.044, 0.150), (0.044, 0.120)], m)
if WHO in ("cutter", "cutwoman"):
    OBJ["one"], OBJ["two"], OBJ["sickle"] = fistful(9, 24), fistful(4), sickle()
if WHO in ("cutter", "caller"):
    OBJ["hat"] = mathal()
if WHO in ("boatman", "helmsman"):
    OBJ["rod"] = rod("logi", "#9a7440", 0.0155 if WHO == "boatman" else 0.024)


def reel():
    """The লাটাই: a drum of split bamboo wound with line, on a long handle (along +Z from the fist)."""
    hold = bpy.data.objects.new("latai", None); sc.collection.objects.link(hold)
    def cyl(r, d, z, col, rough=0.6):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=r, depth=d, location=(0, 0, z)); o = bpy.context.object; o.data.materials.append(principled("reel", col, rough)); o.parent = hold
    cyl(0.009, 0.36, 0.09, "#8a5a2c"); cyl(0.040, 0.105, 0.135, "#f4ead2", 0.8)
    for z in (0.078, 0.192):
        cyl(0.056, 0.010, z, "#b5382c")
    for i in range(8):
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.0035, depth=0.12, location=(math.cos(i * TAU / 8) * 0.048, math.sin(i * TAU / 8) * 0.048, 0.135)); o = bpy.context.object
        o.data.materials.append(principled("slat", "#d2a259")); o.parent = hold
    return hold


def paper():
    """The kite's own paper: coloured sheets pasted edge to edge, with fibres, creases and paste lines."""
    import numpy as np
    W = 1024; rng = np.random.default_rng(7); y, x = np.mgrid[0:W, 0:W] / (W - 1) * 2 - 1  # x, y run along the two edges; the spine is the diagonal
    X, Y = (x - y) / 2, (x + y) / 2; m = np.maximum(abs(x), abs(y)); c = lambda h: np.array(lin(h))
    im = np.where((Y > 0)[..., None], c("#d3202f"), c("#08694c"))
    im = np.where((abs(X) > abs(Y) * 1.0)[..., None], np.where((X > 0)[..., None], c("#f0a51e"), c("#f0a51e")), im)
    im = np.where((m > 0.86)[..., None], c("#fff3d6"), im); im = np.where((m > 0.935)[..., None], c("#c01c2b"), im)
    d = np.abs(X) + np.abs(Y * 1.0); R = np.hypot(X, Y)
    im = np.where((R < 0.36)[..., None], c("#fff6df"), im); im = np.where((R < 0.285)[..., None], c("#d3202f"), im)
    k = np.zeros((W, W)); n = rng.random((W, W))
    for sh in (1, 2, 4, 8):
        k += (np.roll(n, sh, 0) + np.roll(n, sh, 1) + np.roll(n, (sh, sh), (0, 1)) + np.roll(n, (-sh, sh), (0, 1))) / 16
    tone = 0.80 + 0.40 * k
    for _ in range(26):  # creases
        a = rng.uniform(0, np.pi); o = rng.uniform(-1, 1); q = x * np.cos(a) + y * np.sin(a) - o - 0.02 * np.sin(9 * (x - y)); f_ = 0.5 + 0.5 * np.sin(rng.uniform(2, 5) * (x + y) + rng.uniform(0, 6)); tone += f_ * (0.30 * np.exp(-(q / 0.005) ** 2) - 0.24 * np.exp(-((q - 0.013) / 0.009) ** 2) + 0.07 * np.tanh(q / 0.03))
    for q in (np.abs(X) - np.abs(Y), m - 0.86, m - 0.935, R - 0.36, R - 0.285):  # where one sheet is pasted over the next
        tone -= 0.30 * np.exp(-(q / 0.007) ** 2)
    for q in (X, Y - 0.18 * (1 - X * X)):  # the bamboo's shadow, seen through the paper
        tone -= 0.34 * np.exp(-((q - 0.012) / 0.016) ** 2)
    tone *= 0.90 + 0.16 * np.sin(2.1 * X + 1) * np.cos(2.6 * Y) + 0.10 * np.exp(-((X - 0.35) ** 2 + (Y - 0.15) ** 2) / 0.10)  # the low sun, brighter through the thin middle of a sheet
    px = np.ones((W, W, 4), dtype=np.float32); px[..., :3] = np.clip(im * tone[..., None], 0, 1)
    # stored as scene-linear values, so say so
    i = bpy.data.images.new("paper", W, W, float_buffer=True); i.colorspace_settings.name = "Linear Rec.709"; i.pixels.foreach_set(px.ravel()); i.update()
    m_ = principled("paper", rough=0.75); nt = m_.node_tree; b = nt.nodes["Principled BSDF"]; tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = i
    nt.links.new(tx.outputs["Color"], b.inputs["Base Color"]); nt.links.new(tx.outputs["Color"], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 0.36  # the sun is behind it
    return m_


KN = 28
def make_kite():
    me = bpy.data.meshes.new("kite"); n = KN + 1; idx = lambda i, j: i * n + j
    me.from_pydata([(0, 0, 0)] * (n * n), [], [(idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)) for i in range(KN) for j in range(KN)])
    uv = me.uv_layers.new(name="uv")
    for p in me.polygons:
        p.use_smooth = True
        for l in p.loop_indices:
            v = me.loops[l].vertex_index; uv.data[l].uv = (v // n / KN, v % n / KN)
    me.materials.append(paper()); o = bpy.data.objects.new("kite", me); sc.collection.objects.link(o)
    tail = bpy.data.objects.new("tail", bpy.data.meshes.new("tail")); sc.collection.objects.link(tail)
    for c in ("#d3202f", "#f0a51e", "#fff3d6", "#08694c"):
        mt = principled("bow", c, 0.75); mt.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (*lin(c), 1); mt.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.14; tail.data.materials.append(mt)
    return {"kite": o, "tail": tail, "spine": rod("spine", "#c79a55", 0.0085, 13), "bow": rod("bow", "#c79a55", 0.0075, 21), "b1": rod("b1", "#f3ead8", 0.003), "b2": rod("b2", "#f3ead8", 0.003), "tl": rod("tl", "#f3ead8", 0.004, 40)}


def fly(u):
    """A diamond kite on a bowed cross spar, facing down its line to the child; it rocks, noses about and shivers, and
    its tail of paper bows streams downwind. Everything repeats after one turn of u."""
    a = TAU * u; sn = math.sin
    N = V(-0.50 + 0.16 * sn(a + 0.6), -0.80, -0.30 + 0.10 * sn(2 * a)).normalized()
    Q = Quaternion(N, D(13 * sn(a) + 6 * sn(2 * a + 1.1) + 2 * sn(5 * a)))
    U = V(-0.10, -0.25, 1.0); U = Q @ (U - N * U.dot(N)).normalized(); X = U.cross(N).normalized()
    at = V(0.03 * sn(2 * a), 0, 0.03 * sn(3 * a + 1)); h = 0.56
    def pt(x, y):  # x across, y up the spine, both -1..1 on the diagonals
        sag = -0.17 * x * x + 0.020 * sn(6 * a + 5 * y + 3 * abs(x)) * abs(x) - 0.035 * abs(x) * (1 - abs(x) - min(1, abs(y))) * 4 * (0.8 + 0.2 * sn(4 * a))
        r = math.hypot(x, y); sag += 0.011 * sn(9 * math.atan2(y, abs(x) + 1e-6)) * r * r * (1 - 0.35 * abs(x))  # pulled tight between the ends of the spars, the paper folds
        return at + X * (x * h * (1 - 0.05)) + U * (y * h) + N * sag
    n = KN + 1; co = []
    for i in range(n):
        for j in range(n):
            p, q = i / KN * 2 - 1, j / KN * 2 - 1; co.append(pt((p - q) / 2, (p + q) / 2))
    me = OBJ["kite"].data; me.vertices.foreach_set("co", [c for v in co for c in v]); me.update()
    lift = N * 0.012
    set_rod(OBJ["spine"], [pt(0, lerp(-1.03, 1.03, i / 12)) + lift for i in range(13)]); set_rod(OBJ["bow"], [pt(lerp(-1, 1, i / 20), 0.18 * (1 - (i / 10 - 1) ** 2)) + lift for i in range(21)])
    tow = at + N * 0.34 + U * 0.10
    set_rod(OBJ["b1"], [pt(0, 0.45) + lift, tow]); set_rod(OBJ["b2"], [pt(0, -0.42) + lift, tow])
    base = pt(0, -1.0); line = []
    for i in range(40):
        s = i / 39; L = 1.55 * s
        line.append(base + V(L * (0.45 + 0.35 * s), 0.05 * s, -L * (0.72 - 0.34 * s)) + V(0.5, 0, 0.7) * (0.15 * s ** 0.8 * sn(TAU * 1.5 * s - 3 * a)) + V(0, 1, 0) * (0.10 * s * sn(TAU * 1.2 * s - 2 * a + 1)))
    set_rod(OBJ["tl"], line); vs, fs, ms = [], [], []
    for k in range(1, 11):
        i = round(k * 3.8); i = min(38, i); c = line[i]; d = (line[i + 1] - line[i - 1]).normalized(); w = d.cross(V(0, -1, 0)).normalized(); sz = lerp(0.105, 0.062, k / 10); fl = 0.35 * sn(5 * a + k * 1.3)
        w = Quaternion(d, fl) @ w; e = w.cross(d)
        for sg in (1, -1):  # a strip of paper pinched in the middle: each side opens in pleats
            b0 = len(vs); vs.append(c)
            for q in range(7):
                g = (q / 6 * 2 - 1); vs.append(c + w * sg * sz * (1 - 0.10 * g * g) + d * sz * 0.62 * g + e * sz * (0.17 * (-1) ** q + 0.25 * sg * sn(4 * a + k)))
            fs += [(b0, b0 + 1 + q, b0 + 2 + q) for q in range(6)]; ms += [k % 4] * 6
    t = OBJ["tail"].data; t.clear_geometry(); t.from_pydata(vs, [], fs); t.polygons.foreach_set("material_index", ms); t.update()
    return tow


if WHO == "child":
    OBJ["reel"] = reel(); OBJ["line"] = rod("line", "#efe4cc", 0.0026, 9)
if WHO == "kite":
    OBJ.update(make_kite())
    for o in meshes:
        o.hide_render = True


def place(o, p, q):
    o.rotation_mode = "QUATERNION"; o.location = p; o.rotation_quaternion = q


def bone_at(n):
    pb = rig.pose.bones[n]; return rig.matrix_world @ pb.matrix


def props():
    """Put everything held or carried where this frame's body has it. PROPS was filled by the pose of this instant."""
    if WHO == "carrier":
        pole = PROPS["pole"]; set_rod(OBJ["pole"], [pole(lerp(-0.93, 0.93, i / 24)) for i in range(25)])
        a, b, side = PROPS["swing"]
        place(OBJ["a"], pole(-0.80) + V(0, 0, -0.02), rot(20, -a, side)); place(OBJ["b"], pole(0.80) + V(0, 0, -0.02), rot(-35, -b, -side))
        place(OBJ["pad"], pole(0.0) + V(0, 0, -0.026), rot(0, 8, 14)); OBJ["pad"].scale = (0.8, 1.25, 0.75)
    if WHO == "headload":
        p, pit, roll = PROPS["load"]; place(OBJ["load"], p, rot(4, pit, roll)); place(OBJ["pad"], p + V(0, 0, -0.112), rot(0, 0, 0))
    if WHO in ("cutter", "cutwoman"):
        c, stem, held = PROPS["fist"]
        for k in ("one", "two"):
            place(OBJ[k], c, Vector((0, 0, 1)).rotation_difference(stem))
            for o in OBJ[k].children:
                o.hide_render = held != k
        M = bone_at("hand_r"); Q = M.to_quaternion() @ RQ["hand_r"].inverted(); rf, rn = hand_axes("r")
        f, n = (Q @ rf).normalized(), (Q @ rn).normalized(); th = f.cross(n)
        place(OBJ["sickle"], M.to_translation() + f * 0.088 + n * 0.028, (Matrix((f, th.cross(f), th)).transposed()).to_quaternion())
    if WHO in ("cutter", "caller"):
        M = bone_at("head"); Q = M.to_quaternion() @ RQ["head"].inverted()
        place(OBJ["hat"], M.to_translation() + Q @ (Vector((0, RH["head"].y - 0.012, HEAD_TOP - 0.092)) - RH["head"]), Q @ rot(0, -26 if WHO == "caller" else -9, 0))
    if WHO in ("caller", "officer"):
        c, up_, face = PROPS["screen"]; place(OBJ["screen"], c, Matrix((up_.cross(face), up_, face)).transposed().to_quaternion())
    if WHO == "umbrella":
        c, d = PROPS["brolly"]; place(OBJ["brolly"], c, Vector((0, 0, 1)).rotation_difference(d))
    if WHO == "kolshi":
        c, q = PROPS["pot"]; place(OBJ["pot"], c, q @ rot(0, 6, -9))
    if WHO in ("boatman", "helmsman"):
        set_rod(OBJ["rod"], PROPS["rod"])
    if WHO == "child":
        c, turn_ = PROPS["reel"]; M = bone_at("hand_l"); Q = M.to_quaternion() @ RQ["hand_l"].inverted(); rf, rn = hand_axes("l")
        f, n = (Q @ rf).normalized(), (Q @ rn).normalized(); th = n.cross(f)
        place(OBJ["reel"], M.to_translation() + f * 0.075 + n * 0.024, (Matrix((f, th.cross(f), th)).transposed()).to_quaternion() @ Quaternion((0, 0, 1), turn_))
        a, b = M.to_translation() + f * 0.075 + n * 0.024, PROPS["string"]; a = a + (OBJ["reel"].rotation_quaternion @ Vector((0, 0, 0.135))) + V(0, -0.04, 0)
        set_rod(OBJ["line"], [a.lerp(b, k / 8) + V(0, 0, -0.05 * 4 * (k / 8) * (1 - k / 8)) for k in range(9)])  # the slack between drum and pulling hand
    if WHO == "kite":
        PROPS["string"] = fly(PROPS["frame"] / N)
    if WHO in ("stook", "laid"):
        for i in range(3):
            for o in OBJ[f"s{i}"].children:
                o.hide_render = i != PROPS["frame"]


# ---------------------------------------------------------------- time, cloth
N, T = C["n"], C["T"]
sc.render.fps = 60; sc.render.fps_base = 60 / (N / T)
LEAD = 14  # frames to ease from the rest pose into the work, so the cloth is never torn into it
PRE = 0 if "--draft" in args or WHO in THINGS or WHO == "officer" else N // 2 if T > 3 else 2 * N  # and the cloth settles for this long before the frames that are kept
START = 1 + LEAD + PRE; END = START + N - 1
worst = 0.0
for f in range(1 + LEAD, END + 1):
    P, short = POSE((f - START) * T / N); worst = max(worst, short); P.key(f)
print(f"REACH a leg falls short by at most {worst * 100:.1f} cm")
P0 = Pose(); P0.root(RH["pelvis"].copy(), Quaternion()); LASTQ.clear(); P0.key(1)

if WHO in ("carrier", "headload", "kolshi"):  # a planted foot must not slide
    v = C["stride"] / T; drift = 0.0
    for i in range(200):
        a, b = gait_foot(i / 200, C["stride"]), gait_foot((i + 1) / 200, C["stride"])
        if a[4] and b[4] and 0.18 * STANCE < i / 200 < 0.5 * STANCE:
            drift = max(drift, abs((b[0] - a[0]) / (T / 200) + v))
    assert drift < 1e-6, f"foot slides {drift}"

bpy.context.view_layer.update()


def cloth(o, pin_z, soft, mass=0.22, bend=0.35, pins=None):
    """Hang a garment: held where it is tied (above pin_z), loose below, falling on the moving body."""
    if pins is None:
        sub = o.modifiers.new("sub", "SUBSURF"); sub.levels = sub.render_levels = 1; sub.subdivision_type = "SIMPLE"
        bpy.context.view_layer.objects.active = o
        while o.modifiers[0].name != "sub":
            bpy.ops.object.modifier_move_up(modifier="sub")
        bpy.ops.object.modifier_apply(modifier="sub")
    g = o.vertex_groups.new(name="pin"); M = o.matrix_world
    for v in o.data.vertices:
        g.add([v.index], pins[v.index] if pins else clamp(((M @ v.co).z - (pin_z - soft)) / soft), "REPLACE")
    m = o.modifiers.new("cloth", "CLOTH"); s = m.settings
    s.quality = 7; s.mass = mass; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness = 5; s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 6; s.air_damping = 1.6; s.vertex_group_mass = "pin"; s.pin_stiffness = 1.0
    m.collision_settings.distance_min = 0.006; m.collision_settings.collision_quality = 4; m.collision_settings.use_self_collision = False
    m.point_cache.frame_start = 1; m.point_cache.frame_end = END
    e = o.modifiers.new("round", "SUBSURF"); e.levels = 0; e.render_levels = 1
    return m


def collider(o):
    m = o.modifiers.new("hit", "COLLISION"); o.collision.thickness_outer = 0.010; o.collision.thickness_inner = 0.03; o.collision.cloth_friction = 6


def veil_cloth():
    """The end of the sari drawn over the head (ঘোমটা): it lies on the crown, falls past the ears to the shoulders and
    down the back to the waist, and is free to lift as she moves."""
    H = HEAD_TOP; hy = RH["head"].y; r0 = max(abs(v.co.x) for v in body.data.vertices if v.co.z > 0.93 * H) + 0.024
    top_z = H + 0.026
    back = lambda z: max([(body.matrix_world @ v.co).y for v in body.data.vertices if abs((body.matrix_world @ v.co).z - z) < 0.03 and abs(v.co.x) < 0.14] or [0]) + 0.03
    path = [(-0.088, top_z - 0.030, 12), (-0.055, top_z - 0.010, 6), (-0.01, top_z, -4), (0.045, top_z - 0.008, -22), (0.085, top_z - 0.040, -50), (0.105, top_z - 0.085, -76), (0.108, top_z - 0.14, -88)]
    path = [(hy + y, z, a) for y, z, a in path]
    z = path[-1][1]
    while z > 0.50 * H:
        z -= 0.03; path.append((max(back(z), path[-1][0] - 0.02) + 0.004, z, -90))
    NS = 34; bm = bmesh.new(); uvl = bm.loops.layers.uv.new("uv"); rows = []
    for i, (y, z, a) in enumerate(path):
        n = Vector((0, -math.sin(D(a)), math.cos(D(a)))) if a > 0 else Vector((0, math.sin(D(-a)), math.cos(D(-a))))
        k = clamp((i - 6) / 5); half = lerp(0.27, 0.235, k); R = lerp(r0, 0.30, k); row = []
        for j in range(NS + 1):
            t = (j / NS * 2 - 1) * half; q = R * math.pi / 2
            if abs(t) < q:
                X, Y = R * math.sin(t / R), R * (math.cos(t / R) - 1)
            else:
                X, Y = math.copysign(R + 0.10 * (abs(t) - q), t), -R - (abs(t) - q)
            row.append(bm.verts.new(Vector((X, y, z)) + n * Y))
        rows.append(row)
    for i in range(len(rows) - 1):
        for j in range(NS):
            fa = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
            for lo, (ii, jj) in zip(fa.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                e = min(ii / 6, (1 - abs(jj / NS * 2 - 1)) * 2.2, (len(rows) - 1 - ii) / 6)
                lo[uvl].uv = (jj / NS * 3, clamp(e, 0.02, 0.98))
            fa.smooth = True
    me = bpy.data.meshes.new("veil"); bm.normal_update(); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new("veil", me); sc.collection.objects.link(o)
    me.materials.append(SCARF_MAT)
    gh = o.vertex_groups.new(name="head"); gs = o.vertex_groups.new(name="spine_03"); pin = {}
    for i in range(len(rows)):
        for j in range(NS + 1):
            k = clamp((i - 4) / 6); v = i * (NS + 1) + j; gh.add([v], 1 - k, "REPLACE"); gs.add([v], k, "REPLACE")
            pin[v] = clamp(1.25 - abs(j / NS * 2 - 1) * 2.1) * (1 if i <= 3 else 0)
    am = o.modifiers.new("Armature", "ARMATURE"); am.object = rig
    meshes.append(o)
    if not DRAFT:
        cloth(o, 9, 0.1, mass=0.13, bend=0.10, pins=pin)


DRAFT = "--draft" in args or WHO in THINGS or WHO == "officer"  # poses only: no cloth, no settling time
if FEM and DRAFT:
    veil_cloth()
if WHO == "child" and not DRAFT:
    shell = body.copy(); shell.data = body.data.copy(); shell.name = "shell"; sc.collection.objects.link(shell); shell.hide_render = True
    edit(shell, lambda bm: bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > nk.z + 0.06 or v.co.z < KNEE - 0.08 or (abs(v.co.x) > 0.10 and reach(v.co) > 0.95 and v.co.z > hip)], context="VERTS"))
    dm = shell.modifiers.new("light", "DECIMATE"); dm.ratio = 0.3
    bpy.context.view_layer.objects.active = shell
    while shell.modifiers[0].name != "light":
        bpy.ops.object.modifier_move_up(modifier="light")
    bpy.ops.object.modifier_apply(modifier="light")
    collider(shell); collider(lower)  # the shorts follow the legs; the jersey hangs loose over them
    gi = {g.index: g.name for g in body.vertex_groups}; hid = set()
    for v in body.data.vertices:  # skin that is always covered goes, so none can show through a fold
        p = body.matrix_world @ v.co; aw = sum(g.weight for g in v.groups if gi[g.group].startswith(("upperarm", "lowerarm", "hand"))) > 0.5
        if (aw and reach(p) < 0.40 and p.z > hip) or (not aw and KNEE + 0.10 < p.z < nk.z - 0.035 and not (abs(p.x) > 0.12 and p.z < hip)):
            hid.add(v.index)
    def bare(bm):
        bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in hid], context="VERTS")
    edit(body, bare)
    arms = {g.index for g in top.vertex_groups if g.name.startswith(("upperarm", "lowerarm"))}
    pin = {}
    for v in top.data.vertices:  # it hangs from the shoulders and the collar
        a = sum(g.weight for g in v.groups if g.group in arms) > 0.5
        pin[v.index] = clamp(1 - reach(v.co) / 0.35) * 0.9 if a else clamp((v.co.z - (sho - 0.09)) / 0.08)
    cloth(top, 9, 0.1, mass=0.14, bend=0.12, pins=pin).collision_settings.distance_min = 0.010
    w = bpy.data.objects.new("wind", None); sc.collection.objects.link(w)
    bpy.context.view_layer.objects.active = w; w.select_set(True); bpy.ops.object.forcefield_toggle()
    w.field.type = "WIND"; w.rotation_euler = (math.pi / 2, 0, 0); w.field.strength = 10; w.field.noise = 0; w.field.flow = 0.4
if WHO != "child" and not DRAFT:
    # The cloth falls on a light copy of the body, from the ribs down: the full skin is far more than it can feel.
    shell = body.copy(); shell.data = body.data.copy(); shell.name = "shell"; sc.collection.objects.link(shell); shell.hide_render = True
    edit(shell, lambda bm: bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > (9 if FEM else 0.70) * HEAD_TOP or abs(v.co.x) > 0.185], context="VERTS"))
    dm = shell.modifiers.new("light", "DECIMATE"); dm.ratio = 0.28
    bpy.context.view_layer.objects.active = shell
    while shell.modifiers[0].name != "light":
        bpy.ops.object.modifier_move_up(modifier="light")
    bpy.ops.object.modifier_apply(modifier="light")
    collider(shell)
    # Skin that is always under the garment is taken away, so no thigh can show through a fold.
    hem = min((lower.matrix_world @ v.co).z for v in lower.data.vertices); waist = max((lower.matrix_world @ v.co).z for v in lower.data.vertices)
    legs = {g.index for g in body.vertex_groups if g.name.startswith(("thigh", "calf", "pelvis"))}
    under = {v.index for v in body.data.vertices if (hem + 0.10 if WHO in ("headload", "kolshi") else max(hem + 0.09, KNEE + (0.10 if WHO == "cutter" else 0.05))) < (body.matrix_world @ v.co).z < waist - 0.05 and sum(g.weight for g in v.groups if g.group in legs) > 0.6}
    def bare(bm):
        bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in under], context="VERTS")
    edit(body, bare)
    zs = [(lower.matrix_world @ v.co).z for v in lower.data.vertices]
    cloth(lower, max(zs) - 0.02, 0.10)
    if FEM:
        veil_cloth()
    w = bpy.data.objects.new("wind", None); sc.collection.objects.link(w); w.rotation_euler = (0, math.pi / 2, 0)
    bpy.context.view_layer.objects.active = w; w.select_set(True); bpy.ops.object.forcefield_toggle()
    w.field.type = "WIND"; w.field.strength = 0; w.field.noise = 0
    # a light evening breeze from behind the walker (the rig faces -Y)
    w.rotation_euler = (math.pi / 2, 0, 0); w.field.strength = 26 if FEM else 20; w.field.flow = 0.4

# ---------------------------------------------------------------- for the films: shapes, not pictures
if BAKE:
    import numpy as np
    d = os.path.join(BAKE, WHO); os.makedirs(d, exist_ok=True); show = [o for o in sc.objects if (o.type == "MESH" or o == OBJ.get("rod")) and o.name != "shell" and not o.hide_render]; still, moves = [], {}
    for o in show:
        for m in o.modifiers:
            if m.type == "SUBSURF":
                m.levels = m.render_levels
    for f in range(START if DRAFT else 1, END + 1):
        sc.frame_set(f)
        if f < START:
            continue
        i = f - START; PROPS.clear(); POSE(i * T / N); PROPS["frame"] = i; props(); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
        for o in show:
            e = o.evaluated_get(dg)
            if f == START:
                me = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg); me.transform(e.matrix_world); q = bpy.data.objects.new("baked " + o.name, me); q["cache"] = o.name.replace(" ", "_").replace(".", "_"); still.append(q); moves[o.name] = []
            me = e.to_mesh(); c = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", c); M = np.array(e.matrix_world, np.float32); moves[o.name].append(c.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]); e.to_mesh_clear()
    for o in show:
        np.save(os.path.join(d, o.name.replace(" ", "_").replace(".", "_") + ".npy"), np.stack(moves[o.name]))
    bpy.data.libraries.write(os.path.join(d, f"{WHO}.blend"), set(still), compress=True); print("DONE", WHO, "baked", N, "frames,", sum(len(q.data.vertices) for q in still), "points"); sys.stdout.flush(); os._exit(0)

# ---------------------------------------------------------------- light, camera, film
root = bpy.data.objects.new("turn", None); sc.collection.objects.link(root)
bpy.context.view_layer.update()
yaw = D(90 - C["yaw"])


def sun(name, az, el, energy, col, ang):
    """az: degrees round from the viewer's right toward the back; el: above the horizon."""
    a, e = D(az), D(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    l = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN")); l.data.energy = energy; l.data.color = col; l.data.angle = D(ang)
    l.rotation_mode = "QUATERNION"; l.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(turn(d)); sc.collection.objects.link(l)


# Instead of turning a rig full of cloth and props, the camera and lights are turned the other way round it.
TURN = Quaternion((0, 0, 1), -yaw)
turn = lambda d: TURN @ d
sun("low sun", 58, 19, 11.0, (1.0, 0.70, 0.38), 3)      # the setting sun, behind and to the right: the gold edge
sun("side", -24, 34, 4.5, (1.0, 0.80, 0.55), 8)       # its glow on the side that faces us
sun("edge", 140, 26, 3.4, (1.0, 0.76, 0.50), 8)        # light from the bright sky behind, on the other edge
wd = bpy.data.worlds.new("sky"); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.86, 0.82, 0.76, 1); bg.inputs[1].default_value = 0.60
L, R, B, U = C["box"]; bw, bh = L + R, B + U
W, Hh = round(bw * PPM / 2) * 2, round(bh * PPM / 2) * 2
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = "ORTHO"; cam.data.sensor_fit = "HORIZONTAL"; cam.data.ortho_scale = W / PPM
right, back = Vector((1, 0, 0)), Vector((0, math.cos(ELEV), -math.sin(ELEV))); up = Vector((0, math.sin(ELEV), math.cos(ELEV)))
centre = right * ((R - L) / 2) + up * ((U - B) / 2)
m3 = Matrix((turn(right), turn(up), turn(-back))).transposed()
cam.matrix_world = Matrix.Translation(turn(centre - back * 8)) @ m3.to_4x4(); cam.data.clip_end = 30
sc.render.resolution_x, sc.render.resolution_y = W, Hh; sc.render.film_transparent = True
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "Standard"; sc.view_settings.look = "None"; sc.view_settings.gamma = 1.0
if opt("--engine", "eevee") == "cycles":
    sc.render.engine = "CYCLES"; sc.cycles.samples = int(opt("--samples", "40")); sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5
    sc.render.use_persistent_data = False
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = "METAL"; pr.get_devices()
        for d in pr.devices:
            d.use = d.type == "METAL"
        sc.cycles.device = "GPU"
    except Exception as e:
        print("CPU render:", e)
else:
    sc.render.engine = "BLENDER_EEVEE"; sc.eevee.taa_render_samples = int(opt("--samples", "32"))
os.makedirs(os.path.join(OUT, SELF), exist_ok=True)

string, going, still = [], [], cam.matrix_world.copy()
for f in range(START if DRAFT else 1, END + 1):
    i = f - START
    if DRAFT and ONLY and i not in ONLY:
        continue
    sc.frame_set(f)
    if f < START:
        continue
    PROPS.clear(); POSE(i * T / N); PROPS["frame"] = i; props()
    if "string" in PROPS:
        p = TURN.inverted() @ PROPS["string"]; string.append([round(p.dot(right), 4), round(p.dot(up), 4)])
    if "go" in PROPS:  # the camera keeps up with a cutter; how far they have got is written down for the page
        going.append(round(PROPS["go"] * math.cos(D(C["yaw"])), 4)); cam.matrix_world = Matrix.Translation(V(PROPS["go"], 0, 0)) @ still
    if ONLY and i not in ONLY:
        continue
    sc.render.filepath = os.path.join(OUT, SELF, f"{i:03d}.png"); bpy.ops.render.render(write_still=True)
info = dict(n=N, T=T, w=W, h=Hh, ppm=PPM, ox=round(L * PPM, 2), oy=round(U * PPM, 2), tall=round(HEAD_TOP, 3), speed=round(C["stride"] / T * math.cos(D(C["yaw"])), 4) if "stride" in C else 0)
if string:
    info["string"] = string
if going:
    def seen(u):  # where the left hand is on screen at u, metres ahead of the feet
        PROPS.clear(); POSE(u * T); return round((TURN.inverted() @ PROPS["fist"][0]).dot(right), 4)
    info.update(go=going, step=round(C["step"] * math.cos(D(C["yaw"])), 4), cuts=[[u, seen(u)] for u in CUTS], free=FREE)
json.dump(info, open(os.path.join(OUT, SELF, "info.json"), "w"))
print("DONE", SELF, info["n"], W, Hh)
