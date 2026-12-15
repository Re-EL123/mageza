import bpy, math, os
from mathutils import Vector, Matrix

# ---- clean scene ----
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for coll in list(bpy.data.collections):
    if coll.name != "Collection":
        bpy.data.collections.remove(coll)

def mat(name, color, rough=0.5, metal=0.0, alpha=1.0, emission=None, estr=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        m.surface_render_method = 'DITHERED'
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = estr
    if coat:
        try:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = 0.25
        except Exception:
            pass
    return m

PAINT   = mat("QuantumWhite", (0.92,0.93,0.94), 0.32, 0.15, coat=0.7)
GLASS   = mat("TintedGlass", (0.05,0.09,0.13), 0.06, 0.2, alpha=0.96)
DARK    = mat("DarkTrim", (0.05,0.05,0.06), 0.7, 0.2)
CHROME  = mat("Chrome", (0.85,0.88,0.92), 0.16, 1.0)
YELLOW  = mat("TaxiYellow", (0.98,0.72,0.05), 0.45, 0.05)
TYRE    = mat("Tyre", (0.03,0.03,0.03), 0.95, 0.0)
RIM     = mat("RimAlloy", (0.75,0.78,0.82), 0.3, 0.9)
LENS_W  = mat("HeadlampLens", (1.0,0.95,0.8), 0.2, 0.1, emission=(1.0,0.9,0.65), estr=0.7)
LENS_R  = mat("TailLens", (0.7,0.02,0.02), 0.3, 0.1, emission=(1.0,0.05,0.03), estr=0.5)
LENS_A  = mat("IndicatorLens", (0.95,0.5,0.05), 0.3, 0.1, emission=(1.0,0.55,0.05), estr=0.5)
SEAT    = mat("SeatFabric", (0.12,0.16,0.28), 0.95, 0.0)
TRIM    = mat("InteriorTrim", (0.08,0.08,0.09), 0.75, 0.1)
ASPHALT = mat("Asphalt", (0.16,0.17,0.19), 0.96, 0.0)
PAVE    = mat("Pavement", (0.62,0.62,0.60), 0.95, 0.0)
LINE_Y  = mat("RankLineYellow", (0.95,0.75,0.1), 0.8, 0.0)
WOOD    = mat("BenchWood", (0.42,0.26,0.13), 0.85, 0.0)
STEEL   = mat("GalvSteel", (0.45,0.48,0.52), 0.5, 0.8)
CONE_M  = mat("ConeOrange", (0.95,0.35,0.05), 0.6, 0.0)
GREEN   = mat("HedgeGreen", (0.16,0.32,0.12), 0.95, 0.0)
SIGN_D  = mat("SignDark", (0.04,0.07,0.1), 0.55, 0.2)
AMBER_T = mat("AmberLED", (0.1,0.06,0.0), 0.4, 0.0, emission=(1.0,0.62,0.05), estr=2.2)
WHITE_T = mat("SignWhite", (0.9,0.9,0.88), 0.5, 0.0)

hero = bpy.data.collections.new("HeroQuantum")
bpy.context.scene.collection.children.link(hero)
rank = bpy.data.collections.new("TaxiRank")
bpy.context.scene.collection.children.link(rank)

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
    return put(o, coll or hero)

def cyl(name, loc, radius, depth, material, rot=(0,0,0), verts=20, coll=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    if material: o.data.materials.append(material)
    return put(o, coll or hero)

def tube(name, p1, p2, r, material, coll=None):
    a, b = Vector(p1), Vector(p2); d = b - a; mid = (a + b) / 2
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=r, depth=d.length, location=mid)
    o = bpy.context.active_object; o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0,0,1)).rotation_difference(d.normalized())
    if material: o.data.materials.append(material)
    return put(o, coll or hero)

def text_obj(body, loc, size, material, rot=(0,0,0), coll=None, extrude=0.012):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = "TXT_" + body[:18].replace(" ", "_")
    o.data.body = body; o.data.size = size
    o.data.align_x = 'CENTER'; o.data.align_y = 'CENTER'
    o.data.extrude = extrude
    if material: o.data.materials.append(material)
    return put(o, coll or hero)

