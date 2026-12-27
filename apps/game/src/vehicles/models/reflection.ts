import { SUN_DIR, skyGradient, type RGB } from '../../world/sky/skyColors.ts';

/**
 * Gespiegelte Umgebung eines Autos in Richtung `d` (reine Rechnung): oben Himmel mit Sonne, am Horizont eine
 * weiche Häuserzeile, unten Asphalt. Ein festes Bild für alle Autos statt teurer Echtzeitspiegelung.
 */
export function reflectedColor(d: readonly [number, number, number]): RGB {
  const l = Math.hypot(...d);
  const [x, y, z] = d.map((v) => v / l);
  if (y < -0.02) {
    const f = Math.min(1, -y * 3);
    return [0.2 - 0.06 * f, 0.19 - 0.06 * f, 0.18 - 0.05 * f];
  }
  const a = Math.atan2(z, x);
  // Weiche Silhouette: harte Hauskanten ergäben auf gewölbtem Blech eckige Flecken
  const height = 0.2 + 0.05 * Math.sin(a * 5) + 0.04 * Math.sin(a * 11 + 1.3);
  const house = Math.min(1, Math.max(0, (height + 0.12 - y) / 0.24));
  const tone = 0.42 + 0.08 * Math.sin(a * 7 + 0.6);
  const sun = Math.max(0, -(x * SUN_DIR[0] + y * SUN_DIR[1] + z * SUN_DIR[2]));
  const glow = sun ** 60 * 0.5 + Math.min(1, Math.max(0, (sun - 0.985) / 0.01));
  const c = skyGradient(y);
  const mix = (sky: number, wall: number) => Math.min(1, sky * (1 - house) + wall * house);
  return [mix(c[0] + glow, tone), mix(c[1] + glow * 0.92, tone * 0.93), mix(c[2] + glow * 0.75, tone * 0.82)];
}
