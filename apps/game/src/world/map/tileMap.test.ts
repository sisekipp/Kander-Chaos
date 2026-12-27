import { LandKind, RoadKind, type TileData } from '@kandern/world-format';
import { describe, expect, it } from 'vite-plus/test';
import { extractMap } from './tileMap.ts';

describe('Kartendaten der Minikarte', () => {
  it('nimmt Straßen, Wege, Häuser und Wasser, aber keine Tunnel und Gleise', () => {
    const line = new Float32Array([0, 0, 10, 10]);
    const road = (kind: RoadKind, tunnel = false) => ({ kind, width: 6, points: line, tunnel });
    const tile = {
      roads: [road(RoadKind.Residential), road(RoadKind.Footway), road(RoadKind.Rail), road(RoadKind.Primary, true)],
      buildings: [{ outline: new Float32Array([0, 0, 5, 0, 5, 5]) }],
      land: [
        { kind: LandKind.Water, rings: [line] },
        { kind: LandKind.ForestMixed, rings: [line] },
      ],
    } as unknown as TileData;
    const map = extractMap(tile);
    expect(map.roads.map((r) => r.path)).toEqual([false, true]);
    expect(map.buildings).toHaveLength(1);
    expect(map.water).toHaveLength(1);
    expect(map.roads[0].points).not.toBe(line); // Kopie: der Worker gibt die Quellpuffer weiter
  });
});
