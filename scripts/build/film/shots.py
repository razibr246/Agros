"""
The home page's films, one shot at a time, all in one drawn world (world.py):

  blender -b -P scripts/build/film/shots.py -- SHOT [--stills 0,40] [--scale 0.5] [--samples 16]

report, orbit, fields, advice, alert: the officer's story, cut together. drought, flood: one village in two weathers, from
one camera. godagari, gowainghat, dacope: the three live cards. Frames go to .cache/film3d/frames/SHOT; home_films.mjs
makes the films from them. Nothing here is a photograph of a place: the page calls it a 3D illustration.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import world as w
from world import *

A_, O_ = w.args(); SHOT = A_[0]; FPS = 24
SIZE = dict(report=(864, 864, 108), orbit=(864, 864, 60), fields=(864, 864, 84), advice=(864, 864, 118), alert=(864, 864, 130), drought=(1120, 630, 288), flood=(1120, 630, 144), godagari=(960, 400, 144), gowainghat=(960, 400, 144), dacope=(960, 400, 144))
WW, HH, N = SIZE[SHOT]
go = lambda samples=28, **k: w.start(round(WW * O_["scale"]), round(HH * O_["scale"]), O_["samples"] or samples, **k)


def trees(P, scale=2.3, seed=0, kind="searsia_burchellii", only=("large", "medium"), wind=0.012):
    return scatter(model(kind, only=only, keep=0.35), P, scale, wind=wind, wave=30, seed=seed, vary=0.25, lean=0.03)


def grove(y, x0, x1, n, seed=0, z=0.0, depth=8, homes=0, palms=4, bananas=3, scale=2.4, roof=("tin", "straw")):
    """A Bangladeshi homestead line: crowns of mango and jackfruit, palms standing over them, bananas and bush at their feet, tin roofs."""
    R = random.Random(seed); P = strew(n, x0, x1, y, y + depth, z - 0.2, seed); trees(P, scale, seed); scatter(model("shrub_02"), strew(n * 2, x0, x1, y - 2.5, y + 1, z - 0.1, seed + 1), 1.3, wind=0.02, seed=seed, vary=0.35)
    for i in range(palms):
        p = palm(R.choice(["coconut", "coconut", "tal"]), R.uniform(8, 13), seed + i, R.uniform(0.02, 0.10)); p.location = (R.uniform(x0, x1), y + R.uniform(-1, depth * 0.6), z - 0.1)
    for i in range(bananas):
        for k in range(3):
            b = banana(seed + i * 3 + k, R.uniform(2.0, 3.0)); X = lerp(x0, x1, (i + 0.5) / bananas) + R.uniform(-3, 3); b.location = (X + k * 0.9, y - 1.5 + R.uniform(-1, 1), z)
    for i in range(homes):
        h = house(R.uniform(5.5, 7.5), R.uniform(3.8, 4.6), 2.3, roof[i % len(roof)], ("bamboo_wall", "brown_mud_03", "rusty_corrugated_iron")[i % 3], seed + i); h.location = (lerp(x0, x1, (i + 0.5) / homes) + R.uniform(-2, 2), y - 3.2, z); h.rotation_euler[2] = R.uniform(-0.35, 0.35)


def bund(P0, P1, wide=0.55, high=0.22, m=None, grass="green", seed=0, tall=1.0):
    """A field's earth edge (আইল) with its own grass."""
    P0, P1 = Vector(P0), Vector(P1); d = P1 - P0; L = d.length; d.normalize(); s = Vector((-d.y, d.x, 0)); n = max(2, int(L / 0.25)); v, f = [], []; R = np.random.default_rng(seed)
    for i in range(n + 1):
        c = P0 + d * L * i / n
        for j in range(9):
            q = j / 8 * 2 - 1; v.append(c + s * q * wide * (1 + 0.12 * R.normal()) + Vector((0, 0, high * (1 - q * q) ** 0.8 + 0.02 * R.normal() - 0.03)))
            if i and j:
                k = i * 9 + j; f.append((k - 10, k - 9, k, k - 1))
    o = mesh("bund", v, f, m or pbr("farm_soil", 1.5, (0.9, 0.85, 0.8), second=("grass_path_2", 0.6, 1.5))); P = np.array([(P0 + d * R.uniform(0, L) + s * (q := R.uniform(-1, 1)) * wide * 0.95 + Vector((0, 0, high * (1 - q * q) ** 0.8 - 0.02)))[:] for _ in range(int(L * 26))]); scatter(turf(grass), P, tall, wind=0.10, seed=seed); return o


# ================================================================ the officer's story
if SHOT == "report":  # a farmer photographs a sick leaf, low evening sun behind
    go(hdri="qwantani_late_afternoon_puresky", sun_at=58, sky=0.85, exposure=0.25); sun(5.0, (1.0, 0.74, 0.46), 1.0)
    land((160, 160), 1.0, lambda x, y: 0.02 * waves(x, y, 1, 4, 6), pbr("brown_mud_03", 2.2, (0.7, 0.62, 0.5), wet=0.8), (0, 60)); me = Vector((0.28, 0.0, 0))
    keep = lambda x, y: (np.hypot(x - me.x, y - me.y) > 0.30) & (np.hypot(x - 0.05, y + 3.15) > 0.75) & (np.abs(y - 9.4) > 0.6); G = paddy("green", 8, 3); near = field(-7, 7, -4, 8.7, 0.19, 0.03, 1, keep=keep)
    scatter(G, near, 1.0, wind=0.15, wave=7, seed=1); scatter(G, field(-34, 34, 10.0, 46, 0.32, 0.05, 2, z=-0.05), 1.15, wind=0.13, wave=10, seed=2); bund((-40, 9.4, 0), (40, 9.4, 0), 0.4, 0.3, seed=2, tall=1.5)
    grove(50, -46, 46, 46, 5, homes=2, palms=7, bananas=4); person("caller", me, D(-128), hair=12000); fill((-1.3, -2.8, 1.5), (me.x, 0, 1.4), 16, (1.0, 0.90, 0.78)); flock("egret", 5, (-9, 26, 6.2), (15, 3, 0.6), 7, 1.4, 4)
    camera((0.02, -3.0, 1.50), (-0.02, 0, 1.22), 60, 3.0, 2.4, drift=(0.10, 0.05, 0.02)); grade(14, 130, (0.95, 0.70, 0.45), 0.42, 0.30, 0.35, gain=(1.03, 1.0, 0.96), sat=0.94)

