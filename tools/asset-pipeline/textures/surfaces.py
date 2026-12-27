"""
Eigene kachelbare Oberflächentexturen (keine Fremdbilder), rein rechnerisch erzeugt und deterministisch:

    python3 tools/asset-pipeline/textures/surfaces.py apps/game/public/textures     # braucht numpy, pillow

Kodierung der Oberflächen: R = Helligkeit (0,5 = unverändert), G/B = Normale x/y (0,5 = eben).
Der Farbton kommt aus Vertex-Farben bzw. dem Shader. `leaves.webp` ist RGBA (Alpha-Test).
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
N = 512
rng = np.random.default_rng(7)


def noise(freq, octaves=4, gain=0.5, seed=0, aspect=1):
    """Kachelbares Gradienten-freies Wertrauschen, 0 … 1."""
    r = np.random.default_rng(seed)
    out = np.zeros((N, N))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        fy, fx = freq * 2**o, max(1, int(freq * 2**o * aspect))
        g = r.random((fy, fx))
        y, x = np.arange(N) * fy / N, np.arange(N) * fx / N
        yi, xi = y.astype(int), x.astype(int)
        ty, tx = y - yi, x - xi
        ty, tx = (ty * ty * (3 - 2 * ty))[:, None], (tx * tx * (3 - 2 * tx))[None]
        a, b = g[yi][:, xi], g[yi][:, (xi + 1) % fx]
        c, d = g[(yi + 1) % fy][:, xi], g[(yi + 1) % fy][:, (xi + 1) % fx]
        out += amp * ((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty)
        tot += amp
        amp *= gain
    return out / tot


def voronoi(cells, jitter=0.8, seed=0):
    """Abstände zum nächsten und zweitnächsten Punkt sowie Zellnummer (kachelbar)."""
    r = np.random.default_rng(seed)
    gy, gx = np.mgrid[0:cells, 0:cells]
    px = (gx + 0.5 + (r.random((cells, cells)) - 0.5) * jitter)
    py = (gy + 0.5 + (r.random((cells, cells)) - 0.5) * jitter)
    v, u = np.mgrid[0:N, 0:N] * cells / N
    f1, f2, idx = np.full((N, N), 9.0), np.full((N, N), 9.0), np.zeros((N, N), int)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cy, cx = np.floor(v).astype(int) + dy, np.floor(u).astype(int) + dx
            wy, wx = cy % cells, cx % cells
            d = np.hypot(px[wy, wx] + (cx - wx) - u, py[wy, wx] + (cy - wy) - v)
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            idx = np.where(near, wy * cells + wx, idx)
            f1 = np.where(near, d, f1)
    return f1, f2, idx


def save(name, lum, height, strength):
    nx = (np.roll(height, 1, 1) - np.roll(height, -1, 1)) * strength
    ny = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength  # Bildzeilen laufen nach unten
    l = np.sqrt(nx * nx + ny * ny + 1)
    rgb = np.stack([lum, nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5], -1)
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(f"{OUT}/{name}.webp", quality=88, method=6)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# Putz (2 m): Rauputz, Flecken, feine Haarrisse
fine, blot = noise(64, 3, 0.6, 1), noise(3, 4, 0.55, 2)
f1, f2, _ = voronoi(5, 1, 3)
warp = noise(24, 3, 0.5, 4)
crack = (1 - smooth(0.0, 0.018, f2 - f1 + (warp - 0.5) * 0.05)) * smooth(0.5, 0.62, noise(4, 2, 0.5, 5))
save("plaster", 0.5 + (fine - 0.5) * 0.16 + (blot - 0.5) * 0.2 - crack * 0.12, fine - crack * 0.5, 1.6)

# Asphalt (3 m): Splittkorn, Flicken, Risse mit Bitumen
grain = rng.random((N, N))
grain = np.asarray(Image.fromarray((grain * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))) / 255
f1, f2, _ = voronoi(4, 1, 11)
crack = (1 - smooth(0.0, 0.022, f2 - f1 + (noise(16, 4, 0.6, 12) - 0.5) * 0.12)) * smooth(0.6, 0.72, noise(3, 2, 0.5, 13))
stain = noise(4, 4, 0.55, 14)
save("asphalt", 0.5 + (grain - 0.5) * 0.55 + (stain - 0.5) * 0.24 - crack * 0.2, grain - crack * 1.5, 0.8)

# Pflaster (2 m): 16 Reihen Granitstein im Halbverband, abgerundet
rows, cols = 16, 14
v, u = np.mgrid[0:N, 0:N] / N
wob = (noise(8, 2, 0.5, 21) - 0.5) * 0.35
ry = v * rows + wob
row = np.floor(ry).astype(int) % rows
cx = u * cols + (row % 2) * 0.5 + (noise(8, 2, 0.5, 22) - 0.5) * 0.35
col = np.floor(cx).astype(int) % cols
ey, ex = np.abs(ry % 1 - 0.5) * 2, np.abs(cx % 1 - 0.5) * 2
dist = 1 - (ex**5 + ey**5) ** (1 / 5)
stone = smooth(0.04, 0.3, dist)
tone = np.random.default_rng(23).random((rows, cols))[row, col]
g2 = noise(48, 3, 0.6, 24)
save("cobble", 0.2 + stone * (0.24 + tone * 0.2 + (g2 - 0.5) * 0.18), stone * 1.2 + g2 * 0.25, 3.0)

# Biberschwanz-Ziegel (2 m): 12 Reihen, halb versetzt, runder Schnitt, Moos
rows, cols = 12, 12
ry = (1 - v) * rows  # unten = Traufe
row = np.floor(ry).astype(int) % rows
cx = u * cols + (row % 2) * 0.5
col = np.floor(cx).astype(int) % cols
fy, fx = ry % 1, np.abs(cx % 1 - 0.5) * 2
edge = 0.34 * (1 - np.sqrt(np.clip(1 - fx**2.4, 0, 1)))  # Unterkante des Ziegels
on = smooth(0, 0.07, fy - edge)
gap = smooth(0.0, 0.08, 1 - fx)
tone = np.random.default_rng(31).random((rows, cols))[row, col]
moss = smooth(0.56, 0.76, noise(5, 4, 0.6, 32))
lum = 0.2 + on * (0.22 + tone * 0.2 + 0.06 * (1 - fy)) * (0.75 + 0.25 * gap) + (g2 - 0.5) * 0.1
save("rooftile", lum - moss * 0.1, on * (1 - 0.6 * fy) + gap * 0.1, 5.0)

# Gras (2 m): viele Halme als Striche, dunkler Grund
S = 2
img = Image.new("L", (N * S, N * S), 62)
d = ImageDraw.Draw(img)
r = np.random.default_rng(41)
for k in range(26000):
    x, y = r.random(2) * N * S
    a, ln = r.normal(-np.pi / 2, 0.9), r.uniform(8, 26)
    c = int(np.clip(60 + 110 * k / 26000 + r.normal(0, 24), 20, 235))
    for ox in (-N * S, 0, N * S):
        for oy in (-N * S, 0, N * S):
            if -30 < x + ox < N * S + 30 and -30 < y + oy < N * S + 30:
                d.line((x + ox, y + oy, x + ox + np.cos(a) * ln, y + oy + np.sin(a) * ln), fill=c, width=2)
g = np.asarray(img.resize((N, N), Image.LANCZOS)) / 255
save("grass", g * 0.9 + (noise(4, 3, 0.5, 42) - 0.5) * 0.16, g, 1.5)

# Holz/Balken (1 m): Maserung längs u
w = noise(48, 3, 0.55, 51, aspect=1 / 16)
save("wood", 0.5 + (w - 0.5) * 0.7, w, 3.0)

# Laubbüschel links, Tannenzweig rechts (je 512 px, RGBA)
W = 1024
im = Image.new("RGBA", (W * 2, W), (70, 96, 40, 0))
d = ImageDraw.Draw(im)
r = np.random.default_rng(61)


def leaf(x, y, a, ln, wd, c):
    ca, sa = np.cos(a), np.sin(a)
    pts = [(t * ln, wd * np.sin(np.pi * t**0.8)) for t in np.linspace(0, 1, 7)]
    poly = pts + [(p, -q) for p, q in reversed(pts)]
    d.polygon([(x + p * ca - q * sa, y + p * sa + q * ca) for p, q in poly], fill=c)
    d.line((x, y, x + ln * ca * 0.9, y + ln * sa * 0.9), fill=tuple(int(v * 0.8) for v in c[:3]) + (255,), width=2)


n = 620
for k in range(n):
    rad = W * 0.41 * np.sqrt(r.random()) * (0.8 + 0.2 * np.sin(k * 1.7))
    th = r.random() * 2 * np.pi
    b = 0.5 + 0.5 * k / n + r.normal(0, 0.1)
    c = (int(np.clip(112 * b, 0, 255)), int(np.clip(146 * b, 0, 255)), int(np.clip(58 * b, 0, 255)), 255)
    leaf(W / 2 + rad * np.cos(th), W / 2 + rad * np.sin(th), th + r.normal(0, 0.9), r.uniform(56, 92), r.uniform(13, 21), c)
# Zweig: Mittelast mit Nadelbüscheln nach außen
for k in range(34):
    t = k / 34
    y0 = W * (0.05 + 0.88 * t)
    ln0 = W * 0.46 * (0.25 + 0.75 * t) if t < 0.85 else W * 0.46 * (1 - (t - 0.85) * 2)
    for s in (-1, 1):
        ax, ay = W * 1.5 + s * ln0, y0 + ln0 * 0.35
        d.line((W * 1.5, y0, ax, ay), fill=(74, 58, 36, 255), width=5)
        for q in np.linspace(0.05, 1, 22):
            x, y = W * 1.5 + (ax - W * 1.5) * q, y0 + (ay - y0) * q
            for e in (-1, 1):
                b = r.uniform(0.6, 1.05)
                d.line((x, y, x + s * 14 + r.normal(0, 4), y + e * 24 + 6), fill=(int(62 * b), int(98 * b), int(62 * b), 255), width=5)
im.resize((N * 2, N), Image.LANCZOS).save(f"{OUT}/leaves.webp", quality=86, method=6, exact=True)
print("[textures] fertig")
