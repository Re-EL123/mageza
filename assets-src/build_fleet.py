import bpy, math, os
from mathutils import Vector, Matrix

def mat(name, color, rough=0.5, metal=0.0, emission=None, estr=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = estr
    if coat:
        try:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = 0.25
        except Exception: pass
    return m

DARK   = mat("DarkTrimF", (0.05,0.05,0.06), 0.7, 0.2)
CHROME = mat("ChromeF", (0.85,0.88,0.92), 0.16, 1.0)
GLASS  = mat("GlassF", (0.05,0.09,0.13), 0.06, 0.2)
TYRE   = mat("TyreF", (0.03,0.03,0.03), 0.95, 0.0)
RIM    = mat("RimF", (0.75,0.78,0.82), 0.3, 0.9)
LENS_W = mat("LensWF", (1.0,0.95,0.8), 0.2, 0.1, emission=(1.0,0.9,0.65), estr=0.7)
LENS_R = mat("LensRF", (0.7,0.02,0.02), 0.3, 0.1, emission=(1.0,0.05,0.03), estr=0.5)
LENS_A = mat("LensAF", (0.95,0.5,0.05), 0.3, 0.1, emission=(1.0,0.55,0.05), estr=0.5)
YELLOW = mat("TaxiYellowF", (0.98,0.72,0.05), 0.45, 0.05)
WHITE_T= mat("SignWhiteF", (0.92,0.92,0.9), 0.5, 0.0)
AMBER_T= mat("AmberLEDF", (0.1,0.06,0.0), 0.4, 0.0, emission=(1.0,0.62,0.05), estr=2.2)
TRIM   = mat("TrimF", (0.08,0.08,0.09), 0.75, 0.1)
SEAT   = mat("SeatF", (0.12,0.16,0.28), 0.95, 0.0)

def get_coll(name):
    if name in bpy.data.collections:
        c = bpy.data.collections[name]
        for o in list(c.objects): bpy.data.objects.remove(o, do_unlink=True)
        return c
    c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c); return c

def put(obj, coll):
    coll.objects.link(obj)
    try: bpy.context.scene.collection.objects.unlink(obj)
    except Exception: pass
    return obj

def box(name, loc, size, material, rot=(0,0,0), bevel=0.0, coll=None):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.dimensions = size
    if material: o.data.materials.append(material)
    if bevel > 0:
        mod = o.modifiers.new("bev", 'BEVEL'); mod.width = bevel; mod.segments = 3
    return put(o, coll)

def cyl(name, loc, radius, depth, material, rot=(0,0,0), verts=20, coll=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    if material: o.data.materials.append(material)
    return put(o, coll)

def tube(name, p1, p2, r, material, coll=None):
    a, b = Vector(p1), Vector(p2); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=r, depth=d.length, location=(a+b)/2)
    o = bpy.context.active_object; o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0,0,1)).rotation_difference(d.normalized())
    if material: o.data.materials.append(material)
    return put(o, coll)

def text_obj(body, loc, size, material, rot=(0,0,0), coll=None):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = "TXT_" + body[:16].replace(" ", "_")
    o.data.body = body; o.data.size = size
    o.data.align_x = 'CENTER'; o.data.align_y = 'CENTER'; o.data.extrude = 0.012
    if material: o.data.materials.append(material)
    return put(o, coll)

def profile_body(name, profile, width, material, coll, bevel_w=0.05):
    W2 = width/2 - 0.04
    verts = [(x,-W2,z) for x,z in profile] + [(x,W2,z) for x,z in profile]
    n = len(profile); faces = []
    for i in range(n):
        j = (i+1) % n; faces.append((i, j, j+n, i+n))
    faces.append(tuple(range(n-1,-1,-1))); faces.append(tuple(range(n, 2*n)))
    mesh = bpy.data.meshes.new(name + "Mesh"); mesh.from_pydata(verts, [], faces); mesh.update()
    o = bpy.data.objects.new(name, mesh); coll.objects.link(o)
    mesh.materials.append(material)
    bev = o.modifiers.new("bev", 'BEVEL'); bev.width = bevel_w; bev.segments = 3; bev.limit_method = 'ANGLE'
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    except Exception: pass
    o.select_set(False)
    return o