if SHOT == "orbit":  # NASA's own Landsat 8 model over the Bay of Bengal
    sc = go(tint=(0, 0, 0), sky=0.0, exposure=0.1); sun(5.5, (1, 0.97, 0.93), 0.5, az=205, el=26)
    R_ = 6371.0; k = 0.01  # the Earth at 10 m to the unit
    bpy.ops.mesh.primitive_uv_sphere_add(segments=512, ring_count=256, radius=R_ * k * 10); earth = bpy.context.object; earth.data.shade_smooth()
    m = bpy.data.materials.new("earth"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{A}/earth/land.jpg"); nt.links.new(t.outputs[0], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = 0.55; earth.data.materials.append(m)
    c_ = bpy.data.materials.new("cloud"); c_.use_nodes = True; nt = c_.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (1, 1, 1, 1); b.inputs["Roughness"].default_value = 1; co = nt.nodes.new("ShaderNodeTexCoord"); n1 = nt.nodes.new("ShaderNodeTexNoise"); n1.inputs["Scale"].default_value = 0.020; n1.inputs["Detail"].default_value = 12; n1.inputs["Roughness"].default_value = 0.62; n1.inputs["Distortion"].default_value = 0.9; nt.links.new(co.outputs["Object"], n1.inputs["Vector"])  # drawn clouds, in the drifts and streets real ones make
    n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 0.0045; n2.inputs["Detail"].default_value = 4; nt.links.new(co.outputs["Object"], n2.inputs["Vector"]); ad = nt.nodes.new("ShaderNodeMath"); ad.operation = "MULTIPLY_ADD"; ad.inputs[1].default_value = 0.8; nt.links.new(n2.outputs[0], ad.inputs[0]); nt.links.new(n1.outputs[0], ad.inputs[2]); mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs[1].default_value = 0.90; mr.inputs[2].default_value = 1.18; mr.inputs[4].default_value = 0.92; nt.links.new(ad.outputs[0], mr.inputs[0]); nt.links.new(mr.outputs[0], b.inputs["Alpha"])
    cl = earth.copy(); cl.data = earth.data.copy(); link(cl); cl.scale = (1.0022,) * 3; cl.data.materials.clear(); cl.data.materials.append(c_)
    a_ = bpy.data.materials.new("air"); a_.use_nodes = True; nt = a_.node_tree; nt.nodes.clear(); o = nt.nodes.new("ShaderNodeOutputMaterial"); em = nt.nodes.new("ShaderNodeEmission"); tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mx = nt.nodes.new("ShaderNodeMixShader"); lw = nt.nodes.new("ShaderNodeLayerWeight"); lw.inputs[0].default_value = 0.12; em.inputs[0].default_value = (0.16, 0.42, 1.0, 1); em.inputs[1].default_value = 1.3
    ra = nt.nodes.new("ShaderNodeMapRange"); ra.inputs[1].default_value = 0.05; ra.inputs[2].default_value = 0.75; ra.inputs[4].default_value = 0.55; nt.links.new(lw.outputs["Facing"], ra.inputs[0]); nt.links.new(ra.outputs[0], mx.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs[0]); ai = earth.copy(); ai.data = earth.data.copy(); link(ai); ai.scale = (1.006,) * 3; ai.data.materials.clear(); ai.data.materials.append(a_)
    lat, lon = D(23.2), D(90.0); RR = R_ * k * 10; up0 = Vector((math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)))
    turn = up0.rotation_difference(Vector((0, 0, 1)))  # Bangladesh on top, under the satellite
    north = turn @ (Vector((0, 0, 1)) - up0 * up0.z).normalized(); turn = Quaternion((0, 0, 1), math.pi / 2 - math.atan2(north.y, north.x)) @ turn
    for o in (earth, cl, ai):
        o.rotation_mode = "QUATERNION"; o.location = (0, 0, -RR - 52)
    def roll(u):
        q = Quaternion((1, 0, 0), D(-1.6 + 1.5 * u)) @ turn
        for o in (earth, ai):
            o.rotation_quaternion = q
        cl.rotation_quaternion = Quaternion((1, 0, 0), D(0.10 * u)) @ q
    TICKS.append(roll)
    bpy.ops.import_scene.gltf(filepath=f"{A}/open/landsat8.glb"); bpy.context.view_layer.update(); L8 = next(o for o in bpy.data.objects if o.name.startswith("Layer_0")); M = L8.matrix_world.copy(); L8.parent = None; L8.data.transform(Matrix.Translation((0, 2.0, 1.5)) @ M); L8.matrix_world = Matrix()
    for m in L8.data.materials:
        b = m.node_tree.nodes.get("Principled BSDF") or next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); n = m.name.lower()
        if "gold" in n or "bronze" in n or "mainpanel" in n or "mainsection" in n:  # crinkled foil
            b.inputs["Metallic"].default_value = 1; b.inputs["Roughness"].default_value = 0.24; b.inputs["Base Color"].default_value = (0.80, 0.50, 0.17, 1) if not b.inputs["Base Color"].links else b.inputs["Base Color"].default_value
            v = m.node_tree.nodes.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = 7; bu = m.node_tree.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = 0.5; bu.inputs["Distance"].default_value = 0.05; m.node_tree.links.new(v.outputs[0], bu.inputs["Height"]); m.node_tree.links.new(bu.outputs[0], b.inputs["Normal"])
        elif "solar" in n and "back" not in n:
            b.inputs["Metallic"].default_value = 0.5; b.inputs["Roughness"].default_value = 0.16; b.inputs["Coat Weight"].default_value = 1
        elif "silver" in n or "grey" in n:
            b.inputs["Metallic"].default_value = 0.8; b.inputs["Roughness"].default_value = 0.35
    TICKS.append(lambda u: (setattr(L8, "rotation_euler", (D(12 + 2 * u), D(-8), D(38 + 5 * u))), setattr(L8, "location", (0.6 - 0.9 * u, 0.6 * u, 2.6))))
    fill = link(bpy.data.objects.new("earthshine", bpy.data.lights.new("earthshine", "AREA"))); fill.data.energy = 900; fill.data.size = 20; fill.data.color = (0.45, 0.65, 1); fill.location = (0, 2, -14); fill.rotation_euler = (math.pi, 0, 0)
    r = np.random.default_rng(2); S_ = r.normal(0, 1, (2600, 3)); S_ /= np.linalg.norm(S_, axis=1, keepdims=True); st = bpy.data.meshes.new("s"); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0); q = bpy.context.object; e = bpy.data.materials.new("star"); e.use_nodes = True; e.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1, 1, 1, 1); e.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 3; q.data.materials.append(e); scatter(hide([q], "stars"), S_ * 2600, 0.75, vary=0.6)
    camera((-7.5, -17.5, 9.0), (0.1, 0.5, 0.2), 38); bpy.context.scene.camera.data.clip_end = 40000; grade(1e4, 2e4, (0, 0, 0), 0, 0.6, 0.3, sat=1.1)

