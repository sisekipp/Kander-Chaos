"""
Runde Autokarosserien (Blender-Kommandozeile): Querschnitte entlang der Wagenlänge (y) werden zu einer Haut
verbunden. `Shell` kennt Unter- und Oberkante aus dem Seitenprofil; daraus entstehen Karosserie, Türblätter und
die Verglasung mit Säulen. Vorderseite −y, links = +x.
"""
import bmesh
import bpy
from mathutils import Vector

from kit import COLORS, add, box, groups, material


def interp(pts, y):
    """Stückweise lineare Kurve [(y, z), …] mit weichen Übergängen an den Enden."""
    if y <= pts[0][0]:
        return pts[0][1]
    for (a, za), (b, zb) in zip(pts, pts[1:]):
        if y <= b:
            return za + (zb - za) * ((y - a) / (b - a) if b > a else 1)
    return pts[-1][1]


def skin(rows, mats, group, closed_ends=False):
    """Haut aus Punktreihen (gleiche Länge, bei `closed_ends` ringförmig mit wiederholtem Anfang); `mats(i, j)` liefert den Materialnamen je Feld (None = Loch)."""
    mesh = bpy.data.meshes.new("skin")
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    names = []
    for i in range(len(rows) - 1):
        for j in range(len(rows[0]) - 1):
            m = mats(i, j)
            if m is None:
                continue
            if m not in names:
                names.append(m)
            f = bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
            f.material_index = names.index(m)
            f.smooth = True
    if closed_ends:
        for row in (vs[0], vs[-1]):
            bm.faces.new(row[:-1]).smooth = False
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    if closed_ends:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:  # offene Bleche: Außenseite weg von der Wagenmitte (das Spiel zeichnet nur Vorderseiten)
        bm.normal_update()
        if sum(f.calc_area() * f.normal.dot(f.calc_center_median() - Vector((0, 0, 0.6))) for f in bm.faces) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new("skin", mesh)
    bpy.context.collection.objects.link(o)
    for n in names:
        o.data.materials.append(material(n))
    groups.setdefault(group, []).append(o)
    return o


class Shell:
    """Unterer Wagenkörper aus Seitenprofil `lower` und halber Breite."""

    def __init__(self, c):
        self.hw, low = c["hw"], c["lower"]
        self.y0, self.y1 = min(p[0] for p in low), max(p[0] for p in low)
        k0 = min(range(len(low)), key=lambda i: low[i][0])
        k1 = max(range(len(low)), key=lambda i: low[i][0])
        self.top = low[k0 : k1 + 1]
        self.bottom = sorted([low[k1], *low[k1 + 1 :], *low[:k0], low[k0]])
        self.wb, self.r = c["wb"], c["r"]

    def width(self, y):
        """Grundriss: Bug und Heck eingezogen, Radhäuser leicht ausgestellt."""
        t = (y - (self.y0 + self.y1) / 2) / ((self.y1 - self.y0) / 2)
        w = self.hw * (1 - 0.13 * abs(t) ** 7 - 0.02 * abs(t) ** 2)
        for a in (-self.wb, self.wb):
            d = abs(y - a) / (self.r * 1.5)
            if d < 1:
                w += 0.022 * (1 - d * d) ** 2
        return w

    def half(self, y, off=0.0):
        """Halber Querschnitt von unten nach oben (x, z): Schweller, Flanke mit Sicke, Schulter, Haube."""
        b, t, w = interp(self.bottom, y), interp(self.top, y), self.width(y)
        h = t - b
        pts = [(0.86, 0.0), (0.965, 0.10), (0.985, 0.38), (1.0, 0.66), (0.992, 0.8), (0.955, 0.93), (0.86, 0.985), (0.5, 1.012), (0.0, 1.02)]
        return [(w * x + (off if x > 0.9 else 0), b + h * z) for x, z in pts]

    def ring(self, y):
        h = self.half(y)
        return [(x, y, z) for x, z in h] + [(-x, y, z) for x, z in reversed(h[:-1])]

    def stations(self):
        ys = {self.y0, self.y0 + 0.03, self.y0 + 0.09, self.y0 + 0.2, self.y1 - 0.2, self.y1 - 0.09, self.y1 - 0.03, self.y1}
        n = max(8, round((self.y1 - self.y0) / 0.36))
        ys |= {self.y0 + 0.2 + (self.y1 - self.y0 - 0.4) * i / n for i in range(n + 1)}
        return sorted(ys)

    def build(self):
        rows = [self.ring(y) for y in self.stations()]
        rows = [r + [r[0]] for r in rows]  # Unterboden schließen
        return skin(rows, lambda i, j: "paint", "body", closed_ends=True)

    def door(self, side, y, length, group):
        """Türblatt folgt der Flanke; dunkler Rand darunter ergibt die Fuge."""
        for off, grow, mat in ((0.004, 0.0, "plastic"), (0.009, -0.012, "paint")):
            a, b = y - length / 2 - grow, y + length / 2 + grow
            rows = []
            for k in range(4):
                yy = a + (b - a) * k / 3
                h = self.half(yy, off)[1:6]
                rows.append([(side * x, yy, z + (0.012 if j == 0 and grow else -0.01 if j == 4 and grow else 0)) for j, (x, z) in enumerate(h)])
            if side > 0:
                rows.reverse()
            skin(rows, lambda i, j, m=mat: m, group if mat == "paint" else "body")  # Fuge bleibt an der Karosserie
        x, z = self.half(y + length / 2 - 0.16, 0.02)[4]
        box(0.03, 0.15, 0.03, (side * x, y + length / 2 - 0.16, z), "paint", group, bevel=0.008)