def wheel(coll, prefix, x, y, R, tube_r):
    bpy.ops.mesh.primitive_torus_add(location=(x,y,R), major_radius=R-tube_r, minor_radius=tube_r, major_segments=24, minor_segments=12)
    t = bpy.context.active_object; t.name = prefix + "_Tyre"; t.rotation_euler = (0, math.pi/2, 0); t.data.materials.append(TYRE); put(t, coll)
    cyl(prefix + "_Rim", (x,y,R), R-tube_r-0.02, 0.22, RIM, rot=(math.pi/2,0,0), coll=coll)
    for si in range(5):
        a = si * math.pi*2/5
        sp = box(f"{prefix}_Spoke_{si}", (x+math.sin(a)*0.09, y, R+math.cos(a)*0.09), (0.05,0.26,R*0.85), CHROME, coll=coll)
        sp.rotation_euler = (0, a, 0)
    cyl(prefix + "_Well", (x, y*0.88, R), R+0.1, 0.07, DARK, rot=(math.pi/2,0,0), coll=coll)

def lights_front(coll, x, yOff, z, w=0.52):
    for s in (-1,1):
        box(f"HeadHouse_{s}", (x, s*yOff, z), (0.1,w,0.26), DARK, bevel=0.03, coll=coll)
        for k in (-0.13,0.13):
            cyl(f"HeadLens_{s}_{k}", (x+0.06, s*yOff+k, z), 0.085, 0.06, LENS_W, rot=(0,math.pi/2,0), coll=coll)
        box(f"IndF_{s}", (x+0.05, s*(yOff+w*0.62), z), (0.06,0.16,0.2), LENS_A, bevel=0.02, coll=coll)

def lights_rear(coll, x, yOff, z):
    for s in (-1,1):
        box(f"Tail_{s}", (x, s*yOff, z), (0.07,0.44,0.24), LENS_R, bevel=0.02, coll=coll)
        box(f"TailInd_{s}", (x, s*yOff, z+0.2), (0.07,0.44,0.11), LENS_A, bevel=0.02, coll=coll)

def mirrors(coll, x, ySurf, z):
    for s in (-1,1):
        tube(f"MirStalk_{s}", (x, s*ySurf, z), (x+0.12, s*(ySurf+0.26), z+0.08), 0.03, DARK, coll)
        box(f"Mirror_{s}", (x+0.12, s*(ySurf+0.28), z+0.06), (0.07,0.09,0.32), DARK, bevel=0.02, coll=coll)

def plate_text(coll, x, z, body="GP 104-223"):
    box("Plate", (x,0,z), (0.03,0.92,0.3), WHITE_T, coll=coll)
    return text_obj(body, (x-0.03 if x<0 else x+0.03, 0, z), 0.17, mat("PlateTxt"+str(abs(x)), (0.08,0.08,0.09), 0.5), rot=(0,-math.pi/2,0) if x<0 else (0,math.pi/2,0), coll=coll)

def transform_objects(objs, origin, yaw):
    bpy.context.view_layer.update()
    M = Matrix.Translation(Vector(origin)) @ Matrix.Rotation(yaw, 4, 'Z')
    for o in objs:
        o.matrix_world = M @ o.matrix_world

# ================= HERO SEDAN =================
sedan = get_coll("HeroSedan")
sedan_profile = [(2.02,0.32),(2.28,0.52),(2.3,0.8),(2.0,0.92),(1.25,0.98),(0.78,1.38),(0.5,1.44),
                 (-0.25,1.44),(-1.05,1.04),(-1.92,0.96),(-2.22,0.82),(-2.18,0.44),(-1.9,0.32),(1.8,0.31)]