# ================= HERO QUANTUM (forward = +X, up = +Z, right side = -Y) =================
# Body from side profile, extruded across width, bevelled
profile = [(2.82,0.60),(2.84,0.98),(2.55,1.24),(1.85,2.18),(1.42,2.42),
           (-2.15,2.45),(-2.62,2.28),(-2.80,1.15),(-2.72,0.50),(-2.45,0.34)]
for _cx in (-1.85, 1.85):
    for _k in range(7):
        _a = math.pi * (1 - _k/6)
        profile.append((_cx + 0.52*math.cos(_a), 0.40 + 0.52*math.sin(_a)))
    profile.append((_cx + 0.66, 0.34))
W2 = 0.93
verts = [(x,-W2,z) for x,z in profile] + [(x,W2,z) for x,z in profile]
n = len(profile)
faces = []
for i in range(n):
    j = (i+1) % n
    faces.append((i, j, j+n, i+n))
faces.append(tuple(range(n-1,-1,-1)))            # left cap (-Y)
faces.append(tuple(range(n, 2*n)))               # right cap (+Y)
body_mesh = bpy.data.meshes.new("QuantumBodyMesh")
body_mesh.from_pydata(verts, [], faces); body_mesh.update()
body = bpy.data.objects.new("Quantum_Body", body_mesh)
hero.objects.link(body)
body.data.materials.append(PAINT)
bev = body.modifiers.new("bev", 'BEVEL'); bev.width = 0.06; bev.segments = 3; bev.limit_method = 'ANGLE'
bpy.context.view_layer.objects.active = body
body.select_set(True)
try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
except Exception: pass
body.select_set(False)

# Glasshouse: windshield + side windows + rear glass
ws = box("Windshield", (2.18,0,1.78), (0.98,1.72,0.05), GLASS, rot=(0,-0.86,0), bevel=0.02)
for s in (-1,1):
    for i,wx in enumerate((1.55,0.45,-0.65,-1.75)):
        box(f"SideWin_{s}_{i}", (wx, s*0.965, 1.7), (1.02,0.05,0.6), GLASS, bevel=0.03)
    # sliding door outline (right side -Y only visual on both for symmetry of trim)
    box(f"DoorTop_{s}", (0.85, s*0.975, 1.98), (1.05,0.03,0.05), DARK)
    box(f"DoorBot_{s}", (0.85, s*0.975, 0.62), (1.05,0.03,0.05), DARK)
    for k,dx in enumerate((0.35,1.35)):
        box(f"DoorPost_{s}_{k}", (dx, s*0.975, 1.3), (0.05,0.03,1.36), DARK)
    # yellow taxi stripe + side lettering
    box(f"Stripe_{s}", (-0.1, s*0.975, 1.02), (4.9,0.035,0.32), YELLOW)
    text_obj("MAGEZA UNITED", (-0.25, s*1.005, 1.3), 0.34, DARK,
             rot=(math.pi/2,0,0) if s<0 else (math.pi/2,0,math.pi))
box("RearGlass", (-2.82,0,1.68), (0.05,1.3,0.62), GLASS, bevel=0.02)

# Interior (visible through glass): dash, RHD wheel, seat rows
box("Dash", (2.2,0,1.18), (0.5,1.7,0.34), TRIM, bevel=0.05)
bpy.ops.mesh.primitive_torus_add(location=(1.92,-0.45,1.32), rotation=(1.15,0,0), major_radius=0.17, minor_radius=0.025)
sw = bpy.context.active_object; sw.name = "SteeringWheel"; sw.data.materials.append(TRIM); put(sw, hero)
for r,rowx in enumerate((1.35,0.5,-0.35,-1.2,-2.05)):
    for s in (-1,1):
        box(f"Seat_{r}_{s}", (rowx, s*0.48, 0.92), (0.55,0.52,0.5), SEAT, bevel=0.06)
        box(f"SeatBack_{r}_{s}", (rowx-0.26, s*0.48, 1.32), (0.16,0.52,0.85), SEAT, rot=(0,0.14,0), bevel=0.05)

