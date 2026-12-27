import type { BuiltTile } from '../protocol.ts';
import type { TileLayer } from '../tiles/layers.ts';
import type { TileState } from '../tiles/TileState.ts';
import { MAP_SCALE, paintTile } from './paintTile.ts';
import { surfaceLift, type SurfaceMap } from './surface.ts';
import type { TileMapData } from './tileMap.ts';

interface Entry {
  x: number;
  z: number;
  data: TileMapData;
  /** Belaghöhen (nur Ring 0). */
  surface: SurfaceMap | null;
  /** Erst gezeichnet, wenn die Kachel im Kartenausschnitt liegt. */
  image: HTMLCanvasElement | null;
}

/** Hält die Kartenbilder der nahen Kacheln (Ring 0/1) für die Minikarte bereit. */
export class MapLayer implements TileLayer {
  readonly name = 'map';
  private readonly entries = new Map<TileState, Entry>();

  constructor(private readonly tileSize: number) {}

  upload(tile: TileState, built: BuiltTile): (() => void)[] {
    if (built.map)
      this.entries.set(tile, {
        x: tile.originX,
        z: tile.originZ,
        data: built.map,
        surface: built.surface,
        image: null,
      });
    return [];
  }

  onTileUnload(tile: TileState): void {
    this.entries.delete(tile);
  }

  /** Belaghöhe über dem Gelände an einer Weltposition (Straße, Gehweg, Weg). */
  liftAt(x: number, z: number): number {
    const size = this.tileSize;
    for (const e of this.entries.values())
      if (x >= e.x && x < e.x + size && z >= e.z && z < e.z + size)
        return e.surface ? surfaceLift(e.surface, x - e.x, z - e.z) : 0;
    return 0;
  }

  /** Karte um (x, z) in Metern zeichnen; Ursprung und Drehung des Kontexts setzt der Aufrufer (Osten = +x, Norden = −y). */
  draw(ctx: CanvasRenderingContext2D, x: number, z: number, radius: number): void {
    const size = this.tileSize;
    for (const e of this.entries.values()) {
      if (e.x > x + radius || e.x + size < x - radius || e.z > z + radius || e.z + size < z - radius) continue;
      e.image ??= paintTile(e.data, size);
      const pad = 1 / MAP_SCALE; // hauchdünne Überlappung gegen Nähte
      ctx.drawImage(e.image, e.x - x, -(e.z + size - z), size + pad, size + pad);
    }
  }
}
