import { describe, expect, it } from 'vite-plus/test';
import { applyDent, dentDepth, MAX_DENT } from './dent.ts';

/** Seitenblech: Punkte entlang z bei x = 1, Treffer von rechts nach links. */
const panel = () => new Float32Array([1, 0.5, 0, 1, 0.5, 0.3, 1, 0.5, 2]);
const hit = { at: [1, 0.5, 0] as const, dir: [-1, 0, 0] as const, depth: 0.2, radius: 0.8 };

describe('Dellen', () => {
  it('drücken am tiefsten in der Mitte und nur im Umkreis ein', () => {
    const rest = panel(),
      p = panel();
    expect([...applyDent(p, rest, hit)!]).toEqual([1, 1, 0]);
    expect(p[0]).toBeLessThan(1);
    expect(p[6]).toBe(1);
  });

  it('bleiben auch nach vielen Treffern begrenzt', () => {
    const rest = panel(),
      p = panel();
    for (let i = 0; i < 30; i++) applyDent(p, rest, hit);
    expect(1 - p[0]).toBeLessThanOrEqual(MAX_DENT + 1e-6);
  });

  it('Rempler im Schritttempo macht keine Delle, Treffer daneben auch nicht', () => {
    expect(dentDepth(10)).toBe(0);
    expect(dentDepth(40)).toBeGreaterThan(0.05);
    expect(dentDepth(200)).toBe(MAX_DENT);
    expect(applyDent(panel(), panel(), { ...hit, at: [9, 9, 9] })).toBeNull();
  });
});