# Front: grille, headlights, bullbar, plate area
box("Grille", (2.8,0,1.02), (0.08,1.15,0.42), DARK, bevel=0.02)
for i in range(3):
    box(f"GrilleSlat_{i}", (2.845,0,0.92+i*0.11), (0.03,1.05,0.045), CHROME)
for s in (-1,1):
    box(f"HeadHousing_{s}", (2.79,s*0.68,1.02), (0.1,0.52,0.26), DARK, bevel=0.03)
    for k in (-0.13,0.13):
        cyl(f"HeadLens_{s}_{k}", (2.85,s*0.68+k,1.02), 0.085, 0.06, LENS_W, rot=(0,math.pi/2,0))
    box(f"IndicatorF_{s}", (2.84,s*0.93,1.02), (0.06,0.16,0.22), LENS_A, bevel=0.02)
for s in (-1,1):
    tube(f"BullbarUpright_{s}", (2.98,s*0.6,0.45), (2.98,s*0.6,1.15), 0.045, CHROME)
tube("BullbarTop", (2.98,-0.62,1.12), (2.98,0.62,1.12), 0.045, CHROME)
tube("BullbarMid", (2.98,-0.62,0.78), (2.98,0.62,0.78), 0.04, CHROME)
# Destination board + text
dest_board = box("DestBoard", (2.32,0,2.08), (0.07,1.35,0.34), SIGN_D, rot=(0,-0.62,0))
bpy.ops.object.select_all(action='DESELECT'); dest_board.select_set(True); bpy.context.view_layer.objects.active = dest_board
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
dt = text_obj("JOBURG CBD", (0,0,0), 0.24, AMBER_T, rot=(math.pi/2,0,math.pi/2))
dt.parent = dest_board
dt.matrix_parent_inverse = Matrix.Identity(4)
dt.location = (0.07,0,0); dt.rotation_euler = (math.pi/2,0,math.pi/2); dt.scale = (1,1,1)
# Roof TAXI sign
box("RoofSign", (1.35,0,2.6), (0.55,1.25,0.26), YELLOW, bevel=0.04)
for s in (-1,1):
    text_obj("TAXI", (1.35, s*0.645, 2.6), 0.2, DARK, rot=(math.pi/2,0,0) if s<0 else (math.pi/2,0,math.pi))
# Mirrors
for s in (-1,1):
    tube(f"MirrorStalk_{s}", (2.25,s*0.95,1.62), (2.38,s*1.24,1.7), 0.03, DARK)
    box(f"Mirror_{s}", (2.38,s*1.26,1.68), (0.07,0.09,0.34), DARK, bevel=0.02)
    box(f"MirrorGlass_{s}", (2.34,s*1.26,1.68), (0.03,0.07,0.28), GLASS)
# Bumpers, skirt, exhaust, rear lights + plate
box("BumperF", (2.78,0,0.52), (0.22,1.95,0.34), DARK, bevel=0.06)
box("BumperR", (-2.78,0,0.52), (0.22,1.95,0.34), DARK, bevel=0.06)
box("Skirt", (0,0,0.36), (5.2,2.02,0.3), DARK, bevel=0.08)
cyl("Exhaust", (-2.9,0.55,0.3), 0.055, 0.4, CHROME, rot=(0,math.pi/2,0))
for s in (-1,1):
    box(f"TailLight_{s}", (-2.82,s*0.72,1.0), (0.07,0.42,0.24), LENS_R, bevel=0.02)
    box(f"TailInd_{s}", (-2.82,s*0.72,1.24), (0.07,0.42,0.12), LENS_A, bevel=0.02)
