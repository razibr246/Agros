"""
A Bangladeshi village cow (deshi: lean, humped, red-brown), with every hair of its coat.

The body is the scanned-looking "Cow" by Josué Boisvert (CC BY 4.0, sketchfab.com/3d-models/99d333e3b4e4470a8d7d38436489c001,
.cache/film3d/assets/open/cow_a.glb): a dairy cow with a photographed hide. Here it is made leaner and longer in the leg, given a
hump, horns and a hanging tail, its hide is dyed (the photographed wrinkles, ribs and veins stay), and strand hair is
laid over it the way a cow's coat lies.

  blender -b -P scripts/build/film/cow.py -- OUT.blend [--still FILE.png] [--coat red|grey|patched]

Space: it looks along +X, left is +Y, hooves at z = 0.
"""
import bpy, sys, math, os, numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
opt = lambda n, d: args[args.index(n) + 1] if n in args else d
OUT = args[0]; STILL = opt("--still", None); COAT = opt("--coat", "red")
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
lin = lambda h: np.array([(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))])
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

# ------------------------------------------------ the body
bpy.ops.import_scene.gltf(filepath=f"{ROOT}/.cache/film3d/assets/open/cow_a.glb"); bpy.context.view_layer.update()
cow = next(o for o in bpy.data.objects if o.type == "MESH"); M = cow.matrix_world.copy(); cow.parent = None
for o in list(bpy.data.objects):
    if o is not cow:
        bpy.data.objects.remove(o, do_unlink=True)
cow.matrix_world = Matrix(); cow.data.transform(Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Scale(1.32 / 14.223, 4) @ Matrix.Translation((0, 0, 0.0857)) @ M); cow.name = "cow"
bpy.context.view_layer.objects.active = cow; cow.select_set(True)
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=0.0008); bpy.ops.object.mode_set(mode="OBJECT")
try:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
except Exception:
    pass
m = cow.modifiers.new("s", "SUBSURF"); m.levels = m.render_levels = 2; m.uv_smooth = "PRESERVE_BOUNDARIES"; bpy.ops.object.modifier_apply(modifier="s")
me = cow.data; me.shade_smooth(); nv = len(me.vertices); co = np.empty(nv * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3).astype(np.float64)
x, y, z = co.T; body = ss(0.80, 0.55, x)
tail = ss(-1.118, -1.150, x) * ss(0.46, 0.54, z)                                                # the tail, lifted in the photograph: let it hang
an = 0.52 * tail * ss(1.22, 1.02, z + 0.0); px, pz = -1.115, 1.17; dx, dz = x - px, z - pz
x = px + dx * np.cos(an) - dz * np.sin(an) * 1.0; z = pz + dx * np.sin(an) + dz * np.cos(an)
y = y * (1 - 0.13 * body * ss(0.45, 0.65, z)); belly = ss(0.70, 0.44, z) * ss(-1.02, -0.80, x) * ss(0.30, 0.10, x); z = z + 0.085 * belly * (1 - tail)
ud = ss(-1.02, -0.95, x) * ss(-0.62, -0.72, x) * ss(0.60, 0.50, z) * ss(0.13, 0.09, np.abs(y)); z = z + (0.60 - z) * 0.42 * ud
z = np.where(z < 0.62, z * 1.13, z + 0.62 * 0.13)                                               # longer in the leg
hump = np.exp(-(np.abs(x - 0.34) / 0.15) ** 2.6) * np.exp(-(y / 0.095) ** 2) * ss(1.18, 1.32, z); z = z + 0.105 * hump; x = x - 0.045 * hump
co = np.stack([x, y, z], -1); me.vertices.foreach_set("co", co.astype(np.float32).ravel()); me.update()
print("COW", nv, "points", co.min(0).round(2), co.max(0).round(2))

