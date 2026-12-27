"""
Bausteine für Automodelle (Blender-Kommandozeile): Karosserie aus Seitenprofilen, Radläufe, Räder, Kennzeichen
und ein allgemeiner Auto-Bauer `car(c)`, der aus wenigen Maßen ein vollständiges Auto mit Lichtern, Türen,
Spiegeln und Stoßfängern macht. Vorderseite −y, links = +x, Boden z = 0.
"""
import math
import os
import sys

import bmesh
import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from bodykit import Shell, bumper, greenhouse  # noqa: E402
from kit import add, box, export, tube  # noqa: E402


def prism(profile, hw_bottom, hw_top, mat, group="body", bevel=0.0):
    """Seitenprofil [(y, z), …] (geschlossen) über die Breite ziehen; halbe Breite wächst linear von unten nach oben."""
    zs = [z for _, z in profile]
    z0, z1 = min(zs), max(zs)
    hw = lambda z: hw_bottom + (hw_top - hw_bottom) * ((z - z0) / (z1 - z0) if z1 > z0 else 0)  # noqa: E731
    mesh = bpy.data.meshes.new("prism")
    bm = bmesh.new()
    left = [bm.verts.new((hw(z), y, z)) for y, z in profile]
    right = [bm.verts.new((-hw(z), y, z)) for y, z in profile]
    bm.faces.new(left)
    bm.faces.new(list(reversed(right)))
    n = len(profile)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((left[j], left[i], right[i], right[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new("prism", mesh)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    if bevel > 0:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return add(o, mat, group)


def cut_arches(obj, axles, radius):
    """Radläufe: Zylinder entlang x von der Karosserie abziehen."""
    for y, z in axles:
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius, depth=3, location=(0, y, z), rotation=(0, math.pi / 2, 0))
        cutter = bpy.context.object
        mod = obj.modifiers.new("arch", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.object = cutter
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter)


def car_wheel(name, x, y, r, width):
    """Reifen mit runder Flanke, Felge mit fünf Doppelspeichen."""
    side = 1 if x > 0 else -1
    quarter = (0, math.pi / 2, 0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=r, depth=width, location=(x, y, r), rotation=quarter)
    tire = bpy.context.object
    mod = tire.modifiers.new("bevel", "BEVEL")
    mod.width, mod.segments, mod.limit_method = 0.03, 1, "ANGLE"
    bpy.ops.object.modifier_apply(modifier=mod.name)
    add(tire, "tire", name)
    face = x + side * width / 2
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=r * 0.68, depth=0.012, location=(face, y, r), rotation=quarter)
    add(bpy.context.object, "metal_dark", name)
    bpy.ops.mesh.primitive_torus_add(major_radius=r * 0.66, minor_radius=0.014, major_segments=18, minor_segments=4, location=(face, y, r), rotation=quarter)
    add(bpy.context.object, "rim", name)
    for k in range(5):
        a = k * math.tau / 5
        for d in (-0.16, 0.16):
            p = (face + side * 0.008, y + math.cos(a + d) * r * 0.64, r + math.sin(a + d) * r * 0.64)
            tube((face + side * 0.018, y + math.cos(a) * 0.03, r + math.sin(a) * 0.03), p, 0.014, "rim", name, seg=4)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=r * 0.16, depth=0.03, location=(face + side * 0.008, y, r), rotation=quarter)
    add(bpy.context.object, "rim", name)


def plate(y, z, group, facing):
    """Kennzeichen ohne Schrift mit blauem Euro-Streifen links."""
    box(0.52, 0.012, 0.12, (0, y, z), "plate", group)
    box(0.05, 0.014, 0.12, (-0.235 * facing, y + 0.001 * facing, z), "plate_blue", group)


