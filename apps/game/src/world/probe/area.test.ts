import { describe, expect, it } from 'vite-plus/test';
import { MAIN_STREET, MAIN_STREET_LENGTH, PROBE_START, alongMainStreet, coreWeight, distToMainStreet } from './area.ts';

describe('Probestück Hauptstraße', () => {
  it('misst den Abstand zur Achse und blendet den Ortskern weich aus', () => {
    expect(distToMainStreet(-79, 51)).toBeCloseTo(0);
    expect(coreWeight(-79, 51)).toBe(1);
    expect(coreWeight(500, 500)).toBe(0);
    expect(distToMainStreet(PROBE_START.x, PROBE_START.z)).toBeLessThan(6);
  });

  it('läuft die Achse ab und versetzt seitlich nach rechts', () => {
    expect(alongMainStreet(0, 0)).toMatchObject({ x: MAIN_STREET[0][0], z: MAIN_STREET[0][1] });
    const end = alongMainStreet(MAIN_STREET_LENGTH, 0);
    expect(end.x).toBeCloseTo(25);
    const p = alongMainStreet(120, 3);
    expect(distToMainStreet(p.x, p.z)).toBeCloseTo(3, 0);
  });
});
