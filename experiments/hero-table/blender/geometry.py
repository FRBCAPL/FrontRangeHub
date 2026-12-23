"""Dimension-driven Blender geometry for Hero Table No. 1."""

import math

import bmesh
import bpy
from mathutils import Vector

from pocket_layout import (
    HALF_L,
    HALF_W,
    INCH,
    facing_end,
    pockets,
    slate_opening,
)

NOSE_H = 1.42875 * INCH
CUSHION_W = 1.9375 * INCH
RAIL_W = 6 * INCH
CAP_TOP = 1.75 * INCH
SLATE = 1 * INCH
OUTER_X = HALF_L + RAIL_W
OUTER_Y = HALF_W + RAIL_W
DRAFT = math.radians(13)


def to_blender(x, z, height):
    """Browser coordinates use y up and z across the width."""
    return (x, -z, height)


def new_object(name, bm, material=None, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for polygon in mesh.polygons:
            polygon.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material:
        mesh.materials.append(material)
    return obj


def add_bevel(obj, width, segments=3, angle=math.radians(35)):
    modifier = obj.modifiers.new("Manufactured edge", "BEVEL")
    modifier.width = width
    modifier.segments = segments
    modifier.limit_method = "ANGLE"
    modifier.angle_limit = angle
    modifier.harden_normals = True


def polygon_solid(name, outline, top, bottom, material, holes=None):
    """Extrude an outline in the horizontal plane. Outline points are (x, z)."""
    bm = bmesh.new()
    top_verts = [bm.verts.new(to_blender(x, z, top)) for x, z in outline]
    face = bm.faces.new(top_verts)
    if holes:
        # Holes are handled by callers through boolean operations when needed.
        pass
    result = bmesh.ops.extrude_face_region(bm, geom=[face])
    moved = [element for element in result["geom"] if isinstance(element, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=moved, vec=(0, 0, bottom - top))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object(name, bm, material, smooth=False)


def bed_outline():
    layout = {pocket["id"]: pocket for pocket in pockets()}
    outline = []

    def append(pocket, first):
        opening = slate_opening(pocket)
        first_tip = pocket["tips"][first]
        second_tip = pocket["tips"][1 - first]
        first_end = opening["end_a"] if first == 0 else opening["end_b"]
        second_end = opening["end_b"] if first == 0 else opening["end_a"]
        outline.append(first_tip)
        outline.append(first_end)
        curve = opening["points"] if first == 0 else list(reversed(opening["points"]))
        outline.extend(curve)
        outline.append(second_end)
        outline.append(second_tip)

    append(layout["corner-head-south"], 1)
    append(layout["side-south"], 0)
    append(layout["corner-foot-south"], 0)
    append(layout["corner-foot-north"], 1)
    append(layout["side-north"], 1)
    append(layout["corner-head-north"], 0)
    return outline


def build_bed(material):
    obj = polygon_solid("playing-bed", bed_outline(), 0, -SLATE, material)
    # A bevel on this concave pocket outline folds faces across the cloth.
    # Keep the playing surface as a flat extrusion.
    # Flat shading keeps the cloth plane uniform.
    for polygon in obj.data.polygons:
        polygon.use_smooth = False
    return obj


def cushion_profile():
    """K-66 style section: u is distance outward from the nose, v is height."""
    points = []
    radius = 0.16 * INCH
    points.extend([
        (CUSHION_W, -0.01 * INCH),
        (0.78 * INCH, 0.06 * INCH),
        (0.40 * INCH, 0.42 * INCH),
        (0.19 * INCH, NOSE_H - radius * 0.92),
    ])
    for i in range(13):
        angle = -math.pi * 0.62 + (i / 12) * math.pi * 1.08
        points.append((radius - math.cos(angle) * radius, NOSE_H + math.sin(angle) * radius))
    points.extend([
        (0.42 * INCH, NOSE_H + 0.13 * INCH),
        (0.90 * INCH, NOSE_H + 0.22 * INCH),
        (1.45 * INCH, NOSE_H + 0.28 * INCH),
        (CUSHION_W - 0.05 * INCH, NOSE_H + 0.30 * INCH),
        (CUSHION_W, NOSE_H + 0.30 * INCH),
        (CUSHION_W, -0.01 * INCH),
    ])
    return points


def cushion_runs():
    layout = {pocket["id"]: pocket for pocket in pockets()}
    runs = []
    for sz in (-1, 1):
        side = "north" if sz > 0 else "south"
        pocket = layout[f"side-{side}"]
        head = layout[f"corner-head-{side}"]
        foot = layout[f"corner-foot-{side}"]
        runs.append({
            "id": f"long-{side}-head",
            "start": head["tips"][0],
            "end": pocket["tips"][0],
            "along": (1, 0),
            "outward": (0, sz),
            "start_dir": head["facings"][0],
            "end_dir": pocket["facings"][0],
        })
        runs.append({
            "id": f"long-{side}-foot",
            "start": pocket["tips"][1],
            "end": foot["tips"][0],
            "along": (1, 0),
            "outward": (0, sz),
            "start_dir": pocket["facings"][1],
            "end_dir": foot["facings"][0],
        })
    for sx in (-1, 1):
        end = "foot" if sx > 0 else "head"
        south = layout[f"corner-{end}-south"]
        north = layout[f"corner-{end}-north"]
        runs.append({
            "id": f"short-{end}",
            "start": south["tips"][1],
            "end": north["tips"][1],
            "along": (0, 1),
            "outward": (sx, 0),
            "start_dir": south["facings"][1],
            "end_dir": north["facings"][1],
        })
    return runs


def project_cut(run, point, end_name, height):
    direction = run["start_dir"] if end_name == "start" else run["end_dir"]
    tip = run["start"] if end_name == "start" else run["end"]
    nx, nz = -direction[1], direction[0]
    if end_name == "start":
        body = (run["end"][0] - run["start"][0], run["end"][1] - run["start"][1])
    else:
        body = (run["start"][0] - run["end"][0], run["start"][1] - run["end"][1])
    if nx * body[0] + nz * body[1] < 0:
        nx, nz = -nx, -nz
    shift = math.tan(DRAFT) * max(0, NOSE_H - height)
    plane = (tip[0] + run["outward"][0] * shift, tip[1] + run["outward"][1] * shift)
    ax, az = run["along"]
    denominator = nx * ax + nz * az
    if abs(denominator) < 1e-8:
        return point
    distance = (nx * (plane[0] - point[0]) + nz * (plane[1] - point[1])) / denominator
    return (point[0] + ax * distance, point[1] + az * distance)


def build_cushions(material):
    profile = cushion_profile()
    bm = bmesh.new()
    sections = 48
    for run in cushion_runs():
        length = math.hypot(run["end"][0] - run["start"][0], run["end"][1] - run["start"][1])
        zone = min(0.22, 3.4 * INCH / max(length, 1e-6))
        rings = []
        for section in range(sections + 1):
            t = section / sections
            ring = []
            for u, v in profile:
                x = run["start"][0] + (run["end"][0] - run["start"][0]) * t + run["outward"][0] * u
                z = run["start"][1] + (run["end"][1] - run["start"][1]) * t + run["outward"][1] * u
                if t < zone:
                    projected = project_cut(run, (x, z), "start", v)
                    blend = (1 - t / zone) ** 1.0
                    x += (projected[0] - x) * blend
                    z += (projected[1] - z) * blend
                elif t > 1 - zone:
                    projected = project_cut(run, (x, z), "end", v)
                    blend = (t - (1 - zone)) / zone
                    x += (projected[0] - x) * blend
                    z += (projected[1] - z) * blend

                # Round the jaw near each pocket so the end is not a square block.
                distance_from_end = min(t, 1 - t) * length
                jaw_zone = 0.55 * INCH
                if distance_from_end < jaw_zone and u < 0.5 * INCH:
                    amount = 1 - distance_from_end / jaw_zone
                    pull = amount * amount * 0.10 * INCH
                    x += run["outward"][0] * pull
                    z += run["outward"][1] * pull
                ring.append(bm.verts.new(to_blender(x, z, v)))
            rings.append(ring)

        for section in range(sections):
            for i in range(len(profile) - 1):
                bm.faces.new((
                    rings[section][i],
                    rings[section + 1][i],
                    rings[section + 1][i + 1],
                    rings[section][i + 1],
                ))
        for ring in (rings[0], rings[-1]):
            try:
                bm.faces.new(ring[:-1])
            except ValueError:
                pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_object("cushions", bm, material, smooth=True)
    # Keep the nose rounded while preserving the manufactured folds of the profile.
    modifier = obj.modifiers.new("Cushion profile edges", "WEIGHTED_NORMAL")
    modifier.keep_sharp = True
    return obj


def build_pocket_facings(material):
    """Leather facings that follow each angled cushion end and round into the jaw."""
    bm = bmesh.new()
    top = NOSE_H + 0.28 * INCH
    bottom = -SLATE
    length = 1.65 * INCH
    thickness = 0.16 * INCH

    for pocket in pockets():
        for index in range(2):
            tip = pocket["tips"][index]
            direction = pocket["facings"][index]
            # Side of the facing that points away from the pocket opening.
            normal = (-direction[1], direction[0])
            toward_center = (pocket["mouth_mid"][0] - tip[0], pocket["mouth_mid"][1] - tip[1])
            if normal[0] * toward_center[0] + normal[1] * toward_center[1] > 0:
                normal = (-normal[0], -normal[1])

            stations = 10
            rings = []
            for station in range(stations + 1):
                t = station / stations
                distance = -0.04 * INCH + length * t
                # Ease the nose end into a rounded jaw.
                round_back = 0.0
                if t < 0.28:
                    amount = 1 - t / 0.28
                    round_back = amount * amount * 0.12 * INCH
                base = (
                    tip[0] + direction[0] * distance + normal[0] * round_back,
                    tip[1] + direction[1] * distance + normal[1] * round_back,
                )
                heights = [bottom, bottom + 0.15 * INCH, NOSE_H * 0.55, NOSE_H, top - 0.12 * INCH, top]
                ring = []
                for h_index, height in enumerate(heights):
                    # Round the upper leather edge.
                    inset = 0.0
                    if h_index == len(heights) - 1:
                        inset = 0.06 * INCH
                    elif h_index == len(heights) - 2:
                        inset = 0.015 * INCH
                    front = (
                        base[0] + normal[0] * inset,
                        base[1] + normal[1] * inset,
                    )
                    ring.append(front + (height,))
                rings.append(ring)

            # Build a thin leather slab: front surface and back surface.
            front_rings = []
            back_rings = []
            for ring in rings:
                front_rings.append([
                    bm.verts.new(to_blender(px, pz, height))
                    for px, pz, height in ring
                ])
                back_rings.append([
                    bm.verts.new(to_blender(
                        px + normal[0] * thickness,
                        pz + normal[1] * thickness,
                        height,
                    ))
                    for px, pz, height in ring
                ])

            levels = len(rings[0])
            for station in range(stations):
                for level in range(levels - 1):
                    bm.faces.new((
                        front_rings[station][level],
                        front_rings[station + 1][level],
                        front_rings[station + 1][level + 1],
                        front_rings[station][level + 1],
                    ))
                    bm.faces.new((
                        back_rings[station][level],
                        back_rings[station][level + 1],
                        back_rings[station + 1][level + 1],
                        back_rings[station + 1][level],
                    ))
                bm.faces.new((
                    front_rings[station][-1],
                    front_rings[station + 1][-1],
                    back_rings[station + 1][-1],
                    back_rings[station][-1],
                ))
                bm.faces.new((
                    front_rings[station][0],
                    back_rings[station][0],
                    back_rings[station + 1][0],
                    front_rings[station + 1][0],
                ))
            for station in (0, stations):
                for level in range(levels - 1):
                    bm.faces.new((
                        front_rings[station][level],
                        front_rings[station][level + 1],
                        back_rings[station][level + 1],
                        back_rings[station][level],
                    ))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object("pocket-facings", bm, material, smooth=True)


def rounded_rectangle(half_x, half_y, radius, segments=10):
    points = []
    corners = [
        (half_x - radius, half_y - radius, 0),
        (-half_x + radius, half_y - radius, math.pi / 2),
        (-half_x + radius, -half_y + radius, math.pi),
        (half_x - radius, -half_y + radius, math.pi * 1.5),
    ]
    for cx, cy, start in corners:
        for i in range(segments + 1):
            angle = start + (i / segments) * math.pi / 2
            points.append((cx + math.cos(angle) * radius, cy + math.sin(angle) * radius))
    return points


def rail_inner_outline():
    layout = {pocket["id"]: pocket for pocket in pockets()}
    outline = []

    def back_point(tip, outward):
        return (tip[0] + outward[0] * CUSHION_W, tip[1] + outward[1] * CUSHION_W)

    def curve(pocket):
        opening = slate_opening(pocket, 28)
        return [
            (x + pocket["outward"][0] * 1.15 * INCH, z + pocket["outward"][1] * 1.15 * INCH)
            for x, z in opening["points"]
        ]

    def ordered(points, reference):
        first = math.hypot(points[0][0] - reference[0], points[0][1] - reference[1])
        last = math.hypot(points[-1][0] - reference[0], points[-1][1] - reference[1])
        return points if first <= last else list(reversed(points))

    def add(pocket, first, first_outward, second_outward):
        first_tip = pocket["tips"][first]
        second_tip = pocket["tips"][1 - first]
        first_end = facing_end(first_tip, pocket["facings"][first], 2 * INCH)
        second_end = facing_end(second_tip, pocket["facings"][1 - first], 2 * INCH)
        outline.append(back_point(first_tip, first_outward))
        outline.append((first_end[0] + first_outward[0] * CUSHION_W * 0.62, first_end[1] + first_outward[1] * CUSHION_W * 0.62))
        outline.extend(ordered(curve(pocket), first_end))
        outline.append((second_end[0] + second_outward[0] * CUSHION_W * 0.62, second_end[1] + second_outward[1] * CUSHION_W * 0.62))
        outline.append(back_point(second_tip, second_outward))

    add(layout["corner-head-south"], 1, (-1, 0), (0, -1))
    add(layout["side-south"], 0, (0, -1), (0, -1))
    add(layout["corner-foot-south"], 0, (0, -1), (1, 0))
    add(layout["corner-foot-north"], 1, (1, 0), (0, 1))
    add(layout["side-north"], 1, (0, 1), (0, 1))
    add(layout["corner-head-north"], 0, (0, 1), (-1, 0))
    return outline


def build_rail(material):
    outer = rounded_rectangle(OUTER_X, OUTER_Y, 1.15 * INCH, 12)
    inner = rail_inner_outline()
    bottom = -1.6 * INCH

    bm = bmesh.new()
    outer_top = [bm.verts.new(to_blender(x, z, CAP_TOP)) for x, z in outer]
    outer_bottom = [bm.verts.new(to_blender(x, z, bottom)) for x, z in outer]
    inner_top = [bm.verts.new(to_blender(x, z, CAP_TOP)) for x, z in inner]
    inner_bottom = [bm.verts.new(to_blender(x, z, bottom)) for x, z in inner]

    def bridge(a, b, reverse=False):
        count = len(a)
        for i in range(count):
            j = (i + 1) % count
            if reverse:
                bm.faces.new((a[i], b[i], b[j], a[j]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))

    bridge(outer_top, outer_bottom)
    bridge(inner_top, inner_bottom, reverse=True)

    # Top and bottom rings are filled by connecting the outer boundary to the
    # pocket boundary through a constrained triangulation.
    for top_level, height, flip in ((True, CAP_TOP, False), (False, bottom, True)):
        outer_loop = outer_top if top_level else outer_bottom
        inner_loop = inner_top if top_level else inner_bottom
        edges = []
        for loop in (outer_loop, inner_loop):
            for i in range(len(loop)):
                edge = bm.edges.get((loop[i], loop[(i + 1) % len(loop)]))
                if edge is None:
                    edge = bm.edges.new((loop[i], loop[(i + 1) % len(loop)]))
                edges.append(edge)
        bmesh.ops.triangle_fill(bm, edges=edges, use_beauty=True, use_dissolve=False)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_object("rail-frame", bm, material, smooth=False)

    add_bevel(obj, 0.10 * INCH, 3)
    return obj


def build_pocket_liners(material):
    bm = bmesh.new()
    top = -SLATE + 0.02 * INCH
    bottom = -SLATE - 5.2 * INCH
    for pocket in pockets():
        opening = slate_opening(pocket, 32)
        points = [opening["end_a"], *opening["points"], opening["end_b"]]
        upper = []
        lower = []
        center = pocket["mouth_mid"]
        for x, z in points:
            upper.append(bm.verts.new(to_blender(x, z, top)))
            # Narrow the liner toward the bottom to suggest a drop cup.
            lx = center[0] + (x - center[0]) * 0.82 + pocket["outward"][0] * 0.25 * INCH
            lz = center[1] + (z - center[1]) * 0.82 + pocket["outward"][1] * 0.25 * INCH
            lower.append(bm.verts.new(to_blender(lx, lz, bottom)))
        for i in range(len(points) - 1):
            bm.faces.new((upper[i], upper[i + 1], lower[i + 1], lower[i]))
        floor_center = bm.verts.new(to_blender(
            center[0] + pocket["outward"][0] * 1.1 * INCH,
            center[1] + pocket["outward"][1] * 1.1 * INCH,
            bottom,
        ))
        for i in range(len(lower) - 1):
            bm.faces.new((floor_center, lower[i + 1], lower[i]))

        # Mouth-side closure behind the shelf.
        bm.faces.new((upper[0], lower[0], lower[-1], upper[-1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object("pocket-liners", bm, material, smooth=True)


def build_pocket_backs(material):
    bm = bmesh.new()
    top = CAP_TOP - 0.02 * INCH
    bottom = -SLATE - 0.4 * INCH
    for pocket in pockets():
        opening = slate_opening(pocket, 32)
        points = opening["points"]
        rings = []
        for level in range(7):
            t = level / 6
            height = top + (bottom - top) * t
            # Place the leather in front of the wooden rail opening so the
            # visible pocket back reads as leather.
            shift = 0.55 * INCH + math.tan(DRAFT) * (top - height) * 0.2
            ring = [
                bm.verts.new(to_blender(
                    x + pocket["outward"][0] * shift,
                    z + pocket["outward"][1] * shift,
                    height,
                ))
                for x, z in points
            ]
            rings.append(ring)
        for level in range(4):
            for i in range(len(points) - 1):
                bm.faces.new((rings[level][i], rings[level][i + 1], rings[level + 1][i + 1], rings[level + 1][i]))

        # Rounded leather lip over the top edge.
        lip = []
        for x, z in points:
            lip.append(bm.verts.new(to_blender(
                x + pocket["outward"][0] * 0.42 * INCH,
                z + pocket["outward"][1] * 0.42 * INCH,
                top + 0.025 * INCH,
            )))
        for i in range(len(points) - 1):
            bm.faces.new((rings[0][i], rings[0][i + 1], lip[i + 1], lip[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object("pocket-backs", bm, material, smooth=True)


def sight_positions():
    positions = []
    interval = 12.5 * INCH
    setback = 3.6875 * INCH
    for sz in (-1, 1):
        for i in range(1, 8):
            if i == 4:
                continue
            positions.append((-HALF_L + i * interval, sz * (HALF_W + setback), 0))
    for sx in (-1, 1):
        for i in range(1, 4):
            positions.append((sx * (HALF_L + setback), -HALF_W + i * interval, math.pi / 2))
    return positions


def build_sights(material):
    objects = []
    for index, (x, z, rotation) in enumerate(sight_positions(), start=1):
        bm = bmesh.new()
        length = 1.125 * INCH / 2
        width = 0.5 * INCH / 2
        local = [(0, length), (width, 0), (0, -length), (-width, 0)]
        c, s = math.cos(rotation), math.sin(rotation)
        verts = []
        for px, pz in local:
            rx = px * c - pz * s
            rz = px * s + pz * c
            verts.append(bm.verts.new(to_blender(x + rx, z + rz, CAP_TOP + 0.012 * INCH)))
        face = bm.faces.new(verts)
        result = bmesh.ops.extrude_face_region(bm, geom=[face])
        moved = [item for item in result["geom"] if isinstance(item, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=moved, vec=(0, 0, -0.025 * INCH))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        obj = new_object(f"sight-{index}", bm, material, smooth=False)
        add_bevel(obj, 0.012 * INCH, 2)
        objects.append(obj)
    return objects


def build_cabinet(materials):
    objects = []
    apron_top = -1.55 * INCH
    apron_bottom = apron_top - 5.5 * INCH
    half_x = OUTER_X - 0.35 * INCH
    half_y = OUTER_Y - 0.35 * INCH

    apron = polygon_solid(
        "apron",
        rounded_rectangle(half_x, half_y, 0.55 * INCH, 8),
        apron_top,
        apron_bottom,
        materials["cabinet"],
    )
    add_bevel(apron, 0.08 * INCH, 3)
    objects.append(apron)

    accent = polygon_solid(
        "apron-accent",
        rounded_rectangle(half_x + 0.08 * INCH, half_y + 0.08 * INCH, 0.55 * INCH, 8),
        apron_bottom + 0.06 * INCH,
        apron_bottom - 0.75 * INCH,
        materials["wood"],
    )
    add_bevel(accent, 0.05 * INCH, 2)
    objects.append(accent)

    # Recessed panel outlines on the long apron faces.
    for sz in (-1, 1):
        for center_x in (-half_x * 0.52, 0, half_x * 0.52):
            panel = polygon_solid(
                "apron-panel",
                [
                    (center_x - half_x * 0.20, sz * half_y - 0.03 * INCH),
                    (center_x + half_x * 0.20, sz * half_y - 0.03 * INCH),
                    (center_x + half_x * 0.20, sz * half_y + 0.03 * INCH),
                    (center_x - half_x * 0.20, sz * half_y + 0.03 * INCH),
                ],
                apron_top - 0.65 * INCH,
                apron_bottom + 0.65 * INCH,
                materials["cabinet_panel"],
            )
            add_bevel(panel, 0.04 * INCH, 2)
            objects.append(panel)

    floor = -30 * INCH
    leg_top = apron_bottom - 0.25 * INCH
    leg_bottom = floor + 0.7 * INCH
    positions = []
    for sx in (-1, 1):
        for sz in (-1, 1):
            positions.append((sx * (half_x - 5 * INCH), sz * (half_y - 5 * INCH)))
    for sz in (-1, 1):
        positions.append((0, sz * (half_y - 5 * INCH)))

    profile = [
        (2.35, 0.00),
        (2.35, 0.06),
        (2.12, 0.10),
        (2.05, 0.18),
        (1.72, 0.42),
        (1.48, 0.72),
        (1.42, 0.88),
        (1.62, 0.95),
        (1.62, 1.00),
    ]
    for index, (x, z) in enumerate(positions, start=1):
        height = leg_top - leg_bottom
        bm = bmesh.new()
        rings = []
        segments = 40
        # Square-ish championship leg with softened corners.
        for radius_in, fraction in profile:
            radius = radius_in * INCH
            ring = []
            for i in range(segments):
                angle = (i / segments) * math.tau
                # Superellipse keeps a substantial, slightly squared leg.
                power = 3.2
                cx = math.copysign(abs(math.cos(angle)) ** (2 / power), math.cos(angle))
                cy = math.copysign(abs(math.sin(angle)) ** (2 / power), math.sin(angle))
                ring.append(bm.verts.new(to_blender(x + cx * radius, z + cy * radius, leg_bottom + fraction * height)))
            rings.append(ring)
        for level in range(len(rings) - 1):
            for i in range(segments):
                j = (i + 1) % segments
                bm.faces.new((rings[level][i], rings[level][j], rings[level + 1][j], rings[level + 1][i]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        leg = new_object(f"leg-{index}", bm, materials["wood"])
        add_bevel(leg, 0.04 * INCH, 2)
        objects.append(leg)

        collar = polygon_solid(
            f"leg-collar-{index}",
            rounded_rectangle(2.5 * INCH, 2.5 * INCH, 0.35 * INCH, 5),
            leg_top + 0.15 * INCH,
            leg_top - 1.0 * INCH,
            materials["cabinet"],
        )
        collar.location = to_blender(x, z, 0)
        add_bevel(collar, 0.05 * INCH, 2)
        objects.append(collar)

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=32,
            radius=0.9 * INCH,
            depth=0.45 * INCH,
            location=to_blender(x, z, floor + 0.225 * INCH),
        )
        foot = bpy.context.active_object
        foot.name = f"leveling-foot-{index}"
        foot.data.materials.append(materials["metal"])
        add_bevel(foot, 0.04 * INCH, 2)
        objects.append(foot)

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16,
            radius=0.22 * INCH,
            depth=0.55 * INCH,
            location=to_blender(x, z, floor + 0.65 * INCH),
        )
        stem = bpy.context.active_object
        stem.name = f"leveling-stem-{index}"
        stem.data.materials.append(materials["metal"])
        objects.append(stem)
    return objects


def build_cue(materials):
    length = 58 * INCH
    tip_radius = 0.01275 / 2
    joint_radius = 0.84 * INCH / 2
    butt_radius = 1.2 * INCH / 2
    pieces = []

    def lathe(name, profile, material):
        bm = bmesh.new()
        segments = 48
        rings = []
        for radius, distance in profile:
            ring = []
            for i in range(segments):
                angle = i / segments * math.tau
                ring.append(bm.verts.new((math.cos(angle) * max(radius, 1e-5), math.sin(angle) * max(radius, 1e-5), distance)))
            rings.append(ring)
        for level in range(len(rings) - 1):
            for i in range(segments):
                j = (i + 1) % segments
                try:
                    bm.faces.new((rings[level][i], rings[level][j], rings[level + 1][j], rings[level + 1][i]))
                except ValueError:
                    pass
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        obj = new_object(name, bm, material)
        # Local cue axis is Z, from tip to butt. Lay it along browser X.
        obj.rotation_euler = (0, math.pi / 2, 0)
        pieces.append(obj)
        return obj

    tip_thickness = 0.0075
    crown = 0.0007
    tip_profile = [(0, 0)]
    for i in range(1, 9):
        t = i / 8
        tip_profile.append((tip_radius * math.sin(t * math.pi / 2), crown * (1 - math.cos(t * math.pi / 2))))
    tip_profile.extend([(tip_radius, tip_thickness), (0, tip_thickness)])
    lathe("cue-tip", tip_profile, materials["tip"])

    ferrule_end = tip_thickness + 0.85 * INCH
    lathe("cue-ferrule", [(0, tip_thickness), (tip_radius, tip_thickness), (tip_radius * 1.015, ferrule_end), (0, ferrule_end)], materials["ferrule"])

    shaft_end = 29 * INCH
    shaft = [(0, ferrule_end), (tip_radius * 1.015, ferrule_end)]
    for i in range(1, 25):
        t = i / 24
        distance = ferrule_end + (shaft_end - ferrule_end) * t
        radius = tip_radius * 1.015 + (joint_radius - tip_radius * 1.015) * t ** 1.65
        shaft.append((radius, distance))
    shaft.append((0, shaft_end))
    lathe("cue-shaft", shaft, materials["maple"])

    collar_end = shaft_end + 0.35 * INCH
    lathe("cue-joint-collar", [(0, shaft_end), (0.86 * INCH / 2, shaft_end), (0.86 * INCH / 2, collar_end), (0, collar_end)], materials["joint"])

    bumper_start = length - 0.45 * INCH
    butt = [(0, collar_end), (0.86 * INCH / 2, collar_end)]
    for i in range(1, 21):
        t = i / 20
        distance = collar_end + (bumper_start - collar_end) * t
        radius = 0.43 * INCH + (butt_radius - 0.43 * INCH) * t ** 0.8
        butt.append((radius, distance))
    butt.append((0, bumper_start))
    lathe("cue-butt", butt, materials["butt"])

    def radius_at(distance):
        t = (distance - collar_end) / (bumper_start - collar_end)
        t = max(0, min(1, t))
        return 0.43 * INCH + (butt_radius - 0.43 * INCH) * t ** 0.8

    wrap_end = bumper_start - 3.2 * INCH
    wrap_start = wrap_end - 11.5 * INCH
    wrap = [(0, wrap_start)]
    for i in range(13):
        distance = wrap_start + (wrap_end - wrap_start) * i / 12
        wrap.append((radius_at(distance) + 0.00035, distance))
    wrap.append((0, wrap_end))
    lathe("cue-wrap", wrap, materials["wrap"])

    for distance in (wrap_start - 0.18 * INCH, wrap_end + 0.12 * INCH):
        radius = radius_at(distance) + 0.00045
        lathe("cue-inlay-ring", [(0, distance - 0.06 * INCH), (radius, distance - 0.06 * INCH), (radius, distance + 0.06 * INCH), (0, distance + 0.06 * INCH)], materials["inlay"])

    lathe("cue-bumper", [(0, bumper_start), (butt_radius, bumper_start), (butt_radius * 0.96, length - 0.08 * INCH), (butt_radius * 0.7, length), (0, length)], materials["bumper"])

    parent = bpy.data.objects.new("playing-cue", None)
    bpy.context.collection.objects.link(parent)
    for piece in pieces:
        piece.parent = parent
    return parent


def uv_project(obj, scale_along=0.45, scale_across=4.0):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    for polygon in mesh.polygons:
        normal = polygon.normal
        for loop_index in polygon.loop_indices:
            vertex = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            x, y, z = vertex
            if abs(normal.z) > 0.6:
                if abs(x) > OUTER_X - 6 * INCH and abs(y) < OUTER_Y - 6 * INCH:
                    uv[loop_index].uv = (y * scale_along, x * scale_across)
                else:
                    uv[loop_index].uv = (x * scale_along, y * scale_across)
            elif abs(normal.x) > abs(normal.y):
                uv[loop_index].uv = (y * scale_along, z * scale_across)
            else:
                uv[loop_index].uv = (x * scale_along, z * scale_across)


def planar_uv(obj, scale=1.0):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    for loop in mesh.loops:
        vertex = mesh.vertices[loop.vertex_index].co
        uv[loop.index].uv = (vertex.x * scale, vertex.y * scale)