def car(c):
    """
    Auto aus einem Maß-Wörterbuch:
    lower: Seitenprofil der Karosserie [(y, z)], hw: halbe Breite, r: Radradius, wb: halber Radstand,
    track: halbe Spurweite, front/rear: y der Stirnflächen, cabin: Glasprofil [Basis vorn, Scheibe oben,
    Dach hinten, Basis hinten] (oder None), cab_hw: (unten, oben), b: y der B-/C-Säulen, doors: [(Mitte, Länge)],
    lamp_z/tail_z/bumper_z: Höhen, boxy: kantiger Aufbau aus dem Seitenprofil (Kastenwagen), roof: Dach in Wagenfarbe (Standard ja), extras: Funktion für Sonderteile.
    """
    r, wb, hw = c["r"], c["wb"], c["hw"]
    shell = None if c.get("boxy") else Shell(c)
    body = shell.build() if shell else prism(c["lower"], hw, hw - 0.03, "paint", bevel=c.get("bevel", 0.06))
    cut_arches(body, [(-wb, r), (wb, r)], r + 0.055)
    for y in (-wb, wb):  # dunkle Radhäuser
        box(2 * hw - 0.5, 2 * r + 0.06, r + 0.04, (0, y, r + 0.1), "plastic")
    cab = c.get("cabin")
    belt = c.get("belt", cab[0][1] if cab else 0.9)
    if cab and shell:
        greenhouse(c, shell)
    elif cab:
        prism(cab, *c["cab_hw"], "glass")
    fy, ry = c["front"], c["rear"]
    lz, tz, bz = c.get("lamp_z", 0.7), c.get("tail_z", 0.8), c.get("bumper_z", 0.42)
    wide = lambda y: (shell.width(y) if shell else hw)  # noqa: E731
    for s in (1, -1):
        name = "left" if s > 0 else "right"
        fx, rx = wide(fy + 0.12), wide(ry - 0.08)
        turn = math.radians(24) * s
        box(0.34, 0.2, 0.14, (s * (fx - 0.2), fy + 0.12, lz), "metal_dark", rot=(math.radians(-12), 0, turn), bevel=0.04)
        for dx in (-0.075, 0.075):  # zwei Linsen je Scheinwerfer
            box(0.11, 0.2, 0.09, (s * (fx - 0.2 + dx), fy + 0.108 + dx * 0.45, lz), "lamp", rot=(math.radians(-12), 0, turn), bevel=0.03)
        box(0.05, 0.12, 0.04, (s * (fx - 0.035), fy + 0.22, lz - 0.03), "indicator", bevel=0.01)
        box(0.24, 0.14, 0.17, (s * (rx - 0.13), ry - 0.07, tz), "taillight", rot=(0, 0, -turn * 0.6), bevel=0.04)
        box(0.1, 0.14, 0.05, (s * (rx - 0.16), ry - 0.065, tz - 0.03), "lamp", rot=(0, 0, -turn * 0.6), bevel=0.01)
        dz0, dz1 = bz + 0.04, belt - 0.03
        for k, (dy, dl) in enumerate(c.get("doors", [])):
            group = f"detach_door_{name}" if k == 0 else "body"
            if shell:
                shell.door(s, dy, dl, group)
            else:
                box(0.02, dl, dz1 - dz0, (s * (hw + 0.005), dy, (dz0 + dz1) / 2), "paint", group, bevel=0.006)
                box(0.025, 0.12, 0.03, (s * (hw + 0.02), dy + dl / 2 - 0.15, dz1 - 0.07), "plastic", group)
        if cab:
            mirror = f"detach_mirror_{name}"
            my, mz = cab[0][0] + 0.3, cab[0][1] + 0.1
            tube((s * (hw - 0.08), my, mz - 0.03), (s * (hw + 0.06), my, mz + 0.02), 0.02, "plastic", mirror)
            box(0.2, 0.1, 0.13, (s * (hw + 0.11), my + 0.01, mz + 0.05), "plastic", mirror, rot=(0, 0, -turn * 0.5), bevel=0.04)
            box(0.16, 0.01, 0.1, (s * (hw + 0.11), my + 0.062, mz + 0.05), "rim", mirror)
        box(0.05, 2 * wb - 2 * r - 0.2, 0.09, (s * (hw - 0.06), 0, c["lower"][0][1] + 0.02), "plastic", bevel=0.02)  # Schweller
    for k in range(3):  # Kühlergrill aus Lamellen
        box(0.72, 0.05, 0.022, (0, fy + 0.012 * k, lz - 0.06 + 0.035 * k), "plastic", bevel=0.006)
    y0, y1 = (shell.y0, shell.y1) if shell else (c["lower"][0][0] - 0.05, ry)
    bumper(y0, 1, wide, bz, "detach_bumper_front")
    bumper(y1, -1, wide, bz, "detach_bumper_back")
    plate(y0 - 0.07, bz + 0.05, "detach_bumper_front", -1)
    plate(y1 + 0.012, c.get("rear_plate_z", bz + 0.24), "body", 1)
    if c.get("extras"):
        c["extras"](c)
    for wy, fb in ((-wb, "front"), (wb, "back")):
        car_wheel(f"wheel-{fb}-left", c["track"], wy, r, c.get("tire_w", 0.19))
        car_wheel(f"wheel-{fb}-right", -c["track"], wy, r, c.get("tire_w", 0.19))
    export(c["id"])
