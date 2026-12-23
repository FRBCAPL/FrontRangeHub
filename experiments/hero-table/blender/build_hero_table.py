"""
Build, export, and render the refined Hero Table No. 1.

From the repository root:

    & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python "FrontEnd/experiments/hero-table/blender/build_hero_table.py"

Optional arguments after -- :
    --skip-render
    --samples 64
"""

import math
import os
import sys
import time

import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import geometry
import materials as material_library
from pocket_layout import HALF_L, HALF_W, INCH

ROOT = os.path.dirname(SCRIPT_DIR)
ASSET_DIR = os.path.join(ROOT, "assets")
TEXTURE_DIR = os.path.join(ASSET_DIR, "textures")
RENDER_DIR = os.path.join(ROOT, "blender", "renders")
MODEL_DIR = os.path.join(ASSET_DIR, "models")


def arguments():
    values = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    samples = 64
    if "--samples" in values:
        samples = int(values[values.index("--samples") + 1])
    return {"skip_render": "--skip-render" in values, "samples": samples}


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras):
        for item in list(collection):
            if item.users == 0:
                collection.remove(item)


def apply_modifiers(obj):
    if obj.type != "MESH":
        return
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for modifier in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        except RuntimeError as error:
            print("Modifier skipped", obj.name, modifier.name, error)
    obj.select_set(False)


def box(name, dimensions, location, material, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    if bevel:
        geometry.add_bevel(obj, bevel, 3)
    return obj


def build_room(mats):
    floor_z = -30 * INCH
    box("floor", (14, 12, 0.04), (0, 0, floor_z - 0.02), mats["floor"])
    wall_height = 3.4
    box("wall-back", (14, 0.08, wall_height), (0, 5.2, floor_z + wall_height / 2), mats["wall"])
    box("wall-left", (0.08, 12, wall_height), (-6.5, 0, floor_z + wall_height / 2), mats["wall"])
    box("wall-right", (0.08, 12, wall_height), (6.5, 0, floor_z + wall_height / 2), mats["wall"])
    box("ceiling", (14, 12, 0.05), (0, 0, floor_z + wall_height), mats["wall"])

    fixture_z = 36 * INCH
    length = 78 * INCH
    width = 16 * INCH
    housing = box("fixture-housing", (length + 2 * INCH, width + 2 * INCH, 3.2 * INCH), (0, 0, fixture_z + 1.8 * INCH), mats["fixture"], 0.15 * INCH)
    housing["hero_fixture"] = True
    diffuser = box("fixture-diffuser", (length, width, 0.12 * INCH), (0, 0, fixture_z), mats["diffuser"])
    diffuser["hero_fixture"] = True

    bpy.ops.object.light_add(type="AREA", location=(0, 0, fixture_z - 0.01))
    light = bpy.context.active_object
    light.name = "fixture-area-light"
    light.data.shape = "RECTANGLE"
    light.data.size = length
    light.data.size_y = width
    light.data.energy = 300
    light.data.color = (1.0, 0.95, 0.88)
    # Area lights emit along local -Z, which points down toward the table.
    light.rotation_euler = (0, 0, 0)

    bpy.ops.object.light_add(type="AREA", location=(-2.5, -3.0, 1.8))
    fill = bpy.context.active_object
    fill.name = "room-fill"
    fill.data.size = 3
    fill.data.energy = 45
    fill.data.color = (0.78, 0.84, 1.0)
    direction = Vector((0, 0, 0)) - fill.location
    fill.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_balls(mats, arrangement):
    radius = 1.125 * INCH
    created = []
    for number, x, z, rotation in arrangement:
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=96,
            ring_count=64,
            radius=radius,
            location=geometry.to_blender(x, z, radius),
        )
        ball = bpy.context.active_object
        ball.name = f"ball-{number}"
        ball.rotation_euler = rotation
        ball.data.materials.append(mats["balls"][str(number)])
        bpy.ops.object.shade_smooth()
        created.append(ball)
    return created


