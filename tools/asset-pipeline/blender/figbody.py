"""
Figurenkörper aus verbundenen Querschnitten (Blender-Kommandozeile): Rumpf, Glieder, Kopf mit Gesicht, Haare,
Hände und Schuhe. Punkte an Gelenken hängen anteilig an zwei Knochen, damit Ellbogen und Knie weich beugen.
Blender ist z-oben, Vorderseite −y, Füße bei z = 0. Maße sind Anteile der Körpergröße h.
"""
import math

import bmesh
import bpy
from mathutils import Vector


def child(p):
    """Kindlichkeit 0 (erwachsen) … 1 (Grundschule): größerer Kopf, kürzere Beine."""
    return max(0.0, min(1.0, (1.62 - p["h"]) / 0.34)) if p.get("child", p["h"] < 1.5) else 0.0


def skeleton(p):
    """Knochen (Anfang, Ende, Elternteil) mit natürlichen Proportionen: Erwachsene ≈ 7,3 Kopfhöhen."""
    h, k = p["h"], child(p)
    f = lambda a, c: h * (a + (c - a) * k)  # noqa: E731
    hip, chest, neck = f(0.525, 0.495), f(0.61, 0.58), f(0.845, 0.80)
    sh, el, wr = f(0.812, 0.77), f(0.635, 0.60), f(0.485, 0.46)
    kn, an = f(0.285, 0.265), h * 0.045
    sx = h * 0.099 * p.get("width", 1.0)
    b = {
        "hips": ((0, 0, hip), (0, 0, chest), None),
        "spine": ((0, 0, chest), (0, 0, neck), "hips"),
        "head": ((0, 0, neck), (0, 0, h), "spine"),
    }
    for side, s in (("L", 1), ("R", -1)):
        b[f"upper_arm.{side}"] = ((s * sx, 0, sh), (s * (sx + 0.018 * h), 0.004 * h, el), "spine")
        b[f"forearm.{side}"] = ((s * (sx + 0.018 * h), 0.004 * h, el), (s * (sx + 0.026 * h), -0.012 * h, wr), f"upper_arm.{side}")
        b[f"thigh.{side}"] = ((s * 0.052 * h, 0, hip), (s * 0.055 * h, 0, kn), "hips")
        b[f"shin.{side}"] = ((s * 0.055 * h, 0, kn), (s * 0.055 * h, 0.004 * h, an), f"thigh.{side}")
    return b


class Body:
    """Sammelt Teile (Objekt mit Material und Knochengewichten); `figkit.rig` verbindet sie zu einem Mesh."""

    def __init__(self, material):
        self.parts, self.material = [], material

    def mesh(self, rows, mat, weights, closed=(True, True), wrap=True, edit=None):
        """Haut aus Ringen `rows`; `weights[i]` = {Knochen: Gewicht} je Ring, `closed` = Deckel vorn/hinten."""
        me = bpy.data.meshes.new("part")
        bm = bmesh.new()
        vs = [[bm.verts.new(q) for q in r] for r in rows]
        n = len(rows[0])
        for i in range(len(rows) - 1):
            for j in range(n if wrap else n - 1):
                bm.faces.new((vs[i][j], vs[i][(j + 1) % n], vs[i + 1][(j + 1) % n], vs[i + 1][j]))
        for flag, r in zip(closed, (vs[0], vs[-1])):
            if flag:
                c = bm.verts.new(sum((v.co for v in r), Vector()) / n)
                for j in range(n if wrap else n - 1):
                    bm.faces.new((r[j], r[(j + 1) % n], c) if r is vs[-1] else (r[(j + 1) % n], r[j], c))
        if wrap:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new("part", me)
        bpy.context.collection.objects.link(o)
        caps = [weights[0]] * closed[0] + [weights[-1]] * closed[1]
        # Gewichte je Ring oder – als Funktion der Position – je Punkt
        self.bind(o, [w(q) if callable(w) else w for w, r in zip(weights, rows) for q in r] + caps)
        return self.finish(o, mat)

    def bind(self, o, per_vertex):
        for i, w in enumerate(per_vertex):
            for bone, x in w.items():
                vg = o.vertex_groups.get(bone) or o.vertex_groups.new(name=bone)
                vg.add([i], x, "REPLACE")

    def finish(self, o, mat):
        o.data.materials.append(self.material(mat))
        for f in o.data.polygons:
            f.use_smooth = True
        self.parts.append(o)
        return o

    def ball(self, r, center, mat, bone, scale=(1, 1, 1), seg=(8, 6)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=seg[0], ring_count=seg[1], radius=r, location=center)
        o = bpy.context.object
        o.scale = scale
        o.data.materials.clear()
        self.bind(o, [{bone: 1.0}] * len(o.data.vertices))
        return self.finish(o, mat)


