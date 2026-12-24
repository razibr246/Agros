"""
The shared 3D world of the home page films: sky, land, water, paddy, grass, trees, houses, boats, birds, rain, people.
Everything that moves is a function of the loop's time u (0..1) and comes back to where it began, so a film has no seam.

Import it from a shot script; nothing is rendered here. Space is metres, +Z up. Free assets (Poly Haven, CC0) are read
from .cache/film3d/assets, the cow and the people from .cache/film3d (cow.py, people.py).
"""
import bpy, bmesh, math, os, sys, random, struct
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
CACHE = os.path.join(ROOT, ".cache/film3d"); A = os.path.join(CACHE, "assets")
TAU = math.tau; D = math.radians
lerp = lambda a, b, k: a + (b - a) * k
clamp = lambda x, a=0.0, b=1.0: min(b, max(a, x))
smooth = lambda x: (lambda k: k * k * (3 - 2 * k))(clamp(x))
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
TICKS = []  # functions of u, called before every frame


def lin(h):
    return [(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]


SUN = [0, 40]


def start(w, h, samples=32, hdri=None, sun_at=0.0, sky=1.0, tint=(1, 1, 1), exposure=0.0, look="AgX - Medium High Contrast"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    TICKS.clear(); MATS.clear(); LIB.clear()
    sc = bpy.context.scene; r = sc.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y = w, h
    p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "METAL"; p.get_devices()
    for d in p.devices:
        d.use = d.type == "METAL"
    c = sc.cycles; c.device = "GPU"; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"; c.max_bounces = 6; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.transmission_bounces = 4; c.transparent_max_bounces = 10
    c.sample_clamp_indirect = 4; c.caustics_reflective = c.caustics_refractive = False
    try:
        c.denoising_use_gpu = True
    except Exception:
        pass
    r.use_persistent_data = True; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"
    sc.view_settings.view_transform = "AgX"; sc.view_settings.exposure = exposure
    try:
        sc.view_settings.look = look
    except TypeError:
        pass
    wd = bpy.data.worlds.new("sky"); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree; bg = nt.nodes["Background"]; bg.inputs[1].default_value = sky
    if hdri:
        e = nt.nodes.new("ShaderNodeTexEnvironment"); e.image = bpy.data.images.load(f"{A}/hdri/{hdri}.hdr"); m = nt.nodes.new("ShaderNodeMapping"); t = nt.nodes.new("ShaderNodeTexCoord")
        W, H = e.image.size; px = np.empty(W * H * 4, np.float32); e.image.pixels.foreach_get(px); lum = px.reshape(H, W, 4)[..., :3].sum(-1); lum = lum[: H // 8 * 8, : W // 8 * 8].reshape(H // 8, 8, W // 8, 8).mean((1, 3)); j, i = np.unravel_index(lum.argmax(), lum.shape)
        az0 = 180 - ((i + .5) / lum.shape[1] - .5) * 360; SUN[:] = [sun_at, ((j + .5) / lum.shape[0] - .5) * 180]  # where the photographed sun is: the sky is turned to put it where the shot wants it
        m.inputs["Rotation"].default_value[2] = D(az0 - sun_at); k = nt.nodes.new("ShaderNodeMix"); k.data_type = "RGBA"; k.blend_type = "MULTIPLY"; k.inputs[0].default_value = 1; k.inputs[7].default_value = (*tint, 1)
        nt.links.new(t.outputs["Generated"], m.inputs[0]); nt.links.new(m.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], k.inputs[6]); nt.links.new(k.outputs[2], bg.inputs[0])
    else:
        bg.inputs[0].default_value = (*tint, 1)
    return sc


def link(o, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


def sun(energy, col, soft=0.6, az=None, el=None):
    """az: degrees round from +X toward +Y, where the light comes FROM; by default, where the sky's own sun stands."""
    az, el = SUN[0] if az is None else az, max(6, SUN[1]) if el is None else el
    a, e = D(az), D(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    l = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); l.data.energy = energy; l.data.color = col; l.data.angle = D(soft); l.visible_glossy = False; l.rotation_mode = "QUATERNION"
    l.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d); return link(l)


def fill(at, to, watts, col=(1.0, 0.95, 0.88), size=1.6):
    """The reflector a film crew holds beside the camera, so that a face in shade can be read."""
    l = bpy.data.lights.new("fill", "AREA"); l.energy = watts; l.color = col; l.size = size; o = link(bpy.data.objects.new("fill", l)); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler(); o.visible_glossy = False; return o


def camera(pos, tgt, lens=35, focus=None, fstop=4.0, drift=(0, 0, 0), aim=(0, 0, 0)):
    """drift, aim: how far the camera and its target sway during a loop (a slow breath, never a jump)."""
    c = link(bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))); sc = bpy.context.scene; sc.camera = c; c.data.lens = lens; c.data.clip_end = 6000; c.data.clip_start = 0.02
    pos, tgt, drift, aim = map(Vector, (pos, tgt, drift, aim))
    if focus:
        c.data.dof.use_dof = True; c.data.dof.focus_distance = focus; c.data.dof.aperture_fstop = fstop
    def go(u):
        s = math.sin(TAU * u); p, t = pos + drift * s, tgt + aim * s
        c.location = p; c.rotation_euler = (t - p).to_track_quat("-Z", "Y").to_euler()
    go(0); TICKS.append(go); return c


HAZE = [0, 1, (0, 0, 0), 0]


