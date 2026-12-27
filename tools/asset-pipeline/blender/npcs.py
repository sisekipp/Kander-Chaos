"""
NPC-Figuren für Kandern Chaos (Kinder, Erwachsene, Ältere; natürliche Proportionen, ohne Logos), Blender-Kommandozeile:

    blender -b --python-exit-code 1 -P tools/asset-pipeline/blender/npcs.py -- assets/own

Alle teilen Skelett (`figkit.skeleton`) und Animationssatz: stehen, gehen, rennen, winken, umfallen, aufstehen.
Die Asset-Pipeline backt die Animationen in eine Animationstextur je Figur (`src/bakeVat.ts`) und entfernt sie
danach aus dem Modell; im Spiel laufen die Figuren über Babylons BakedVertexAnimationManager mit Thin Instances.
Farben sind fest (kein Farbzonen-Material): ein Material, ein Draw Call je Figurmodell.
"""
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from figanim import CLIPS, NPC_CLIPS, bake_actions  # noqa: E402
from figkit import COLORS, build_body, material, reset, rig  # noqa: E402
from figure import export  # noqa: E402

# Kleidung je Figur: Materialnamen bleiben `shirt`/`pants`/`hair`, nur die Farben ändern sich
NPCS = [
    ("npc-kid-girl", dict(h=1.30, hair="pony", legs="skirt", female=True),
     dict(shirt=(0.62, 0.38, 0.42), pants=(0.16, 0.22, 0.36), hair=(0.42, 0.27, 0.12), shoes=(0.55, 0.52, 0.50))),
    ("npc-kid-boy", dict(h=1.36, hair="short", legs="shorts", cap=True),
     dict(shirt=(0.20, 0.36, 0.26), pants=(0.24, 0.22, 0.18), hair=(0.16, 0.10, 0.06), cap=(0.12, 0.18, 0.32))),
    ("npc-teen", dict(h=1.66, hair="long", sleeves="long", female=True, jacket=True),
     dict(shirt=(0.10, 0.11, 0.13), pants=(0.17, 0.23, 0.34), hair=(0.10, 0.06, 0.04), shoes=(0.60, 0.58, 0.55))),
    ("npc-woman", dict(h=1.69, hair="bun", legs="skirt", female=True, sleeves="long"),
     dict(shirt=(0.46, 0.15, 0.13), pants=(0.10, 0.12, 0.17), hair=(0.24, 0.12, 0.06), shoes=(0.12, 0.07, 0.05))),
    ("npc-man", dict(h=1.82, hair="short", width=1.08, limb=1.06, beard=True, sleeves="long", jacket=True),
     dict(shirt=(0.16, 0.20, 0.24), pants=(0.24, 0.19, 0.13), hair=(0.14, 0.09, 0.055), shoes=(0.16, 0.10, 0.06))),
    ("npc-worker", dict(h=1.79, hair="short", width=1.12, limb=1.1, sleeves="long", cap=True, jacket=True),
     dict(shirt=(0.62, 0.27, 0.05), pants=(0.11, 0.14, 0.20), hair=(0.10, 0.08, 0.06), cap=(0.60, 0.46, 0.08), inner=(0.30, 0.31, 0.32))),
    ("npc-grandma", dict(h=1.60, hair="bun", legs="skirt", sleeves="long", width=1.08, belly=0.02, female=True, jacket=True),
     dict(shirt=(0.32, 0.24, 0.36), pants=(0.20, 0.18, 0.22), hair=(0.60, 0.59, 0.58), shoes=(0.14, 0.09, 0.07))),
    ("npc-grandpa", dict(h=1.72, hair="bald", sleeves="long", width=1.1, belly=0.03, beard=True, cap=True, jacket=True),
     dict(shirt=(0.25, 0.29, 0.20), pants=(0.17, 0.16, 0.15), hair=(0.56, 0.55, 0.54), cap=(0.20, 0.17, 0.13), shoes=(0.13, 0.08, 0.05))),
]

NPC_SET = {k: CLIPS[k] for k in ("idle", "walk", "run")} | NPC_CLIPS


def main():
    for name, params, colors in NPCS:
        reset()
        for mat, c in {**COLORS, **colors}.items():
            material(mat, c)
        body, bones = build_body(params)
        arm, mesh, tris = rig(body, bones, "npc")
        bake_actions(arm, NPC_SET, scale=params["h"] / 1.45)
        export(arm, mesh, name)
        print(f"[modelle] {name}: {tris} Dreiecke, Animationen {sorted(NPC_SET)}")


main()
