/** Verformung von Blech (reine Rechnung auf Vertex-Positionen, ohne Babylon). */
export interface Dent {
  /** Trefferpunkt und Stoßrichtung (Einheitsvektor) im Raum des Meshes. */
  at: readonly [number, number, number];
  dir: readonly [number, number, number];
  /** Tiefe in der Mitte und Radius der Beule (m). */
  depth: number;
  radius: number;
}

/** Tiefer als so weit wird nirgends eingedrückt (m), egal wie viele Treffer. */
export const MAX_DENT = 0.32;

/** Beulentiefe nach Aufprall: unter 14 km/h nur Kratzer, ab etwa 80 km/h Maximum. */
export function dentDepth(kmh: number): number {
  return Math.min(MAX_DENT, Math.max(0, (kmh - 14) / 66) * MAX_DENT);
}

/** Festes „Zufalls“-Muster je Ort: gestauchtes Blech statt glatter Kuhle, gleiche Punkte bleiben beisammen. */
const crumple = (x: number, y: number, z: number): number =>
  0.72 + 0.28 * Math.sin(x * 17.3 + z * 9.1) * Math.sin(y * 21.7 + z * 13.9 + x * 4.3);

/** Drückt `pos` ein (in place), begrenzt gegenüber `rest`; liefert je Vertex, ob er bewegt wurde (null = keiner). */
export function applyDent(pos: Float32Array, rest: Float32Array, d: Dent): Uint8Array | null {
  const moved = new Uint8Array(pos.length / 3);
  let any = false;
  for (let v = 0; v < moved.length; v++) {
    const i = v * 3;
    const dist = Math.hypot(rest[i] - d.at[0], rest[i + 1] - d.at[1], rest[i + 2] - d.at[2]);
    if (dist >= d.radius) continue;
    const fall = 1 - (dist / d.radius) ** 2;
    const push = d.depth * fall * crumple(rest[i], rest[i + 1], rest[i + 2]);
    let dx = pos[i] + d.dir[0] * push - rest[i],
      dy = pos[i + 1] + d.dir[1] * push - rest[i + 1],
      dz = pos[i + 2] + d.dir[2] * push - rest[i + 2];
    const total = Math.hypot(dx, dy, dz);
    if (total > MAX_DENT) {
      const k = MAX_DENT / total;
      dx *= k;
      dy *= k;
      dz *= k;
    }
    pos[i] = rest[i] + dx;
    pos[i + 1] = rest[i + 1] + dy;
    pos[i + 2] = rest[i + 2] + dz;
    moved[v] = 1;
    any = true;
  }
  return any ? moved : null;
}