def rack():
    diameter = 2.25 * INCH
    apex = HALF_L / 2
    gap = diameter * math.sqrt(3) / 2
    order = [[1], [9, 2], [10, 8, 3], [11, 4, 12, 5], [6, 13, 7, 14, 15]]
    balls = []
    index = 0
    for row_index, row in enumerate(order):
        for column, number in enumerate(row):
            x = apex + row_index * gap
            z = (column - (len(row) - 1) / 2) * diameter
            rotation = (0.3 + index * 0.47, 0.2 + index * 0.31, index * 0.73)
            balls.append((number, x, z, rotation))
            index += 1
    balls.append(("cue", -HALF_L / 2, 0, (0.4, 0.2, 0.1)))
    return balls


def hero_shot():
    return [
        ("cue", -0.55, -0.18, (0.5, 0.3, 0.8)),
        (3, 0.35, 0.12, (0.2, 1.1, 0.4)),
        (6, 0.78, -0.36, (1.0, 0.4, 0.2)),
        (8, -0.1, 0.42, (0.7, 0.2, 1.3)),
        (12, 0.95, 0.4, (0.1, 0.8, 0.6)),
    ]


def pocket_shot():
    return [
        (5, HALF_L - 1.15 * INCH, HALF_W - 1.15 * INCH, (0.3, 0.6, 0.2)),
        (2, 0.4 * INCH, HALF_W - 0.55 * INCH, (0.8, 0.1, 0.5)),
        (14, -0.72, -HALF_W + 1.135 * INCH, (0.2, 0.9, 1.0)),
    ]


def place_cue(cue, tip, direction):
    # Cue local axis after its pieces are rotated points along +X from tip toward butt?
    cue.location = geometry.to_blender(tip[0], tip[1], tip[2])
    # Pieces extend along local +X because lathe axis Z was rotated around Y by 90 degrees.
    butt = Vector(geometry.to_blender(-direction[0], -direction[1], 0)).normalized()
    cue.rotation_euler = butt.to_track_quat("X", "Z").to_euler()


def camera(name, location, target, fov_degrees, up=None):
    bpy.ops.object.camera_add(location=location)
    cam = bpy.context.active_object
    cam.name = name
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle_y = math.radians(fov_degrees)
    cam.data.clip_start = 0.01
    direction = Vector(target) - Vector(location)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    if up == "overhead":
        cam.rotation_euler = (0, 0, 0)
    return cam


