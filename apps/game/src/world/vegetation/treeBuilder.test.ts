import { describe, expect, it } from 'vite-plus/test';
import { mulberry32 } from '../gen/vegetationGen.ts';
import { TreeBuilder } from './treeBuilder.ts';

describe('Baumgeometrie', () => {
  it('ist deterministisch, hat gültige Indizes und Normalen der Länge 1', () => {
    const make = () => {
      const b = new TreeBuilder(mulberry32(1));
      b.trunk([0, 0, 0], [0, 3, 0], 0.2, 0.1);
      b.crown({ c: [0, 5, 0], r: 2, sy: 1, n: 20, size: 2 }, [1, 1, 1]);
      b.conifer(9, 1, 2, 5, 6);
      return b.build();
    };
    const g = make();
    expect(g).toEqual(make());
    const count = g.positions.length / 3;
    expect(Math.max(...g.indices)).toBeLessThan(count);
    for (let i = 0; i < count; i++) expect(Math.hypot(...g.normals.slice(i * 3, i * 3 + 3))).toBeCloseTo(1, 4);
  });

  it('kennzeichnet Rinde mit uv.x = -1 und Laub mit der linken Texturhälfte', () => {
    const b = new TreeBuilder(mulberry32(2));
    b.trunk([0, 0, 0], [0, 1, 0], 0.2, 0.1);
    const bark = b.build().uvs.length;
    b.crown({ c: [0, 2, 0], r: 1, sy: 1, n: 4, size: 1 }, [1, 1, 1]);
    const { uvs } = b.build();
    for (let i = 0; i < bark; i += 2) expect(uvs[i]).toBe(-1);
    for (let i = bark; i < uvs.length; i += 2) expect(uvs[i]).toBeLessThanOrEqual(0.5);
  });
});
