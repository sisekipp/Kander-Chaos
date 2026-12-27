/** Zellen je Meter: fein genug für Bordsteinkanten. */
const CELLS = 2;
/** Was höher über dem Gelände liegt, ist kein Belag (Geländer, Brückenüberbau). */
const MAX_LIFT = 0.9;

export interface SurfaceMap {
  /** Zellen je Kachelseite. */
  n: number;
  /** Belaghöhe über Gelände in cm, 0 = Gelände. */
  cm: Uint8Array;
}

interface Triangles {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

/**
 * Höhe des Straßenbelags über dem Gelände als Raster (Worker), direkt aus der sichtbaren Straßengeometrie:
 * Fahrbahn, Gehweg, Bordstein, Kreuzung. Die Kollision kennt nur das Gelände; Räder und Füße stellen sich um
 * diesen Betrag höher. Brücken (`decks`) haben eine eigene Kollision und bleiben 0.
 */
export function rasterSurface(
  roads: Triangles,
  decks: Triangles | null,
  size: number,
  ground: (x: number, z: number) => number,
): SurfaceMap {
  const n = Math.round(size * CELLS);
  const cm = new Uint8Array(n * n);
  eachCell(roads, n, (k, x, z, y) => {
    const lift = y - ground(x, z);
    if (lift > 0 && lift <= MAX_LIFT) cm[k] = Math.max(cm[k], Math.round(lift * 100));
  });
  if (decks) eachCell(decks, n, (k) => (cm[k] = 0));
  return { n, cm };
}

/** Belaghöhe (m) an der Kachelposition (x, z). */
export function surfaceLift(s: SurfaceMap, x: number, z: number): number {
  const i = Math.min(s.n - 1, Math.max(0, Math.floor(x * CELLS))),
    j = Math.min(s.n - 1, Math.max(0, Math.floor(z * CELLS)));
  return s.cm[j * s.n + i] / 100;
}

/** Ruft `fn` für jede Zelle auf, deren Mitte in einem waagerechten Dreieck liegt (mit dessen Höhe dort). */
function eachCell(t: Triangles, n: number, fn: (k: number, x: number, z: number, y: number) => void): void {
  const p = t.positions,
    idx = t.indices;
  for (let q = 0; q < idx.length; q += 3) {
    const a = idx[q] * 3,
      b = idx[q + 1] * 3,
      c = idx[q + 2] * 3;
    const ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2];
    const ny = uz * vx - ux * vz;
    if (Math.abs(ny) < 0.7 * Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx)) continue; // steil: Bordstein, Geländer
    const i0 = Math.max(0, Math.floor(Math.min(p[a], p[b], p[c]) * CELLS)),
      i1 = Math.min(n - 1, Math.floor(Math.max(p[a], p[b], p[c]) * CELLS)),
      j0 = Math.max(0, Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) * CELLS)),
      j1 = Math.min(n - 1, Math.floor(Math.max(p[a + 2], p[b + 2], p[c + 2]) * CELLS));
    const det = ux * vz - uz * vx;
    if (det === 0) continue;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) / CELLS,
          z = (j + 0.5) / CELLS;
        const s = ((x - p[a]) * vz - (z - p[a + 2]) * vx) / det,
          r = (ux * (z - p[a + 2]) - uz * (x - p[a])) / det;
        if (s < 0 || r < 0 || s + r > 1) continue;
        fn(j * n + i, x, z, p[a + 1] + uy * s + vy * r);
      }
  }
}
