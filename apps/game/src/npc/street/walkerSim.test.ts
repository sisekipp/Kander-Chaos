import { describe, expect, it } from 'vite-plus/test';
import { stepWalker, type WalkerState } from './walkerSim.ts';

const far = { player: 50, car: 50, carSpeed: 0 };
const walker = (): WalkerState => ({
  s: 10,
  dir: 1,
  off: 3.6,
  speed: 1.3,
  dx: 0,
  dz: 0,
  h: 0,
  vx: 0,
  vz: 0,
  vh: 0,
  spin: 0,
  clip: 'walk',
  left: 100,
});

describe('Passanten', () => {
  it('gehen mit ihrer Geschwindigkeit und kehren am Ende um', () => {
    const w = walker();
    for (let i = 0; i < 10; i++) stepWalker(w, 0.1, far, 100, () => 0.5);
    expect(w.s).toBeCloseTo(11.3);
    w.s = 99.95;
    stepWalker(w, 0.1, far, 100, () => 0.5);
    expect(w).toMatchObject({ s: 100, dir: -1 });
  });

  it('fallen vor einem fahrenden Auto um, stehen wieder auf und gehen weiter', () => {
    const w = walker();
    expect(stepWalker(w, 0.1, { player: 50, car: 1, carSpeed: 8, carVx: 8, carVz: 0 }, 100, () => 0)).toBe(true);
    const seen = new Set([w.clip]);
    for (let i = 0; i < 90; i++) {
      stepWalker(w, 0.1, far, 100, () => 0);
      seen.add(w.clip);
    }
    expect([...seen]).toEqual(['fallover', 'getup', 'walk']);
  });

  it('fliegen beim Aufprall in Fahrtrichtung, schneller = weiter, und gehen danach zur Gehlinie zurück', () => {
    const reach = (v: number) => {
      const w = walker();
      let far1 = 0,
        high = 0;
      stepWalker(w, 1 / 60, { player: 50, car: 1, carSpeed: v, carVx: 0, carVz: v }, 100, () => 0.5);
      for (let i = 0; i < 60 * 40; i++) {
        stepWalker(w, 1 / 60, far, 100, () => 0.5);
        far1 = Math.max(far1, w.dz);
        high = Math.max(high, w.h);
      }
      expect([w.dx, w.dz, w.h]).toEqual([0, 0, 0]);
      return { far1, high };
    };
    const slow = reach(4),
      fast = reach(12);
    expect(fast.far1).toBeGreaterThan(slow.far1 * 2);
    expect(fast.far1).toBeLessThan(25);
    expect(fast.high).toBeGreaterThan(0.6);
  });

  it('ein parkendes Auto stört nicht, die Spielfigur wird gegrüßt', () => {
    const w = walker();
    stepWalker(w, 0.1, { player: 50, car: 1, carSpeed: 0 }, 100, () => 0);
    expect(w.clip).toBe('walk');
    stepWalker(w, 0.1, { player: 0.8, car: 50, carSpeed: 0 }, 100, () => 0);
    expect(w.clip).toBe('wave');
  });
});
