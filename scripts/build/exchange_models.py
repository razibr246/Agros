"""
The models of the national exchange's 3D map (components/exchange3d/): a seven-ton Bangladeshi truck with its loads, an
upazila godown (tin-roofed store), a layer of jute sacks (surplus), one storey of an empty rack (shortage) and a tree.
All of it is modelled here from simple solids, no outside model or texture is used.

  blender -b -P scripts/build/exchange_models.py -- public/models/exchange/exchange.glb [preview.png]
  npx @gltf-transform/cli optimize IN OUT --compress meshopt --join false --flatten false --palette false

Lengths are metres, x forward, z up. Each model is one node named truck, wheel, load_sacks, load_crates, godown, sacks,
sacks_lo, rack, tree. Colour and contact shadow (ambient occlusion) are baked into the vertex colours, so a model needs no
texture; the material's name (paint, metal, rubber, glass, cloth, leaf, lamp, tail, sign) tells the page how it shines.
"""
import bpy, bmesh, sys, math, random
from mathutils import Vector, Matrix, noise

args = sys.argv[sys.argv.index("--") + 1:]
OUT = args[0]; SHOT = args[1] if len(args) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
TAU = math.tau
R = random.Random(11)


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


MATS = {}
def mat(name, rough, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "col"; nt.links.new(a.outputs[0], b.inputs["Base Color"])
    MATS[name] = m
for n, r, mt in (("paint", .38, 0), ("metal", .34, .75), ("rubber", .9, 0), ("glass", .06, .1), ("cloth", .95, 0), ("leaf", .8, 0), ("lamp", .2, 0), ("tail", .3, 0), ("sign", .6, 0)):
    mat(n, r, mt)


class Build:
    """One model: solids added one after another, each with its own colour and material."""
    def __init__(self, name): self.name, self.bm = name, bmesh.new(); self.col = self.bm.loops.layers.float_color.new("col"); self.mats = []
    def slot(self, m):
        if m not in self.mats: self.mats.append(m)
        return self.mats.index(m)
    def put(self, tmp, color, m, vary=0.0, smooth=False):
        base = lin(color); me = bpy.data.meshes.new("t"); tmp.to_mesh(me); tmp.free()
        n0 = len(self.bm.faces); self.bm.from_mesh(me); bpy.data.meshes.remove(me); self.bm.faces.ensure_lookup_table()
        k = 1 + R.uniform(-vary, vary); s = self.slot(m)
        for f in self.bm.faces[n0:]:
            f.material_index = s; f.smooth = smooth
            for l in f.loops: l[self.col] = (*[min(1, c * k) for c in base], 1)
        return self.bm.faces[n0:]
    def box(self, c, size, color, m="paint", bevel=0.02, seg=1, rot=None, vary=0.0, taper=None):
        t = bmesh.new(); bmesh.ops.create_cube(t, size=1)
        for v in t.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            if taper: v.co = Vector(taper(v.co))
        if bevel: bmesh.ops.bevel(t, geom=list(t.edges), offset=min(bevel, min(size) * .45), segments=seg, affect="EDGES", profile=.6)
        M = Matrix.Translation(c) @ (rot.to_4x4() if rot else Matrix()); bmesh.ops.transform(t, matrix=M, verts=t.verts)
        return self.put(t, color, m, vary, seg > 1)
    def cyl(self, c, r, h, color, m="metal", axis="Z", n=14, r2=None, bevel=0.0, vary=0.0):
        t = bmesh.new(); bmesh.ops.create_cone(t, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
        if bevel: bmesh.ops.bevel(t, geom=[e for e in t.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5], offset=bevel, segments=2, affect="EDGES")
        rot = {"Z": Matrix(), "X": Matrix.Rotation(TAU / 4, 4, "Y"), "Y": Matrix.Rotation(TAU / 4, 4, "X")}[axis]
        bmesh.ops.transform(t, matrix=Matrix.Translation(c) @ rot, verts=t.verts)
        fs = self.put(t, color, m, vary, True)
        for f in fs:
            if len(f.verts) > 4: f.smooth = False
        return fs
    def rod(self, a, b, r, color, m="metal", n=6):
        a, b = Vector(a), Vector(b); d = b - a
        t = bmesh.new(); bmesh.ops.create_cone(t, cap_ends=True, segments=n, radius1=r, radius2=r, depth=d.length)
        bmesh.ops.transform(t, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4(), verts=t.verts)
        return self.put(t, color, m, 0, True)
    def poly(self, pts, color, m="paint", both=False):
        t = bmesh.new(); vs = [t.verts.new(p) for p in pts]; t.faces.new(vs)
        if both: t.faces.new([t.verts.new(p) for p in reversed(pts)])
        return self.put(t, color, m)
    def sack(self, c, size, color, yaw=0.0, cuts=2, m="cloth"):
        """A filled jute sack: a pillow, pinched at the sewn ends, a little lopsided."""
        t = bmesh.new(); bmesh.ops.create_cube(t, size=2); bmesh.ops.subdivide_edges(t, edges=list(t.edges), cuts=cuts, use_grid_fill=True)
        ph = R.uniform(0, 99)
        for v in t.verts:
            x, y, z = v.co
            e = 1 - .34 * abs(x) ** 5
            z2 = z * (1 - .42 * y ** 4) * (1 - .5 * x ** 6); y2 = y * (1 - .16 * z * z) * e
            w = noise.noise(Vector((x * 1.3 + ph, y * 1.6, z))) * .1
            v.co = Vector((x * (1 - .05 * z * z) * size[0] / 2, (y2 + w * .5) * size[1] / 2, (z2 + w) * size[2] / 2))
        bmesh.ops.transform(t, matrix=Matrix.Translation(c) @ Matrix.Rotation(yaw, 4, "Z"), verts=t.verts)
        return self.put(t, color, m, .13, True)
    def done(self, ao=1.0, ground=True):
        me = bpy.data.meshes.new(self.name); bmesh.ops.recalc_face_normals(self.bm, faces=[f for f in self.bm.faces if f.is_valid]) if ao >= 0 else None
        self.bm.to_mesh(me); self.bm.free()
        for m in self.mats: me.materials.append(MATS[m])
        me.color_attributes.active_color = me.color_attributes["col"]; me.color_attributes.render_color_index = 0
        o = bpy.data.objects.new(self.name, me); sc.collection.objects.link(o)
        if ao > 0: bake_ao(o, ao, ground)
        return o


def bake_ao(o, k, ground):
    """Contact shadow into the vertex colours, by casting rays from every corner (small meshes, no texture needed)."""
    from mathutils.bvhtree import BVHTree
    me = o.data; bv = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
    rays = []; rr = random.Random(3)
    while len(rays) < 40:
        d = Vector((rr.uniform(-1, 1), rr.uniform(-1, 1), rr.uniform(-1, 1)))
        if .1 < d.length < 1: rays.append(d.normalized())
    far = max(o.dimensions) * .35; low = min(v.co.z for v in me.vertices); col = me.color_attributes["col"].data; seen = {}
    for p in me.polygons:
        for li in p.loop_indices:
            v = me.loops[li].vertex_index; key = (v, tuple(round(c, 1) for c in p.normal))
            if key not in seen:
                q = me.vertices[v].co.lerp(p.center, .12) + p.normal * .012; hit = n = 0
                for d in rays:
                    if d.dot(p.normal) < .05: continue
                    n += 1; h = bv.ray_cast(q, d, far)
                    if h[0] is not None: hit += 1 - .5 * h[3] / far
                    elif ground and d.z < 0 and (q.z - low) / -d.z < far: hit += .55
                seen[key] = 1 - k * .72 * hit / max(1, n)
            c = col[li].color; s = seen[key]; col[li].color = (c[0] * s, c[1] * s, c[2] * s, 1)


# --- the truck: flat-nosed cab, high painted wooden body, as on every Bangladeshi highway -----------------------------------
YEL, RED, BLU, GRN, CRM, INK, STEEL = "#e8a80f", "#b3261c", "#1c4f8f", "#1b6b3d", "#efe3c0", "#16181b", "#8d959c"
b = Build("truck")
for y in (-.42, .42): b.box((-.3, y, .82), (7.1, .11, .24), "#2a2c2f", "metal", .01)
for x in (-3.3, -2.0, -.7, .8, 2.2): b.box((x, 0, .82), (.1, .84, .16), "#2a2c2f", "metal", .01)
# cab
def nose(v): return (v.x - (.22 if v.z > 0 and v.x > 0 else 0) * max(0, v.z), v.y * (1 - .05 * max(0, v.z)), v.z)
b.box((2.75, 0, 1.27), (1.62, 2.3, .98), YEL, "paint", .09, 3)
b.box((2.70, 0, 2.17), (1.5, 2.22, .92), YEL, "paint", .1, 3, taper=nose)
b.box((2.64, 0, 2.68), (1.42, 2.1, .1), CRM, "paint", .04, 2)
g = math.radians(-9)
from mathutils import Euler
b.box((3.40, 0, 2.17), (.05, 1.86, .66), "#0d1a22", "glass", .04, 2, rot=Euler((0, g, 0)).to_matrix())
b.box((3.41, 0, 2.17), (.07, .05, .66), YEL, "paint", .01, rot=Euler((0, g, 0)).to_matrix())
b.box((3.45, 0, 2.62), (.42, 2.16, .06), GRN, "paint", .02, rot=Euler((0, math.radians(14), 0)).to_matrix())
for s in (-1, 1):
    b.box((2.78, s * 1.105, 2.15), (.86, .04, .56), "#0d1a22", "glass", .03, 2)
    b.box((2.78, s * 1.155, 1.35), (.98, .02, .72), "#f3bb2a", "paint", .015)
    b.box((2.78, s * 1.162, 1.18), (.9, .02, .12), RED, "paint", .005)
    b.box((2.5, s * 1.18, 1.62), (.16, .03, .04), STEEL, "metal", .01)
    b.box((2.95, s * 1.14, .84), (.5, .16, .06), INK, "metal", .01)
    b.rod((3.35, s * 1.1, 2.4), (3.62, s * 1.34, 2.3), .016, INK); b.rod((3.35, s * 1.1, 1.75), (3.62, s * 1.34, 1.9), .016, INK)
    b.box((3.62, s * 1.36, 2.08), (.05, .2, .42), INK, "metal", .02)
    b.box((3.56, s * .86, 1.12), (.06, .36, .26), STEEL, "metal", .03, 2); b.cyl((3.6, s * .86, 1.12), .105, .05, "#fff3d0", "lamp", "X", 16)
    b.box((3.58, s * .58, 1.12), (.05, .1, .2), "#f07a14", "lamp", .01)
    b.box((2.1, s * 1.16, .95), (.36, .06, .4), INK, "rubber", .02)
b.box((3.56, 0, 1.13), (.04, .92, .34), INK, "metal", .02)
for z in (1.0, 1.08, 1.16, 1.24): b.box((3.585, 0, z), (.03, .88, .025), "#cfd5da", "metal", .004)
b.box((3.57, 0, 1.5), (.03, 1.9, .24), CRM, "paint", .02)
b.poly([(3.588, 0.93, 1.39), (3.588, -.93, 1.39), (3.588, -.93, 1.61), (3.588, .93, 1.61)][::-1], CRM, "sign")
b.box((3.66, 0, .72), (.2, 2.36, .28), "#e9e4d6", "paint", .05, 2)
for i in range(9): b.box((3.765, -1.05 + i * .2625, .72), (.012, .12, .28), RED if i % 2 else INK, "paint", .003)
b.box((3.78, 0, .72), (.02, .46, .13), "#f2f2ee", "paint", .005)
b.cyl((1.72, -1.02, 2.15), .06, 1.9, "#4a4d50", "metal", "Z", 10)
# wooden body
L0, L1, W, Z0, H = -3.95, 1.62, 1.2, 1.12, 1.28
b.box(((L0 + L1) / 2, 0, Z0 - .07), (L1 - L0, 2 * W, .14), "#7a5230", "cloth", .01)
for s in (-1, 1):
    y = s * W
    for k, c in enumerate((BLU, YEL, YEL, GRN)): b.box(((L0 + L1) / 2, y, Z0 + .16 + k * .32), (L1 - L0, .06, .3), c, "paint", .015, vary=.05)
    for i in range(9):
        x = L0 + .06 + i * (L1 - L0 - .12) / 8; b.box((x, y + s * .05, Z0 + H / 2 - .02), (.1, .07, H + .14), RED, "paint", .015)
    for i in range(8):  # a painted flower in every panel
        x = L0 + .06 + (i + .5) * (L1 - L0 - .12) / 8; zc = Z0 + .64
        b.cyl((x, y + s * .036, zc), .1, .016, CRM, "paint", "Y", 14)
        for q in range(6): b.cyl((x + .15 * math.cos(q * TAU / 6), y + s * .034, zc + .15 * math.sin(q * TAU / 6)), .066, .012, RED if q % 2 else "#e35f86", "paint", "Y", 9)
        b.cyl((x, y + s * .044, zc), .045, .016, YEL, "paint", "Y", 10)
        for sx in (-1, 1): b.box((x + sx * .24, y + s * .034, zc), (.05, .01, .16), GRN, "paint", .004, rot=Euler((0, sx * .7, 0)).to_matrix())
    b.box(((L0 + L1) / 2, y, Z0 + H + .05), (L1 - L0 + .06, .12, .09), CRM, "paint", .02)
    b.box(((L0 + L1) / 2 - .1, s * 1.12, .62), (3.0, .04, .05), INK, "metal", .01); b.box(((L0 + L1) / 2 - .1, s * 1.12, .82), (3.0, .04, .05), INK, "metal", .01)
for x, c in ((L0, BLU), (L1, YEL)):
    for k in range(4): b.box((x, 0, Z0 + .16 + k * .32), (.06, 2 * W, .3), (c, YEL, CRM, GRN)[k], "paint", .015)
    for y in (-1.2, -.6, 0, .6, 1.2): b.box((x + (-.04 if x < 0 else .04), y, Z0 + H / 2), (.07, .09, H + .12), RED, "paint", .015)
b.box((1.72, 0, 2.86), (.5, 2.3, .56), BLU, "paint", .06, 2); b.box((1.99, 0, 2.86), (.03, 1.9, .34), CRM, "paint", .02)
b.box((L0 - .1, 0, .72), (.1, 2.2, .16), "#e9e4d6", "paint", .02)
for s in (-1, 1): b.box((L0 - .16, s * .9, .74), (.04, .26, .11), "#d3140c", "tail", .01); b.box((L0 + .55, s * .92, .62), (.05, .5, .46), INK, "rubber", .01)
b.cyl((.75, .8, .72), .26, .9, "#33373b", "metal", "X", 16, bevel=.03); b.box((.6, -.86, .74), (.7, .4, .42), "#33373b", "metal", .03)
for x in (-2.35,): b.cyl((x, 0, .5), .09, 1.9, INK, "metal", "Y", 10); b.cyl((x, 0, .5), .2, .4, INK, "metal", "Y", 12, bevel=.05)
b.cyl((2.45, 0, .5), .07, 1.8, INK, "metal", "Y", 10)
b.done()

b = Build("wheel")  # axle along y, tyre centred at the origin
b.cyl((0, 0, 0), .5, .28, "#17181a", "rubber", "Y", 28, bevel=.05)
for i in range(28):
    a = i * TAU / 28; b.box((.497 * math.cos(a), 0, .497 * math.sin(a)), (.03, .24, .05), "#0f1011", "rubber", 0, rot=Euler((0, -a, 0)).to_matrix())
b.cyl((0, 0, 0), .31, .3, "#c9a21a", "metal", "Y", 20, bevel=.02); b.cyl((0, 0, 0), .2, .32, "#2b2d30", "metal", "Y", 16); b.cyl((0, 0, 0), .1, .4, "#b3261c", "metal", "Y", 12, bevel=.02)
for i in range(8): a = i * TAU / 8; b.cyl((.155 * math.cos(a), 0, .155 * math.sin(a)), .02, .37, "#d5d8db", "metal", "Y", 6)
b.done(.8, False)

JUTE = "#c39a5e"
b = Build("load_sacks")
for lay in range(4):
    zz = Z0 + .2 + lay * .4; nx = 5 if lay < 3 else 4
    for i in range(nx):
        for s in (-1, 1): b.sack((L0 + .62 + (i + (.5 if lay == 3 else 0)) * 1.08, s * (.56 if lay < 3 else .46), zz), (1.12, 1.1, .46), JUTE, R.uniform(-.05, .05), 2)
for x in (-2.9, -1.2, .5): b.rod((x, -1.26, Z0 + 1.4), (x, 0, Z0 + 1.72), .02, "#e8e2cf", "cloth"); b.rod((x, 1.26, Z0 + 1.4), (x, 0, Z0 + 1.72), .02, "#e8e2cf", "cloth")
b.done(1, False)

b = Build("load_crates")
for lay in range(3):
    for i in range(7):
        for j in range(3):
            if lay == 2 and R.random() < .12: continue
            c = (L0 + .5 + i * .76, -.74 + j * .74, Z0 + .26 + lay * .5); col = ("#1c6fb5", "#c2312a", "#1f7a45")[(i * 2 + j + lay) % 3]
            if lay < 2: b.box(c, (.7, .68, .46), col, "paint", .03); continue
            for d in ((.34, 0, .02, .68), (-.34, 0, .02, .68), (0, .33, .7, .02), (0, -.33, .7, .02)): b.box((c[0] + d[0], c[1] + d[1], c[2]), (d[2] + .02, d[3] + .02, .46), col, "paint", .008)
            for q in range(15):
                t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=1, radius=.092)
                bmesh.ops.transform(t, matrix=Matrix.Translation((c[0] - .24 + .12 * (q % 5), c[1] - .2 + .2 * (q // 5), c[2] + .17 + R.uniform(0, .07))), verts=t.verts); b.put(t, "#d32c17" if q % 4 else "#e2641c", "paint", .12, True)
b.done(1, False)

# --- the godown: whitewashed brick, corrugated tin roof, loading bay ---------------------------------------------------------
b = Build("godown")
GX, GY, GZ, RZ = 17.0, 9.0, 4.6, 7.6
b.box((0, 0, .25), (GX + 2.4, GY + 3.4, .5), "#a9a398", "cloth", .06)
b.box((0, 0, .5 + GZ / 2), (GX, GY, GZ), "#e6dcc4", "cloth", .05)
b.box((0, 0, .95), (GX + .08, GY + .08, .9), "#9c4a32", "cloth", .02)
for i in range(7):
    x = -GX / 2 + i * GX / 6
    for s in (-1, 1): b.box((x, s * GY / 2, .5 + GZ / 2), (.42, .3, GZ), "#d5c7a6", "cloth", .03)
for s in (-1, 1): b.poly([(s * GX / 2, -GY / 2, .5 + GZ), (s * GX / 2, GY / 2, .5 + GZ), (s * GX / 2, 0, RZ)][::s], "#e6dcc4", "cloth"); b.box((s * (GX / 2 + .03), 0, 6.1), (.08, 1.5, .8), "#4d5a55", "metal", .02)
def tin(s):  # a corrugated sheet, eave to ridge
    t = bmesh.new(); n = 116; X = GX + 1.8; rows = []
    for j in range(5):
        k = j / 4; y = s * (GY / 2 + .9) * (1 - k); z = .5 + GZ - .42 + (RZ - (.5 + GZ - .42) + .1) * k
        rows.append([t.verts.new((-X / 2 + X * i / n, y, z + .055 * math.sin(i * TAU / 4) + .02 * (j % 2))) for i in range(n + 1)])
    for j in range(4):
        for i in range(n): t.faces.new([rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]][::s])
    fs = b.put(t, "#9fb0b6", "metal", 0, False)
    for f in fs:
        c = f.calc_center_median(); w = noise.noise(Vector((c.x * .35, c.y * .5, 3))); rust = max(0, w) * 1.1
        for l in f.loops: q = l[b.col]; l[b.col] = (q[0] * (1 - rust) + rust * .30, q[1] * (1 - rust) + rust * .115, q[2] * (1 - rust) + rust * .05, 1)
for s in (-1, 1): tin(s)
b.box((0, 0, RZ + .16), (GX + 1.9, .6, .1), "#7f9097", "metal", .03)
for x in (-5.2, 0.0): 
    b.box((x, -GY / 2 - .06, 2.35), (3.4, .16, 3.7), "#2c2118", "cloth", .02); b.box((x, -GY / 2 - .16, 4.05), (3.5, .24, .5), "#1f7a45", "metal", .05)
    for i in range(3): b.box((x, -GY / 2 - .15, 3.72 - i * .1), (3.3, .05, .085), "#2c8a52", "metal", .02)
    for q in range(8): b.sack((x - 1.1 + (q % 3) * 1.1, -GY / 2 - .12, .8 + (q // 3) * .5), (1.06, .5, .55), JUTE, 0, 1)
b.box((5.4, -GY / 2 - .05, 1.75), (1.3, .12, 2.5), "#1f5f8a", "paint", .02)
for x in (3.4, 7.3): b.box((x, -GY / 2 - .05, 2.9), (1.2, .12, 1.1), "#23323a", "glass", .02); [b.box((x + q, -GY / 2 - .13, 2.9), (.05, .04, 1.1), "#1f7a45", "metal", 0) for q in (-.4, -.13, .13, .4)]
b.box((-2.6, -GY / 2 - 1.6, 4.45), (11.4, 3.0, .08), "#a7b6bb", "metal", .02, rot=Euler((math.radians(9), 0, 0)).to_matrix())
for x in (-8.0, -4.4, -.8, 2.8): b.rod((x, -GY / 2 - 2.9, .5), (x, -GY / 2 - 2.9, 4.2), .08, "#5e6b70")
b.box((-2.6, -GY / 2 - 1.85, .6), (12.4, 3.7, 1.2), "#bdb6a8", "cloth", .05)
b.cyl((7.4, 3.0, 9.2), .85, 1.7, "#15181a", "rubber", "Z", 18, bevel=.12); [b.rod((7.4 + dx, 3.0 + dy, 5.4), (7.4 + dx, 3.0 + dy, 8.4), .07, "#6b7478") for dx in (-.7, .7) for dy in (-.7, .7)]
b.box((7.4, 3.0, 8.35), (1.9, 1.9, .1), "#6b7478", "metal", .02)
b.done(.9)

# --- one layer of the stack: ten sacks, and a light version for the country view ----------------------------------------------
def layer(name, cuts):
    b = Build(name)
    for i in range(2):
        for j in range(4): b.sack((-1.56 + i * 3.12, -2.34 + j * 1.56, .42), (3.2, 1.66, .98), JUTE, R.uniform(-.03, .03), cuts)
    b.done(.8, False)
layer("sacks", 3); layer("sacks_lo", 1)

# --- one storey of the empty rack (shortage) ----------------------------------------------------------------------------------
b = Build("rack"); OR = "#d9480f"
for x in (-2.7, 2.7):
    for y in (-2.7, 2.7): b.box((x, y, .4), (.36, .36, .82), OR, "paint", .03)
for s in (-1, 1): b.box((0, s * 2.7, .74), (5.4, .2, .16), OR, "paint", .02); b.box((s * 2.7, 0, .74), (.2, 5.4, .16), OR, "paint", .02)
for i in range(5): b.box((-2.2 + i * 1.1, 0, .7), (.5, 5.2, .07), "#b98a55", "cloth", .015, vary=.12)
b.done(.7, False)

# --- a roadside tree ----------------------------------------------------------------------------------------------------------
b = Build("tree")
b.rod((0, 0, -.2), (.12, .05, 3.0), .2, "#5b4632", "cloth", 8)
for q in range(4): a = q * TAU / 4 + .4; b.rod((.1, .05, 2.4), (1.2 * math.cos(a), 1.2 * math.sin(a), 4.1), .09, "#5b4632", "cloth", 5)
LEAFN = []  # every leaf spray is one bent card; its normal points out of the crown, so the crown is lit as one round mass
for q in range(11):
    a = q * 2.4; rr = 0 if q == 0 else 1.25 + .5 * (q % 3) / 2; c = Vector((rr * math.cos(a), rr * math.sin(a), 5.7 if q == 0 else 4.0 + .55 * (q % 4))); rad = 1.6 if q == 0 else 1.2
    for i in range(130):
        d = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(.25, 1))).normalized(); at = c + d * rad * R.uniform(.62, 1.06) * (1 + .3 * noise.noise(d * 2 + c)); at.z = c.z + (at.z - c.z) * .8
        u = d.cross(Vector((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-1, 1)))).normalized(); v = (d.cross(u) + d * R.uniform(-.7, .5)).normalized(); L = R.uniform(.26, .44); w = L * .42
        up = max(0, min(1, (at.z - 3.0) / 4)); k = .55 + .6 * up
        t = bmesh.new(); t.faces.new([t.verts.new(at + x) for x in (-v * L, u * w, v * L, -u * w)])
        fs = b.put(t, ("#365f22", "#46752b", "#5d8b36", "#2c5220")[R.randrange(4)], "leaf", .2)
        for f in fs:
            for l in f.loops: l[b.col] = (*[x * k for x in l[b.col][:3]], 1)
        LEAFN.append((at - Vector((0, 0, 3.9))).normalized())
o = b.done(-1); me = o.data; first = len(me.polygons) - len(LEAFN); nn = [Vector(l.vector) for l in me.corner_normals]
for p, d in zip(list(me.polygons)[first:], LEAFN):
    for li in p.loop_indices: nn[li] = d
me.normals_split_custom_set(nn)

for o in sc.objects: o.data.validate()
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in sc.objects}; print("TRIS", tris)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=False, export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True, export_texcoords=False, export_materials="EXPORT")

if SHOT:  # one picture of everything, to look at
    lay = dict(truck=(0, 0, 0), godown=(-3, 15, 0), sacks=(9, 6, 0), sacks_lo=(9, 13, 0), rack=(16, 6, 0), tree=(-9, 5, 0), load_sacks=(0, 0, 0), load_crates=(0, -6, 0), wheel=(2.45, 1, .5))
    for o in list(sc.objects): o.location = lay[o.name]
    W0 = sc.objects["wheel"]
    for x, y in ((2.45, -1), (-2.35, 1), (-2.35, -1)): c = W0.copy(); c.location = (x, y, .5); sc.collection.objects.link(c)
    T = sc.objects["truck"].copy(); T.location = (0, -6, 0); sc.collection.objects.link(T)
    bpy.ops.mesh.primitive_plane_add(size=200); p = bpy.context.object; m = bpy.data.materials.new("g"); m.use_nodes = True; m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.16, .2, .1, 1); p.data.materials.append(m)
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 4; sun.data.angle = .02; sun.rotation_euler = (.8, .25, .6); sc.collection.objects.link(sun)
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.5, .65, .9, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .7
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); cam.location = (17, -21, 11); cam.rotation_euler = (Vector((1.5, 2, 1.6)) - cam.location).to_track_quat("-Z", "Y").to_euler(); cam.data.lens = 33; sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1400, 820; sc.view_settings.view_transform = "AgX"; sc.render.filepath = SHOT
    bpy.ops.render.render(write_still=True)
