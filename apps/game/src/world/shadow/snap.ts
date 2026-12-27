type V3 = [number, number, number];

/**
 * Rastet einen Punkt quer zur Lichtrichtung auf ganze Schatten-Texel ein: Bewegt sich die Figur, springt die
 * Karte in Texelschritten, Schattenkanten bleiben ruhig.
 */
export function snapToTexel(p: V3, dir: { x: number; y: number; z: number }, texel: number): V3 {
  const d: V3 = [dir.x, dir.y, dir.z];
  const l = Math.hypot(...d);
  const f: V3 = [d[0] / l, d[1] / l, d[2] / l];
  // Rechts/oben wie LookAt mit Hochachse y
  const rl = Math.hypot(f[2], f[0]) || 1;
  const r: V3 = [f[2] / rl, 0, -f[0] / rl];
  const u: V3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const dot = (a: V3) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2];
  const a = Math.round(dot(r) / texel) * texel,
    b = Math.round(dot(u) / texel) * texel,
    c = dot(f);
  return [0, 1, 2].map((i) => r[i] * a + u[i] * b + f[i] * c) as V3;
}
