type V3 = [number, number, number];

export interface CrownSpec {
  c: V3;
  r: number;
  /** Höhenfaktor der Krone. */
  sy: number;
  /** Zahl der Blattkarten. */
  n: number;
  /** Kantenlänge einer Karte (m). */
  size: number;
}

const BARK: V3 = [0.31, 0.25, 0.19];
const SIDES = 6;
const norm = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Baut Baumgeometrie (ohne Babylon-Import, testbar): Stämme, Laubkronen und Nadelzweige. */
export class TreeBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  constructor(private readonly rand: () => number) {}

  private vert(p: V3, n: V3, c: V3, u: number, v: number): number {
    this.positions.push(...p);
    this.normals.push(...n);
    this.colors.push(...c, 1);
    this.uvs.push(u, v);
    return this.positions.length / 3 - 1;
  }

  /** Konischer Stamm oder Ast von a nach b; uv.x = -1 kennzeichnet Rinde. */
  trunk(a: V3, b: V3, r0: number, r1: number): void {
    const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const s = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const t = cross(d, s);
    const base = this.positions.length / 3;
    for (let i = 0; i <= SIDES; i++) {
      const w = (i / SIDES) * Math.PI * 2;
      const n: V3 = [0, 1, 2].map((k) => s[k] * Math.cos(w) + t[k] * Math.sin(w)) as V3;
      this.vert([a[0] + n[0] * r0, a[1] + n[1] * r0, a[2] + n[2] * r0], n, BARK, -1, 0);
      this.vert([b[0] + n[0] * r1, b[1] + n[1] * r1, b[2] + n[2] * r1], n, BARK, -1, 1);
    }
    for (let i = 0; i < SIDES; i++) {
      const k = base + i * 2;
      this.indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  }

  /** Karte mit Achsen u, v um die Mitte; Eckfarben und Normalen vom Kronenmittelpunkt weg. */
  private card(m: V3, u: V3, v: V3, center: V3, tint: V3, uv: [number, number, number, number]): void {
    const at = (a: number, b: number): number => {
      const p: V3 = [m[0] + u[0] * a + v[0] * b, m[1] + u[1] * a + v[1] * b, m[2] + u[2] * a + v[2] * b];
      const n = norm([p[0] - center[0], (p[1] - center[1]) * 0.8 + 0.25, p[2] - center[2]]);
      return this.vert(p, n, tint, a < 0 ? uv[0] : uv[2], b < 0 ? uv[1] : uv[3]);
    };
    const i = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
    this.indices.push(i[0], i[1], i[2], i[0], i[2], i[3]);
  }

  crown(s: CrownSpec, tint: V3): void {
    for (let k = 0; k < s.n; k++) {
      // Gleichmäßig auf der Kugel verteilt (Fibonacci), leicht nach innen gestreut
      const y = 1 - (2 * (k + 0.5)) / s.n;
      const w = k * 2.39996 + this.rand() * 0.5;
      const q = Math.sqrt(1 - y * y);
      const dir: V3 = [q * Math.cos(w), y, q * Math.sin(w)];
      const rr = s.r * (0.62 + 0.38 * this.rand());
      const m: V3 = [s.c[0] + dir[0] * rr, s.c[1] + dir[1] * rr * s.sy, s.c[2] + dir[2] * rr];
      // Kartenebene grob quer zur Außenrichtung, zufällig gekippt
      const face = norm([dir[0] + this.rand() - 0.5, dir[1] + this.rand() - 0.5, dir[2] + this.rand() - 0.5]);
      const u0 = norm(cross(face, Math.abs(face[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const v0 = cross(face, u0);
      const a = this.rand() * Math.PI * 2;
      const h = (s.size / 2) * (0.85 + 0.35 * this.rand());
      const u = [0, 1, 2].map((i) => (u0[i] * Math.cos(a) + v0[i] * Math.sin(a)) * h) as V3;
      const v = [0, 1, 2].map((i) => (-u0[i] * Math.sin(a) + v0[i] * Math.cos(a)) * h) as V3;
      const depth = 0.62 + 0.38 * ((y + 1) / 2) * (rr / s.r); // innen und unten dunkler
      this.card(m, u, v, s.c, tint.map((t) => t * depth) as V3, [0, 0, 0.5, 1]);
    }
  }

  /** Nadelbaum: Etagen aus schräg hängenden Zweigkarten, unten breit, oben schmal. */
  conifer(height: number, from: number, radius: number, tiers: number, per: number): void {
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const y = from + (height - from) * f ** 0.9;
      const r = radius * (1 - f * 0.86);
      for (let k = 0; k < per; k++) {
        const w = ((k + (t % 2) * 0.5) / per) * Math.PI * 2 + this.rand() * 0.3;
        const out: V3 = [Math.cos(w), 0, Math.sin(w)];
        const side: V3 = [-out[2] * r * 0.62, 0, out[0] * r * 0.62];
        const drop = 0.55 + 0.2 * this.rand();
        const m: V3 = [out[0] * r * 0.5, y - r * drop * 0.5, out[2] * r * 0.5];
        const v: V3 = [-out[0] * r * 0.55, r * drop * 0.55, -out[2] * r * 0.55];
        const tone = 0.65 + 0.35 * f;
        this.card(m, side, v, [0, y - 1.2, 0], [tone, tone, tone], [0.5, 0, 1, 1]);
      }
    }
  }

  build() {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      uvs: new Float32Array(this.uvs),
      indices: new Uint32Array(this.indices),
    };
  }
}
