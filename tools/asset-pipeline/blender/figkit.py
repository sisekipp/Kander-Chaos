"""
Bausteine für Figuren (Spielfigur und NPCs, Blender-Kommandozeile): Körper aus Querschnitten (`figbody`), ein
gemeinsames Skelett (11 Knochen) und ein gemeinsamer Animationssatz.

- Weiche Hautbindung an Ellbogen, Knien, Hüfte und Schultern (höchstens zwei Knochen je Punkt).
- Materialien: Farbzonen `shirt`, `pants`, `hair` (das Spiel färbt sie je Variante) und feste Farben
  (Haut, Schuhe, Augen …), die die Asset-Pipeline in Vertex-Farben einbackt.
- Animationen als Aktionen (30 fps): idle, walk, run, jump, fall, enter, exit, sit (+ wave, fallover, getup für NPCs).
  Posen werden als Schwenkwinkel im Armaturraum angegeben und in die Ruhelage jedes Knochens umgerechnet.
Blender ist z-oben, Vorderseite zeigt nach −y (im glTF +z). Füße stehen bei z = 0.
"""
import bpy

import figbody

FPS = 30

SKIN = (0.72, 0.47, 0.35)
COLORS = {
    "shirt": (0.55, 0.20, 0.13),
    "pants": (0.12, 0.17, 0.27),
    "hair": (0.12, 0.075, 0.045),
    "skin": SKIN,
    "lips": (0.60, 0.32, 0.26),
    "lid": (0.30, 0.17, 0.12),
    "white": (0.80, 0.78, 0.74),
    "eyes": (0.05, 0.04, 0.035),
    "shoes": (0.09, 0.09, 0.10),
    "sole": (0.62, 0.60, 0.56),
    "inner": (0.68, 0.66, 0.62),
    "cap": (0.40, 0.09, 0.08),
}


def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.actions):
        for item in list(block):
            block.remove(item)
    bpy.context.scene.render.fps = FPS


def material(name, color=None):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    r, g, b = color or COLORS[name]
    bsdf.inputs[0].default_value = (r, g, b, 1.0)
    bsdf.inputs["Roughness"].default_value = 1.0
    return m


def build_body(p):
    """Körper nach Parametern: h (Größe), width (Breite), limb (Dicke der Glieder), belly, female, jacket,
    legs ('long'|'shorts'|'skirt'), sleeves ('none'|'short'|'long'), hair ('short'|'long'|'bun'|'bald'|'pony'),
    cap, beard. Kinder (unter 1,5 m) bekommen einen etwas größeren Kopf, siehe `figbody`."""
    return figbody.build(p, material)


def rig(body, bones, name):
    """Armatur aus den Knochen bauen, Körperteile zu einem Mesh verbinden und binden."""
    arm_data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, arm_data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for bname, (head, tail, parent) in bones.items():
        e = arm_data.edit_bones.new(bname)
        e.head, e.tail, e.roll = head, tail, 0.0
        if parent:
            e.parent = arm_data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    for o in body.parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body.parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    mesh = bpy.context.object
    mesh.name = mesh.data.name = f"{name}-mesh"
    # Teile sind bereits weich schattiert; die Haut hängt an Gelenken anteilig an zwei Knochen
    mesh.parent = arm
    mod = mesh.modifiers.new("skin", "ARMATURE")
    mod.object = arm
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    return arm, mesh, tris
