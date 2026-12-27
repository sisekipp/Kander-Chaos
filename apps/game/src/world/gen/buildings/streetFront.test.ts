import { describe, expect, it } from 'vite-plus/test';
import { BuildingType, RoofShape, type Building } from '@kandern/world-format';
import { GeoBuilder } from '../GeoBuilder.ts';
import { alongMainStreet } from '../../probe/area.ts';
import { addStreetFront, streetFront } from './streetFront.ts';

/** Achsparalleles Haus (8 × 8 m), Südwand 6 m nördlich der Straßenachse. */
const house = (id: number, type = BuildingType.Residential): Building => {
  const p = alongMainStreet(150, 0);
  const [x, z] = [p.x, p.z + 6];
  return {
    id,
    type,
    roof: RoofShape.Gabled,
    wallHeight: 6,
    roofHeight: 4,
    levels: 2,
    outline: new Float32Array([x - 4, z, x + 4, z, x + 4, z + 8, x - 4, z + 8]),
    estimated: false,
  };
};

describe('Straßenfronten', () => {
  it('setzt Läden nur an die Wand zur Hauptstraße', () => {
    const fronts = Array.from({ length: 60 }, (_, i) => streetFront(house(i * 7919 + 1), { x: 0, z: 0 }));
    const withShop = fronts.filter((f) => f.shops.some(Boolean));
    expect(withShop.length).toBeGreaterThan(25);
    expect(withShop.length).toBeLessThan(60);
    for (const f of withShop) expect(f.shops.slice(1)).toEqual([0, 0, 0]);
  });

  it('außerhalb des Ortskerns und bei Scheunen gibt es keine Läden', () => {
    expect(streetFront(house(1), { x: 900, z: 900 }).core).toBe(false);
    for (let i = 1; i < 20; i++)
      expect(streetFront(house(i, BuildingType.Farm), { x: 0, z: 0 }).shops.some(Boolean)).toBe(false);
  });

  it('erzeugt gültige Geometrie', () => {
    const g = new GeoBuilder(true);
    addStreetFront(g, house(5), { shops: [2, 0, 0, 0], core: true }, 0, 6, [1, 1, 1]);
    const b = g.build()!;
    expect(b.indices.length).toBeGreaterThan(100);
    expect(b.positions.every(Number.isFinite)).toBe(true);
  });
});