def air():
    """Haze on every surface, by its own distance from the camera: it thickens as real air does, and reflections and light are not touched."""
    near, far, col, amount = HAZE
    if not amount:
        return
    for m in list(bpy.data.materials):
        if m.get("air") or not m.node_tree or m.name in ("drop", "star"):
            continue
        nt = m.node_tree; out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None)
        if not out or not out.inputs["Surface"].links:
            continue
        m["air"] = 1; N = nt.nodes.new; L = nt.links.new; src = out.inputs["Surface"].links[0].from_socket; alpha = None
        for b in [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"]:  # the clear parts of a leaf's picture stay clear
            i = b.inputs["Alpha"]
            if i.links:
                alpha = i.links[0].from_socket; nt.links.remove(i.links[0]); i.default_value = 1
        cd, lp, em, mx = N("ShaderNodeCameraData"), N("ShaderNodeLightPath"), N("ShaderNodeEmission"), N("ShaderNodeMixShader"); em.inputs[0].default_value = (*col, 1)
        def mth(op, a, b=None):
            q = N("ShaderNodeMath"); q.operation = op
            for k, v in enumerate((a, b)):
                if v is not None:
                    L(v, q.inputs[k]) if hasattr(v, "links") else setattr(q.inputs[k], "default_value", v)
            return q.outputs[0]
        d = mth("MAXIMUM", mth("SUBTRACT", cd.outputs["View Distance"], near), 0.0); f = mth("SUBTRACT", 1.0, mth("EXPONENT", mth("MULTIPLY", d, -1.6 / (far - near)))); f = mth("MULTIPLY", mth("MULTIPLY", f, amount), lp.outputs["Is Camera Ray"])
        L(f, mx.inputs[0]); L(src, mx.inputs[1]); L(em.outputs[0], mx.inputs[2]); end = mx.outputs[0]
        if alpha:
            t, x = N("ShaderNodeBsdfTransparent"), N("ShaderNodeMixShader"); L(alpha, x.inputs[0]); L(t.outputs[0], x.inputs[1]); L(end, x.inputs[2]); end = x.outputs[0]
        L(end, out.inputs["Surface"])


def grade(near=20, far=400, haze=(0.75, 0.80, 0.86), amount=0.6, bloom=0.25, vignette=0.35, lift=(1, 1, 1), gain=(1, 1, 1), sat=1.05, contrast=0.0):
    """The film look: air between us and the far things, light that spills, a colour grade, a soft dark edge."""
    HAZE[:] = [near, far, haze, amount]; sc = bpy.context.scene
    g = bpy.data.node_groups.new("film", "CompositorNodeTree"); sc.compositing_node_group = g; sc.render.use_compositing = True
    g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor"); N = lambda t: g.nodes.new(t); L = g.links.new
    rl, out = N("CompositorNodeRLayers"), N("NodeGroupOutput")
    lit = rl.outputs["Image"]
    if "rain" in bpy.data.scenes:  # the rain is a picture of its own, laid over the finished air
        r2 = N("CompositorNodeRLayers"); r2.scene = bpy.data.scenes["rain"]; ad = N("ShaderNodeMix"); ad.data_type = "RGBA"; ad.blend_type = "ADD"; ad.inputs[0].default_value = 1; L(lit, ad.inputs[6]); L(r2.outputs["Image"], ad.inputs[7]); lit = ad.outputs[2]
    gl = N("CompositorNodeGlare"); gl.inputs["Type"].default_value = "Bloom"; gl.inputs["Threshold"].default_value = 1.1; gl.inputs["Strength"].default_value = bloom; gl.inputs["Size"].default_value = 0.55; L(lit, gl.inputs["Image"])
    cb = N("CompositorNodeColorBalance"); L(gl.outputs["Image"], cb.inputs["Image"])
    for s in cb.inputs:
        if s.type == "RGBA" and s.name in ("Lift", "Gain"):
            s.default_value = (*(lift if s.name == "Lift" else gain), 1)
    hs = N("CompositorNodeHueSat"); L(cb.outputs[0], hs.inputs["Image"]); hs.inputs["Saturation"].default_value = sat
    el = N("CompositorNodeEllipseMask"); el.inputs["Size"].default_value = (0.95, 0.95); bl = N("CompositorNodeBlur"); bl.inputs["Size"].default_value = (sc.render.resolution_x * 0.28,) * 2; L(el.outputs[0], bl.inputs["Image"])
    v = N("ShaderNodeMapRange"); v.inputs["To Min"].default_value = 1 - vignette; L(bl.outputs[0], v.inputs[0]); mu = N("ShaderNodeMix"); mu.data_type = "RGBA"; mu.blend_type = "MULTIPLY"; mu.inputs[0].default_value = 1
    L(hs.outputs[0], mu.inputs[6]); L(v.outputs[0], mu.inputs[7]); L(mu.outputs[2], out.inputs[0])


# ---------------------------------------------------------------- materials
MATS = {}


def mat(name, color=None, rough=0.6, attr=None, trans=0.0, **k):
    """A plain surface: one colour or a painted attribute. trans lets light through, as a leaf does."""
    if name in MATS:
        return MATS[name]
    m = MATS[name] = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = rough
    src = None
    if attr:
        a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = attr; src = a.outputs["Color"]
    if color:
        b.inputs["Base Color"].default_value = (*lin(color), 1)
    if src:
        if trans:  # every plant its own shade
            i = nt.nodes.new("ShaderNodeObjectInfo"); h = nt.nodes.new("ShaderNodeHueSaturation"); r1 = nt.nodes.new("ShaderNodeMapRange"); r1.inputs["To Min"].default_value = 0.70; r1.inputs["To Max"].default_value = 1.30
            r2 = nt.nodes.new("ShaderNodeMapRange"); r2.inputs["To Min"].default_value = 0.485; r2.inputs["To Max"].default_value = 0.515
            nt.links.new(i.outputs["Random"], r1.inputs[0]); nt.links.new(i.outputs["Random"], r2.inputs[0]); nt.links.new(r1.outputs[0], h.inputs["Value"]); nt.links.new(r2.outputs[0], h.inputs["Hue"]); nt.links.new(src, h.inputs["Color"]); src = h.outputs[0]
        nt.links.new(src, b.inputs["Base Color"])
    if trans:
        t = nt.nodes.new("ShaderNodeBsdfTranslucent"); x = nt.nodes.new("ShaderNodeMixShader"); x.inputs[0].default_value = trans
        if src:
            nt.links.new(src, t.inputs["Color"])
        else:
            t.inputs["Color"].default_value = (*lin(color), 1)
        nt.links.new(b.outputs[0], x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    for q, w in k.items():
        b.inputs[q.replace("_", " ")].default_value = w
    return m


def pbr(tex, scale=1.0, tint=(1, 1, 1), rough=None, bump=1.0, box=True, key="", second=None, wet=0.0):
    """A scanned surface laid in metres (scale: how many metres one tile covers). second=(tex, amount, size) breaks it up."""
    n = f"{tex}{scale}{tint}{key}"
    if n in MATS:
        return MATS[n]
    m = MATS[n] = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; N = nt.nodes.new; L = nt.links.new
    co = N("ShaderNodeNewGeometry").outputs["Position"] if key != "obj" else N("ShaderNodeTexCoord").outputs["Object"]

    def tri(t, sfx, sp, sc_):
        i = N("ShaderNodeTexImage"); i.image = bpy.data.images.load(f"{A}/tex/{t}_{sfx}.jpg", check_existing=True); i.image.colorspace_settings.name = sp
        if box:
            i.projection = "BOX"; i.projection_blend = 0.3
        q = N("ShaderNodeVectorMath"); q.operation = "SCALE"; q.inputs[3].default_value = 1 / sc_; L(co, q.inputs[0]); L(q.outputs[0], i.inputs[0]); return i.outputs[0]
    c = tri(tex, "Diffuse", "sRGB", scale); h = tri(tex, "Displacement", "Non-Color", scale); r = tri(tex, "Rough", "Non-Color", scale)
    if second:
        no = N("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 1 / second[2]; no.inputs["Detail"].default_value = 5; L(co, no.inputs["Vector"]); mr = N("ShaderNodeMapRange"); mr.inputs[1].default_value = 0.62 - second[1] * 0.3; mr.inputs[2].default_value = 0.74 - second[1] * 0.3; L(no.outputs[0], mr.inputs[0])
        c2 = tri(second[0], "Diffuse", "sRGB", scale * 0.7); x = N("ShaderNodeMix"); x.data_type = "RGBA"; L(mr.outputs[0], x.inputs[0]); L(c, x.inputs[6]); L(c2, x.inputs[7]); c = x.outputs[2]
    big = N("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = 0.13; big.inputs["Detail"].default_value = 4; L(co, big.inputs["Vector"]); br = N("ShaderNodeMapRange"); br.inputs[3].default_value = 0.72; br.inputs[4].default_value = 1.28; L(big.outputs[0], br.inputs[0])
    t = N("ShaderNodeMix"); t.data_type = "RGBA"; t.blend_type = "MULTIPLY"; t.inputs[0].default_value = 1; t.inputs[7].default_value = (*tint, 1); L(c, t.inputs[6])
    v = N("ShaderNodeVectorMath"); v.operation = "SCALE"; L(t.outputs[2], v.inputs[0]); L(br.outputs[0], v.inputs[3]); L(v.outputs[0], b.inputs["Base Color"])
    if rough is None:
        rs = N("ShaderNodeMath"); rs.operation = "MULTIPLY"; rs.inputs[1].default_value = 1 - wet * 0.65; L(r, rs.inputs[0]); L(rs.outputs[0], b.inputs["Roughness"])
    else:
        b.inputs["Roughness"].default_value = rough
    bu = N("ShaderNodeBump"); bu.inputs["Strength"].default_value = min(1, 0.8 * bump); bu.inputs["Distance"].default_value = 0.05 * scale * bump; L(h, bu.inputs["Height"]); L(bu.outputs[0], b.inputs["Normal"]); return m


def water(deep="#2f4a44", clear=0.0, chop=1.0, size=1.0, wind=(1, 0.3), muddy=0.0, rough=0.03, rain=False):
    """A river that never repeats a jump: three layers of ripples, each going round a small circle in noise space."""
    m = bpy.data.materials.new("water"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; N = nt.nodes.new; L = nt.links.new
    b.inputs["Base Color"].default_value = (*lin(deep), 1); b.inputs["Roughness"].default_value = rough; b.inputs["IOR"].default_value = 1.33; b.inputs["Transmission Weight"].default_value = clear
    co = N("ShaderNodeNewGeometry").outputs["Position"]; acc = None; W = []
    for i, (s, a) in enumerate(((0.35, 0.55), (1.3, 0.26), (4.6, 0.085))):
        n = N("ShaderNodeTexNoise"); n.noise_dimensions = "4D"; n.inputs["Scale"].default_value = s / size; n.inputs["Detail"].default_value = 3; mp = N("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1.9, 1); mp.inputs["Rotation"].default_value[2] = -math.atan2(wind[1], wind[0]) + (i - 1) * 0.35
        L(co, mp.inputs[0]); L(mp.outputs[0], n.inputs["Vector"]); q = N("ShaderNodeMath"); q.operation = "MULTIPLY"; q.inputs[1].default_value = a * chop * size; L(n.outputs[0], q.inputs[0]); W.append((n, mp, s))
        if acc:
            z = N("ShaderNodeMath"); L(acc, z.inputs[0]); L(q.outputs[0], z.inputs[1]); acc = z.outputs[0]
        else:
            acc = q.outputs[0]
    bu = N("ShaderNodeBump"); bu.inputs["Strength"].default_value = 1; bu.inputs["Distance"].default_value = 0.22; L(acc, bu.inputs["Height"]); L(bu.outputs[0], b.inputs["Normal"])
    if muddy:
        no = N("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 0.08; no.inputs["Detail"].default_value = 6; L(co, no.inputs["Vector"]); x = N("ShaderNodeMix"); x.data_type = "RGBA"; x.inputs[6].default_value = (*lin(deep), 1); x.inputs[7].default_value = (*lin("#8d7652"), 1)
        mr = N("ShaderNodeMapRange"); mr.inputs[1].default_value = 0.35; mr.inputs[2].default_value = 0.7; mr.inputs[4].default_value = muddy; L(no.outputs[0], mr.inputs[0]); L(mr.outputs[0], x.inputs[0]); L(x.outputs[2], b.inputs["Base Color"])
    def go(u):
        for i, (n, mp, s) in enumerate(W):
            a = TAU * (u + i * 0.31); R = (0.35, 0.55, 0.9)[i]; n.inputs["W"].default_value = R * math.sin(a); mp.inputs["Location"].default_value = (R / s * size * math.cos(a), 0.3 * R / s * size * math.sin(a), 0)
    TICKS.append(go); go(0); return m


# ---------------------------------------------------------------- shapes
def mesh(name, v, f, mats, cols=None, smooth_=True, parent=None, at="POINT"):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], f); me.update()
    for m in (mats if isinstance(mats, (list, tuple)) else [mats]):
        me.materials.append(m)
    if cols is not None:
        c = np.asarray(cols, np.float32); c = np.c_[c, np.ones(len(c))] if c.shape[1] == 3 else c; me.color_attributes.new("col", "FLOAT_COLOR", at).data.foreach_set("color", c.astype(np.float32).ravel())
    if smooth_:
        me.shade_smooth()
    return link(bpy.data.objects.new(name, me), parent)


def land(size, res, height, m, centre=(0, 0)):
    """Ground from a height function of (x, y) arrays."""
    nx, ny = int(size[0] / res) + 1, int(size[1] / res) + 1; x = centre[0] - size[0] / 2 + np.arange(nx) * res; y = centre[1] - size[1] / 2 + np.arange(ny) * res; X, Y = np.meshgrid(x, y, indexing="ij"); Z = height(X, Y)
    i = np.arange(nx * ny).reshape(nx, ny); f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new("land"); me.vertices.add(nx * ny); me.vertices.foreach_set("co", np.stack([X, Y, Z], -1).astype(np.float32).ravel()); me.loops.add(len(f) * 4); me.loops.foreach_set("vertex_index", f.ravel().astype(np.int32)); me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(len(f), dtype=np.int32) * 4); me.update(calc_edges=True); me.validate(); me.shade_smooth(); me.materials.append(m)
    return link(bpy.data.objects.new("land", me))


def waves(x, y, seed=0, n=5, size=20.0):
    r = np.random.default_rng(seed); z = 0
    for i in range(n):
        a = r.uniform(0, TAU); k = TAU / size * 1.7 ** i; z = z + np.sin((x * math.cos(a) + y * math.sin(a)) * k + r.uniform(0, TAU)) / 1.7 ** i
    return z / 2


def tube_vf(P, R, seg=8, base=0, close=True):
    v, f = [], []; ref = Vector((0.13, 0.31, 0.94))
    for i, p in enumerate(P):
        d = (Vector(P[min(i + 1, len(P) - 1)]) - Vector(P[max(i - 1, 0)])).normalized(); a = d.cross(ref if abs(d.dot(ref)) < 0.95 else Vector((1, 0, 0))).normalized(); b = d.cross(a)
        for j in range(seg):
            t = j * TAU / seg; v.append(Vector(p) + (a * math.cos(t) + b * math.sin(t)) * R[i])
            if i:
                k = (j + 1) % seg; f.append((base + (i - 1) * seg + j, base + (i - 1) * seg + k, base + i * seg + k, base + i * seg + j))
    if close:
        f += [tuple(base + j for j in range(seg))[::-1], tuple(base + (len(P) - 1) * seg + j for j in range(seg))]
    return v, f


class Build:
    """Gathers blades, stems and grains into one painted mesh."""
    def __init__(s, seed=0):
        s.v, s.f, s.c = [], [], []; s.r = random.Random(seed)

    def blade(s, p, az, L, w, bend, c0, c1, n=6, start=0.12, fold=0.25):
        """A grass leaf: a ribbon, folded along its rib, that leaves almost upright and arches over."""
        q = Vector(p); side = Vector((-math.sin(az), math.cos(az), 0)); out = Vector((math.cos(az), math.sin(az), 0)); a = start; b = len(s.v)
        for i in range(n + 1):
            t = i / n; ww = w * (min(1, 0.45 + t * 3)) * (1 - t ** 2.2) + 0.0002; up = out * -math.cos(a) + Vector((0, 0, math.sin(a)))
            s.v += [q - side * ww, q - up * ww * fold * 2, q + side * ww]; c = [lerp(x, y, t) for x, y in zip(c0, c1)]; s.c += [c, [x * 1.25 for x in c], c]
            if i:
                k = b + i * 3; s.f += [(k - 3, k - 2, k + 1, k), (k - 2, k - 1, k + 2, k + 1)]
            a += bend / n * (0.5 + t); q = q + (out * math.sin(a) + Vector((0, 0, math.cos(a)))) * L / n

    def tube(s, P, R, c, seg=5):
        v, f = tube_vf(P, R, seg, len(s.v), False); s.v += v; s.f += f; s.c += [c] * len(v)

    def grain(s, p, d, l, w, c):
        d = Vector(d).normalized(); a = d.orthogonal().normalized(); e = d.cross(a); p = Vector(p); b = len(s.v)
        s.v += [p - d * l, p + a * w, p + e * w, p - a * w, p - e * w, p + d * l]; s.c += [c] * 6; s.f += [(b, b + 2, b + 1), (b, b + 3, b + 2), (b, b + 4, b + 3), (b, b + 1, b + 4), (b + 5, b + 1, b + 2), (b + 5, b + 2, b + 3), (b + 5, b + 3, b + 4), (b + 5, b + 4, b + 1)]

    def done(s, name, m):
        return mesh(name, s.v, s.f, m, s.c)


LIB = {}


def hide(objs, name):
    """Keep source models out of the picture; only their copies are seen."""
    c = bpy.data.collections.new(name)
    for o in objs:
        for k in list(o.users_collection):
            k.objects.unlink(o)
        c.objects.link(o); o.location = (0, 0, 0)
    LIB[name] = c; return c


def paddy(kind="green", n=6, seed=1, name=None):
    """Hills of rice, each blade its own. kind: young, green, ripe, dry (dying of thirst)."""
    P = dict(young=(26, 0.42, "#3f6b1c", "#86a834", 0.9, 0), green=(44, 0.78, "#355a1c", "#6d8d33", 1.15, 0.35), ripe=(40, 0.86, "#7f8230", "#c0a04a", 1.35, 1.0), dry=(20, 0.36, "#8f7840", "#c9ad70", 1.9, 0))[kind]; R = random.Random(seed); out = []
    for i in range(n):
        b = Build(seed * 50 + i)
        for j in range(P[0]):
            a, r = R.uniform(0, TAU), 0.045 * math.sqrt(R.random()); c0, c1 = lin(P[2]), lin(P[3]); k = R.uniform(0.75, 1.25); hot = lin("#c9a052") if R.random() < (0.10 if kind != "dry" else 0.5) else c1
            b.blade((r * math.cos(a), r * math.sin(a), 0), a + R.uniform(-0.7, 0.7), P[1] * R.uniform(0.62, 1.12), 0.0042 * R.uniform(0.8, 1.25), P[4] * R.uniform(0.35, 1.25), [x * k for x in c0], [x * k for x in hot], 7, R.uniform(0.02, 0.24))
        for j in range(int(15 * P[5])):  # the ears, heavy with grain
            a, r = R.uniform(0, TAU), 0.04 * R.random(); o = Vector((math.cos(a), math.sin(a), 0)); q = o * r; lean = R.uniform(0.04, 0.16); H = P[1] * R.uniform(0.84, 1.02); stem = [q + o * lean * t * t * H + Vector((0, 0, H * t)) for t in (0, .35, .7, 1)]; gold = lin(R.choice(["#d8a53a", "#c8922c", "#e4bb58"]) if kind == "ripe" else R.choice(["#a9b04a", "#93a03c"]))
            b.tube(stem, [0.0018, 0.0016, 0.0013, 0.001], lin("#a59a48" if kind == "ripe" else "#6f8a30"), 4); p = stem[-1]; v = Vector((o.x * 0.5, o.y * 0.5, 0.85))
            for t in range(24):
                v = (v + Vector((o.x * 0.05, o.y * 0.05, -0.115))).normalized(); p = p + v * 0.0085; sd = v.orthogonal(); sd.rotate(Quaternion(v, t * 2.4)); w = 0.010 * math.sin(math.pi * min(1, 0.2 + t / 26)); b.grain(p + sd * w, v * 1.3 + sd * 0.5, 0.0052, 0.0021, [x * R.uniform(0.8, 1.2) for x in gold]); b.grain(p - sd * w * 0.8, v * 1.3 - sd * 0.5, 0.0052, 0.0021, gold)
        out.append(b.done(f"{kind}{i:02d}", mat("rice", rough=0.52, attr="col", trans=0.38)))
    return hide(out, name or kind)


def turf(kind="green", n=8, seed=4, tall=0.16, name=None):
    """Tufts of bank grass, blade by blade."""
    R = random.Random(seed); out = []; C = dict(green=("#35561a", "#86a43a"), dry=("#8d7440", "#d3b878"), wet=("#294a18", "#6c9430"))[kind]
    for i in range(n):
        b = Build(seed * 30 + i); T = tall * R.uniform(0.6, 1.4)
        for j in range(R.randint(34, 60)):
            a, r = R.uniform(0, TAU), 0.09 * math.sqrt(R.random()); k = R.uniform(0.7, 1.3); c1 = lin("#c4a860") if R.random() < 0.14 else lin(C[1]); b.blade((r * math.cos(a), r * math.sin(a), -0.01), R.uniform(0, TAU), T * R.uniform(0.4, 1.25), 0.0021 * R.uniform(0.8, 1.6), R.uniform(0.3, 1.9), [x * k for x in lin(C[0])], [x * k for x in c1], 5, R.uniform(0.02, 0.4))
        out.append(b.done(f"turf{kind}{i:02d}", mat("turf", rough=0.55, attr="col", trans=0.35)))
    return hide(out, name or "turf" + kind)


def model(name, dz=0.0, only=None, keep=1.0):
    """A scanned plant from the asset folder, as a hidden source."""
    if name in LIB:
        return LIB[name]
    had = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f"{A}/model/{name}/{name}.gltf"); new = [o for o in bpy.data.objects if o not in had]; bpy.context.view_layer.update(); ok = []
    for o in new:
        if o.type == "MESH" and (not only or any(k in o.name for k in only)):
            M = o.matrix_world.copy(); o.parent = None; o.data.transform(M); o.matrix_world = Matrix(); b = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get("co", b); b = b.reshape(-1, 3); z0 = b[:, 2].min(); foot = b[b[:, 2] < z0 + 0.04 * np.ptp(b[:, 2])].mean(0); o.data.transform(Matrix.Translation((-foot[0], -foot[1], -z0 - dz))); ok.append(o)  # it stands where its trunk meets the ground
            if keep < 1:
                q = o.modifiers.new("d", "DECIMATE"); q.ratio = keep; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier="d")
    for o in new:
        if o not in ok:
            bpy.data.objects.remove(o, do_unlink=True)
    for m in {m for o in ok for m in o.data.materials if m}:  # these grew in dry Africa: mango and jackfruit leaves are fresher, and let the sun through
        if ("leaves" in m.name or "shrub" in m.name) and not m.get("fresh"):
            m["fresh"] = 1; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
            for l in list(b.inputs["Base Color"].links):
                h = nt.nodes.new("ShaderNodeHueSaturation"); f_ = l.from_socket; h.inputs["Hue"].default_value = 0.52; h.inputs["Saturation"].default_value = 1.12; h.inputs["Value"].default_value = 2.1; nt.links.new(f_, h.inputs["Color"]); nt.links.new(h.outputs[0], b.inputs["Base Color"])
            b.inputs["Roughness"].default_value = 0.55
    return hide(ok, name)


def _nodes():
    if "scatter" in bpy.data.node_groups:
        return bpy.data.node_groups["scatter"]
    g = bpy.data.node_groups.new("scatter", "GeometryNodeTree"); I = g.interface; I.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry"); I.new_socket("Of", in_out="INPUT", socket_type="NodeSocketCollection"); I.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N = g.nodes.new; L = g.links.new; i, o = N("NodeGroupInput"), N("NodeGroupOutput"); c = N("GeometryNodeCollectionInfo"); c.inputs["Separate Children"].default_value = True; c.inputs["Reset Children"].default_value = True; L(i.outputs[1], c.inputs[0])
    p = N("GeometryNodeInstanceOnPoints"); p.inputs["Pick Instance"].default_value = True; L(i.outputs[0], p.inputs["Points"]); L(c.outputs[0], p.inputs["Instance"])
    for nm, ty, so in (("pick", "INT", "Instance Index"), ("rot", "FLOAT_VECTOR", "Rotation"), ("scl", "FLOAT_VECTOR", "Scale")):
        a = N("GeometryNodeInputNamedAttribute"); a.data_type = ty; a.inputs["Name"].default_value = nm; s = next(s for s in a.outputs if s.enabled and s.name == "Attribute")
        if nm == "rot":
            e = N("FunctionNodeEulerToRotation"); L(s, e.inputs[0]); s = e.outputs[0]
        L(s, p.inputs[so])
    L(p.outputs[0], o.inputs[0]); return g


def scatter(coll, P, scale=1.0, wind=0.0, gust=(1.0, 0.25), wave=9.0, seed=0, vary=0.22, lean=0.06, turn=None, squash=None):
    """Copies of a collection's models at points P (n, 3). wind: how far a gust bends them, in radians; the gusts run across
    the field as waves and come round again with the loop."""
    P = np.asarray(P, np.float32); n = len(P); r = np.random.default_rng(seed); me = bpy.data.meshes.new("pts"); me.vertices.add(n); me.vertices.foreach_set("co", P.ravel()); k = len(coll.objects)
    me.attributes.new("pick", "INT", "POINT").data.foreach_set("value", r.integers(0, k, n).astype(np.int32)); s = scale * r.uniform(1 - vary, 1 + vary, n); S = np.stack([s, s, s * (r.uniform(0.9, 1.1, n) if squash is None else squash)], -1); me.attributes.new("scl", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", S.astype(np.float32).ravel())
    me.attributes.new("rot", "FLOAT_VECTOR", "POINT"); o = link(bpy.data.objects.new("scatter", me)); m = o.modifiers.new("n", "NODES"); m.node_group = _nodes(); ident = next(x.identifier for x in m.node_group.interface.items_tree if x.name == "Of"); getattr(m.properties.inputs, ident).value = coll
    yaw = r.uniform(0, TAU, n) if turn is None else np.full(n, turn) + r.normal(0, 0.05, n); lx, ly = r.normal(0, lean, n), r.normal(0, lean, n); ph = r.uniform(0, 0.8, n); g = np.array(gust) / np.hypot(*gust); along = (P[:, 0] * g[0] + P[:, 1] * g[1]) / wave; cross = (P[:, 1] * g[0] - P[:, 0] * g[1]) / wave; me["n"] = n
    def go(u):
        a = TAU * u; b = wind * (0.55 + 0.45 * np.sin(TAU * along * 0.7 - 2 * a + 0.9 * np.sin(cross * 2.1 + a)) + 0.22 * np.sin(TAU * along * 2.3 - 5 * a + ph * 3) + 0.10 * np.sin(9 * a + ph * 9))
        bx, by = lx - b * g[1], ly + b * g[0]  # tilt about the world's x and y, then turned to its own heading (XYZ euler: z first here)
        c, s_ = np.cos(yaw), np.sin(yaw); R = np.stack([bx, by, yaw], -1)
        me.attributes["rot"].data.foreach_set("vector", _tilt(bx, by, yaw).astype(np.float32).ravel()); me.update_tag(); o.update_tag()
    go(0)
    if wind:
        TICKS.append(go)
    return o


def _tilt(bx, by, yaw):
    """Euler XYZ angles of: turn by yaw about z, then tip by (bx, by) about the world's axes."""
    cx, sx, cy, sy, cz, sz = np.cos(bx), np.sin(bx), np.cos(by), np.sin(by), np.cos(yaw), np.sin(yaw)
    # M = Ry(by) Rx(bx) Rz(yaw)
    m00, m10, m20 = cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz; m21, m22 = sy * sz + cy * sx * cz, cy * cx
    return np.stack([np.arctan2(m21, m22), np.arcsin(np.clip(-m20, -1, 1)), np.arctan2(m10, m00)], -1)


def field(x0, x1, y0, y1, gap=0.2, jit=0.03, seed=0, z=0.0, turn=0.0, keep=None, lane=None):
    """Rows of planted hills, a hand's width apart, in a rectangle turned by `turn`."""
    r = np.random.default_rng(seed); X, Y = np.meshgrid(np.arange(x0, x1, gap), np.arange(y0, y1, gap), indexing="ij"); x, y = X.ravel() + r.normal(0, jit, X.size), Y.ravel() + r.normal(0, jit, X.size); c, s = math.cos(turn), math.sin(turn); x, y = x * c - y * s, x * s + y * c
    P = np.stack([x, y, np.full(len(x), z) if not callable(z) else z(x, y)], -1); return P[keep(P[:, 0], P[:, 1])] if keep else P


def strew(n, x0, x1, y0, y1, z=0.0, seed=0, keep=None):
    r = np.random.default_rng(seed); x, y = r.uniform(x0, x1, n), r.uniform(y0, y1, n)
    if keep:
        k = keep(x, y); x, y = x[k], y[k]
    return np.stack([x, y, z(x, y) if callable(z) else np.full(len(x), z)], -1)


# ---------------------------------------------------------------- palms, bananas
def frond(b, p, az, up, L, kind, R, droop=1.0):
    """One palm leaf. coconut: a long feather; tal (palmyra): a round fan on a stalk."""
    out = Vector((math.cos(az), math.sin(az), 0)); side = Vector((-math.sin(az), math.cos(az), 0)); g0, g1 = lin("#3c5c1e"), lin("#8ea040"); old = clamp((0.25 - up) * 1.2); mixc = lambda c: [lerp(x, y, old) for x, y in zip(c, lin("#a98a4a"))]
    if kind == "coconut":
        q, a, pts = Vector(p), up, []; n = 34
        for i in range(n):
            t = i / (n - 1); pts.append((q.copy(), a)); a -= droop * (0.028 + 0.055 * t); q = q + (out * math.cos(a) + Vector((0, 0, math.sin(a)))) * L / n
        b.tube([x for x, _ in pts[::3]], [0.032 * (1 - i / 13) + 0.004 for i in range(len(pts[::3]))], mixc(lin("#8a9440")), 5)
        for i in range(4, n):
            t = i / (n - 1); q, a = pts[i]; d = out * math.cos(a) + Vector((0, 0, math.sin(a))); ll = L * 0.27 * math.sin(math.pi * (0.16 + 0.80 * t)) ** 0.7
            for s in (-1, 1):
                for j in (0, 0.5):
                    e = (side * s * 0.92 + d * 0.62 + Vector((0, 0, R.uniform(-0.1, 0.2)))).normalized(); w = 0.017; r0 = q + d * (L / n * j); k = R.uniform(0.75, 1.2); wd = d * w; m1 = r0 + e * ll * 0.5 + Vector((0, 0, -0.06 * ll)); tp = r0 + e * ll * 0.93 + Vector((0, 0, -0.42 * ll * droop)); v = len(b.v); b.v += [r0 - wd * 0.5, r0 + wd * 0.5, m1 - wd, m1 + wd, tp]; c = [x * k for x in mixc(g0)]; b.c += [c, c, [x * k for x in mixc(g1)], [x * k for x in mixc(g1)], [x * k for x in mixc(g1)]]; b.f += [(v, v + 1, v + 3, v + 2), (v + 2, v + 3, v + 4)]
    else:
        st = L * 0.52; d = out * math.cos(up) + Vector((0, 0, math.sin(up))); h = Vector(p) + d * st + Vector((0, 0, -0.10 * old)); b.tube([Vector(p), Vector(p) + d * st * 0.5 + Vector((0, 0, 0.03)), h], [0.03, 0.022, 0.018], mixc(lin("#7f8a3a")), 5); nn = 46; F = L * 0.62; nor = d.cross(side).normalized()
        for i in range(nn):
            th = lerp(-2.45, 2.45, i / (nn - 1)); e = (d * math.cos(th) + side * math.sin(th)); l = F * R.uniform(0.92, 1.05) * (0.80 + 0.20 * math.cos(th / 2)); fold = nor * (0.024 if i % 2 else -0.024); t = Vector((-e.y, e.x, 0)).normalized() if abs(e.z) < 0.98 else side; tt = (side * math.cos(th) - d * math.sin(th)) * F * 0.055; k = R.uniform(0.75, 1.2); v = len(b.v); sag = Vector((0, 0, -0.16 * l * (0.4 + old)))
            b.v += [h, h + e * l * 0.62 - tt * 0.62 + fold, h + e * l * 0.62 + tt * 0.62 - fold, h + e * l + sag]; c, c2 = [x * k for x in mixc(g0)], [x * k for x in mixc(g1)]; b.c += [c, c, c2, c2]; b.f += [(v, v + 1, v + 2), (v + 1, v + 3, v + 2)]


def palm(kind, H, seed=0, lean=0.0):
    """A whole palm: ringed trunk, crown, fruit. The leaves are in few groups that stir on their own in the wind."""
    R = random.Random(seed); az = R.uniform(0, TAU); L = 3.3 if kind == "coconut" else 1.75; e = link(bpy.data.objects.new(f"{kind} palm", None)); b = Build(seed); n = 90; P, W = [], []
    for i in range(n):
        t = i / (n - 1); P.append(Vector((math.cos(az) * lean * H * t * t, math.sin(az) * lean * H * t * t, H * t))); W.append((lerp(0.17, 0.115, t) if kind == "coconut" else 0.20 + 0.05 * math.sin(t * 5)) * (1 + 0.35 * (1 - t) ** 14) * (1 + 0.035 * (i % 2)))
    v, f = tube_vf(P, W, 18); mesh("trunk", v, f, pbr("palm_bark", 1.1, (0.95, 0.92, 0.88) if kind == "coconut" else (0.55, 0.53, 0.52)), parent=e); top = P[-1]; ng = 5; G = []
    N = 26 if kind == "coconut" else 34
    for g in range(ng):
        b = Build(seed * 9 + g)
        for i in range(g, N, ng):
            t = i / N; frond(b, top + Vector((0, 0, 0.12 * (1 - t))), i * 2.39996 + R.uniform(-.15, .15), lerp(1.35, -0.55 if kind == "coconut" else -0.95, t ** 0.9), L * R.uniform(0.85, 1.1), kind, R)
        b.v = [q - top for q in b.v]
        o = b.done("crown", mat("palm leaf", rough=0.42, attr="col", trans=0.30)); o.parent = e; o.location = top; G.append((o, R.uniform(0, TAU)))
    for i in range(9 if kind == "coconut" else 12):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.115 if kind == "coconut" else 0.085); o = bpy.context.object; o.data.shade_smooth(); a = i * 2.4; o.location = top + Vector((math.cos(a) * 0.22, math.sin(a) * 0.22, -0.18 - 0.05 * (i % 3))); o.scale.z = 1.18; o.data.materials.append(mat("coconut", "#6f7d2c", 0.35) if kind == "coconut" else mat("tal", "#2b1a18", 0.4)); o.parent = e
    def go(u):
        for i, (o, p) in enumerate(G):
            a = TAU * u; o.rotation_euler = (0.030 * math.sin(2 * a + p), 0.045 + 0.040 * math.sin(a * 2 + p + 1) + 0.012 * math.sin(5 * a + p), 0.05 * math.sin(a + p) + 0.012 * math.sin(4 * a + p))
        e.rotation_euler.y = 0.006 * math.sin(TAU * u)
    TICKS.append(go); go(0); return e


def banana(seed=0, H=2.6):
    R = random.Random(seed); e = link(bpy.data.objects.new("banana", None)); b = Build(seed); b.tube([(0, 0, 0), (0.02, 0, H * 0.5), (0.05, 0, H)], [0.13, 0.11, 0.07], lin("#8a8a4c"), 12)
    for i in range(9):
        az = i * 2.4 + R.uniform(-.3, .3); up = lerp(1.35, 0.35, i / 8); L = R.uniform(1.6, 2.3); out = Vector((math.cos(az), math.sin(az), 0)); side = Vector((-math.sin(az), math.cos(az), 0)); q = Vector((0.05, 0, H - 0.05)); a = up; k = R.uniform(0.8, 1.2); v = len(b.v); n = 22
        for j in range(n + 1):
            t = j / n; w = 0.27 * math.sin(math.pi * clamp((t - 0.14) / 0.86) ** 0.75) ** 0.6 if t > 0.14 else 0.012; w = max(w, 0.012) * (1 - 0.35 * (R.random() < 0.25)); vee = Vector((0, 0, 0.28 * w)); c = [x * k for x in lin("#3c6120" if j % 2 else "#476f26")]; b.v += [q - side * w + vee, q, q + side * w + vee]; b.c += [c, lin("#a9b85a"), c]
            if j:
                m = v + 3 * j; b.f += [(m - 3, m - 2, m + 1, m), (m - 2, m - 1, m + 2, m + 1)]
            q = q + (out * math.cos(a) + Vector((0, 0, math.sin(a)))) * L / n; a -= 0.055 + 0.05 * t
    o = b.done("banana leaves", mat("banana leaf", rough=0.35, attr="col", trans=0.35)); o.parent = e
    TICKS.append(lambda u, s=R.uniform(0, TAU): setattr(e, "rotation_euler", (0.018 * math.sin(TAU * 2 * u + s), 0.025 * math.sin(TAU * u + s), 0))); return e


# ---------------------------------------------------------------- houses, boats
def box(name, size, loc, m, parent=None, rot=0, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = name; o.data.transform(Matrix.Diagonal((*size, 1))); o.location = loc; o.rotation_euler[2] = rot; o.data.materials.append(m); o.parent = parent
    if bevel:
        q = o.modifiers.new("b", "BEVEL"); q.width = bevel; q.segments = 2
    return o


def tin(w, l, pitch, m, parent, z, over=0.35):
    """A roof of corrugated sheets, two slopes, with ridge capping."""
    run = l / 2 + over; rise = run * math.tan(pitch); nx = int((w + 2 * over) / 0.019); v, f = [], []
    for s in (-1, 1):
        b = len(v)
        for i in range(nx + 1):
            x = -w / 2 - over + i * 0.019; h = 0.011 * math.sin(i * TAU / 4)
            for j in range(7):
                t = j / 6; v.append((x, s * run * t, z + rise * (1 - t) + h + (0.012 if j % 3 == 0 else 0)))
        for i in range(nx):
            for j in range(6):
                k = b + i * 7 + j; f.append((k, k + 1, k + 8, k + 7) if s > 0 else (k, k + 7, k + 8, k + 1))
    mesh("tin roof", v, f, m, parent=parent); c, g = tube_vf([(-w / 2 - over, 0, z + rise + 0.01), (w / 2 + over, 0, z + rise + 0.01)], [0.06, 0.06], 10); mesh("ridge", c, g, m, parent=parent); return rise


def house(w=6.0, l=4.2, h=2.3, roof="tin", wall="bamboo_wall", seed=0, porch=True, tint=(1, 1, 1)):
    """A village home on its earth plinth: walls, posts, door, windows, a tin or straw roof."""
    e = link(bpy.data.objects.new("house", None)); R = random.Random(seed); W = pbr(wall, 1.6, tint, key="obj"); mud = pbr("brown_mud_03", 2.0, (1.0, 0.93, 0.82), key="obj"); wood = mat("post", "#5a4028", 0.75)
    box("plinth", (w + 1.2, l + (2.2 if porch else 1.0), 0.45), (0, -0.4 if porch else 0, 0.22), mud, e, bevel=0.08)
    for a, b, c, d in ((w, 0.08, 0, l / 2), (w, 0.08, 0, -l / 2), (0.08, l, w / 2, 0), (0.08, l, -w / 2, 0)):
        box("wall", (a, b, h), (c, d, 0.45 + h / 2), W, e)
    dark = mat("dark", "#0b0806", 0.9); door = pbr("wood_planks_dirt", 1.2, (0.35, 0.5, 0.48), key="obj"); y = -l / 2 - 0.045; box("doorway", (0.95, 0.03, 1.85), (0.2, y, 1.38), dark, e); box("door", (0.46, 0.05, 1.83), (-0.28, y - 0.22, 1.38), door, e, rot=1.15)
    for x in (-w * 0.32, w * 0.34):
        box("window", (0.75, 0.03, 0.75), (x, y, 1.65), dark, e)
        for i in range(5):
            box("bar", (0.018, 0.02, 0.75), (x - 0.3 + i * 0.15, y - 0.02, 1.65), wood, e)
        for s in (-1, 1):
            box("shutter", (0.38, 0.035, 0.78), (x + s * 0.55, y - 0.06, 1.65), door, e, rot=s * 0.35)
    pitch = D(28 if roof == "tin" else 36); z = 0.45 + h
    if roof == "tin":
        rise = tin(w, l, pitch, pbr("rusty_corrugated_iron", 2.6, (0.95, 0.92, 0.9), rough=0.42, bump=0.15, key="obj"), e, z - 0.08)
        rise = (l / 2) * math.tan(pitch)
    else:
        b = Build(seed); rise = (l / 2 + 0.45) * math.tan(pitch)
        for i in range(15000):  # straw laid in courses
            s = R.choice((-1, 1)); t = R.random(); x = R.uniform(-w / 2 - 0.45, w / 2 + 0.45); yy = s * (l / 2 + 0.55) * t; zz = z - 0.12 + rise * (1 - t) + 0.10 * R.random(); d = Vector((R.uniform(-.12, .12), s * math.cos(pitch), -math.sin(pitch) + R.uniform(-.02, .10))); k = R.uniform(0.55, 1.15); c = [q * k for q in lin(R.choice(["#a08250", "#8a7044", "#b89a62"]))]; v = len(b.v); p = Vector((x, yy, zz)); n = Vector((0.006, 0, 0)); q = p + d * R.uniform(0.35, 0.6); b.v += [p - n, p + n, q + n, q - n]; b.c += [c] * 4; b.f.append((v, v + 1, v + 2, v + 3))
        b.done("thatch", mat("straw", rough=0.8, attr="col")).parent = e
        for s in (-1, 1):
            v = [(-w / 2 - 0.4, 0, z + rise - 0.12), (w / 2 + 0.4, 0, z + rise - 0.12), (w / 2 + 0.4, s * (l / 2 + 0.5), z - 0.12), (-w / 2 - 0.4, s * (l / 2 + 0.5), z - 0.12)]; mesh("under", v, [(0, 1, 2, 3)], pbr("thatch_roof_angled", 2.0, (0.8, 0.75, 0.7)), parent=e)
    for s in (-1, 1):
        mesh("gable", [(s * w / 2, -l / 2, z), (s * w / 2, l / 2, z), (s * w / 2, 0, z + (l / 2) * math.tan(pitch))], [(0, 1, 2)], W, parent=e, smooth_=False)
    if porch:
        for i in range(4):
            x = lerp(-w / 2, w / 2, i / 3); v, f = tube_vf([(x, -l / 2 - 1.15, 0.4), (x + 0.02, -l / 2 - 1.15, 2.2)], [0.055, 0.045], 8); mesh("post", v, f, wood, parent=e)
        v = [(-w / 2 - 0.35, -l / 2 + 0.1, z - 0.05), (w / 2 + 0.35, -l / 2 + 0.1, z - 0.05), (w / 2 + 0.35, -l / 2 - 1.5, z - 0.62), (-w / 2 - 0.35, -l / 2 - 1.5, z - 0.62)]; o = mesh("porch roof", v, [(0, 1, 2, 3)], pbr("rusty_corrugated_iron", 2.6, (0.95, 0.92, 0.9), rough=0.42, bump=0.15, key="obj") if roof == "tin" else pbr("thatch_roof_angled", 2.0, (0.85, 0.8, 0.72)), parent=e, smooth_=False); q = o.modifiers.new("t", "SOLIDIFY"); q.thickness = 0.03 if roof == "tin" else 0.14
    return e


def nouka(L=6.6, W=1.25, hood=True, col=(0.42, 0.34, 0.28), rock=1.0, phase=0.0):
    """A country boat: tarred planks, high curved ends, a rounded bamboo hood (ছই). Bow toward +X."""
    e = link(bpy.data.objects.new("nouka", None)); g = link(bpy.data.objects.new("hull", None), e); n, m = 44, 17; v, f = [], []
    sheer = lambda t: 0.30 + 0.62 * abs(t) ** 2.6 + 0.12 * max(0, t) ** 3; beam = lambda t: W / 2 * (1 - abs(t) ** 2.3) ** 0.72 + 0.02; keel = lambda t: -0.16 + 0.62 * abs(t) ** 3.2
    for k in (1.0, 0.90):
        for i in range(n + 1):
            t = i / n * 2 - 1
            for j in range(m):
                a = lerp(-1, 1, j / (m - 1)); s = math.copysign(abs(a) ** 0.62, a); zz = lerp(keel(t) + (0.05 if k < 1 else 0), sheer(t), abs(a) ** 2.1); clink = 0.010 * ((j * 2) % 3 == 0); v.append((t * L / 2 * (1 if k == 1 else 0.985), s * beam(t) * k + clink * s, zz))
    q = (n + 1) * m
    for i in range(n):
        for j in range(m - 1):
            a = i * m + j; f.append((a, a + 1, a + m + 1, a + m)); a += q; f.append((a, a + m, a + m + 1, a + 1))
        for j in (0, m - 1):
            a = i * m + j; f.append((a, a + m, a + m + q, a + q))
    mesh("planks", v, f, pbr("wood_planks_dirt", 1.3, col, key="obj"), parent=g)
    for s in (-1, 1):
        P = [((i / 30 * 2 - 1) * L / 2, s * (beam(i / 30 * 2 - 1) + 0.012), sheer(i / 30 * 2 - 1) + 0.01) for i in range(31)]; c, h = tube_vf(P, [0.026] * 31, 6); mesh("gunwale", c, h, mat("rail", "#6d4a28", 0.6), parent=g)
    for t in (-0.62, -0.25, 0.30, 0.62):
        box("thwart", (0.16, beam(t) * 1.9, 0.035), (t * L / 2, 0, sheer(t) - 0.05), pbr("wood_planks_dirt", 1.0, (0.7, 0.58, 0.45), key="obj"), g)
    if hood:
        v, f = [], []; x0, x1, na, nb = -0.23 * L, 0.14 * L, 26, 24
        for k in (1.0, 0.95):
            for i in range(nb + 1):
                t = lerp(x0, x1, i / nb) / (L / 2); b = beam(t) * 1.02
                for j in range(na + 1):
                    a = math.pi * j / na; v.append((t * L / 2, math.cos(a) * b * k, sheer(t) + max(0, math.sin(a)) ** 0.85 * 0.80 * k + 0.006 * math.sin(i * 2.6)))
        q = (nb + 1) * (na + 1)
        for i in range(nb):
            for j in range(na):
                a = i * (na + 1) + j; f += [(a, a + na + 1, a + na + 2, a + 1), (a + q, a + q + 1, a + q + na + 2, a + q + na + 1)]
        mesh("hood", v, f, pbr("bamboo_wall", 0.8, (0.80, 0.68, 0.5), key="obj"), parent=g)
        for i in range(6):
            t = lerp(x0, x1, i / 5) / (L / 2); b = beam(t) * 1.03; c, h = tube_vf([(t * L / 2, math.cos(math.pi * j / 20) * b, sheer(t) + max(0, math.sin(math.pi * j / 20)) ** 0.85 * 0.815) for j in range(21)], [0.014] * 21, 6); mesh("rib", c, h, mat("cane", "#b08a4c", 0.55), parent=g)
    def go(u):
        a = TAU * u + phase; g.location.z = 0.018 * rock * math.sin(2 * a); g.rotation_euler = (0.028 * rock * math.sin(a * 2 + 1), 0.012 * rock * math.sin(a + 0.6), 0.012 * math.sin(a))
    TICKS.append(go); go(0); return e, g


# ---------------------------------------------------------------- birds
def bird(kind="egret", span=0.95, seed=0):
    """A bird on the wing, feather by feather: egret (white), kite (brown), swallow."""
    C = dict(egret=("#f4f2ea", "#f4f2ea", "#d9a520"), chil=("#5a4028", "#2f2118", "#2b2620"), heron=("#8d979c", "#39424a", "#c99a30"))[kind]; e = link(bpy.data.objects.new(kind, None)); R = random.Random(seed); m = mat("feather", rough=0.6, attr="col", trans=0.25); S = span / 0.95
    b = Build(); long = kind != "chil"; prof = [(-0.20, .006, 0), (-0.14, .022, 0), (-0.05, .046, 0), (0.05, .050, -.004), (0.13, .030, .006)] + ([(0.17, .019, .03), (0.195, .017, .02), (0.215, .021, .024), (0.245, .013, .02), (0.26, .006, .016)] if long else [(0.17, .029, .01), (0.21, .026, .006), (0.235, .010, -.002)])
    b.tube([(x * S, 0, z * S) for x, r, z in prof], [r * S for x, r, z in prof], lin(C[0]), 14); b.tube([(prof[-2][0] * S, 0, prof[-2][2] * S), ((prof[-1][0] + (0.075 if long else 0.02)) * S, 0, (prof[-1][2] - 0.012) * S)], [0.007 * S, 0.0012 * S], lin(C[2]), 6)
    if long:
        for s in (-1, 1):
            b.tube([(-0.12 * S, 0.012 * s * S, -0.02 * S), (-0.36 * S, 0.010 * s * S, -0.012 * S), (-0.41 * S, 0.010 * s * S, -0.02 * S)], [0.005 * S, 0.004 * S, 0.002 * S], lin("#23201c"), 5)
    def quill(b, p, d, L, w, c, n):
        d = Vector(d).normalized(); sd = d.cross(Vector((0, 0, 1))).normalized(); v = len(b.v); k = R.uniform(0.86, 1.08); c = [q * k for q in lin(c)]
        for i in range(6):
            t = i / 5; ww = w * math.sin(math.pi * min(1, 0.22 + 0.72 * t)) ** 0.6 * (1 if i < 5 else 0.3); q = Vector(p) + d * L * t + Vector((0, 0, n * 0.0016 - 0.02 * L * t * t)); b.v += [q - sd * ww, q + sd * ww]; b.c += [c, c]
            if i:
                a = v + 2 * i; b.f.append((a - 2, a - 1, a + 1, a))
    for i in range(9):
        a = (i - 4) * (0.09 if long else 0.13); quill(b, (-0.15 * S, 0, 0), (-math.cos(a), math.sin(a), 0), (0.12 if long else 0.19) * S, 0.017 * S, C[1], i)
    b.done("bird body", m).parent = e; W = []
    for s in (-1, 1):
        ia, oa = Build(), Build(); A_, H_ = 0.19 * S, 0.28 * S
        for i in range(12):
            t = i / 11; quill(ia, ((0.055 - 0.02 * t) * S, s * (0.02 * S + A_ * t), 0), (-1, s * 0.12 * t, 0), 0.155 * S, 0.018 * S, C[1], i)
        for i in range(12):
            t = i / 11; a = lerp(1.52, 0.10, t ** 1.1); quill(oa, ((0.035 + 0.012 * math.sin(t * 3) - 0.015 * t) * S, s * H_ * 0.42 * t, 0), (-math.sin(a), s * math.cos(a), 0), lerp(0.155, 0.23, math.sin(t * 2.2)) * S, (0.017 if long else 0.020) * S, C[1], i)
        for bb, l0, l1 in ((ia, 0.0, A_), (oa, 0.0, H_ * 0.55)):  # small feathers over the arm
            for r_, x_ in ((0, 0.0), (1, 0.022)):
                for i in range(16):
                    quill(bb, ((0.062 - x_) * S, s * (0.015 * S + l1 * i / 15), 0.004 * S), (-1, s * 0.15, 0), 0.062 * S, 0.014 * S, C[0], 20 + i % 3 + r_)
        ia.tube([(0.058 * S, 0, 0), (0.068 * S, s * A_ * 0.5, 0.003), (0.052 * S, s * (A_ + 0.02 * S), 0)], [0.017 * S, 0.012 * S, 0.009 * S], lin(C[0]), 8); oa.tube([(0.045 * S, 0, 0), (0.048 * S, s * H_ * 0.4, 0), (0.02 * S, s * H_ * 0.6, 0)], [0.010 * S, 0.008 * S, 0.003 * S], lin(C[0]), 8)
        i_ = ia.done("arm", m); i_.parent = e; o_ = oa.done("hand", m); o_.parent = i_; o_.location = (0, s * (A_ + 0.02 * S), 0); W.append((s, i_, o_))
    def flap(ph, amp=1.0):
        a = TAU * ph; up = math.sin(a) * 0.62 * amp + 0.10
        for s, i_, o_ in W:
            i_.rotation_euler = (s * up, 0.10 * math.cos(a) * amp, 0); o_.rotation_euler = (s * (0.55 * math.sin(a - 0.95) * amp - 0.12), 0.18 * math.cos(a - 0.6) * amp, -s * 0.30 * max(0, math.cos(a)) * amp)
    e["span"] = span; return e, flap


def flock(kind, n, start_, step, beats, spread=2.0, seed=0, span=0.95, edge=None):
    """Birds crossing during the loop. edge: half the picture's width where they fly, so that the first comes in and the last
    has left outside it, and the loop has no jump."""
    R = random.Random(seed); B = []
    if edge:
        start_ = (-edge - 1, *start_[1:]); step = (2 * edge + 2.5 + (n // 2) * spread * 0.8, *step[1:])
    d = Vector(step)
    for i in range(n):
        e, fl = bird(kind, span * R.uniform(0.9, 1.1), seed + i); k = (i + 1) // 2 * (1 if i % 2 else -1); B.append((e, fl, Vector(start_) + Vector((-abs(k) * spread * 0.8 * (1 if d.x > 0 else -1), k * spread * 0.7, R.uniform(-.4, .4))) + Vector([R.uniform(-.4, .4) for _ in range(3)]), R.random(), beats + R.choice((0, 0, 1))))
    def go(u):
        for e, fl, p, ph, b in B:
            e.location = p + d * u + Vector((0, 0, 0.12 * math.sin(TAU * (2 * u + ph)))); e.rotation_euler = (0.06 * math.sin(TAU * (u + ph)), -0.04, math.atan2(d.y, d.x)); fl(b * u + ph)
    TICKS.append(go); go(0)


# ---------------------------------------------------------------- rain
def rain(cam, n=2600, depth=(1.2, 26), speed=9, slant=0.16, seed=0, fall=3, width=0.0011):
    """Drops in the air before the camera, drawn as the streak a shutter leaves; each falls a whole number of times a loop."""
    r = np.random.default_rng(seed); z = depth[0] * (depth[1] / depth[0]) ** r.random(n); hx = 0.5 * 36 / cam.data.lens * 1.3; x = r.uniform(-hx, hx, n) * z; H = 1.9 * hx * z + 1.2; y0 = r.random(n); L = 0.24 * r.uniform(0.6, 1.3, n); k = r.integers(fall, fall + 2, n); w = width * (0.6 + z * 0.16)
    me = bpy.data.meshes.new("rain"); me.vertices.add(n * 4); f = np.arange(n * 4, dtype=np.int32); me.loops.add(n * 4); me.loops.foreach_set("vertex_index", f); me.polygons.add(n); me.polygons.foreach_set("loop_start", np.arange(n, dtype=np.int32) * 4)
    m = bpy.data.materials.new("drop"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o_ = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission"); t = nt.nodes.new("ShaderNodeBsdfTransparent"); x_ = nt.nodes.new("ShaderNodeMixShader"); e.inputs[0].default_value = (0.80, 0.88, 0.95, 1); e.inputs[1].default_value = 0.85; x_.inputs[0].default_value = 0.22; nt.links.new(t.outputs[0], x_.inputs[1]); nt.links.new(e.outputs[0], x_.inputs[2]); nt.links.new(x_.outputs[0], o_.inputs[0]); me.materials.append(m)
    o = bpy.data.objects.new("rain", me); o.parent = cam; sc = bpy.context.scene; rs = bpy.data.scenes.new("rain"); rs.collection.objects.link(o); rs.collection.objects.link(cam); rs.camera = cam
    wd = bpy.data.worlds.new("night"); wd.use_nodes = True; wd.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1); rs.world = wd; a, b = rs.render, sc.render; a.engine = "CYCLES"; a.resolution_x, a.resolution_y = b.resolution_x, b.resolution_y; rs.cycles.device = "GPU"; rs.cycles.samples = 12; rs.cycles.use_denoising = False; rs.cycles.max_bounces = 0; rs.cycles.transparent_max_bounces = 16; a.use_persistent_data = True
    def go(u):
        y = H / 2 - ((y0 + k * u) % 1) * H; xx = x + slant * (H / 2 - y) * 0.5; P = np.empty((n, 4, 3), np.float32); P[:, :, 2] = -z[:, None]; P[:, 0, 0], P[:, 1, 0], P[:, 2, 0], P[:, 3, 0] = xx - w, xx + w, xx + w - slant * L, xx - w - slant * L; P[:, 0, 1] = P[:, 1, 1] = y; P[:, 2, 1] = P[:, 3, 1] = y + L; me.vertices.foreach_set("co", P.ravel()); me.update()
    go(0); me.update(calc_edges=True); TICKS.append(go); return o


def rings(area, n=260, z=0.0, seed=0, size=0.16, keep=None):
    """Where a drop hits the water: a ring that opens and dies, and a small crown of splash."""
    r = np.random.default_rng(seed); x, y = r.uniform(area[0], area[1], n), r.uniform(area[2], area[3], n)
    if keep:
        k_ = keep(x, y); x, y = x[k_], y[k_]; n = len(x)
    seg = 28; v, f = [], []
    for rad, h in ((0.88, 0.0), (0.94, 0.05), (1.0, 0.0)):
        v += [(math.cos(i * TAU / seg) * rad, math.sin(i * TAU / seg) * rad, h) for i in range(seg)]
    for a in range(2):
        f += [(a * seg + i, a * seg + (i + 1) % seg, (a + 1) * seg + (i + 1) % seg, (a + 1) * seg + i) for i in range(seg)]
    w = bpy.data.materials.new("ring"); w.use_nodes = True; b = w.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (0.26, 0.27, 0.24, 1); b.inputs["Roughness"].default_value = 0.10; b.inputs["Alpha"].default_value = 0.42
    ring = mesh("ring", v, f, w); B = Build(1)
    for i in range(9):
        a = i * TAU / 9; B.tube([(0.05 * math.cos(a), 0.05 * math.sin(a), 0), (0.11 * math.cos(a), 0.11 * math.sin(a), 0.34)], [0.012, 0.004], (0.8, 0.86, 0.9), 4)
    cr = B.done("crown", mat("splash", "#dfe9ee", 0.1)); P = np.stack([x, y, np.full(n, z + 0.004)], -1); ph = r.random(n); k = r.integers(4, 7, n); G = [scatter(hide([q], q.name + "c"), P, 1, vary=0, lean=0, seed=seed) for q in (ring, cr)]
    def go(u):
        t = (ph + k * u) % 1
        for i, o in enumerate(G):
            s = size * (0.12 + 1.0 * t ** 0.6) if i == 0 else size * np.where(t < 0.16, 0.9, 0.0001); h = s * (1 - t) ** 1.5 * 0.7 if i == 0 else s * np.sin(np.clip(t / 0.16, 0, 1) * math.pi); o.data.attributes["scl"].data.foreach_set("vector", np.stack([s, s, np.maximum(h, 1e-4)], -1).astype(np.float32).ravel()); o.data.update_tag(); o.update_tag()
    go(0); TICKS.append(go)


# ---------------------------------------------------------------- the cow and the people
def cow(at, heading=0.0, act="graze", seed=0, scale=0.86, coat="red", hair=0.3):
    """The cow from cow.py. act: graze (head down, tearing grass) or stand (chewing, looking about). hair: the share of its
    strands to keep, each a little thicker for it: from five metres on nobody can tell, and a frame takes a fraction of the time."""
    with bpy.data.libraries.load(f"{CACHE}/cow_{coat}.blend") as (a, b):
        b.objects = [n for n in a.objects]
    e = link(bpy.data.objects.new("cow root", None)); e.location = at; e.rotation_euler[2] = heading; e.scale = (scale,) * 3; O = [o for o in b.objects if o and o.type in ("MESH", "CURVES")]; S = []; R = random.Random(seed); p0 = R.uniform(0, TAU)
    for o in O:
        if o.type == "CURVES" and hair < 1 and len(o.data.curves) > 4000:
            o.data.remove_curves(indices=np.nonzero(np.random.default_rng(seed).random(len(o.data.curves)) > hair)[0].tolist()); q = o.data.attributes.get("radius")
            if q:
                v = np.empty(len(q.data), np.float32); q.data.foreach_get("value", v); q.data.foreach_set("value", v * hair ** -0.5)
        link(o, e); o.matrix_parent_inverse = Matrix(); at_ = o.data.attributes["position"].data if o.type == "CURVES" else o.data.vertices; key = "vector" if o.type == "CURVES" else "co"; n = len(at_); M = np.array(o.matrix_basis, np.float32); o.matrix_basis = Matrix(); c = np.empty(n * 3, np.float32); at_.foreach_get(key, c); c = (c.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]).ravel(); S.append((o, at_, key, c.reshape(-1, 3).copy(), "tail" in o.name, ("ear" in o.name) * (1 if o.name[-1:] == "L" or ".L" in o.name else -1)))
    def bend(p, piv, w, ang):
        """Turn points about a crosswise axis through piv, each by its own share w."""
        q = p - piv; a = ang * w; c, s = np.cos(a), np.sin(a); return np.stack([piv[0] + q[:, 0] * c + q[:, 2] * s, p[:, 1], piv[2] - q[:, 0] * s + q[:, 2] * c], -1)
    W = []
    for o, a_, key, c, *_ in S:  # each point's share of every movement, worked out once at rest
        x, y, z = c.T; W.append(dict(tail=ss(0.76, 0.56, z) * (1.0 if "switch" in o.name else ss(0.065, 0.035, np.abs(y)) * ss(-1.06, -1.11, x) * (z > 0.36)), neck=ss(0.40, 0.84, x + 0.30 * (z - 1.05)) * ss(0.62, 0.82, z), head=ss(0.76, 0.90, x) * ss(0.84, 0.94, z), ear=ss(0.115, 0.17, np.abs(y)) * ss(0.70, 0.76, x) * ss(1.12, 1.2, z), side=np.sign(y), rib=ss(-0.75, -0.45, x) * ss(0.25, 0.0, x) * ss(0.55, 0.8, z)))
    def go(u):
        t = TAU * u; down = 1.0 if act == "graze" else 0.0; tear = (0.5 + 0.5 * math.sin(3 * t + p0)) ** 3; look = 0.0 if down else 0.26 * math.sin(t + p0); nod = 0.05 * math.sin(2 * t + p0) + 0.05 * tear * down; br = 0.012 * math.sin(4 * t + p0)
        sw = 0.42 * math.sin(2 * t + p0) + 0.16 * math.sin(4 * t); fl = (max(0, math.sin(5 * t + p0)) ** 6 * 0.6, max(0, math.sin(4 * t + 2 + p0)) ** 6 * 0.6)
        for (o, a_, key, c, *_), w in zip(S, W):
            p = c.copy(); L = np.clip((0.76 - c[:, 2]) / 0.7, 0, 1.2); an = w["tail"] * (sw + 0.35 * L * math.sin(2 * t + p0 - 1.3)); y, z = p[:, 1].copy(), p[:, 2] - 0.76; p[:, 1] = y * np.cos(an) - z * np.sin(an); p[:, 2] = 0.76 + y * np.sin(an) + z * np.cos(an)  # the free half of the tail swings; above it lies against the rump
            f = w["ear"] * np.where(w["side"] > 0, fl[0], fl[1]); p[:, 2] += f * 0.05 - f * 0.25 * (np.abs(c[:, 1]) - 0.12); p[:, 0] -= f * 0.05; p[:, 1] *= 1 + br * w["rib"]
            p = bend(p, np.array([0.84, 0, 1.24]), w["head"], -0.12 * down + 0.12 * tear * down); p[:, 0] += 0.17 * down * w["neck"]; p = bend(p, np.array([0.46, 0, 1.05]), w["neck"], 1.24 * down + nod)  # a grazing neck reaches out as it goes down
            if look:
                q = p - np.array([0.50, 0, 0]); an = look * w["neck"]; x, y = q[:, 0].copy(), q[:, 1].copy(); p[:, 0] = 0.50 + x * np.cos(an) - y * np.sin(an); p[:, 1] = x * np.sin(an) + y * np.cos(an)
            a_.foreach_set(key, p.astype(np.float32).ravel()); o.data.update_tag()
            if o.type == "MESH":
                o.data.update()
    TICKS.append(go); go(0); return e


def woven(m):
    """Cloth that is cloth: the soft creases of wear and the thread itself, fixed to the garment so that they move with it."""
    m["woven"] = 1; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); N = nt.nodes.new; L = nt.links.new; a = N("ShaderNodeAttribute"); a.attribute_name = "rest"
    s = N("ShaderNodeMapping"); s.inputs["Scale"].default_value = (1.0, 1.0, 0.45); s.inputs["Rotation"].default_value = (0.3, 0.5, 0); L(a.outputs["Vector"], s.inputs[0]); w = N("ShaderNodeTexNoise"); w.inputs["Scale"].default_value = 13; w.inputs["Detail"].default_value = 3; w.inputs["Distortion"].default_value = 1.1; L(s.outputs[0], w.inputs["Vector"])
    t = N("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 900; L(a.outputs["Vector"], t.inputs["Vector"]); p = N("ShaderNodeBump"); p.inputs["Strength"].default_value = 0.55; p.inputs["Distance"].default_value = 0.022; L(w.outputs[0], p.inputs["Height"]); q = N("ShaderNodeBump"); q.inputs["Strength"].default_value = 0.25; q.inputs["Distance"].default_value = 0.0012; L(t.outputs[0], q.inputs["Height"]); L(p.outputs[0], q.inputs["Normal"])
    for l in list(b.inputs["Normal"].links):
        L(l.from_socket, p.inputs["Normal"])
    L(q.outputs[0], b.inputs["Normal"]); b.inputs["Roughness"].default_value = 0.88; b.inputs["Sheen Weight"].default_value = 0.25


def shock(o, c, e, count):
    """Short hair, strand by strand, over the modelled cap; it turns with the head."""
    q = o.data; q.calc_loop_triangles(); t = np.empty(len(q.loop_triangles) * 3, np.int32); q.loop_triangles.foreach_get("vertices", t); t = t.reshape(-1, 3); nn = np.cross(c[t[:, 1]] - c[t[:, 0]], c[t[:, 2]] - c[t[:, 0]]); A = np.linalg.norm(nn, axis=1); nn /= A[:, None] + 1e-9; mid = c.mean(0); nn *= np.sign((nn * (c[t[:, 0]] - mid)).sum(1))[:, None]
    r = np.random.default_rng(3); i = r.choice(len(t), count, p=A / A.sum()); u, v = r.random(count), r.random(count); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; w = np.c_[1 - u - v, u, v][:, :, None]; root = (c[t[i]] * w).sum(1); n = nn[i]
    comb = np.array([0.55, -0.45, -0.75]) + r.normal(0, 0.16, (count, 3)); comb -= n * (comb * n).sum(1, keepdims=True); comb /= np.linalg.norm(comb, axis=1, keepdims=True) + 1e-6; K = 6; ln = r.uniform(0.014, 0.034, count); s = np.linspace(0, 1, K)
    P = root[:, None] + (n[:, None] * (0.30 * s - 0.30 * s * s)[None, :, None] + comb[:, None] * s[None, :, None]) * ln[:, None, None]; cv = bpy.data.hair_curves.new("hair"); cv.add_curves([K] * count); a = cv.attributes.get("radius") or cv.attributes.new("radius", "FLOAT", "POINT"); a.data.foreach_set("value", np.tile(0.00011 * np.array([1, 1, .95, .85, .6, .15]), count).astype(np.float32))
    m = bpy.data.materials.new("strand"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes.new("ShaderNodeBsdfHairPrincipled"); b.parametrization = "MELANIN"; b.inputs["Melanin"].default_value = 1.0; b.inputs["Melanin Redness"].default_value = 0.4; b.inputs["Roughness"].default_value = 0.34; b.inputs["Random Color"].default_value = 0.04; nt.links.new(b.outputs[0], next(x for x in nt.nodes if x.type == "OUTPUT_MATERIAL").inputs[0]); cv.materials.append(m)
    for k in o.data.materials:
        z = next((x for x in k.node_tree.nodes if x.type == "BSDF_PRINCIPLED"), None)
        if z:
            z.inputs["Roughness"].default_value = 0.9; z.inputs["Specular IOR Level"].default_value = 0.05; [nt_.links.remove(l) for nt_ in (k.node_tree,) for l in list(z.inputs["Base Color"].links)]; z.inputs["Base Color"].default_value = (0.006, 0.005, 0.004, 1)
    h = link(bpy.data.objects.new("hair", cv), e); h.matrix_parent_inverse = Matrix(); P = P.reshape(-1, 3); c0 = c.mean(0); C = c - c0
    def go(p):  # the turn of the head from its first frame, by least squares
        p0 = p.mean(0); U, _, V = np.linalg.svd(C.T @ (p - p0)); R = U @ np.diag([1, 1, np.sign(np.linalg.det(U @ V))]) @ V; cv.points.foreach_set("position", ((P - c0) @ R + p0).astype(np.float32).ravel()); cv.update_tag()
    go(c); return o, go


def person(who, at=(0, 0, 0), heading=0.0, rounds=1, parent=None, phase=0.0, path=None, hair=0):
    """Someone from people.py: every garment and hand as it was simulated. rounds: how many times their loop plays."""
    d = f"{CACHE}/people/{who}"
    with bpy.data.libraries.load(f"{d}/{who}.blend") as (a, b):
        b.objects = [n for n in a.objects]
    e = link(bpy.data.objects.new(who, None), parent); e.location = at; e.rotation_euler[2] = heading + math.pi / 2; O = []; H = None  # people face -Y at rest: heading 0 looks along +X
    for o in b.objects:
        if not o or o.type != "MESH":
            continue
        for m in o.data.materials:  # skin with some light in it: the footer's people are lit from behind, these are not
            if m and m.name.lower().startswith("skin") and not m.get("lit"):
                m["lit"] = 1; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Roughness"].default_value = 0.60; b.inputs["Subsurface Weight"].default_value = 0.22; b.inputs["Subsurface Scale"].default_value = 0.8
                for l in list(b.inputs["Base Color"].links):
                    h = nt.nodes.new("ShaderNodeHueSaturation"); h.inputs["Saturation"].default_value = 0.96; h.inputs["Value"].default_value = 1.08; f_ = l.from_socket; nt.links.new(f_, h.inputs["Color"]); nt.links.new(h.outputs[0], b.inputs["Base Color"])
        link(o, e); o.matrix_parent_inverse = Matrix(); fp = np.load(f"{d}/{o['cache']}.npy", mmap_mode="r"); O.append((o, fp)); n = fp.shape[0]
        at_ = o.data.attributes.new("rest", "FLOAT_VECTOR", "POINT"); at_.data.foreach_set("vector", np.ascontiguousarray(fp[0], np.float32).ravel())
        for m in o.data.materials:
            if m and m.name.lower().startswith("cloth") and not m.get("woven"):
                woven(m)
        if "short" in o["cache"] and hair:
            H = shock(o, np.array(fp[0]), e, hair)
    def go(u):
        t = ((u * rounds + phase) % 1) * n; i = int(t) % n; k = t - int(t); j = (i + 1) % n
        for o, c in O:
            p = c[i] if k < 1e-4 else c[i] * (1 - k) + c[j] * k; o.data.vertices.foreach_set("co", np.ascontiguousarray(p, np.float32).ravel()); o.data.update()
            if H and H[0] == o:
                H[1](np.asarray(p))
        if path:
            e.location = path(u)
    TICKS.append(go); go(0); return e


# ---------------------------------------------------------------- film
def shoot(name, frames, stills=None, only=None):
    """Render the loop. stills: a few frame numbers for a look. Frames already there are kept, so a stop costs nothing."""
    import time
    air()
    sc = bpy.context.scene; out = os.path.join(CACHE, "frames", name); os.makedirs(out, exist_ok=True); t0 = time.time(); did = 0
    for f in (stills if stills is not None else range(frames)):
        p = os.path.join(out if stills is None else os.path.join(CACHE, "stills"), f"{f:04d}.png" if stills is None else f"{name}_{f:04d}.png")
        if stills is None and os.path.exists(p) and os.path.getsize(p) > 1000:
            continue
        for t in TICKS:
            t(f / frames)
        sc.cycles.seed = f * 7 + 1; sc.render.filepath = p; bpy.ops.render.render(write_still=True); did += 1
        print(f"FRAME {name} {f} {(time.time() - t0) / did:.1f}s each", flush=True)
    print("DONE", name, flush=True)


def args():
    """[w h samples] from the command line, and which stills to make."""
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []; o = lambda n, d: a[a.index(n) + 1] if n in a else d
    return a, dict(scale=float(o("--scale", "1")), samples=int(o("--samples", "0")), stills=[int(x) for x in o("--stills", "").split(",") if x] or None)
