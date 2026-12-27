/**
 * Probestück „Hauptstraße Kandern“: Achse des Abschnitts um den Marktplatz (Weltkoordinaten in m).
 * Nur hier entstehen Ladenfronten, Markisen, Gesimse und Straßenleben; Shader und Texturen gelten überall.
 */
export const MAIN_STREET: readonly (readonly [number, number])[] = [
  [-181, 9],
  [-158, 23],
  [-135, 32],
  [-101, 44],
  [-79, 51],
  [0, 71],
  [25, 80],
];

/** Startpunkt des Probestücks auf dem Gehweg und Blickrichtung (Gierwinkel). */
export const PROBE_START = { x: -88, z: 47, yaw: 1.25 };

/** Abstand eines Punkts zur Straßenachse (m). */
export function distToMainStreet(x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < MAIN_STREET.length; i++) {
    const [ax, az] = MAIN_STREET[i - 1],
      [bx, bz] = MAIN_STREET[i];
    const dx = bx - ax,
      dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

/** Gewicht des Ortskerns 0 … 1 (Pflaster statt Rasen), weich auslaufend. */
export function coreWeight(x: number, z: number): number {
  const d = distToMainStreet(x, z);
  return Math.min(1, Math.max(0, (62 - d) / 18));
}

/** Punkt und Richtung nach `s` Metern auf der Achse, seitlich um `off` versetzt (+ = rechts). */
export function alongMainStreet(s: number, off: number): { x: number; z: number; yaw: number } {
  let rest = Math.max(0, s);
  for (let i = 1; i < MAIN_STREET.length; i++) {
    const [ax, az] = MAIN_STREET[i - 1],
      [bx, bz] = MAIN_STREET[i];
    const len = Math.hypot(bx - ax, bz - az);
    if (rest <= len || i === MAIN_STREET.length - 1) {
      const ux = (bx - ax) / len,
        uz = (bz - az) / len,
        t = Math.min(rest, len);
      return { x: ax + ux * t + uz * off, z: az + uz * t - ux * off, yaw: Math.atan2(ux, uz) };
    }
    rest -= len;
  }
  return { x: MAIN_STREET[0][0], z: MAIN_STREET[0][1], yaw: 0 };
}

export const MAIN_STREET_LENGTH = MAIN_STREET.slice(1).reduce(
  (sum, p, i) => sum + Math.hypot(p[0] - MAIN_STREET[i][0], p[1] - MAIN_STREET[i][1]),
  0,
);
