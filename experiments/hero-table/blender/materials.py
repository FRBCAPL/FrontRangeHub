"""Materials and offline texture images for the refined Hero Table."""

import math
import os

import bpy
import numpy as np


def save_image(name, pixels, directory, srgb=True):
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width=width, height=height, alpha=True)
    image.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    image.pixels.foreach_set(pixels.astype(np.float32).ravel())
    path = os.path.join(directory, f"{name}.png")
    image.filepath_raw = path
    image.file_format = "PNG"
    image.save()
    image.filepath = path
    return image


def value_noise(width, height, cells_x, cells_y, seed):
    rng = np.random.default_rng(seed)
    grid = rng.random((cells_y + 1, cells_x + 1))
    ys = np.linspace(0, cells_y, height, endpoint=False)
    xs = np.linspace(0, cells_x, width, endpoint=False)
    y0 = np.floor(ys).astype(int)
    x0 = np.floor(xs).astype(int)
    fy = ys - y0
    fx = xs - x0
    fy = fy * fy * (3 - 2 * fy)
    fx = fx * fx * (3 - 2 * fx)
    a = grid[y0[:, None], x0[None, :]]
    b = grid[y0[:, None], x0[None, :] + 1]
    c = grid[y0[:, None] + 1, x0[None, :]]
    d = grid[y0[:, None] + 1, x0[None, :] + 1]
    top = a + (b - a) * fx[None, :]
    bottom = c + (d - c) * fx[None, :]
    return top + (bottom - top) * fy[:, None]


def fbm(width, height, seed, base=4):
    total = np.zeros((height, width))
    amplitude = 0.5
    norm = 0
    cells = base
    for octave in range(5):
        total += amplitude * value_noise(width, height, cells, cells, seed + octave)
        norm += amplitude
        amplitude *= 0.5
        cells *= 2
    return total / norm


def cloth_images(directory, size=1024):
    broad = fbm(size, size, 3, 3) - 0.5
    medium = fbm(size, size, 17, 24) - 0.5
    yy, xx = np.mgrid[0:size, 0:size] / size
    weave_x = np.sin(xx * math.tau * 220)
    weave_y = np.sin(yy * math.tau * 220)
    groom = np.sin(yy * math.tau * 7 + medium * 3)
    nap = np.sin((yy * 0.82 + xx * 0.18) * math.tau * 3 + broad * 4)
    variation = broad * 0.075 + medium * 0.035 + groom * 0.012 + nap * 0.018 + (weave_x + weave_y) * 0.006
    base = np.array([0.025, 0.105, 0.245])
    color = np.clip(base[None, None, :] * (1 + variation[..., None] * 1.8), 0, 1)
    rgba = np.dstack([color, np.ones((size, size))])

    rough = np.clip(0.90 + medium * 0.05 + (weave_x + weave_y) * 0.012, 0, 1)
    rough_rgba = np.dstack([rough, rough, rough, np.ones_like(rough)])

    nx = 0.5 + weave_x * 0.035 + medium * 0.04 + nap * 0.012
    ny = 0.5 + weave_y * 0.03 + groom * 0.025 + broad * 0.03
    normal = np.dstack([nx, ny, np.ones_like(nx), np.ones_like(nx)])
    return {
        "color": save_image("cloth-color", rgba, directory, True),
        "roughness": save_image("cloth-roughness", rough_rgba, directory, False),
        "normal": save_image("cloth-normal", normal, directory, False),
    }


def wood_image(directory, name, dark, light, size=1024, seed=8):
    yy, xx = np.mgrid[0:size, 0:size] / size
    warp = (fbm(size, size, seed, 3) - 0.5) * 0.08
    grain_coordinate = yy + warp + 0.012 * np.sin(xx * math.tau * 3)
    rings = np.sin(grain_coordinate * math.tau * 22)
    fine = np.sin(grain_coordinate * math.tau * 95)
    pores = fbm(size, size, seed + 4, 80)
    tone = 0.5 + rings * 0.20 + fine * 0.07 + (pores - 0.5) * 0.30
    # Occasional darker cathedral figure.
    figure = np.sin((grain_coordinate + 0.08 * np.sin(xx * math.tau)) * math.tau * 5)
    tone += figure * 0.025
    tone = np.clip(tone, 0, 1)
    dark = np.array(dark)
    light = np.array(light)
    color = dark[None, None, :] + (light - dark)[None, None, :] * tone[..., None]
    rgba = np.dstack([color, np.ones((size, size))])
    rough_value = np.clip(0.68 + (1 - tone) * 0.12, 0, 1)
    rough = np.dstack([rough_value, rough_value, rough_value, np.ones_like(rough_value)])
    return {
        "color": save_image(f"{name}-color", rgba, directory, True),
        "roughness": save_image(f"{name}-roughness", rough, directory, False),
    }


