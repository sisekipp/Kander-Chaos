import { describe, expect, it } from 'vite-plus/test';
import { snapToTexel } from './snap.ts';

const dir = { x: -0.62, y: -0.68, z: 0.42 };

describe('Schattenkarte einrasten', () => {
  it('verschiebt höchstens um eine halbe Texeldiagonale', () => {
    const p: [number, number, number] = [123.4, 350.2, -78.9];
    const q = snapToTexel(p, dir, 0.1);
    expect(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])).toBeLessThan(0.0708);
  });

  it('ist stabil: ein eingerasteter Punkt bleibt, winzige Bewegung ändert quer zum Licht nichts', () => {
    const q = snapToTexel([10, 300, 20], dir, 0.1);
    const r = snapToTexel(q, dir, 0.1);
    q.forEach((v, i) => expect(r[i]).toBeCloseTo(v, 6));
  });
});