# ------------------------------------------------ the hide: the photograph's own light and shade, in another colour
tex = next(n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and any(l.to_socket.name == "Base Color" for l in n.outputs[0].links))
W, H = tex.size; im = np.empty(W * H * 4, np.float32); tex.pixels.foreach_get(im); im = im.reshape(H, W, 4)[..., :3].astype(np.float64); im = np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4)
lum = im @ np.array([0.30, 0.55, 0.15]); red = ss(0.35, 0.62, (im[..., 0] - im[..., 2]) / (im[..., 0] + 1e-4))
def blur(a, s):
    k = np.exp(-0.5 * (np.fft.fftfreq(W)[None] ** 2 + np.fft.fftfreq(H)[:, None] ** 2) * (math.tau * s) ** 2); return np.fft.ifft2(np.fft.fft2(a) * k).real
det = np.zeros((H, W))
for w in (red, 1 - red):  # white hair and brown hair are each compared with their own kind, so the old patches leave no edge
    det += w * lum / np.maximum(blur(lum * w, 26) / np.maximum(blur(w, 26), 1e-3), 1e-3)
sure = np.clip(np.abs(2 * blur(red, 1.5) - 1) * 1.6 - 0.75, 0, 1) ** 2 + 1e-4  # near an old patch's edge the light and shade are borrowed from both sides
fill = blur(det * sure, 9) / np.maximum(blur(sure, 9), 1e-4); k_ = np.clip(blur(np.clip(sure * 1.2, 0, 1), 2.0), 0, 1); det = np.clip(det * k_ + fill * (1 - k_), 0.45, 1.6) ** 0.80
uvs = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get("uv", uvs); uvs = uvs.reshape(-1, 2); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", li)
vuv = np.zeros((nv, 2)); vuv[li] = uvs; pick = lambda a: a[np.clip((vuv[:, 1] % 1 * H).astype(int), 0, H - 1), np.clip((vuv[:, 0] % 1 * W).astype(int), 0, W - 1)]
PAL = dict(red=("#5e3a25", "#21140e", "#93735a", "#704a33"), grey=("#a59c90", "#2e2a27", "#cfc8bc", "#b9b0a2"), patched=("#5e3a25", "#21140e", "#c9bfb0", "#704a33"))[COAT]; base, dark, pale, warm = map(lin, PAL)
x, y, z = co.T; col = np.tile(base, (nv, 1)); mix = lambda c, k: col * (1 - np.asarray(k)[:, None]) + np.asarray(c) * np.asarray(k)[:, None]
headk = ss(0.78, 0.90, x) * ss(0.80, 0.90, z); wob = 0.5 + 0.5 * np.sin(x * 7 + 2 * np.sin(z * 6)) * np.sin(z * 7 + y * 5)
col = mix(warm, 0.55 * wob); col = mix(dark, 0.42 * ss(0.50, 0.85, x) * ss(1.30, 0.75, z) * (1 - headk)); col = mix(dark, 0.45 * ss(1.38, 1.50, z) * (1 - headk)); col = mix(pale, 0.45 * ss(0.74, 0.58, z) * ss(0.45, 0.56, z) * (1 - headk)); col = mix(pale, 0.20 * ss(0.55, 0.35, z)); col = mix(dark, 0.75 * ss(0.22, 0.12, z))
muz = headk * ss(1.135, 1.175, x - 0.22 * (z - 0.98)); col = mix(pale, 0.55 * headk * ss(1.04, 1.13, x - 0.22 * (z - 0.98))); col = mix(lin("#2a1e1b"), muz); col = mix(dark, 0.45 * headk * ss(0.10, 0.03, np.abs(y)) * ss(1.1, 0.9, x)); tl = ss(-1.10, -1.14, x) * ss(0.55, 0.60, z); col = mix(dark, tl * ss(1.0, 0.7, z))
orig = pick(im)
if COAT == "patched":  # keep the photograph's own patches
    keep = (1 - pick(red)) * (1 - muz); col = mix(lin("#d8d0c4"), keep)