body = profile_body("Sedan_Body", sedan_profile, 1.82, mat("SedanBlue", (0.08,0.22,0.62), 0.3, 0.2, coat=0.8), sedan, 0.045)
# glasshouse: side glass + windshield + rear glass
for s in (-1,1):
    box(f"SedanSideGlass_{s}", (-0.1, s*0.9, 1.19), (1.85,0.05,0.42), GLASS, bevel=0.03, coll=sedan)
    box(f"SedanPillar_{s}", (-0.15, s*0.93, 1.19), (0.09,0.04,0.44), DARK, coll=sedan)
    box(f"SedanStripe_{s}", (0,s*0.925,0.78), (3.6,0.03,0.07), CHROME, coll=sedan)
    for dz in (-0.55,0.45):
        box(f"SedanSeam_{s}_{dz}", (dz, s*0.925, 0.75), (0.04,0.03,0.55), DARK, coll=sedan)
box("SedanWindshield", (1.02,0,1.19), (0.62,1.62,0.05), GLASS, rot=(0,-0.72,0), bevel=0.02, coll=sedan)
box("SedanRearGlass", (-0.68,0,1.24), (0.62,1.5,0.05), GLASS, rot=(0,0.72,0), bevel=0.02, coll=sedan)
box("SedanGrille", (2.31,0,0.72), (0.07,1.05,0.3), DARK, bevel=0.02, coll=sedan)
for i in range(3): box(f"SedanGrilleSlat_{i}", (2.36,0,0.64+i*0.09), (0.03,0.95,0.04), CHROME, coll=sedan)
lights_front(sedan, 2.3, 0.6, 0.82)
lights_rear(sedan, -2.24, 0.6, 0.85)
mirrors(sedan, 0.85, 0.92, 1.22)
box("SedanFin", (-0.55,0,1.52), (0.3,0.05,0.16), mat("SedanBlue2",(0.08,0.22,0.62),0.35,0.2,coat=0.8), bevel=0.03, coll=sedan)
box("SedanDash", (1.15,0,1.05), (0.45,1.5,0.3), TRIM, bevel=0.06, coll=sedan)
for (wx,wy,wn) in [(1.45,-0.84,"FL"),(1.45,0.84,"FR"),(-1.45,-0.84,"RL"),(-1.45,0.84,"RR")]:
    wheel(sedan, "Sedan"+wn, wx, wy, 0.34, 0.105)
box("SedanBumperF", (2.28,0,0.48), (0.22,1.8,0.3), DARK, bevel=0.06, coll=sedan)
box("SedanBumperR", (-2.2,0,0.48), (0.22,1.8,0.3), DARK, bevel=0.06, coll=sedan)
cyl("SedanExhaust", (-2.35,0.5,0.3), 0.05, 0.35, CHROME, rot=(0,math.pi/2,0), coll=sedan)
plate_text(sedan, -2.26, 0.62)
transform_objects(list(sedan.objects), (16,7,0), -0.5)

# ================= HERO BAKKIE =================
bakkie = get_coll("HeroBakkie")
bakkie_profile = [(2.35,0.34),(2.58,0.6),(2.6,0.95),(2.3,1.08),(1.55,1.12),(1.1,1.62),(0.85,1.88),
                  (-0.95,1.9),(-1.05,1.28),(-2.45,1.28),(-2.58,1.5),(-2.6,0.62),(-2.4,0.38),(2.1,0.33)]
body = profile_body("Bakkie_Body", bakkie_profile, 1.92, mat("BakkieWhite", (0.92,0.92,0.9), 0.38, 0.15, coat=0.6), bakkie, 0.05)
for s in (-1,1):
    box(f"BakkieSideGlass_{s}", (0.55, s*0.94, 1.52), (1.5,0.05,0.5), GLASS, bevel=0.03, coll=bakkie)
    box(f"BakkieSeam_{s}", (0.1, s*0.965, 1.0), (0.045,0.03,0.85), DARK, coll=bakkie)
    box(f"SideStep_{s}", (0.7, s*1.04, 0.42), (1.3,0.22,0.1), DARK, bevel=0.03, coll=bakkie)
    box(f"RoofRail_{s}", (0.3, s*0.55, 1.98), (1.7,0.07,0.07), DARK, coll=bakkie)
