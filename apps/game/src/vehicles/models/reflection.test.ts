import { describe, expect, it } from 'vite-plus/test';
import { SUN_DIR } from '../../world/sky/skyColors.ts';
import { reflectedColor } from './reflection.ts';

const lum = (c: readonly number[]) => (c[0] + c[1] + c[2]) / 3;

describe('Spiegelbild der Umgebung für Autolack', () => {
  it('Boden dunkel, Himmel hell und blau, Sonne am hellsten', () => {
    const ground = reflectedColor([0, -1, 0]);
    const sky = reflectedColor([0, 1, 0]);
    const sun = reflectedColor([-SUN_DIR[0], -SUN_DIR[1], -SUN_DIR[2]]);
    expect(lum(ground)).toBeLessThan(lum(sky));
    expect(sky[2]).toBeGreaterThan(sky[0]);
    expect(lum(sun)).toBeGreaterThan(lum(sky));
  });

  it('liefert überall Werte zwischen 0 und 1', () => {
    for (let i = 0; i < 400; i++) {
      const c = reflectedColor([Math.sin(i), Math.sin(i * 1.7), Math.cos(i * 0.9)]);
      for (const v of c) expect(v >= 0 && v <= 1).toBe(true);
    }
  });
});