hide = col * pick(det)[:, None]; hoof = ss(0.075, 0.045, z); hide = hide * (1 - hoof[:, None]) + orig * 0.5 * hoof[:, None]; eye = np.linalg.norm((co - np.array([0.957, 0, 1.215])) * [1, 0, 1], axis=1) < 0.03
nrmv = lambda q: q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
a = me.color_attributes.new("coat", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.c_[hide, np.ones(nv)].astype(np.float32).ravel())
a = me.color_attributes.new("dye", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.c_[col, np.ones(nv)].astype(np.float32).ravel())
di = bpy.data.images.new("hide detail", W, H, float_buffer=False); di.colorspace_settings.name = "Non-Color"; di.pixels.foreach_set(np.dstack([det / 2] * 3 + [np.ones((H, W))]).astype(np.float32).ravel()); di.pack()


def principled(name, rough, attr=None, color=None, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = rough
    if attr:
        v = m.node_tree.nodes.new("ShaderNodeVertexColor"); v.layer_name = attr; m.node_tree.links.new(v.outputs["Color"], b.inputs["Base Color"])
    if color:
        b.inputs["Base Color"].default_value = (*lin(color), 1)
    for q, w in k.items():
        b.inputs[q.replace("_", " ")].default_value = w
    return m


skin = principled("cow skin", 0.5, "dye"); nt = skin.node_tree; b = nt.nodes["Principled BSDF"]; t = nt.nodes.new("ShaderNodeTexImage"); t.image = di; mu = nt.nodes.new("ShaderNodeVectorMath"); mu.operation = "SCALE"; tw = nt.nodes.new("ShaderNodeMath"); tw.operation = "MULTIPLY"; tw.inputs[1].default_value = 2
nt.links.new(t.outputs[0], tw.inputs[0]); nt.links.new(b.inputs["Base Color"].links[0].from_socket, mu.inputs[0]); nt.links.new(tw.outputs[0], mu.inputs[3]); nt.links.new(mu.outputs[0], b.inputs["Base Color"]); bu = nt.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = 0.35; bu.inputs["Distance"].default_value = 0.012; nt.links.new(t.outputs[0], bu.inputs["Height"]); nt.links.new(bu.outputs[0], b.inputs["Normal"])
me.materials.clear(); me.materials.append(skin)
horn, eyeb = principled("horn", 0.35, color="#3b3028"), principled("cow eye", 0.04, color="#0d0704", Coat_Weight=1.0)
bits = []


def tube(name, P, R, mat, flat=1.0, seg=20):
    P = [Vector(p) for p in P]; v, f = [], []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = d.cross(Vector((0, 1, 0.01))).normalized(); w = d.cross(u)
        for j in range(seg):
            t = j * math.tau / seg; v.append(p + u * math.cos(t) * R[i] + w * math.sin(t) * R[i] * flat)
            if i:
                k = (j + 1) % seg; f.append(((i - 1) * seg + j, (i - 1) * seg + k, i * seg + k, i * seg + j))
    f += [tuple(range(seg))[::-1], tuple(range((len(P) - 1) * seg, len(P) * seg))]
    q = bpy.data.meshes.new(name); q.from_pydata(v, [], f); q.shade_smooth(); q.materials.append(mat)
    o = bpy.data.objects.new(name, q); sc.collection.objects.link(o); bits.append(o); return o


for sy in (-1, 1):
    b = Vector((0.880, 0.050 * sy, 1.355)); K = np.linspace(0, 1, 16)
    tube("horn", [b + Vector((0.015 + 0.055 * k * k, sy * (0.105 * k - 0.055 * k ** 3), 0.150 * k ** 1.3)) for k in K], [0.0205 * (1 - 0.85 * k ** 1.3) + 0.0007 * math.sin(k * 70) * (1 - k) for k in K], horn)

vn = np.empty(nv * 3, np.float32); me.vertices.foreach_get("normal", vn); vn = vn.reshape(-1, 3); EYES = []
for sy in (-1, 1):  # a wet dark eye behind two lids, with lashes
    i = np.argmin(np.linalg.norm((co - np.array([0.962, 0, 1.205])) * [1, 0, 1], axis=1) + 9 * (co[:, 1] * sy < 0.03)); nr = vn[np.linalg.norm(co - co[i], axis=1) < 0.035].mean(0); nr /= np.linalg.norm(nr); c = Vector(co[i]); n_ = Vector(nr); EYES.append(np.array(c))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=0.0215, location=c - n_ * 0.0125); e = bpy.context.object; e.name = "eyeball"; e.data.shade_smooth(); e.data.materials.append(eyeb); bits.append(e)
    lo_ = (Vector((0.80, 0, -0.60)) - n_ * n_.dot(Vector((0.80, 0, -0.60)))).normalized(); up_ = n_.cross(lo_); up_ = up_ if up_.z > 0 else -up_; lid = principled("eyelid", 0.42, color="#1c110d")
    for q, hh, rr in ((1, 0.0150, 0.0062), (-1, 0.0125, 0.0050)):
        T_ = np.linspace(-1, 1, 25); arc = [c + lo_ * (0.0245 * t) + up_ * q * hh * (1 - t * t) ** 0.75 + n_ * (0.0035 * (1 - t * t) - 0.004) for t in T_]; tube("lid", arc, [rr * (0.45 + 0.55 * (1 - t * t)) for t in T_], lid, seg=14)

