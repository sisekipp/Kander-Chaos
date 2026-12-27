import { LandKind, RoadKind, type TileData } from '@kandern/world-format';

/** Kartendaten einer Kachel (Kachel-lokale Meter), im Worker aus den Kacheldaten gezogen. */
export interface TileMapData {
  roads: { width: number; path: boolean; points: Float32Array }[];
  buildings: Float32Array[];
  water: Float32Array[];
}

export function extractMap(tile: TileData): TileMapData {
  return {
    roads: tile.roads
      .filter((r) => !r.tunnel && r.kind !== RoadKind.Rail)
      .map((r) => ({ width: r.width, path: r.kind > RoadKind.Service, points: r.points.slice() })),
    buildings: tile.buildings.map((b) => b.outline.slice()),
    water: tile.land.filter((l) => l.kind === LandKind.Water).map((l) => l.rings[0].slice()),
  };
}
