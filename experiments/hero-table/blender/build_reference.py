"""
Hero Table No. 1 — Blender source and Cycles reference.

Run from a command prompt after installing Blender:

    blender --background --python "FrontEnd/experiments/hero-table/blender/build_reference.py"

The script builds a dimensioned reference scene in meters, saves an editable
.blend file, exports a glTF model, and renders Cycles reference images.

Blender was not installed on the development machine when this milestone was
built, so these outputs have not been generated. The browser scene uses
procedural Three.js geometry from the same dimension specification.

This model is an original visual reference. It is not equipment certification.
"""

import math
import os

import bpy
from mathutils import Vector

INCH = 0.0254
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "output")

PLAY_L = 100 * INCH
PLAY_W = 50 * INCH
PLAY_H = 30 * INCH
BALL_R = 1.125 * INCH
RAIL_W = 6 * INCH
NOSE_H = 1.42875 * INCH
CAP_H = 1.75 * INCH
CORNER_MOUTH = 4.5 * INCH
SIDE_MOUTH = 5 * INCH


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def material(name, color, roughness, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def box(name, size, location, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel > 0:
        modifier = obj.modifiers.new("Edge bevel", "BEVEL")
        modifier.width = bevel
        modifier.segments = 3
    return obj


def build():
    clear_scene()
    os.makedirs(OUT_DIR, exist_ok=True)

    cloth = material("Tournament blue cloth", (0.025, 0.16, 0.42), 0.92)
    wood = material("Dark walnut", (0.07, 0.035, 0.018), 0.52)
    cabinet = material("Satin charcoal", (0.025, 0.027, 0.03), 0.48)
    liner = material("Pocket liner", (0.008, 0.008, 0.01), 0.72)

    half_l = PLAY_L / 2
    half_w = PLAY_W / 2

    # Cloth-covered bed. Pocket openings are left as a later refinement of this
    # reference; the browser model contains the pocket cuts.
    box("Playing bed", (PLAY_L, PLAY_W, INCH), (0, 0, -INCH / 2), cloth)

    outer_l = PLAY_L + 2 * RAIL_W
    outer_w = PLAY_W + 2 * RAIL_W
    rail_depth = RAIL_W - 1.9375 * INCH
    for sy in (-1, 1):
        y = sy * (half_w + 1.9375 * INCH + rail_depth / 2)
        box(f"Long rail {sy}", (outer_l, rail_depth, CAP_H + 1.6 * INCH), (0, y, (CAP_H - 1.6 * INCH) / 2), wood, 0.003)
        box(f"Long cushion {sy}", (PLAY_L - CORNER_MOUTH, 1.9375 * INCH, NOSE_H), (0, sy * (half_w + 1.9375 * INCH / 2), NOSE_H / 2), cloth, 0.002)
    for sx in (-1, 1):
        x = sx * (half_l + 1.9375 * INCH + rail_depth / 2)
        box(f"Short rail {sx}", (rail_depth, PLAY_W, CAP_H + 1.6 * INCH), (x, 0, (CAP_H - 1.6 * INCH) / 2), wood, 0.003)
        box(f"Short cushion {sx}", (1.9375 * INCH, PLAY_W - CORNER_MOUTH, NOSE_H), (sx * (half_l + 1.9375 * INCH / 2), 0, NOSE_H / 2), cloth, 0.002)

    box("Cabinet", (outer_l - 0.7 * INCH, outer_w - 0.7 * INCH, 5.5 * INCH), (0, 0, -1.55 * INCH - 2.75 * INCH), cabinet, 0.004)

    for sx in (-1, 1):
        for sy in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(
                radius=2.1 * INCH,
                depth=PLAY_H - 8 * INCH,
                location=(sx * (outer_l / 2 - 6 * INCH), sy * (outer_w / 2 - 6 * INCH), -PLAY_H / 2 - 3 * INCH),
            )
            leg = bpy.context.active_object
            leg.name = f"Leg {sx} {sy}"
            leg.data.materials.append(wood)

    colors = [
        (0.95, 0.93, 0.88),
        (0.89, 0.71, 0.02),
        (0.08, 0.29, 0.61),
        (0.76, 0.13, 0.17),
        (0.33, 0.14, 0.50),
        (0.87, 0.42, 0.07),
        (0.09, 0.45, 0.23),
        (0.43, 0.11, 0.17),
        (0.03, 0.03, 0.03),
    ]
    for index in range(16):
        angle = index * 2.399
        radius = 0.18 + 0.035 * index
        bpy.ops.mesh.primitive_uv_sphere_add(
            radius=BALL_R,
            segments=64,
            ring_count=32,
            location=(0.55 + math.cos(angle) * radius * 0.8, math.sin(angle) * radius * 0.5, BALL_R),
        )
        ball = bpy.context.active_object
        ball.name = "Cue ball" if index == 0 else f"Ball {index}"
        bpy.ops.object.shade_smooth()
        ball.data.materials.append(material(ball.name, colors[index % len(colors)], 0.16))

    for sx in (-1, 1):
        for sy in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(
                radius=CORNER_MOUTH * 0.45,
                depth=5 * INCH,
                location=(sx * (half_l - 0.4 * INCH), sy * (half_w - 0.4 * INCH), -3 * INCH),
            )
            pocket = bpy.context.active_object
            pocket.name = f"Corner pocket liner {sx} {sy}"
            pocket.data.materials.append(liner)
    void_side = SIDE_MOUTH
    del void_side

    # Floor and room.
    floor = material("Floor", (0.04, 0.04, 0.045), 0.82)
    box("Floor", (14, 12, 0.02), (0, 0, -PLAY_H - 0.01), floor)

    # Overhead fixture.
    bpy.ops.object.light_add(type="AREA", location=(0, 0, 36 * INCH))
    light = bpy.context.active_object
    light.name = "Tournament fixture"
    light.data.shape = "RECTANGLE"
    light.data.size = 78 * INCH
    light.data.size_y = 16 * INCH
    light.data.energy = 450
    light.data.color = (1.0, 0.94, 0.86)

    diffuser = material("Fixture diffuser", (1.0, 0.95, 0.86), 0.6)
    diffuser.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1.0, 0.94, 0.84, 1)
    diffuser.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 6
    box("Fixture diffuser", (78 * INCH, 16 * INCH, 0.2 * INCH), (0, 0, 36 * INCH + 0.1 * INCH), diffuser)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 128
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1000
    scene.view_settings.view_transform = "AgX"

    cameras = {
        "overhead": ((0, 0, 3.15), (0, 0, 0)),
        "standing": ((0.35, PLAY_W / 2 + 1.15, -PLAY_H + 1.62), (0, 0, 0)),
        "orbit": ((1.9, -1.65, 1.15), (0, 0, -0.15)),
        "shooting": ((-0.95, -0.33, 9 * INCH), (0.35, 0.12, 0.03)),
    }
    for name, (location, target) in cameras.items():
        bpy.ops.object.camera_add(location=location)
        camera = bpy.context.active_object
        camera.name = f"Camera {name}"
        direction = Vector(target) - Vector(location)
        camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        camera.data.lens = 35
        scene.camera = camera
        scene.render.filepath = os.path.join(OUT_DIR, f"cycles-{name}.png")
        bpy.ops.render.render(write_still=True)

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, "hero-table-reference.blend"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_DIR, "hero-table-reference.glb"), export_format="GLB")


if __name__ == "__main__":
    build()