# ------------------------------------------------ hair: every strand lies the way a cow's coat lies
def flow(p):
    """Which way the coat is combed at p: back along the trunk, down the legs, up the face from the nose, down the tail."""
    f = np.tile(np.array([-0.85, 0, -0.45]), (len(p), 1)); leg = ss(0.70, 0.52, p[:, 2])[:, None]; f = f * (1 - leg) + np.array([-0.12, 0, -1.0]) * leg
    h = (ss(0.78, 0.90, p[:, 0]) * ss(0.86, 0.96, p[:, 2]))[:, None]; f = f * (1 - h) + np.array([-0.75, 0, 0.65]) * h
    e = (ss(0.12, 0.17, np.abs(p[:, 1])) * ss(0.70, 0.76, p[:, 0]) * ss(1.15, 1.2, p[:, 2]))[:, None]; f = f * (1 - e) + np.c_[np.full(len(p), -0.2), np.sign(p[:, 1]), np.full(len(p), -0.15)] * e
    t = (ss(-1.10, -1.14, p[:, 0]) * ss(0.5, 0.56, p[:, 2]))[:, None]; f = f * (1 - t) + np.array([0, 0, -1.0]) * t
    return f + 0.22 * np.c_[np.sin(p[:, 2] * 17 + p[:, 0] * 5), np.sin(p[:, 0] * 13), np.sin(p[:, 0] * 11 + p[:, 1] * 9)]


hm = bpy.data.materials.new("cow hair"); hm.use_nodes = True; nt = hm.node_tree; nt.nodes.clear()
hb = nt.nodes.new("ShaderNodeBsdfHairPrincipled"); hb.parametrization = "COLOR"; ou = nt.nodes.new("ShaderNodeOutputMaterial"); at_ = nt.nodes.new("ShaderNodeAttribute"); at_.attribute_name = "tint"
nt.links.new(at_.outputs["Color"], hb.inputs["Color"]); nt.links.new(hb.outputs[0], ou.inputs["Surface"]); hb.inputs["Roughness"].default_value = 0.34; hb.inputs["Radial Roughness"].default_value = 0.45; hb.inputs["Random Roughness"].default_value = 0.2