def principled(name, color, roughness, metallic=0.0, coat=0.0, coat_roughness=0.2):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.5
    return material


def reduce_specular(material, level):
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = level
    return material


def image_material(name, images, roughness, coat=0.0, normal_strength=0.25):
    material = principled(name, (1, 1, 1), roughness, coat=coat)
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    color = nodes.new("ShaderNodeTexImage")
    color.image = images["color"]
    links.new(color.outputs["Color"], bsdf.inputs["Base Color"])
    if "roughness" in images:
        rough = nodes.new("ShaderNodeTexImage")
        rough.image = images["roughness"]
        rough.image.colorspace_settings.name = "Non-Color"
        links.new(rough.outputs["Color"], bsdf.inputs["Roughness"])
    if "normal" in images:
        normal_image = nodes.new("ShaderNodeTexImage")
        normal_image.image = images["normal"]
        normal_image.image.colorspace_settings.name = "Non-Color"
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = normal_strength
        links.new(normal_image.outputs["Color"], normal.inputs["Color"])
        links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
    return material


def cloth_material(images):
    material = image_material("tournament-cloth", images, 0.9, normal_strength=0.18)
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.04
        bsdf.inputs["Sheen Roughness"].default_value = 0.6
    return material


BALL_COLORS = {
    1: (0.89, 0.71, 0.02),
    2: (0.055, 0.20, 0.55),
    3: (0.70, 0.075, 0.10),
    4: (0.27, 0.09, 0.43),
    5: (0.84, 0.34, 0.035),
    6: (0.055, 0.40, 0.16),
    7: (0.36, 0.065, 0.11),
    8: (0.025, 0.025, 0.028),
}


def ball_image(directory, number, size=512):
    yy, xx = np.mgrid[0:size, 0:size]
    u = (xx + 0.5) / size
    v = (yy + 0.5) / size
    theta = u * math.tau
    phi = v * math.pi
    x = np.cos(theta) * np.sin(phi)
    y = np.cos(phi)
    z = np.sin(theta) * np.sin(phi)

    white = np.array([0.93, 0.91, 0.86])
    if number == "cue":
        color = np.broadcast_to(white, (size, size, 3)).copy()
        for axis in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
            dot = x * axis[0] + y * axis[1] + z * axis[2]
            spot = dot > math.cos(0.19)
            color[spot] = (0.68, 0.075, 0.085)
    else:
        base_number = number if number <= 8 else number - 8
        base = np.array(BALL_COLORS[base_number])
        if number >= 9:
            color = np.broadcast_to(white, (size, size, 3)).copy()
            stripe = (v > 0.31) & (v < 0.69)
            color[stripe] = base
        else:
            color = np.broadcast_to(base, (size, size, 3)).copy()

        # Number discs on opposite sides, drawn as circles in the spherical projection.
        for axis, flip in (((1, 0, 0), 1), ((-1, 0, 0), -1)):
            dot = x * axis[0] + y * axis[1] + z * axis[2]
            inside = dot > math.cos(0.43)
            color[inside] = (0.95, 0.93, 0.88)
            # Gnomonic projection onto the number disc. The horizontal axis
            # points toward +Z when viewed from outside the +X side, and is
            # reversed on the opposite side so both numbers read correctly.
            depth = np.maximum(dot, 1e-4)
            radius = math.tan(0.43)
            horizontal = (z / depth) / radius * axis[0]
            vertical = (y / depth) / radius
            glyph = load_glyph(directory, number)
            gh, gw = glyph.shape
            # Map the disc onto the glyph image. Disc coordinates span about -1..1.
            gx = np.clip(((horizontal * 0.72 + 1) * 0.5 * (gw - 1)).astype(int), 0, gw - 1)
            # load_glyph already flips Blender's bottom-up pixel rows.
            gy = np.clip(((vertical * 0.72 + 1) * 0.5 * (gh - 1)).astype(int), 0, gh - 1)
            ink = glyph[gy, gx] > 0.45
            color[inside & ink] = (0.055, 0.055, 0.06)

    rgba = np.dstack([np.clip(color, 0, 1), np.ones((size, size))])
    return save_image(f"ball-{number}", rgba, directory, True)


def load_glyph(directory, number):
    path = os.path.join(directory, "glyphs", f"digit-{number}.png")
    image = bpy.data.images.load(path, check_existing=True)
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    # Blender stores image rows from bottom to top.
    return np.flipud(pixels[:, :, 0])