box("PlateR", (-2.9,0,0.66), (0.03,0.92,0.3), WHITE_T)
text_obj("GP 104-223", (-2.93,0,0.66), 0.17, DARK, rot=(0,-math.pi/2,0))
# Wheels: torus tyre + spoke rim + dark well discs
for (wx,wy,wn) in [(1.85,-1.0,"FL"),(1.85,1.0,"FR"),(-1.85,-1.0,"RL"),(-1.85,1.0,"RR")]:
    # SA: FL in our naming = front-right etc; names only
    cyl(f"Well_{wn}", (wx,wy*0.88,0.42), 0.5, 0.08, DARK, rot=(math.pi/2,0,0))
    bpy.ops.mesh.primitive_torus_add(location=(wx,wy,0.4), rotation=(0,0,0), major_radius=0.27, minor_radius=0.13, major_segments=24, minor_segments=12)
    tyre = bpy.context.active_object; tyre.name = f"Tyre_{wn}"
    tyre.rotation_euler = (0, math.pi/2, 0)
    tyre.data.materials.append(TYRE); put(tyre, hero)
    cyl(f"Rim_{wn}", (wx,wy,0.4), 0.21, 0.24, RIM, rot=(math.pi/2,0,0))
    for si in range(5):
        a = si * math.pi*2/5
        sp = box(f"Spoke_{wn}_{si}", (wx, wy, 0.4), (0.05,0.3,0.07), CHROME)
        sp.rotation_euler = (0, a, 0)
        sp.location = Vector((wx,wy,0.4)) + Vector((math.sin(a)*0.0, 0, math.cos(a)*0.0))
        # offset spoke outward along its radial dir in XZ
        sp.location = (wx + math.sin(a)*0.1, wy, 0.4 + math.cos(a)*0.1)

# ================= TAXI RANK DIORAMA =================
bpy.ops.mesh.primitive_plane_add(size=44, location=(0,0,0))
gnd = bpy.context.active_object; gnd.name = "RankGround"; gnd.data.materials.append(ASPHALT); put(gnd, rank)
box("Pavement", (-1.5,3.6,0.06), (16,2.6,0.12), PAVE, coll=rank)
box("RankLine1", (0,-2.2,0.02), (10,0.18,0.04), LINE_Y, coll=rank)
box("RankLine2", (0,2.2,0.02), (10,0.18,0.04), LINE_Y, coll=rank)
for px in (-3.6,3.6):
    for py in (-2.7,2.7):
        cyl(f"CanopyPole_{px}_{py}", (px,py,1.65), 0.09, 3.3, STEEL, coll=rank)
box("CanopyRoof", (0,0,3.35), (8.4,6.4,0.16), YELLOW, bevel=0.05, coll=rank)
box("BenchSeat", (-0.5,3.35,0.55), (3.6,0.55,0.12), WOOD, coll=rank)
box("BenchBack", (-0.5,3.62,0.95), (3.6,0.1,0.55), WOOD, coll=rank)
for bx in (-2.1,1.1):
    box(f"BenchLeg_{bx}", (bx,3.35,0.27), (0.12,0.5,0.55), STEEL, coll=rank)
# sign board
cyl("SignPoleL", (5.6,3.4,1.6), 0.09, 3.2, STEEL, coll=rank)
cyl("SignPoleR", (8.2,3.4,1.6), 0.09, 3.2, STEEL, coll=rank)
box("RankSign", (6.9,3.4,3.1), (3.4,0.12,1.15), SIGN_D, coll=rank)
text_obj("TAXI RANK", (6.9,3.27,3.1), 0.62, WHITE_T, rot=(math.pi/2,0,math.pi), coll=rank)
# cones
for i,(cx,cy) in enumerate([(3.4,-1.8),(4.3,-1.6),(3.8,-2.5)]):
    bpy.ops.mesh.primitive_cone_add(radius1=0.22, radius2=0.05, depth=0.6, location=(cx,cy,0.3))
    cn = bpy.context.active_object; cn.name = f"Cone_{i}"; cn.data.materials.append(CONE_M); put(cn, rank)
# hedge + trees + backdrop blocks
box("Hedge", (-1,6.2,0.55), (14,1.0,1.1), GREEN, bevel=0.3, coll=rank)
for i,(tx,ty) in enumerate([(-9,7.5),(9.5,6.5),(-12,-6)]):
    cyl(f"TreeTrunk_{i}", (tx,ty,1.3), 0.16, 2.6, WOOD, coll=rank)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1.5, location=(tx,ty,3.4))
    cn = bpy.context.active_object; cn.name = f"TreeTop_{i}"; cn.data.materials.append(GREEN); put(cn, rank)