def strands(name, root, nor, comb, length, tint, lift=0.30, thick=0.00028, K=5, droop=0.15, seed=1):
    """One curves object: root points, the way out, the way combed, and a length for each hair."""
    r = np.random.default_rng(seed); N = len(root); comb = comb - nor * (comb * nor).sum(1, keepdims=True); comb /= np.linalg.norm(comb, axis=1, keepdims=True) + 1e-6
    comb += r.normal(0, 0.16, (N, 3)); d = nor * lift + comb; d /= np.linalg.norm(d, axis=1, keepdims=True); P = np.empty((N, K, 3), np.float32)
    for k in range(K):
        t = k / (K - 1); P[:, k] = root - nor * 0.0012 + d * (length * t)[:, None] + (comb * 0.35 - nor * 0.22 + np.array([0, 0, -droop])) * (length * t * t)[:, None]
    cv = bpy.data.hair_curves.new(name); cv.add_curves([K] * N); cv.points.foreach_set("position", P.ravel())
    a = cv.attributes.new("radius", "FLOAT", "POINT") if "radius" not in cv.attributes else cv.attributes["radius"]
    a.data.foreach_set("value", np.tile(thick * np.array([1, 0.95, 0.8, 0.55, 0.12]) if K == 5 else thick * np.linspace(1, 0.15, K), N).astype(np.float32))
    a = cv.attributes.new("tint", "FLOAT_COLOR", "CURVE"); shade = r.uniform(0.72, 1.28, (N, 1)); a.data.foreach_set("color", np.c_[np.clip(tint * shade, 0, 1), np.ones(N)].astype(np.float32).ravel())
    cv.materials.append(hm); o = bpy.data.objects.new(name, cv); sc.collection.objects.link(o); return o


def scatter(o, count, seed):
    """Points spread evenly over a mesh by area: place, normal, colour."""
    q = o.data; q.calc_loop_triangles(); m = len(q.loop_triangles); t = np.empty(m * 3, np.int32); q.loop_triangles.foreach_get("vertices", t); t = t.reshape(-1, 3)
    c = np.empty(len(q.vertices) * 3, np.float32); q.vertices.foreach_get("co", c); c = c.reshape(-1, 3); nn = np.empty_like(c).ravel(); q.vertices.foreach_get("normal", nn); nn = nn.reshape(-1, 3)
    k = np.empty(len(q.vertices) * 4, np.float32); q.color_attributes["coat"].data.foreach_get("color", k); k = k.reshape(-1, 4)[:, :3]
    A = np.linalg.norm(np.cross(c[t[:, 1]] - c[t[:, 0]], c[t[:, 2]] - c[t[:, 0]]), axis=1); r = np.random.default_rng(seed); i = r.choice(m, count, p=A / A.sum())
    u, v = r.random(count), r.random(count); fl = u + v > 1; u[fl], v[fl] = 1 - u[fl], 1 - v[fl]; w = np.c_[1 - u - v, u, v][:, :, None]
    mixv = lambda q_: (q_[t[i]] * w).sum(1)
    N = mixv(nn); return mixv(c), N / np.linalg.norm(N, axis=1, keepdims=True), mixv(k)