def ring(c, rx, ry, n=10, power=2.3, tilt=0.0):
    """Superellipse um c in der waagerechten Ebene (rx seitlich, ry vorn/hinten)."""
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n
        ca, sa = math.cos(a), math.sin(a)
        x = math.copysign(abs(ca) ** (2 / power), ca) * rx
        y = math.copysign(abs(sa) ** (2 / power), sa) * ry
        out.append((c[0] + x, c[1] + y, c[2] + y * tilt))
    return out


def tube(body, stations, mat, n=9, closed=(True, True)):
    """Glied aus Stationen (Mitte, rx, ry, Gewichte)."""
    body.mesh([ring(c, rx, ry, n, 2.1) for c, rx, ry, _ in stations], mat, [w for *_, w in stations], closed)


def mix(a, b, t):
    return {a: 1 - t, b: t} if 0 < t < 1 else {(b if t >= 1 else a): 1.0}


def torso(body, p, b):
    h, k, w, belly = p["h"], child(p), p.get("width", 1.0), p.get("belly", 0.0)
    f = p.get("female", False)
    hip, chest, neck = b["hips"][0][2], b["spine"][0][2], b["head"][0][2]
    z = lambda t: hip + (neck - hip) * t  # noqa: E731
    waist = (0.079 if f else 0.09) + 0.01 * k
    rows = [  # (Höhe 0 = Hüfte … 1 = Halsansatz, halbe Breite, halbe Tiefe, Versatz nach vorn, Gewicht spine)
        (0.0 if p.get("legs") == "skirt" else -0.17, 0.108 if f else 0.106, 0.078, 0.0, 0.0),
        (0.06, 0.103 if f else 0.101, 0.074 + belly * 0.5, 0.0, 0.0),
        (0.2, waist + belly * 0.5, 0.062 + belly, 0.004 + belly * 0.4, 0.3), (0.38, waist + 0.004 + belly * 0.4, 0.062 + belly * 0.8, 0.006 + belly * 0.3, 0.8),
        (0.6, 0.101, 0.068 + (0.012 if f else 0.004), 0.008 if f else 0.002, 1.0), (0.76, 0.108, 0.064, 0.0, 1.0), (0.87, 0.104, 0.053, -0.004, 1.0),
        (0.94, 0.076, 0.042, -0.006, 1.0), (1.0, 0.043, 0.036, -0.006, 1.0),
    ]
    body.mesh([ring((0, -o * h, z(t)), rx * h * w, ry * h, 14, 2.5) for t, rx, ry, o, _ in rows], "shirt",
              [mix("hips", "spine", s) for *_, s in rows], (False, False))
    if p.get("jacket"):  # Ausschnitt: helles Hemd im V der Jacke
        v = [(t, ry + o + 0.0035, x) for (t, _, ry, o, _), x in zip(rows[4:8], (0.003, 0.014, 0.022, 0.03))]
        body.mesh([[(-x * h, -y * h, z(t)), (0, -(y + 0.002) * h, z(t)), (x * h, -y * h, z(t))] for t, y, x in v], "inner", [{"spine": 1.0}] * 4,
                  (False, False), wrap=False)
    body.mesh([ring((0, 0, hip + d * h), rx * h * w, ry * h, 12, 2.5) for d, rx, ry in ((-0.05, 0.07, 0.056), (-0.02, 0.09, 0.064), (0.03, 0.09, 0.064))],
              "pants", [{"hips": 1.0}] * 3, (True, False))
    if p.get("legs") == "skirt":
        def sway(k):  # Rock schwingt mit: jede Seite folgt ihrem Oberschenkel, die Mitte beiden
            def weight(q):
                left = max(0.0, min(1.0, 0.5 + q[0] / (0.11 * h)))
                return {"hips": 1 - k, "thigh.L": k * left, "thigh.R": k * (1 - left)}
            return weight
        body.mesh([ring((0, 0, hip - d * h), r * h, r * 0.84 * h, 16, 2.1) for d, r in ((-0.02, 0.09), (0.03, 0.108), (0.08, 0.118), (0.14, 0.128), (0.2, 0.137))],
                  "pants", [sway(k) for k in (0, 0.2, 0.5, 0.78, 0.92)], (False, False))
    body.mesh([ring((0, y * h, neck + d * h), r * h, r * h, 8, 2) for d, r, y in ((-0.012, 0.036, 0.004), (0.012, 0.031, 0.0), (0.05, 0.031, -0.004))],
              "skin", [mix("spine", "head", t) for t in (0, 0.5, 1)], (False, False))


