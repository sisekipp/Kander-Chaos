import { BuildingType, LandKind } from '@kandern/world-format';

export type RGB = [number, number, number];

const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

/** Natürliche, leicht warme Palette; Bodenfarben gedämpft, weil der Boden das volle Himmels- und Sonnenlicht bekommt. */
export const LAND_COLORS: Record<LandKind, RGB> = {
  [LandKind.ForestDeciduous]: hex(0x4a5c31),
  [LandKind.ForestConiferous]: hex(0x374a30),
  [LandKind.ForestMixed]: hex(0x425533),
  [LandKind.Meadow]: hex(0x6b7646),
  [LandKind.Farmland]: hex(0xa38d5a),
  [LandKind.Orchard]: hex(0x76863f),
  [LandKind.Vineyard]: hex(0x837c45),
  [LandKind.Residential]: hex(0x7a8450),
  [LandKind.Commercial]: hex(0xa9a99a),
  [LandKind.Industrial]: hex(0x9d9a90),
  [LandKind.Water]: hex(0x3d6b73),
  [LandKind.Park]: hex(0x687a46),
  [LandKind.Cemetery]: hex(0x687c4c),
  [LandKind.Sports]: hex(0x5f8138),
  [LandKind.Runway]: hex(0x55575a),
  [LandKind.Taxiway]: hex(0x6a6c6e),
  [LandKind.Apron]: hex(0x8a8b8c),
  [LandKind.Platform]: hex(0x9a9690),
};

export const DEFAULT_GROUND: RGB = hex(0x6e7846);

/** Wandfarben je Typ (Markgräflerland: Weiß, Elfenbein, helles Ocker), Auswahl deterministisch über die Gebäude-ID. */
export const WALL_COLORS: Record<BuildingType, RGB[]> = {
  [BuildingType.Residential]: [0xcfc7b6, 0xc9b99a, 0xc2a570, 0xb9b0a0, 0xc48f68, 0xd3ccbd, 0xa9ae9c, 0xbf9f86].map(hex),
  [BuildingType.HalfTimbered]: [0xd0c5ab, 0xcbb993, 0xcfc7b8].map(hex),
  [BuildingType.Farm]: [0x9a7450, 0x84603f, 0xb3a488].map(hex),
  [BuildingType.Commercial]: [0xb4b6b6, 0xc0b19c, 0xa7adb0].map(hex),
  [BuildingType.Industrial]: [0xb5bcc4, 0xa9b0a3, 0xc4c0b6].map(hex),
  [BuildingType.Public]: [0xc9b484, 0xc1a679, 0xcbc2ae].map(hex),
  [BuildingType.Church]: [0xd0c8b8, 0xc8bda5].map(hex),
  [BuildingType.Garage]: [0xd6d3cc, 0xc8c4bb].map(hex),
  [BuildingType.Shed]: [0xa47b52, 0x8f6a46].map(hex),
};

export const ROOF_COLORS: Record<'tile' | 'dark' | 'flat' | 'metal', RGB[]> = {
  tile: [0x7f4a38, 0x744232, 0x87553f, 0x684034].map(hex),
  dark: [0x55524f, 0x46443f].map(hex),
  flat: [0x8a8a86, 0x7c7e7a].map(hex),
  metal: [0x77797a, 0x6a6c6c].map(hex),
};

/** Fassadenmuster im Shader (uv2.x = Fassade + 100 · Klappladenfarbe + 1000 · Ladenfront). */
export const enum Facade {
  Plaster = 0,
  HalfTimbered = 1,
  Wood = 2,
  Glass = 3,
  Public = 4,
  Plain = 5,
  /** Haustür (eigene Fläche vor der Wand, uv 0 … 1). */
  Door = 6,
  /** Kirchenschiff mit Rundbogenfenstern und Kirchturm mit Schallöffnungen. */
  ChurchNave = 7,
  ChurchTower = 8,
  /** Giebeldreieck: uv in m ab Giebelmitte/Traufe, uv2.y = Dachhöhe. */
  Gable = 9,
  RoofTile = 10,
  RoofFlat = 11,
}

export const FACADE_OF: Record<BuildingType, Facade> = {
  [BuildingType.Residential]: Facade.Plaster,
  [BuildingType.HalfTimbered]: Facade.HalfTimbered,
  [BuildingType.Farm]: Facade.Wood,
  [BuildingType.Commercial]: Facade.Glass,
  [BuildingType.Industrial]: Facade.Plain,
  [BuildingType.Public]: Facade.Public,
  [BuildingType.Church]: Facade.ChurchNave,
  [BuildingType.Garage]: Facade.Plain,
  [BuildingType.Shed]: Facade.Wood,
};

export function pick<T>(list: T[], r: number): T {
  return list[Math.min(list.length - 1, Math.floor(r * list.length))];
}

/** Deterministischer Zufall [0,1) aus einer Zahl (z. B. Gebäude-ID). */
export function idRandom(id: number, salt = 0): number {
  let h = (Math.floor(id) ^ (salt * 0x9e3779b1)) >>> 0;
  h ^= Math.floor(id / 4294967296);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