def _draw_number(color, inside, horizontal, vertical, number):
    text = str(number)
    # Seven-segment style digits are clear and original.
    segments = {
        "0": "abcdef",
        "1": "bc",
        "2": "abdeg",
        "3": "abcdg",
        "4": "bcfg",
        "5": "acdfg",
        "6": "acdefg",
        "7": "abc",
        "8": "abcdefg",
        "9": "abcdfg",
    }
    count = len(text)
    digit_width = 0.30 if count == 1 else 0.22
    gap = 0.08
    total = count * digit_width + (count - 1) * gap
    mask = np.zeros(horizontal.shape, dtype=bool)
    for index, character in enumerate(text):
        left = -total / 2 + index * (digit_width + gap)
        right = left + digit_width
        top = 0.32
        bottom = -0.32
        middle = 0
        thickness = 0.055
        hx = horizontal
        vy = vertical
        definitions = {
            "a": (hx > left) & (hx < right) & (np.abs(vy - top) < thickness),
            "b": (np.abs(hx - right) < thickness) & (vy > middle) & (vy < top),
            "c": (np.abs(hx - right) < thickness) & (vy > bottom) & (vy < middle),
            "d": (hx > left) & (hx < right) & (np.abs(vy - bottom) < thickness),
            "e": (np.abs(hx - left) < thickness) & (vy > bottom) & (vy < middle),
            "f": (np.abs(hx - left) < thickness) & (vy > middle) & (vy < top),
            "g": (hx > left) & (hx < right) & (np.abs(vy - middle) < thickness),
        }
        for segment in segments[character]:
            mask |= definitions[segment]
        if character in ("6", "9"):
            underline = (hx > left) & (hx < right) & (np.abs(vy + 0.43) < 0.025)
            mask |= underline
    color[inside & mask] = (0.06, 0.06, 0.065)


def create_materials(texture_dir):
    os.makedirs(texture_dir, exist_ok=True)
    cloth = cloth_images(texture_dir)
    walnut = wood_image(texture_dir, "walnut", (0.045, 0.020, 0.010), (0.17, 0.078, 0.035))
    maple = wood_image(texture_dir, "maple", (0.58, 0.43, 0.25), (0.82, 0.68, 0.46), 512, 12)
    butt = wood_image(texture_dir, "butt-wood", (0.045, 0.020, 0.011), (0.15, 0.065, 0.032), 512, 19)

    materials = {
        "cloth": cloth_material(cloth),
        "wood": reduce_specular(image_material("rail-wood", walnut, 0.74, coat=0.0), 0.22),
        "cabinet": principled("cabinet-charcoal", (0.035, 0.037, 0.041), 0.48),
        "cabinet_panel": principled("cabinet-panel", (0.028, 0.030, 0.034), 0.55),
        "metal": principled("brushed-metal", (0.22, 0.23, 0.24), 0.34, metallic=0.8),
        "sight": principled("ivory-sight", (0.86, 0.80, 0.66), 0.3, coat=0.25),
        "liner": principled("pocket-leather", (0.018, 0.013, 0.010), 0.62),
        "facing": principled("pocket-facing-leather", (0.030, 0.020, 0.014), 0.58),
        "maple": image_material("cue-maple", maple, 0.32, coat=0.35),
        "butt": image_material("cue-butt", butt, 0.34, coat=0.4),
        "ferrule": principled("cue-ferrule", (0.91, 0.89, 0.83), 0.22, coat=0.4),
        "tip": principled("cue-tip", (0.10, 0.20, 0.32), 0.78),
        "wrap": principled("cue-wrap", (0.018, 0.018, 0.02), 0.72),
        "joint": principled("cue-joint", (0.62, 0.64, 0.66), 0.25, metallic=0.9),
        "inlay": principled("cue-inlay", (0.84, 0.76, 0.60), 0.3),
        "bumper": principled("cue-bumper", (0.015, 0.015, 0.015), 0.7),
        "floor": principled("floor", (0.035, 0.034, 0.033), 0.82),
        "wall": principled("wall", (0.055, 0.056, 0.06), 0.9),
        "fixture": principled("fixture-housing", (0.025, 0.026, 0.028), 0.4, metallic=0.45),
    }
    diffuser = principled("fixture-diffuser", (1.0, 0.94, 0.84), 0.55)
    bsdf = diffuser.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.94, 0.84, 1)
    bsdf.inputs["Emission Strength"].default_value = 5
    materials["diffuser"] = diffuser

    balls = {}
    for number in ["cue", *range(1, 16)]:
        image = ball_image(texture_dir, number)
        material = principled(f"ball-{number}", (1, 1, 1), 0.12, coat=0.18, coat_roughness=0.05)
        nodes = material.node_tree.nodes
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = image
        material.node_tree.links.new(texture.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
        balls[str(number)] = material
    materials["balls"] = balls
    return materials