def limbs(body, p, b):
    h, w, t = p["h"], p.get("width", 1.0), p.get("limb", 1.0)
    legs, sleeves = p.get("legs", "long"), p.get("sleeves", "short")
    for side in "LR":
        s = 1 if side == "L" else -1
        ua, fa, th, sn = (f"{n}.{side}" for n in ("upper_arm", "forearm", "thigh", "shin"))
        a, e, r = Vector(b[ua][0]), Vector(b[ua][1]), Vector(b[fa][1])
        at = lambda q: a.lerp(e, q) if q <= 1 else e.lerp(r, q - 1)  # noqa: E731
        arm = [(-0.07, 0.014, 0.018), (0.0, 0.026, 0.03), (0.13, 0.032, 0.035), (0.38, 0.03, 0.033), (0.7, 0.026, 0.028), (0.93, 0.024, 0.026),
               (1.07, 0.024, 0.025), (1.35, 0.025, 0.026), (1.7, 0.019, 0.02), (2.0, 0.0155, 0.017)]
        def aw(q):
            if q < 0.1:
                return mix("spine", ua, 0.5 + 4 * q) if q > 0 else {"spine": 0.4, ua: 0.6}
            return mix(ua, fa, (q - 0.86) / 0.28)
        st = [(at(q), rx * h * t, ry * h * t, aw(q)) for q, rx, ry in arm]
        cut = {"none": 0, "short": 4, "long": 10}[sleeves]
        if cut:
            grow = 0.005 * h
            sl = [(c, rx + grow, ry + grow, wt) for c, rx, ry, wt in st[:cut]]
            if sleeves == "short":  # Ärmelsaum kurz über dem Ellbogen
                sl.append((at(0.62), 0.036 * h * t, 0.038 * h * t, {ua: 1.0}))
            tube(body, sl, "shirt", closed=(True, True))
        if sleeves != "long":
            tube(body, st[max(0, cut - 1):], "skin", closed=(cut == 0, False))
        # Hand: Handrücken, gekrümmte Finger als Fäustling, Daumen
        hand = [((0, 0, 0.004), 0.0135, 0.016), ((0, -0.002, -0.022), 0.0125, 0.024), ((0, -0.004, -0.046), 0.0115, 0.0235),
                ((-0.003 * s, -0.01, -0.07), 0.0095, 0.019), ((-0.007 * s, -0.016, -0.086), 0.006, 0.013)]
        tube(body, [(r + Vector(c) * h, rx * h, ry * h, {fa: 1.0}) for c, rx, ry in hand], "skin", 8)
        thumb = [((-0.003 * s, -0.018, -0.018), 0.007), ((-0.006 * s, -0.031, -0.036), 0.0065), ((-0.007 * s, -0.034, -0.052), 0.005)]
        tube(body, [(r + Vector(c) * h, q * h, q * h, {fa: 1.0}) for c, q in thumb], "skin", 5)

        hp, kn, an = Vector(b[th][0]), Vector(b[th][1]), Vector(b[sn][1])
        at2 = lambda q: hp.lerp(kn, q) if q <= 1 else kn.lerp(an, q - 1)  # noqa: E731
        lw = lambda q: {"hips": 0.5 - q * 2, th: 0.5 + q * 2} if q < 0.2 else mix(th, sn, (q - 0.86) / 0.28)  # noqa: E731
        skin_leg = [(0.0, 0.044, 0.054, 0), (0.25, 0.051, 0.058, 0), (0.6, 0.043, 0.047, 0), (0.9, 0.034, 0.038, -0.004), (1.08, 0.032, 0.036, -0.002),
                    (1.35, 0.033, 0.039, 0.008), (1.7, 0.024, 0.028, 0.004), (2.0, 0.02, 0.024, 0)]
        off = lambda q, y: at2(q) + Vector((0, y * h, 0))  # noqa: E731
        if legs in ("long", "shorts"):
            pants = [(q, rx + 0.004 + 0.007 * max(0, q - 0.8), ry + 0.004 + 0.006 * max(0, q - 0.8), y * 0.6) for q, rx, ry, y in skin_leg]
            pants = pants[:4] + [(0.97, 0.042, 0.047, -0.002)] if legs == "shorts" else pants + [(2.12, 0.031, 0.037, 0.002)]
            tube(body, [(off(q, y), rx * h * t * (w if q < 0.3 else 1), ry * h * t, lw(max(q, 0))) for q, rx, ry, y in pants], "pants", 10, (False, True))
        if legs != "long":
            tube(body, [(off(q, y), rx * h * t, ry * h * t, lw(q)) for q, rx, ry, y in skin_leg[3 if legs == "shorts" else 1:]], "skin", 9, (False, False))
        # Schuh: Ferse bis Spitze entlang y, Sohle als eigener heller Streifen
        for mat, grow, z0, z1 in (("sole", 0.003, 0.0, 0.012), ("shoes", 0.0, 0.011, None)):
            rows = []
            for y, half, top in ((0.036, 0.014, 0.04), (0.03, 0.022, 0.056), (0.005, 0.025, 0.06), (-0.03, 0.027, 0.044), (-0.07, 0.03, 0.032), (-0.1, 0.026, 0.026), (-0.114, 0.013, 0.02)):
                x, zt, hw = an[0], (z1 if z1 else top), half + grow
                rows.append([(x + dx * hw * h, an[1] + (y + (grow if y > 0 else -grow)) * h, zz * h) for dx, zz in
                             ((-1, z0), (1, z0), (1.02, z0 + (zt - z0) * 0.5), (0.6, zt), (-0.6, zt), (-1.02, z0 + (zt - z0) * 0.5))])
            body.mesh(rows, mat, [{sn: 1.0}] * len(rows))