box("BakkieWindshield", (1.32,0,1.4), (0.72,1.68,0.05), GLASS, rot=(0,-0.62,0), bevel=0.02, coll=bakkie)
box("BedLiner", (-1.78,0,1.3), (2.35,1.62,0.08), DARK, coll=bakkie)
text_obj("MAGEZA 4x4", (-2.64,0,1.35), 0.3, YELLOW, rot=(0,-math.pi/2,0), coll=bakkie)
box("BakkieGrille", (2.61,0,0.95), (0.07,1.25,0.42), DARK, bevel=0.02, coll=bakkie)
for i in range(3): box(f"BakkieSlat_{i}", (2.66,0,0.85+i*0.12), (0.03,1.15,0.05), CHROME, coll=bakkie)
lights_front(bakkie, 2.62, 0.68, 1.05)
lights_rear(bakkie, -2.62, 0.68, 1.05)
mirrors(bakkie, 1.35, 0.98, 1.5)
for s in (-1,1):
    tube(f"BullbarUpright_{s}", (2.82,s*0.62,0.5), (2.82,s*0.62,1.25), 0.05, DARK, bakkie)
tube("BullbarTop", (2.82,-0.64,1.22), (2.82,0.64,1.22), 0.05, DARK, bakkie)
tube("BullbarMid", (2.82,-0.64,0.88), (2.82,0.64,0.88), 0.045, DARK, bakkie)
box("BakkieDash", (1.55,0,1.28), (0.5,1.6,0.32), TRIM, bevel=0.05, coll=bakkie)
for (wx,wy,wn) in [(1.7,-0.92,"FL"),(1.7,0.92,"FR"),(-1.7,-0.92,"RL"),(-1.7,0.92,"RR")]:
    wheel(bakkie, "Bakkie"+wn, wx, wy, 0.4, 0.12)
plate_text(bakkie, -2.64, 0.66)
transform_objects(list(bakkie.objects), (-14,8,0), 0.55)

# ================= HERO SPRINTER (22-seater) =================
sprinter = get_coll("HeroSprinter")
spr_profile = [(3.3,0.36),(3.45,0.66),(3.42,1.15),(2.95,1.42),(2.2,2.5),(1.75,2.78),
               (-2.9,2.82),(-3.32,2.6),(-3.45,1.2),(-3.35,0.5),(-3.1,0.35),(3.0,0.34)]
body = profile_body("Sprinter_Body", spr_profile, 2.16, mat("SprinterSilver", (0.82,0.86,0.9), 0.34, 0.2, coat=0.7), sprinter, 0.06)
for s in (-1,1):
    box(f"SprinterStripe_{s}", (-0.2, s*1.09, 1.15), (6.0,0.035,0.34), YELLOW, coll=sprinter)
    for i,wx in enumerate((2.2,1.0,-0.2,-1.4,-2.6)):
        box(f"SprinterWin_{s}_{i}", (wx, s*1.09, 1.98), (1.02,0.05,0.66), GLASS, bevel=0.03, coll=sprinter)
    text_obj("SPRINTER 22", (-0.2, s*1.115, 1.42), 0.36, DARK, rot=(math.pi/2,0,0) if s<0 else (math.pi/2,0,math.pi), coll=sprinter)
    for az in (2.15,-2.15):
        cyl(f"SprinterWell_{s}_{az}", (az, s*0.98, 0.45), 0.52, 0.08, DARK, rot=(math.pi/2,0,0), coll=sprinter)
