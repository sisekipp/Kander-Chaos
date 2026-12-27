import { describe, expect, it } from 'vite-plus/test';
import { rasterSurface, surfaceLift } from './surface.ts';

/** Waagerechtes Rechteck in Höhe y. */
const plate = (x0: number, z0: number, x1: number, z1: number, y: number) => ({
  positions: [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1],
  indices: [0, 1, 2, 0, 2, 3],
});
const join = (...ps: ReturnType<typeof plate>[]) => ({
  positions: ps.flatMap((p) => p.positions),
  indices: ps.flatMap((p, k) => p.indices.map((i) => i + k * 4)),
});
const flat = () => 300;

describe('Belaghöhe unter Rädern und Füßen', () => {
  const road = join(plate(10, 0, 16, 50, 300.13), plate(16, 0, 18, 50, 300.25));

  it('Fahrbahn, Gehweg und Gelände', () => {
    const s = rasterSurface(road, null, 50, flat);
    expect(surfaceLift(s, 13, 25)).toBeCloseTo(0.13);
    expect(surfaceLift(s, 17, 25)).toBeCloseTo(0.25);
    expect(surfaceLift(s, 30, 25)).toBe(0);
  });

  it('gleicht Gefälle quer zur Straße aus', () => {
    const s = rasterSurface(road, null, 50, (x) => 300 - x * 0.01);
    expect(surfaceLift(s, 13.2, 25)).toBeCloseTo(0.26, 1);
  });

  it('Geländer (steil oder hoch) und Brücken mit eigener Kollision zählen nicht', () => {
    const wall = { positions: [30, 300, 0, 30, 301, 0, 30, 301, 50, 30, 300, 50], indices: [0, 1, 2, 0, 2, 3] };
    expect(surfaceLift(rasterSurface(wall, null, 50, flat), 30, 25)).toBe(0);
    expect(surfaceLift(rasterSurface(plate(0, 0, 9, 9, 304), null, 50, flat), 5, 5)).toBe(0);
    expect(surfaceLift(rasterSurface(road, plate(10, 20, 18, 30, 300.13), 50, flat), 13, 25)).toBe(0);
  });
});