def head_surface(p, hr, a, v):
    """Punkt der Kopfhaut: a = Winkel (0 = links, −π/2 = vorn), v = 0 Kinn … 1 Scheitel; relativ zur Kopfmitte."""
    k = child(p)
    prof = [(0.0, 0.3, 0.42, -0.30), (0.08, 0.5, 0.62, -0.18), (0.2, 0.66, 0.8, -0.06), (0.35, 0.76, 0.9, 0.0), (0.5, 0.82, 0.97, 0.03),
            (0.65, 0.84, 1.0, 0.05), (0.8, 0.76, 0.92, 0.06), (0.91, 0.55, 0.68, 0.06), (0.98, 0.26, 0.32, 0.05), (1.0, 0.02, 0.02, 0.05)]
    for (v0, *q0), (v1, *q1) in zip(prof, prof[1:]):
        if v <= v1:
            u = (v - v0) / (v1 - v0)
            rx, ry, off = (m + (n - m) * u for m, n in zip(q0, q1))
            break
    rx *= 1 + 0.08 * k
    x, y = math.cos(a) * rx, math.sin(a) * ry + off
    front = max(0.0, -math.sin(a)) ** 6
    side = max(0.0, 1 - abs(abs(math.cos(a)) - 0.42) / 0.3) * (1 if math.sin(a) < 0 else 0)
    y += 0.07 * side * math.exp(-(((v - 0.52) / 0.05) ** 2))  # Augenhöhlen
    y -= 0.05 * front * math.exp(-(((v - 0.6) / 0.05) ** 2))  # Stirnkante
    y -= 0.05 * front * math.exp(-(((v - 0.27) / 0.05) ** 2))  # Mund
    y -= 0.07 * front * math.exp(-(((v - 0.06) / 0.07) ** 2))  # Kinn
    return Vector((x * hr, y * hr, (v * 2.24 - 1.12) * hr))


