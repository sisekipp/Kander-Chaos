import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Material } from '@babylonjs/core/Materials/material';
import { mulberry32 } from '../gen/vegetationGen.ts';
import { TreeBuilder, type CrownSpec } from './treeBuilder.ts';

/** Kronen aus Ellipsoiden: Mitte (x, y, z), Radius, Höhenfaktor, Zahl der Blattkarten, Kartengröße. */
const DECIDUOUS: CrownSpec[] = [
  { c: [0, 5.2, 0], r: 2.3, sy: 0.85, n: 34, size: 2.1 },
  { c: [0.8, 6.9, 0.3], r: 1.5, sy: 0.85, n: 14, size: 1.9 },
  { c: [-1.1, 4.4, -0.8], r: 1.3, sy: 0.8, n: 10, size: 1.8 },
];
const FRUIT: CrownSpec[] = [{ c: [0, 3, 0], r: 1.6, sy: 0.75, n: 26, size: 1.5 }];
const TALL: CrownSpec[] = [{ c: [0, 7.4, 0], r: 1.25, sy: 3, n: 40, size: 1.7 }];
const BUSH: CrownSpec[] = [{ c: [0, 0.7, 0], r: 0.8, sy: 0.75, n: 18, size: 1.0 }];

/**
 * Fünf Baumformen als Basis für Thin Instances (Reihenfolge = TreeSpecies): Laubbaum, Nadelbaum,
 * Obstbaum, hoher Laubbaum, Busch. Stamm mit Ästen als Zylinder, Laub als Karten mit Blatttextur;
 * Kartennormalen zeigen von der Kronenmitte weg, dadurch wirkt die Krone rund beleuchtet.
 */
export function createTreeBases(scene: Scene, material: Material, far = false): Mesh[] {
  // Ferne Kacheln: ein Drittel der Karten, dafür größer
  const lod = (c: CrownSpec): CrownSpec => (far ? { ...c, n: Math.ceil(c.n / 3.5), size: c.size * 1.5 } : c);
  const mk = (name: string, seed: number, fill: (b: TreeBuilder) => void): Mesh => {
    const b = new TreeBuilder(mulberry32(seed));
    fill(b);
    const vd = new VertexData();
    Object.assign(vd, b.build());
    const m = new Mesh(far ? `${name}-far` : name, scene);
    vd.applyToMesh(m);
    m.material = material;
    m.isPickable = false;
    m.setEnabled(false);
    return m;
  };
  return [
    mk('tree-deciduous', 1, (b) => {
      b.trunk([0, 0, 0], [0.1, 3.6, 0], 0.26, 0.17);
      b.trunk([0.1, 3.2, 0], [1, 5.8, 0.4], 0.13, 0.05);
      b.trunk([0.1, 3, 0], [-1.2, 5, -0.8], 0.12, 0.05);
      for (const c of DECIDUOUS) b.crown(lod(c), [1, 1, 1]);
    }),
    mk('tree-conifer', 2, (b) => {
      b.trunk([0, 0, 0], [0, 9.5, 0], 0.2, 0.03);
      b.conifer(9.8, 1.4, 1.95, far ? 5 : 8, far ? 4 : 6);
    }),
    mk('tree-fruit', 3, (b) => {
      b.trunk([0, 0, 0], [0, 2.2, 0], 0.15, 0.1);
      b.trunk([0, 1.8, 0], [0.7, 3, 0.2], 0.08, 0.03);
      for (const c of FRUIT) b.crown(lod(c), [1.08, 1.08, 0.9]);
    }),
    mk('tree-tall', 4, (b) => {
      b.trunk([0, 0, 0], [0, 6, 0], 0.22, 0.12);
      for (const c of TALL) b.crown(lod(c), [0.92, 0.98, 0.85]);
    }),
    mk('tree-bush', 5, (b) => {
      for (const c of BUSH) b.crown(lod(c), [0.85, 0.92, 0.8]);
    }),
  ];
}