if SHOT == "fields":  # the same fields from the sky: a patchwork of paddies, bunds, a canal, homesteads
    go(24, hdri="kloofendal_48d_partly_cloudy_puresky", sun_at=150, sky=0.9, exposure=0.75); sun(5.4, (1.0, 0.88, 0.70), 0.6, el=34); R = random.Random(7)
    can = lambda x: 9 * np.sin(x / 34.0) - 21; land((460, 460), 1.0, lambda x, y: 0.03 * waves(x, y, 1, 4, 9) - 2.0 * ss(4.6, 2.6, np.abs(y - can(x))), pbr("farm_soil", 4, (0.68, 0.78, 0.50), second=("sparse_grass", 0.9, 7)), (0, 70)); mesh("canal", [(-240, -60, -0.75), (240, -60, -0.75), (240, 20, -0.75), (-240, 20, -0.75)], [(0, 1, 2, 3)], water("#33483a", muddy=0.5, chop=0.5))
    K = dict(green=paddy("green", 5, 1), young=paddy("young", 5, 2), ripe=paddy("ripe", 4, 3)); P = dict(green=[], young=[], ripe=[], sick=[]); T = 0.12; c, s = math.cos(T), math.sin(T); X = -92.0; far = 0; edges = []
    while X < 92:
        wx = R.uniform(15, 25); Y = -56.0
        while Y < 150:
            wy = R.uniform(10, 19); g = 0.36 if Y < 30 else 0.55 if Y < 80 else 0.9; x0, x1, y0, y1 = X + .45, X + wx - .45, Y + .45, Y + wy - .45; kind = R.choices(["green", "young", "ripe", "mud", "water"], [50, 20, 13, 8, 5])[0]
            if abs(X + wx / 2 - 4) < 11 and -4 < Y + wy / 2 < 16:
                kind = "green"
            q = field(x0, x1, y0, y1, g, 0.05, R.randint(0, 9999), turn=0); q = np.stack([q[:, 0] * c - q[:, 1] * s, q[:, 0] * s + q[:, 1] * c, q[:, 2] - 0.02], -1); q = q[np.abs(q[:, 1] - can(q[:, 0])) > 5.2]
            if kind in P and len(q):
                ill = np.hypot(q[:, 0] - 3, q[:, 1] - 6) + 1.4 * np.sin(q[:, 0] * 1.3) * np.sin(q[:, 1] * 1.1) < 4.6; P[kind].append(np.c_[q[~ill], np.full((~ill).sum(), g)]); P["sick"].append(np.c_[q[ill], np.full(ill.sum(), g)])
            elif kind == "water":
                v = [(a * c - b * s, a * s + b * c, 0.06) for a, b in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]; (min(abs(v[i][1] - can(v[i][0])) for i in range(4)) > 9) and mesh("pond", v, [(0, 1, 2, 3)], w.MATS.setdefault("pond", None) or water("#4a5a48", chop=0.2))
            edges.append((x0 - .45, y0 - .45, x1 + .45, y1 + .45)); Y += wy
        X += wx
    E_ = []
    for a, b, x1, y1 in edges:
        n = int((x1 - a) * 5); r = np.random.default_rng(int(a * 7 + b * 13) % 9999 + 1); E_ += [np.c_[r.uniform(a, x1, n), b + r.normal(0, 0.18, n)], np.c_[a + r.normal(0, 0.18, int((y1 - b) * 5)), r.uniform(b, y1, int((y1 - b) * 5))]]
    E_ = np.concatenate(E_); E_ = np.stack([E_[:, 0] * c - E_[:, 1] * s, E_[:, 0] * s + E_[:, 1] * c, np.zeros(len(E_))], -1); scatter(turf("green"), E_[np.abs(E_[:, 1] - can(E_[:, 0])) > 4], 1.9, seed=3)
    P["sick"] = [np.concatenate(P["sick"])]; K["sick"] = paddy("dry", 4, 9, "sick")
    for k, q in P.items():
        q = np.concatenate(q); o = scatter(K[k], q[:, :3], 1.0, seed=len(q), wind=0.0); sc_ = np.repeat((q[:, 3] / 0.24)[:, None], 3, 1) * np.random.default_rng(1).uniform(0.85, 1.15, (len(q), 1)); sc_[:, 2] = np.minimum(sc_[:, 2], 1.5); o.data.attributes["scl"].data.foreach_set("vector", sc_.astype(np.float32).ravel())
    bx = strew(520, -180, 180, -60, 160, 0, 8, keep=lambda x, y: (np.abs(np.abs(y - can(x)) - 6.2) < 1.3)); trees(bx[::3], 1.6, 4); scatter(model("shrub_02"), bx, 1.4, seed=6); grove(62, -70, -26, 34, 11, homes=5, palms=6, bananas=4, depth=16); grove(88, 22, 84, 44, 12, homes=6, palms=6, bananas=4, depth=18); grove(24, 42, 70, 16, 13, homes=3, palms=3, bananas=2, depth=9)
    c0 = camera((0, -46, 44), (0, 9, 0), 32); TICKS.pop(); TICKS.append(lambda u: (setattr(c0, "location", (-3 + 6 * u, -50 + 9 * u, 45 - 2 * u)), setattr(c0, "rotation_euler", (Vector((1, 9 + 4 * u, 0)) - Vector((-3 + 6 * u, -50 + 9 * u, 45 - 2 * u))).to_track_quat("-Z", "Y").to_euler())))
    flock("egret", 7, (-22, -6, 17), (40, 16, 0.5), 9, 1.6, 5, 1.0); grade(90, 420, (0.80, 0.86, 0.92), 0.42, 0.2, 0.26, gain=(1.04, 1.01, 0.95), sat=1.1)