def head(body, p, b):
    h, k = p["h"], child(p)
    top = b["head"][1][2]
    hr = h * (0.0615 + 0.02 * k)
    c = Vector((0, -0.006 * h, top - 1.14 * hr))
    vs = [0, 0.03, 0.08, 0.14, 0.2, 0.27, 0.34, 0.41, 0.47, 0.52, 0.57, 0.63, 0.72, 0.82, 0.91, 0.97, 1.0]
    n = 20
    at = lambda a, v, g=1.0: c + head_surface(p, hr * g, a, v)  # noqa: E731
    angles = [-math.pi / 2 + 2 * math.pi * i / n for i in range(n)]
    one = {"head": 1.0}
    body.mesh([[at(a, v) for a in angles] for v in vs], "skin", [one] * len(vs))
    front = lambda x, v: at(-math.pi / 2 + x, v)  # noqa: E731
    # Nase
    nose = [(0.56, 0.05, 0.03), (0.47, 0.075, 0.09), (0.385, 0.13, 0.2), (0.35, 0.12, 0.12), (0.335, 0.06, 0.02)]
    body.mesh([[front(0, v) + Vector((x * hr, y * hr, 0)) for x, y in ((-w, 0.06), (-w * 0.5, -d), (w * 0.5, -d), (w, 0.06))] for v, w, d in nose],
              "skin", [one] * len(nose), (False, False), wrap=False)
    for s in (1, -1):
        eye = front(s * 0.44, 0.515) + Vector((0, 0.055 * hr, 0))
        body.ball(0.135 * hr, eye, "white", "head", (1.15, 0.8, 0.72), (8, 5))
        body.ball(0.07 * hr, eye + Vector((-s * 0.004 * hr, -0.066 * hr, 0)), "eyes", "head", (1, 0.7, 1), (7, 4))
        for v0, v1, a0, a1, mat, g in ((0.6, 0.63, 0.2, 0.72, "hair", 1.03), (0.549, 0.566, 0.24, 0.68, "lid", 1.02)):  # Braue, Lidkante
            body.mesh([[at(-math.pi / 2 + s * (a0 + (a1 - a0) * i / 4), v + 0.012 * math.sin(i / 4 * math.pi), g) for i in range(5)][:: s] for v in (v0, v1)],
                      mat, [one] * 2, (False, False), wrap=False)
        ear = at(0 if s > 0 else math.pi, 0.47) + Vector((0, 0.08 * hr, 0))
        body.ball(0.19 * hr, ear, "skin", "head", (0.35, 0.7, 1.15), (7, 5))
    body.mesh([[at(-math.pi / 2 + 0.34 * (i / 4 - 0.5) * 2, v + 0.014 * abs(i / 4 - 0.5) * 2, 1.015) for i in range(5)] for v in (0.235, 0.262, 0.285)],
              "lips", [one] * 3, (False, False), wrap=False)
    hair(body, p, hr, at, angles, c)
    if p.get("beard"):
        rows = [[at(-math.pi / 2 + (i / 8 - 0.5) * 3.0, v + (0.2 * abs(i / 8 - 0.5) * 2 if top_ else 0), g) for i in range(9)] for v, g, top_ in ((0.02, 1.06, 0), (0.1, 1.07, 0), (0.2, 1.04, 1))]
        body.mesh(rows, "hair", [one] * 3, (False, False), wrap=False)


