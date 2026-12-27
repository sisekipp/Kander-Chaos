import { BuildingType, type Building } from '@kandern/world-format';
import type { GeoBuilder } from '../GeoBuilder.ts';
import { Facade, idRandom, type RGB } from '../palette.ts';
import { distToMainStreet } from '../../probe/area.ts';
import { addBox, shade, type V3 } from './walls.ts';

/** Straßenfronten im Ortskern: Ladenzeile im Erdgeschoss, Gesims, Markise, Ausleger, Fallrohre. */
export interface StreetFront {
  /** Ladenfront je Wand (0 = keine, 1 … 4 = Farbe). */
  shops: number[];
  core: boolean;
}

export interface Origin {
  x: number;
  z: number;
}

/** Größter Abstand einer Hauswand zur Achse der Hauptstraße, damit sie als Straßenfront gilt (m). */
const FRONT_DIST = 11;
const CORE_DIST = 45;
const SHOP_SHARE = 0.72;
const SHOP_TYPES = new Set([
  BuildingType.Residential,
  BuildingType.HalfTimbered,
  BuildingType.Commercial,
  BuildingType.Public,
]);
export const SHOP_PAINT: RGB[] = [
  [0.16, 0.27, 0.22],
  [0.42, 0.12, 0.1],
  [0.13, 0.19, 0.3],
  [0.5, 0.36, 0.17],
];

export interface Edge {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  len: number;
  /** Außennormale (Umlauf gegen den Uhrzeigersinn). */
  ox: number;
  oz: number;
}

export function edgeOf(o: ArrayLike<number>, i: number): Edge {
  const j = (i + 1) % (o.length / 2);
  const x0 = o[i * 2],
    z0 = o[i * 2 + 1],
    x1 = o[j * 2],
    z1 = o[j * 2 + 1];
  const len = Math.hypot(x1 - x0, z1 - z0) || 1e-6;
  return { x0, z0, x1, z1, len, ox: (z1 - z0) / len, oz: -(x1 - x0) / len };
}

/** Welche Wände eines Gebäudes liegen an der Hauptstraße und bekommen einen Laden? */
export function streetFront(b: Building, origin: Origin): StreetFront {
  const n = b.outline.length / 2;
  const shops = Array.from({ length: n }, () => 0);
  const cx = origin.x + b.outline[0],
    cz = origin.z + b.outline[1];
  const core = distToMainStreet(cx, cz) < CORE_DIST;
  if (!core || !SHOP_TYPES.has(b.type) || b.wallHeight < 3.6 || idRandom(b.id, 21) > SHOP_SHARE) return { shops, core };
  const paint = 1 + Math.floor(idRandom(b.id, 22) * SHOP_PAINT.length);
  for (let i = 0; i < n; i++) {
    const e = edgeOf(b.outline, i);
    if (e.len < 3.4) continue;
    const mx = origin.x + (e.x0 + e.x1) / 2,
      mz = origin.z + (e.z0 + e.z1) / 2;
    const d = distToMainStreet(mx, mz);
    // Der Straße zugewandt: ein Schritt nach außen verkürzt den Abstand deutlich
    if (d < FRONT_DIST && distToMainStreet(mx + e.ox, mz + e.oz) < d - 0.6) shops[i] = paint;
  }
  return { shops, core };
}

const PLAIN: [number, number] = [Facade.Plain, 1];
const ZINC: RGB = [0.42, 0.44, 0.45];

/** Kasten entlang einer Wand: von a bis b (m ab Wandanfang), `out` vor der Wand. */
function strip(g: GeoBuilder, e: Edge, a: number, b: number, d0: number, d1: number, y0: number, y1: number, c: RGB) {
  const tx = (e.x1 - e.x0) / e.len,
    tz = (e.z1 - e.z0) / e.len;
  const m = (a + b) / 2,
    d = (d0 + d1) / 2;
  addBox(
    g,
    e.x0 + tx * m + e.ox * d,
    e.z0 + tz * m + e.oz * d,
    tx,
    tz,
    (b - a) / 2,
    Math.abs(d1 - d0) / 2,
    y0,
    y1,
    c,
    PLAIN,
  );
}

/** Schräge Markise aus Stoff mit Streifen und Volant über der Ladenfront. */
function awning(g: GeoBuilder, e: Edge, a: number, b: number, y: number, c: RGB): void {
  const tx = (e.x1 - e.x0) / e.len,
    tz = (e.z1 - e.z0) / e.len;
  const at = (s: number, d: number, h: number): V3 => [e.x0 + tx * s + e.ox * d, h, e.z0 + tz * s + e.oz * d];
  const count = Math.max(4, Math.round((b - a) / 0.38));
  const cream: RGB = [0.86, 0.82, 0.72];
  for (let k = 0; k < count; k++) {
    const s0 = a + ((b - a) * k) / count,
      s1 = a + ((b - a) * (k + 1)) / count;
    const col = k % 2 ? cream : c;
    const under = shade(col, 0.6);
    const p: [V3, V3, V3, V3] = [at(s0, 0.04, y), at(s1, 0.04, y), at(s1, 1.25, y - 0.5), at(s0, 1.25, y - 0.5)];
    g.quad(...p, [e.ox * 0.4, 1, e.oz * 0.4], [col, col, col, col], undefined, PLAIN);
    g.quad(...p, [-e.ox * 0.4, -1, -e.oz * 0.4], [under, under, under, under], undefined, PLAIN);
    const q: [V3, V3, V3, V3] = [p[3], p[2], at(s1, 1.25, y - 0.72), at(s0, 1.25, y - 0.72)];
    g.quad(...q, [e.ox, 0, e.oz], [col, col, col, col], undefined, PLAIN);
  }
}

/** Plastische Teile an allen Wänden: Gesims, Fallrohr; an Läden Schild, Stufe, Markise oder Ausleger. */
export function addStreetFront(g: GeoBuilder, b: Building, f: StreetFront, gMin: number, top: number, wall: RGB): void {
  const n = b.outline.length / 2;
  const sand: RGB = [0.47, 0.35, 0.29];
  const trim = idRandom(b.id, 23) < 0.5 ? sand : shade(wall, 0.86);
  for (let i = 0; i < n; i++) {
    const e = edgeOf(b.outline, i);
    if (e.len < 2.2) continue;
    strip(g, e, 0, e.len, 0, 0.12, top - 0.22, top - 0.04, trim); // Traufgesims
    if (e.len > 5) strip(g, e, 0.18, 0.28, 0.02, 0.12, gMin - 0.2, top - 0.1, ZINC);
    const shop = f.shops[i];
    if (!shop) continue;
    const paint = SHOP_PAINT[shop - 1];
    strip(g, e, 0.1, e.len - 0.1, 0, 0.16, gMin + 2.96, gMin + 3.08, shade(trim, 0.95));
    const r = idRandom(b.id, 24 + i);
    if (r < 0.5) {
      const w = Math.min(e.len - 0.8, 6.5);
      const a = (e.len - w) / 2;
      awning(g, e, a, a + w, gMin + 2.94, paint);
    } else if (r < 0.85) {
      // Ausleger: schmaler Arm mit Tafel quer zur Wand
      const s = e.len * (r < 0.68 ? 0.2 : 0.8);
      strip(g, e, s - 0.02, s + 0.02, 0, 1, gMin + 3.95, gMin + 3.99, [0.1, 0.1, 0.1]);
      strip(g, e, s - 0.035, s + 0.035, 0.2, 0.95, gMin + 3.3, gMin + 3.9, paint);
    }
  }
}