for i,(bx,bh) in enumerate([(-13,7),(-8,10),(12,8)]):
    box(f"Backdrop_{i}", (bx,11, bh/2), (5,3,bh), mat(f"BackdropM{i}", (0.55,0.55,0.58), 0.9), coll=rank)
# waiting people (simple stylised figures)
def person(x,y,shirt_c,ry=0):
    grp = bpy.data.collections.new(f"Person_{x}_{y}")
    shirt = mat(f"Shirt_{x}_{y}", shirt_c, 0.9)
    skin = mat(f"Skin_{x}_{y}", (0.35,0.2,0.11), 0.75)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.21, depth=0.75, location=(x,y,1.05))
    t = bpy.context.active_object; t.name="PBody"; t.data.materials.append(shirt); put(t, rank)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.17, location=(x,y,1.62))
    h = bpy.context.active_object; h.name="PHead"; h.data.materials.append(skin); put(h, rank)
    for s in (-1,1):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.07, depth=0.6, location=(x+s*0.14,y,0.35))
        l = bpy.context.active_object; l.name="PLeg"; l.data.materials.append(DARK); put(l, rank)
person(-2.6,2.9,(0.85,0.15,0.15)); person(-1.4,3.1,(0.1,0.3,0.8)); person(2.8,2.7,(0.95,0.8,0.1)); person(4.6,-2.4,(0.1,0.6,0.3))

# Lights, world, camera
world = bpy.data.worlds.new("SkyWorld"); bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.45,0.62,0.88,1); bg.inputs[1].default_value = 0.75
bpy.ops.object.light_add(type='SUN', location=(6,-4,10))
sun = bpy.context.active_object; sun.name = "Sun"; sun.data.energy = 3.2; sun.data.angle = 0.06
sun.rotation_euler = (math.radians(52), 0, math.radians(35))
bpy.ops.object.light_add(type='AREA', location=(8,-9,6))
area = bpy.context.active_object; area.name = "Softbox"; area.data.energy = 900; area.data.size = 8
area.rotation_euler = (Vector((0,0,1.2)) - Vector((8,-9,6))).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(8.5,-8.5,3.4))
cam = bpy.context.active_object; cam.name = "HeroCamera"
cam.rotation_euler = (Vector((0,0,1.1)) - Vector((8.5,-8.5,3.4))).to_track_quat('-Z','Y').to_euler()
cam.data.lens = 42
bpy.context.scene.camera = cam
bpy.context.scene.render.engine = 'CYCLES'
bpy.context.scene.cycles.samples = 64
bpy.context.scene.render.resolution_x = 1280; bpy.context.scene.render.resolution_y = 720
bpy.context.scene.render.filepath = "/home/akani/mageza/assets/hero-rank.png"

# ---- v2 accuracy details (from H200 HiAce/Quantum references) ----
# window frames (dark border behind each side glass)
for s in (-1,1):
    for wx in (1.55,0.45,-0.65,-1.75):
        box(f"WinFrame_{s}_{wx}", (wx, s*0.955, 1.7), (1.14,0.04,0.72), DARK, bevel=0.04, coll=hero)
    # body-side crease line + sliding-door rail (rear half)
    box(f"Crease_{s}", (-0.2, s*0.985, 1.32), (4.6,0.03,0.045), DARK, coll=hero)
    box(f"SlideRail_{s}", (-1.15, s*0.985, 1.58), (2.7,0.03,0.06), DARK, coll=hero)
    # front door outline
    box(f"DoorSeamV_{s}", (1.08, s*0.985, 1.3), (0.045,0.03,1.45), DARK, coll=hero)
    box(f"DoorHandle_{s}", (0.92, s*0.995, 1.42), (0.22,0.04,0.05), CHROME, coll=hero)
    box(f"SlideHandle_{s}", (0.28, s*0.995, 1.42), (0.2,0.04,0.05), CHROME, coll=hero)
    # A-pillar black wedge along windshield edge
    tube(f"APillar_{s}", (2.5,s*0.9,1.3), (1.9,s*0.9,2.15), 0.05, DARK, hero)
    # bonnet seams
    box(f"BonnetSeam_{s}", (2.28, s*0.62, 1.3), (0.85,0.035,0.04), DARK, rot=(0,-0.18,0), coll=hero)
    # fog lamp pods in bumper corners
    box(f"FogPod_{s}", (2.82, s*0.82, 0.62), (0.12,0.3,0.52), DARK, bevel=0.04, coll=hero)
    cyl(f"FogLens_{s}", (2.89, s*0.82, 0.52), 0.085, 0.06, LENS_W, rot=(0,math.pi/2,0), coll=hero)
    # swept headlight DRL strip
    box(f"DRL_{s}", (2.83, s*0.68, 1.14), (0.05,0.5,0.05), LENS_W, rot=(0,0,0.18*s), coll=hero)
    # mudflaps behind rear wheels
    box(f"Mudflap_{s}", (-2.42, s*0.92, 0.32), (0.06,0.34,0.42), DARK, coll=hero)