def hair(body, p, hr, at, angles, c):
    style, one, g = p.get("hair", "short"), {"head": 1.0}, 1.085
    n = len(angles)
    if style != "bald":
        def line(i):  # Haaransatz: Stirn hoch, Schläfen, im Nacken tief
            f = math.cos(2 * math.pi * i / n)  # 1 = vorn, −1 = hinten
            low = {"short": 0.24, "long": 0.12, "bun": 0.24, "pony": 0.24}[style]
            return 0.735 if f > 0.75 else 0.735 + (0.52 - 0.735) * (0.75 - f) / 0.6 if f > 0.15 else 0.52 + (low - 0.52) * (0.15 - f) / 0.55 if f > -0.4 else low
        rows = []
        for r in range(8):
            t = r / 7
            row = []
            for i, a in enumerate(angles):
                v = line(i) + (0.995 - line(i)) * t
                lump = 1 + 0.018 * math.sin(i * 2.6 + r * 1.7) + 0.02 * math.sin(i * 5.1)
                row.append(at(a, v, (1.02 if r == 0 else g * lump)) + Vector((0, 0, 0.03 * hr * math.sin(t * math.pi))))
            rows.append(row)
        body.mesh(rows, "hair", [one] * 8, (False, True))
    if style in ("long", "pony", "bun"):
        back = {"long": [(0.35, 0.72, 0.4, 0.62), (-0.3, 0.8, 0.36, 0.66), (-1.0, 0.76, 0.3, 0.72), (-1.55, 0.55, 0.2, 0.7)],
                "pony": [(0.5, 0.18, 0.18, 1.1), (0.25, 0.26, 0.24, 1.4), (-0.5, 0.24, 0.2, 1.42), (-1.2, 0.08, 0.08, 1.25)],
                "bun": [(0.95, 0.12, 0.12, 0.85), (0.85, 0.34, 0.3, 0.98), (0.6, 0.36, 0.3, 1.08), (0.4, 0.14, 0.14, 1.05)]}[style]
        soft = [{"head": 1.0}, {"head": 1.0}, {"head": 0.6, "spine": 0.4}, {"head": 0.35, "spine": 0.65}] if style == "long" else [one] * 4
        body.mesh([ring((0, c[1] + y * hr, c[2] + z * hr), rx * hr, ry * hr, 9, 2.2) for z, rx, ry, y in back], "hair", soft)
    if p.get("cap"):
        rows = [[at(a, 0.66 + (0.995 - 0.66) * t, 1.12 + 0.03 * math.sin(t * 3.1)) for a in angles] for t in (0, 0.25, 0.5, 0.75, 1)]
        body.mesh(rows, "cap", [one] * 5, (False, True))
        rows = [[at(-math.pi / 2 + (i / 6 - 0.5) * 1.9, 0.67, 1.12) + Vector((0, -d * hr * math.cos((i / 6 - 0.5) * 2.4), -0.16 * d * hr)) for i in range(7)] for d in (0, 0.35, 0.68)]
        body.mesh(rows, "cap", [one] * 3, (False, False), wrap=False)
        body.mesh([r[::-1] for r in rows], "cap", [one] * 3, (False, False), wrap=False)


def build(p, material):
    b = skeleton(p)
    body = Body(material)
    torso(body, p, b)
    limbs(body, p, b)
    head(body, p, b)
    return body, b