def configure_render(samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 8
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.film_transparent = False
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (0.025, 0.027, 0.03, 1)
    background.inputs["Strength"].default_value = 0.35


def export_glb(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
        for child in obj.children:
            child.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )


def main():
    options = arguments()
    started = time.time()
    for directory in (ASSET_DIR, TEXTURE_DIR, RENDER_DIR, MODEL_DIR):
        os.makedirs(directory, exist_ok=True)

    clear_scene()
    mats = material_library.create_materials(TEXTURE_DIR)

    equipment = []
    bed = geometry.build_bed(mats["cloth"])
    geometry.planar_uv(bed, 1.2)
    equipment.append(bed)

    cushions = geometry.build_cushions(mats["cloth"])
    geometry.planar_uv(cushions, 1.2)
    equipment.append(cushions)

    rail = geometry.build_rail(mats["wood"])
    geometry.uv_project(rail)
    equipment.append(rail)

    equipment.append(geometry.build_pocket_liners(mats["liner"]))
    equipment.append(geometry.build_pocket_backs(mats["liner"]))
    equipment.extend(geometry.build_sights(mats["sight"]))

    cabinet = geometry.build_cabinet(mats)
    for obj in cabinet:
        if obj.data.materials and obj.data.materials[0] == mats["wood"]:
            geometry.uv_project(obj)
    equipment.extend(cabinet)

    cue = geometry.build_cue(mats)
    for child in cue.children:
        geometry.uv_project(child, 1.0, 8.0)
    equipment.append(cue)

    for obj in list(bpy.context.scene.objects):
        apply_modifiers(obj)
        if obj.name == "playing-bed":
            for polygon in obj.data.polygons:
                polygon.use_smooth = False

    build_room(mats)

    export_objects = [obj for obj in equipment]
    export_glb(os.path.join(MODEL_DIR, "hero-table-refined.glb"), export_objects)

    blend_path = os.path.join(ROOT, "blender", "hero-table-refined.blend")

    views = [
        ("standing", rack(), (0.35, -(HALF_W + 1.15), -30 * INCH + 1.62), (0, 0, 0), 50, None, (-HALF_L / 2 - 1.125 * INCH - 0.35 * INCH, 0, 1.125 * INCH), (1, 0)),
        ("behind-cue", hero_shot(), None, None, 48, None, None, None),
        ("corner-pocket", pocket_shot(), geometry.to_blender(HALF_L - 0.55, HALF_W - 0.48, 0.22), geometry.to_blender(HALF_L - 0.04, HALF_W - 0.04, -0.02), 40, None, None, None),
        ("closeup", hero_shot(), geometry.to_blender(-1.28, -0.72, 0.20), geometry.to_blender(-0.72, -0.25, 0.025), 42, None, (-0.55 - 0.30, -0.18 - 0.10, 1.125 * INCH), (0.90, 0.30)),
        ("overhead", rack(), (0, -0.001, 3.15), (0, 0, 0), 38, "overhead", (-HALF_L / 2 - 1.125 * INCH - 0.35 * INCH, 0, 1.125 * INCH), (1, 0)),
    ]

    balls = []
    if not options["skip_render"]:
        configure_render(options["samples"])
        scene = bpy.context.scene
        for name, arrangement, location, target, fov, up, cue_tip, cue_direction in views:
            for ball in balls:
                bpy.data.objects.remove(ball, do_unlink=True)
            balls = add_balls(mats, arrangement)

            if name == "behind-cue":
                direction = Vector((0.35 - (-0.55), 0, 0.12 - (-0.18))).normalized()
                direction.rotate(__import__("mathutils").Euler((0, 0, math.radians(-4))))
                side = Vector((-direction.z, 0, direction.x))
                # Browser camera uses x and z. Convert.
                cue_x, cue_z = -0.55, -0.18
                dx, dz = direction.x, direction.z
                behind = 16 * INCH
                lateral = 0.4 * INCH
                eye = 9 * INCH
                px = cue_x - dx * behind + (-dz) * lateral
                pz = cue_z - dz * behind + dx * lateral
                location = geometry.to_blender(px, pz, eye)
                look = 1.2
                pitch = math.radians(-8)
                target = geometry.to_blender(px + dx * look, pz + dz * look, eye + math.tan(pitch) * look)
                tip = (cue_x - dx * (1.125 * INCH + 0.25 * INCH), cue_z - dz * (1.125 * INCH + 0.25 * INCH), 1.125 * INCH)
                place_cue(cue, tip, (dx, dz))
                cue.hide_render = False
            elif cue_tip:
                place_cue(cue, cue_tip, cue_direction)
                cue.hide_render = False
            else:
                cue.hide_render = True
                for child in cue.children:
                    child.hide_render = True
            if cue_tip or name == "behind-cue":
                for child in cue.children:
                    child.hide_render = False

            # Hide the fixture body from overhead cameras, retaining its light.
            # The overhead camera is above the ceiling, so hide the ceiling too.
            overhead = name == "overhead"
            for obj in scene.objects:
                if obj.get("hero_fixture") or obj.name == "ceiling":
                    obj.hide_render = overhead and (obj.get("hero_fixture") or obj.name == "ceiling")
                    if obj.name == "ceiling" and not overhead:
                        obj.hide_render = False

            cam = camera(f"camera-{name}", location, target, fov, up)
            scene.camera = cam
            scene.render.filepath = os.path.join(RENDER_DIR, f"cycles-{name}.png")
            render_started = time.time()
            bpy.ops.render.render(write_still=True)
            print(f"RENDERED {name} in {time.time() - render_started:.1f}s")

    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"FINISHED in {time.time() - started:.1f}s")
    print("GLB", os.path.join(MODEL_DIR, "hero-table-refined.glb"))
    print("BLEND", blend_path)


if __name__ == "__main__":
    main()