p, nr, tint = scatter(cow, 620000, 2)
hx = p[:, 0] - 0.22 * (p[:, 2] - 0.98); hd = (p[:, 0] > 0.85) & (p[:, 2] > 0.85)
bare = (hd & (hx > 1.150)) | (p[:, 2] < 0.070) | np.any([np.linalg.norm(p - e, axis=1) < 0.0225 for e in EYES], axis=0) | ((np.abs(p[:, 1]) < 0.13) & (p[:, 0] > -1.02) & (p[:, 0] < -0.62) & (p[:, 2] < 0.62) & (nr[:, 2] < 0.1))
p, nr, tint = p[~bare], nr[~bare], tint[~bare]; r = np.random.default_rng(5)
L = 0.0105 * r.uniform(0.7, 1.35, len(p)); L *= 1 + 0.5 * ss(1.38, 1.50, p[:, 2]) + 0.5 * ss(0.75, 0.6, p[:, 2]) * ss(0.45, 0.55, p[:, 2]); L *= np.where(p[:, 0] > 0.86, 0.70, 1)
clump = 0.86 + 0.26 * (0.5 + 0.5 * np.sin(p[:, 0] * 71 + 3 * np.sin(p[:, 2] * 43)) * np.sin(p[:, 2] * 67 + p[:, 1] * 50))[:, None]
strands("hair body", p, nr, flow(p), L, tint * 1.05 * clump, lift=0.22)
for i, e in enumerate(EYES):
    n_ = vn[np.argmin(np.linalg.norm(co - e, axis=1))]; lo_ = np.array([0.8, 0, -0.6]); lo_ = lo_ - n_ * (n_ @ lo_); lo_ /= np.linalg.norm(lo_); up_ = np.cross(n_, lo_); up_ = up_ * np.sign(up_[2]); t = np.linspace(-0.9, 0.9, 90)[:, None]
    strands(f"hair lash{i}", e + lo_ * 0.0245 * t + up_ * 0.0165 * (1 - t * t) ** 0.75 + n_ * 0.003, np.tile(n_, (90, 1)), np.tile(-up_ * 0.25 + n_ * 0.2, (90, 1)) + lo_ * t * 0.5, np.random.default_rng(i).uniform(0.012, 0.019, 90), np.tile(lin("#120b08"), (90, 1)), lift=1.0, thick=0.00025, droop=0.3)
k = 5200; r = np.random.default_rng(8); root = np.c_[r.normal(0.885, 0.016, k), r.normal(0, 0.030, k), r.normal(1.378, 0.006, k)]  # the forelock between the horns
strands("hair poll", root, np.tile([0.45, 0, 0.9], (k, 1)), np.tile([1.0, 0, -0.9], (k, 1)) + r.normal(0, 0.3, (k, 3)), r.uniform(0.022, 0.050, k), np.tile(base * 0.7, (k, 1)), lift=0.5, droop=0.5)
te = co[(tail > 0.5)]; te = te[te[:, 2] < te[:, 2].min() + 0.10]; c0 = te.mean(0); k = 5200; r = np.random.default_rng(9); hgt = r.random(k) ** 0.7 * 0.17
root = np.c_[c0[0] + r.normal(0, 0.010, k), c0[1] + r.normal(0, 0.010, k), c0[2] - 0.05 + hgt]; nr = np.c_[r.normal(0, 1, (k, 2)), np.zeros(k)]; nr /= np.linalg.norm(nr, axis=1, keepdims=True)
strands("hair switch", root, nr, np.tile([0, 0, -1.0], (k, 1)), r.uniform(0.12, 0.27, k), np.tile(lin("#1d120d"), (k, 1)), lift=0.12, thick=0.00035, K=8, droop=0.5); print("TAIL end", c0.round(3))

for o in bits + [cow]:
    o["cow"] = 1
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)

if STILL:
    HD = f"{ROOT}/.cache/film3d/assets/hdri/qwantani_late_afternoon_puresky.hdr"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; e = w.node_tree.nodes.new("ShaderNodeTexEnvironment"); e.image = bpy.data.images.load(HD); w.node_tree.links.new(e.outputs[0], w.node_tree.nodes["Background"].inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=30); bpy.context.object.data.materials.append(principled("ground", 0.9, color="#6f7a45"))
    l = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); l.data.energy = 4; l.data.angle = 0.02; l.data.color = (1, .86, .68); l.rotation_euler = (math.radians(52), 0, math.radians(35)); sc.collection.objects.link(l)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60
    sc.render.engine = "CYCLES"; pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = "METAL"; pr.get_devices()
    for d in pr.devices: d.use = d.type == "METAL"
    sc.cycles.device = "GPU"; sc.cycles.samples = 32; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 880, 640
    for i, (pos, tgt) in enumerate([((2.3, -4.6, 1.35), (-0.15, 0, 0.72)), ((2.35, -1.25, 1.32), (0.82, 0, 1.13))]):
        cam.location = pos; cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler(); sc.render.filepath = STILL.replace(".png", f"{i}.png"); bpy.ops.render.render(write_still=True)
print("DONE cow")