# chrome grille bar + badge
box("GrilleBar", (2.86,0,1.14), (0.06,1.5,0.18), CHROME, bevel=0.02, coll=hero)
cyl("Badge", (2.9,0,1.14), 0.09, 0.05, CHROME, rot=(0,math.pi/2,0), coll=hero)
# tailgate outline + taller rear clusters extra segments
for s in (-1,1):
    box(f"TailgateSeamV_{s}", (-2.84, s*0.82, 1.35), (0.03,0.045,1.7), DARK, coll=hero)
box("TailgateSeamT", (-2.84,0,2.2), (0.03,1.64,0.045), DARK, coll=hero)
box("TailgateSeamB", (-2.84,0,0.55), (0.03,1.64,0.045), DARK, coll=hero)
# fuel flap (right side, -Y)
cyl("FuelFlap", (-2.2,-0.99,1.15), 0.11, 0.04, DARK, rot=(math.pi/2,0,0), coll=hero)
# roof marker lights + shark fin antenna
for my in (-0.5,0,0.5):
    box(f"RoofMarker_{my}", (2.15,my,2.42), (0.12,0.16,0.06), LENS_A, coll=hero)
bpy.ops.mesh.primitive_cone_add(radius1=0.09, depth=0.3, location=(0.9,0,2.52), rotation=(0,0,0))
fin = bpy.context.active_object; fin.name="SharkFin"; fin.scale=(1.6,0.45,1.0); fin.data.materials.append(PAINT); put(fin, hero)
# instrument cluster glow dots on dash (RHD side)
for ci,cy in enumerate((-0.58,-0.45,-0.32)):
    cyl(f"Cluster_{ci}", (2.02,cy,1.32), 0.045, 0.03, AMBER_T, rot=(0,math.pi/2,0), coll=hero)
# rim lug holes (dark dots on outer rim faces)
for (wx,wy) in [(1.85,-1.0),(1.85,1.0),(-1.85,-1.0),(-1.85,1.0)]:
    sgn = 1 if wy>0 else -1
    for k in range(4):
        a = k*math.pi/2 + 0.4
        cyl(f"Lug_{wx}_{wy}_{k}", (wx+math.sin(a)*0.11, wy+sgn*0.13, 0.4+math.cos(a)*0.11), 0.032, 0.05, DARK, rot=(math.pi/2,0,0), coll=hero)

# Convert text objects to meshes so glTF export keeps lettering
for o in list(bpy.data.objects):
    if o.type == 'FONT':
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.context.view_layer.objects.active = o
        try: bpy.ops.object.convert(target='MESH')
        except Exception: pass
bpy.ops.object.select_all(action='DESELECT')

os.makedirs("/home/akani/mageza/assets", exist_ok=True)
os.makedirs("/home/akani/mageza/assets-src", exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath="/home/akani/mageza/assets-src/quantum-rank.blend")
for o in hero.objects: o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.export_scene.gltf(filepath="/home/akani/mageza/assets/quantum-hero.glb", export_format='GLB', use_selection=True, export_apply=True)
bpy.ops.object.select_all(action='DESELECT')
print("MAGEZA_HERO_DONE", len(hero.objects), "hero objects")