if SHOT == "advice":  # the officer at work before the upazila office (a made-up one, and its board says so)
    go(hdri="kloofendal_48d_partly_cloudy_puresky", sun_at=215, sky=0.75, exposure=0.2); sun(4.4, (1.0, 0.88, 0.72), 0.8, el=36)
    land((120, 120), 0.5, lambda x, y: 0.02 * waves(x, y, 1, 4, 6), pbr("grass_path_2", 2.6, (0.95, 0.92, 0.85), second=("farm_soil", 0.4, 4)), (0, 30)); e = link(bpy.data.objects.new("office", None)); pl = pbr("painted_plaster_wall", 3.0, (1.0, 0.95, 0.80), key="obj"); band_ = pbr("painted_plaster_wall", 2.0, (0.30, 0.52, 0.42), key="obj"); dk = mat("glass", "#1b2a2c", 0.08); wd = mat("frame", "#3e5a48", 0.5); Y = 9.0; BW = 17.0
    box("plinth", (BW + 1.6, 9.5, 0.55), (0, Y + 3.6, 0.27), band_, e, bevel=0.03); box("floor2", (BW + 1.2, 9.4, 0.32), (0, Y + 3.55, 3.75), pl, e, bevel=0.02); box("roof", (BW + 1.6, 9.8, 0.30), (0, Y + 3.5, 7.15), pl, e, bevel=0.02); box("parapet", (BW + 1.6, 0.16, 0.75), (0, Y - 1.35, 7.65), band_, e); box("back", (BW, 0.25, 6.8), (0, Y + 1.0, 3.7), pl, e)
    for x in np.linspace(-BW / 2 + 0.2, BW / 2 - 0.2, 7):
        box("column", (0.36, 0.36, 6.6), (x, Y - 1.0, 3.75), pl, e, bevel=0.02)
    for fl in (0.55, 3.92):
        for i, x in enumerate(np.linspace(-BW / 2 + 1.55, BW / 2 - 1.55, 6)):
            door = fl < 1 and i in (2, 4); hgt = 2.2 if door else 1.45; box("glass", (1.35 if not door else 1.15, 0.05, hgt), (x, Y + 0.86, fl + (hgt / 2 if door else 1.75)), dk, e)
            for q in (-1, 0, 1):
                box("frame", (0.06, 0.09, hgt), (x + q * (0.66 if not door else 0.56), Y + 0.84, fl + (hgt / 2 if door else 1.75)), wd, e)
            for q in range(0 if door else 8):
                v, f = tube_vf([(x - 0.6 + q * 0.17, Y + 0.80, fl + 1.05), (x - 0.6 + q * 0.17, Y + 0.80, fl + 2.45)], [0.008] * 2, 5); mesh("grille", v, f, mat("iron", "#d8dcd2", 0.5), parent=e)
        if fl > 1:
            for x in np.linspace(-BW / 2 + 0.3, BW / 2 - 0.3, 66):
                v, f = tube_vf([(x, Y - 1.05, fl), (x, Y - 1.05, fl + 0.95)], [0.013] * 2, 6); mesh("rail", v, f, wd, parent=e)
            box("hand rail", (BW, 0.06, 0.06), (0, Y - 1.05, fl + 0.97), wd, e)
    im = bpy.data.images.load(f"{CACHE}/sign.png"); m = bpy.data.materials.new("sign"); m.use_nodes = True; t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = im; m.node_tree.links.new(t.outputs[0], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"]); m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.4
    bpy.ops.mesh.primitive_plane_add(size=1, location=(-1.0, Y - 1.29, 3.78), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (5.6, 0.86, 1); o.data.materials.append(m); box("sign back", (5.75, 0.05, 0.98), (-1.0, Y - 1.24, 3.78), wd, e)
    v, f = tube_vf([(1.35, 5.4, 0), (1.35, 5.4, 4.35)], [0.035, 0.024], 12); mesh("pole", v, f, mat("pole", "#e8e8e2", 0.35)); FW, FH, nx, ny = 1.25, 0.75, 60, 36  # the flag, 10 : 6, its red disc a little toward the pole
    v = [(0, 0, 0)] * ((nx + 1) * (ny + 1)); f = [(i * (ny + 1) + j, (i + 1) * (ny + 1) + j, (i + 1) * (ny + 1) + j + 1, i * (ny + 1) + j + 1) for i in range(nx) for j in range(ny)]; cc = [lin("#f42a41") if math.hypot((i / nx - 0.45) * 10, (j / ny - 0.5) * 6) < 2 else lin("#006a4e") for i in range(nx + 1) for j in range(ny + 1)]; fl = mesh("flag", v, f, mat("flag cloth", rough=0.7, attr="col", trans=0.0), cc); I, J = np.meshgrid(np.arange(nx + 1) / nx, np.arange(ny + 1) / ny, indexing="ij"); I, J = I.ravel(), J.ravel()
    def wave_(u):
        a = TAU * u; q = 0.17 * I ** 0.8; y = q * np.sin(7.5 * I - 4 * a + 1.2 * J) + 0.06 * I * np.sin(15 * I - 7 * a + 3 * J); fl.data.vertices.foreach_set("co", np.stack([1.375 + FW * (I * 0.93 - 0.02 * np.sin(7.5 * I - 4 * a)), 5.4 + 0.66 * y - 0.17 * I, 3.52 + FH * J - 0.20 * I ** 2 + 0.04 * I * np.sin(5 * I - 4 * a)], -1).astype(np.float32).ravel()); fl.data.update()
    TICKS.append(wave_); wave_(0)
    person("officer", (0.10, 0, 0.0), D(-62), hair=26000); fill((-1.5, -2.6, 2.1), (0.1, 0, 1.45), 40); path = lambda x, y: (np.abs(x - 0.3) > 1.5) & (y < Y - 1.6) & (np.hypot(x - 0.1, y) > 0.45); scatter(turf("green"), strew(5200, -11, 11, -3, Y - 1.6, 0, 2, keep=path), 0.62, wind=0.08, seed=3)
    for i, x in enumerate((-7.6, -6.2, -4.8, 6.4, 7.8)):
        v, f = tube_vf([(x, Y - 2.6, 0), (x, Y - 2.6, 0.12), (x, Y - 2.6, 0.38), (x, Y - 2.6, 0.40)], [0.13, 0.16, 0.22, 0.24], 24); mesh("pot", v, f, mat("clay", "#9a5230", 0.8)); scatter(model("searsia_lucida", only=("_e_", "_f_")), [(x, Y - 2.6, 0.30)], 0.95, wind=0.02, seed=i)
    trees(strew(14, -26, -11, 6, 26, 0, 3), 2.4, 3); trees(strew(12, 12, 28, 8, 26, 0, 4), 2.4, 4); grove(27, -32, 32, 22, 9, palms=6, bananas=0, depth=7)
    camera((-0.45, -3.1, 1.50), (-0.18, 0.1, 1.42), 52, 3.12, 3.2, drift=(0.10, 0.04, 0.01)); grade(18, 120, (0.80, 0.85, 0.88), 0.35, 0.25, 0.32)

if SHOT == "alert":  # the village by its river as the message arrives: cows, boats, tin roofs, a kite's sky
    go(hdri="belfast_sunset_puresky", sun_at=62, sky=1.0, exposure=0.35); sun(4.6, (1.0, 0.66, 0.38), 1.2, el=13); bank = lambda x: 7.2 + 1.6 * np.sin(x / 9.0) + 0.5 * np.sin(x / 2.7); far = lambda x: 34 + 3 * np.sin(x / 15.0)
    H_ = lambda x, y: np.where(y < 20, 0.62 - 1.7 * ss(0, 2.6, y - bank(x)), -1.1 + 1.9 * ss(0, 4, y - far(x))) + 0.05 * waves(x, y, 3, 5, 5); land((150, 130), 0.35, H_, pbr("brown_mud_03", 2.4, (0.72, 0.68, 0.58), second=("leafy_grass", 1.3, 3)), (0, 48)); mesh("river", [(-120, 2, 0), (120, 2, 0), (120, 48, 0), (-120, 48, 0)], [(0, 1, 2, 3)], water("#33453f", muddy=0.35, chop=0.6, rough=0.06))
    hz = lambda x, y: H_(x, y) - 0.015; g = lambda x, y: y < bank(x) + 0.9; scatter(turf("green"), strew(30000, -11, 11, -4.8, 9.5, hz, 1, keep=g), 0.66, wind=0.10, seed=1); scatter(turf("green"), strew(5000, -11, 11, -4.8, 9.5, hz, 2, keep=lambda x, y: g(x, y) & (np.sin(x * 1.7) * np.sin(y * 1.9 + 1) > 0.25)), 1.15, wind=0.12, seed=2); scatter(turf("green"), strew(3500, -40, 40, 33, 42, hz, 3, keep=lambda x, y: y > far(x) + 1.8), 2.2, seed=4)
    cow((-1.35, 3.6, H_(-1.35, 3.6)), D(12), "graze", 1); cow((2.0, 5.3, H_(2.0, 5.3)), D(196), "stand", 2, coat="grey"); cow((-4.2, 6.2, H_(-4.2, 6.2)), D(-25), "graze", 5, 0.80, coat="patched")
    b, d = nouka(7.0, 1.3, True, phase=1); b.location = (3.6, 16.5, -0.02); b.rotation_euler[2] = D(168); person("boatman", (2.55, 0, 0.55), 0, 1, d); b2, _ = nouka(5.6, 1.1, False, phase=3); b2.location = (-6.4, 11.2, -0.02); b2.rotation_euler[2] = D(24); TICKS.append(lambda u: setattr(b, "location", (3.6 - 1.5 * u, 16.5 + 0.1 * u, -0.02)))
    for i, (x, y, r_) in enumerate(((-11.0, 43.5, 0.42), (-1.5, 50, -0.16), (8.0, 44, 0.24), (19.5, 49, -0.55), (-22, 48.5, 0.2))):
        h = house((6.4, 7.6, 5.6, 7.0, 6.0)[i], 4.2, 2.3, "tin" if i % 2 == 0 else "straw", ("bamboo_wall", "brown_mud_03", "rusty_corrugated_iron")[i % 3], i); h.location = (x, y, 0.80); h.rotation_euler[2] = r_
    grove(51, -42, 42, 44, 8, 0.8, homes=0, palms=9, bananas=6, depth=9); p = palm("coconut", 8.5, 21, 0.10); p.location = (-6.8, 9.2, 0.1); flock("egret", 8, (-13, 30, 9.5), (20, 5, 1.5), 8, 1.6, 9)
    camera((0.1, -1.7, 2.05), (0.0, 9, 1.62), 27, drift=(0.22, 0, 0.04), aim=(0.1, 0, 0)); grade(16, 110, (0.98, 0.68, 0.46), 0.42, 0.45, 0.35, gain=(1.05, 0.99, 0.93))

# ================================================================ one village, two weathers
if SHOT in ("drought", "flood"):
    wet = SHOT == "flood"; field_ = lambda x, y: 0.045 * waves(x, y, 5, 4, 14); road = lambda x, y: ss(2.2, 1.0, np.abs(y - 23 - 1.2 * np.sin(x / 14)))
    if wet:
        go(hdri="kloofendal_overcast_puresky", sun_at=70, sky=0.95, tint=(0.80, 0.90, 1.0), exposure=0.30)
    else:
        go(hdri="kloofendal_48d_partly_cloudy_puresky", sun_at=118, sky=0.75, tint=(1.0, 0.92, 0.80), exposure=0.0); sun(5.4, (1.0, 0.87, 0.68), 0.5, el=44)
    H_ = lambda x, y: field_(x, y) + 0.75 * road(x, y) + 0.55 * ss(29, 33, y); land((190, 150), 0.5, H_, pbr("brown_mud_03", 2.2, (0.75, 0.68, 0.58), second=("leafy_grass", 0.8, 4), wet=0.8) if wet else pbr("mud_cracked_dry_03", 2.6, (0.92, 0.88, 0.80), second=("brown_mud_dry", 0.35, 6), bump=1.6), (0, 62))
    for i, (x, kind, roof, r_) in enumerate(((-15, "brown_mud_03", "straw", 0.2), (-5.5, "bamboo_wall", "tin", -0.12), (6.0, "rusty_corrugated_iron", "tin", 0.1), (16, "bamboo_wall", "straw", -0.25), (27, "brown_mud_03", "tin", 0.2), (-27, "bamboo_wall", "tin", -0.2))):
        h = house(6.4, 4.2, 2.3, roof, kind, i); h.location = (x, 36, 0.35 if not wet else 0.15); h.rotation_euler[2] = r_
    if wet:
        lev = 0.42; mesh("flood water", [(-140, -12, lev), (140, -12, lev), (140, 130, lev), (-140, 130, lev)], [(0, 1, 2, 3)], water("#5c5440", muddy=0.75, chop=0.75, rough=0.05)); grove(41, -46, 46, 48, 8, 0.4, palms=8, bananas=6, depth=9); p = palm("tal", 8.5, 4, 0.02); p.location = (7.4, 13.5, 0); p = palm("coconut", 8, 6, 0.13); p.location = (-9.6, 16, 0)
        scatter(paddy("green", 6, 3), field(-13, 13, 2, 15, 0.27, 0.05, 3, z=0.0, keep=lambda x, y: (np.sin(x * 0.7 + 1) * np.sin(y * 0.8) > 0.10) & (np.hypot(x - 1.9, y - 5.4) > 0.9) & (np.abs(y - 9.8 + 0.1 * x) > 1.5)), 0.86, wind=0.22, wave=6, seed=2); person("umbrella", (1.9, 5.4, 0.02), D(-122)); b, d = nouka(6.6, 1.25, True, phase=2); b.location = (-3.0, 10.0, lev - 0.02); b.rotation_euler[2] = D(-8); person("boatman", (2.35, 0, 0.55), 0, 1, d)
        c = camera((0, -3.6, 2.05), (0, 11, 1.55), 30, drift=(0.16, 0, 0.03)); rain(c, 3000, seed=1); rings((-9, 9, 0.2, 16), 950, lev, 2, 0.15); flock("heron", 3, (-12, 24, 6), (22, 2, 1), 6, 2.0, 3, 1.3, edge=18); grade(10, 95, (0.52, 0.60, 0.66), 0.62, 0.15, 0.42, gain=(0.94, 1.0, 1.06), sat=0.92)
    else:
        trees(strew(22, -46, 46, 41, 50, 0.3, 8), 2.2, 8); p = palm("tal", 8.5, 4, 0.02); p.location = (7.4, 13.5, 0); p = palm("coconut", 8, 6, 0.13); p.location = (-9.6, 16, 0)
        for i in range(3):
            p = palm(("coconut", "tal")[i % 2], 9 + i, 20 + i, 0.04); p.location = (-24 + 22 * i, 43, 0.3)
        def dead(b, p, d, L, r, k, R):  # a tree that has died standing
            P, q = [Vector(p)], Vector(p)
            for i in range(6):
                d = (d + Vector((R.gauss(0, .13), R.gauss(0, .13), R.gauss(0.03, .10)))).normalized(); q = q + d * L / 6; P.append(q.copy())
            b.tube(P, [r * (1 - 0.40 * i / 6) for i in range(7)], [x * R.uniform(.85, 1.15) for x in lin("#7d6c58")], 9 if k < 2 else 5)
            if k < 6:
                for j in range(R.choice((2, 3)) if k else 4):
                    a = R.uniform(0, TAU); s_ = d.orthogonal().normalized(); s_.rotate(Quaternion(d, a)); dead(b, P[-1 - (j % 3 if k else j % 2)], (d * R.uniform(.55, 1.0) + s_ * R.uniform(.5, .95) + Vector((0, 0, .12))).normalized(), L * R.uniform(.62, .80), r * R.uniform(.50, .64), k + 1, R)
        b = Build(5); dead(b, (0, 0, -0.1), Vector((0.06, 0, 1)), 1.9, 0.20, 0, random.Random(12)); t = b.done("dead tree", pbr("palm_bark", 0.7, (0.95, 0.88, 0.80), rough=0.9, key="obj")); t.location = (-5.6, 9.0, 0); scatter(turf("dry"), strew(1500, -16, 16, -2, 21, 0, 5, keep=lambda x, y: np.sin(x * 1.1) * np.sin(y * 1.3 + 2) > 0.45), 0.7, wind=0.12, seed=2); scatter(paddy("dry", 6, 2), field(-15, 15, 1.5, 20, 0.30, 0.05, 3, keep=lambda x, y: (np.sin(x * 0.7 + 1) * np.sin(y * 0.8) > 0.32) & (np.abs(y - 6.0) > 0.9)), 0.8, wind=0.08, seed=1)
        person("kolshi", (0, 0, 0), D(180), 14, path=lambda u: Vector((6.45 - 12.9 * u, 6.0, 0.02))); cow((5.1, 10.2, 0), D(200), "stand", 3, 0.80, coat="grey"); flock("chil", 2, (-5, 26, 11), (9, 3, 0), 3, 3, 6, 1.5, edge=20)
        camera((0, -3.6, 2.05), (0, 11, 1.55), 30, drift=(0.16, 0, 0.03)); grade(14, 100, (0.95, 0.80, 0.60), 0.45, 0.25, 0.35, gain=(1.03, 1.0, 0.94))

# ================================================================ the three live cards
if SHOT == "godagari":  # the Barind: red earth, ripe and thirsty plots, tal palms
    go(hdri="kloofendal_48d_partly_cloudy_puresky", sun_at=140, sky=0.8, tint=(1, 0.95, 0.85), exposure=0.15); sun(5.0, (1.0, 0.83, 0.60), 0.6, el=32); step = lambda x, y: 0.42 * np.floor(np.clip((y - 6 + 1.5 * np.sin(x / 13)) / 9, 0, 6)); H_ = lambda x, y: step(x, y) + 0.03 * waves(x, y, 2, 4, 6)
    land((170, 130), 0.4, H_, pbr("brown_mud_dry", 2.6, (1.20, 0.82, 0.62), second=("sparse_grass", 0.3, 5), bump=1.3), (0, 55)); k = lambda x, y: np.abs(((y - 6 + 1.5 * np.sin(x / 13)) / 9) % 1 - 0.5) < 0.44
    scatter(paddy("ripe", 6, 1), field(-24, 24, 7, 34, 0.30, 0.05, 1, z=lambda x, y: H_(x, y) - .02, keep=lambda x, y: k(x, y) & (np.sin(x / 7.0 + np.floor((y - 6) / 9) * 2.0) > -0.45)), 0.95, wind=0.14, wave=8, seed=1); scatter(turf("dry"), strew(6500, -16, 16, -1, 34, lambda x, y: H_(x, y) - .02, 3, keep=lambda x, y: ~k(x, y) | (y < 7)), 0.95, wind=0.12, seed=2)
    for i, (x, y, h) in enumerate(((-6.8, 14, 4.7), (-4.3, 19, 5.6), (7.6, 17, 5.2), (12.5, 27, 7.2), (-14, 30, 7.6), (2.6, 36, 8.6))):
        p = palm("tal", h, i + 2, 0.02); p.location = (x, y, H_(x, y) - 0.1)
    cow((1.7, 4.6, 0), D(188), "graze", 2); cow((-2.7, 5.6, 0), D(20), "stand", 4, 0.82, coat="grey"); grove(54, -54, 54, 40, 6, 2.0, homes=4, palms=5, bananas=2); flock("chil", 2, (-6, 26, 10), (10, 2, 0), 3, 3, 6, 1.5, edge=18)
    camera((0, -6.4, 2.3), (0, 10, 1.75), 36, drift=(0.25, 0, 0.03)); grade(14, 110, (1.0, 0.80, 0.56), 0.45, 0.3, 0.30, gain=(1.05, 1, 0.92))

if SHOT == "gowainghat":  # the haor under the Meghalaya hills
    go(hdri="kloppenheim_06_puresky", sun_at=115, sky=1.0, tint=(0.90, 0.97, 1.0), exposure=0.25); sun(2.6, (1.0, 0.90, 0.78), 2.0, el=26); mesh("haor", [(-400, -8, 0), (400, -8, 0), (400, 420, 0), (-400, 420, 0)], [(0, 1, 2, 3)], water("#38554f", chop=0.55, rough=0.02))
    for i, (d, h, c) in enumerate(((210, 34, (0.34, 0.46, 0.30)), (300, 66, (0.30, 0.42, 0.32)), (400, 105, (0.30, 0.40, 0.36)))):
        land((900, 90), 3.0, lambda x, y, d=d, h=h, i=i: -2 + h * np.clip(1 - np.abs(y - d) / 44, 0, 1) ** 0.8 * (0.62 + 0.38 * waves(x, y * 0.5, 11 + i, 6, 210)) + 2.2 * waves(x, y, 5 + i, 6, 26) * np.clip(1 - np.abs(y - d) / 40, 0, 1), pbr("leafy_grass", 16, tuple(1.6 * q for q in c), key=f"h{i}", bump=0.4), (0, d))
    d, h = 210, 34; hill = lambda x, y: -2 + h * np.clip(1 - np.abs(y - d) / 44, 0, 1) ** 0.8 * (0.62 + 0.38 * waves(x, y * 0.5, 11, 6, 210)) + 2.2 * waves(x, y, 5, 6, 26) * np.clip(1 - np.abs(y - d) / 40, 0, 1)
    trees(strew(420, -190, 190, 166, 178, 0.0, 3), 2.2, 3); scatter(LIB["searsia_burchellii"], strew(5200, -210, 210, 170, 214, lambda x, y: hill(x, y) - 1.0, 5), 2.4, seed=5, vary=0.35)  # the near range wears its forest
    scatter(paddy("green", 6, 2), np.concatenate([field(-19, -5.0, 6, 17, 0.27, 0.06, 2, z=-0.25), field(7.5, 24, 9, 22, 0.29, 0.06, 4, z=-0.25)]), 1.0, wind=0.16, wave=7, seed=2); scatter(turf("wet", tall=0.5, name="reeds"), strew(1500, -11, -3.4, 0.6, 3.6, -0.15, 6, keep=lambda x, y: np.sin(x * 2.1) * np.sin(y * 1.7) > -0.1), 1.0, wind=0.14, seed=6)
    b, d = nouka(6.8, 1.25, True, phase=1); b.rotation_euler[2] = D(6); person("boatman", (2.45, 0, 0.55), 0, 1, d); TICKS.append(lambda u: setattr(b, "location", (0.9 + 0.55 * math.sin(TAU * u), 9.4, -0.02))); b2, _ = nouka(5.4, 1.05, False, phase=4); b2.location = (-3.6, 22, -0.02); b2.rotation_euler[2] = D(-30); grove(74, 26, 72, 24, 7, 0.3, homes=3, palms=5, bananas=3); grove(92, -80, -34, 24, 17, 0.3, homes=3, palms=5, bananas=2)
    flock("egret", 9, (-15, 26, 5.2), (28, 5, 1.2), 14, 1.5, 3, edge=18); camera((0, -3.8, 1.75), (0, 12, 1.95), 36, drift=(0.22, 0, 0.04)); grade(30, 460, (0.62, 0.74, 0.84), 0.66, 0.2, 0.30, gain=(0.98, 1.0, 1.03))

if SHOT == "dacope":  # the tide country: mud bank, mangrove, boats drawn up, wide water
    go(hdri="qwantani_late_afternoon_puresky", sun_at=72, sky=0.85, tint=(1.0, 0.93, 0.84), exposure=0.15); sun(4.2, (1.0, 0.70, 0.44), 1.5, el=12); shore = lambda x: 5.6 + 1.2 * np.sin(x / 6.0 + 1) + 0.3 * np.sin(x * 1.3); H_ = lambda x, y: 0.42 - 1.0 * ss(-1.2, 3.0, y - shore(x)) + 0.035 * waves(x, y, 4, 5, 3.0) + 1.6 * ss(86, 96, y)
    land((190, 130), 0.3, H_, pbr("brown_mud_03", 2.0, (0.70, 0.66, 0.60), wet=0.95, bump=1.3), (0, 55)); mesh("tide", [(-160, -8, 0), (160, -8, 0), (160, 130, 0), (-160, 130, 0)], [(0, 1, 2, 3)], water("#41524e", muddy=0.45, chop=0.7, rough=0.025))
    MG = np.array([(-5.6, 6.6, 1.0), (-7.6, 8.6, 1.2), (6.3, 7.6, 1.05), (8.8, 9.6, 1.25), (-10.5, 11.5, 1.3), (11.6, 12.0, 1.3)]); crown = scatter(model("searsia_burchellii", only=("medium", "small"), keep=0.5), np.stack([MG[:, 0], MG[:, 1], H_(MG[:, 0], MG[:, 1]) + 0.55 * MG[:, 2]], -1), 1.0, wind=0.015, wave=30, seed=2); crown.data.attributes["scl"].data.foreach_set("vector", np.repeat(MG[:, 2:3] * 1.15, 3, 1).astype(np.float32).ravel())
    for i, (x, y, s_) in enumerate(MG):  # mangrove on its stilt roots
        R = random.Random(i); b = Build(i)
        for j in range(17):
            a = j * 2.4; q = R.uniform(0.5, 1.15) * s_; b.tube([(0, 0, 1.15 * s_), (math.cos(a) * q * 0.45, math.sin(a) * q * 0.45, 0.85 * s_), (math.cos(a) * q * 0.85, math.sin(a) * q * 0.85, 0.35 * s_), (math.cos(a) * q, math.sin(a) * q, -0.35)], [0.035, 0.028, 0.024, 0.018], lin("#5c4a38"), 7)
        b.done("roots", mat("root", rough=0.7, attr="col")).location = (x, y, H_(x, y))
    B = Build(9); r = np.random.default_rng(4)
    for i in range(900):  # breathing roots standing out of the mud
        x, y = r.uniform(-13, 13), r.uniform(1.5, 8.5); (abs(x) > 3.4) and B.tube([(x, y, H_(x, y) - 0.03), (x + r.normal(0, .01), y, H_(x, y) + r.uniform(0.06, 0.20))], [0.011, 0.004], lin("#4d4034"), 5)
    B.done("pneumatophores", mat("root", rough=0.7, attr="col")); b, d = nouka(6.8, 1.3, True, phase=2); b.location = (0.8, 7.7, 0.0); b.rotation_euler[2] = D(14); b2, d2 = nouka(6.0, 1.15, False, phase=4); b2.rotation_euler[2] = D(176); person("boatman", (2.1, 0, 0.5), 0, 1, d2); TICKS.append(lambda u: setattr(b2, "location", (-1.6 + 0.7 * math.sin(TAU * u), 19, -0.02))); b3, _ = nouka(6.4, 1.2, True, phase=0); b3.location = (13, 33, 0); b3.rotation_euler[2] = D(160)
    grove(96, -95, 95, 70, 9, 1.1, homes=4, palms=12, bananas=3, depth=10); flock("egret", 6, (-12, 22, 4.6), (22, 3, 0.9), 13, 1.5, 8, edge=15.5); camera((0, -3.6, 1.85), (0, 12, 1.75), 35, drift=(0.22, 0, 0.03)); grade(24, 170, (0.95, 0.70, 0.52), 0.38, 0.4, 0.32, gain=(1.03, 0.99, 0.95))

w.shoot(SHOT, N, O_["stills"] if "--every" not in A_ else list(range(0, N, int(A_[A_.index("--every") + 1]))))