def greenhouse(c, shell):
    """Fenster, Säulen und Dach als eine Haut; darunter Sitze, Lenkrad und Armaturenbrett."""
    (fy, fz), (ty, tz), (by, bz), (ry, rz) = c["cabin"]
    cb, ct = c["cab_hw"]
    roof_mat = "paint" if c.get("roof", True) else "glass"
    prof = [(fy, fz), (ty, tz), ((ty + by) / 2, max(tz, bz) + 0.02), (by, bz), (ry, rz)]
    belt = lambda y: fz + (rz - fz) * (y - fy) / (ry - fy) - 0.02  # noqa: E731
    pillars = c.get("b", [])
    ys = {fy, fy + 0.07, (fy + ty) / 2, ty - 0.05, ty + 0.06, (ty + by) / 2, by - 0.06, by + 0.04, (by + ry) / 2, ry - 0.05, ry}
    for p in pillars:
        ys |= {p - 0.035, p + 0.035}
    ys = sorted(ys)

    def ring(y):
        z, lo = interp(prof, y), belt(y)
        t = max(0.0, min(1.0, (z - lo) / (tz - lo)))
        w = cb + (ct - cb) * t  # Breite an der Dachkante folgt der Neigung der Seitenscheiben
        half = [(cb, lo), (cb + (w - cb) * 0.12, lo + (z - lo) * 0.1), (cb + (w - cb) * 0.86, lo + (z - lo) * 0.86),
                (w - 0.03, lo + (z - lo) * 0.975), (w * 0.8, z + 0.008 * t), (0, z + 0.03 * t)]
        return [(x, y, zz) for x, zz in half] + [(-x, y, zz) for x, zz in reversed(half[:-1])]

    def mats(i, j):
        y = (ys[i] + ys[i + 1]) / 2
        j = min(j, 9 - j)  # 0 Brüstung, 1 Seitenscheibe, 2 Dachrahmen, 3 Dachkante, 4 Dachmitte
        slope = y < ty or y > by
        if j == 0:
            return "plastic"
        if j == 1:
            pillar = any(abs(y - p) < 0.036 for p in pillars) or y > by + 0.04 or y < fy + 0.07 or ty - 0.06 < y < ty + 0.02
            return "paint" if pillar and roof_mat == "paint" else "glass"
        if slope and j >= 3:
            return "glass" if fy + 0.03 < y < ry - 0.05 else "plastic"
        return roof_mat

    skin([ring(y) for y in reversed(ys)], mats, "body")
    # Innenraum knapp über der Gürtellinie: Boden, Armaturenbrett, Lenkrad, Sitze
    z = (fz + rz) / 2
    front = pillars[0] if pillars else (ty + by) / 2
    box(2 * cb - 0.12, ry - fy - 0.5, 0.02, (0, (fy + ry) / 2 + 0.1, z + 0.03), "plastic")
    box(2 * cb - 0.16, 0.22, 0.1, (0, fy + 0.52, z + 0.03), "metal_dark", bevel=0.03)
    for s in (1, -1):
        box(0.42, 0.13, 0.42, (s * 0.35, front - 0.02, z + 0.12), "seat", rot=(-0.15, 0, 0), bevel=0.05)
        box(0.24, 0.09, 0.15, (s * 0.35, front + 0.05, z + 0.39), "seat", bevel=0.03)
    if by - front > 0.7:
        box(1.1, 0.13, 0.36, (0, by - 0.12, z + 0.12), "seat", rot=(-0.2, 0, 0), bevel=0.05)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.016, major_segments=14, minor_segments=4,
                                     location=(0.35, fy + 0.72, z + 0.12), rotation=(1.15, 0, 0))
    add(bpy.context.object, "plastic", "body")



def bumper(y0, d, width, bz, group):
    """Stoßfänger in Wagenfarbe folgt dem Grundriss um die Ecken, unten dunkler Lufteinlass (d = +1 Bug, −1 Heck)."""
    side = [(width(y0 + d * k) + 0.014, y0 + d * k) for k in (0.46, 0.3, 0.17, 0.08, 0.02)]
    w = side[-1][0]
    path = [*side, (w * 0.82, y0 - d * 0.03), (w * 0.45, y0 - d * 0.052), (0, y0 - d * 0.06)]
    path += [(-x, y) for x, y in reversed(path[:-1])]
    for lo, hi, mat, off, part in ((bz - 0.12, bz + 0.13, "paint", 0.0, path), (bz - 0.09, bz - 0.02, "plastic", 0.006, path[5:-5])):
        h = hi - lo
        rows = [[(x, y + d * 0.035, lo), (x, y - d * off, lo + h * 0.22), (x, y - d * off, lo + h * 0.8), (x * 0.985, y + d * 0.03, hi)] for x, y in part]
        if d > 0:
            rows.reverse()
        skin(rows, lambda i, j, m=mat: m, group)


COLORS.update(paint=(0.9, 0.9, 0.9), glass=(0.06, 0.075, 0.085), rim=(0.5, 0.51, 0.53), lamp=(0.92, 0.93, 0.9),
              taillight=(0.5, 0.03, 0.03), indicator=(0.75, 0.36, 0.06), plastic=(0.07, 0.07, 0.075))
