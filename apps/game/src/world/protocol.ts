import type { ParkingSpot, Prop } from '@kandern/world-format';
import type { GeometryBuffers } from './gen/GeoBuilder.ts';
import type { SurfaceMap } from './map/surface.ts';
import type { TileMapData } from './map/tileMap.ts';

/** Detailstufe einer Kachel: 0 = volle Details, 1 = vereinfacht, 2 = nur Gelände + Silhouetten. */
export type Ring = 0 | 1 | 2;

export interface BuildRequest {
  type: 'build';
  reqId: number;
  tileId: string;
  /** Absolute URL des Regionspakets. */
  packUrl: string;
  offset: number;
  length: number;
  /** Bereits gelesene (komprimierte) Kachel-Bytes aus einer Nachladeregion; dann wird `packUrl` nicht abgerufen. */
  tileBytes?: Uint8Array;
  ring: Ring;
  vegetationDensity: number;
  /** Gebäude-IDs, die in Ring 0/1 nicht generiert werden (dort steht ein Wahrzeichen-Modell). */
  skipBuildings?: number[];
}

export interface BuiltTile {
  type: 'built';
  reqId: number;
  tileId: string;
  ring: Ring;
  tx: number;
  tz: number;
  size: number;
  terrain: GeometryBuffers;
  buildings: GeometryBuffers | null;
  roads: GeometryBuffers | null;
  /** Gewässerbänder und Wasserflächen (eigenes Material). */
  water: GeometryBuffers | null;
  /** Brückenfahrbahnen für die Kollision (nur Ring 0). */
  bridges: GeometryBuffers | null;
  trees: { matrices: Float32Array[]; colors: Float32Array[]; counts: number[] };
  /** Kleinobjekte und Parkpositionen (nur Ring 0, Kachel-lokal). */
  props: Prop[];
  parking: ParkingSpot[];
  /** Für Kollision (nur Ring 0): Höhenraster LOD0 in Metern. */
  heightfield: { samples: number; heights: Float32Array } | null;
  /** Kartendaten für die Minikarte (nur Ring 0/1). */
  map: TileMapData | null;
  /** Belaghöhe der Straßen über Gelände (nur Ring 0). */
  surface: SurfaceMap | null;
  stats: { buildings: number; roads: number; genMs: number; fetchMs: number };
}

export interface BuildError {
  type: 'error';
  reqId: number;
  tileId: string;
  message: string;
}

export type WorkerResponse = BuiltTile | BuildError;