box("SprinterShield", (2.62,0,1.98), (1.05,1.8,0.05), GLASS, rot=(0,-0.98,0), bevel=0.02, coll=sprinter)
box("SprinterGrille", (3.44,0,1.05), (0.08,1.3,0.44), DARK, bevel=0.02, coll=sprinter)
lights_front(sprinter, 3.44, 0.72, 1.12)
lights_rear(sprinter, -3.46, 0.75, 1.12)
mirrors(sprinter, 2.45, 1.1, 1.95)
box("SprinterDash", (2.75,0,1.5), (0.5,1.8,0.35), TRIM, bevel=0.05, coll=sprinter)
for r,rowx in enumerate((1.6,0.5,-0.6,-1.7,-2.7)):
    for s in (-1,1):
        box(f"SprinterSeat_{r}_{s}", (rowx, s*0.52, 1.05), (0.55,0.54,0.55), SEAT, bevel=0.06, coll=sprinter)
        box(f"SprinterBack_{r}_{s}", (rowx-0.28, s*0.52, 1.5), (0.16,0.54,0.95), SEAT, rot=(0,0.12,0), bevel=0.05, coll=sprinter)
for (wx,wy,wn) in [(2.15,-1.02,"FL"),(2.15,1.02,"FR"),(-2.15,-1.02,"RL"),(-2.15,1.02,"RR")]:
    wheel(sprinter, "Sprinter"+wn, wx, wy, 0.42, 0.13)
plate_text(sprinter, -3.5, 0.66)
transform_objects(list(sprinter.objects), (-3,14,0), -0.35)

# ================= RANK SET: Poly Haven asphalt material =================
rank_coll = bpy.data.collections.get("TaxiRank")
if rank_coll:
    asphalt_mat = bpy.data.materials.new("AsphaltPH"); asphalt_mat.use_nodes = True
    nt = asphalt_mat.node_tree; bsdf = nt.nodes.get("Principled BSDF")
    def _img(path, srgb=True):
        im = bpy.data.images.load(path)
        im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
        tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = im
        return tex
    try:
        diff = _img("/tmp/opencode/tex/asphalt_diff.jpg", True)
        rgh = _img("/tmp/opencode/tex/asphalt_rough.jpg", False)
        nt.links.new(diff.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(rgh.outputs["Color"], bsdf.inputs["Roughness"])
        bsdf.inputs["Roughness"].default_value = 1.0
        mapping = nt.nodes.new("ShaderNodeMapping"); mapping.inputs["Scale"].default_value = (10,10,10)
        tc = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(tc.outputs["Generated"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], diff.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], rgh.inputs["Vector"])
        print("ASPHALT_TEXTURE_APPLIED")
    except Exception as e:
        print("ASPHALT_TEXTURE_FAILED", e)
    for o in rank_coll.objects:
        if o.name == "RankGround":
            o.data.materials.clear(); o.data.materials.append(asphalt_mat)
            o.scale = (0.55,0.55,1.0)
            bpy.context.view_layer.objects.active = o; o.select_set(True)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            o.select_set(False)

# ================= EXPORTS =================
def convert_texts(coll):
    for o in list(coll.objects):
        if o.type == 'FONT':
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
            bpy.context.view_layer.objects.active = o
            try:
                if o.parent: o.parent = None
                bpy.ops.object.convert(target='MESH')
            except Exception: pass
    bpy.ops.object.select_all(action='DESELECT')

def export_coll(coll_name, filepath):
    coll = bpy.data.collections[coll_name]
    convert_texts(coll)
    bpy.ops.object.select_all(action='DESELECT')
    objs = [o for o in coll.objects if o.type == 'MESH']
    for o in objs: o.select_set(True)
    if objs: bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=filepath, export_format='GLB', use_selection=True, export_apply=True)
    bpy.ops.object.select_all(action='DESELECT')
    print("EXPORTED", filepath, len(objs))

os.makedirs("/home/akani/mageza/assets", exist_ok=True)
os.makedirs("/home/akani/mageza/assets-src", exist_ok=True)
export_coll("HeroSedan", "/home/akani/mageza/assets/hero-sedan.glb")
export_coll("HeroBakkie", "/home/akani/mageza/assets/hero-bakkie.glb")
export_coll("HeroSprinter", "/home/akani/mageza/assets/hero-sprinter.glb")
if rank_coll: export_coll("TaxiRank", "/home/akani/mageza/assets/rank-set.glb")
bpy.ops.wm.save_as_mainfile(filepath="/home/akani/mageza/assets-src/fleet.blend")
print("FLEET_DONE")
